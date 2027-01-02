# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that change a campaign's lists.

What is stored, where a new list stands and when a name is taken are in
``tests/storage/test_lists.py``; how the lists are read, in
``test_campaigns.py``; that only whoever is part of the campaign may ask, and
that an archived one takes no list, in ``test_who_may_ask.py``; and what an
entity or a text gets with a ``request_id`` that added a list, in
``test_new_entities.py``.
"""

from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, let_in, set_archived, user_named
from tests.support.database import rows
from whatshisname.api.problems import (
    CHANGED_SINCE,
    INVALID_REQUEST,
    LAST_LIST_IN_USE,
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
    """The body of a request that adds Ships, with spaces that are not to be touched.

    It says nothing of nesting, as a client from before there was any.
    """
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
        "has_nesting": False,
        "archived": False,
    }
    [change] = rows(notebook, CHANGE)[before:]
    assert change["user_id"] == user_named(notebook, "alice")


async def test_a_list_is_added_with_nesting_and_keeps_it_when_a_correction_leaves_it_out(
    writer: httpx2.AsyncClient, lists: str, ships: dict[str, Any]
) -> None:
    added = (await writer.post(lists, json={**ships, "has_nesting": True})).json()
    assert added["data"]["has_nesting"] is True

    said = {"based_on": added["position"], "has_checkbox": False}
    corrected = await writer.patch(f"{lists}/{added['data']['id']}", json=said)

    assert corrected.json()["data"] == {**added["data"], "has_checkbox": False}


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
        ({"has_nesting": "true"}, "has_nesting"),
        ({"has_nesting": None}, "has_nesting"),
        ({"place": 1}, "place"),
    ],
    ids=[
        "a blank name",
        "a name of control characters",
        "a checkbox as a text",
        "a checkbox null",
        "nesting as a text",
        "nesting null",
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


@pytest.fixture
async def read(writer: httpx2.AsyncClient, lists: str) -> dict[str, Any]:
    """The lists as alice has read them, with the position; the first is Quests."""
    answer: dict[str, Any] = (await writer.get(lists)).json()
    return answer


@pytest.fixture
def quests(lists: str, read: dict[str, Any]) -> str:
    """The address of Quests, which has a checkbox and nesting."""
    return f"{lists}/{read['data'][0]['id']}"


async def test_a_correction_is_answered_with_the_list_as_it_now_is(
    notebook: Database,
    writer: httpx2.AsyncClient,
    lists: str,
    read: dict[str, Any],
    quests: str,
) -> None:
    fields = {"name": " Errands ", "has_checkbox": False, "has_nesting": False}
    said = {"based_on": read["position"], **fields}

    corrected = await writer.patch(quests, json=said)

    assert corrected.status_code == 200
    now = {**read["data"][0], **fields}
    assert corrected.json()["data"] == now
    assert (await writer.get(lists)).json() == {
        "position": corrected.json()["position"],
        "data": [now, *read["data"][1:]],
    }
    assert rows(notebook, CHANGE)[-1]["user_id"] == user_named(notebook, "alice")


async def test_a_correction_of_what_was_changed_since_is_refused_with_only_that(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    said = {"based_on": read["position"], "has_checkbox": False, "has_nesting": False}
    now = (await writer.patch(quests, json=said)).json()

    others = {"name": "Errands", "has_checkbox": True, "has_nesting": True}
    refused = await writer.patch(quests, json={**said, **others})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CHANGED_SINCE,
        "title": "What the correction would overwrite was changed after based_on",
        "status": 409,
        "position": now["position"],
        "data": {"has_checkbox": False, "has_nesting": False},
    }
    assert (await writer.get(lists)).json()["data"][0] == now["data"]


async def test_a_move_is_answered_with_the_list_and_the_others_have_moved_along(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    # A whole number is one however it is written.
    said = {"based_on": read["position"], "place": 3.0, "name": "Errands"}

    moved = await writer.patch(quests, json=said)

    assert moved.status_code == 200
    first, second, third, *others = read["data"]
    now = {**first, "place": 3, "name": "Errands"}
    assert moved.json()["data"] == now
    assert (await writer.get(lists)).json()["data"] == [
        {**second, "place": 1},
        {**third, "place": 2},
        now,
        *others,
    ]


async def test_a_move_of_a_list_that_shifted_since_is_refused_with_its_place(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    now = (await writer.patch(quests, json={"based_on": read["position"], "place": 3})).json()
    places = f"{lists}/{read['data'][1]['id']}"

    refused = await writer.patch(places, json={"based_on": read["position"], "place": 4})

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert (refused.json()["position"], refused.json()["data"]) == (now["position"], {"place": 1})


async def test_a_new_name_of_another_list_in_use_is_refused_with_that_list(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    said = {"based_on": read["position"], "name": "places"}

    refused = await writer.patch(quests, json=said)

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": LIST_NAME_TAKEN,
        "title": "Another list in use has that name",
        "status": 409,
        "position": read["position"],
        "data": read["data"][1],
    }
    assert (await writer.get(lists)).json() == read


async def test_a_list_is_archived_and_brought_back(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    first, *others = read["data"]

    archived = await writer.patch(quests, json={"based_on": read["position"], "archived": True})

    assert archived.status_code == 200
    assert archived.json()["data"] == {**first, "place": 5, "archived": True}
    assert (await writer.get(lists)).json()["data"] == [
        *({**each, "place": each["place"] - 1} for each in others),
        archived.json()["data"],
    ]
    based_on = archived.json()["position"]
    back = await writer.patch(
        quests, json={"based_on": based_on, "archived": False, "place": first["place"]}
    )
    assert (back.status_code, back.json()["data"]) == (200, first)
    assert (await writer.get(lists)).json()["data"] == read["data"]


async def test_archiving_the_last_list_in_use_is_refused(
    notebook: Database, writer: httpx2.AsyncClient, lists: str, read: dict[str, Any], quests: str
) -> None:
    for each in read["data"][1:]:
        set_archived(notebook, UUID(each["id"]))
    before = (await writer.get(lists)).json()

    refused = await writer.patch(quests, json={"based_on": before["position"], "archived": True})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": LAST_LIST_IN_USE,
        "title": "A campaign keeps at least one list in use",
        "status": 409,
    }
    assert (await writer.get(lists)).json() == before


async def test_a_correction_of_whether_a_list_is_archived_can_be_changed_since(
    writer: httpx2.AsyncClient, read: dict[str, Any], quests: str
) -> None:
    said = {"based_on": read["position"], "archived": True}
    await writer.patch(quests, json=said)

    refused = await writer.patch(quests, json={**said, "archived": False})

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"archived": True}


async def test_a_list_that_is_not_there_is_a_404(
    writer: httpx2.AsyncClient, lists: str, read: dict[str, Any]
) -> None:
    said = {"based_on": read["position"], "name": "Errands"}

    refused = await writer.patch(f"{lists}/{uuid7()}", json=said)

    assert refused.status_code == 404
    assert refused.json()["detail"] == "There is no such list in this campaign"


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({}, []),
        ({"name": None}, ["name"]),
        ({"name": " "}, ["name"]),
        ({"has_checkbox": None}, ["has_checkbox"]),
        ({"has_checkbox": 1}, ["has_checkbox"]),
        ({"has_nesting": None}, ["has_nesting"]),
        ({"has_nesting": 1}, ["has_nesting"]),
        ({"place": None}, ["place"]),
        ({"place": "2"}, ["place"]),
        ({"place": True}, ["place"]),
        ({"place": 1.5}, ["place"]),
        ({"place": 0}, ["place"]),
        ({"place": 6}, ["place"]),
        ({"place": 10**400}, ["place"]),
        ({"archived": None}, ["archived"]),
        ({"archived": 1}, ["archived"]),
        ({"archived": True, "place": 1}, []),
    ],
    ids=[
        "no field",
        "no name",
        "a blank name",
        "neither with a checkbox nor without",
        "a checkbox as a number",
        "neither with nesting nor without",
        "nesting as a number",
        "no place",
        "a place as text",
        "a place as true",
        "half a place",
        "a place below 1",
        "a place after the last",
        "a place SQLite cannot hold",
        "neither archived nor in use",
        "archived as a number",
        "archived with a place",
    ],
)
async def test_a_correction_that_does_not_fit_is_refused(
    writer: httpx2.AsyncClient,
    read: dict[str, Any],
    quests: str,
    said: dict[str, Any],
    place: list[str],
) -> None:
    refused = await writer.patch(quests, json={"based_on": read["position"], **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", *place]]
    assert (await writer.get(quests.rpartition("/")[0])).json() == read
