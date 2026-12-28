# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of adding an entity with its first entry.

That the entity, the entry and the session it starts are one change or none,
and what a repeat finds: ``tests/storage/test_entries.py``. An entity without a
first entry: ``test_entities.py``. In which ways a text says its session, which
a first entry shares: ``test_adding_text.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import add_session
from tests.support.database import rows
from whatshisname.api.entities import NO_SUCH_SESSION
from whatshisname.api.problems import INVALID_REQUEST, REQUEST_ID_REUSED, SESSION_MOVED_ON
from whatshisname.domain.sessions import ASKS_AFTER
from whatshisname.storage.changes import wall_clock
from whatshisname.storage.tables import CHANGE, ENTITY, ENTRY, LIST

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def entities(campaign_id: UUID) -> str:
    """The address of the campaign's entities."""
    return f"/api/campaigns/{campaign_id}/entities"


@pytest.fixture
def tonight(notebook: Database, campaign_id: UUID) -> str:
    """The campaign's one session."""
    return str(add_session(notebook, campaign_id, on=date(2026, 12, 23)))


@pytest.fixture
def stranger(notebook: Database, tonight: str) -> dict[str, Any]:
    """The body of a request that adds the hooded stranger, met in the session after tonight's."""
    return {
        "request_id": str(uuid7()),
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The hooded stranger",
        "summary": "",
        "first_entry": {
            "start": {"follows": tonight, "date": "2026-12-24"},
            # Markup, and a line break at its end, not to be touched.
            "text": " <b>Asked</b> for the miller. \r\n",
        },
    }


async def test_an_entity_is_added_with_its_entry_and_a_repeat_is_answered_the_same_after_others(
    notebook: Database, writer: httpx2.AsyncClient, entities: str, stranger: dict[str, Any]
) -> None:
    sessions = f"{entities.removesuffix('entities')}sessions"

    first = await writer.post(entities, json=stranger)

    assert first.status_code == 201
    answer = first.json()
    session = (await writer.get(sessions)).json()["data"][-1]
    assert (session["number"], session["date"]) == (2, "2026-12-24")
    read = (await writer.get(f"{entities}/{answer['data']['id']}")).json()
    assert answer == {**read, "session": session, "session_started": True}
    assert answer["data"]["latest_session_number"] == 2
    [entry] = answer["data"]["journal"]
    assert (entry["session_id"], entry["text"]) == (session["id"], stranger["first_entry"]["text"])

    follows = session["id"]
    for _ in range(2):
        start = {"follows": follows, "date": "2026-12-24"}
        follows = (await writer.post(f"{sessions}/start", json=start)).json()["data"]["id"]
    before = rows(notebook, CHANGE)
    again = await writer.post(entities, json=stranger)

    assert again.status_code == 200
    # The session as it is now: no longer the latest, so no entry asks about it.
    assert again.json()["session"] == {**session, "asks_from": None}
    assert again.json()["session_started"] is True
    assert again.json()["data"] == answer["data"]
    assert rows(notebook, CHANGE) == before


async def test_an_entity_whose_first_entry_names_its_session_starts_none(
    writer: httpx2.AsyncClient, entities: str, stranger: dict[str, Any], tonight: str
) -> None:
    stranger["first_entry"] = {"session_id": tonight, "text": "Asked."}

    added = await writer.post(entities, json=stranger)

    assert added.status_code == 201
    assert (added.json()["session"]["id"], added.json()["session_started"]) == (tonight, False)


@pytest.mark.parametrize("change", ["left out", "added", "another text"])
async def test_the_same_request_id_with_another_first_entry_is_refused_with_what_was_added(
    notebook: Database,
    writer: httpx2.AsyncClient,
    entities: str,
    stranger: dict[str, Any],
    change: str,
) -> None:
    without = {name: value for name, value in stranger.items() if name != "first_entry"}
    burning = {**stranger, "first_entry": {**stranger["first_entry"], "text": "It burns."}}
    sent, then = {
        "left out": (stranger, without),
        "added": (without, stranger),
        "another text": (stranger, burning),
    }[change]
    first = await writer.post(entities, json=sent)
    before = rows(notebook, CHANGE)

    refused = await writer.post(entities, json=then)

    assert (first.status_code, refused.status_code) == (201, 409)
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert refused.json()["data"] == first.json()["data"]
    assert rows(notebook, CHANGE) == before


async def test_a_first_entry_whose_start_can_mean_several_is_refused_with_the_latest_session(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    entities: str,
    stranger: dict[str, Any],
) -> None:
    latest = add_session(notebook, campaign_id, on=date(2026, 12, 24))
    stranger["first_entry"]["start"]["follows"] = None

    refused = await writer.post(entities, json=stranger)

    assert (refused.status_code, refused.json()["type"]) == (409, SESSION_MOVED_ON)
    assert refused.json()["data"]["id"] == str(latest)
    assert (rows(notebook, ENTITY), rows(notebook, ENTRY)) == ([], [])


async def test_nothing_is_added_when_the_first_entrys_start_means_a_session_that_is_over(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    entities: str,
    stranger: dict[str, Any],
) -> None:
    last_week = FakeWallClock(wall_clock() - ASKS_AFTER)
    over = add_session(notebook, campaign_id, on=date(2026, 12, 24), clock=last_week)
    before = rows(notebook, CHANGE)

    refused = await writer.post(entities, json=stranger)

    assert (refused.status_code, refused.json()["type"]) == (409, SESSION_MOVED_ON)
    assert refused.json()["data"]["id"] == str(over)
    assert (rows(notebook, ENTITY), rows(notebook, CHANGE)) == ([], before)


async def test_a_session_there_is_not_is_not_found(
    writer: httpx2.AsyncClient, entities: str, stranger: dict[str, Any]
) -> None:
    stranger["first_entry"] = {"session_id": str(uuid7()), "text": "Asked."}

    response = await writer.post(entities, json=stranger)

    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_SESSION)


@pytest.mark.parametrize(
    ("first_entry", "mistake"),
    [
        (None, {"place": ["body", "first_entry"], "kind": "model_attributes_type"}),
        ({"text": "Asked."}, {"place": ["body", "first_entry"], "kind": "value_error"}),
        (
            {"start": {"follows": None, "date": "2026-12-24"}, "text": "\u001c\u001f"},
            {"place": ["body", "first_entry", "text"], "kind": "string_pattern_mismatch"},
        ),
    ],
    ids=["null", "without a session", "blank for the domain only"],
)
async def test_a_first_entry_that_does_not_fit_is_refused_and_adds_no_entity(
    writer: httpx2.AsyncClient,
    entities: str,
    stranger: dict[str, Any],
    first_entry: dict[str, Any] | None,
    mistake: dict[str, Any],
) -> None:
    response = await writer.post(entities, json={**stranger, "first_entry": first_entry})

    assert (response.status_code, response.json()["type"]) == (422, INVALID_REQUEST)
    assert response.json()["errors"] == [mistake]
    assert (await writer.get(entities)).json()["data"] == []
