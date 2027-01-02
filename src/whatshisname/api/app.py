# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The application factory."""

import os
from contextlib import asynccontextmanager, closing
from typing import TYPE_CHECKING, Any, Final

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import Response
from fastapi.routing import APIRoute
from starlette.status import (
    HTTP_204_NO_CONTENT,
    HTTP_404_NOT_FOUND,
    HTTP_422_UNPROCESSABLE_CONTENT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname import __version__
from whatshisname.api.admins import NO_ADMINS, admin_router
from whatshisname.api.campaigns import (
    campaign_router,
    campaigns_router,
    every_campaign_router,
    member_or_admin_router,
)
from whatshisname.api.changes import changes_router
from whatshisname.api.client_files import CLIENT_DIR_VARIABLE, ClientCacheControl, client_router
from whatshisname.api.entities import entities_router
from whatshisname.api.entries import entries_router
from whatshisname.api.forgery import SAFE_METHODS, RefuseForgedRequests
from whatshisname.api.lists import lists_router
from whatshisname.api.login import (
    API_DESCRIPTION_PATH,
    API_DOCS_PATH,
    OPEN_PATHS,
    STILL_LOGGED_IN,
)
from whatshisname.api.members import members_router
from whatshisname.api.new_campaigns import new_campaigns_router
from whatshisname.api.parameters import RefuseUnknownParameters
from whatshisname.api.problems import (
    answer_errors_as_problems,
    describe_problems,
    plain_problem,
    problem_response,
)
from whatshisname.api.reads import DatabaseDep
from whatshisname.api.schemas import Health, User, VersionInfo
from whatshisname.api.sessions import sessions_router
from whatshisname.api.title_matches import title_matches_router
from whatshisname.api.users import every_user_router, users_router
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.users import find_identities, find_identity, find_preferred_username

if TYPE_CHECKING:
    from collections.abc import AsyncIterator, Callable
    from contextlib import AbstractAsyncContextManager

    from whatshisname.api.admins import Admins
    from whatshisname.api.login import EndLoginSession, Login
    from whatshisname.storage.engines import Database

_NAME = "Whatshisname"

_API_PATH: Final = "/api"

NO_LOGOUT: Final = "This login has no logout"

__all__ = ["CLIENT_DIR_VARIABLE", "create_app"]

# Once, and not for each application: an included router stays included.
campaign_router.include_router(lists_router)
campaign_router.include_router(entities_router)
campaign_router.include_router(entries_router)
campaign_router.include_router(changes_router)
campaign_router.include_router(title_matches_router)
campaign_router.include_router(sessions_router)
member_or_admin_router.include_router(members_router)
member_or_admin_router.include_router(users_router)
admin_router.include_router(every_user_router)
admin_router.include_router(every_campaign_router)
admin_router.include_router(new_campaigns_router)


class _Application(FastAPI):
    """FastAPI, with the API's problems in its description."""

    def openapi(self) -> dict[str, Any]:
        """Describe the API, naming the problems it answers."""
        return describe_problems(
            super().openapi(),
            open_paths=OPEN_PATHS,
            safe_methods=SAFE_METHODS,
            campaign_path=f"{_API_PATH}{campaign_router.prefix}",
        )


def _operation_id(route: APIRoute) -> str:
    """Name an operation after its route function.

    The generated client takes its names from the operation ids, so they are
    chosen rather than FastAPI's default, which runs the function's name, the
    path and the method together. FastAPI warns when two routes share an id,
    and the tests turn that warning into a failure. How FastAPI uses the id:
    ``docs/design/reference/fastapi-openapi.md``.
    """
    return route.name


def _closing_at_the_stop(
    database: Database,
) -> Callable[[FastAPI], AbstractAsyncContextManager[None]]:
    """Make the lifespan that closes the database once no request is left.

    Code after ``uvicorn.run`` may never run: once the application has
    stopped, uvicorn raises the signal that stopped it again, and a SIGTERM
    then ends the process.
    """

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        with closing(database):
            yield

    return lifespan


def create_app(
    login: Login, database: Database | None = None, admins: Admins = NO_ADMINS
) -> FastAPI:
    """Build the application.

    The API description and its interactive page are served under /api as
    well, so the client owns every path outside it. When the environment
    variable ``WHATSHISNAME_CLIENT_DIR`` names the client's build, FastAPI's
    ``frontend()`` answers every request outside /api from it, and
    ``ClientCacheControl`` says how long a browser may keep each answer.
    Every error under /api is a problem, the two refusals below included
    (``whatshisname.api.problems``). A query parameter the description does
    not name is refused, too (``whatshisname.api.parameters``).
    The login puts itself in front of everything: it names who is asking
    and refuses everyone it cannot name, except on the paths it leaves open
    (at least ``OPEN_PATHS``).
    Inside the login, ``RefuseForgedRequests`` refuses a request that may
    change something unless the notebook's page sent it. ``/api/logout``
    does what the login says logging out is, and answers 404 when it has none.

    Args:
        login: How the server learns who is asking.
        database: The open database, which the routes read, where the login
            keeps users and login sessions, and which the application closes
            when it stops; ``None`` for an application that is only described
            or tested without one.
        admins: Who the operator named as an admin; nobody unless given.

    Returns:
        A new application with every route registered.
    """
    app = _Application(
        title=_NAME,
        version=__version__,
        openapi_url=API_DESCRIPTION_PATH,
        docs_url=API_DOCS_PATH,
        redoc_url=None,
        # FastAPI would otherwise register this helper page at /docs/…,
        # outside /api; nothing here signs in through the interactive page.
        swagger_ui_oauth2_redirect_url=None,
        # A path that differs only by a trailing slash is unknown, not
        # redirected: a client's call under /api never meets a redirect,
        # so that an ended login stays a plain 401 to it.
        redirect_slashes=False,
        generate_unique_id_function=_operation_id,
        lifespan=_closing_at_the_stop(database) if database else None,
    )
    # Where a route finds it (whatshisname.api.reads).
    app.state.database = database
    app.state.admins = admins
    answer_errors_as_problems(app)

    client_dir = os.environ.get(CLIENT_DIR_VARIABLE)
    if client_dir:
        # Checked here, so a missing build or fallback page stops the start.
        app.include_router(client_router(client_dir))
        app.add_middleware(ClientCacheControl)

    # Inside the login, so a request without one is still refused for that.
    app.add_middleware(RefuseForgedRequests)
    end_login_session = login.put_in_front_of(app, database) or _no_log_out
    app.include_router(_api_router(end_login_session))
    return app


def _api_router(end_login_session: EndLoginSession) -> APIRouter:
    """Make the router every route of the API hangs on.

    It refuses a query parameter the description does not name. The steps of a
    browser's login hang on the application itself: what the login service adds
    to the address it sends a browser back to is not the notebook's to refuse.
    """
    router = APIRouter(
        prefix=_API_PATH,
        dependencies=[Depends(RefuseUnknownParameters())],
        # So every operation can give it, one that takes no input too.
        responses={HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Invalid request"}},
    )

    @router.get("/health")
    async def read_health() -> Health:
        """Say that the server is up, for the image's health check."""
        return Health(status="up")

    @router.get("/me")
    def read_current_user(request: Request, response: Response, database: DatabaseDep) -> User:
        """Tell the user asking who they are, whether they are an admin, and whether any user is."""
        response.headers["cache-control"] = "no-store"
        user_id = request.user.user_id
        admins = request.app.state.admins
        with read_notebook(database) as reading:
            identity = find_identity(reading.connection, user_id)
            preferred_username = find_preferred_username(reading.connection, user_id)
            may_be_admins = find_identities(reading.connection, admins.subjects)
        return User(
            id=user_id,
            name=request.user.display_name,
            subject=identity.subject,
            preferred_username=preferred_username,
            is_admin=admins.include(identity),
            notebook_has_admin=any(admins.include(each) for each in may_be_admins),
        )

    @router.get("/version")
    async def read_version() -> VersionInfo:
        """Report which software is answering, and which version of it."""
        return VersionInfo(name=_NAME, version=__version__)

    @router.post(
        "/logout",
        status_code=HTTP_204_NO_CONTENT,
        responses={
            HTTP_404_NOT_FOUND: {"description": NO_LOGOUT},
            HTTP_503_SERVICE_UNAVAILABLE: {"description": STILL_LOGGED_IN},
        },
    )
    async def log_out(request: Request) -> Response:
        """Log the user out: end their login session in the notebook.

        The login service's own session stays. Under a login that has no
        login session to end the answer is 404. When it could not be ended the
        answer is 503, and the user is still logged in.
        """
        return await end_login_session(request)

    router.include_router(campaigns_router)
    router.include_router(campaign_router)
    router.include_router(member_or_admin_router)
    router.include_router(admin_router)
    return router


async def _no_log_out(_request: Request) -> Response:
    """Logging out under a login that has no logout: not possible."""
    return problem_response(plain_problem(HTTP_404_NOT_FOUND, NO_LOGOUT))
