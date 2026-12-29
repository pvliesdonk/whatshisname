# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""How the server is started, ``serve``, and the ``whatshisname`` command.

The command is the one supported way to run the notebook; ``whatshisname
backup`` backs up its database and ``whatshisname restore`` puts a backup back;
``serve`` starts the server behind any login it
is given. It runs uvicorn with proxy headers off,
so the client address the application sees is the connection's own peer and
nothing a request's ``X-Forwarded-For`` can claim. uvicorn's own command line
would leave them on by default, trusting any request from loopback:
``docs/design/reference/uvicorn-proxy-headers.md``.

Behind a proxy that strips a path prefix, the prefix is passed to uvicorn as
the ASGI root path, the way FastAPI documents it:
``docs/design/reference/asgi-root-path.md``.

uvicorn's access log keeps each request's path and loses its query, which can
hold a login's code or what a user types:
``docs/design/reference/uvicorn-access-log.md``.
"""

import argparse
import logging
import os
import re
import sys
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Final

import uvicorn
from sqlalchemy.exc import SQLAlchemyError

from whatshisname.api.admins import NO_ADMINS, Admins, AdminsSettingError, load_admins
from whatshisname.api.app import create_app
from whatshisname.api.login import LoginSettingsError
from whatshisname.api.oidc import load_oidc_login
from whatshisname.storage.campaigns import NoCampaignNameError, make_first_campaign
from whatshisname.storage.data_folder import (
    DataFolderError,
    back_up_data_folder,
    open_data_folder,
    reason,
)
from whatshisname.storage.restore import RestoreError, restore_backup
from whatshisname.storage.temporary_roster import (
    TemporaryRoster,
    TemporaryRosterError,
    fill_roster,
    read_temporary_roster,
)

if TYPE_CHECKING:
    from collections.abc import Callable, Mapping, Sequence

    from whatshisname.api.login import Login
    from whatshisname.storage.engines import Database

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8000

ROOT_PATH_VARIABLE: Final = "WHATSHISNAME_ROOT_PATH"
"""Names the path prefix the proxy strips, such as ``/tracker``; unset when there is none."""

DATA_DIR_VARIABLE: Final = "WHATSHISNAME_DATA_DIR"
"""Names the folder that holds the database (``docs/design/storage.md``, The data folder)."""

FIRST_CAMPAIGN_VARIABLE: Final = "WHATSHISNAME_FIRST_CAMPAIGN_NAME"
"""Names the campaign the server makes when there is none; read for nothing else."""

TEMPORARY_ROSTER_VARIABLE: Final = "WHATSHISNAME_TEMPORARY_ROSTER_FILE"
"""Names the file that fills the roster until it has a screen.

