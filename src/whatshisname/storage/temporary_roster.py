# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Temporary: fills the campaign's roster from a file the operator writes.

This is not design. It lets in the first member of a campaign that nobody
is part of yet; the roster's screen lets in the others. The whole module goes
with https://github.com/pvliesdonk/whatshisname/issues/488. The
roster's home is the database, so nothing but what starts the server may use
this module; whatever else is about members belongs elsewhere.

The file and what becomes of it: ``docs/design/storage.md``, Temporary: the
roster from a file.
"""

import logging
import tomllib
from dataclasses import dataclass
from typing import TYPE_CHECKING, Final
from uuid import uuid7

from sqlalchemy import select

from whatshisname.storage.campaigns import find_campaigns
from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import MEMBER, USER

if TYPE_CHECKING:
    from pathlib import Path
    from uuid import UUID

    from sqlalchemy import RowMapping

    from whatshisname.storage.engines import Database

_log = logging.getLogger(__name__)

_KEYS: Final = ("name", "subject")
"""What the file says of each member."""


class TemporaryRosterError(Exception):
    """The file has a mistake, or there is no telling which campaign it is for.

    The message says where, by a line or a member's place in the file, and
    repeats no name or subject, since it goes to the log.
    """


@dataclass(frozen=True)
class ListedMember:
    """A member as the file has them.

    Attributes:
        name: What to call them in the campaign.
        subject: What the login service calls their user.
    """

    name: str
    subject: str


@dataclass(frozen=True)
class TemporaryRoster:
    """What a file says, with the login service whose subjects it holds.

    Attributes:
        issuer: The login service, as it is recorded with each user.
        members: The members, in the order of the file.
    """

    issuer: str
    members: tuple[ListedMember, ...]


def read_temporary_roster(path: Path, *, issuer: str) -> TemporaryRoster:
    """Read the file, all of it or nothing.

    Args:
        path: The file.
        issuer: The login service whose subjects it holds.

    Returns:
        What it says.

    Raises:
        TemporaryRosterError: The file cannot be read, or has a mistake.
    """
    try:
        return TemporaryRoster(issuer, parse_members(path.read_text(encoding="utf-8")))
    except OSError as error:
        message = f"{path} cannot be read: {error.strerror}"
        raise TemporaryRosterError(message) from error
    except UnicodeDecodeError as error:
        message = f"{path} is not a text file in UTF-8"
        raise TemporaryRosterError(message) from error
    except TemporaryRosterError as error:
        message = f"{path}: {error}"
        raise TemporaryRosterError(message) from error


def parse_members(text: str) -> tuple[ListedMember, ...]:
    """Read the members out of a file's text.

    Args:
        text: The text, which is TOML: a ``[[member]]`` for each member, with
            their ``name`` and ``subject``.

    Returns:
        The members, in the order of the text; names and subjects without the
        spaces around them.

    Raises:
        TemporaryRosterError: The text has a mistake.
    """
    try:
        content = tomllib.loads(text)
    except tomllib.TOMLDecodeError as error:
        # Not what tomllib says of it, which may repeat a word of the file.
        message = f'line {error.lineno} is not TOML; a text is in quotes, such as name = "Anna"'
        raise TemporaryRosterError(message) from error
    entries = content.pop("member", [])
    if content:
        message = "it has something else than members; each begins with a line [[member]]"
        raise TemporaryRosterError(message)
    if not isinstance(entries, list) or not all(isinstance(entry, dict) for entry in entries):
        message = "each member begins with a line [[member]], in double brackets"
        raise TemporaryRosterError(message)
    members = tuple(_listed_member(place, entry) for place, entry in enumerate(entries, start=1))
    _refuse_a_repeated_subject(members)
    return members


def _listed_member(place: int, entry: dict[str, object]) -> ListedMember:
    """Check what the file says of one member."""
    # The key is not repeated: it may be a name someone wrote in its place.
    if entry.keys() - set(_KEYS):
        message = f"member {place} has something else than a name and a subject"
        raise TemporaryRosterError(message)
    name, subject = (_text(place, entry, key) for key in _KEYS)
    return ListedMember(name=name.strip(), subject=subject.strip())


def _text(place: int, entry: dict[str, object], key: str) -> str:
    """Take a text that is not blank from what the file says of one member."""
    value = entry.get(key)
    if value is None:
        message = f"member {place} has no {key}"
        raise TemporaryRosterError(message)
    if not isinstance(value, str):
        message = f"the {key} of member {place} is not a text in quotes"
        raise TemporaryRosterError(message)
    if not value.strip():
        message = f"the {key} of member {place} is blank"
        raise TemporaryRosterError(message)
    return value


def _refuse_a_repeated_subject(members: tuple[ListedMember, ...]) -> None:
    """Refuse two members for one user, who has at most one in a campaign."""
    first: dict[str, int] = {}
    for place, member in enumerate(members, start=1):
        if first.setdefault(member.subject, place) != place:
            message = f"members {first[member.subject]} and {place} have the same subject"
            raise TemporaryRosterError(message)


def fill_roster(database: Database, roster: TemporaryRoster) -> None:
    """Add to, or rename in, the campaign's roster what the file says, as one change.

    A member is known by the user they are linked to. One whose user has never
    logged in is left out, and the log says so: the next start after their
    first login adds them. Nobody is removed or archived, and an archived
    member stays so. When the roster is already as the file says, no change is
    recorded. Nothing changes in an archived campaign either: the log says so,
    and the start after it is brought back fills the roster.

    Args:
        database: The open database, with its one campaign.
        roster: What the file says.

    Raises:
        TemporaryRosterError: There is not exactly one campaign, and the file
            does not say which it is for.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign = _the_campaign(database)
    if campaign["archived"]:
        _log.warning("the temporary roster file is passed over: the campaign is archived")
        return
    campaign_id: UUID = campaign["id"]
    waiting = []
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        for place, listed in enumerate(roster.members, start=1):
            user_id = write.connection.scalar(
                select(USER.c.id).where(
                    USER.c.issuer == roster.issuer, USER.c.subject == listed.subject
                )
            )
            if user_id is None:
                waiting.append(place)
                continue
            member_id = write.connection.scalar(
                select(MEMBER.c.id).where(
                    MEMBER.c.campaign_id == campaign_id, MEMBER.c.user_id == user_id
                )
            )
            if member_id is None:
                new = {"id": uuid7(), "campaign_id": campaign_id, "user_id": user_id}
                write.add(MEMBER, {**new, "name": listed.name, "archived": 0})
            else:
                write.change(MEMBER, {"id": member_id, "name": listed.name})
    if write.number is not None:
        _log.info("the campaign's roster has been brought in step with the temporary roster file")
    for place in waiting:
        _log.warning(
            "member %d of the temporary roster file is not in the campaign: nobody with that "
            "subject has logged in yet. Once they have, start the server again",
            place,
        )


def _the_campaign(database: Database) -> RowMapping:
    """Find the one campaign, which the file is for without naming it.

    It is read before the write begins, since a change is begun with its
    campaign. Nothing comes between: no campaign is ever removed, and this
    runs before the server answers anyone.
    """
    with database.reader.connect() as connection:
        campaigns = find_campaigns(connection)
    if len(campaigns) != 1:
        message = f"it is for the one campaign of a notebook, and there are {len(campaigns)}"
        raise TemporaryRosterError(message)
    return campaigns[0]
