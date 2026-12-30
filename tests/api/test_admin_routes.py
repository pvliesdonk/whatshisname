# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the check that only an admin gets an answer from a route that is the admin's.

No address of theirs has a parameter yet, so one that has is a route made for
the test, on a router that has what ``admin_router`` has. Who is an admin is in
``test_admins.py``, that every route answers as the check has it in
``test_who_may_ask.py``, and what an admin gets in the tests of each route,
``test_every_campaign.py``, ``test_every_user.py`` and ``test_new_campaigns.py``.
"""

import logging
from typing import TYPE_CHECKING

import httpx2
import pytest
from fastapi import APIRouter

from tests.support.campaigns import let_in, user_named
from tests.support.login import AS_DEVELOPER
from whatshisname.api.admins import admin_router
from whatshisname.api.app import create_app
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.problems import NOT_AN_ADMIN, PROBLEM_MEDIA_TYPE

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


def _asking(notebook: Database) -> httpx2.AsyncClient:
    """A client of alice's, who is no admin, of an application with one more admin's route."""
    app = create_app(AS_DEVELOPER, notebook)
    router = APIRouter(prefix="/api", dependencies=admin_router.dependencies)

    @router.get("/things/{name}")
    async def read_thing(name: str) -> str:
        return name

    app.include_router(router)
    return httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=app),
        base_url="http://testserver",
        headers={REQUEST_HEADER: "tests"},
    )


async def test_whoever_is_no_admin_is_told_that_it_takes_one(
    notebook: Database, campaign_id: UUID
) -> None:
    # Being part of a campaign makes nobody an admin.
    let_in(notebook, campaign_id)

    async with _asking(notebook) as http:
        read = await http.get("/api/admin/users")
        # A body of another shape: who asks is checked first.
        written = await http.post("/api/campaigns", json={"title": 1})

    for refused in (read, written):
        assert refused.status_code == 403
        assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert refused.json() == {
            "type": NOT_AN_ADMIN,
            "title": "Only an admin may do this",
            "status": 403,
        }


async def test_a_refused_request_is_logged_by_its_user_and_address_only(
    notebook: Database, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="whatshisname")

    async with _asking(notebook) as http:
        await http.get("/api/things/%0Aforged?typed=secret")

    alice = user_named(notebook, "alice")
    assert [(each.levelname, each.getMessage()) for each in caplog.records] == [
        ("WARNING", f"Refused user {alice}, not an admin: GET /api/things/%0Aforged")
    ]
