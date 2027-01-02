# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""A notebook whose identifiers and positions are the same in every run.

A generated request reaches a success only with an identifier that exists, and
it is the same request in every run only when that identifier is, too. A new
table whose rows a request can name gets some here.
"""

import sqlite3
from contextlib import closing
from datetime import date
from typing import TYPE_CHECKING, Final
from uuid import UUID

from tests.fakes.oidc_provider import ISSUER
from tests.support.database import rows
from whatshisname.api.reads import position_text
from whatshisname.storage.changes import SentRequest, Write, record_change
from whatshisname.storage.entities import EntityCorrection, correct_entity
from whatshisname.storage.reading import Position, read_position
from whatshisname.storage.tables import CAMPAIGN, CHANGE, ENTITY, ENTRY, LIST, MEMBER, SESSION, USER
from whatshisname.storage.users import UserClaims, find_or_add_user, keep_claims

if TYPE_CHECKING:
    from collections.abc import Mapping
    from pathlib import Path

    from sqlalchemy import Table

    from whatshisname.storage.engines import Database
    from whatshisname.storage.entities import Correctable


def _known(kind: int, number: int) -> UUID:
    """An identifier in the form of the server's own (UUIDv7), the same in every run."""
    return UUID(int=(7 << 76) | (0b10 << 62) | (kind << 32) | number)


CAMPAIGN_ID: Final = _known(1, 1)
"""The campaign Alice has a member in."""

OTHER_CAMPAIGN_ID: Final = _known(1, 2)
"""A campaign, with a list, that Alice has no member in."""

CAMPAIGN_IDS_TO_CORRECT: Final = tuple(_known(1, number) for number in range(3, 23))
"""More campaigns that Alice has a member in, with nothing else in them.

Many, as of the entries: once one is archived, only bringing it back is let through.
"""

LIST_ID: Final = _known(2, 1)
"""A list of ``CAMPAIGN_ID``."""

OTHER_LIST_ID: Final = _known(2, 2)
"""A list of ``OTHER_CAMPAIGN_ID``."""

_REMOVED_LIST_ID: Final = _known(2, 3)

LIST_IDS_TO_CORRECT: Final = (LIST_ID, *(_known(2, number) for number in range(4, 23)))
"""The lists of ``CAMPAIGN_ID``, all in use, in their order.

Many, as of the entries: moving, archiving or bringing back one changes the place of others too.
"""

ENTITY_IDS: Final = tuple(_known(3, number) for number in range(1, 61))
"""Entities of ``CAMPAIGN_ID``: enough for a second page of its history.

They are one branch, at most two directly below each, so that whichever a request moves
has a parent, is one, or both.
"""

CORRECTED_ENTITY_ID: Final = ENTITY_IDS[-1]
"""The one of them whose title and summary Alice has corrected since."""

ENTRY_IDS: Final = tuple(_known(7, number) for number in range(1, len(ENTITY_IDS) + 2))
"""Entries for ``SESSION_ID``, one of each entity and one, the second, of the campaign itself.

Many, since a correction that is saved makes ``POSITION`` too old for the next one of
the same entry.
"""

SESSION_ID: Final = _known(6, 1)
"""The one session of ``CAMPAIGN_ID``."""

USED_REQUEST_ID: Final = _known(4, 1)
"""The ``request_id`` Alice added the first of them with."""

MEMBER_IDS: Final = tuple(_known(5, number) for number in range(2, 22))
"""The members of ``CAMPAIGN_ID`` without a user, of whom the first is archived.

Many, as of the entries. Alice's own member is not among them: whoever archives
that one gets nothing but 404s from then on.
"""

USER_IDS: Final = tuple(_known(8, number) for number in range(1, 21))
"""Users without a member, to link to one: as many, since each can have one there.

Alice is not among them, so no request that links one says anything of her member.
"""

PREFERRED_USERNAMES: Final = ("alice", *(f"bram{number}" for number in range(1, len(USER_IDS) + 1)))
"""The ``preferred_username`` of Alice, who has a member, and of each of ``USER_IDS``, in order."""

_GENERATION: Final = bytes(range(16))

