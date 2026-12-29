# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of adding and correcting text, of first entries, reading, and what the database holds.

How the text grows, which text is blank, and who counts as a writer, is in
``tests/domain/test_entries.py``; when a request is recognised, in ``test_changes.py``;
what a correction shares with that of an entity, in ``test_entities.py``.
"""

from __future__ import annotations

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from threading import Barrier
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError

from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import (
    add_another_campaign,
    add_entity_in,
    add_entry,
    add_member,
    add_session,
)
from tests.support.database import a_request, rows, statements
from whatshisname.domain.entries import BlankTextError
from whatshisname.domain.sessions import ASKS_AFTER, SessionMovedOnError
from whatshisname.storage.changes import (
    RequestIdReusedError,
    SentRequest,
    record_change,
    wall_clock,
)
from whatshisname.storage.engines import open_database
from whatshisname.storage.entities import (
    ChangedSinceError,
    NewEntity,
    NoSuchEntityError,
    NoSuchListError,
    find_entities,
    find_entity_written_by,
)
from whatshisname.storage.entries import (
    AddedText,
    EntryCorrection,
    FirstEntry,
    JournalEntry,
    NoSuchEntryError,
    NoSuchSessionError,
    SavedAndRemovedError,
    TextToAdd,
    Writer,
    add_entity_with_first_entry,
    add_text,
    add_text_within,
    correct_entry,
    find_journal,
    find_latest_sessions,
)
from whatshisname.storage.history import Stretch, read_changes
from whatshisname.storage.reading import Position, read_notebook
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.sessions import SessionStart, find_sessions
from whatshisname.storage.tables import (
    CHANGE,
    ENTITY,
    ENTITY_VERSION,
    ENTRY,
    ENTRY_VERSION,
    LIST,
    MEMBER,
    SESSION,
    SESSION_VERSION,
)
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import Mapping
    from pathlib import Path

    from sqlalchemy import Table

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium

TONIGHT = date(2026, 12, 23)


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """A campaign with a list."""
    return add_another_campaign(database, 1)


def test_an_entry_is_stored_with_its_version(database: Database, campaign_id: UUID) -> None:
    mill = add_entity_in(database, campaign_id)
    session_id = add_session(database, campaign_id, on=TONIGHT)
    typed = "  The wheel turns.\r\n\r\nNobody is *there*. \n"

    entry_id = add_entry(database, campaign_id, entity_id=mill, session_id=session_id, text=typed)

    entry = {
        "id": entry_id,
        "campaign_id": campaign_id,
        "entity_id": mill,
        "session_id": session_id,
        "text": typed,
    }
    number = rows(database, CHANGE)[-1]["number"]
    assert rows(database, ENTRY) == [entry]
    assert rows(database, ENTRY_VERSION) == [{**entry, "change_number": number, "removed": 0}]


@pytest.mark.parametrize(
    ("of_an_entity", "refused_by"),
    [
        pytest.param(True, r"entry\.entity_id, entry\.session_id", id="an entity's journal"),
        pytest.param(False, r"entry\.campaign_id, entry\.session_id", id="the campaign's own"),
    ],
)
def test_a_journal_has_one_entry_for_a_session(
    database: Database, campaign_id: UUID, *, of_an_entity: bool, refused_by: str
) -> None:
    mill, stranger = (add_entity_in(database, campaign_id) for _ in range(2))
    tonight, later = (add_session(database, campaign_id, on=TONIGHT, place=n) for n in (1, 2))
    journal = mill if of_an_entity else None
    for entity_id, session_id in (
        (mill, tonight),
        (stranger, tonight),
        (None, tonight),
        (journal, later),
    ):
        add_entry(database, campaign_id, entity_id=entity_id, session_id=session_id, text="Seen.")

    with pytest.raises(IntegrityError, match=refused_by):
        add_entry(database, campaign_id, entity_id=journal, session_id=tonight, text="Again.")

    assert [each["text"] for each in rows(database, ENTRY)] == ["Seen."] * 4


@pytest.mark.parametrize("elsewhere", ["entity", "session"])
def test_an_entry_is_in_the_campaign_of_its_entity_and_its_session(
    database: Database, campaign_id: UUID, elsewhere: str
) -> None:
    another = add_another_campaign(database, 1)
    entity_id = add_entity_in(database, another if elsewhere == "entity" else campaign_id)
    session_id = add_session(
        database, another if elsewhere == "session" else campaign_id, on=TONIGHT
    )

    with pytest.raises(IntegrityError, match="FOREIGN KEY"):
        add_entry(database, campaign_id, entity_id=entity_id, session_id=session_id, text="Seen.")

    assert rows(database, ENTRY) == []


@pytest.mark.parametrize("named", [ENTITY, SESSION], ids=["entity", "session"])
def test_what_an_entry_names_cannot_be_removed(
    database: Database, campaign_id: UUID, named: Table
) -> None:
    mill = add_entity_in(database, campaign_id)
    session_id = add_session(database, campaign_id, on=TONIGHT)
    add_entry(database, campaign_id, entity_id=mill, session_id=session_id, text="Seen.")
    [thing] = rows(database, named)

    with (
        pytest.raises(IntegrityError, match="FOREIGN KEY"),
        record_change(database, user_id=None, campaign_id=campaign_id) as write,
    ):
        write.remove(named, {"id": thing["id"]})

    assert rows(database, named) == [thing]


def test_a_database_from_before_entries_keeps_what_it_has(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0009")
    anna, campaign, quests, stranger, tonight = (uuid7() for _ in range(5))
    entity = (stranger.bytes, campaign.bytes, quests.bytes, "The hooded stranger", "", None, 0)
    session = (tonight.bytes, campaign.bytes, "2026-12-23", None, 1)
    with closing(sqlite3.connect(path)) as older, older:
        for table, row in (
            ("user", (anna.bytes, "https://login.example.org", "a")),
            (
                "change",
                (1, campaign.bytes, anna.bytes, "2026-12-23T20:14:07.312Z", b"r" * 16, b"f" * 32),
            ),
            ("campaign", (campaign.bytes, "The Salt Road", 0, 1)),
            ("list", (quests.bytes, campaign.bytes, "Quests", 1, 1, 0)),
            ("entity", entity),
            ("entity_version", (*entity, 1, 0)),
            ("session", session),
            ("session_version", (*session, 1, 0)),
        ):
            places = ", ".join("?" * len(row))
            older.execute(f"INSERT INTO {table} VALUES ({places})", row)  # noqa: S608 -- the names above
    kept = (CHANGE, ENTITY, ENTITY_VERSION, SESSION, SESSION_VERSION)
    with closing(open_database(path)) as database:
        before = [rows(database, table) for table in kept]

    apply_revisions(path)

    with closing(open_database(path)) as database:
        assert [rows(database, table) for table in kept] == before
        assert rows(database, ENTRY) == []
        add_entry(database, campaign, entity_id=stranger, session_id=tonight, text="Asked.")
        assert [each["entity_id"] for each in rows(database, ENTRY)] == [stranger]


def test_entries_from_before_their_index_are_found_as_changes_of_their_entity(
    tmp_path: Path,
) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0010")
    campaign, quests, stranger, mill, tonight, asked = (uuid7() for _ in range(6))
    entry = (asked.bytes, campaign.bytes, stranger.bytes, tonight.bytes)
    with closing(sqlite3.connect(path)) as older, older:
        for number in (1, 2, 3):
            change = (number, campaign.bytes, None, "2026-12-23T20:14:07.312Z", None, None)
            older.execute("INSERT INTO change VALUES (?, ?, ?, ?, ?, ?)", change)
        for table, row in (
            ("campaign", (campaign.bytes, "The Salt Road", 0, 1)),
            ("list", (quests.bytes, campaign.bytes, "Quests", 1, 1, 0)),
            ("session", (tonight.bytes, campaign.bytes, "2026-12-23", None, 1)),
            ("entry", (*entry, "Asked. Twice.")),
            ("entry_version", (*entry, "Asked.", 2, 0)),
            ("entry_version", (*entry, "Asked. Twice.", 3, 0)),
        ):
            places = ", ".join("?" * len(row))
            older.execute(f"INSERT INTO {table} VALUES ({places})", row)  # noqa: S608 -- the names above
        for entity_id in (stranger, mill):
            entity = (entity_id.bytes, campaign.bytes, quests.bytes, "Someone", "", None, 0)
            older.execute("INSERT INTO entity VALUES (?, ?, ?, ?, ?, ?, ?)", entity)
            version = (*entity, 1, 0)
            older.execute("INSERT INTO entity_version VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", version)
    kept = (CHANGE, ENTITY, ENTITY_VERSION, SESSION, ENTRY, ENTRY_VERSION)
    with closing(open_database(path)) as database:
        before = [rows(database, table) for table in kept]

    apply_revisions(path)

    with closing(open_database(path)) as database:
        assert [rows(database, table) for table in kept] == before
        with database.reader.connect() as connection:
            found = find_entities(connection, campaign)
            stretch = Stretch(campaign, entity_id=stranger)
            changes, _more = read_changes(connection, stretch, at_most=5)
    assert [(each["id"], each["last_change"]) for each in found] == [(stranger, 3), (mill, 1)]
    assert [each.number for each in changes] == [3, 2, 1]


@pytest.fixture
def creaking(database: Database, campaign_id: UUID) -> TextToAdd:
    """What someone hears at the mill tonight; nothing of it is saved yet."""
    mill = add_entity_in(database, campaign_id)
    tonight = add_session(database, campaign_id, on=TONIGHT)
    return TextToAdd(campaign_id, mill, tonight, " It creaks. \n")


def test_the_first_text_makes_the_entry_in_a_change_of_the_users(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    added = add_text(database, creaking, user_id=anna, request=a_request())

    assert not added.already_saved
    assert rows(database, ENTRY) == [
        {
            "id": added.entry_id,
            "campaign_id": creaking.campaign_id,
            "entity_id": creaking.entity_id,
            "session_id": creaking.session,
            "text": " It creaks. \n",
        }
    ]
    change = rows(database, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (creaking.campaign_id, anna)
    [version] = rows(database, ENTRY_VERSION)
    assert version["change_number"] == change["number"]


def test_more_text_goes_in_that_entry_and_in_no_other(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    stranger = add_entity_in(database, creaking.campaign_id)
    later = add_session(database, creaking.campaign_id, on=TONIGHT, place=2)
    first, *others = (
        add_text(database, addition, user_id=anna, request=a_request()).entry_id
        for addition in (
            creaking,
            replace(creaking, entity_id=stranger),
            replace(creaking, session=later),
        )
    )

    again = add_text(
        database, replace(creaking, text="It burns."), user_id=anna, request=a_request()
    )

    tonight = rows(database, SESSION)[0]["id"]
    assert again == AddedText(
        creaking.entity_id, first, tonight, session_started=False, already_saved=False
    )
    assert {each["id"]: each["text"] for each in rows(database, ENTRY)} == {
        first: " It creaks. \n\n\nIt burns.",
        **dict.fromkeys(others, " It creaks. \n"),
    }


def test_two_members_who_add_at_once_both_keep_their_text_in_the_order_of_the_writes(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    bram = find_or_add_user(database, issuer="https://login.example.org", subject="b")
    typed, together = {anna: "It creaks.", bram: "It burns."}, Barrier(2)

    def arrive(user_id: UUID) -> AddedText:
        """Add what this user typed."""
        addition = replace(creaking, text=typed[user_id])
        together.wait(timeout=30)
        return add_text(database, addition, user_id=user_id, request=a_request())

    with ThreadPoolExecutor(2) as threads:
        answers = list(threads.map(arrive, typed))

    first, second = (typed[each["user_id"]] for each in rows(database, CHANGE)[-2:])
    assert {first, second} == set(typed.values())
    [entry] = rows(database, ENTRY)
    assert entry["text"] == f"{first}\n\n{second}"
    into = AddedText(
        creaking.entity_id,
        entry["id"],
        entry["session_id"],
        session_started=False,
        already_saved=False,
    )
    assert answers == [into] * 2
    assert [each["text"] for each in rows(database, ENTRY_VERSION)] == [first, entry["text"]]


def test_a_repeat_adds_nothing_and_gives_the_entry_also_after_others_added(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    request = a_request()
    first = add_text(database, creaking, user_id=anna, request=request)
    add_text(database, replace(creaking, text="It burns."), user_id=anna, request=a_request())
    before = rows(database, CHANGE)

    # As if the session were no longer there: it is not looked at.
    gone = replace(creaking, session=uuid7())
    repeats = [add_text(database, gone, user_id=anna, request=request) for _ in range(2)]

    assert repeats == [replace(first, already_saved=True)] * 2
    assert rows(database, CHANGE) == before
    [entry] = rows(database, ENTRY)
    assert entry["text"] == " It creaks. \n\n\nIt burns."


def test_the_entity_another_request_wrote_about_can_be_found_from_the_refusal(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    request = a_request()
    add_text(database, creaking, user_id=anna, request=request)

    with pytest.raises(RequestIdReusedError) as refused:
        add_text(
            database,
            replace(creaking, text="It burns."),
            user_id=anna,
            request=SentRequest(request.request_id, b"b" * 32),
        )

    with database.reader.connect() as connection:
        entity = find_entity_written_by(connection, refused.value.number)
    assert entity is not None
    assert entity["id"] == creaking.entity_id


@pytest.mark.parametrize(
    ("unknown", "refusal"), [("entity_id", NoSuchEntityError), ("session", NoSuchSessionError)]
)
def test_an_entity_or_session_of_no_or_another_campaign_is_refused_and_the_request_forgotten(
    database: Database,
    creaking: TextToAdd,
    anna: UUID,
    unknown: str,
    refusal: type[Exception],
) -> None:
    another = add_another_campaign(database, 1)
    elsewhere = {
        "entity_id": add_entity_in(database, another),
        "session": add_session(database, another, on=TONIGHT),
    }
    request = a_request()

    for wrong in (uuid7(), elsewhere[unknown]):
        # Blank as well: where the text goes is looked at first.
        named: dict[str, Any] = {unknown: wrong, "text": " "}
        with pytest.raises(refusal):
            add_text(database, replace(creaking, **named), user_id=anna, request=request)

    assert rows(database, ENTRY) == []
    assert not add_text(database, creaking, user_id=anna, request=request).already_saved


def test_blank_text_makes_no_entry(database: Database, creaking: TextToAdd, anna: UUID) -> None:
    blank, request = replace(creaking, text=" \n"), a_request()
    before = rows(database, CHANGE)

    with pytest.raises(BlankTextError):
        add_text(database, blank, user_id=anna, request=request)

    assert rows(database, ENTRY) == []
    assert rows(database, CHANGE) == before


def starting_after(addition: TextToAdd, follows: UUID | None) -> TextToAdd:
    """The same text, for the session that follows this one."""
    return replace(addition, session=SessionStart(addition.campaign_id, follows, TONIGHT))


def test_text_and_the_session_it_starts_are_one_change(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    changes = len(rows(database, CHANGE))

    added = add_text(
        database, starting_after(creaking, tonight["id"]), user_id=anna, request=a_request()
    )

    [_, made] = rows(database, SESSION)
    [entry] = rows(database, ENTRY)
    assert added == AddedText(
        creaking.entity_id, entry["id"], made["id"], session_started=True, already_saved=False
    )
    assert (entry["session_id"], entry["text"]) == (made["id"], creaking.text)
    assert len(rows(database, CHANGE)) == changes + 1
    [version] = rows(database, ENTRY_VERSION)
    assert version["change_number"] == rows(database, SESSION_VERSION)[-1]["change_number"]


def test_text_goes_into_the_one_session_started_since(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)

    added = add_text(database, starting_after(creaking, None), user_id=anna, request=a_request())

    assert (added.session_id, added.session_started) == (tonight["id"], False)
    assert rows(database, SESSION) == [tonight]
    assert [each["session_id"] for each in rows(database, ENTRY)] == [tonight["id"]]


def test_a_start_with_text_does_not_go_into_a_session_that_started_20_hours_ago(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    evening = datetime(2026, 12, 30, 20, 0, tzinfo=UTC)
    campaign_id, [known] = creaking.campaign_id, rows(database, SESSION)
    since = add_session(database, campaign_id, on=date(2026, 12, 30), clock=FakeWallClock(evening))
    text, request = starting_after(creaking, known["id"]), a_request()

    def arrive(at: datetime) -> None:
        """Have the text arrive when the server's clock says this."""
        with record_change(
            database,
            user_id=anna,
            campaign_id=campaign_id,
            request=request,
            clock=FakeWallClock(at),
        ) as write:
            add_text_within(write, text)

    before = [rows(database, table) for table in (SESSION, ENTRY, CHANGE)]
    with pytest.raises(SessionMovedOnError):
        arrive(evening + ASKS_AFTER)
    assert [rows(database, table) for table in (SESSION, ENTRY, CHANGE)] == before

    # The same request, which was not remembered.
    arrive(evening + ASKS_AFTER - timedelta(milliseconds=1))
    assert [each["session_id"] for each in rows(database, ENTRY)] == [since]


