# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route that adds text to an entity's journal.

How added text joins what is there, and who wrote an entry:
``tests/domain/test_entries.py``. What becomes of two additions at the same
moment, also when both start a session, that a text goes into the session
started since, that a refused one starts none, and which entity and session
are refused: ``tests/storage/test_entries.py``. Which session a start means:
``tests/domain/test_sessions.py``. That only a member writes:
``test_membership.py`` and ``test_conventions.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from scripts.developer_server import DEVELOPER_ISSUER
from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import add_entity_in, add_session
from tests.support.database import another_writing, rows
from whatshisname.api.entities import NO_SUCH_ENTITY, NO_SUCH_SESSION
from whatshisname.api.problems import (
    INVALID_REQUEST,
    PROBLEM_MEDIA_TYPE,
    REQUEST_ID_REUSED,
    SESSION_MOVED_ON,
)
from whatshisname.api.writes import CANNOT_SAVE
from whatshisname.domain.sessions import ASKS_AFTER
from whatshisname.storage.changes import wall_clock
from whatshisname.storage.tables import CHANGE, ENTITY, ENTRY, LIST
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def mill(notebook: Database, campaign_id: UUID) -> str:
    """The address of the Old Mill, which nobody wrote about yet."""
    return f"/api/campaigns/{campaign_id}/entities/{add_entity_in(notebook, campaign_id)}"


@pytest.fixture
def creaking(notebook: Database, campaign_id: UUID) -> dict[str, Any]:
    """The body of a request that adds text for the campaign's one session."""
    return {
        "request_id": str(uuid7()),
        "session_id": str(add_session(notebook, campaign_id, on=date(2026, 12, 23))),
        # Markup, and line breaks at its end, not to be touched.
        "text": " <b>It</b> creaks. \r\n",
    }


async def test_text_is_added_after_what_the_entry_holds(
    notebook: Database, writer: httpx2.AsyncClient, mill: str, creaking: dict[str, Any]
) -> None:
    burning = {**creaking, "request_id": str(uuid7()), "text": "It burns."}
    first = await writer.post(f"{mill}/journal/append", json=burning)

    second = await writer.post(f"{mill}/journal/append", json=creaking)

    assert (first.status_code, second.status_code) == (201, 201)
    [entry] = rows(notebook, ENTRY)
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    assert second.json()["data"]["journal"] == [
        {
            "id": str(entry["id"]),
            "session_id": creaking["session_id"],
            "session_number": 1,
            "text": "It burns.\n\n <b>It</b> creaks. \r\n",
            "mentioned_entities": [],
            "written_by": [{"user_id": str(alice), "name": "Alice"}],
        }
    ]
    [session] = (await writer.get(f"{mill.partition('/entities/')[0]}/sessions")).json()["data"]
    assert second.json() == {
        **(await writer.get(mill)).json(),
        "session": session,
        "session_started": False,
    }


async def test_the_same_request_again_adds_nothing_and_gives_the_entity_as_it_is_now(
    writer: httpx2.AsyncClient, mill: str, creaking: dict[str, Any]
) -> None:
    await writer.post(f"{mill}/journal/append", json=creaking)
    burning = {**creaking, "request_id": str(uuid7()), "text": "It burns."}
    later = await writer.post(f"{mill}/journal/append", json=burning)

    entities, _, entity_id = mill.rpartition("/")
    again = await writer.post(f"{entities}/{entity_id.upper()}/journal/append", json=creaking)

    assert (later.status_code, again.status_code) == (201, 200)
    assert again.json() == later.json()


async def test_the_same_text_for_another_entity_is_refused_with_the_one_it_was_added_to(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    mill: str,
    creaking: dict[str, Any],
) -> None:
    first = await writer.post(f"{mill}/journal/append", json=creaking)
    another = f"/api/campaigns/{campaign_id}/entities/{add_entity_in(notebook, campaign_id)}"

    refused = await writer.post(f"{another}/journal/append", json=creaking)

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert refused.json()["data"] == first.json()["data"]
    assert len(rows(notebook, ENTRY)) == 1


@pytest.mark.parametrize("text_first", [True, False], ids=["the text first", "the entity first"])
async def test_a_request_id_used_for_the_other_kind_of_addition_is_refused_with_its_entity(
    notebook: Database,
    writer: httpx2.AsyncClient,
    mill: str,
    creaking: dict[str, Any],
    *,
    text_first: bool,
) -> None:
    stranger = {
        "request_id": creaking["request_id"],
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The hooded stranger",
        "summary": "",
    }
    sent = [(f"{mill}/journal/append", creaking), (mill.rpartition("/")[0], stranger)]
    if not text_first:
        sent.reverse()

    saved, refused = [await writer.post(address, json=body) for address, body in sent]

    assert (saved.status_code, refused.status_code) == (201, 409)
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert refused.json()["data"] == saved.json()["data"]
    counts = (len(rows(notebook, ENTITY)), len(rows(notebook, ENTRY)))
    assert counts == ((1, 1) if text_first else (2, 0))


async def test_an_entity_or_a_session_there_is_not_is_not_found(
    writer: httpx2.AsyncClient, campaign_id: UUID, mill: str, creaking: dict[str, Any]
) -> None:
    unknown = f"/api/campaigns/{campaign_id}/entities/{uuid7()}"
    no_entity = await writer.post(f"{unknown}/journal/append", json=creaking)
    no_session = await writer.post(
        f"{mill}/journal/append", json={**creaking, "session_id": str(uuid7())}
    )

    assert (no_entity.status_code, no_entity.json()["detail"]) == (404, NO_SUCH_ENTITY)
    assert (no_session.status_code, no_session.json()["detail"]) == (404, NO_SUCH_SESSION)


