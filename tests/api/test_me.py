# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route that tells the user asking who they are.

Its refusal without a login is the login layer's, tested in test_login.py.
That no other answer has a subject is in test_conventions.py.
"""

import logging
from typing import TYPE_CHECKING

import httpx2
import pytest

from scripts.developer_server import DEVELOPER_ISSUER
from tests.fakes.oidc_provider import ISSUER
from tests.support.browser import PUBLIC_URL, Browser, oidc_login
from tests.support.campaigns import add_member
from tests.support.login import HEADER_ISSUER, HeaderLogin
from whatshisname.api.admins import Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.storage.temporary_roster import ListedMember, TemporaryRoster, fill_roster
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import AsyncIterator
    from uuid import UUID

    from tests.fakes.clock import FakeClock, FakeWallClock
    from tests.fakes.oidc_provider import FakeOidcProvider
    from whatshisname.storage.engines import Database

# Who a user is, is read from a real database.
pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
async def browser(
    monkeypatch: pytest.MonkeyPatch,
    provider: FakeOidcProvider,
    clock: FakeClock,
    login_session_clock: FakeWallClock,
    notebook: Database,
) -> AsyncIterator[Browser]:
    """A browser at a notebook with a campaign, behind the notebook's own login."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    app = create_app(oidc_login(provider, clock, login_session_clock), notebook)
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url=PUBLIC_URL) as http:
        yield Browser(http, provider)


async def test_each_user_is_told_who_they_are_themselves(
    monkeypatch: pytest.MonkeyPatch, database: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    transport = httpx2.ASGITransport(app=create_app(HeaderLogin(), database))
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        zoe = (await http.get("/api/me", headers={"x-test-user": "zoe"})).json()
        anna = (await http.get("/api/me", headers={"x-test-user": "anna"})).json()

    assert (zoe["name"], zoe["subject"]) == ("zoe", "zoe")
    assert (anna["name"], anna["subject"]) == ("anna", "anna")
    assert zoe["id"] != anna["id"]


async def test_each_user_is_told_whether_they_are_an_admin(
    monkeypatch: pytest.MonkeyPatch, database: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    app = create_app(HeaderLogin(), database, Admins(HEADER_ISSUER, frozenset({"zoe"})))
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        zoe = (await http.get("/api/me", headers={"x-test-user": "zoe"})).json()
        anna = (await http.get("/api/me", headers={"x-test-user": "anna"})).json()

    assert (zoe["is_admin"], anna["is_admin"]) == (True, False)


async def test_without_an_admin_named_nobody_is_one(notebook_client: httpx2.AsyncClient) -> None:
    me = (await notebook_client.get("/api/me")).json()

    assert (me["is_admin"], me["notebook_has_admin"]) == (False, False)


async def test_the_notebook_has_an_admin_from_the_first_login_of_one_who_is_named(
    monkeypatch: pytest.MonkeyPatch, database: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    app = create_app(HeaderLogin(), database, Admins(HEADER_ISSUER, frozenset({"zoe"})))
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        # Zoë is named and no user yet, which is also what a mistyped subject looks like.
        before = (await http.get("/api/me", headers={"x-test-user": "anna"})).json()
        zoe = (await http.get("/api/me", headers={"x-test-user": "zoe"})).json()
        after = (await http.get("/api/me", headers={"x-test-user": "anna"})).json()

    assert [me["notebook_has_admin"] for me in (before, zoe, after)] == [False, True, True]
    assert after["is_admin"] is False


async def test_another_login_services_user_with_an_admins_subject_does_not_count(
    monkeypatch: pytest.MonkeyPatch, database: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    find_or_add_user(database, issuer=HEADER_ISSUER, subject="zoe")
    app = create_app(HeaderLogin(), database, Admins(ISSUER, frozenset({"zoe"})))
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        anna = (await http.get("/api/me", headers={"x-test-user": "anna"})).json()

    assert anna["notebook_has_admin"] is False


async def test_a_user_without_a_preferred_username_is_told_there_is_none(
    monkeypatch: pytest.MonkeyPatch, database: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    # This login keeps no names.
    transport = httpx2.ASGITransport(app=create_app(HeaderLogin(), database))
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        answer = await http.get("/api/me", headers={"x-test-user": "anna"})

    assert answer.status_code == 200
    assert answer.json()["preferred_username"] is None


async def test_no_cache_keeps_the_answer(notebook_client: httpx2.AsyncClient) -> None:
    answer = await notebook_client.get("/api/me")

    assert answer.headers["cache-control"] == "no-store"


async def test_nothing_logs_the_subject(
    browser: Browser, provider: FakeOidcProvider, caplog: pytest.LogCaptureFixture
) -> None:
    await browser.log_in()
    caplog.set_level(logging.INFO)

    me = (await browser.http.get("/api/me")).json()

    assert me["subject"] == provider.userinfo["sub"]
    assert "/api/me" in caplog.text, "nothing was listened to"
    assert me["subject"] not in caplog.text


async def test_the_id_is_the_one_on_the_users_member(
    notebook: Database, notebook_client: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    bram = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="bram")
    for name, user_id in (("Alice", alice), ("Bram", bram), ("Carla", None)):
        add_member(notebook, campaign_id, name=name, user_id=user_id, archived=0)

    me = (await notebook_client.get("/api/me")).json()
    members = (await notebook_client.get(f"/api/campaigns/{campaign_id}/members")).json()["data"]

    assert [member["name"] for member in members if member["user_id"] == me["id"]] == ["Alice"]


async def test_the_subject_is_what_the_roster_file_needs(
    notebook: Database, campaign_id: UUID, browser: Browser
) -> None:
    # Temporary: it goes with the roster file (#488).
    await browser.log_in()
    me = (await browser.http.get("/api/me")).json()
    fill_roster(notebook, TemporaryRoster(ISSUER, (ListedMember("Anna", me["subject"]),)))
    members = (await browser.http.get(f"/api/campaigns/{campaign_id}/members")).json()["data"]

    assert [(member["name"], member["user_id"]) for member in members] == [("Anna", me["id"])]
