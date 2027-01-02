# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route that corrects a campaign.

What is stored, and when a correction is refused, is in
``tests/storage/test_campaigns.py``; who may ask, in ``test_who_may_ask.py``;
what an admin who is not part of the campaign corrects, in
``test_any_campaign.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import uuid7

import pytest

from tests.support.campaigns import (
    add_entity_in,
    add_entry,
    add_session,
    user_named,
)
from tests.support.database import rows
from whatshisname.api.problems import (
    CAMPAIGN_ARCHIVED,
    CHANGED_SINCE,
    INVALID_REQUEST,
    PROBLEM_MEDIA_TYPE,
)
from whatshisname.api.schemas import HIGHEST_FIRST_SESSION_NUMBER
from whatshisname.storage.tables import CHANGE, SESSION_VERSION

if TYPE_CHECKING:
    from uuid import UUID

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def address(campaign_id: UUID) -> str:
    """The address of the campaign."""
    return f"/api/campaigns/{campaign_id}"


@pytest.fixture
async def read(writer: httpx2.AsyncClient, address: str) -> dict[str, Any]:
    """The campaign as alice has read it, with the position."""
    answer: dict[str, Any] = (await writer.get(address)).json()
    return answer


async def test_a_correction_is_answered_with_the_campaign_as_it_now_is(
    notebook: Database, writer: httpx2.AsyncClient, address: str, read: dict[str, Any]
) -> None:
    said = {"based_on": read["position"], "name": " The  Salt Road II ", "first_session_number": 0}

    corrected = await writer.patch(address, json=said)

    assert corrected.status_code == 200
    assert corrected.json()["data"] == {
        **read["data"],
        "name": " The  Salt Road II ",
        "first_session_number": 0,
        "next_session_number": 0,
    }
    assert corrected.json() == (await writer.get(address)).json()
    assert rows(notebook, CHANGE)[-1]["user_id"] == user_named(notebook, "alice")


async def test_another_first_number_moves_that_of_every_session_wherever_it_is_given(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    address: str,
) -> None:
    first, second = (add_session(notebook, campaign_id, on=date(2026, 12, day)) for day in (16, 23))
    mill = add_entity_in(notebook, campaign_id)
    for session_id in (first, second):
        add_entry(notebook, campaign_id, entity_id=mill, session_id=session_id, text="It burned.")
    sessions = rows(notebook, SESSION_VERSION)

    async def numbers() -> list[list[int]]:
        """The first one's and the second one's, or the next one's, everywhere they are given."""
        got = {
            part: (await writer.get(f"{address}{part}")).json()["data"]
            for part in (
                "",
                "/sessions",
                f"/entities/{mill}",
                "/entities",
                "/title_matches?typed=mill",
            )
        }
        return [
            [got[""]["first_session_number"], got[""]["next_session_number"]],
            [each["number"] for each in got["/sessions"]],
            [each["session_number"] for each in got[f"/entities/{mill}"]["journal"]],
            [got[f"/entities/{mill}"]["latest_session_number"]],
            [each["latest_session_number"] for each in got["/entities"]],
            [each["latest_session_number"] for each in got["/title_matches?typed=mill"]],
        ]

    assert await numbers() == [[1, 3], [1, 2], [1, 2], [2], [2], [2]]
    read = (await writer.get(address)).json()

    said = {"based_on": read["position"], "first_session_number": 40}
    corrected = await writer.patch(address, json=said)

    assert corrected.json()["data"]["next_session_number"] == 42
    assert await numbers() == [[40, 42], [40, 41], [40, 41], [41], [41], [41]]
    assert rows(notebook, SESSION_VERSION) == sessions


async def test_the_history_says_what_changed_of_the_campaign(
    writer: httpx2.AsyncClient, address: str, read: dict[str, Any]
) -> None:
    said = {"based_on": read["position"], "first_session_number": 7}
    await writer.patch(address, json=said)

    change = (await writer.get(f"{address}/changes")).json()["data"][0]

    assert change["made_by"]["name"] == "Alice"
    assert change["things"] == [
        {
            "kind": "campaign",
            "id": read["data"]["id"],
            "removed": False,
            "changed": ["first_session_number"],
            "value": {"name": "The Salt Road", "archived": False, "first_session_number": 7},
        }
    ]


async def test_a_correction_of_what_was_changed_since_is_refused_with_only_that(
    writer: httpx2.AsyncClient, address: str, read: dict[str, Any]
) -> None:
    said = {"based_on": read["position"], "first_session_number": 7}
    now = (await writer.patch(address, json=said)).json()

    refused = await writer.patch(address, json={**said, "name": "II", "first_session_number": 8})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CHANGED_SINCE,
        "title": "What the correction would overwrite was changed after based_on",
        "status": 409,
        "position": now["position"],
        "data": {"first_session_number": 7},
    }
    assert (await writer.get(address)).json() == now


async def test_the_highest_first_number_is_taken_and_read_back_with_a_session(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, address: str
) -> None:
    add_session(notebook, campaign_id, on=date(2026, 12, 23))
    read = (await writer.get(address)).json()
    highest = HIGHEST_FIRST_SESSION_NUMBER

    said = {"based_on": read["position"], "first_session_number": highest}
    corrected = await writer.patch(address, json=said)

    assert corrected.status_code == 200
    assert corrected.json()["data"]["next_session_number"] == highest + 1


