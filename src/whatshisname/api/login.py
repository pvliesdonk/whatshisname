# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Who is asking: what every login is and shares.

The one login of the package, the notebook's own, names a user from their
login session (``whatshisname.api.oidc``). This module holds what any login is
made from, one outside the package too: ``Login``, what the application asks
of one, ``RequireLogin`` and the open paths. How the parts behave, and why:
``docs/design/login.md``. What the outside pieces do:
``docs/design/reference/starlette-authentication.md``.
"""

from typing import TYPE_CHECKING, Final, Protocol

# Private, and what Starlette's routing and FastAPI's frontend() match on; the
# same function keeps this check in step with them (docs/design/reference/asgi-root-path.md).
from starlette._utils import get_route_path
from starlette.datastructures import Headers
from starlette.responses import PlainTextResponse, RedirectResponse, Response
from starlette.status import HTTP_303_SEE_OTHER, HTTP_401_UNAUTHORIZED, WS_1008_POLICY_VIOLATION

from whatshisname.api.client_files import is_api_path
from whatshisname.api.problems import NOT_LOGGED_IN, problem_response
from whatshisname.api.schemas import NotLoggedIn

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from fastapi import FastAPI
    from starlette.requests import Request
    from starlette.types import ASGIApp, Receive, Scope, Send

    from whatshisname.storage.engines import Database

API_DESCRIPTION_PATH: Final = "/api/openapi.json"
"""Where FastAPI serves the API's description, which the client is generated from."""

API_DOCS_PATH: Final = "/api/docs"
"""Where FastAPI serves the API's interactive page."""

TAB_ICON_PATH: Final = "/favicon.svg"
"""The tab's icon in the client's build. Safari's engine asks for it with
credentials "omit", so it may come without the login's cookie
(docs/design/reference/browser-tab-icon.md)."""

TOUCH_ICON_PATH: Final = "/apple-touch-icon.png"
"""An iPhone's home-screen icon in the client's build, rendered from the tab's
icon; Safari's engine fetches icons the same way (#296,
docs/design/reference/web-app-install.md)."""

OPEN_PATHS: Final = frozenset(
    {"/api/health", API_DESCRIPTION_PATH, API_DOCS_PATH, TAB_ICON_PATH, TOUCH_ICON_PATH}
)
"""The only paths answered without a login: the bare health answer, the API's
description and its page, which hold no campaign data (#266), and the two
icons, of the tab and of an iPhone's home screen, which are public in the
repository (#50, #296)."""

_REFUSED: Final = "Not logged in"

STILL_LOGGED_IN: Final = "Logging out failed: the user is still logged in"
"""What the problem of a logout that failed says, for whoever builds a client."""

_NO_STORE: Final = {"cache-control": "no-store"}
"""Keeps a refusal or a redirect to log in out of every cache."""


class LoginSettingsError(ValueError):
    """The login's settings are missing or unusable, so the server must not start."""


type EndLoginSession = Callable[[Request], Awaitable[Response]]
"""Ends the login session of the request to log out, and answers that request."""


class Login(Protocol):
    """How the server learns who is asking, as the application takes it."""

    def put_in_front_of(self, app: FastAPI, database: Database | None) -> EndLoginSession | None:
        """Put this login in front of everything the application answers.

        ``create_app`` calls it once, after it added every other middleware,
        so that the login is the outermost layer. The login adds
        ``AuthenticationMiddleware``, whose user is a ``LoggedInUser``: the
        ``display_name`` that ``/api/me`` answers, and the ``user_id`` of the
        user in the database. Every login records whom it lets in there, at
        their first login (``find_or_add_user``): ``/api/me`` and whatever the
        user changes need that record. A login that learns the user's ``name``
        or ``preferred_username`` also saves both at every login, with
        ``keep_claims``; a login that learns neither leaves that out.

        Inside ``AuthenticationMiddleware`` the login adds ``RequireLogin``
        with at least ``OPEN_PATHS``, which refuses everyone the first left
        anonymous.

        Args:
            app: The application.
            database: The open database; ``None`` for an application without
                one, whose users, if the login names any, get an identifier
                that is recorded nowhere.

        Returns:
            What logging out does under this login, or ``None`` when it has
            no logout.
        """
        ...


class RequireLogin:
    """Refuses every request that ``AuthenticationMiddleware`` left anonymous.

    Under /api the refusal is a problem, elsewhere plain text; both are 401, are
    never kept by a cache and are never a redirect. A WebSocket is closed.
    Paths in ``open_paths`` and non-HTTP scopes (lifespan) pass. With a
    ``login_url``, a browser's navigation outside /api is sent there instead
    of refused.
    """

    def __init__(
        self, app: ASGIApp, open_paths: frozenset[str], login_url: str | None = None
    ) -> None:
        """Wrap the application.

        Args:
            app: The application behind the login.
            open_paths: Paths answered without a login.
            login_url: Where a navigation without a login is sent, when the
                server has a login of its own; ``None`` refuses it.
        """
        self.app = app
        self.open_paths = open_paths
        self.login_url = login_url

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Pass the request on when someone is logged in, or refuse it.

        Args:
            scope: The request's ASGI scope.
            receive: The ASGI receive channel.
            send: The ASGI send channel.
        """
        if scope["type"] not in {"http", "websocket"} or get_route_path(scope) in self.open_paths:
            await self.app(scope, receive, send)
            return
        if scope["user"].is_authenticated:
            await self.app(scope, receive, send)
            return
        if scope["type"] == "websocket":
            await send({"type": "websocket.close", "code": WS_1008_POLICY_VIOLATION})
            return
        if self.login_url is not None and _is_navigation(scope):
            response: Response = RedirectResponse(
                self.login_url, status_code=HTTP_303_SEE_OTHER, headers=_NO_STORE
            )
        else:
            response = _refusal(get_route_path(scope))
        await response(scope, receive, send)


def _is_navigation(scope: Scope) -> bool:
    """Tell whether a request is a browser opening a page outside /api.

    By Fetch Metadata (``Sec-Fetch-Mode: navigate``), or, from a browser that
    sends none, by an ``Accept`` naming HTML. A script's or an asset's request
    is not one, so it never starts a login.
    """
    if scope["type"] != "http" or scope["method"] != "GET" or is_api_path(get_route_path(scope)):
        return False
    headers = Headers(scope=scope)
    mode = headers.get("sec-fetch-mode")
    if mode is not None:
        return mode == "navigate"
    return "text/html" in headers.get("accept", "")


def _refusal(path: str) -> Response:
    """The answer to a request without a login: a problem under /api, plain text elsewhere."""
    status = HTTP_401_UNAUTHORIZED
    if is_api_path(path):
        return problem_response(NotLoggedIn(type=NOT_LOGGED_IN, title=_REFUSED, status=status))
    return PlainTextResponse(_REFUSED, status_code=status, headers=_NO_STORE)
