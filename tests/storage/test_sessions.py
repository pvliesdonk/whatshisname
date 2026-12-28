# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of starting and finding sessions, and of what the database holds of one.

Which session a start means, and where a new one goes, is in
``tests/domain/test_sessions.py``.
"""

from __future__ import annotations

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import UTC, date, datetime
from threading import Barrier
from typing import TYPE_CHECKING
from uuid import UUID, uuid7

import pytest
from sqlalchemy.exc import IntegrityError

from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import add_another_campaign, add_session
from tests.support.database import a_request, rows
from whatshisname.domain.sessions import ASKS_AFTER, SessionMovedOnError
from whatshisname.storage.changes import RequestAlreadySavedError, record_change, wall_clock
from whatshisname.storage.engines import open_database
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.sessions import (
    SessionStart,
    StartedSession,
    find_sessions,
    start_session,
    start_session_within,
)
from whatshisname.storage.tables import (
    CAMPAIGN,
    CHANGE,
    ENTITY,
    ENTITY_VERSION,
    SESSION,
    SESSION_VERSION,
)

if TYPE_CHECKING:
    from pathlib import Path

    from whatshisname.domain.sessions import Session
    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium

TONIGHT, TOMORROW = date(2026, 12, 23), date(2026, 12, 24)


def sessions_of(database: Database, campaign_id: UUID) -> list[Session]:
    """The campaign's sessions, as they are found."""
    with database.reader.connect() as connection:
        return find_sessions(connection, campaign_id)


def test_a_session_is_stored_with_its_version(database: Database) -> None:
    campaign_id = add_another_campaign(database)

    session_id = add_session(database, campaign_id, on=TONIGHT)

    session = {
        "id": session_id,
        "campaign_id": campaign_id,
        "date": TONIGHT,
        "title": None,
        "place": 1,
    }
    number = rows(database, CHANGE)[-1]["number"]
    assert rows(database, SESSION) == [session]
    assert rows(database, SESSION_VERSION) == [{**session, "change_number": number, "removed": 0}]


def test_two_sessions_of_a_campaign_share_a_date_but_not_a_place(database: Database) -> None:
    campaign_id, another = add_another_campaign(database), add_another_campaign(database)
    add_session(database, campaign_id, on=TONIGHT, place=1)
    add_session(database, campaign_id, on=TONIGHT, place=2)
    add_session(database, another, on=TONIGHT, place=1)

    with pytest.raises(IntegrityError, match=r"session\.date, session\.place"):
        add_session(database, campaign_id, on=TONIGHT, place=2)

    assert len(rows(database, SESSION)) == 3


def test_a_database_from_before_sessions_keeps_what_it_has(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0008")
    anna, campaign, quests, stranger = (uuid7() for _ in range(4))
    entity = (stranger.bytes, campaign.bytes, quests.bytes, "The hooded stranger", "", None, 0)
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
        ):
            places = ", ".join("?" * len(row))
            older.execute(f"INSERT INTO {table} VALUES ({places})", row)  # noqa: S608 -- the names above
    with closing(open_database(path)) as database:
        before = [rows(database, table) for table in (CHANGE, ENTITY, ENTITY_VERSION)]

    apply_revisions(path)

    with closing(open_database(path)) as database:
        assert [rows(database, table) for table in (CHANGE, ENTITY, ENTITY_VERSION)] == before
        session_id: UUID = add_session(database, campaign, on=TONIGHT)
        assert [each["id"] for each in rows(database, SESSION)] == [session_id]


def test_a_start_makes_the_next_session_in_a_change_of_the_users(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)

    first = start_session(database, SessionStart(campaign_id, None, TONIGHT), user_id=anna)
    # On the phone that starts it, the date is still that of the session before.
    second = start_session(
        database, SessionStart(campaign_id, first.session_id, TONIGHT), user_id=anna
    )

    assert not first.already_started
    assert not second.already_started
    found = sessions_of(database, campaign_id)
    assert [(each.id, each.date, each.title, each.place) for each in found] == [
        (first.session_id, TONIGHT, None, 1),
        (second.session_id, TONIGHT, None, 2),
    ]
    changes = rows(database, CHANGE)[-2:]
    assert [(each["campaign_id"], each["user_id"]) for each in changes] == [(campaign_id, anna)] * 2
    assert [each.started for each in found] == [each["moment"] for each in changes]


