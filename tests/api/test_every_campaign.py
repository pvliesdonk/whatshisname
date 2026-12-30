# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route with every campaign, which is the admin's.

How the members are counted is in ``tests/storage/test_campaigns.py``; that
only an admin may ask, in ``test_admin_routes.py`` and ``test_who_may_ask.py``.
"""

from typing import TYPE_CHECKING

import pytest

from tests.support.campaigns import add_another_campaign, add_member, let_in, user_named

if TYPE_CHECKING:
    from uuid import UUID

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


async def test_an_admin_who_is_part_of_no_campaign_reads_every_one_and_nothing_of_what_is_in_it(
    notebook: Database, admin: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    another = add_another_campaign(notebook, 1, 2, archived=1)
    bram = user_named(notebook, "bram")
    add_member(notebook, another, name="Bram", user_id=bram, archived=0)
    add_member(notebook, another, name="Cleo", user_id=None, archived=0)

    answer = await admin.get("/api/admin/campaigns")
    of_their_own = (await admin.get("/api/campaigns")).json()

    assert answer.status_code == 200
    # Whole, so that a field more fails too: an admin does not learn what the group does.
    assert answer.json() == {
        "position": of_their_own["position"],
        "data": [
            {
                "id": str(campaign_id),
                "name": "The Salt Road",
                "archived": False,
                "members": 0,
                "linked_members": 0,
            },
            {
                "id": str(another),
                "name": "Another",
                "archived": True,
                "members": 2,
                "linked_members": 1,
            },
        ],
    }


async def test_an_admins_own_campaigns_are_still_those_they_are_part_of(
    notebook: Database, admin: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    add_another_campaign(notebook)
    let_in(notebook, campaign_id)

    own = (await admin.get("/api/campaigns")).json()

    assert [each["id"] for each in own["data"]] == [str(campaign_id)]
