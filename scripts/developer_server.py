# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Start the server for a developer: no login service, every request from one fixed name.

It is the package's own server behind a login that checks nothing, so it
stays outside the package and the image, and listens on 127.0.0.1 only, with
no option to change that: whoever reaches it is that user
(``docs/design/login.md``, Developer's run).

The user is recorded in the database at the start, and a new database gets a
campaign with a name of the script's own. Its members are those of
``developer_roster.toml`` beside the script. The user whose name is ``dev``,
as it is when none is given, is an admin; a user with another name is not. The
database is in a folder of its own, ``.data`` in the repository, which git
ignores and the script makes; remove the folder to start with an empty
notebook.

Usage: ``python -m scripts.developer_server [--port PORT] [--name NAME]
[--data-folder FOLDER]``;
`make serve-api` and the browser tests run it.
"""

import argparse
from pathlib import Path
from typing import TYPE_CHECKING, Final
from uuid import uuid7

import uvicorn
from starlette.authentication import AuthCredentials, AuthenticationBackend
from starlette.middleware.authentication import AuthenticationMiddleware

from whatshisname.api.admins import Admins
from whatshisname.api.login import OPEN_PATHS, RequireLogin
from whatshisname.api.login_sessions import LoggedInUser
from whatshisname.api.serve import DEFAULT_PORT, NotebookSettings, serve
from whatshisname.storage.data_folder import DataFolderError
from whatshisname.storage.temporary_roster import TemporaryRosterError, read_temporary_roster
from whatshisname.storage.users import UserClaims, find_or_add_user, keep_claims

if TYPE_CHECKING:
    from collections.abc import Callable, Sequence
    from uuid import UUID

    from fastapi import FastAPI
    from starlette.requests import HTTPConnection

    from whatshisname.storage.engines import Database

HOST: Final = "127.0.0.1"
"""The one address it listens on, reachable from this machine only."""

DATA_FOLDER: Final = Path(__file__).parents[1] / ".data"
"""Where the developer's database is, unless another folder is given."""

DEVELOPER_ISSUER: Final = "developer"
"""What stands where a login service's issuer would, for the user of a developer's run.

A login service's issuer is an ``https`` address, or the package's login does
not start, so no user it names is ever taken for this one.
"""

DEVELOPER: Final = "dev"
"""Who every request is from, unless another name is given.

Only this user is an admin, so that another name shows what everyone else sees.
"""

CAMPAIGN_NAME: Final = "Developer's campaign"
"""What the campaign in a new developer's database is called."""

ROSTER_FILE: Final = Path(__file__).with_name("developer_roster.toml")
"""Who is in that campaign.

Temporary: it is read as the operator's roster file is, and goes with it
(https://github.com/pvliesdonk/whatshisname/issues/488).
"""


class FixedNameLogin:
    """A login that checks nothing: every request is from the same user."""

    def __init__(self, name: str) -> None:
        """Keep the name.

        Args:
            name: The user every request is from.
        """
        self.name = name

    def put_in_front_of(self, app: FastAPI, database: Database | None) -> None:
        """Name every request as the one user, recorded now; there is no logout.

        Args:
            app: The application.
            database: Where the user is recorded; ``None`` records nobody.
        """
        user_id = self._record(database) if database else uuid7()
        user = LoggedInUser(user_id=user_id, name=self.name)
        app.add_middleware(RequireLogin, open_paths=OPEN_PATHS)
        app.add_middleware(AuthenticationMiddleware, backend=_OneUser(user))

    def _record(self, database: Database) -> UUID:
        """Record the user as a login does, with the one name in both claims."""
        user_id = find_or_add_user(database, issuer=DEVELOPER_ISSUER, subject=self.name)
        keep_claims(database, user_id, UserClaims(self.name, self.name))
        return user_id


class _OneUser(AuthenticationBackend):
    """Names every request as the same user."""

    def __init__(self, user: LoggedInUser) -> None:
        """Keep the user."""
        self.user = user

    async def authenticate(
        self,
        conn: HTTPConnection,  # noqa: ARG002 -- the backend interface passes it; the user is the same for all
    ) -> tuple[AuthCredentials, LoggedInUser]:
        """Name the user asking: always the same one."""
        return AuthCredentials(["authenticated"]), self.user


def main(argv: Sequence[str] | None = None, run: Callable[..., None] = uvicorn.run) -> None:
    """Start the server on this machine only, with every request from one name.

    Args:
        argv: The script's arguments; the process's own when ``None``.
        run: What serves the application; ``uvicorn.run``, replaced in tests.

    Raises:
        SystemExit: An argument is unknown or unusable, such as a blank name
            or a data folder without its database, or the roster file has a
            mistake or the database several campaigns.
    """
    parser = argparse.ArgumentParser(
        prog="python -m scripts.developer_server",
        description=f"Start the notebook's server on {HOST}, without a login service.",
    )
    parser.add_argument(
        "--port", type=int, default=DEFAULT_PORT, help="port to listen on (%(default)s)"
    )
    parser.add_argument("--name", default=DEVELOPER, help="who every request is from (%(default)s)")
    parser.add_argument(
        "--data-folder",
        type=Path,
        default=DATA_FOLDER,
        help="folder of the database, made when missing (%(default)s)",
    )
    arguments = parser.parse_args(argv)
    name = arguments.name.strip()
    if not name:
        parser.error("--name must not be blank: it is who every request is from")
    arguments.data_folder.mkdir(parents=True, exist_ok=True)
    try:
        serve(
            FixedNameLogin(name),
            NotebookSettings(
                data_folder=arguments.data_folder,
                first_campaign_name=CAMPAIGN_NAME,
                temporary_roster=read_temporary_roster(ROSTER_FILE, issuer=DEVELOPER_ISSUER),
                admins=Admins(DEVELOPER_ISSUER, frozenset({DEVELOPER})),
            ),
            host=HOST,
            port=arguments.port,
            run=run,
        )
    except DataFolderError as error:
        parser.error(f"--data-folder: {error}")
    except TemporaryRosterError as error:
        parser.error(f"the roster of a developer's run: {error}")


if __name__ == "__main__":
    main()
