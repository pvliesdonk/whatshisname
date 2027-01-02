# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route by which an admin makes a campaign.

What a campaign starts with, that all of it is one change, what a repeat and a
refusal leave, and what each kind of request is found to have added, are in
``tests/storage/test_campaigns.py``; that only an admin may ask, in
``test_admin_routes.py`` and ``test_who_may_ask.py``.
"""

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import httpx2
import pytest

from scripts.developer_server import FixedNameLogin
from tests.support.campaigns import let_in, user_named
from tests.support.database import rows
from whatshisname.api.app import create_app
from whatshisname.api.campaigns import NO_SUCH_CAMPAIGN
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.problems import INVALID_REQUEST, NO_SUCH_USER, REQUEST_ID_REUSED
from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import CAMPAIGN, MEMBER
from whatshisname.storage.users import UserClaims, keep_claims

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]

CAMPAIGNS = "/api/campaigns"
CLIENTS_WORDS = Path(__file__).parents[2] / "client" / "messages" / "en.json"


@pytest.fixture
async def bram(notebook: Database) -> AsyncIterator[httpx2.AsyncClient]:
    """A client whose user is bram, who is no admin and part of no campaign."""
    transport = httpx2.ASGITransport(app=create_app(FixedNameLogin("bram"), notebook))
    async with httpx2.AsyncClient(
        transport=transport, base_url="http://testserver", headers={REQUEST_HEADER: "tests"}
    ) as http:
        yield http


@pytest.fixture
def sea(notebook: Database) -> dict[str, Any]:
    """The body of a request that makes The Salt Sea, whose first member is Bram, a user."""
    return {
        "request_id": str(uuid7()),
        "name": " The Salt Sea ",
        "first_member": {"name": "Bram", "user_id": str(user_named(notebook, "bram"))},
    }


async def _read(client: httpx2.AsyncClient, address: str) -> Any:  # noqa: ANN401 -- any JSON
    """What a user reads there."""
    return (await client.get(f"{CAMPAIGNS}{address}")).json()["data"]


async def test_a_campaign_is_its_first_members_alone_and_not_the_admins(
    admin: httpx2.AsyncClient, bram: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    made = await admin.post(CAMPAIGNS, json=sea)

    assert made.status_code == 201
    campaign = made.json()["data"]
    assert campaign == {
        "id": campaign["id"],
        "name": sea["name"],
        "archived": False,
        "first_session_number": 1,
        "next_session_number": 1,
    }
    read = (await bram.get(CAMPAIGNS)).json()
    assert read == {"position": made.json()["position"], "data": [campaign]}
    its_lists = await _read(bram, f"/{campaign['id']}/lists")
    assert [each["name"] for each in its_lists][::4] == ["Quests", "Loot"]
    [member] = await _read(bram, f"/{campaign['id']}/members")
    assert (member["name"], member["user_id"]) == ("Bram", sea["first_member"]["user_id"])
    assert await _read(admin, "") == []
    refused = await admin.get(f"{CAMPAIGNS}/{campaign['id']}")
    assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_CAMPAIGN)


async def test_it_starts_with_what_the_sheet_that_makes_it_says(
    admin: httpx2.AsyncClient, bram: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    campaign = (await admin.post(CAMPAIGNS, json=sea)).json()["data"]

    *names, last = [each["name"] for each in await _read(bram, f"/{campaign['id']}/lists")]
    said = json.loads(CLIENTS_WORDS.read_text())["make_campaign_starts"]
    session = campaign["next_session_number"]
    lists = f"{', '.join(names)} and {last}"
    assert said.startswith(f"It starts at Session {session}, with the lists {lists}.")


async def test_an_admin_who_is_the_first_member_makes_it_without_a_members_name(
    notebook: Database, admin: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    alice = str(user_named(notebook, "alice"))
    sea["first_member"] = {"name": "Alice", "user_id": alice}

    made = (await admin.post(CAMPAIGNS, json=sea)).json()

    [change] = await _read(admin, f"/{made['data']['id']}/changes")
    assert change["position"] == made["position"]
    assert change["made_by"] == {"user_id": alice, "name": None}
    assert [each["kind"] for each in change["things"]] == ["campaign", *["list"] * 5, "member"]


async def test_the_first_member_waits_for_a_name_or_is_linked_when_a_user_has_it(
    notebook: Database, admin: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    keep_claims(notebook, user_named(notebook, "bram"), UserClaims("Bram", "bram"))

    for waits_for in ("Bram", "carla"):
        body = {
            "request_id": str(uuid7()),
            "name": "The Salt Sea",
            "first_member": {"name": "One", "waits_for": waits_for},
        }
        assert (await admin.post(CAMPAIGNS, json=body)).status_code == 201

    linked, waiting = rows(notebook, MEMBER)
    assert (str(linked["user_id"]), linked["waits_for"]) == (sea["first_member"]["user_id"], None)
    assert (waiting["user_id"], waiting["waits_for"]) == (None, "carla")


async def test_the_same_request_again_does_not_say_what_changed_since(
    admin: httpx2.AsyncClient, bram: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    first = (await admin.post(CAMPAIGNS, json=sea)).json()
    its_address = f"{CAMPAIGNS}/{first['data']['id']}"
    correction = {"based_on": first["position"], "name": "The Sea", "first_session_number": 7}
    assert (await bram.patch(its_address, json=correction)).status_code == 200

    again = await admin.post(CAMPAIGNS, json=sea)

    assert (again.status_code, again.json()) == (200, first)


async def test_another_request_with_its_request_id_shows_the_campaign_to_its_members_only(
    notebook: Database, admin: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    made = (await admin.post(CAMPAIGNS, json=sea)).json()

    refused = await admin.post(CAMPAIGNS, json={**sea, "name": "The Salt Sea"})

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert (refused.json()["position"], refused.json()["data"]) == (made["position"], None)
    campaign_id = UUID(made["data"]["id"])
    let_in(notebook, campaign_id)
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(CAMPAIGN, {"id": campaign_id, "name": "The Sea"})

    shown = await admin.post(CAMPAIGNS, json={**sea, "name": "The Salt Sea"})

    assert (shown.status_code, shown.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert shown.json()["data"] == {**made["data"], "name": "The Sea"}


async def test_a_request_id_that_made_a_campaign_is_refused_for_a_list_and_shows_nothing(
    notebook: Database, admin: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    sea["first_member"]["user_id"] = str(user_named(notebook, "alice"))
    made = (await admin.post(CAMPAIGNS, json=sea)).json()

    lists = f"{CAMPAIGNS}/{made['data']['id']}/lists"
    ships = {"request_id": sea["request_id"], "name": "Ships", "has_checkbox": False}
    refused = await admin.post(lists, json=ships)

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert refused.json()["data"] is None


async def test_a_request_id_that_added_a_member_is_refused_for_a_campaign_and_shows_nothing(
    notebook: Database, admin: httpx2.AsyncClient, campaign_id: UUID, sea: dict[str, Any]
) -> None:
    let_in(notebook, campaign_id)
    joost = {"request_id": sea["request_id"], "name": "Joost"}
    assert (await admin.post(f"{CAMPAIGNS}/{campaign_id}/members", json=joost)).status_code == 201

    refused = await admin.post(CAMPAIGNS, json=sea)

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert refused.json()["data"] is None


async def test_a_first_member_of_a_user_there_is_not_is_refused(
    admin: httpx2.AsyncClient, sea: dict[str, Any]
) -> None:
    unknown = {**sea, "first_member": {"name": "Bram", "user_id": str(uuid7())}}

    refused = await admin.post(CAMPAIGNS, json=unknown)

    assert (refused.status_code, refused.json()["type"]) == (404, NO_SUCH_USER)


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({"name": "  "}, ["body", "name"]),
        ({"first_member": None}, ["body", "first_member"]),
        ({"first_member": {"name": "Bram"}}, ["body", "first_member"]),
        (
            {"first_member": {"name": "Bram", "user_id": str(UUID(int=1)), "waits_for": "bram"}},
            ["body", "first_member"],
        ),
        (
            {"first_member": {"name": " ", "waits_for": "bram"}},
            ["body", "first_member", "name"],
        ),
        (
            {"first_member": {"name": "Bram", "user_id": None}},
            ["body", "first_member", "user_id"],
        ),
    ],
    ids=["blank-name", "nobody", "no-user", "two-users", "blank-member", "null-user"],
)
async def test_a_campaign_that_does_not_fit_is_refused(
    admin: httpx2.AsyncClient, sea: dict[str, Any], said: dict[str, Any], place: list[str]
) -> None:
    refused = await admin.post(CAMPAIGNS, json={**sea, **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [place]
