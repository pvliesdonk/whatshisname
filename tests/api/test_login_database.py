# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What the notebook's own login does with its database, through the application.

Which user a login finds or adds, and when a login session ends, is tested in
``tests/storage``, and the login itself in ``test_oidc_login.py``.
"""

import logging
import threading
from contextlib import asynccontextmanager
from datetime import timedelta
from typing import TYPE_CHECKING

import anyio
import anyio.from_thread
import httpx2
import pytest
from sqlalchemy import event
from sqlalchemy.exc import OperationalError

from tests.fakes.oidc_provider import ISSUER
from tests.support.browser import PUBLIC_URL, Browser, oidc_login
from tests.support.campaigns import add_another_campaign, add_member
from tests.support.database import rows
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.login_sessions import LOGIN_SESSION_COOKIE
from whatshisname.storage.engines import Database
from whatshisname.storage.tables import CHANGE, LOGIN_SESSION, MEMBER, USER, USER_CLAIMS

if TYPE_CHECKING:
    from collections.abc import AsyncIterator, Callable
    from contextlib import AbstractAsyncContextManager

    from tests.fakes.clock import FakeClock, FakeWallClock
    from tests.fakes.oidc_provider import FakeOidcProvider

    type BrowserAt = Callable[[Database | None], AbstractAsyncContextManager[Browser]]

# The login writes to a real database, from a thread.
pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def browser_at(
    monkeypatch: pytest.MonkeyPatch,
    provider: FakeOidcProvider,
    clock: FakeClock,
    login_session_clock: FakeWallClock,
) -> BrowserAt:
    """Opens a browser at a notebook that keeps its data in the database given."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)

    @asynccontextmanager
    async def open_browser(database: Database | None) -> AsyncIterator[Browser]:
        app = create_app(oidc_login(provider, clock, login_session_clock), database)
        # A failure of the server is answered, as it is to a real browser.
        transport = httpx2.ASGITransport(app=app, raise_app_exceptions=False)
        async with httpx2.AsyncClient(transport=transport, base_url=PUBLIC_URL) as http:
            yield Browser(http, provider)

    return open_browser


def _refuse(database: Database, what: str, table: str = "login_session") -> None:
    """Have the database fail every such write of a table, as a full disk would."""
    with database.writer.begin() as connection:
        connection.exec_driver_sql(
            f"CREATE TRIGGER refuse BEFORE {what} ON {table} "
            "BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"
        )


async def test_a_request_says_which_recorded_user_it_is_from(
    browser_at: BrowserAt, database: Database
) -> None:
    async with browser_at(database) as browser:
        await browser.log_in()
        named = (await browser.http.get("/api/me")).json()

    [user] = rows(database, USER)
    assert named == {
        "id": str(user["id"]),
        "name": "Alice",
        "subject": user["subject"],
        "preferred_username": "alice",
        "is_admin": False,
        "notebook_has_admin": False,
    }


async def test_a_user_who_cannot_be_recorded_is_told_so_and_not_logged_in(
    browser_at: BrowserAt,
    database: Database,
    provider: FakeOidcProvider,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING, logger="whatshisname.api.oidc")
    # The reader's connections refuse to write, as a full disk would.
    unwritable = Database(writer=database.reader, reader=database.reader)

    async with browser_at(unwritable) as browser:
        answer = await browser.log_in()
        again = await browser.start()

    assert answer.status_code == 503
    assert "cannot save anything right now" in answer.text
    assert "Log in again" in answer.text
    assert LOGIN_SESSION_COOKIE not in browser.http.cookies
    assert again.status_code == 302, "taken for a login loop"
    # The operator reads what failed, not who logged in.
    assert "attempt to write a readonly database" in caplog.text
    for of_the_user in (ISSUER, provider.userinfo["sub"], "Alice"):
        assert of_the_user not in caplog.text


