# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what an admin does to the roster of a campaign they are not part of.

It is what a member does to their own, which ``test_members.py`` has. What else
an admin corrects is in ``test_any_campaign.py``. That they get nothing else of
the campaign, and change nothing in an archived one, is in
``test_who_may_ask.py``; whom they are given to link, in
``test_users_to_link.py``.
"""

from typing import TYPE_CHECKING, Any
from uuid import uuid7

import pytest

from tests.support.campaigns import add_member, let_in, user_named
from tests.support.database import rows
from whatshisname.api.campaigns import NO_SUCH_CAMPAIGN
from whatshisname.api.problems import REQUEST_ID_REUSED
from whatshisname.storage.tables import CHANGE

if TYPE_CHECKING:
    from uuid import UUID

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def campaign(campaign_id: UUID) -> str:
    """The address of the campaign, which bram is part of and alice, the admin, is not."""
    return f"/api/campaigns/{campaign_id}"


@pytest.fixture
def bram(notebook: Database, campaign_id: UUID) -> dict[str, Any]:
    """The campaign's one member, as the API gives him."""
    user_id = user_named(notebook, "bram")
    member_id = add_member(notebook, campaign_id, name="Bram", user_id=user_id, archived=0)
    return {
        "id": member_id,
        "name": "Bram",
        "user_id": str(user_id),
        "waits_for": None,
        "archived": False,
    }


async def test_an_admin_adds_a_member_once_and_the_history_has_no_name_for_it(
    admin: httpx2.AsyncClient, brams_phone: httpx2.AsyncClient, campaign: str, bram: dict[str, Any]
) -> None:
    joost = {"request_id": str(uuid7()), "name": "Joost"}

    first = await admin.post(f"{campaign}/members", json=joost)
    again = await admin.post(f"{campaign}/members", json=joost)

    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json() == first.json()
    members = await admin.get(f"{campaign}/members")
    assert members.json() == {
        "position": first.json()["position"],
        "data": [bram, first.json()["data"]],
    }
    [change, *_] = (await brams_phone.get(f"{campaign}/changes")).json()["data"]
    assert [each["id"] for each in change["things"]] == [first.json()["data"]["id"]]
    assert change["made_by"]["name"] is None


async def test_a_request_id_used_before_shows_an_admin_nothing_of_the_campaign(
    admin: httpx2.AsyncClient, campaign: str
) -> None:
    joost = {"request_id": str(uuid7()), "name": "Joost"}
    await admin.post(f"{campaign}/members", json=joost)

    refused = await admin.post(f"{campaign}/members", json={**joost, "name": "Joris"})

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert refused.json()["data"] is None


async def test_an_admin_who_adds_themselves_is_part_of_the_campaign(
    notebook: Database, admin: httpx2.AsyncClient, campaign: str, campaign_id: UUID
) -> None:
    alice = str(user_named(notebook, "alice"))
    before = await admin.get(f"{campaign}/lists")

    added = await admin.post(
        f"{campaign}/members",
        json={"request_id": str(uuid7()), "name": "Alice", "user_id": alice},
    )

    assert (before.status_code, added.status_code) == (404, 201)
    assert (await admin.get(f"{campaign}/lists")).status_code == 200
    own = (await admin.get("/api/campaigns")).json()["data"]
    assert [each["id"] for each in own] == [str(campaign_id)]


@pytest.mark.parametrize("field", ["archived", "user_id"])
async def test_an_admin_lets_in_again_the_last_member_who_put_themselves_out(
    admin: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    campaign: str,
    bram: dict[str, Any],
    field: str,
) -> None:
    his_address = f"{campaign}/members/{bram['id']}"
    position = (await brams_phone.get(f"{campaign}/members")).json()["position"]
    out = {"archived": True, "user_id": None}[field]
    put_out = await brams_phone.patch(his_address, json={"based_on": position, field: out})
    while_out = await brams_phone.get(campaign)

    back = await admin.patch(
        his_address, json={"based_on": put_out.json()["position"], field: bram[field]}
    )

    assert (put_out.status_code, while_out.status_code, back.status_code) == (200, 404, 200)
    assert back.json()["data"] == bram
    assert (await brams_phone.get(campaign)).status_code == 200


async def test_an_admin_whose_own_member_is_archived_brings_themselves_back(
    notebook: Database, admin: httpx2.AsyncClient, campaign: str, campaign_id: UUID
) -> None:
    alices = let_in(notebook, campaign_id, archived=1)
    position = (await admin.get(f"{campaign}/members")).json()["position"]
    while_out = await admin.get(campaign)

    back = await admin.patch(
        f"{campaign}/members/{alices}", json={"based_on": position, "archived": False}
    )

    assert (while_out.status_code, back.status_code) == (404, 200)
    assert (await admin.get(campaign)).status_code == 200


async def test_an_admin_is_told_of_a_campaign_there_is_not_that_there_is_none(
    notebook: Database, admin: httpx2.AsyncClient
) -> None:
    nowhere = f"/api/campaigns/{uuid7()}"
    position = (await admin.get("/api/campaigns")).json()["position"]
    before = rows(notebook, CHANGE)

    # Bodies that fit, so that nothing but the check stops them.
    for refused in (
        await admin.patch(nowhere, json={"based_on": position, "archived": True}),
        await admin.get(f"{nowhere}/members"),
        await admin.get(f"{nowhere}/users"),
        await admin.post(f"{nowhere}/members", json={"request_id": str(uuid7()), "name": "Joost"}),
        await admin.patch(
            f"{nowhere}/members/{uuid7()}", json={"based_on": position, "archived": True}
        ),
    ):
        assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_CAMPAIGN)
    assert rows(notebook, CHANGE) == before