_LATEST: Final = 101
"""The number of the last change ``fill`` makes."""


def _position(number: int, generation: bytes = _GENERATION) -> str:
    return position_text(Position(generation, number))


POSITION: Final = _position(_LATEST)
"""The position of the notebook as ``fill`` leaves it."""

EARLIER_POSITION: Final = _position(_LATEST // 2)
"""A position halfway its history."""

FOREIGN_POSITION: Final = _position(_LATEST, generation=bytes(16))
"""A position of another generation, as from before a restore."""


def fill(database: Database, path: Path) -> UUID:
    """Write the known notebook into a new database.

    Its history has each kind of thing, new, changed and removed, by a user
    with a member, by one without, and by the notebook itself.

    Args:
        database: The open database, with nothing in it.
        path: Its file.

    Returns:
        The user Alice, who has a member in ``CAMPAIGN_ID``.
    """
    # Past the writer, which writes nothing but changes.
    with closing(sqlite3.connect(path)) as connection, connection:
        connection.execute("UPDATE generation SET value = ?", (_GENERATION,))
    alice = find_or_add_user(database, issuer=ISSUER, subject="alice")
    guest = find_or_add_user(database, issuer=ISSUER, subject="guest")
    _add_users(database)
    for user_id, preferred_username in zip((alice, *USER_IDS), PREFERRED_USERNAMES, strict=True):
        keep_claims(database, user_id, UserClaims(preferred_username.title(), preferred_username))
    _add_campaigns(database, alice)
    _add_campaigns_to_correct(database, alice)
    _add_entities(database, alice)
    _correct_one(database, alice)
    _add_sessions(database, alice)
    _add_entries(database, alice)
    _change_some(database, guest)
    latest = rows(database, CHANGE)[-1]["number"]
    assert latest == _LATEST, "fill makes another number of changes than _LATEST says"
    return alice


def _add_users(database: Database) -> None:
    # Not by a login, which gives each an identifier of its own.
    with record_change(database, user_id=None, campaign_id=None) as write:
        for user_id in USER_IDS:
            write.add(USER, {"id": user_id, "issuer": ISSUER, "subject": str(user_id)})


def _add_campaigns(database: Database, alice: UUID) -> None:
    for campaign_id, list_id in ((CAMPAIGN_ID, LIST_ID), (OTHER_CAMPAIGN_ID, OTHER_LIST_ID)):
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            write.add(
                CAMPAIGN,
                {
                    "id": campaign_id,
                    "name": "The Salt Road",
                    "archived": 0,
                    "first_session_number": 1,
                },
            )
            _add_list(write, campaign_id, list_id)
            if campaign_id == CAMPAIGN_ID:
                for place, another in enumerate(LIST_IDS_TO_CORRECT[1:], start=2):
                    _add_list(write, campaign_id, another, place=place)
    with record_change(database, user_id=None, campaign_id=CAMPAIGN_ID) as write:
        members = ((_known(5, 1), "Alice", alice), *((each, "Bram", None) for each in MEMBER_IDS))
        for member_id, name, user_id in members:
            write.add(
                MEMBER,
                {
                    "id": member_id,
                    "campaign_id": CAMPAIGN_ID,
                    "name": name,
                    "user_id": user_id,
                    "archived": 0,
                },
            )
    with record_change(database, user_id=None, campaign_id=CAMPAIGN_ID) as write:
        _add_list(write, CAMPAIGN_ID, _REMOVED_LIST_ID, place=len(LIST_IDS_TO_CORRECT) + 1)


def _add_campaigns_to_correct(database: Database, alice: UUID) -> None:
    for campaign_id in CAMPAIGN_IDS_TO_CORRECT:
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            campaign = {"id": campaign_id, "name": "The Salt Sea", "first_session_number": 1}
            write.add(CAMPAIGN, {**campaign, "archived": 0})
            # The kind of another member's identifier, and a number none of those has.
            member = {"id": _known(5, 100 + (campaign_id.int & 0xFF)), "campaign_id": campaign_id}
            write.add(MEMBER, {**member, "name": "Alice", "user_id": alice, "archived": 0})


def _add_list(write: Write, campaign_id: UUID, list_id: UUID, *, place: int = 1) -> None:
    write.add(
        LIST,
        {
            "id": list_id,
            "campaign_id": campaign_id,
            "name": "Quests" if place == 1 else f"List {place}",
            "place": place,
            "has_checkbox": 1,
            "has_nesting": 0,
            "archived": 0,
        },
    )


def _add_entities(database: Database, alice: UUID) -> None:
    for number, entity_id in enumerate(ENTITY_IDS, start=1):
        request = SentRequest(USED_REQUEST_ID, bytes(32)) if entity_id == ENTITY_IDS[0] else None
        with record_change(
            database, user_id=alice, campaign_id=CAMPAIGN_ID, request=request
        ) as write:
            write.add(
                ENTITY,
                {
                    "id": entity_id,
                    "campaign_id": CAMPAIGN_ID,
                    "list_id": LIST_ID,
                    "title": "The hooded stranger",
                    "summary": "",
                    "parent_id": None if number == 1 else ENTITY_IDS[number // 2 - 1],
                    "deleted": 0,
                },
            )


def _correct_one(database: Database, alice: UUID) -> None:
    corrections: tuple[Mapping[Correctable, str], ...] = (
        {"title": "Aldric"},
        {"summary": "The miller's brother"},
        {"title": "Aldric the miller", "summary": ""},
    )
    for fields in corrections:
        with database.reader.connect() as connection:
            read = read_position(connection)
        correct_entity(
            database,
            EntityCorrection(CAMPAIGN_ID, CORRECTED_ENTITY_ID, fields, based_on=read),
            user_id=alice,
        )


def _add_sessions(database: Database, alice: UUID) -> None:
    with record_change(database, user_id=alice, campaign_id=CAMPAIGN_ID) as write:
        for number in (1, 2):
            write.add(
                SESSION,
                {
                    "id": _known(6, number),
                    "campaign_id": CAMPAIGN_ID,
                    "date": date(2026, 12, 23),
                    "title": None,
                    "place": number,
                },
            )


def _add_entries(database: Database, alice: UUID) -> None:
    with record_change(database, user_id=alice, campaign_id=CAMPAIGN_ID) as write:
        its_entities = (ENTITY_IDS[0], None, *ENTITY_IDS[1:])
        for entry_id, entity_id in zip(ENTRY_IDS, its_entities, strict=True):
            write.add(
                ENTRY,
                {
                    "id": entry_id,
                    "campaign_id": CAMPAIGN_ID,
                    "entity_id": entity_id,
                    "session_id": SESSION_ID,
                    "text": f"He asked for @[e:{CORRECTED_ENTITY_ID}].",
                },
            )


def _change_some(database: Database, guest: UUID) -> None:
    """Change one of each kind, the entity as a user without a member."""
    changed: tuple[tuple[UUID | None, Table, dict[str, object]], ...] = (
        (None, CAMPAIGN, {"id": CAMPAIGN_ID, "archived": 1}),
        # Back in use, or every request that changes something in it would be refused.
        (None, CAMPAIGN, {"id": CAMPAIGN_ID, "archived": 0}),
        (None, MEMBER, {"id": MEMBER_IDS[0], "archived": 1}),
        (None, SESSION, {"id": SESSION_ID, "title": "The road north"}),
        (None, ENTRY, {"id": ENTRY_IDS[0], "text": "He asked for Aldric."}),
        (guest, ENTITY, {"id": CORRECTED_ENTITY_ID, "parent_id": ENTITY_IDS[0], "deleted": 1}),
    )
    for user_id, table, row in changed:
        with record_change(database, user_id=user_id, campaign_id=CAMPAIGN_ID) as write:
            write.change(table, row)
    with record_change(database, user_id=None, campaign_id=CAMPAIGN_ID) as write:
        write.remove(LIST, {"id": _REMOVED_LIST_ID})
    with record_change(database, user_id=None, campaign_id=CAMPAIGN_ID) as write:
        write.remove(SESSION, {"id": _known(6, 2)})
    with record_change(database, user_id=None, campaign_id=CAMPAIGN_ID) as write:
        write.remove(ENTRY, {"id": ENTRY_IDS[2]})