@pytest.mark.parametrize(
    "blank", [" \u00a0\r\n", "\u001c\u001f"], ids=["for the pattern", "for the domain only"]
)
async def test_blank_text_is_refused(
    notebook: Database,
    writer: httpx2.AsyncClient,
    mill: str,
    creaking: dict[str, Any],
    blank: str,
) -> None:
    response = await writer.post(f"{mill}/journal/append", json={**creaking, "text": blank})

    assert (response.status_code, response.json()["type"]) == (422, INVALID_REQUEST)
    assert response.json()["errors"] == [
        {"place": ["body", "text"], "kind": "string_pattern_mismatch"}
    ]
    assert rows(notebook, ENTRY) == []


def starting(text: dict[str, Any], follows: str | None) -> dict[str, Any]:
    """The same text with a new request_id, and a start in place of its session."""
    kept = {name: value for name, value in text.items() if name != "session_id"}
    start = {"follows": follows, "date": "2026-12-24"}
    return {**kept, "request_id": str(uuid7()), "start": start}


async def test_text_starts_its_session_and_a_repeat_is_answered_the_same_after_later_ones(
    notebook: Database, writer: httpx2.AsyncClient, mill: str, creaking: dict[str, Any]
) -> None:
    sessions = f"{mill.partition('/entities/')[0]}/sessions"
    text = starting(creaking, creaking["session_id"])

    first = await writer.post(f"{mill}/journal/append", json=text)

    assert first.status_code == 201
    session = first.json()["session"]
    assert first.json()["session_started"] is True
    assert (session["number"], session["date"]) == (2, "2026-12-24")
    assert (await writer.get(sessions)).json()["data"][-1] == session
    [entry] = first.json()["data"]["journal"]
    assert (entry["session_id"], entry["text"]) == (session["id"], creaking["text"])

    follows = session["id"]
    for _ in range(2):
        start = {"follows": follows, "date": "2026-12-24"}
        follows = (await writer.post(f"{sessions}/start", json=start)).json()["data"]["id"]
    before = rows(notebook, CHANGE)
    again = await writer.post(f"{mill}/journal/append", json=text)

    assert again.status_code == 200
    # The session as it is now: no longer the latest, so no entry asks about it.
    assert again.json()["session"] == {**session, "asks_from": None}
    assert again.json()["session_started"] is True
    assert again.json()["data"] == first.json()["data"]
    assert rows(notebook, CHANGE) == before


async def test_text_whose_start_can_mean_several_is_refused_with_the_latest_session(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    mill: str,
    creaking: dict[str, Any],
) -> None:
    latest = add_session(notebook, campaign_id, on=date(2026, 12, 24))
    before = rows(notebook, CHANGE)

    refused = await writer.post(f"{mill}/journal/append", json=starting(creaking, None))

    assert (refused.status_code, refused.json()["type"]) == (409, SESSION_MOVED_ON)
    assert refused.json()["data"]["id"] == str(latest)
    assert (rows(notebook, ENTRY), rows(notebook, CHANGE)) == ([], before)


async def test_text_for_a_session_started_since_that_is_over_is_refused_with_that_session(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    mill: str,
    creaking: dict[str, Any],
) -> None:
    last_week = FakeWallClock(wall_clock() - ASKS_AFTER)
    over = add_session(notebook, campaign_id, on=date(2026, 12, 24), clock=last_week)
    before = rows(notebook, CHANGE)

    refused = await writer.post(
        f"{mill}/journal/append", json=starting(creaking, creaking["session_id"])
    )

    assert (refused.status_code, refused.json()["type"]) == (409, SESSION_MOVED_ON)
    sessions = (await writer.get(f"{mill.partition('/entities/')[0]}/sessions")).json()["data"]
    assert refused.json()["data"] == sessions[-1]
    assert refused.json()["data"]["id"] == str(over)
    assert (rows(notebook, ENTRY), rows(notebook, CHANGE)) == ([], before)


START = {"follows": None, "date": "2026-12-24"}


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({}, ["body"]),
        ({"session_id": str(uuid7()), "start": START}, ["body"]),
        ({"session_id": str(uuid7()), "start": None}, ["body", "start"]),
        ({"session_id": None}, ["body", "session_id"]),
        ({"start": {"date": "2026-12-24"}}, ["body", "start", "follows"]),
    ],
    ids=[
        "neither",
        "both",
        "a null start beside it",
        "a null session",
        "no follows",
    ],
)
async def test_a_text_says_its_session_in_exactly_one_way(
    notebook: Database,
    writer: httpx2.AsyncClient,
    mill: str,
    said: dict[str, Any],
    place: list[str],
) -> None:
    body = {"request_id": str(uuid7()), "text": "It creaks.", **said}

    response = await writer.post(f"{mill}/journal/append", json=body)

    assert (response.status_code, response.json()["type"]) == (422, INVALID_REQUEST)
    assert [mistake["place"] for mistake in response.json()["errors"]] == [place]
    assert rows(notebook, ENTRY) == []


async def test_a_database_that_cannot_be_written_is_no_refusal(
    notebook: Database,
    writer: httpx2.AsyncClient,
    mill: str,
    creaking: dict[str, Any],
    tmp_path: Path,
) -> None:
    with another_writing(notebook, tmp_path / "notebook.db"):
        busy = await writer.post(f"{mill}/journal/append", json=creaking)
    retried = await writer.post(f"{mill}/journal/append", json=creaking)

    assert (busy.status_code, busy.json()["detail"]) == (503, CANNOT_SAVE)
    assert retried.status_code == 201