async def test_each_login_keeps_the_names_the_login_service_gives_now(
    browser_at: BrowserAt,
    database: Database,
    clock: FakeClock,
    login_session_clock: FakeWallClock,
) -> None:
    async with browser_at(database) as browser:
        await browser.log_in()
        [first] = rows(database, USER_CLAIMS)
        # Past the time in which another login is taken for a loop.
        clock.advance(120)
        login_session_clock.next = a_day_later = first["logged_in_at"] + timedelta(days=1)
        browser.provider.userinfo |= {"name": "Alice Jones", "preferred_username": "ajones"}
        await browser.log_in()

    [user] = rows(database, USER)
    [second] = rows(database, USER_CLAIMS)
    assert first["user_id"] == second["user_id"] == user["id"]
    assert (first["name"], first["preferred_username"]) == ("Alice", "alice")
    assert (second["name"], second["preferred_username"]) == ("Alice Jones", "ajones")
    assert second["logged_in_at"] >= a_day_later


@pytest.mark.parametrize(
    ("userinfo", "id_token", "kept"),
    [
        pytest.param(
            {"preferred_username": "alice"}, {}, (None, "alice"), id="the fallback is no name"
        ),
        pytest.param({"name": "Alice"}, {}, ("Alice", None), id="no username"),
        pytest.param({"name": " ", "preferred_username": "alice"}, {}, (None, "alice"), id="blank"),
        pytest.param(
            {"name": "Alice", "preferred_username": 7}, {}, ("Alice", None), id="not a text"
        ),
        pytest.param({"name": " Alice "}, {}, (" Alice ", None), id="as it was given"),
        pytest.param(
            {"name": "Alice"},
            {"name": "Older", "preferred_username": "alice"},
            ("Alice", "alice"),
            id="each from the ID token when userinfo lacks it",
        ),
    ],
)
async def test_a_name_is_kept_as_the_login_service_gave_it_or_not_at_all(
    browser_at: BrowserAt,
    database: Database,
    userinfo: dict[str, object],
    id_token: dict[str, object],
    kept: tuple[str | None, str | None],
) -> None:
    async with browser_at(database) as browser:
        browser.provider.userinfo = {"sub": "a1b2-c3d4", **userinfo}
        browser.provider.id_token_claims = id_token
        answer = await browser.log_in()

    assert answer.status_code == 200
    [row] = rows(database, USER_CLAIMS)
    assert (row["name"], row["preferred_username"]) == kept


async def test_a_login_whose_names_cannot_be_saved_logs_nobody_in(
    browser_at: BrowserAt, database: Database, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.WARNING, logger="whatshisname.api.oidc")
    _refuse(database, "INSERT", "user_claims")

    async with browser_at(database) as browser:
        answer = await browser.log_in()

    assert answer.status_code == 503
    assert "cannot save anything right now" in answer.text
    assert LOGIN_SESSION_COOKIE not in browser.http.cookies
    assert rows(database, LOGIN_SESSION) == []
    assert "INSERT INTO user_claims" in caplog.text
    for name in ("Alice", "alice"):
        assert name not in caplog.text


