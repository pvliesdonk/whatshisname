# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The notebook's own login: OpenID Connect against the operator's login service.

The server is a confidential client running the code flow with PKCE
(Authlib's Starlette client), and keeps a login session of its own once the
browser is back (``whatshisname.api.login_sessions``). How the parts behave:
``docs/design/login.md``; why: decision record 0005. What the outside pieces
do: ``docs/design/reference/python-web-auth-libraries.md``,
``authelia.md`` and ``browser-app-oauth-practice.md``.
"""

import html
import logging
import secrets
import time
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import timedelta
from typing import TYPE_CHECKING, Any, Final
from urllib.parse import urlsplit

import httpx2
from authlib.integrations.base_client import (
    InvalidIDTokenError,
    InvalidUserInfoError,
    MismatchingIssuerError,
)
from authlib.integrations.starlette_client import OAuth, OAuthError
from authlib.oauth2 import OAuth2Error
from sqlalchemy.exc import SQLAlchemyError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.authentication import AuthenticationMiddleware
from starlette.middleware.sessions import SessionMiddleware
from starlette.requests import Request
from starlette.responses import HTMLResponse, Response
from starlette.status import (
    HTTP_204_NO_CONTENT,
    HTTP_400_BAD_REQUEST,
    HTTP_409_CONFLICT,
    HTTP_502_BAD_GATEWAY,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.login import (
    OPEN_PATHS,
    STILL_LOGGED_IN,
    LoginSettingsError,
    RequireLogin,
)
from whatshisname.api.login_sessions import (
    LOGIN_SESSION_COOKIE,
    LoginSessionBackend,
    LoginSessionTimeouts,
    clear_login_session_cookie,
    set_login_session_cookie,
)
from whatshisname.api.problems import plain_problem, problem_response
from whatshisname.storage.changes import wall_clock
from whatshisname.storage.login_sessions import LoginSessions
from whatshisname.storage.members import find_campaigns_waiting_for, link_who_waits
from whatshisname.storage.users import UserClaims, find_or_add_user, keep_claims

if TYPE_CHECKING:
    from collections.abc import Callable
    from datetime import datetime
    from uuid import UUID

    from authlib.integrations.starlette_client import StarletteOAuth2App
    from fastapi import FastAPI

    from whatshisname.api.login import EndLoginSession
    from whatshisname.storage.engines import Database

_LOG: Final = logging.getLogger(__name__)
_LOGGED_CHARACTERS: Final = 200

ISSUER_VARIABLE: Final = "WHATSHISNAME_OIDC_ISSUER"
"""Names the login service's issuer, as its ID tokens carry it."""

CLIENT_ID_VARIABLE: Final = "WHATSHISNAME_OIDC_CLIENT_ID"
CLIENT_SECRET_VARIABLE: Final = "WHATSHISNAME_OIDC_CLIENT_SECRET"  # noqa: S105 -- the variable's name, not a secret

PUBLIC_URL_VARIABLE: Final = "WHATSHISNAME_PUBLIC_URL"
"""Names the address browsers open, path prefix included; the redirect URI is built from it."""

IDLE_HOURS_VARIABLE: Final = "WHATSHISNAME_SESSION_IDLE_HOURS"
MAX_HOURS_VARIABLE: Final = "WHATSHISNAME_SESSION_MAX_HOURS"

LOGIN_PATH: Final = "/api/login"
CALLBACK_PATH: Final = "/api/login/callback"

LOGIN_COOKIE: Final = "__Host-whatshisname-login"
"""The cookie of a login in progress: Authlib's state, PKCE verifier and nonce, signed."""

LOGIN_COOKIE_SECONDS: Final = 600
"""How long a login in progress may take, at the login service's page included."""

LOOP_SECONDS: Final = 60.0
"""A new login this soon after one completed means the login session cookie did not come back.

Read on a monotonic clock: the login-in-progress cookie that holds the time
is signed with a key of this process, so it is unreadable after a restart.
"""

SCOPE: Final = "openid profile"
_COMPLETED: Final = "completed_at"
_NO_STORE: Final = {"cache-control": "no-store"}


@dataclass(frozen=True)
class OidcLogin:
    """The notebook's own login: which login service, as which client, at which address.

    Attributes:
        issuer: The login service's issuer URL, exactly as the ID token
            carries it in ``iss``.
        client_id: The client id registered with it.
        client_secret: The client's secret.
        public_url: The address browsers open, path prefix included, without
            a trailing slash.
        timeouts: When a login session ends.
        transport: How to reach the login service; httpx2's own when
            ``None``, a fake one in tests.
        clock: Seconds from any fixed point, for the loop guard;
            ``time.monotonic``, replaced in tests.
        login_session_clock: Tells the moment, for the login sessions'
            timeouts and for when a user logged in; the server's own clock,
            replaced in tests.
    """

    issuer: str
    client_id: str
    client_secret: str = field(repr=False)
    public_url: str
    timeouts: LoginSessionTimeouts = field(default_factory=LoginSessionTimeouts)
    transport: httpx2.AsyncBaseTransport | None = field(default=None, compare=False, repr=False)
    clock: Callable[[], float] = field(default=time.monotonic, compare=False, repr=False)
    login_session_clock: Callable[[], datetime] = field(
        default=wall_clock, compare=False, repr=False
    )

    @property
    def redirect_uri(self) -> str:
        """Where the login service sends the browser back to."""
        return self.public_url + CALLBACK_PATH

    def put_in_front_of(self, app: FastAPI, database: Database | None) -> EndLoginSession:
        """Put the notebook's own login in front of everything the application answers.

        A navigation without a login session is sent to log in; every other
        request without one is refused with 401.

        Args:
            app: The application.
            database: Where users and login sessions are kept; ``None`` for an
                application without one, where nobody can log in.

        Returns:
            What logging out does under this login.
        """
        login_sessions = self._login_sessions(database) if database else None
        routes = OidcRoutes(self, login_sessions)
        app.add_api_route(LOGIN_PATH, routes.start_login, methods=["GET"], include_in_schema=False)
        app.add_api_route(
            CALLBACK_PATH, routes.finish_login, methods=["GET"], include_in_schema=False
        )
        app.add_middleware(
            RequireLogin,
            open_paths=OPEN_PATHS | {LOGIN_PATH, CALLBACK_PATH},
            login_url=self.public_url + LOGIN_PATH,
        )
        app.add_middleware(AuthenticationMiddleware, backend=LoginSessionBackend(login_sessions))
        # Its key is the process's own: a login in progress need not outlive a restart.
        app.add_middleware(
            SessionMiddleware,
            secret_key=secrets.token_urlsafe(32),
            session_cookie=LOGIN_COOKIE,
            max_age=LOGIN_COOKIE_SECONDS,
            path="/",
            same_site="lax",
            https_only=True,
        )
        return routes.end_login_session

    def _login_sessions(self, database: Database) -> LoginSessions:
        """The login sessions in a database, with this login's timeouts."""
        return LoginSessions(
            database,
            idle=self.timeouts.idle,
            absolute=self.timeouts.absolute,
            clock=self.login_session_clock,
        )


def _https_url(environ: Mapping[str, str], variable: str, *, keep_slash: bool = False) -> str:
    """Read a required https address, without a trailing slash unless told to keep it."""
    value = environ.get(variable, "").strip()
    if not keep_slash:
        value = value.rstrip("/")
    if not value:
        message = f"{variable} is not set; the notebook's own login needs it"
        raise LoginSettingsError(message)
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname or parts.query or parts.fragment:
        message = f"{variable} must be an https address with no query or fragment; it is {value!r}"
        raise LoginSettingsError(message)
    return value


def _required(environ: Mapping[str, str], variable: str) -> str:
    """Read a required setting that may not be blank."""
    value = environ.get(variable, "").strip()
    if not value:
        message = f"{variable} is not set; the notebook's own login needs it"
        raise LoginSettingsError(message)
    return value


def _hours(environ: Mapping[str, str], variable: str, default: timedelta) -> timedelta:
    """Read a whole, positive number of hours, or the default when unset."""
    text = environ.get(variable, "").strip()
    if not text:
        return default
    message = f"{variable} must be a whole number of hours above 0; it is {text!r}"
    if not text.isdecimal() or int(text) == 0:
        raise LoginSettingsError(message)
    try:
        return timedelta(hours=int(text))
    except OverflowError as error:
        raise LoginSettingsError(message) from error


def load_oidc_login(environ: Mapping[str, str]) -> OidcLogin:
    """Read the notebook's own login from the environment.

    Args:
        environ: The environment, such as ``os.environ``.

    Returns:
        The login.

    Raises:
        LoginSettingsError: A setting is missing or unusable; the message
            names it.
    """
    defaults = LoginSessionTimeouts()
    return OidcLogin(
        issuer=_https_url(environ, ISSUER_VARIABLE, keep_slash=True),
        client_id=_required(environ, CLIENT_ID_VARIABLE),
        client_secret=_required(environ, CLIENT_SECRET_VARIABLE),
        public_url=_https_url(environ, PUBLIC_URL_VARIABLE),
        timeouts=LoginSessionTimeouts(
            idle=_hours(environ, IDLE_HOURS_VARIABLE, defaults.idle),
            absolute=_hours(environ, MAX_HOURS_VARIABLE, defaults.absolute),
        ),
    )


def _page(status: int, text: str, link: str, link_text: str, *, refresh: bool = False) -> Response:
    """A small page that says what happened and links on; never cached."""
    target = html.escape(link, quote=True)
    head = f'<meta http-equiv="refresh" content="0; url={target}">' if refresh else ""
    body = (
        f'<!doctype html><html><head><meta charset="utf-8">{head}<title>Whatshisname</title>'
        f'</head><body><p>{html.escape(text)}</p><p><a href="{target}">{html.escape(link_text)}</a>'
        "</p></body></html>"
    )
    return HTMLResponse(body, status_code=status, headers=_NO_STORE)


@dataclass(frozen=True)
class _Identity:
    """Who logged in, as the login service named them.

    Attributes:
        issuer: The login service's issuer.
        subject: Its subject for the user; with the issuer, what identifies them.
        name: The name shown for them.
        claims: The names it gave, which the name shown is taken from.
    """

    issuer: str
    subject: str
    name: str
    claims: UserClaims


class OidcRoutes:
    """The two steps of a browser's login: start it, and take the browser back."""

    def __init__(self, login: OidcLogin, login_sessions: LoginSessions | None) -> None:
        """Register the login service as an Authlib client.

        Args:
            login: The login's settings.
            login_sessions: The login sessions, in the database that has the
                users too; ``None`` without a database.
        """
        self.login = login
        self.login_sessions = login_sessions
        client_kwargs: dict[str, Any] = {"scope": SCOPE, "code_challenge_method": "S256"}
        if login.transport is not None:
            client_kwargs["transport"] = login.transport
        oauth = OAuth()
        self.provider: StarletteOAuth2App = oauth.register(
            "provider",
            client_id=login.client_id,
            client_secret=login.client_secret,
            # The discovery document and every ID token must name this issuer.
            issuer=login.issuer,
            # OpenID Connect Discovery §4: drop a trailing slash before the path.
            server_metadata_url=login.issuer.rstrip("/") + "/.well-known/openid-configuration",
            client_kwargs=client_kwargs,
        )

    def _start_again(self, status: int, text: str) -> Response:
        """A failed login's page, with a link to start a new one."""
        return _page(status, text, self.login.public_url + LOGIN_PATH, "Log in again")

    def _failed(self, status: int, text: str) -> Response:
        """Log the exception being handled, then answer a failed login's page.

        The page tells someone only what they can act on; the log keeps
        the login service's own words for the operator.
        """
        _LOG.warning("Login failed (%d): %s", status, text, exc_info=True)
        return self._start_again(status, text)

    async def start_login(self, request: Request) -> Response:
        """Send the browser to the login service, unless a login just completed.

        Args:
            request: The navigation that starts the login.

        Returns:
            A redirect to the login service; or, when a login completed in
            this browser under a minute ago and the login session cookie did not
            come back, a page that says so instead of going round again.
        """
        completed = request.session.get(_COMPLETED)
        # One login in progress per browser: Authlib would otherwise keep up
        # to five in the cookie, each for an hour.
        request.session.clear()
        if isinstance(completed, float) and self.login.clock() - completed < LOOP_SECONDS:
            _LOG.warning("Login loop stopped: the login session cookie did not come back.")
            return self._start_again(
                HTTP_409_CONFLICT,
                "You logged in, but this browser did not keep the notebook's login cookie.",
            )
        try:
            return await self.provider.authorize_redirect(request, self.login.redirect_uri)
        except MismatchingIssuerError:
            return self._failed(HTTP_502_BAD_GATEWAY, WRONG_ISSUER)
        except httpx2.HTTPError:
            return self._failed(HTTP_502_BAD_GATEWAY, UNREACHABLE)
        except _UNREADABLE:
            return self._failed(HTTP_502_BAD_GATEWAY, UNREADABLE)

    async def finish_login(self, request: Request) -> Response:
        """Check the login service's answer, find or add the user and begin a login session.

        Args:
            request: The login service's redirect back, with its code and state.

        Returns:
            A page that moves on to the notebook with the login session cookie set,
            or a page that says what failed.
        """
        try:
            identity = await self._identity(request)
        except InvalidIDTokenError:
            return self._failed(HTTP_400_BAD_REQUEST, INVALID)
        except (OAuthError, OAuth2Error) as error:
            # Not the traceback: anyone can send the callback an error, so its
            # words go to the log quoted and cut short, never raw.
            _LOG.warning(
                "Login failed: error=%r description=%r",
                str(error.error)[:_LOGGED_CHARACTERS],
                str(error.description)[:_LOGGED_CHARACTERS],
            )
            return self._start_again(HTTP_400_BAD_REQUEST, _failure(error.error))
        except httpx2.HTTPError:
            return self._failed(HTTP_502_BAD_GATEWAY, UNREACHABLE)
        except _RefusedError as error:
            return self._failed(HTTP_400_BAD_REQUEST, str(error))
        except _UNREADABLE:
            return self._failed(HTTP_502_BAD_GATEWAY, UNREADABLE)
        return await self._begin_login_session(request, identity)

    async def end_login_session(self, request: Request) -> Response:
        """Log the user out: end their login session here, and leave the login service's.

        The login in progress is emptied too, so that logging in again at
        once is not taken for a login loop.

        Args:
            request: The request to log out, from a user with a live login session.

        Returns:
            An empty answer that clears the login session cookie; or, when
            the login session could not be ended, a problem that leaves the
            browser logged in, since anyone with the id still is.
        """
        session_id = request.cookies.get(LOGIN_SESSION_COOKIE, "")
        try:
            if self.login_sessions is not None:
                await run_in_threadpool(self.login_sessions.end, session_id)
        except SQLAlchemyError:
            _LOG.warning("Logging out failed: the login session lives on.", exc_info=True)
            return problem_response(plain_problem(HTTP_503_SERVICE_UNAVAILABLE, STILL_LOGGED_IN))
        request.session.clear()
        response = Response(status_code=HTTP_204_NO_CONTENT, headers=_NO_STORE)
        clear_login_session_cookie(response)
        return response

    async def _begin_login_session(self, request: Request, identity: _Identity) -> Response:
        """Log in who the login service named: the page that moves on, or one that says why not."""
        if self.login_sessions is None:
            return self._start_again(HTTP_503_SERVICE_UNAVAILABLE, UNRECORDED)
        try:
            # Off the event loop: a write may wait for another one, and every
            # request would wait with it.
            session_id = await run_in_threadpool(self._log_in, self.login_sessions, identity)
        except SQLAlchemyError:
            return self._failed(HTTP_503_SERVICE_UNAVAILABLE, UNRECORDED)
        request.session[_COMPLETED] = self.login.clock()
        # A page rather than a redirect: a navigation the notebook's own page
        # starts is same-site, so the Strict cookie comes with it even when
        # the login began with a link on another site.
        response = _page(
            200, "Logged in.", self.login.public_url + "/", "Open the notebook", refresh=True
        )
        set_login_session_cookie(response, session_id, self.login.timeouts)
        return response

    async def _identity(self, request: Request) -> _Identity:
        """Exchange the code, check the ID token and read who logged in."""
        # Authlib checks the ID token's issuer against the one registered and
        # its audience for the client id
        # (docs/design/reference/python-web-auth-libraries.md).
        token = await self.provider.authorize_access_token(request)
        claims = token.get("userinfo")
        if not isinstance(claims, Mapping):
            message = "The login service sent no ID token."
            raise _RefusedError(message)
        try:
            info = await self.provider.userinfo(token=token)
        except InvalidUserInfoError as error:
            # A signed answer that fails a check has a cause. Without one, the
            # answer is for another subject: Authlib's third case, an unsigned
            # answer, needs a signing algorithm registered, and none is.
            message = INVALID if error.__cause__ else TWO_PEOPLE
            raise _RefusedError(message) from error
        name = _name(info) or _name(claims)
        if not name:
            message = "The login service sent no name for you."
            raise _RefusedError(message)
        return _Identity(
            issuer=str(claims["iss"]),
            subject=str(claims["sub"]),
            name=name,
            claims=UserClaims(
                name=_claim(info, "name") or _claim(claims, "name"),
                preferred_username=_claim(info, "preferred_username")
                or _claim(claims, "preferred_username"),
            ),
        )

    def _log_in(self, login_sessions: LoginSessions, identity: _Identity) -> str:
        """Find or add who logged in, keep their names, link who waits for them, begin a session.

        The names are kept first: a member who is to wait from then on finds
        the user by them, so nobody is left waiting for a user who is here.
        """
        database = login_sessions.database
        user_id = find_or_add_user(database, issuer=identity.issuer, subject=identity.subject)
        keep_claims(database, user_id, identity.claims, clock=self.login.login_session_clock)
        if identity.claims.preferred_username is not None:
            _link_who_waits(database, user_id, identity.claims.preferred_username)
        return login_sessions.begin(user_id=user_id, name=identity.name)


def _link_who_waits(database: Database, user_id: UUID, preferred_username: str) -> None:
    """Link the members who wait for the name someone logged in with, in every campaign.

    One that cannot be linked now stops neither the login nor the others: they
    go on waiting, and the next login tries again.
    """
    try:
        with database.reader.connect() as connection:
            campaigns = find_campaigns_waiting_for(connection, preferred_username)
    except SQLAlchemyError:
        _LOG.warning("Who waits for a user at their login could not be read.", exc_info=True)
        return
    for campaign_id in campaigns:
        try:
            link_who_waits(
                database, campaign_id, user_id=user_id, preferred_username=preferred_username
            )
        except SQLAlchemyError:
            _LOG.warning("A member who waits was not linked at a login.", exc_info=True)


class _RefusedError(Exception):
    """The login service's answer is not one to log in with; the message is the page's."""


_UNREADABLE: Final = (ValueError, KeyError, RuntimeError)
"""What Authlib raises when the login service answers something it cannot read:
a body that is not JSON, or a discovery document without an address it needs."""

UNREACHABLE: Final = "The login service cannot be reached."
UNREADABLE: Final = "The login service answered something the notebook cannot read."
WRONG_ISSUER: Final = "The login service is not the one this notebook is set up for."
INVALID: Final = "The login service's answer is invalid."
TWO_PEOPLE: Final = "The login service named two different people."
UNRECORDED: Final = "The notebook cannot save anything right now, so it could not log you in."

KNOWN_ERRORS: Final = frozenset(
    {
        # RFC 6749 §4.1.2.1 and §5.2
        "access_denied",
        "invalid_client",
        "invalid_grant",
        "invalid_request",
        "invalid_scope",
        "server_error",
        "temporarily_unavailable",
        "unauthorized_client",
        "unsupported_grant_type",
        "unsupported_response_type",
        # OpenID Connect Core §3.1.2.6
        "account_selection_required",
        "consent_required",
        "interaction_required",
        "login_required",
        # Authlib's own
        "mismatching_state",
        "missing_code",
    }
)
"""Error codes a failed login's page names; any other text from the query is not shown."""


def _failure(code: object) -> str:
    """What a failed login's page says: the error code when it is a known one."""
    if isinstance(code, str) and code in KNOWN_ERRORS:
        return f"Logging in failed: {code}."
    return "Logging in failed."


def _name(claims: Mapping[str, object]) -> str | None:
    """The name shown: ``name``, else ``preferred_username``, when not blank."""
    for key in ("name", "preferred_username"):
        if value := _claim(claims, key):
            return value.strip()
    return None


def _claim(claims: Mapping[str, object], key: str) -> str | None:
    """A claim exactly as it was given; None when it is missing, blank or not a text."""
    value = claims.get(key)
    return value if isinstance(value, str) and value.strip() else None
