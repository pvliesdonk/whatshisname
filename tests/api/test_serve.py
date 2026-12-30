# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the ``whatshisname`` command that starts the server."""

import logging
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import uuid7

import httpx2
import pytest

from tests.support.campaigns import add_another_campaign
from tests.support.database import read_generation, rows
from whatshisname.api.admins import ADMINS_VARIABLE, Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE
from whatshisname.api.serve import (
    DATA_DIR_VARIABLE,
    FIRST_CAMPAIGN_VARIABLE,
    ROOT_PATH_VARIABLE,
    TEMPORARY_ROSTER_VARIABLE,
    main,
)
from whatshisname.storage.changes import record_change
from whatshisname.storage.engines import open_database
from whatshisname.storage.revisions import make_database
from whatshisname.storage.tables import CAMPAIGN, CHANGE, MEMBER
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from fastapi import FastAPI

# The command makes its database in a real folder.
pytestmark = pytest.mark.medium


@pytest.fixture(autouse=True)
def _required_settings_only(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """Set a login, an empty data folder and a name, and keep the shell's settings out."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    monkeypatch.delenv(ROOT_PATH_VARIABLE, raising=False)
    monkeypatch.delenv(ADMINS_VARIABLE, raising=False)
    monkeypatch.delenv(TEMPORARY_ROSTER_VARIABLE, raising=False)
    monkeypatch.setenv("WHATSHISNAME_OIDC_ISSUER", "https://login.example.org")
    monkeypatch.setenv("WHATSHISNAME_OIDC_CLIENT_ID", "whatshisname")
    monkeypatch.setenv("WHATSHISNAME_OIDC_CLIENT_SECRET", "s3cret")
    monkeypatch.setenv("WHATSHISNAME_PUBLIC_URL", "https://dnd.example.org")
    monkeypatch.setenv(DATA_DIR_VARIABLE, str(tmp_path))
    monkeypatch.setenv(FIRST_CAMPAIGN_VARIABLE, "The Salt Road")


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


def campaign_names(folder: Path) -> list[str]:
    """What the campaigns in a folder's database are called."""
    with closing(open_database(folder / "notebook.db")) as database:
        return [campaign["name"] for campaign in rows(database, CAMPAIGN)]


def test_a_first_start_makes_the_campaign_before_it_serves(tmp_path: Path) -> None:
    while_serving: list[str] = []
    main([], run=lambda _app, **_kwargs: while_serving.extend(campaign_names(tmp_path)))
    assert while_serving == ["The Salt Road"]


def archive_the_campaign(folder: Path) -> None:
    """Archive the first campaign in a folder's database."""
    with closing(open_database(folder / "notebook.db")) as database:
        campaign_id = rows(database, CAMPAIGN)[0]["id"]
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            write.change(CAMPAIGN, {"id": campaign_id, "archived": 1})


def changes(folder: Path) -> list[dict[str, Any]]:
    """The changes in a folder's database."""
    with closing(open_database(folder / "notebook.db")) as database:
        return rows(database, CHANGE)


@pytest.mark.parametrize("others", [0, 1], ids=["the only one", "beside one in use"])
def test_a_start_changes_nothing_in_an_archived_campaign_and_makes_no_other(
    tmp_path: Path, others: int
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    archive_the_campaign(tmp_path)
    with closing(open_database(tmp_path / "notebook.db")) as database:
        for _ in range(others):
            add_another_campaign(database)
    before = changes(tmp_path)

    calls: list[object] = []
    main([], run=lambda app, **_kwargs: calls.append(app))

    assert len(calls) == 1
    assert changes(tmp_path) == before


@pytest.mark.parametrize("name", [None, "Another"])
def test_once_there_is_a_campaign_the_setting_does_nothing(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, name: str | None
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    monkeypatch.delenv(FIRST_CAMPAIGN_VARIABLE)
    if name is not None:
        monkeypatch.setenv(FIRST_CAMPAIGN_VARIABLE, name)
    main([], run=lambda _app, **_kwargs: None)
    assert campaign_names(tmp_path) == ["The Salt Road"]


@pytest.mark.parametrize("value", [None, "", " "], ids=["unset", "empty", "blank"])
def test_the_command_does_not_start_without_a_campaign_or_a_name_for_one(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, value: str | None
) -> None:
    # As a database of an earlier build is: whole, and without a campaign.
    make_database(tmp_path / "notebook.db")
    monkeypatch.delenv(FIRST_CAMPAIGN_VARIABLE)
    if value is not None:
        monkeypatch.setenv(FIRST_CAMPAIGN_VARIABLE, value)
    calls: list[object] = []
    with pytest.raises(SystemExit, match=rf"^whatshisname: {FIRST_CAMPAIGN_VARIABLE} is not set"):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []

    monkeypatch.setenv(FIRST_CAMPAIGN_VARIABLE, " The Salt Road ")
    main([], run=lambda _app, **_kwargs: None)
    assert campaign_names(tmp_path) == ["The Salt Road"]


def test_the_command_does_not_start_when_the_campaign_cannot_be_written(tmp_path: Path) -> None:
    make_database(tmp_path / "notebook.db")
    with closing(sqlite3.connect(tmp_path / "notebook.db")) as connection, connection:
        connection.execute(
            "CREATE TRIGGER refuse BEFORE INSERT ON list"
            " BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"
        )
    calls: list[object] = []
    with pytest.raises(
        SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE}: .*campaign: the disk is full$"
    ):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


# Temporary, up to the next line like this one: these go with the roster file (#488).


@pytest.fixture
def roster_file(monkeypatch: pytest.MonkeyPatch, tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A roster file that lists Anna, outside the data folder, which the setting names."""
    file = tmp_path_factory.mktemp("roster") / "roster.toml"
    file.write_text('[[member]]\nname = "Anna"\nsubject = "subject-a"\n', "utf-8")
    monkeypatch.setenv(TEMPORARY_ROSTER_VARIABLE, str(file))
    return file


def let_anna_log_in(folder: Path) -> None:
    """Record Anna as her first login at the settings' login service does."""
    with closing(open_database(folder / "notebook.db")) as database:
        find_or_add_user(database, issuer="https://login.example.org", subject="subject-a")


def member_names(folder: Path) -> list[str]:
    """What the members in a folder's database are called."""
    with closing(open_database(folder / "notebook.db")) as database:
        return [member["name"] for member in rows(database, MEMBER)]


@pytest.mark.usefixtures("roster_file")
def test_a_start_after_their_first_login_makes_someone_a_member_before_it_serves(
    tmp_path: Path,
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    assert member_names(tmp_path) == []
    let_anna_log_in(tmp_path)

    while_serving: list[str] = []
    main([], run=lambda _app, **_kwargs: while_serving.extend(member_names(tmp_path)))

    assert while_serving == ["Anna"]


@pytest.mark.usefixtures("roster_file")
def test_a_start_with_a_roster_file_changes_nothing_in_an_archived_campaign(
    tmp_path: Path,
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    let_anna_log_in(tmp_path)
    archive_the_campaign(tmp_path)
    before = changes(tmp_path)

    calls: list[object] = []
    main([], run=lambda app, **_kwargs: calls.append(app))

    assert len(calls) == 1
    assert changes(tmp_path) == before


@pytest.mark.usefixtures("roster_file")
@pytest.mark.parametrize("value", [None, "", " "], ids=["unset", "empty", "blank"])
def test_without_a_roster_file_the_roster_stays_as_it_is(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, value: str | None
) -> None:
    # compose passes a variable that is not set as an empty one.
    main([], run=lambda _app, **_kwargs: None)
    let_anna_log_in(tmp_path)
    main([], run=lambda _app, **_kwargs: None)
    monkeypatch.delenv(TEMPORARY_ROSTER_VARIABLE)
    if value is not None:
        monkeypatch.setenv(TEMPORARY_ROSTER_VARIABLE, value)

    main([], run=lambda _app, **_kwargs: None)

    assert member_names(tmp_path) == ["Anna"]


def test_a_mistake_in_the_roster_file_ends_the_start_before_it_does_anything(
    tmp_path: Path, roster_file: Path
) -> None:
    roster_file.write_text("[[member]]", "utf-8")
    calls: list[object] = []
    with pytest.raises(SystemExit) as refused:
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert refused.value.code == (
        f"whatshisname: {TEMPORARY_ROSTER_VARIABLE}: {roster_file}: member 1 has no name"
    )
    assert calls == []
    assert list(tmp_path.iterdir()) == []


@pytest.mark.usefixtures("roster_file")
def test_the_command_does_not_start_when_the_roster_file_may_be_for_another_campaign(
    tmp_path: Path,
) -> None:
    main([], run=lambda _app, **_kwargs: None)
    campaign_id = uuid7()
    with (
        closing(open_database(tmp_path / "notebook.db")) as database,
        record_change(database, user_id=None, campaign_id=campaign_id) as write,
    ):
        second = {"id": campaign_id, "name": "Another", "first_session_number": 1}
        write.add(CAMPAIGN, {**second, "archived": 0})
    calls: list[object] = []
    with pytest.raises(SystemExit, match=rf"^whatshisname: {TEMPORARY_ROSTER_VARIABLE}: .* are 2$"):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


@pytest.mark.usefixtures("roster_file")
def test_the_command_does_not_start_when_the_members_cannot_be_written(tmp_path: Path) -> None:
    main([], run=lambda _app, **_kwargs: None)
    let_anna_log_in(tmp_path)
    with closing(sqlite3.connect(tmp_path / "notebook.db")) as connection, connection:
        connection.execute(
            "CREATE TRIGGER refuse BEFORE INSERT ON member"
            " BEGIN SELECT RAISE(ABORT, 'the disk is full'); END"
        )
    calls: list[object] = []
    with pytest.raises(
        SystemExit, match=rf"^whatshisname: {DATA_DIR_VARIABLE}: .*members: the disk is full$"
    ):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


# The end of what is temporary (#488).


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
