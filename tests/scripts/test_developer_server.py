# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the script that starts the server for a developer."""

import asyncio
from contextlib import closing
from typing import TYPE_CHECKING, Any
from uuid import UUID

import httpx2
import pytest

from scripts import developer_server
from scripts.developer_server import CAMPAIGN_NAME, DEVELOPER_ISSUER, MEMBER_NAME, main
from tests.support.campaigns import add_another_campaign
from tests.support.database import rows
from whatshisname.api.app import CLIENT_DIR_VARIABLE
from whatshisname.api.login import LoginSettingsError
from whatshisname.api.oidc import (
    CLIENT_ID_VARIABLE,
    CLIENT_SECRET_VARIABLE,
    ISSUER_VARIABLE,
    PUBLIC_URL_VARIABLE,
    load_oidc_login,
)
from whatshisname.api.serve import ROOT_PATH_VARIABLE
from whatshisname.storage.engines import open_database
from whatshisname.storage.tables import CAMPAIGN, CHANGE, MEMBER, USER, USER_CLAIMS

if TYPE_CHECKING:
    from pathlib import Path

    from fastapi import FastAPI

# The script makes its database in a real folder.
pytestmark = pytest.mark.medium


@pytest.fixture(autouse=True)
def data_folder(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    """Stand in for the developer's own folder, and keep the shell's settings out."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    monkeypatch.delenv(ROOT_PATH_VARIABLE, raising=False)
    folder = tmp_path / ".data"
    monkeypatch.setattr(developer_server, "DATA_FOLDER", folder)
    return folder


def _who_asks(app: FastAPI) -> dict[str, Any]:
    """What an application the script made says of whoever asks."""

    async def ask() -> dict[str, Any]:
        transport = httpx2.ASGITransport(app=app)
        async with httpx2.AsyncClient(transport=transport, base_url="http://test") as client:
            answer: dict[str, Any] = (await client.get("/api/me")).json()
        return answer

    # The script closed the database when it stopped serving; the request opens it again.
    with closing(app.state.database):
        return asyncio.run(ask())


def _notebook_in(folder: Path) -> dict[str, list[dict[str, Any]]]:
    """The users, campaigns, members and changes in a folder's database."""
    with closing(open_database(folder / "notebook.db")) as database:
        return {table.name: rows(database, table) for table in (USER, CAMPAIGN, MEMBER, CHANGE)}


def test_the_script_serves_on_loopback_with_the_options_of_the_package() -> None:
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


def test_the_script_takes_no_address_to_listen_on(capsys: pytest.CaptureFixture[str]) -> None:
    # Anyone who can reach the server is the fixed name (T13).
    calls: list[object] = []
    with pytest.raises(SystemExit):
        main(["--host", "0.0.0.0"], run=lambda app, **_kwargs: calls.append(app))  # noqa: S104 -- the address it must refuse
    assert "unrecognized arguments: --host" in capsys.readouterr().err
    assert calls == []


@pytest.mark.parametrize("name", ["", " "])
def test_the_script_takes_no_blank_name(name: str, capsys: pytest.CaptureFixture[str]) -> None:
    # `make serve-api DEV_USER=` would otherwise log in a user with no name.
    calls: list[object] = []
    with pytest.raises(SystemExit):
        main(["--name", name], run=lambda app, **_kwargs: calls.append(app))
    assert "--name must not be blank" in capsys.readouterr().err
    assert calls == []


def test_the_developer_is_in_a_campaign_before_the_server_listens(data_folder: Path) -> None:
    while_serving: dict[str, list[dict[str, Any]]] = {}
    main([], run=lambda _app, **_kwargs: while_serving.update(_notebook_in(data_folder)))

    [user] = while_serving["user"]
    [campaign] = while_serving["campaign"]
    [member] = while_serving["member"]
    assert (campaign["name"], campaign["archived"]) == (CAMPAIGN_NAME, 0)
    assert (member["campaign_id"], member["user_id"]) == (campaign["id"], user["id"])
    assert (member["name"], member["archived"]) == (MEMBER_NAME, 0)
    # As the API records it: made by the developer, not by the notebook itself.
    made = while_serving["change"][-1]
    assert (made["campaign_id"], made["user_id"]) == (campaign["id"], user["id"])


def test_a_second_start_changes_nothing(data_folder: Path) -> None:
    main([], run=lambda _app, **_kwargs: None)
    before = _notebook_in(data_folder)
    main([], run=lambda _app, **_kwargs: None)
    assert _notebook_in(data_folder) == before


def test_a_notebook_that_has_a_campaign_gets_no_other(data_folder: Path) -> None:
    # Made by another way than this script's, archived, and without the developer.
    main(["--name", "zoë"], run=lambda _app, **_kwargs: None)
    with closing(open_database(data_folder / "notebook.db")) as database:
        campaign_id = add_another_campaign(database, 1, archived=1)
    main([], run=lambda _app, **_kwargs: None)
    notebook = _notebook_in(data_folder)
    assert [each["id"] for each in notebook["campaign"]] == [campaign_id]
    assert notebook["member"] == []


def test_another_name_starts_a_notebook_without_a_campaign_until_the_developer_does(
    data_folder: Path,
) -> None:
    main(["--name", "zoë"], run=lambda _app, **_kwargs: None)
    assert _notebook_in(data_folder)["campaign"] == []
    main([], run=lambda _app, **_kwargs: None)
    assert [each["name"] for each in _notebook_in(data_folder)["campaign"]] == [CAMPAIGN_NAME]


def test_the_start_ends_when_the_api_refuses_the_campaign(monkeypatch: pytest.MonkeyPatch) -> None:
    # The name is the script's own and no argument gives it, so there is no seam.
    monkeypatch.setattr(developer_server, "CAMPAIGN_NAME", " ")
    calls: list[object] = []
    with pytest.raises(httpx2.HTTPStatusError, match="422"):
        main([], run=lambda app, **_kwargs: calls.append(app))
    assert calls == []


def test_the_developers_name_is_kept_as_both_names_a_login_service_gives(
    data_folder: Path,
) -> None:
    main(["--name", "zoë"], run=lambda _app, **_kwargs: None)
    with closing(open_database(data_folder / "notebook.db")) as database:
        [user] = rows(database, USER)
        [names] = rows(database, USER_CLAIMS)
    assert names["user_id"] == user["id"]
    assert (names["name"], names["preferred_username"]) == ("zoë", "zoë")


def test_the_script_keeps_its_database_in_the_folder_it_is_given(
    data_folder: Path, tmp_path: Path
) -> None:
    # The browser tests give each run a new one.
    given = tmp_path / "run" / "8790"
    main(["--data-folder", str(given)], run=lambda _app, **_kwargs: None)
    assert [path.name for path in given.iterdir()] == ["notebook.db"]
    assert not data_folder.exists()


def test_a_folder_the_script_cannot_use_is_named_by_its_option(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    # Not by the setting of the whatshisname command, which the script does not read.
    (tmp_path / "backups").mkdir()
    calls: list[object] = []
    with pytest.raises(SystemExit):
        main(["--data-folder", str(tmp_path)], run=lambda app, **_kwargs: calls.append(app))
    assert "error: --data-folder: the folder" in capsys.readouterr().err
    assert calls == []


@pytest.mark.parametrize(("argv", "name"), [([], "dev"), (["--name", " zoë "], "zoë")])
def test_every_request_is_from_the_fixed_name(argv: list[str], name: str) -> None:
    apps: list[FastAPI] = []
    main(argv, run=lambda app, **_kwargs: apps.append(app))
    assert _who_asks(apps[0])["name"] == name


def test_the_developer_is_an_admin_and_another_name_is_not() -> None:
    apps: list[FastAPI] = []
    answers: list[tuple[bool, bool]] = []
    for name in ["zoë", "dev", "zoë"]:
        main(["--name", name], run=lambda app, **_kwargs: apps.append(app))
        answer = _who_asks(apps[-1])
        answers.append((answer["is_admin"], answer["notebook_has_admin"]))
    # The notebook has no admin until dev is in its database.
    assert answers == [(False, False), (True, True), (False, True)]


def test_the_script_records_its_user_once_and_says_who_each_request_is_from(
    data_folder: Path,
) -> None:
    apps: list[FastAPI] = []
    for name in ["zoë", "zoë", "dev"]:
        main(["--name", name], run=lambda app, **_kwargs: apps.append(app))

    with closing(open_database(data_folder / "notebook.db")) as database:
        users = {user["id"]: (user["issuer"], user["subject"]) for user in rows(database, USER)}
    assert sorted(users.values()) == [(DEVELOPER_ISSUER, "dev"), (DEVELOPER_ISSUER, "zoë")]
    asking = _who_asks(apps[1])
    assert users[UUID(asking["id"])] == (DEVELOPER_ISSUER, asking["subject"])
    assert asking["subject"] == "zoë"


def test_no_login_service_can_name_the_developers_user() -> None:
    environ = {
        ISSUER_VARIABLE: DEVELOPER_ISSUER,
        CLIENT_ID_VARIABLE: "a client",
        CLIENT_SECRET_VARIABLE: "a secret",
        PUBLIC_URL_VARIABLE: "https://notebook.example",
    }
    with pytest.raises(LoginSettingsError, match=ISSUER_VARIABLE):
        load_oidc_login(environ)
