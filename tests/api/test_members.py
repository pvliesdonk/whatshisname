# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that change a campaign's roster.

What is stored, and that two members may have one name, is in
``tests/storage/test_members.py``; how the members are read, in
``test_campaigns.py``; that only whoever is part of the campaign may ask, in
``test_who_may_ask.py``; and what an entity or a text gets with a
``request_id`` that added a member, in ``test_new_entities.py``.
"""

from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, let_in, user_named
from tests.support.database import rows
from whatshisname.api.problems import INVALID_REQUEST, PROBLEM_MEDIA_TYPE, REQUEST_ID_REUSED
from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import CHANGE, LIST, MEMBER

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def roster(campaign_id: UUID) -> str:
    """The address of the campaign's members."""
    return f"/api/campaigns/{campaign_id}/members"


@pytest.fixture
def joost() -> dict[str, Any]:
    """The body of a request that adds Joost, with spaces that are not to be touched."""
    return {"request_id": str(uuid7()), "name": " Joost  de Wit "}


async def test_a_member_is_added_as_they_were_sent_without_a_user(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    before = len(rows(notebook, CHANGE))

    added = await writer.post(roster, json=joost)

    assert added.status_code == 201
    read = (await writer.get(roster)).json()
    assert added.json() == {"position": read["position"], "data": read["data"][-1]}
    member = added.json()["data"]
    assert member == {
        "id": member["id"],
        "name": joost["name"],
        "user_id": None,
        "archived": False,
    }
    [change] = rows(notebook, CHANGE)[before:]
    assert change["user_id"] == user_named(notebook, "alice")


async def test_the_same_request_again_gives_the_member_as_they_are_now(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    first = (await writer.post(roster, json=joost)).json()["data"]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": UUID(first["id"]), "name": "Joost", "archived": 1})
    before = rows(notebook, CHANGE)

    again = await writer.post(f"/api/campaigns/{str(campaign_id).upper()}/members", json=joost)

    assert again.status_code == 200
    assert again.json()["data"] == {**first, "name": "Joost", "archived": True}
    assert rows(notebook, CHANGE) == before


async def test_another_request_with_its_request_id_is_refused_with_the_member_it_added(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    first = (await writer.post(roster, json=joost)).json()
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json={**joost, "name": "Joost"})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": REQUEST_ID_REUSED,
        "title": "Another request with this request_id was saved before",
        "status": 409,
        **first,
    }
    assert rows(notebook, CHANGE) == before


async def test_a_request_id_that_added_an_entity_is_refused_with_no_member_to_show(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    mill = {
        "request_id": joost["request_id"],
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The Old Mill",
        "summary": "",
    }
    added = await writer.post(f"/api/campaigns/{campaign_id}/entities", json=mill)
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json=joost)

    assert (added.status_code, refused.status_code) == (201, 409)
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert (refused.json()["position"], refused.json()["data"]) == (added.json()["position"], None)
    assert rows(notebook, CHANGE) == before


async def test_a_member_added_to_a_campaign_the_user_was_put_out_of_is_not_shown(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    another = add_another_campaign(notebook)
    let_in(notebook, another)
    await writer.post(roster, json=joost)
    elsewhere = f"/api/campaigns/{another}/members"
    shown = await writer.post(elsewhere, json=joost)
    alice = user_named(notebook, "alice")
    [member] = [
        each
        for each in rows(notebook, MEMBER)
        if (each["campaign_id"], each["user_id"]) == (campaign_id, alice)
    ]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": member["id"], "archived": 1})

    hidden = await writer.post(elsewhere, json=joost)

    assert (shown.status_code, hidden.status_code) == (409, 409)
    assert shown.json()["data"]["name"] == joost["name"]
    assert hidden.json()["data"] is None


async def test_a_blank_name_is_refused(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json={**joost, "name": " \u00a0\t"})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", "name"]]
    assert rows(notebook, CHANGE) == before