async def test_a_whole_number_is_one_however_it_is_written(
    writer: httpx2.AsyncClient, address: str, read: dict[str, Any]
) -> None:
    said = {"based_on": read["position"], "first_session_number": 7.0}

    corrected = await writer.patch(address, json=said)

    assert corrected.status_code == 200
    assert corrected.json()["data"]["first_session_number"] == 7


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({}, []),
        ({"name": None}, ["name"]),
        ({"name": " "}, ["name"]),
        ({"first_session_number": None}, ["first_session_number"]),
        ({"first_session_number": "7"}, ["first_session_number"]),
        ({"first_session_number": True}, ["first_session_number"]),
        ({"first_session_number": 1.5}, ["first_session_number"]),
        ({"first_session_number": -1}, ["first_session_number"]),
        (
            {"first_session_number": HIGHEST_FIRST_SESSION_NUMBER + 1},
            ["first_session_number"],
        ),
        ({"first_session_number": 10**400}, ["first_session_number"]),
        ({"archived": None}, ["archived"]),
        ({"archived": 1}, ["archived"]),
    ],
    ids=[
        "no field",
        "no name",
        "a blank name",
        "no number",
        "a number as text",
        "a number as true",
        "half a number",
        "a number below 0",
        "a number above the highest",
        "a number SQLite cannot hold",
        "neither archived nor not",
        "archived as a number",
    ],
)
async def test_a_correction_that_does_not_fit_is_refused(
    writer: httpx2.AsyncClient,
    address: str,
    read: dict[str, Any],
    said: dict[str, Any],
    place: list[str],
) -> None:
    refused = await writer.patch(address, json={"based_on": read["position"], **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", *place]]
    assert (await writer.get(address)).json() == read


async def test_a_number_of_more_digits_than_python_reads_is_a_mistake_and_no_failure(
    writer: httpx2.AsyncClient, address: str
) -> None:
    body = f'{{"based_on": "a", "first_session_number": {"9" * 4301}}}'

    refused = await writer.patch(
        address, content=body, headers={"Content-Type": "application/json"}
    )

    # FastAPI's own, before the body is held against the description.
    assert (refused.status_code, refused.headers["content-type"]) == (400, PROBLEM_MEDIA_TYPE)


@pytest.fixture
async def archived(writer: httpx2.AsyncClient, address: str, read: dict[str, Any]) -> str:
    """The position of the campaign once alice has archived it, with another name."""
    said = {"based_on": read["position"], "name": "The End", "archived": True}
    answer = await writer.patch(address, json=said)
    assert answer.status_code == 200
    data = answer.json()["data"]
    assert (data["name"], data["archived"]) == ("The End", True)
    position: str = answer.json()["position"]
    return position


async def test_an_archived_campaign_is_read_and_brought_back(
    writer: httpx2.AsyncClient, address: str, archived: str
) -> None:
    there = (await writer.get(address)).json()
    assert there["data"]["archived"] is True

    back = await writer.patch(address, json={"based_on": archived, "archived": False})

    assert back.status_code == 200
    assert back.json()["data"] == {**there["data"], "archived": False}
    added = await writer.post(f"{address}/members", json={"request_id": str(uuid7()), "name": "B"})
    assert added.status_code == 201


async def test_another_correction_of_an_archived_campaign_is_refused(
    notebook: Database, writer: httpx2.AsyncClient, address: str, archived: str
) -> None:
    before = rows(notebook, CHANGE)

    refused = await writer.patch(address, json={"based_on": archived, "name": "II"})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CAMPAIGN_ARCHIVED,
        "title": "The campaign is archived, and nothing in it changes until it is brought back",
        "status": 409,
    }
    assert rows(notebook, CHANGE) == before


@pytest.mark.usefixtures("archived")
async def test_a_body_that_does_not_fit_is_a_mistake_only_where_it_could_bring_a_campaign_back(
    writer: httpx2.AsyncClient, address: str
) -> None:
    members = f"{address}/members"

    without_position = await writer.patch(address, json={"archived": False})
    of_another_shape = await writer.post(members, json={"title": 1})
    no_json = [
        await writer.request(method, at, content="{", headers={"Content-Type": "application/json"})
        for method, at in (("PATCH", address), ("POST", members))
    ]

    assert without_position.json()["type"] == INVALID_REQUEST
    assert of_another_shape.json()["type"] == CAMPAIGN_ARCHIVED
    assert [each.json()["type"] for each in no_json] == [INVALID_REQUEST] * 2


async def test_a_request_that_arrived_is_refused_when_it_comes_again_after_the_archiving(
    writer: httpx2.AsyncClient, address: str, read: dict[str, Any]
) -> None:
    said = {"request_id": str(uuid7()), "name": "Bram"}
    assert (await writer.post(f"{address}/members", json=said)).status_code == 201
    based_on = read["position"]
    await writer.patch(address, json={"based_on": based_on, "archived": True})

    refused = await writer.post(f"{address}/members", json=said)

    assert (refused.status_code, refused.json()["type"]) == (409, CAMPAIGN_ARCHIVED)


async def test_someone_who_read_it_in_use_does_not_bring_back_what_was_archived_since(
    writer: httpx2.AsyncClient, address: str, read: dict[str, Any], archived: str
) -> None:
    said = {"based_on": read["position"], "archived": False}

    refused = await writer.patch(address, json=said)

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert (refused.json()["position"], refused.json()["data"]) == (archived, {"archived": True})