def test_a_start_that_arrives_twice_gives_its_session_and_records_nothing(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)
    latest = add_session(database, campaign_id, on=TONIGHT)
    start = SessionStart(campaign_id, latest, TOMORROW)
    first = start_session(database, start, user_id=anna)
    before = rows(database, CHANGE)

    again = start_session(database, start, user_id=anna)

    assert again == StartedSession(first.session_id, already_started=True)
    assert rows(database, CHANGE) == before


def test_two_starts_at_once_that_follow_the_same_session_make_one(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)
    latest = add_session(database, campaign_id, on=TONIGHT)
    changes, together = len(rows(database, CHANGE)), Barrier(2)

    def arrive(on: date) -> StartedSession:
        """Start a session from a phone with this date."""
        together.wait(timeout=30)
        return start_session(database, SessionStart(campaign_id, latest, on), user_id=anna)

    with ThreadPoolExecutor(2) as threads:
        answers = sorted(
            threads.map(arrive, (TONIGHT, TOMORROW)), key=lambda each: each.already_started
        )

    [_, made] = sessions_of(database, campaign_id)
    assert answers == [StartedSession(made.id, already_started=each) for each in (False, True)]
    assert len(rows(database, CHANGE)) == changes + 1


def test_a_start_that_follows_a_session_of_another_campaign_is_refused(
    database: Database, anna: UUID
) -> None:
    campaign_id, another = add_another_campaign(database), add_another_campaign(database)
    elsewhere = add_session(database, another, on=TONIGHT)
    before = rows(database, CHANGE)

    with pytest.raises(SessionMovedOnError):
        start_session(database, SessionStart(campaign_id, elsewhere, TONIGHT), user_id=anna)

    assert rows(database, CHANGE) == before
    assert sessions_of(database, campaign_id) == []


def test_a_start_within_a_write_is_one_change_with_it_and_repeats_as_it(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)
    start, request = SessionStart(campaign_id, None, TONIGHT), a_request()
    with record_change(database, user_id=anna, campaign_id=campaign_id, request=request) as write:
        started = start_session_within(write, start)
        write.change(CAMPAIGN, {"id": campaign_id, "name": "The Salt Road"})
    [version] = rows(database, SESSION_VERSION)
    assert (version["id"], version["change_number"]) == (started.session_id, write.number)
    assert rows(database, CHANGE)[-1]["number"] == write.number
    next_one = start_session(
        database, SessionStart(campaign_id, started.session_id, TONIGHT), user_id=anna
    )
    start_session(database, SessionStart(campaign_id, next_one.session_id, TONIGHT), user_id=anna)

    # By itself the start would now be refused: two sessions came after it.
    with (
        pytest.raises(RequestAlreadySavedError) as repeated,
        record_change(database, user_id=anna, campaign_id=campaign_id, request=request) as again,
    ):
        start_session_within(again, start)

    assert repeated.value.number == write.number
    assert len(sessions_of(database, campaign_id)) == 3


def test_a_start_by_itself_gives_the_session_started_since_however_long_ago(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)
    long_ago = wall_clock() - 2 * ASKS_AFTER
    last_week = add_session(database, campaign_id, on=TONIGHT, clock=FakeWallClock(long_ago))

    found = start_session(database, SessionStart(campaign_id, None, TONIGHT), user_id=anna)

    assert found == StartedSession(last_week, already_started=True)


def test_a_session_started_when_it_was_made_also_after_a_correction_and_a_clock_set_back(
    database: Database, anna: UUID
) -> None:
    campaign_id = add_another_campaign(database)
    evening = datetime(2026, 12, 23, 20, 14, 7, tzinfo=UTC)
    long_ago = datetime(2020, 1, 1, tzinfo=UTC)
    with record_change(
        database, user_id=anna, campaign_id=campaign_id, clock=FakeWallClock(evening)
    ) as write:
        first = start_session_within(write, SessionStart(campaign_id, None, TONIGHT))

    with record_change(
        database, user_id=anna, campaign_id=campaign_id, clock=FakeWallClock(long_ago)
    ) as write:
        write.change(SESSION, {"id": first.session_id, "title": "The Old Mill"})
        second = start_session_within(write, SessionStart(campaign_id, first.session_id, TONIGHT))

    found = sessions_of(database, campaign_id)
    assert [(each.id, each.started) for each in found] == [
        (first.session_id, evening),
        (second.session_id, long_ago),
    ]