async def test_a_login_links_who_waits_in_every_campaign_where_it_can(
    browser_at: BrowserAt,
    database: Database,
    clock: FakeClock,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING)
    async with browser_at(database) as browser:
        browser.provider.userinfo["preferred_username"] = "alice.before"
        await browser.log_in()
        [user] = rows(database, USER)
        first, failing, passed_over, last = (add_another_campaign(database) for _ in range(4))
        archived = add_another_campaign(database, archived=1)
        for campaign_id in (first, failing, passed_over, archived, last):
            add_member(database, campaign_id, name="Waits", waits_for="ALICE", archived=0)
        add_member(database, passed_over, name="Linked", user_id=user["id"], archived=0)
        with database.writer.begin() as connection:
            connection.exec_driver_sql(
                "CREATE TRIGGER refuse BEFORE UPDATE ON member "
                f"WHEN old.campaign_id = x'{failing.hex}' "
                "BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"
            )
        before = len(rows(database, CHANGE))

        clock.advance(120)
        browser.provider.userinfo["preferred_username"] = "alice"
        answer = await browser.log_in()

        def linked() -> list[object]:
            return [each["campaign_id"] for each in rows(database, MEMBER) if each["user_id"]]

        assert answer.status_code == 200
        assert LOGIN_SESSION_COOKIE in browser.http.cookies
        assert linked() == [first, last, passed_over]
        made = rows(database, CHANGE)[before:]
        assert [(each["campaign_id"], each["user_id"]) for each in made] == [
            (first, None),
            (last, None),
        ]
        # The one that failed is told of, once, and nobody by name.
        [record] = caplog.records
        assert "the disk is full" in caplog.text
        for of_the_user in ("alice", "Alice", "ALICE", str(user["id"])):
            assert of_the_user not in caplog.text, record.getMessage()

        # The next login, under yet another name, unlinks nobody.
        clock.advance(120)
        browser.provider.userinfo["preferred_username"] = "alice.after"
        await browser.log_in()
        assert linked() == [first, last, passed_over]


async def test_a_first_login_links_who_waits_and_one_without_a_username_nobody(
    browser_at: BrowserAt, database: Database, provider: FakeOidcProvider
) -> None:
    campaign_id = add_another_campaign(database)
    add_member(database, campaign_id, name="Alice", waits_for="alice", archived=0)

    async with browser_at(database) as browser:
        provider.userinfo = {"sub": "someone-else", "name": "alice"}
        await browser.log_in()
        [member] = rows(database, MEMBER)
        assert (member["user_id"], member["waits_for"]) == (None, "alice")

    async with browser_at(database) as browser:
        provider.userinfo = {"sub": "a1b2-c3d4", "name": "Al", "preferred_username": "alice"}
        await browser.log_in()
        me = (await browser.http.get("/api/me")).json()
        # They are part of the campaign from their first request on.
        history = await browser.http.get(f"/api/campaigns/{campaign_id}/changes")

    change = history.json()["data"][0]
    assert change["made_by"] is None
    [thing] = change["things"]
    assert set(thing["changed"]) == {"user_id", "waits_for"}
    assert (thing["value"]["user_id"], thing["value"]["waits_for"]) == (me["id"], None)


async def test_a_login_goes_on_when_nobody_can_read_who_waits(
    browser_at: BrowserAt, database: Database, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.WARNING, logger="whatshisname.api.oidc")

    @event.listens_for(database.reader, "before_cursor_execute")
    def fail(_connection: object, _cursor: object, statement: str, *_: object) -> None:
        if "waits_for IS NOT NULL" in statement:
            message = "the disk cannot be read"
            raise OperationalError(statement, None, Exception(message))

    async with browser_at(database) as browser:
        answer = await browser.log_in()

    assert answer.status_code == 200
    assert "the disk cannot be read" in caplog.text


async def test_a_login_session_that_cannot_be_saved_logs_nobody_in(
    browser_at: BrowserAt, database: Database, caplog: pytest.LogCaptureFixture
) -> None:
    given: list[object] = []

    @event.listens_for(database.writer, "before_cursor_execute")
    def note(
        _connection: object,
        _cursor: object,
        statement: str,
        parameters: tuple[object, ...],
        *_: object,
    ) -> None:
        if statement.startswith("INSERT INTO login_session"):
            given.extend(parameters)

    caplog.set_level(logging.WARNING, logger="whatshisname.api.oidc")
    _refuse(database, "INSERT")

    async with browser_at(database) as browser:
        answer = await browser.log_in()

    assert answer.status_code == 503
    assert "cannot save anything right now" in answer.text
    assert LOGIN_SESSION_COOKIE not in browser.http.cookies
    # The log has the statement, and nothing it was given: the hash and the name among it.
    assert "INSERT INTO login_session" in caplog.text
    assert "Alice" in given
    for value in given:
        assert (value if isinstance(value, str) else repr(value)) not in caplog.text


