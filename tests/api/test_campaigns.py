# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that serve the campaigns, their lists and their members.

That an unknown campaign is a 404 on every route is in
``test_who_may_ask.py``.
"""

from datetime import date
from typing import TYPE_CHECKING

import pytest

from tests.support.campaigns import add_another_campaign, add_member, add_session, let_in
from tests.support.database import rows
from whatshisname.api.reads import position_text
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.tables import LIST
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from uuid import UUID

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def position(notebook: Database) -> str:
    """The position of the notebook as the fixtures leave it."""
    with read_notebook(notebook) as reading:
        return position_text(reading.position)


async def test_the_users_own_campaigns_come_whole_in_the_order_they_were_made(
    notebook: Database, notebook_client: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    another = add_another_campaign(notebook, archived=1)
    add_another_campaign(notebook)
    let_in(notebook, another)
    let_in(notebook, campaign_id)
    add_session(notebook, another, on=date(2026, 12, 23))
    response = await notebook_client.get("/api/campaigns")
    assert response.status_code == 200
    assert response.json()["data"] == [
        {
            "id": str(campaign_id),
            "name": "The Salt Road",
            "archived": False,
            "first_session_number": 1,
            "next_session_number": 1,
        },
        {
            "id": str(another),
            "name": "Another",
            "archived": True,
            "first_session_number": 40,
            "next_session_number": 41,
        },
    ]


async def test_a_user_who_is_part_of_no_campaign_gets_an_empty_list(
    notebook: Database, notebook_client: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    let_in(notebook, campaign_id, archived=1)
    add_member(notebook, add_another_campaign(notebook), name="Anna", user_id=None, archived=0)

    response = await notebook_client.get("/api/campaigns")

    assert (response.status_code, response.json()["data"]) == (200, [])


async def test_a_campaign_comes_with_its_position(
    reader: httpx2.AsyncClient, campaign_id: UUID, position: str
) -> None:
    response = await reader.get(f"/api/campaigns/{campaign_id}")
    assert response.status_code == 200
    assert response.json() == {
        "position": position,
        "data": {
            "id": str(campaign_id),
            "name": "The Salt Road",
            "archived": False,
            "first_session_number": 1,
            "next_session_number": 1,
        },
    }


async def test_the_lists_come_with_what_each_has(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID, position: str
) -> None:
    quests = next(each for each in rows(notebook, LIST) if each["place"] == 1)
    answer = (await reader.get(f"/api/campaigns/{campaign_id}/lists")).json()
    assert answer["position"] == position
    assert answer["data"][0] == {
        "id": str(quests["id"]),
        "name": "Quests",
        "place": 1,
        "has_checkbox": True,
        "has_nesting": False,
        "archived": False,
    }
    assert len(answer["data"]) == 5


async def test_the_lists_are_the_campaigns_own_in_the_order_of_their_places(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    another = add_another_campaign(notebook, 3, 1, 2)
    let_in(notebook, another)
    answer = (await notebook_client.get(f"/api/campaigns/{another}/lists")).json()
    assert [each["name"] for each in answer["data"]] == ["List 1", "List 2", "List 3"]


async def test_the_members_come_with_their_user_and_nothing_of_the_login_service(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    user_id = find_or_add_user(notebook, issuer="https://login.example.org", subject="subject-a")
    zoe = add_member(notebook, campaign_id, name="Zoë", user_id=user_id, archived=0)
    anna = add_member(notebook, campaign_id, name="Anna", user_id=None, archived=1)
    with read_notebook(notebook) as reading:
        position = position_text(reading.position)

    response = await reader.get(f"/api/campaigns/{campaign_id}/members")

    assert response.status_code == 200
    # Who asks is a member too: nobody else can read them.
    alice, me = response.json()["data"][0], (await reader.get("/api/me")).json()
    assert response.json() == {
        "position": position,
        "data": [
            {
                "id": alice["id"],
                "name": "Alice",
                "user_id": me["id"],
                "waits_for": None,
                "archived": False,
            },
            {
                "id": zoe,
                "name": "Zoë",
                "user_id": str(user_id),
                "waits_for": None,
                "archived": False,
            },
            {"id": anna, "name": "Anna", "user_id": None, "waits_for": None, "archived": True},
        ],
    }


async def test_the_members_are_the_campaigns_own(
    notebook: Database, notebook_client: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    another = add_another_campaign(notebook)
    let_in(notebook, another)
    add_member(notebook, campaign_id, name="Anna", user_id=None, archived=0)
    answer = (await notebook_client.get(f"/api/campaigns/{another}/members")).json()
    assert [each["name"] for each in answer["data"]] == ["Alice"]
