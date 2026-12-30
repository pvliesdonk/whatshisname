# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The users the notebook knows: whoever has logged in.

When a login makes one, and what it records, is in ``docs/design/login.md``,
The user behind a login.
"""

from typing import TYPE_CHECKING, NamedTuple
from uuid import uuid7

from sqlalchemy import delete, insert, select

from whatshisname.storage.changes import record_change, wall_clock
from whatshisname.storage.tables import USER, USER_CLAIMS

if TYPE_CHECKING:
    from collections.abc import Callable, Collection
    from datetime import datetime
    from uuid import UUID

    from sqlalchemy import Connection

    from whatshisname.storage.engines import Database


class Identity(NamedTuple):
    """Who a user is, as the login service has them.

    Attributes:
        issuer: The login service.
        subject: Its name for them. Another login service may use the same one
            for someone else.
    """

    issuer: str
    subject: str


class UserClaims(NamedTuple):
    """The names the login service gives a user, each None when it gives none.

    They are for a person to read and may change: they never say which user
    it is.

    Attributes:
        name: The claim ``name``.
        preferred_username: The claim ``preferred_username``.
    """

    name: str | None
    preferred_username: str | None


def find_or_add_user(database: Database, *, issuer: str, subject: str) -> UUID:
    """Find who logged in, and add them when this is their first login.

    A first login is a change in the notebook's own history, made by the user
    it adds. A later one records nothing. Each waits for the write before it,
    so two first logins at once add one user.

    Args:
        database: The open database.
        issuer: The login service that says who they are.
        subject: Its name for them, the same at every login.

    Returns:
        The user's identifier.

    Raises:
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    new = uuid7()
    with record_change(database, user_id=new, campaign_id=None) as write:
        known: UUID | None = write.connection.scalar(
            select(USER.c.id).where(USER.c.issuer == issuer, USER.c.subject == subject)
        )
        if known is not None:
            return known
        write.add(USER, {"id": new, "issuer": issuer, "subject": subject})
    return new


def keep_claims(
    database: Database,
    user_id: UUID,
    claims: UserClaims,
    *,
    clock: Callable[[], datetime] = wall_clock,
) -> None:
    """Keep the names a login gave, in the place of those of the login before.

    It is no change in the history: the names are the login service's. Of two
    logins at once, the names of the one written last stay.

    Args:
        database: The open database.
        user_id: The user who logs in.
        claims: The names, as the login service gave them.
        clock: Tells the moment of the login, which is in a time zone.

    Raises:
        sqlalchemy.exc.IntegrityError: There is no such user.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    with database.writer.begin() as connection:
        # The writer lets one write in at a time, and both statements are in
        # this one database transaction: no login comes between them, and
        # when the insert fails the row of the login before stays.
        connection.execute(delete(USER_CLAIMS).where(USER_CLAIMS.c.user_id == user_id))
        # The clock is read inside the write, so moments follow its order.
        connection.execute(
            insert(USER_CLAIMS).values(user_id=user_id, **claims._asdict(), logged_in_at=clock())
        )


def find_identity(connection: Connection, user_id: UUID) -> Identity:
    """Find which login service knows a user, and by what.

    Args:
        connection: What to read with.
        user_id: The user's identifier.

    Returns:
        The issuer and the subject, exactly as the login service gave them.

    Raises:
        sqlalchemy.exc.NoResultFound: There is no such user.
    """
    found = connection.execute(
        select(USER.c.issuer, USER.c.subject).where(USER.c.id == user_id)
    ).one()
    return Identity(issuer=found.issuer, subject=found.subject)


def find_identities(connection: Connection, subjects: Collection[str]) -> list[Identity]:
    """Find every user whom a login service knows by one of these subjects.

    Args:
        connection: What to read with.
        subjects: The subjects, to the letter.

    Returns:
        Who they are, of whichever login service: two of them may use one
        subject for two users. Empty when no user has any.
    """
    found = connection.execute(
        select(USER.c.issuer, USER.c.subject).where(USER.c.subject.in_(subjects))
    )
    return [Identity(issuer=each.issuer, subject=each.subject) for each in found]


def find_preferred_username(connection: Connection, user_id: UUID) -> str | None:
    """Find the ``preferred_username`` the login service gave a user at their last login.

    Args:
        connection: What to read with.
        user_id: The user's identifier.

    Returns:
        The claim exactly as it was given. None when that login gave none, or
        when the user has not logged in since the names are kept.
    """
    found: str | None = connection.scalar(
        select(USER_CLAIMS.c.preferred_username).where(USER_CLAIMS.c.user_id == user_id)
    )
    return found
