# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that change a campaign's lists.

What is stored, where a new list stands and when its name is taken are in
``tests/storage/test_lists.py``; how the lists are read, in
``test_campaigns.py``; that only whoever is part of the campaign may ask, and
that an archived one takes no list, in ``test_who_may_ask.py``; and what an
entity or a text gets with a ``request_id`` that added a list, in
``test_new_entities.py``.
"""

from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, let_in, user_named
from tests.support.database import rows
from whatshisname.api.problems import (
    INVALID_REQUEST,
    LIST_NAME_TAKEN,
    PROBLEM_MEDIA_TYPE,
    REQUEST_ID_REUSED,
)
from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import CHANGE, LIST, MEMBER

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def lists(campaign_id: UUID) -> str:
    """The address of the campaign's lists."""
    return f"/api/campaigns/{campaign_id}/lists"


@pytest.fixture
def ships() -> dict[str, Any]:
    """The body of a request that adds Ships, with spaces that are not to be touched."""
    return {"request_id": str(uuid7()), "name": " Ships ", "has_checkbox": True}


async def test_a_list_is_added_as_it_was_sent_and_comes_last(
    notebook: Database, writer: httpx2.AsyncClient, lists: str, ships: dict[str, Any]
) -> None:
    before = len(rows(notebook, CHANGE))

    added = await writer.post(lists, json=ships)

    assert added.status_code == 201
    read = (await writer.get(lists)).json()
    assert added.json() == {"position": read["position"], "data": read["data"][-1]}
    assert added.json()["data"] == {
        "id": added.json()["data"]["id"],
        "name": " Ships ",
        "place": 6,
        "has_checkbox": True,
        "archived": False,
    }
    [change] = rows(notebook, CHANGE)[before:]
    assert change["user_id"] == user_named(notebook, "alice")


async def test_the_same_request_again_gives_the_list_as_it_is_now(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    lists: str,
    ships: dict[str, Any],
) -> None:
    first = (await writer.post(lists, json=ships)).json()["data"]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(LIST, {"id": UUID(first["id"]), "name": "Boats"})
    before = rows(notebook, CHANGE)

    again = await writer.post(f"/api/campaigns/{str(campaign_id).upper()}/lists", json=ships)

    assert again.status_code == 200
    assert again.json()["data"] == {**first, "name": "Boats"}
    assert rows(notebook, CHANGE) == before


async def test_a_name_of_a_list_in_use_is_refused_with_that_list(
    notebook: Database, writer: httpx2.AsyncClient, lists: str, ships: dict[str, Any]
) -> None:
    read = (await writer.get(lists)).json()
    before = rows(notebook, CHANGE)

    refused = await writer.post(lists, json={**ships, "name": " quests"})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": LIST_NAME_TAKEN,
        "title": "Another list in use has that name",
        "status": 409,
        "position": read["position"],
        "data": read["data"][0],
    }
    assert rows(notebook, CHANGE) == before


async def test_another_request_with_its_request_id_is_refused_with_the_list_it_added(
    notebook: Database, writer: httpx2.AsyncClient, lists: str, ships: dict[str, Any]
) -> None:
    first = (await writer.post(lists, json=ships)).json()
    before = rows(notebook, CHANGE)

    refused = await writer.post(lists, json={**ships, "has_checkbox": False})

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert {name: refused.json()[name] for name in ("position", "data")} == first
    assert rows(notebook, CHANGE) == before


async def test_a_request_id_that_added_a_member_is_refused_with_no_list_to_show(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    lists: str,
    ships: dict[str, Any],
) -> None:
    joost = {"request_id": ships["request_id"], "name": "Joost"}
    added = await writer.post(f"/api/campaigns/{campaign_id}/members", json=joost)
    before = rows(notebook, CHANGE)

    refused = await writer.post(lists, json=ships)

    assert (added.status_code, refused.status_code) == (201, 409)
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert (refused.json()["position"], refused.json()["data"]) == (added.json()["position"], None)
    assert rows(notebook, CHANGE) == before


async def test_a_list_added_to_a_campaign_the_user_was_put_out_of_is_not_shown(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    lists: str,
    ships: dict[str, Any],
) -> None:
    another = add_another_campaign(notebook)
    let_in(notebook, another)
    await writer.post(lists, json=ships)
    elsewhere = f"/api/campaigns/{another}/lists"
    shown = await writer.post(elsewhere, json=ships)
    [member] = [each for each in rows(notebook, MEMBER) if each["campaign_id"] == campaign_id]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": member["id"], "archived": 1})

    hidden = await writer.post(elsewhere, json=ships)

    assert (shown.status_code, hidden.status_code) == (409, 409)
    assert shown.json()["data"]["name"] == ships["name"]
    assert hidden.json()["data"] is None


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({"name": " \u00a0\t"}, "name"),
        ({"name": " \u001c\u001f"}, "name"),
        ({"has_checkbox": "true"}, "has_checkbox"),
        ({"has_checkbox": None}, "has_checkbox"),
        ({"place": 1}, "place"),
    ],
    ids=[
        "a blank name",
        "a name of control characters",
        "a checkbox as a text",
        "a checkbox null",
        "a place",
    ],
)
async def test_an_addition_that_does_not_fit_is_refused(
    writer: httpx2.AsyncClient,
    lists: str,
    ships: dict[str, Any],
    said: dict[str, Any],
    place: str,
) -> None:
    before = (await writer.get(lists)).json()

    refused = await writer.post(lists, json={**ships, **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", place]]
    assert (await writer.get(lists)).json() == before