Temporary: it goes, with all that reads it
(https://github.com/pvliesdonk/whatshisname/issues/488).
"""


class RootPathError(ValueError):
    """The root path is one uvicorn would put in front of every path wrongly."""


@dataclass(frozen=True)
class NotebookSettings:
    """What a start needs to know of the notebook itself.

    Attributes:
        data_folder: The folder that holds the database.
        first_campaign_name: What to call the campaign the server makes when
            there is none; ``None`` when nothing says.
        temporary_roster: What the temporary roster file says; ``None`` when
            there is no file. It goes with the file (#488).
        admins: Who the operator named as an admin.
    """

    data_folder: Path
    first_campaign_name: str | None
    temporary_roster: TemporaryRoster | None = None
    admins: Admins = NO_ADMINS


def load_root_path(environ: Mapping[str, str]) -> str:
    """Read the path prefix the proxy strips, to pass to uvicorn as the root path.

    uvicorn puts the value in front of every request's path as given, so it
    must start with a slash and must not end with one.

    Args:
        environ: The process's environment.

    Returns:
        The prefix, or an empty string when the setting is unset or empty.

    Raises:
        RootPathError: The setting does not start with a slash, or ends with one.
    """
    root_path = environ.get(ROOT_PATH_VARIABLE, "")
    if root_path and (not root_path.startswith("/") or root_path.endswith("/")):
        message = (
            f"{ROOT_PATH_VARIABLE} must start with / and not end with one, "
            f"such as /tracker, or be unset; it is {root_path!r}"
        )
        raise RootPathError(message)
    return root_path


def _parse(argv: Sequence[str] | None) -> argparse.Namespace:
    """Read the command's arguments."""
    parser = argparse.ArgumentParser(
        prog="whatshisname",
        description="Start the notebook's server, or do what COMMAND says instead.",
    )
    parser.add_argument("--host", default=DEFAULT_HOST, help="address to listen on (%(default)s)")
    parser.add_argument(
        "--port", type=int, default=DEFAULT_PORT, help="port to listen on (%(default)s)"
    )
    commands = parser.add_subparsers(dest="command", metavar="COMMAND")
    commands.add_parser(
        "backup",
        help="back up the database, also while the server runs, and print the file made",
        description=(
            f"Back up the database in the folder {DATA_DIR_VARIABLE} names, also while the "
            "server runs, and print the file made. The status is not 0 when there is none."
        ),
    )
    restore = commands.add_parser(
        "restore",
        help="put a backup back in the place of the database, while the server is stopped",
        description=(
            f"Put a backup back in the place of the database in the folder {DATA_DIR_VARIABLE} "
            "names, while the server is stopped. The database it replaces is kept, and everyone "
            "has to log in again. The status is not 0 when nothing was put back."
        ),
    )
    restore.add_argument(
        "backup",
        metavar="BACKUP",
        type=Path,
        help="the name of a file in the folder's own backups, or the path of one elsewhere",
    )
    return parser.parse_args(argv)


def _load_data_folder(environ: Mapping[str, str]) -> Path:
    """Read which folder holds the database, or end the command when nothing says."""
    folder = environ.get(DATA_DIR_VARIABLE, "").strip()
    if not folder:
        message = (
            f"whatshisname: {DATA_DIR_VARIABLE} is not set. It names the folder that holds "
            "the notebook's database; README.md, The data folder, says how to make one"
        )
        raise SystemExit(message)
    return Path(folder)


def _load_temporary_roster(environ: Mapping[str, str], issuer: str) -> TemporaryRoster | None:
    """Temporary (#488): read the roster file when there is one, or end the command."""
    file = environ.get(TEMPORARY_ROSTER_VARIABLE, "").strip()
    if not file:
        return None
    try:
        return read_temporary_roster(Path(file), issuer=issuer)
    except TemporaryRosterError as error:
        message = f"whatshisname: {TEMPORARY_ROSTER_VARIABLE}: {error}"
        raise SystemExit(message) from error


def serve(
    login: Login,
    notebook: NotebookSettings,
    *,
    host: str,
    port: int,
    run: Callable[..., None] = uvicorn.run,
) -> None:
    """Serve the notebook behind a login: one uvicorn process, until it is stopped.

    Proxy headers and the Server header are off, the access log leaves out
    each address's query, and the root path is read from the environment. The
    database is opened before uvicorn starts, and given its first campaign
    when it has none and what a temporary roster file says, so that a folder
    it cannot use or a name that is missing ends the start with a message.

    Args:
        login: How the server learns who is asking.
        notebook: Where the database is, and what goes into it at the start.
        host: The address to listen on.
        port: The port to listen on.
        run: What serves the application; ``uvicorn.run``, replaced in tests.

    Raises:
        SystemExit: uvicorn would mangle the root path; the message names the
            setting.
        DataFolderError: The data folder cannot be used; the caller says where
            it was named.
        NoCampaignNameError: There is no campaign yet, and no name for one;
            the caller says where to give it.
        TemporaryRosterError: The notebook has several campaigns, and the
            temporary roster file is for one.
    """
    try:
        root_path = load_root_path(os.environ)
    except RootPathError as error:
        message = f"whatshisname: {error}"
        raise SystemExit(message) from error
    _log_to_standard_error()
    logging.getLogger("uvicorn.access").addFilter(_leave_out_the_query)
    database = open_data_folder(notebook.data_folder)
    # The application closes the database when it stops, since a SIGTERM can
    # end the process inside run. This does so when the application never ran.
    with closing(database):
        _give_a_first_campaign(database, notebook)
        app = create_app(login, database, notebook.admins)
        # After the login is put in front, which may record a user of its own then.
        if notebook.temporary_roster is not None:
            _fill_the_roster(database, notebook.data_folder, notebook.temporary_roster)
        run(
            app,
            host=host,
            port=port,
            proxy_headers=False,
            server_header=False,
            root_path=root_path,
        )


def _give_a_first_campaign(database: Database, notebook: NotebookSettings) -> None:
    """Make the first campaign when there is none, or refuse to start."""
    try:
        make_first_campaign(database, notebook.first_campaign_name)
    except SQLAlchemyError as error:
        message = (
            f"the database in {notebook.data_folder} could not be given its first campaign: "
            f"{reason(error)}"
        )
        raise DataFolderError(message) from error


def _fill_the_roster(database: Database, data_folder: Path, roster: TemporaryRoster) -> None:
    """Temporary (#488): bring the roster in step with the file, or refuse to start."""
    try:
        fill_roster(database, roster)
    except SQLAlchemyError as error:
        message = (
            f"the database in {data_folder} could not be given the campaign's members: "
            f"{reason(error)}"
        )
        raise DataFolderError(message) from error


def _back_up(data_folder: Path) -> None:
    """Back up the database and print the file, or end the command with the reason."""
    try:
        backup = back_up_data_folder(data_folder)
    except DataFolderError as error:
        message = f"whatshisname: {DATA_DIR_VARIABLE}: {error}"
        raise SystemExit(message) from error
    sys.stdout.write(f"{backup}\n")


def _restore(data_folder: Path, backup: Path) -> None:
    """Put a backup back and say what was done, or end the command with the reason."""
    try:
        restored = restore_backup(data_folder, backup)
    except DataFolderError as error:
        message = f"whatshisname: {DATA_DIR_VARIABLE}: {error}"
        raise SystemExit(message) from error
    except RestoreError as error:
        message = f"whatshisname: {error}"
        raise SystemExit(message) from error
    if restored.replaced is None:
        replaced = "There was no database to replace."
    elif restored.is_damaged:
        replaced = f"The database it replaced is damaged. What is left of it is {restored.replaced}"
    else:
        replaced = f"The database it replaced is kept as {restored.replaced}"
    sys.stdout.write(
        f"Put back {restored.backup}{_when_made(restored.backup)}\n{replaced}\n"
        "Every login session has ended, so everyone has to log in again. Now start the server.\n"
    )


def _when_made(backup: Path) -> str:
    """Tell when a backup was made, when its name still says so."""
    moment = re.match(r"notebook-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-", backup.name)
    return f", made on {moment[1]} at {moment[2]}:{moment[3]} UTC" if moment else ""


def _log_to_standard_error() -> None:
    """Show the operator what the notebook logs, and no other package's log.

    uvicorn sets up its own loggers only, and only once it runs: after the
    database is opened.
    """
    log = logging.getLogger("whatshisname")
    log.setLevel(logging.INFO)
    if not log.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("whatshisname: %(message)s"))
        log.addHandler(handler)


def _leave_out_the_query(record: logging.LogRecord) -> bool:
    """Cut the query off the address in a line of uvicorn's access log, and keep the line.

    A filter of the logger, which stays when uvicorn sets up its logging. The
    address is one of the line's arguments, and the only one that can hold a
    ``?``, so none is picked by its place.
    """
    record.args = tuple(
        value.partition("?")[0] if isinstance(value, str) else value for value in record.args or ()
    )
    return True


def main(argv: Sequence[str] | None = None, run: Callable[..., None] = uvicorn.run) -> None:
    """Start the server with the notebook's own login, or back up or restore its database.

    A backup or a restore needs the data folder's setting only. For a start, the login's
    settings are read from the environment first. Without them, with a mistake
    in who the admins are, with a root path uvicorn would mangle, without a
    data folder it can use, without a name for the first campaign while there
    is none, or with a mistake in the temporary roster file, the server does
    not start.

    Args:
        argv: The command's arguments; the process's own when ``None``.
        run: What serves the application; ``uvicorn.run``, replaced in tests.

    Raises:
        SystemExit: A setting of the login is missing or unusable, or the one
            that names the admins has a mistake, or the root path is unusable,
            or the data folder is missing or unusable, or
            the first campaign has no name, or the temporary roster file has
            a mistake; the message names the setting. Or no backup could be
            made or put back.
    """
    arguments = _parse(argv)
    if arguments.command == "backup":
        _back_up(_load_data_folder(os.environ))
        return
    if arguments.command == "restore":
        _restore(_load_data_folder(os.environ), arguments.backup)
        return
    try:
        login = load_oidc_login(os.environ)
        admins = load_admins(os.environ, login.issuer)
    except (LoginSettingsError, AdminsSettingError) as error:
        message = f"whatshisname: {error}"
        raise SystemExit(message) from error
    notebook = NotebookSettings(
        data_folder=_load_data_folder(os.environ),
        first_campaign_name=os.environ.get(FIRST_CAMPAIGN_VARIABLE, "").strip() or None,
        temporary_roster=_load_temporary_roster(os.environ, login.issuer),
        admins=admins,
    )
    try:
        serve(login, notebook, host=arguments.host, port=arguments.port, run=run)
    except NoCampaignNameError as error:
        message = (
            f"whatshisname: {FIRST_CAMPAIGN_VARIABLE} is not set, and there is no campaign yet. "
            "The server makes the first one and needs a name for it, which nothing can change "
            "yet; README.md, The first campaign"
        )
        raise SystemExit(message) from error
    except TemporaryRosterError as error:
        message = f"whatshisname: {TEMPORARY_ROSTER_VARIABLE}: {error}"
        raise SystemExit(message) from error
    except DataFolderError as error:
        message = f"whatshisname: {DATA_DIR_VARIABLE}: {error}"
        raise SystemExit(message) from error
