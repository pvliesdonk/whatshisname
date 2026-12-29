# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the check that only whoever is part of a campaign reads or changes something in it.

They ask routes made for the test, on a router that has what ``campaign_router``
has. That every route answers as the check has it is in ``test_who_may_ask.py``.
"""

import logging
from typing import TYPE_CHECKING
from uuid import uuid7

import httpx2
import pytest
from fastapi import APIRouter
from pydantic import BaseModel

from tests.support.campaigns import add_another_campaign, add_member, let_in, user_named
from tests.support.login import AS_DEVELOPER
from whatshisname.api.app import create_app
from whatshisname.api.campaigns import NO_SUCH_CAMPAIGN, campaign_router
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.problems import ABOUT_BLANK, PROBLEM_MEDIA_TYPE

if TYPE_CHECKING:
    from collections.abc import AsyncIterator
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


class _Thing(BaseModel):
    """What the test's own write takes."""

    name: str


@pytest.fixture
async def http(notebook: Database) -> AsyncIterator[httpx2.AsyncClient]:
    """A client of an application with a read and a write of its own in a campaign."""
    app = create_app(AS_DEVELOPER, notebook)
    router = APIRouter(
        prefix="/api" + campaign_router.prefix, dependencies=campaign_router.dependencies
    )

    @router.get("/things")
    async def read_things() -> list[str]:
        return []

    @router.get("/things/{name}")
    async def read_thing(name: str) -> str:
        return name

    @router.post("/things")
    async def add_thing(thing: _Thing) -> str:
        return thing.name

    app.include_router(router)
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(
        transport=transport, base_url="http://testserver", headers={REQUEST_HEADER: "tests"}
    ) as client:
        yield client


async def _asked(http: httpx2.AsyncClient, campaign_id: UUID) -> list[httpx2.Response]:
    """The answers to a read and to a change in a campaign."""
    address = f"/api/campaigns/{campaign_id}/things"
    return [await http.get(address), await http.post(address, json={"name": "lamp"})]


async def test_a_member_reads_and_writes(
    notebook: Database, http: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    let_in(notebook, campaign_id)

    read, written = await _asked(http, campaign_id)

    assert (read.status_code, read.json()) == (200, [])
    assert (written.status_code, written.json()) == (200, "lamp")


@pytest.mark.parametrize("was_there", [False, True], ids=["never in it", "archived"])
async def test_whoever_is_not_part_of_a_campaign_is_answered_as_if_it_were_not_there(
    notebook: Database, http: httpx2.AsyncClient, campaign_id: UUID, *, was_there: bool
) -> None:
    let_in(notebook, add_another_campaign(notebook))
    add_member(notebook, campaign_id, name="Anna", user_id=None, archived=0)
    if was_there:
        let_in(notebook, campaign_id, archived=1)

    refused = await _asked(http, campaign_id)
    unknown = await _asked(http, uuid7())

    for response in refused:
        assert response.status_code == 404
        assert response.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert response.json() == {
            "type": ABOUT_BLANK,
            "title": "Not Found",
            "status": 404,
            "detail": NO_SUCH_CAMPAIGN,
        }
    assert [(each.status_code, each.headers, each.content) for each in refused] == [
        (each.status_code, each.headers, each.content) for each in unknown
    ]


async def test_a_refused_request_is_logged_by_its_user_and_address_only(
    notebook: Database,
    http: httpx2.AsyncClient,
    campaign_id: UUID,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.INFO, logger="whatshisname")
    address = f"/api/campaigns/{campaign_id}/things"

    # What follows the campaign can be anything, a line break included.
    await http.get(f"{address}/%0Aforged?typed=secret")

    alice = user_named(notebook, "alice")
    assert [(each.levelname, each.getMessage()) for each in caplog.records] == [
        ("WARNING", f"Refused user {alice}, not part of the campaign: GET {address}/%0Aforged")
    ]


async def test_only_a_body_that_is_no_json_is_refused_before_the_user_is(
    http: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    # FastAPI reads the body before any dependency, and checks it after them.
    address = f"/api/campaigns/{campaign_id}/things"

    of_another_shape = await http.post(address, json={"title": 1})
    no_json = await http.post(address, content="{", headers={"content-type": "application/json"})

    assert (of_another_shape.status_code, no_json.status_code) == (404, 422)
