# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Fixtures for tests that call the application in-process."""

from typing import TYPE_CHECKING

import httpx2
import pytest

from scripts.developer_server import DEVELOPER_ISSUER, FixedNameLogin
from tests.fakes.clock import FakeClock, FakeWallClock
from tests.fakes.oidc_provider import FakeOidcProvider
from tests.support.campaigns import add_campaign_with_lists, let_in
from tests.support.database import rows
from tests.support.login import AS_DEVELOPER
from whatshisname.api.admins import Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.storage.tables import CAMPAIGN

if TYPE_CHECKING:
    from collections.abc import AsyncIterator
    from uuid import UUID

    from whatshisname.storage.engines import Database


@pytest.fixture
def anyio_backend() -> str:
    """Run async tests on asyncio only."""
    return "asyncio"


@pytest.fixture
async def client(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[httpx2.AsyncClient]:
    """A client that calls the application directly, with no thread and no socket.

    Starlette's TestClient starts a thread, which the small-test guard
    refuses; this transport keeps API tests small. The application serves
    no client build, whatever the environment running the tests names, and
    every request is from alice, as in a developer's run.
    """
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    transport = httpx2.ASGITransport(app=create_app(AS_DEVELOPER))
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        yield http


@pytest.fixture
def notebook(database: Database) -> Database:
    """A database with one campaign, The Salt Road, in it."""
    add_campaign_with_lists(database)
    return database


@pytest.fixture
def campaign_id(notebook: Database) -> UUID:
    """The identifier of that campaign."""
    [campaign] = rows(notebook, CAMPAIGN)
    found: UUID = campaign["id"]
    return found


@pytest.fixture
async def notebook_client(
    notebook: Database, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[httpx2.AsyncClient]:
    """As ``client``, of an application that has ``notebook``, which makes a test medium."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    transport = httpx2.ASGITransport(app=create_app(AS_DEVELOPER, notebook))
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        yield http


@pytest.fixture
def reader(
    notebook: Database, notebook_client: httpx2.AsyncClient, campaign_id: UUID
) -> httpx2.AsyncClient:
    """A client whose user, alice, has a member in the campaign."""
    let_in(notebook, campaign_id)
    return notebook_client


@pytest.fixture
def writer(reader: httpx2.AsyncClient) -> httpx2.AsyncClient:
    """As ``reader``, asking as the page does, so that it may write."""
    reader.headers[REQUEST_HEADER] = "tests"
    return reader


@pytest.fixture
async def brams_phone(notebook: Database) -> AsyncIterator[httpx2.AsyncClient]:
    """A client of the same notebook in which bram is logged in."""
    transport = httpx2.ASGITransport(app=create_app(FixedNameLogin("bram"), notebook))
    async with httpx2.AsyncClient(
        transport=transport, base_url="http://testserver", headers={REQUEST_HEADER: "tests"}
    ) as client:
        yield client


@pytest.fixture
async def admin(
    notebook: Database, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[httpx2.AsyncClient]:
    """A client whose user, alice, is an admin and part of no campaign, and that may write."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    app = create_app(AS_DEVELOPER, notebook, Admins(DEVELOPER_ISSUER, frozenset({"alice"})))
    async with httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=app),
        base_url="http://testserver",
        headers={REQUEST_HEADER: "tests"},
    ) as http:
        yield http


@pytest.fixture
def provider() -> FakeOidcProvider:
    """The login service, with Alice logged in there."""
    return FakeOidcProvider()


@pytest.fixture
def clock() -> FakeClock:
    """The clock the login's loop guard reads."""
    return FakeClock()


@pytest.fixture
def login_session_clock() -> FakeWallClock:
    """The clock the login sessions' timeouts are on."""
    return FakeWallClock()