async def test_without_a_database_nobody_can_log_in(browser_at: BrowserAt) -> None:
    async with browser_at(None) as browser:
        answer = await browser.log_in()

    assert answer.status_code == 503
    assert LOGIN_SESSION_COOKIE not in browser.http.cookies


async def test_a_login_outlives_the_application_it_was_made_in(
    browser_at: BrowserAt, database: Database
) -> None:
    async with browser_at(database) as browser:
        await browser.log_in()
        session_id = browser.http.cookies[LOGIN_SESSION_COOKIE]

    async with browser_at(database) as later:
        later.http.cookies.set(LOGIN_SESSION_COOKIE, session_id)
        named = await later.http.get("/api/me")

    assert named.json()["name"] == "Alice"


async def test_a_request_waits_for_no_write_and_is_looked_up_off_the_event_loop(
    browser_at: BrowserAt, database: Database, login_session_clock: FakeWallClock
) -> None:
    threads: set[int] = set()

    @event.listens_for(database.reader, "checkout")
    def note(*_: object) -> None:
        threads.add(threading.get_ident())

    async with browser_at(database) as browser:
        await browser.log_in()
        # Long enough that this use is one to write.
        login_session_clock.next += timedelta(days=1)
        with database.writer.begin(), anyio.fail_after(5):
            named = await browser.http.get("/api/me")

    assert named.status_code == 200
    assert threads
    assert threading.get_ident() not in threads


async def test_a_database_that_cannot_be_read_is_a_failure_not_an_ended_login(
    browser_at: BrowserAt, database: Database
) -> None:
    async with browser_at(database) as browser:
        await browser.log_in()
        with database.writer.begin() as connection:
            connection.exec_driver_sql("DROP TABLE login_session")
        answer = await browser.http.get("/api/me")

    assert answer.status_code == 500
    assert answer.json()["type"] == "about:blank"


async def test_logging_out_that_fails_says_so_and_leaves_the_user_logged_in(
    browser_at: BrowserAt, database: Database, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.WARNING, logger="whatshisname.api.oidc")
    _refuse(database, "DELETE")

    async with browser_at(database) as browser:
        await browser.log_in()
        [login_session] = rows(database, LOGIN_SESSION)
        session_id = browser.http.cookies[LOGIN_SESSION_COOKIE]
        answer = await browser.http.post("/api/logout", headers={REQUEST_HEADER: "whatshisname"})
        named = await browser.http.get("/api/me")

    assert answer.status_code == 503
    assert answer.json()["detail"] == "Logging out failed: the user is still logged in"
    assert "set-cookie" not in answer.headers
    assert named.json()["name"] == "Alice"
    assert "the disk is full" in caplog.text
    for of_the_login_session in (session_id, repr(login_session["id_hash"]), "Alice"):
        assert of_the_login_session not in caplog.text


async def test_the_server_answers_others_while_a_login_waits_for_a_write(
    browser_at: BrowserAt, database: Database
) -> None:
    waiting = anyio.Event()
    answers: list[httpx2.Response] = []

    async def log_in(browser: Browser) -> None:
        answers.append(await browser.log_in())

    async with browser_at(database) as browser, anyio.create_task_group() as tasks:
        with database.writer.begin():
            # The login has a connection, and will wait for the write above.
            @event.listens_for(database.writer, "checkout")
            def tell(*_: object) -> None:
                anyio.from_thread.run_sync(waiting.set)

            tasks.start_soon(log_in, browser)
            with anyio.fail_after(5):
                await waiting.wait()
            health = await browser.http.get("/api/health")

    assert health.status_code == 200
    assert [answer.status_code for answer in answers] == [200]