def test_a_repeat_is_answered_as_saved_also_once_its_session_started_20_hours_ago(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    campaign_id, [known] = creaking.campaign_id, rows(database, SESSION)
    evening = wall_clock() - ASKS_AFTER
    since = add_session(database, campaign_id, on=TONIGHT, place=2, clock=FakeWallClock(evening))
    text, request = starting_after(creaking, known["id"]), a_request()
    with record_change(
        database,
        user_id=anna,
        campaign_id=campaign_id,
        request=request,
        clock=FakeWallClock(evening + timedelta(hours=1)),
    ) as write:
        add_text_within(write, text)
    before = rows(database, CHANGE)

    # As a new request it is refused now.
    with pytest.raises(SessionMovedOnError):
        add_text(database, text, user_id=anna, request=a_request())
    again = add_text(database, text, user_id=anna, request=request)

    assert (again.session_id, again.session_started, again.already_saved) == (since, False, True)
    assert rows(database, CHANGE) == before


def test_two_texts_at_once_that_start_the_same_session_make_one_and_both_stay(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    together = Barrier(2)

    def arrive(text: str) -> AddedText:
        """Add this text for the session after tonight's."""
        addition = replace(starting_after(creaking, tonight["id"]), text=text)
        together.wait(timeout=30)
        return add_text(database, addition, user_id=anna, request=a_request())

    with ThreadPoolExecutor(2) as threads:
        answers = list(threads.map(arrive, ("It creaks.", "It burns.")))

    [_, made] = rows(database, SESSION)
    [entry] = rows(database, ENTRY)
    assert entry["session_id"] == made["id"]
    assert sorted(entry["text"].split("\n\n")) == ["It burns.", "It creaks."]
    assert sorted(answers, key=lambda each: each.session_started) == [
        AddedText(
            creaking.entity_id,
            entry["id"],
            made["id"],
            session_started=started,
            already_saved=False,
        )
        for started in (False, True)
    ]


def test_a_repeat_starts_nothing_and_says_what_the_first_did_also_after_others_started(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    starting = starting_after(creaking, tonight["id"])
    request, another = a_request(), a_request()
    first = add_text(database, starting, user_id=anna, request=request)
    for place in (3, 4):
        add_session(database, creaking.campaign_id, on=TONIGHT, place=place)
    before = rows(database, CHANGE)

    # As a new request it is refused now: nobody can tell which session it means.
    with pytest.raises(SessionMovedOnError):
        add_text(database, starting, user_id=anna, request=another)
    again = add_text(database, starting, user_id=anna, request=request)

    assert first.session_started
    assert again == replace(first, already_saved=True)
    assert rows(database, CHANGE) == before


@pytest.mark.parametrize(
    ("wrong", "refusal"),
    [({"entity_id": uuid7()}, NoSuchEntityError), ({"text": " "}, BlankTextError)],
    ids=["an unknown entity", "blank"],
)
def test_a_text_that_is_refused_starts_no_session(
    database: Database,
    creaking: TextToAdd,
    anna: UUID,
    wrong: dict[str, Any],
    refusal: type[Exception],
) -> None:
    before = rows(database, SESSION)
    starting = replace(starting_after(creaking, before[0]["id"]), **wrong)
    request = a_request()

    with pytest.raises(refusal):
        add_text(database, starting, user_id=anna, request=request)

    assert rows(database, SESSION) == before


@pytest.fixture
def stranger(database: Database, campaign_id: UUID) -> NewEntity:
    """Someone the group meets tonight; nothing of them is saved yet."""
    [quests] = [each for each in rows(database, LIST) if each["campaign_id"] == campaign_id]
    return NewEntity(campaign_id, quests["id"], "The hooded stranger", "")


def everything(database: Database) -> list[list[dict[str, Any]]]:
    """All that a first entry can leave behind."""
    return [rows(database, table) for table in (ENTITY, SESSION, ENTRY, CHANGE)]


def test_an_entity_its_first_entry_and_the_session_it_starts_are_one_change(
    database: Database, creaking: TextToAdd, stranger: NewEntity, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    entities, sessions, _, changes = everything(database)
    start = SessionStart(stranger.campaign_id, tonight["id"], TONIGHT)

    added = add_entity_with_first_entry(
        database, stranger, FirstEntry(start, " Asked. \n"), user_id=anna, request=a_request()
    )

    [*mill, entity] = rows(database, ENTITY)
    [*_, made] = rows(database, SESSION)
    [entry] = rows(database, ENTRY)
    assert (mill, len(rows(database, SESSION))) == (entities, len(sessions) + 1)
    assert (entity["title"], entity["list_id"]) == (stranger.title, stranger.list_id)
    assert (entry["entity_id"], entry["session_id"]) == (entity["id"], made["id"])
    assert entry["text"] == " Asked. \n"
    assert added == AddedText(
        entity["id"], entry["id"], made["id"], session_started=True, already_saved=False
    )
    [change] = rows(database, CHANGE)[len(changes) :]
    assert (change["campaign_id"], change["user_id"]) == (creaking.campaign_id, anna)
    with database.reader.connect() as connection:
        stretch = Stretch(stranger.campaign_id, entity_id=entity["id"])
        [read], more = read_changes(connection, stretch, at_most=5)
        first, *_ = find_entities(connection, stranger.campaign_id)
    # Once and whole in the entity's own history, and on top of the list order.
    assert (read.number, more) == (change["number"], False)
    assert [(each.kind, each.thing_id) for each in read.versions] == [
        ("entity", entity["id"]),
        ("session", made["id"]),
        ("entry", entry["id"]),
    ]
    assert first["id"] == entity["id"]


def test_a_first_entry_for_an_older_session_makes_that_one_the_entitys_latest(
    database: Database, creaking: TextToAdd, stranger: NewEntity, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    add_session(database, creaking.campaign_id, on=TONIGHT, place=2)

    added = add_entity_with_first_entry(
        database, stranger, FirstEntry(tonight["id"], "Asked."), user_id=anna, request=a_request()
    )

    assert (added.session_id, added.session_started) == (tonight["id"], False)
    assert latest_sessions(database, creaking.campaign_id) == {added.entity_id: tonight["id"]}


def test_a_repeat_of_an_entity_with_its_first_entry_adds_nothing_whatever_came_since(
    database: Database, creaking: TextToAdd, stranger: NewEntity, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    start = SessionStart(stranger.campaign_id, tonight["id"], TONIGHT)
    first_entry, request = FirstEntry(start, "Asked."), a_request()
    first = add_entity_with_first_entry(
        database, stranger, first_entry, user_id=anna, request=request
    )
    for place in (3, 4):
        add_session(database, creaking.campaign_id, on=TONIGHT, place=place)
    more = replace(creaking, entity_id=first.entity_id, session=first.session_id)
    add_text(database, more, user_id=anna, request=a_request())
    before = everything(database)

    # As a new request it is refused now: nobody can tell which session it means.
    with pytest.raises(SessionMovedOnError):
        add_entity_with_first_entry(
            database, stranger, first_entry, user_id=anna, request=a_request()
        )
    # As if the list were no longer there: it is not looked at.
    gone = replace(stranger, list_id=uuid7())
    again = add_entity_with_first_entry(database, gone, first_entry, user_id=anna, request=request)

    assert first.session_started
    assert again == replace(first, already_saved=True)
    assert everything(database) == before


@pytest.mark.parametrize("wrong", ["the list", "the session", "the start", "the text"])
def test_nothing_is_left_of_an_entity_whose_first_entry_or_list_is_refused(
    database: Database, stranger: NewEntity, anna: UUID, wrong: str
) -> None:
    campaign_id = stranger.campaign_id
    _, latest = (add_session(database, campaign_id, on=TONIGHT, place=place) for place in (1, 2))
    start = SessionStart(campaign_id, latest, TONIGHT)
    # Which of the two sessions it means, nobody can tell.
    unclear = replace(start, follows=None)
    asked = FirstEntry(start, "Asked.")
    new, first_entry, refusal = {
        "the list": (replace(stranger, list_id=uuid7()), asked, NoSuchListError),
        "the session": (stranger, replace(asked, session=uuid7()), NoSuchSessionError),
        "the start": (stranger, replace(asked, session=unclear), SessionMovedOnError),
        "the text": (stranger, replace(asked, text=" \n"), BlankTextError),
    }[wrong]
    before, request = everything(database), a_request()

    with pytest.raises(refusal):
        add_entity_with_first_entry(database, new, first_entry, user_id=anna, request=request)

    assert everything(database) == before
    # The request is forgotten, so the user can send it again, put right.
    saved = add_entity_with_first_entry(database, stranger, asked, user_id=anna, request=request)
    assert not saved.already_saved


def journal(database: Database, campaign_id: UUID, entity_id: UUID) -> list[JournalEntry]:
    """Read an entity's journal."""
    with database.reader.connect() as connection:
        return find_journal(
            connection, campaign_id, entity_id, find_sessions(connection, campaign_id)
        )


def test_a_journal_has_the_entries_of_its_entity_in_the_order_of_the_sessions(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    campaign_id, mill = creaking.campaign_id, creaking.entity_id
    tonight = rows(database, SESSION)[0]["id"]
    # Added after tonight's, and before it in the campaign's order.
    missed = add_session(database, campaign_id, on=date(2026, 12, 16))
    later = add_session(database, campaign_id, on=TONIGHT, place=2)
    add_session(database, campaign_id, on=TONIGHT, place=3)
    entries = {
        session_id: add_text(
            database,
            replace(creaking, session=session_id),
            user_id=anna,
            request=a_request(),
        ).entry_id
        for session_id in (later, tonight, missed)
    }
    stranger = add_entity_in(database, campaign_id)
    for another in (stranger, None):
        add_entry(database, campaign_id, entity_id=another, session_id=tonight, text="Elsewhere.")

    assert journal(database, campaign_id, mill) == [
        JournalEntry(entries[session_id], session_id, " It creaks. \n", [], [Writer(anna, None)])
        for session_id in (missed, tonight, later)
    ]
    assert journal(database, campaign_id, add_entity_in(database, campaign_id)) == []


def test_an_entry_has_the_present_names_of_the_members_of_each_user_who_wrote_it(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    campaign_id = creaking.campaign_id
    bram, guest = (
        find_or_add_user(database, issuer="https://login.example.org", subject=subject)
        for subject in ("b", "guest")
    )
    member = add_member(database, campaign_id, name="Anna", user_id=anna, archived=0)
    add_member(database, campaign_id, name="Bram", user_id=bram, archived=1)
    add_member(database, campaign_id, name="Carla", user_id=None, archived=0)
    # A member a user has elsewhere is not theirs here.
    elsewhere = add_another_campaign(database)
    add_member(database, elsewhere, name="Another Guest", user_id=guest, archived=0)
    for user_id in (bram, anna, guest, bram):
        added = add_text(database, creaking, user_id=user_id, request=a_request())
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.change(ENTRY, {"id": added.entry_id, "text": "It creaks."})
        write.change(MEMBER, {"id": UUID(member), "name": "Annie"})

    [entry] = journal(database, campaign_id, creaking.entity_id)

    assert entry.written_by == [Writer(bram, "Bram"), Writer(anna, "Annie"), Writer(guest, None)]


def test_an_entry_names_a_user_once_for_each_member_they_had_as_they_wrote_it(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    campaign_id = creaking.campaign_id
    # Two members may have the same name, so it is not by name that they are told apart.
    first, second, third = (
        add_member(database, campaign_id, name=name, user_id=user_id, archived=0)
        for name, user_id in (("Anna", anna), ("Zoë", None), ("Anna", None))
    )
    for before, after in ((first, second), (second, third), (third, first)):
        add_text(database, creaking, user_id=anna, request=a_request())
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            write.change(MEMBER, {"id": UUID(before), "user_id": None})
            write.change(MEMBER, {"id": UUID(after), "user_id": anna})
    # As the first again, which names nobody anew.
    add_text(database, creaking, user_id=anna, request=a_request())

    [entry] = journal(database, campaign_id, creaking.entity_id)

    assert entry.written_by == [Writer(anna, "Anna"), Writer(anna, "Zoë"), Writer(anna, "Anna")]


def test_a_longer_journal_takes_no_more_queries(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    add_text(database, creaking, user_id=anna, request=a_request())
    with statements(database) as for_one:
        journal(database, creaking.campaign_id, creaking.entity_id)
    for place in range(2, 6):
        another = add_session(database, creaking.campaign_id, on=TONIGHT, place=place)
        addition = replace(creaking, session=another)
        for _ in range(2):
            add_text(database, addition, user_id=anna, request=a_request())

    with statements(database) as for_five:
        entries = journal(database, creaking.campaign_id, creaking.entity_id)

    assert len(entries) == 5
    assert len(for_five) == len(for_one)


def latest_sessions(database: Database, campaign_id: UUID) -> Mapping[UUID, UUID]:
    """Read the latest session of each entity of a campaign."""
    with database.reader.connect() as connection:
        return find_latest_sessions(connection, campaign_id, find_sessions(connection, campaign_id))


def test_the_latest_session_is_the_last_in_the_campaigns_order_not_the_one_written_last(
    database: Database, campaign_id: UUID
) -> None:
    # Sessions, and entries, are added in another order than the campaign's.
    third, second, first = (
        add_session(database, campaign_id, on=on, place=place)
        for on, place in ((TONIGHT, 2), (TONIGHT, 1), (date(2026, 12, 16), 1))
    )
    mill, stranger, key, unwritten = (add_entity_in(database, campaign_id) for _ in range(4))
    for entity_id, session_id in (
        (mill, second),
        (mill, third),
        (mill, first),
        (stranger, second),
        (stranger, first),
        (key, first),
        # The campaign's own journal is no entity's.
        (None, third),
    ):
        add_entry(database, campaign_id, entity_id=entity_id, session_id=session_id, text="Seen.")
    another = add_another_campaign(database, 1)
    elsewhere, its_session = (
        add_entity_in(database, another),
        add_session(database, another, on=TONIGHT),
    )
    add_entry(database, another, entity_id=elsewhere, session_id=its_session, text="Seen.")

    found = latest_sessions(database, campaign_id)

    assert found == {mill: third, stranger: second, key: first}
    assert unwritten not in found


def test_the_latest_sessions_of_all_entities_take_one_query(
    database: Database, campaign_id: UUID
) -> None:
    tonight = add_session(database, campaign_id, on=TONIGHT)
    entities = [add_entity_in(database, campaign_id) for _ in range(5)]
    for entity_id in entities:
        add_entry(database, campaign_id, entity_id=entity_id, session_id=tonight, text="Seen.")

    with database.reader.connect() as connection:
        sessions = find_sessions(connection, campaign_id)
        with statements(database) as sent:
            found = find_latest_sessions(connection, campaign_id, sessions)

    assert found == dict.fromkeys(entities, tonight)
    assert len(sent) == 1


def position(database: Database) -> Position:
    """The position of the notebook as it is now."""
    with read_notebook(database) as reading:
        return reading.position


@pytest.fixture
def burning(database: Database, creaking: TextToAdd, anna: UUID) -> EntryCorrection:
    """A correction of what is written about the mill, read as it is now; not saved yet."""
    added = add_text(database, creaking, user_id=anna, request=a_request())
    return EntryCorrection(
        creaking.campaign_id, added.entry_id, " It burns. \n", position(database)
    )


def emptying(correction: EntryCorrection, database: Database) -> EntryCorrection:
    """The same entry read as it is now, and left without text."""
    return replace(correction, text=" \n", based_on=position(database))


def test_a_correction_replaces_the_whole_text_in_a_change_of_the_users(
    database: Database, creaking: TextToAdd, burning: EntryCorrection
) -> None:
    bram = find_or_add_user(database, issuer="https://login.example.org", subject="b")
    [before] = rows(database, ENTRY)

    entity_id = correct_entry(database, burning, user_id=bram)

    assert entity_id == creaking.entity_id
    [entry] = rows(database, ENTRY)
    assert entry == {**before, "text": " It burns. \n"}
    change = rows(database, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (creaking.campaign_id, bram)
    number = change["number"]
    assert rows(database, ENTRY_VERSION)[-1] == {**entry, "change_number": number, "removed": 0}


@pytest.mark.parametrize("text", [" It burns. \n", " "], ids=["another text", "emptying it"])
def test_a_correction_that_arrives_twice_succeeds_and_changes_nothing(
    database: Database, burning: EntryCorrection, anna: UUID, text: str
) -> None:
    correction = replace(burning, text=text)
    first = correct_entry(database, correction, user_id=anna)
    before = rows(database, CHANGE)

    again = correct_entry(database, correction, user_id=anna)
    # As after a restore: a text that is there already is no conflict, whatever was read.
    unknown = correct_entry(database, replace(correction, based_on=None), user_id=anna)

    assert first == again == unknown
    assert rows(database, CHANGE) == before


def test_a_correction_of_a_text_that_was_added_to_since_is_refused_with_all_of_it(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    more = replace(creaking, text="It rattles.")
    add_text(database, more, user_id=anna, request=a_request())
    before = rows(database, CHANGE)

    with pytest.raises(ChangedSinceError) as refused:
        correct_entry(database, burning, user_id=anna)

    assert refused.value.present == {"text": " It creaks. \n\n\nIt rattles."}
    assert refused.value.position == position(database)
    assert rows(database, CHANGE) == before
    # What the user then chooses is based on what the refusal showed.
    correct_entry(database, replace(burning, based_on=refused.value.position), user_id=anna)
    assert [each["text"] for each in rows(database, ENTRY)] == [burning.text]


def test_emptying_a_text_that_was_changed_since_is_refused(
    database: Database, burning: EntryCorrection, anna: UUID
) -> None:
    correct_entry(database, burning, user_id=anna)
    empty = replace(burning, text="")

    with pytest.raises(ChangedSinceError) as refused:
        correct_entry(database, empty, user_id=anna)

    assert refused.value.present == {"text": burning.text}
    assert len(rows(database, ENTRY)) == 1


def test_an_emptied_entry_is_gone_and_its_versions_stay(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    campaign_id, mill = creaking.campaign_id, creaking.entity_id
    earlier = add_session(database, campaign_id, on=date(2026, 12, 16))
    seen = replace(creaking, session=earlier)
    add_text(database, seen, user_id=anna, request=a_request())
    stranger = add_entity_in(database, campaign_id)
    [entry] = [each for each in rows(database, ENTRY) if each["id"] == burning.entry_id]

    correct_entry(database, emptying(burning, database), user_id=anna)

    assert [each.session_id for each in journal(database, campaign_id, mill)] == [earlier]
    assert latest_sessions(database, campaign_id) == {mill: earlier}
    number = rows(database, CHANGE)[-1]["number"]
    versions = [each for each in rows(database, ENTRY_VERSION) if each["id"] == entry["id"]]
    assert [each["removed"] for each in versions] == [0, 1]
    assert versions[-1] == {**entry, "change_number": number, "removed": 1}
    # It is the last change of its entity, which so comes first.
    with database.reader.connect() as connection:
        order = [each["id"] for each in find_entities(connection, campaign_id)]
        changes, _more = read_changes(connection, Stretch(campaign_id, entity_id=mill), at_most=1)
    assert order == [mill, stranger]
    assert [each.number for each in changes] == [number]


def test_an_entity_whose_only_entry_is_emptied_has_no_journal_and_no_latest_session(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    correct_entry(database, emptying(burning, database), user_id=anna)

    assert journal(database, creaking.campaign_id, creaking.entity_id) == []
    assert latest_sessions(database, creaking.campaign_id) == {}


def test_a_correction_of_an_entry_emptied_since_is_refused_and_can_then_bring_it_back(
    database: Database, burning: EntryCorrection, anna: UUID
) -> None:
    [entry] = rows(database, ENTRY)
    correct_entry(database, emptying(burning, database), user_id=anna)

    # Also with the very text it had, which its last version still has.
    for correction in (burning, replace(burning, text=entry["text"])):
        with pytest.raises(ChangedSinceError) as refused:
            correct_entry(database, correction, user_id=anna)
        assert refused.value.present == {"text": ""}
    assert rows(database, ENTRY) == []

    correct_entry(database, replace(burning, based_on=refused.value.position), user_id=anna)
    assert rows(database, ENTRY) == [{**entry, "text": burning.text}]


def test_an_entry_emptied_and_written_again_with_the_same_words_counts_as_changed(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    correct_entry(database, emptying(burning, database), user_id=anna)
    add_text(database, creaking, user_id=anna, request=a_request())

    with pytest.raises(ChangedSinceError) as refused:
        correct_entry(database, burning, user_id=anna)

    assert refused.value.present == {"text": creaking.text}


def test_an_entry_there_never_was_or_of_another_campaign_or_of_no_entity_is_not_corrected(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    [tonight] = rows(database, SESSION)
    own = add_entry(
        database,
        creaking.campaign_id,
        entity_id=None,
        session_id=tonight["id"],
        text="It rained.",
    )
    before = rows(database, CHANGE)

    for wrong in (
        replace(burning, entry_id=uuid7()),
        replace(burning, campaign_id=add_another_campaign(database, 1)),
        replace(burning, entry_id=own),
    ):
        with pytest.raises(NoSuchEntryError):
            correct_entry(database, wrong, user_id=anna)

    # Only the other campaign was added.
    assert len(rows(database, CHANGE)) == len(before) + 1


def test_of_two_corrections_at_once_the_second_is_refused_with_the_first(
    database: Database, burning: EntryCorrection, anna: UUID
) -> None:
    together = Barrier(2)

    def arrive(text: str) -> str | UUID | None:
        """Give the entry this text, and say what it had instead when that is refused."""
        correction = replace(burning, text=text)
        together.wait(timeout=30)
        try:
            correct_entry(database, correction, user_id=anna)
        except ChangedSinceError as refused:
            now: str = refused.present["text"]
            return now
        return None

    with ThreadPoolExecutor(2) as threads:
        burned, emptied = threads.map(arrive, ("It burns.", ""))

    now = "".join(each["text"] for each in rows(database, ENTRY))
    assert (burned, emptied) == ((None, now) if now else ("", None))
    assert len(rows(database, ENTRY_VERSION)) == 2


def test_writing_again_after_an_entry_was_emptied_continues_it(
    database: Database, creaking: TextToAdd, burning: EntryCorrection, anna: UUID
) -> None:
    bram = find_or_add_user(database, issuer="https://login.example.org", subject="b")
    stranger = replace(creaking, entity_id=add_entity_in(database, creaking.campaign_id))
    correct_entry(database, emptying(burning, database), user_id=bram)

    again = add_text(
        database, replace(creaking, text="It rattles."), user_id=anna, request=a_request()
    )
    another = add_text(database, stranger, user_id=anna, request=a_request())

    assert again.entry_id == burning.entry_id
    assert another.entry_id != burning.entry_id
    [entry] = journal(database, creaking.campaign_id, creaking.entity_id)
    # Nothing of the emptied text, though all of its writers.
    assert entry.text == "It rattles."
    assert [each.user_id for each in entry.written_by] == [anna, bram]


def test_a_repeat_of_a_text_whose_entry_was_emptied_is_refused_until_that_is_written_again(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    request = a_request()
    first = add_text(database, creaking, user_id=anna, request=request)
    correction = EntryCorrection(creaking.campaign_id, first.entry_id, "", position(database))
    correct_entry(database, correction, user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(SavedAndRemovedError):
        add_text(database, creaking, user_id=anna, request=request)
    assert rows(database, CHANGE) == before

    add_text(database, replace(creaking, text="Again."), user_id=anna, request=a_request())
    again = add_text(database, creaking, user_id=anna, request=request)
    assert again == replace(first, already_saved=True)
    assert [each["text"] for each in rows(database, ENTRY)] == ["Again."]


def test_a_repeat_of_an_entity_whose_first_entry_was_emptied_gives_the_entity(
    database: Database, stranger: NewEntity, anna: UUID
) -> None:
    start = SessionStart(stranger.campaign_id, None, TONIGHT)
    asked, request = FirstEntry(start, "Asked."), a_request()
    first = add_entity_with_first_entry(database, stranger, asked, user_id=anna, request=request)
    correction = EntryCorrection(stranger.campaign_id, first.entry_id, "", position(database))
    correct_entry(database, correction, user_id=anna)

    again = add_entity_with_first_entry(database, stranger, asked, user_id=anna, request=request)

    assert first.session_started
    assert again == replace(first, already_saved=True)
    assert rows(database, ENTRY) == []


def test_a_first_arrival_is_answered_though_its_entry_is_emptied_before_the_answer_is_read(
    database: Database, creaking: TextToAdd, anna: UUID
) -> None:
    def empty_it(_connection: object) -> None:
        """Empty the entry as someone else does, once the text is saved."""
        with record_change(database, user_id=None, campaign_id=creaking.campaign_id) as write:
            write.remove(ENTRY, {"id": write.connection.scalar(select(ENTRY.c.id))})

    # The write is done before the reader is first asked for a connection.
    event.listen(database.reader, "engine_connect", empty_it, once=True)
    added = add_text(database, creaking, user_id=anna, request=a_request())

    first, emptied = rows(database, ENTRY_VERSION)
    assert (first["removed"], emptied["removed"], rows(database, ENTRY)) == (0, 1, [])
    assert added == AddedText(
        creaking.entity_id,
        first["id"],
        first["session_id"],
        session_started=False,
        already_saved=False,
    )
