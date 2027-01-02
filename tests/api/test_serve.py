# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the ``whatshisname`` command that starts the server."""

import logging
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import TYPE_CHECKING, Any

import httpx2
import pytest

from tests.support.campaigns import add_another_campaign, add_campaign_with_lists, let_in
from tests.support.database import read_generation, rows
from whatshisname.api.admins import ADMINS_VARIABLE, Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE
from whatshisname.api.serve import (
    DATA_DIR_VARIABLE,
    NO_CAMPAIGN_NO_ADMIN,
    ROOT_PATH_VARIABLE,
    main,
)
from whatshisname.storage.engines import open_database
from whatshisname.storage.tables import CAMPAIGN, CHANGE, LIST, MEMBER

if TYPE_CHECKING:
    from fastapi import FastAPI

# The command makes its database in a real folder.
pytestmark = pytest.mark.medium


@pytest.fixture(autouse=True)
def _required_settings_only(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """Set a login and an empty data folder, and keep the shell's settings out."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    monkeypatch.delenv(ROOT_PATH_VARIABLE, raising=False)
    monkeypatch.delenv(ADMINS_VARIABLE, raising=False)
    monkeypatch.setenv("WHATSHISNAME_OIDC_ISSUER", "https://login.example.org")
    monkeypatch.setenv("WHATSHISNAME_OIDC_CLIENT_ID", "whatshisname")
    monkeypatch.setenv("WHATSHISNAME_OIDC_CLIENT_SECRET", "s3cret")
    monkeypatch.setenv("WHATSHISNAME_PUBLIC_URL", "https://dnd.example.org")
    monkeypatch.setenv(DATA_DIR_VARIABLE, str(tmp_path))


def test_the_command_starts_uvicorn_with_proxy_headers_and_server_header_off() -> None:
    # With proxy headers on, a request from loopback could set the client
    # address and scheme the application sees
    # (docs/design/reference/uvicorn-proxy-headers.md).
    # Without the Server header, an answer names no server software.
    calls: list[dict[str, object]] = []
    main(["--port", "8790"], run=lambda _app, **kwargs: calls.append(kwargs))
    assert calls == [
        {
            "host": "127.0.0.1",
            "port": 8790,
            "proxy_headers": False,
            "server_header": False,
            "root_path": "",
        },
    ]


def test_the_command_listens_on_the_address_it_is_given() -> None:
    # The image listens beyond loopback, where the operator's proxy reaches it.
    hosts: list[object] = []
    main(["--host", "0.0.0.0"], run=lambda _app, **kwargs: hosts.append(kwargs["host"]))  # noqa: S104 -- the address under test, not one the test listens on
    assert hosts == ["0.0.0.0"]  # noqa: S104 -- as above


def test_the_command_passes_the_root_path_to_uvicorn(monkeypatch: pytest.MonkeyPatch) -> None:
    # uvicorn puts it in front of every path, and FastAPI builds the docs
    # page and the OpenAPI servers from it (docs/design/reference/asgi-root-path.md).
    monkeypatch.setenv(ROOT_PATH_VARIABLE, "/tracker")
    calls: list[dict[str, object]] = []
    main([], run=lambda _app, **kwargs: calls.append(kwargs))
    assert calls[0]["root_path"] == "/tracker"


@pytest.mark.parametrize(
    ("address", "logged"),
    [
        ("/api/login/callback?code=s3cret&state=abc", "/api/login/callback"),
        ("/api/title_matches?typed=Who?", "/api/title_matches"),
        ("/api/health", "/api/health"),
    ],
    ids=["query", "a question mark in the query", "no query"],
)
def test_the_command_cuts_the_query_off_a_line_of_the_access_log(address: str, logged: str) -> None:
    # The line as uvicorn's own code makes it; that the filter is still there
    # once uvicorn has set up its logging takes a real start
    # (test_serve_process.py).
    main([], run=lambda _app, **_kwargs: None)
    log = logging.getLogger("uvicorn.access")
    arguments = ("10.0.0.5:4711", "GET", address, "1.1", 200)
    line = log.makeRecord(
        log.name, logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %d', arguments, None
    )
    assert log.filter(line)
    assert line.getMessage() == f'10.0.0.5:4711 - "GET {logged} HTTP/1.1" 200'


@pytest.mark.parametrize("value", ["tracker", "/tracker/", "/"])
def test_the_command_does_not_start_with_a_root_path_uvicorn_would_mangle(
    monkeypatch: pytest.MonkeyPatch, value: str
) -> None:
    # Without a leading slash the paths uvicorn builds lose theirs; with a
    # trailing one they gain "//". uvicorn checks neither.
    monkeypatch.setenv(ROOT_PATH_VARIABLE, value)
    calls: list[object] = []
    with pytest.raises(SystemExit, match=ROOT_PATH_VARIABLE):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


def test_the_command_does_not_start_without_a_login(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("WHATSHISNAME_OIDC_ISSUER", raising=False)
    calls: list[object] = []
    with pytest.raises(SystemExit, match="WHATSHISNAME_OIDC_ISSUER is not set"):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


@pytest.mark.parametrize("value", [None, "", " "], ids=["unset", "empty", "blank"])
def test_the_command_does_not_start_without_a_data_folder(
    monkeypatch: pytest.MonkeyPatch, value: str | None
) -> None:
    # Compose passes a variable that is not set as an empty one.
    monkeypatch.delenv(DATA_DIR_VARIABLE)
    if value is not None:
        monkeypatch.setenv(DATA_DIR_VARIABLE, value)
    calls: list[object] = []
    with pytest.raises(SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE} is not set"):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


def test_the_command_does_not_start_with_a_data_folder_it_cannot_use(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv(DATA_DIR_VARIABLE, str(tmp_path / "forgotten"))
    calls: list[object] = []
    with pytest.raises(
        SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE}: there is no folder"
    ):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


def test_a_mistake_in_who_the_admins_are_ends_the_start_before_it_does_anything(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv(ADMINS_VARIABLE, "subject-a,")
    calls: list[object] = []
    with pytest.raises(SystemExit) as refused:
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert refused.value.code == f"whatshisname: {ADMINS_VARIABLE}: admin 2 is empty"
    assert calls == []
    assert list(tmp_path.iterdir()) == []


def test_an_admin_is_named_by_their_subject_at_the_logins_own_service(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(ADMINS_VARIABLE, "subject-a, subject-b")
    served: list[FastAPI] = []
    main([], run=lambda app, **_kwargs: served.append(app))
    assert served[0].state.admins == Admins(
        "https://login.example.org", frozenset({"subject-a", "subject-b"})
    )


TABLES = (CHANGE, CAMPAIGN, LIST, MEMBER)
"""What a start could make or change of a campaign, and the record of it."""


def notebook_in(folder: Path) -> list[list[dict[str, Any]]]:
    """Everything of the campaigns in a folder's database, and every change."""
    with closing(open_database(folder / "notebook.db")) as database:
        return [rows(database, table) for table in TABLES]


def test_a_first_start_makes_a_notebook_without_a_campaign_and_serves_it(tmp_path: Path) -> None:
    while_serving: list[list[dict[str, Any]]] = []
    main([], run=lambda _app, **_kwargs: while_serving.extend(notebook_in(tmp_path)))
    assert while_serving == [[]] * len(TABLES)


def test_a_start_keeps_every_campaign_with_its_members_as_it_is(tmp_path: Path) -> None:
    main([], run=lambda _app, **_kwargs: None)
    with closing(open_database(tmp_path / "notebook.db")) as database:
        let_in(database, add_campaign_with_lists(database, "The Salt Road"))
        let_in(database, add_campaign_with_lists(database, "Low Tide"))
        let_in(database, add_another_campaign(database, 1, archived=1))
    before = notebook_in(tmp_path)

    while_serving: list[list[dict[str, Any]]] = []
    main([], run=lambda _app, **_kwargs: while_serving.extend(notebook_in(tmp_path)))

    assert while_serving == before


def told_of_the_admins(caplog: pytest.LogCaptureFixture) -> list[str]:
    """What the log says of the setting that names the admins."""
    return [message for message in caplog.messages if ADMINS_VARIABLE in message]


def test_each_start_says_that_nobody_can_make_a_campaign(caplog: pytest.LogCaptureFixture) -> None:
    for starts in (1, 2):
        main([], run=lambda _app, **_kwargs: None)
        assert told_of_the_admins(caplog) == [NO_CAMPAIGN_NO_ADMIN] * starts


def test_a_start_with_a_campaign_says_nothing_of_an_admin(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    with closing(open_database(tmp_path / "notebook.db")) as database:
        add_another_campaign(database)
    caplog.clear()

    main([], run=lambda _app, **_kwargs: None)

    assert told_of_the_admins(caplog) == []


def test_a_start_with_an_admin_named_says_nothing_of_one(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    monkeypatch.setenv(ADMINS_VARIABLE, "subject-a")
    main([], run=lambda _app, **_kwargs: None)
    assert told_of_the_admins(caplog) == []


def test_a_backup_and_a_restore_say_nothing_of_an_admin(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    caplog.clear()

    main(["backup"])
    (backup,) = (tmp_path / "backups").iterdir()
    main(["restore", backup.name])

    assert told_of_the_admins(caplog) == []


def test_a_start_that_cannot_read_the_campaigns_ends_with_a_message(tmp_path: Path) -> None:
    main([], run=lambda _app, **_kwargs: None)
    path = tmp_path / "notebook.db"
    with closing(sqlite3.connect(path)) as database:
        database.execute("DROP TABLE campaign")
    calls: list[object] = []

    with pytest.raises(SystemExit) as refused:
        main([], run=lambda app, **_kwargs: calls.append(app))

    assert refused.value.code == (
        f"whatshisname: {DATA_DIR_VARIABLE}: the database {path} cannot be used: "
        "no such table: campaign"
    )
    assert calls == []


def test_the_command_has_its_database_open_while_it_serves(tmp_path: Path) -> None:
    # SQLite keeps its write-ahead log beside the file while it is open.
    while_serving: list[str] = []

    def run(_app: FastAPI, **_kwargs: object) -> None:
        while_serving.extend(path.name for path in tmp_path.iterdir())

    main([], run=run)
    assert "notebook.db-wal" in while_serving
    assert [path.name for path in tmp_path.iterdir()] == ["notebook.db"]


def test_a_start_that_fails_with_the_database_open_is_a_clean_stop(tmp_path: Path) -> None:
    def fail(_app: FastAPI, **_kwargs: object) -> None:
        message = "no such address"
        raise OSError(message)

    main([], run=lambda _app, **_kwargs: None)
    before = read_generation(tmp_path / "notebook.db")
    with pytest.raises(OSError, match="no such address"):
        main([], run=fail)

    main([], run=lambda _app, **_kwargs: None)

    assert read_generation(tmp_path / "notebook.db") == before


def test_the_backup_command_needs_no_login_and_prints_the_file(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    calls: list[object] = []
    main([], run=lambda _app, **_kwargs: None)
    monkeypatch.delenv("WHATSHISNAME_OIDC_ISSUER")

    main(["backup"], run=lambda app, **_kwargs: calls.append(app))

    (backup,) = (tmp_path / "backups").iterdir()
    assert capsys.readouterr().out == f"{backup}\n"
    assert calls == []


def test_the_backup_command_fails_without_the_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv(DATA_DIR_VARIABLE)
    with pytest.raises(SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE} is not set"):
        main(["backup"])


def test_the_backup_command_fails_with_the_reason(capsys: pytest.CaptureFixture[str]) -> None:
    # A SystemExit with a text ends the process with status 1.
    with pytest.raises(SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE}: .* no database"):
        main(["backup"])
    assert capsys.readouterr().out == ""


def test_the_restore_command_says_what_it_did_and_needs_no_login(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    calls: list[object] = []
    main([], run=lambda _app, **_kwargs: None)
    monkeypatch.delenv("WHATSHISNAME_OIDC_ISSUER")
    main(["backup"])
    backup = Path(capsys.readouterr().out.strip())

    main(["restore", backup.name], run=lambda app, **_kwargs: calls.append(app))

    (replaced,) = (tmp_path / "backups").glob("*-before-restore.db")
    first, second, third = capsys.readouterr().out.splitlines()
    assert re.fullmatch(rf"Put back {backup}, made on \d{{4}}-\d\d-\d\d at \d\d:\d\d UTC", first)
    assert second == f"The database it replaced is kept as {replaced}"
    assert third.endswith("Now start the server.")
    assert calls == []


@pytest.mark.parametrize(
    ("present", "told"),
    [
        (None, "There was no database to replace."),
        (b"", "The database it replaced is damaged. What is left of it is .*-damaged.db"),
    ],
)
def test_the_restore_command_says_what_became_of_a_lost_database(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], present: bytes | None, told: str
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    # A name that no longer says when it was made.
    kept = (tmp_path / "notebook.db").rename(tmp_path / "kept.db")
    if present is not None:
        (tmp_path / "notebook.db").write_bytes(present)

    main(["restore", str(kept)])

    first, second, _ = capsys.readouterr().out.splitlines()
    assert first == f"Put back {kept}"
    assert re.fullmatch(told, second)


@pytest.mark.parametrize(
    ("folder", "told"),
    [
        ("", "there is no file"),
        ("missing", f"{DATA_DIR_VARIABLE}: there is no folder"),
    ],
)
def test_the_restore_command_fails_with_the_reason(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, folder: str, told: str
) -> None:
    monkeypatch.setenv(DATA_DIR_VARIABLE, str(tmp_path / folder))
    with pytest.raises(SystemExit, match=f"^whatshisname: {told}"):
        main(["restore", "nothing.db"])


@pytest.mark.anyio
async def test_the_command_starts_the_notebooks_own_login() -> None:
    apps: list[FastAPI] = []
    main([], run=lambda app, **_kwargs: apps.append(app))
    transport = httpx2.ASGITransport(app=apps[0])
    async with httpx2.AsyncClient(
        transport=transport, base_url="https://dnd.example.org"
    ) as client:
        answer = await client.get("/", headers={"sec-fetch-mode": "navigate"})
    assert answer.headers["location"] == "https://dnd.example.org/api/login"
