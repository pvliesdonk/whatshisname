# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The one way to write what the notebook records: every write is a change.

A login session is no part of that, nor are the names the login service gives
a user: both are written without one.

What it promises, and why, is in ``docs/design/storage.md``, Writing; what
SQLAlchemy tells the check at the end, in
``docs/design/reference/python-sqlite-access.md``.
"""

import re
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, Final

from sqlalchemy import and_, delete, event, insert, select, update

from whatshisname.storage.tables import CAMPAIGN, CHANGE, METADATA

if TYPE_CHECKING:
    from collections.abc import Callable, Iterator, Mapping
    from uuid import UUID

    from sqlalchemy import ColumnElement, Connection, CursorResult, Engine, Table
    from sqlalchemy.engine.interfaces import ExecutionContext
    from sqlalchemy.sql.dml import UpdateBase

    from whatshisname.storage.engines import Database

    type Row = Mapping[str, Any]

_RECORDED: Final = "whatshisname_recorded"
"""The execution option by which a statement of this module is told from others."""

_OUTSIDE_THE_HISTORY: Final = frozenset({"login_session", "user_claims"})
"""The tables that are written through the writer without recording a change."""

_WRITTEN_TABLE: Final = re.compile(
    r"""\b(?:INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+["`\[]?(\w+)""", re.IGNORECASE
)


class UnrecordedWriteError(Exception):
    """Something wrote a declared table without recording a change."""


class HistoryOfAnotherError(Exception):
    """Something that is in no campaign, such as a user, was changed in a campaign's history.

    Whoever reads that history would then see it: of a user, who they are at
    the login service.
    """


class EarlierRequestError(Exception):
    """A request of the user's with the same identifier was saved before.

    Attributes:
        number: The number of the change it made then.
    """

    def __init__(self, number: int) -> None:
        """Keep which change it was.

        Args:
            number: The number of the change.
        """
        super().__init__(f"change {number} was made for a request with this identifier")
        self.number = number


class RequestAlreadySavedError(EarlierRequestError):
    """It was this same request, so there is nothing to write."""


class RequestIdReusedError(EarlierRequestError):
    """It asked something else."""


@dataclass(frozen=True)
class SentRequest:
    """What tells a request that adds something from every other one of its user's.

    Attributes:
        request_id: The random value the client gave it, and gives it again
            when it sends it again.
        fingerprint: A SHA-256 hash of what it asks, 32 bytes. Another one
            with the same ``request_id`` says that it is another request.
    """

    request_id: UUID
    fingerprint: bytes


class Write:
    """What one change does to the notebook, until it is committed.

    A row is a mapping of column names to values. A thing is found by the
    primary key of its current table, so each row names that at least.

    Attributes:
        connection: The write's database transaction, to read in.
        number: The number of the change, once it is recorded. It stays None
            when the write changed nothing.
        clock: Tells the moment, for a write that depends on it.
    """

    def __init__(self, connection: Connection, clock: Callable[[], datetime]) -> None:
        """Start with nothing written.

        Args:
            connection: A connection of the writer, in a database transaction.
            clock: Tells the moment, which is in a time zone.
        """
        self.connection = connection
        self.clock = clock
        self.number: int | None = None
        # Each thing touched, by its table and key, as it was before the write.
        self._before: dict[tuple[Table, tuple[Any, ...]], Row | None] = {}

    def add(self, table: Table, row: Row) -> None:
        """Add a thing, or bring back one that was removed.

        Args:
            table: Its current table.
            row: All of it.

        Raises:
            sqlalchemy.exc.IntegrityError: It is there already, or the row
                breaks another rule of the table.
        """
        self._touch(table, row)
        self._execute(insert(table).values(**row))

    def change(self, table: Table, row: Row) -> None:
        """Change some of what is recorded about a thing.

        Args:
            table: Its current table.
            row: Its primary key, and what is to be different.

        Raises:
            LookupError: There is no such thing.
            sqlalchemy.exc.IntegrityError: The row breaks a rule of the table.
        """
        if self._touch(table, row) is None:
            message = f"there is no such {table.name} to change"
            raise LookupError(message)
        self._execute(update(table).where(_same_key(table, row)).values(**row))

    def remove(self, table: Table, row: Row) -> None:
        """Remove a thing; its versions stay. One that is not there is left at that.

        Args:
            table: Its current table.
            row: Its primary key.

        Raises:
            sqlalchemy.exc.IntegrityError: Something still names it. A change
                names its user too, but its row goes in last: removing the
                user who makes this change fails only when the block ends.
        """
        self._touch(table, row)
        self._execute(delete(table).where(_same_key(table, row)))

    def _touch(self, table: Table, row: Row) -> Row | None:
        """Read a thing about to be written, and keep how it was before the write."""
        now = self._read(table, row)
        key = tuple(row[column.name] for column in table.primary_key)
        self._before.setdefault((table, key), now)
        return now

    def _read(self, table: Table, row: Row) -> Row | None:
        """Read a thing's current row; None when it is not there."""
        statement = select(table).where(_same_key(table, row))
        found = self.connection.execute(statement).mappings().one_or_none()
        return None if found is None else dict(found)

    def _record(self, change: Row) -> None:
        """Record the change, with a version of each thing that differs from before."""
        for (table, key), before in self._before.items():
            names = [column.name for column in table.primary_key]
            now = self._read(table, dict(zip(names, key, strict=True)))
            left = now or before
            if now == before or left is None:
                continue
            if change["campaign_id"] is not None and not _is_in_a_campaign(table):
                message = f"a {table.name} is in no campaign, so not in a campaign's history either"
                raise HistoryOfAnotherError(message)
            if self.number is None:
                self.number = self._execute(insert(CHANGE).values(**change)).lastrowid
            versions = table.metadata.tables[f"{table.name}_version"]
            version = {**left, "change_number": self.number, "removed": int(now is None)}
            self._execute(insert(versions).values(**version))

    def _execute(self, statement: UpdateBase) -> CursorResult[Any]:
        return self.connection.execute(statement, execution_options={_RECORDED: True})


def _is_in_a_campaign(table: Table) -> bool:
    """Tell whether what a table holds is a campaign or in one."""
    return table is CAMPAIGN or "campaign_id" in table.c


def _same_key(table: Table, row: Row) -> ColumnElement[bool]:
    """Match the row of a table that has the same primary key."""
    return and_(*(column == row[column.name] for column in table.primary_key))


def _refuse_a_repeat(connection: Connection, user_id: UUID | None, request: SentRequest) -> None:
    """Raise when a change of this user's was made for a request with this identifier."""
    earlier = connection.execute(
        select(CHANGE.c.number, CHANGE.c.request_fingerprint).where(
            CHANGE.c.user_id == user_id, CHANGE.c.request_id == request.request_id
        )
    ).one_or_none()
    if earlier is None:
        return
    if earlier.request_fingerprint == request.fingerprint:
        raise RequestAlreadySavedError(earlier.number)
    raise RequestIdReusedError(earlier.number)


def wall_clock() -> datetime:
    """Tell what time it is by the server's clock, in UTC."""
    return datetime.now(UTC)


@contextmanager
def record_change(
    database: Database,
    *,
    user_id: UUID | None,
    campaign_id: UUID | None,
    request: SentRequest | None = None,
    clock: Callable[[], datetime] = wall_clock,
) -> Iterator[Write]:
    """Write to the notebook, and record it as one change, or do neither.

    It waits for the write before it, and is committed when the block ends.
    When the block raises, nothing is written. When it leaves everything as it
    was, no change is recorded.

    With a request, the block does not run when that request, or another with
    its identifier, was saved before. Only a change that is committed
    remembers its request.

    Args:
        database: The open database.
        user_id: The user who makes the change; None when the notebook does.
        campaign_id: The campaign whose history it belongs to; None for the
            notebook's own history.
        request: The request that adds something; None for any other write.
        clock: Tells the moment, which is in a time zone.

    Yields:
        What to write with. After the block it has the change's number.

    Raises:
        RequestAlreadySavedError: The user's same request was saved before.
        RequestIdReusedError: Another request of the user's with the same
            identifier was.
        HistoryOfAnotherError: It names a campaign, and changes something
            that is in none.
    """
    with database.writer.begin() as connection:
        if request is not None:
            _refuse_a_repeat(connection, user_id, request)
        write = Write(connection, clock)
        yield write
        # The clock is read here, where no other write can come between, so
        # moments follow the numbers unless the clock is set back.
        change = {
            "campaign_id": campaign_id,
            "user_id": user_id,
            "moment": clock(),
            "request_id": request and request.request_id,
            "request_fingerprint": request and request.fingerprint,
        }
        write._record(change)  # noqa: SLF001 -- only here, since it ends the write


def refuse_unrecorded_writes(writer: Engine) -> None:
    """Have an engine refuse to write a declared table past ``record_change``.

    The tables outside the history are let through.
    It reads the SQL, so it finds a statement of any making, a string too. It
    is there against a mistake, not against someone who means to get past it.

    Args:
        writer: The engine the server writes through.
    """

    @event.listens_for(writer, "before_cursor_execute")
    def refuse(
        _connection: Connection,
        _cursor: object,
        statement: str,
        _parameters: object,
        context: ExecutionContext | None,
        _many: bool,  # noqa: FBT001 -- SQLAlchemy passes it by place
    ) -> None:
        if context is not None and context.execution_options.get(_RECORDED):
            return
        for name in _WRITTEN_TABLE.findall(statement):
            if name.lower() in METADATA.tables.keys() - _OUTSIDE_THE_HISTORY:
                message = f"{name} is written only through record_change"
                raise UnrecordedWriteError(message)
