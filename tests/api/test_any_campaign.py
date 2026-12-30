# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what an admin corrects about a campaign they are not part of.

It is what a member corrects, which ``test_correcting_a_campaign.py`` has, but
for the number of the first session. That an admin gets nothing else of the
campaign is in ``test_who_may_ask.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import uuid7

import pytest

from tests.support.campaigns import add_member, add_session, let_in, user_named
from tests.support.database import rows
from whatshisname.api.campaigns import NO_SUCH_CAMPAIGN
from whatshisname.api.problems import CHANGED_SINCE, INVALID_REQUEST
from whatshisname.storage.tables import CHANGE

if TYPE_CHECKING:
    from uuid import UUID

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def campaign(notebook: Database, campaign_id: UUID) -> str:
    """The address of the campaign, with a session; bram is part of it and alice, the admin, not."""
    add_member(notebook, campaign_id, name="Bram", user_id=user_named(notebook, "bram"), archived=0)
    add_session(notebook, campaign_id, on=date(2026, 12, 23))
    return f"/api/campaigns/{campaign_id}"


async def position_for(admin: httpx2.AsyncClient) -> str:
    """The position of the one read that shows an admin the campaign's name."""
    position: str = (await admin.get("/api/admin/campaigns")).json()["position"]
    return position


async def test_an_admin_renames_archives_and_brings_back_and_learns_no_number(
    admin: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    campaign: str,
    campaign_id: UUID,
) -> None:
    position = await position_for(admin)
    for fields, name, archived in (
        ({"name": "The Salt Road II"}, "The Salt Road II", False),
        ({"archived": True}, "The Salt Road II", True),
        ({"archived": False}, "The Salt Road II", False),
    ):
        corrected = await admin.patch(campaign, json={"based_on": position, **fields})

        assert corrected.status_code == 200
        position = corrected.json()["position"]
        assert corrected.json()["data"] == {
            "id": str(campaign_id),
            "name": name,
            "archived": archived,
            "first_session_number": None,
            "next_session_number": None,
        }

    assert (await admin.get(campaign)).status_code == 404
    seen = (await brams_phone.get(campaign)).json()["data"]
    assert (seen["name"], seen["first_session_number"]) == ("The Salt Road II", 1)
    changes = (await brams_phone.get(f"{campaign}/changes")).json()["data"][:3]
    assert [each["things"][0]["changed"] for each in changes] == [
        ["archived"],
        ["archived"],
        ["name"],
    ]
    assert [each["made_by"]["name"] for each in changes] == [None] * 3


async def test_an_admin_is_not_told_that_the_group_changed_the_number(
    admin: httpx2.AsyncClient, brams_phone: httpx2.AsyncClient, campaign: str
) -> None:
    before = await position_for(admin)
    said = {"based_on": before, "first_session_number": 7}
    assert (await brams_phone.patch(campaign, json=said)).status_code == 200

    # It is no reason to refuse a new name, and is not named beside one that is refused.
    renamed = await admin.patch(campaign, json={"based_on": before, "name": "II"})
    refused = await admin.patch(campaign, json={"based_on": before, "name": "III"})

    assert renamed.status_code == 200
    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"name": "II"}


@pytest.mark.parametrize(
    ("archived", "said"),
    [
        (False, {"first_session_number": 7}),
        (False, {"first_session_number": 1}),
        (False, {"first_session_number": 7, "name": "II"}),
        (False, {"first_session_number": "seven"}),
        (False, {"first_session_number": 7, "based_on": "of no position"}),
        (False, {"first_session_number": 7, "based_on": None}),
        (True, {"first_session_number": 7}),
        (True, {"first_session_number": 7, "archived": False}),
    ],
    ids=[
        "another number",
        "the number it has",
        "with a name",
        "a number that does not fit",
        "based on nothing known",
        "based on nothing",
        "in an archived campaign",
        "with bringing an archived campaign back",
    ],
)
async def test_a_correction_with_the_number_finds_no_campaign_for_an_admin_who_is_not_part_of_it(
    notebook: Database,
    admin: httpx2.AsyncClient,
    campaign: str,
    archived: bool,  # noqa: FBT001 - a case of the test, not a switch of an interface.
    said: dict[str, Any],
) -> None:
    position = await position_for(admin)
    if archived:
        answer = await admin.patch(campaign, json={"based_on": position, "archived": True})
        position = answer.json()["position"]
    before = rows(notebook, CHANGE)
    body = {"based_on": position, **said}

    refused = await admin.patch(campaign, json=body)
    nowhere = await admin.patch(f"/api/campaigns/{uuid7()}", json=body)

    assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_CAMPAIGN)
    assert (refused.headers, refused.content) == (nowhere.headers, nowhere.content)
    assert rows(notebook, CHANGE) == before


async def test_the_refusal_of_the_number_is_logged(
    admin: httpx2.AsyncClient, campaign: str, caplog: pytest.LogCaptureFixture
) -> None:
    await admin.patch(campaign, json={"first_session_number": 7})

    [refusal] = [each for each in caplog.messages if "not part of the campaign" in each]
    assert refusal.endswith(f"PATCH {campaign}")


@pytest.mark.parametrize(
    ("content", "content_type"),
    [
        ('["first_session_number"]', "application/json"),
        ('"first_session_number"', "application/json"),
        ("first_session_number", "text/plain"),
        ("[" * 1_000_000, "text/plain"),
    ],
    ids=["an array", "a text", "no JSON", "deeper than Python reads"],
)
async def test_a_body_that_has_no_fields_is_a_mistake_of_an_admins_as_of_anyones(
    admin: httpx2.AsyncClient, campaign: str, content: str, content_type: str
) -> None:
    refused = await admin.patch(campaign, content=content, headers={"Content-Type": content_type})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)


async def test_an_admin_who_is_part_of_the_campaign_corrects_its_number_as_a_member(
    notebook: Database, admin: httpx2.AsyncClient, campaign: str, campaign_id: UUID
) -> None:
    let_in(notebook, campaign_id)
    said = {"based_on": await position_for(admin), "first_session_number": 7}

    corrected = await admin.patch(campaign, json=said)

    assert corrected.status_code == 200
    data = corrected.json()["data"]
    assert (data["first_session_number"], data["next_session_number"]) == (7, 8)
