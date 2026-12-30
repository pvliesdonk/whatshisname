# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route with the users whom a member can be linked to.

Which users a member is shown is in ``tests/storage/test_users_to_link.py``;
how names are compared and sorted, in ``tests/storage/test_users.py``; and
that only whoever is part of the campaign may ask, in ``test_who_may_ask.py``.
"""

from typing import TYPE_CHECKING

import httpx2
import pytest

from scripts.developer_server import DEVELOPER_ISSUER
from tests.support.campaigns import add_another_campaign, add_member, let_in, user_named
from tests.support.login import AS_DEVELOPER
from whatshisname.api.admins import Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.api.problems import INVALID_REQUEST
from whatshisname.storage.users import UserClaims, keep_claims

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def address(campaign_id: UUID) -> str:
    """Where the campaign's users to link are."""
    return f"/api/campaigns/{campaign_id}/users"


@pytest.fixture
def bram(notebook: Database) -> UUID:
    """A user who has a name and is part of no campaign."""
    user_id = user_named(notebook, "bram")
    keep_claims(notebook, user_id, UserClaims("Bram", " Bram|b "))
    return user_id


def add_carla(notebook: Database) -> UUID:
    """Add a user who has a name and is part of a campaign that alice is not part of."""
    user_id = user_named(notebook, "carla")
    keep_claims(notebook, user_id, UserClaims("Carla", "carla"))
    add_member(notebook, add_another_campaign(notebook), name="Carla", user_id=user_id, archived=0)
    return user_id


async def test_each_user_has_their_names_and_the_member_they_are_here(
    notebook: Database, reader: httpx2.AsyncClient, address: str, campaign_id: UUID, bram: UUID
) -> None:
    dirk = user_named(notebook, "dirk")
    keep_claims(notebook, dirk, UserClaims("Dirk", None))
    add_member(notebook, campaign_id, name="Dirk the Bold", user_id=dirk, archived=1)
    # Whoever has not logged in since the names are kept is on the roster and not here.
    nameless = user_named(notebook, "nameless")
    add_member(notebook, campaign_id, name="Nameless", user_id=nameless, archived=0)

    answer = await reader.get(address)

    members = (await reader.get(f"/api/campaigns/{campaign_id}/members")).json()
    alices, dirks, _ = members["data"]
    assert answer.status_code == 200
    assert answer.json() == {
        "position": members["position"],
        "data": [
            {
                "id": alices["user_id"],
                "name": "alice",
                "preferred_username": "alice",
                "member": alices,
            },
            {"id": str(bram), "name": "Bram", "preferred_username": " Bram|b ", "member": None},
            {"id": str(dirk), "name": "Dirk", "preferred_username": None, "member": dirks},
        ],
    }


@pytest.mark.usefixtures("bram")
async def test_a_member_is_not_shown_a_user_of_a_campaign_that_is_not_theirs(
    notebook: Database, reader: httpx2.AsyncClient, address: str
) -> None:
    add_carla(notebook)

    users = (await reader.get(address)).json()["data"]

    assert [user["name"] for user in users] == ["alice", "Bram"]


@pytest.mark.usefixtures("bram")
async def test_an_admin_who_is_part_of_the_campaign_is_shown_every_user_with_a_name(
    monkeypatch: pytest.MonkeyPatch, notebook: Database, address: str, campaign_id: UUID
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    let_in(notebook, campaign_id)
    add_carla(notebook)
    user_named(notebook, "nameless")
    app = create_app(AS_DEVELOPER, notebook, Admins(DEVELOPER_ISSUER, frozenset({"alice"})))
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        users = (await http.get(address)).json()["data"]

    assert [user["name"] for user in users] == ["alice", "Bram", "Carla"]


@pytest.mark.usefixtures("bram")
async def test_any_user_is_found_by_their_exact_preferred_username(
    notebook: Database, reader: httpx2.AsyncClient, address: str
) -> None:
    carla = add_carla(notebook)

    found = await reader.get(address, params={"preferred_username": " CARLA "})
    unknown = await reader.get(address, params={"preferred_username": "carl"})

    # Nothing says that she is part of another campaign.
    assert found.json()["data"] == [
        {"id": str(carla), "name": "Carla", "preferred_username": "carla", "member": None}
    ]
    assert (unknown.status_code, unknown.json()["data"]) == (200, [])


async def test_a_user_found_by_that_name_has_the_member_they_are_here(
    reader: httpx2.AsyncClient, address: str
) -> None:
    [alice] = (await reader.get(address, params={"preferred_username": "alice"})).json()["data"]

    assert alice["member"]["name"] == "Alice"


@pytest.mark.parametrize("blank", ["", " ", "\u001c"])
async def test_a_blank_preferred_username_is_refused(
    reader: httpx2.AsyncClient, address: str, blank: str
) -> None:
    refused = await reader.get(address, params={"preferred_username": blank})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)


async def test_no_cache_keeps_who_was_looked_for(reader: httpx2.AsyncClient, address: str) -> None:
    answer = await reader.get(address, params={"preferred_username": "bram"})

    assert answer.headers["cache-control"] == "no-store"
