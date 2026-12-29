# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that serve a campaign's sessions and start one.

The rules of their order, their numbers, the 20 hours and which session a
start means are in ``tests/domain/test_sessions.py``; what a start writes, also
beside another one, is in ``tests/storage/test_sessions.py``.
"""

from datetime import UTC, date, datetime
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest
from sqlalchemy import event, select

from scripts.developer_server import DEVELOPER_ISSUER
from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import add_another_campaign, add_session, let_in
from tests.support.database import another_writing, rows
from whatshisname.api.problems import INVALID_REQUEST, PROBLEM_MEDIA_TYPE, SESSION_MOVED_ON
from whatshisname.api.reads import position_text
from whatshisname.api.writes import CANNOT_SAVE
from whatshisname.storage.changes import record_change
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import SessionStart, start_session
from whatshisname.storage.tables import CHANGE, SESSION
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path

    import httpx2
    from sqlalchemy import Connection

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


async def test_the_sessions_come_in_order_and_only_the_latest_says_when_an_entry_asks(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    campaign_id = add_another_campaign(notebook)
    let_in(notebook, campaign_id)
    # The latest by its date is neither the one added last nor the one started last.
    tonight = add_session(
        notebook,
        campaign_id,
        on=date(2026, 12, 23),
        clock=FakeWallClock(datetime(2026, 12, 23, 20, 14, 7, 312000, tzinfo=UTC)),
    )
    a_week_ago = add_session(
        notebook,
        campaign_id,
        on=date(2026, 12, 16),
        clock=FakeWallClock(datetime(2026, 12, 25, 9, 0, 0, tzinfo=UTC)),
    )
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(SESSION, {"id": a_week_ago, "title": "The Old Mill"})
    with read_notebook(notebook) as reading:
        position = position_text(reading.position)

    response = await notebook_client.get(f"/api/campaigns/{campaign_id}/sessions")

    assert response.status_code == 200
    assert response.json() == {
        "position": position,
        "data": [
            {
                "id": str(a_week_ago),
                "number": 40,
                "date": "2026-12-16",
                "title": "The Old Mill",
                "asks_from": None,
            },
            {
                "id": str(tonight),
                "number": 41,
                "date": "2026-12-23",
                "title": None,
                "asks_from": "2026-12-24T16:14:07.312Z",
            },
        ],
    }


async def test_a_campaign_without_a_session_gives_none(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    campaign_id = add_another_campaign(notebook)
    let_in(notebook, campaign_id)
    response = await notebook_client.get(f"/api/campaigns/{campaign_id}/sessions")
    assert response.status_code == 200
    assert response.json()["data"] == []


async def test_a_session_gets_the_number_its_campaign_said_it_would(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    campaign_id = add_another_campaign(notebook)
    let_in(notebook, campaign_id)
    anna = find_or_add_user(notebook, issuer="https://login.example.org", subject="a")
    address, follows = f"/api/campaigns/{campaign_id}", None
    for expected in (40, 41):
        campaign = (await notebook_client.get(address)).json()["data"]
        assert campaign["next_session_number"] == expected
        assert campaign in (await notebook_client.get("/api/campaigns")).json()["data"]

        start = SessionStart(campaign_id, follows, date(2026, 12, 23))
        follows = start_session(notebook, start, user_id=anna).session_id

        latest = (await notebook_client.get(f"{address}/sessions")).json()["data"][-1]
        assert (latest["id"], latest["number"]) == (str(follows), expected)


TONIGHT = {"follows": None, "date": "2026-12-23"}
"""A start from a phone that knows of no session."""


async def test_a_start_gives_the_session_as_the_others_show_it(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/sessions"

    response = await writer.post(f"{address}/start", json=TONIGHT)

    assert response.status_code == 201
    started = response.json()
    assert (started["data"]["number"], started["data"]["date"]) == (1, "2026-12-23")
    assert started["data"]["asks_from"] is not None
    every = (await writer.get(address)).json()
    assert every == {"position": started["position"], "data": [started["data"]]}
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    assert rows(notebook, CHANGE)[-1]["user_id"] == alice


async def test_a_start_that_follows_the_latest_session_starts_the_next(
    writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/sessions/start"
    first = (await writer.post(address, json=TONIGHT)).json()["data"]

    second = await writer.post(address, json={**TONIGHT, "follows": first["id"]})

    assert (second.status_code, second.json()["data"]["number"]) == (201, 2)


async def test_a_session_that_was_started_already_is_given_with_a_200(
    writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/sessions/start"
    first = await writer.post(address, json=TONIGHT)

    again = await writer.post(address, json={**TONIGHT, "date": "2026-12-24"})

    assert again.status_code == 200
    # The same position: no change was recorded.
    assert again.json() == first.json()


async def test_a_start_is_answered_with_its_own_session_when_another_followed_at_once(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")

    @event.listens_for(notebook.writer, "commit", once=True)
    def follow_it(write: Connection) -> None:
        following = SessionStart(
            campaign_id, write.scalar(select(SESSION.c.id)), date(2026, 12, 23)
        )

        # The request has written its session, and is about to read it.
        @event.listens_for(notebook.reader, "checkout", once=True)
        def start_another(*_: object) -> None:
            start_session(notebook, following, user_id=alice)

    response = await writer.post(f"/api/campaigns/{campaign_id}/sessions/start", json=TONIGHT)

    assert len(rows(notebook, SESSION)) == 2
    assert response.status_code == 201
    assert (response.json()["data"]["number"], response.json()["data"]["asks_from"]) == (1, None)


async def test_a_start_from_too_long_ago_is_refused_with_the_latest_session(
    writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/sessions"
    first = (await writer.post(f"{address}/start", json=TONIGHT)).json()["data"]
    await writer.post(f"{address}/start", json={**TONIGHT, "follows": first["id"]})
    before = (await writer.get(address)).json()

    refused = await writer.post(f"{address}/start", json=TONIGHT)

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": SESSION_MOVED_ON,
        "title": "The campaign has moved on since the session this start follows",
        "status": 409,
        "position": before["position"],
        "data": before["data"][-1],
    }
    assert (await writer.get(address)).json() == before


async def test_a_refusal_in_a_campaign_without_a_session_has_none(
    writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    refused = await writer.post(
        f"/api/campaigns/{campaign_id}/sessions/start", json={**TONIGHT, "follows": str(uuid7())}
    )
    assert (refused.status_code, refused.json()["data"]) == (409, None)


@pytest.mark.parametrize(
    ("body", "place"),
    [
        ({"date": "2026-12-23"}, "follows"),
        ({**TONIGHT, "date": 0}, "date"),
        ({**TONIGHT, "date": "2026-12-23T00:00:00"}, "date"),
        ({**TONIGHT, "date": "2026-02-30"}, "date"),
    ],
    ids=["nothing it follows", "a number", "a moment", "a day that does not exist"],
)
async def test_a_start_that_does_not_fit_is_refused(
    writer: httpx2.AsyncClient, campaign_id: UUID, body: dict[str, Any], place: str
) -> None:
    response = await writer.post(f"/api/campaigns/{campaign_id}/sessions/start", json=body)
    assert response.json()["type"] == INVALID_REQUEST
    assert [mistake["place"] for mistake in response.json()["errors"]] == [["body", place]]


async def test_a_start_the_database_cannot_take_can_be_sent_again(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, tmp_path: Path
) -> None:
    address = f"/api/campaigns/{campaign_id}/sessions/start"
    with another_writing(notebook, tmp_path / "notebook.db"):
        busy = await writer.post(address, json=TONIGHT)
    retried = await writer.post(address, json=TONIGHT)

    assert (busy.status_code, busy.json()["detail"]) == (503, CANNOT_SAVE)
    assert retried.status_code == 201
