# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The check that every route answers those who may ask it, and nobody else.

``MAY_ASK`` is the table of who may do what (``docs/design/api.md``, Who may
read and change a campaign). The check walks every route of the server and
asks each as everyone the table knows. A route in a campaign is for whoever is
part of it, without being named, unless ``FOR_AN_ADMIN_TOO`` names it: so one
that is added later and lets an admin in fails until it is named there. Any
other route is known by its name in ``OUTSIDE_A_CAMPAIGN``, and one that is
neither fails. The check returns what departs, so that a second test can show
that it finds a departure.

The client's files are no routes of the API, and are left out
(``test_client_files.py``).
"""

import re
from dataclasses import dataclass
from datetime import date
from enum import Enum
from functools import partial
from typing import TYPE_CHECKING, Final
from uuid import UUID, uuid7

import httpx2
import pytest
from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket
from fastapi.responses import JSONResponse
from fastapi.routing import iter_route_contexts

from tests.fakes.oidc_provider import CLIENT_ID, CLIENT_SECRET, ISSUER, FakeOidcProvider
from tests.support.campaigns import (
    add_another_campaign,
    add_entity_in,
    add_entry,
    add_member,
    add_session,
)
from tests.support.database import rows
from tests.support.login import NOTEBOOK_URL
from whatshisname.api.admins import Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.api.campaigns import (
    NO_SUCH_CAMPAIGN,
    campaign_router,
    member_or_admin_router,
    require_member,
    require_member_or_admin,
)
from whatshisname.api.forgery import REQUEST_HEADER, SAFE_METHODS
from whatshisname.api.login_sessions import DEFAULT_ABSOLUTE, DEFAULT_IDLE, LOGIN_SESSION_COOKIE
from whatshisname.api.oidc import OidcLogin
from whatshisname.api.problems import CAMPAIGN_ARCHIVED, NOT_AN_ADMIN
from whatshisname.storage.changes import record_change
from whatshisname.storage.login_sessions import LoginSessions
from whatshisname.storage.tables import CAMPAIGN, CHANGE, MEMBER
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable, Iterator, Mapping

    from fastapi import FastAPI

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


class Asker(Enum):
    """Everyone a route is asked as."""

    NOBODY = "someone who is not logged in"
    PART_OF_IT = "a user who is part of the campaign"
    ELSEWHERE = "a user who is part of another campaign only"
    PUT_OUT = "a user whose member there is archived"
    ADMIN = "an admin who is part of no campaign"
    ADMIN_PUT_OUT = "an admin whose member there is archived"


class Kind(Enum):
    """The kinds of route there are, by whom they are for."""

    FOR_ANYONE = "for anyone"
    FOR_USERS = "for any user who is logged in"
    IN_A_CAMPAIGN = "for whoever is part of the campaign"
    FOR_A_MEMBER_OR_AN_ADMIN = "for whoever is part of the campaign, and for admins"
    FOR_ADMINS = "for admins"


_ADMINS: Final = frozenset({Asker.ADMIN, Asker.ADMIN_PUT_OUT})

MAY_ASK: Final = {
    Kind.FOR_ANYONE: frozenset(Asker),
    Kind.FOR_USERS: frozenset(Asker) - {Asker.NOBODY},
    Kind.IN_A_CAMPAIGN: frozenset({Asker.PART_OF_IT}),
    Kind.FOR_A_MEMBER_OR_AN_ADMIN: _ADMINS | {Asker.PART_OF_IT},
    Kind.FOR_ADMINS: _ADMINS,
}
"""Who may ask a route of each kind."""

OUTSIDE_A_CAMPAIGN: Final[dict[Kind, dict[str, str]]] = {
    Kind.FOR_ANYONE: {
        "GET /api/health": "whether the server is up, for the image's health check",
        "GET /api/openapi.json": "the API's description, which holds nothing of a campaign",
        "HEAD /api/openapi.json": "as its GET",
        "GET /api/docs": "a page for a person, made from the description",
        "HEAD /api/docs": "as its GET",
        "GET /api/login": "begins a login, so nobody is logged in yet",
        "GET /api/login/callback": "ends a login, on the login service's word",
    },
    Kind.FOR_USERS: {
        "GET /api/me": "who is asking, told to them alone",
        "GET /api/version": "which software answers",
        "POST /api/logout": "ends the user's own login session, and touches no campaign",
        "GET /api/campaigns": "gives only the campaigns the user is part of",
    },
    Kind.FOR_ADMINS: {
        "GET /api/admin/campaigns": "every campaign by its name, also one the admin is not part of",
        "GET /api/admin/users": "every user, also for a campaign that is still to be made",
        "POST /api/campaigns": "makes a campaign, which nobody is part of before",
    },
}
"""The routes outside a campaign by their kind, each with the reason."""

_A_CAMPAIGN: Final = "/api/campaigns/{campaign_id}"

FOR_AN_ADMIN_TOO: Final = {
    f"PATCH {_A_CAMPAIGN}": "an admin renames, archives and brings back every campaign",
    f"GET {_A_CAMPAIGN}/members": "an admin sees the roster of every campaign",
    f"POST {_A_CAMPAIGN}/members": "an admin adds a member, themselves too",
    f"PATCH {_A_CAMPAIGN}/members/{{member_id}}": "an admin corrects a roster as a member does",
    f"GET {_A_CAMPAIGN}/users": "whom an admin can link to a member there",
}
"""The routes in a campaign that an admin need not be part of it for, each with the reason."""

_WITH_A_BODY: Final = {
    f"PATCH {_A_CAMPAIGN}": {"based_on": "a", "name": "II"},
}
"""The one change whose body has to fit before it is refused in an archived campaign.

Another body would bring the campaign back, which is let through.
"""


@dataclass(frozen=True)
class _Notebook:
    """A campaign with something in it, and who is and is not part of it."""

    database: Database
    in_it: Mapping[str, UUID]
    """What stands in an address for each thing of the campaign, by the parameter's name."""
    users: Mapping[Asker, UUID]
    login_sessions: LoginSessions

    def address(self, path: str, **others: UUID) -> str:
        """An address of a route, with a made-up identifier for what the campaign has none of."""
        known = {**self.in_it, **others}
        return re.sub(r"\{(\w+)\}", lambda name: str(known.get(name[1], uuid7())), path)

    def headers(self, asker: Asker) -> dict[str, str]:
        """What the page of this asker sends, in a login session of its own if they have one."""
        asked = {REQUEST_HEADER: "tests"}
        if asker in self.users:
            # A new one each time, since a route may end it.
            session = self.login_sessions.begin(user_id=self.users[asker], name=asker.name)
            asked["cookie"] = f"{LOGIN_SESSION_COOKIE}={session}"
        return asked


@pytest.fixture
def filled(notebook: Database, campaign_id: UUID) -> _Notebook:
    """The first campaign with an entity that has an entry, and a user for each asker."""
    # The first campaign has lists already.
    entity_id = add_entity_in(notebook, campaign_id)
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 23))
    entry_id = add_entry(
        notebook, campaign_id, entity_id=entity_id, session_id=session_id, text="Fog."
    )
    users: dict[Asker, UUID] = {
        asker: find_or_add_user(notebook, issuer=ISSUER, subject=asker.name)
        for asker in Asker
        if asker is not Asker.NOBODY
    }
    another = add_another_campaign(notebook)
    for asker, campaign, archived in (
        (Asker.PART_OF_IT, campaign_id, 0),
        (Asker.ELSEWHERE, another, 0),
        (Asker.PUT_OUT, campaign_id, 1),
        (Asker.ADMIN_PUT_OUT, campaign_id, 1),
    ):
        add_member(notebook, campaign, name=asker.name, user_id=users[asker], archived=archived)
    return _Notebook(
        notebook,
        {"campaign_id": campaign_id, "entity_id": entity_id, "entry_id": entry_id},
        users,
        LoginSessions(notebook, idle=DEFAULT_IDLE, absolute=DEFAULT_ABSOLUTE),
    )


@pytest.fixture
def app(notebook: Database, provider: FakeOidcProvider, monkeypatch: pytest.MonkeyPatch) -> FastAPI:
    """The application as it is served, with the notebook's own login."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    login = OidcLogin(
        issuer=ISSUER,
        client_id=CLIENT_ID,
        client_secret=CLIENT_SECRET,
        public_url=NOTEBOOK_URL,
        transport=provider.transport,
    )
    return create_app(login, notebook, Admins(ISSUER, frozenset(each.name for each in _ADMINS)))


def _routes(app: FastAPI) -> Iterator[tuple[str, str]]:
    """The method and path of every route; one that has no method, as a WebSocket's, says so."""
    for route in iter_route_contexts(app.routes):
        for method in sorted(route.methods or {"WITHOUT A METHOD"}):
            yield method, route.path or ""


def _kind_of(route: str, path: str, outside: Mapping[Kind, Mapping[str, str]]) -> Kind | None:
    """The kind of a route, or ``None`` for one that the table does not know."""
    if route.startswith("WITHOUT A METHOD"):
        return None
    if path == _A_CAMPAIGN or path.startswith(f"{_A_CAMPAIGN}/"):
        return Kind.FOR_A_MEMBER_OR_AN_ADMIN if route in FOR_AN_ADMIN_TOO else Kind.IN_A_CAMPAIGN
    return next((kind for kind, named in outside.items() if route in named), None)


def _finds_no_campaign(response: httpx2.Response) -> bool:
    """Whether an answer says that there is no such campaign."""
    if response.status_code != 404:
        return False
    found: bool = response.json().get("detail") == NO_SUCH_CAMPAIGN
    return found


def _takes_an_admin(response: httpx2.Response) -> bool:
    """Whether an answer says that it takes an admin."""
    if response.status_code != 403:
        return False
    given: str = response.json()["type"]
    return given == NOT_AN_ADMIN


async def _what_departs(
    asker: Asker,
    answer: httpx2.Response,
    *,
    ask_unknown: Callable[[], Awaitable[httpx2.Response]],
    kind: Kind,
) -> str | None:
    """Say how an answer departs from the table.

    For an asker who may ask, any answer but a refusal will do: the requests
    have no body and some made-up identifiers, so a 422 or another 404 shows
    that they got past the check. An error the server does not handle fails
    the test by itself, since the transport raises it.

    Args:
        asker: Who asked.
        answer: What they were answered.
        ask_unknown: Makes the same request in a campaign there is not.
        kind: The kind of the route that answered.
    """
    if asker in MAY_ASK[kind]:
        is_refused = answer.status_code in {401, 403} or _finds_no_campaign(answer)
        return f"refuses {asker.value}" if is_refused else None
    if asker is Asker.NOBODY:
        return None if answer.status_code == 401 else f"answers {asker.value}"
    if kind is Kind.FOR_ADMINS:
        return None if _takes_an_admin(answer) else f"answers {asker.value}"
    if not _finds_no_campaign(answer):
        return f"answers {asker.value}"
    unknown = await ask_unknown()
    alike = (answer.status_code, answer.headers, answer.content) == (
        unknown.status_code,
        unknown.headers,
        unknown.content,
    )
    return None if alike else f"tells {asker.value} that there is such a campaign"


async def changes_in_an_archived_campaign(app: FastAPI, filled: _Notebook) -> list[str]:
    """Name each route in a campaign that does not say to those it is for that it is archived.

    A read has to answer as it does in a campaign in use, and no route may
    tell anyone else more than that there is no such campaign.
    """
    found = []
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url=NOTEBOOK_URL) as http:
        for method, path in _routes(app):
            route = f"{method} {path}"
            kind = _kind_of(route, path, {})
            if kind not in {Kind.IN_A_CAMPAIGN, Kind.FOR_A_MEMBER_OR_AN_ADMIN}:
                continue
            for asker in sorted(MAY_ASK[kind], key=lambda each: each.name):
                answer = await http.request(
                    method,
                    filled.address(path),
                    json=_WITH_A_BODY.get(route),
                    headers=filled.headers(asker),
                )
                says_so = answer.status_code == 409 and answer.json()["type"] == CAMPAIGN_ARCHIVED
                if says_so and method in SAFE_METHODS:
                    found.append(f"{route}: refuses a read to {asker.value}")
                if not says_so and method not in SAFE_METHODS:
                    found.append(f"{route}: takes a change from {asker.value}")
    return found


async def departures(
    app: FastAPI, filled: _Notebook, outside: Mapping[Kind, Mapping[str, str]] = OUTSIDE_A_CAMPAIGN
) -> list[str]:
    """Name each route that answers someone who may not ask it, or refuses someone who may."""
    found = []
    transport = httpx2.ASGITransport(app=app)
    for method, path in _routes(app):
        route = f"{method} {path}"
        kind = _kind_of(route, path, outside)
        if kind is None:
            found.append(f"{route}: is of no kind the table knows")
            continue
        for asker in Asker:
            # A client for each, so that no cookie of one asker is another's.
            async with httpx2.AsyncClient(
                transport=transport, base_url=NOTEBOOK_URL, headers=filled.headers(asker)
            ) as http:
                answer = await http.request(method, filled.address(path))
                elsewhere = filled.address(path, campaign_id=uuid7())
                departs = await _what_departs(
                    asker,
                    answer,
                    ask_unknown=partial(http.request, method, elsewhere),
                    kind=kind,
                )
            if departs:
                found.append(f"{route}: {departs}")
    return found


async def test_every_route_answers_those_who_may_ask_it_and_nobody_else(
    app: FastAPI, filled: _Notebook
) -> None:
    routes = [f"{method} {path}" for method, path in _routes(app)]

    assert await departures(app, filled) == []

    named = {route for each in OUTSIDE_A_CAMPAIGN.values() for route in each}
    named |= FOR_AN_ADMIN_TOO.keys()
    assert named <= set(routes)
    assert f"GET {_A_CAMPAIGN}/entities/{{entity_id}}" in routes


@pytest.fixture
def archived(filled: _Notebook, campaign_id: UUID) -> _Notebook:
    """The same notebook, with the campaign archived."""
    with record_change(filled.database, user_id=None, campaign_id=campaign_id) as write:
        write.change(CAMPAIGN, {"id": campaign_id, "archived": 1})
    return filled


async def test_an_archived_campaign_is_read_as_before_and_takes_no_change(
    app: FastAPI, archived: _Notebook
) -> None:
    before = rows(archived.database, CHANGE)

    assert await changes_in_an_archived_campaign(app, archived) == []
    # Whoever is not part of it is told nothing, not even that it is archived.
    assert await departures(app, archived) == []

    assert rows(archived.database, CHANGE) == before


async def test_the_check_finds_the_routes_that_depart_in_an_archived_campaign(
    app: FastAPI, archived: _Notebook, monkeypatch: pytest.MonkeyPatch
) -> None:
    part_of_it = Depends(require_member)
    in_a_campaign = APIRouter(prefix=_A_CAMPAIGN)

    @in_a_campaign.post("/guarded", dependencies=campaign_router.dependencies)
    async def change_guarded() -> None: ...

    @in_a_campaign.delete("/unguarded", dependencies=[part_of_it])
    async def change_unguarded() -> None: ...

    @in_a_campaign.get("/refused", dependencies=[part_of_it])
    async def refuse_a_read() -> JSONResponse:
        return JSONResponse({"type": CAMPAIGN_ARCHIVED}, 409)

    @in_a_campaign.put("/unguarded", dependencies=[Depends(require_member_or_admin)])
    async def change_unguarded_as_an_admin_too() -> None: ...

    app.include_router(in_a_campaign)
    monkeypatch.setitem(FOR_AN_ADMIN_TOO, f"PUT {_A_CAMPAIGN}/unguarded", "")

    member = Asker.PART_OF_IT.value
    assert await changes_in_an_archived_campaign(app, archived) == [
        f"DELETE {_A_CAMPAIGN}/unguarded: takes a change from {member}",
        f"GET {_A_CAMPAIGN}/refused: refuses a read to {member}",
        *(
            f"PUT {_A_CAMPAIGN}/unguarded: takes a change from {asker.value}"
            for asker in (Asker.ADMIN, Asker.ADMIN_PUT_OUT, Asker.PART_OF_IT)
        ),
    ]


def _add_unguarded_routes_for_admins(app: FastAPI) -> None:
    """Add a read and a change that only an admin should get, without the check."""

    @app.get("/api/admins/unguarded")
    async def read_as_anyone() -> None: ...

    @app.post("/api/admins/unguarded")
    async def change_as_anyone(name: str) -> str:
        return name


async def test_the_check_finds_the_routes_that_depart(app: FastAPI, filled: _Notebook) -> None:
    in_a_campaign = APIRouter(prefix=_A_CAMPAIGN)

    @in_a_campaign.get("/guarded/{thing_id}", dependencies=campaign_router.dependencies)
    async def read_guarded(thing_id: UUID) -> UUID:
        return thing_id

    @in_a_campaign.get("/for-an-admin-too", dependencies=member_or_admin_router.dependencies)
    async def read_as_an_admin_too() -> None: ...

    @in_a_campaign.get("/unguarded")
    async def read_unguarded() -> None: ...

    @in_a_campaign.post("/unguarded")
    async def change_unguarded(name: str) -> str:
        return name

    @in_a_campaign.get("/for-the-archived-too")
    def read_as_archived(request: Request, campaign_id: UUID) -> None:
        member = {"user_id": request.user.user_id, "campaign_id": campaign_id}
        if not any(member.items() <= dict(each).items() for each in rows(filled.database, MEMBER)):
            raise HTTPException(404, NO_SUCH_CAMPAIGN)

    @in_a_campaign.get("/telling")
    def tell(campaign_id: UUID) -> None:
        is_there = any(each["id"] == campaign_id for each in rows(filled.database, CAMPAIGN))
        raise HTTPException(404, NO_SUCH_CAMPAIGN, {"x-there": "yes"} if is_there else None)

    @app.post("/api/things")
    async def add_thing() -> None: ...

    @app.websocket(f"{_A_CAMPAIGN}/live")
    async def follow(_socket: WebSocket) -> None: ...

    app.include_router(in_a_campaign)
    _add_unguarded_routes_for_admins(app)
    outside = {
        Kind.FOR_ADMINS: OUTSIDE_A_CAMPAIGN[Kind.FOR_ADMINS]
        | {
            "GET /api/admins/unguarded": "",
            "POST /api/admins/unguarded": "",
        },
        # Two named as of each other's kind.
        Kind.FOR_ANYONE: OUTSIDE_A_CAMPAIGN[Kind.FOR_ANYONE] | {"GET /api/version": ""},
        Kind.FOR_USERS: OUTSIDE_A_CAMPAIGN[Kind.FOR_USERS] | {"GET /api/health": ""},
    }
    del outside[Kind.FOR_ANYONE]["GET /api/health"]

    telling = f"GET {_A_CAMPAIGN}/telling: tells"
    not_part_of_it = (Asker.ELSEWHERE, Asker.PUT_OUT, *_ADMINS)
    no_admin = (Asker.PART_OF_IT, Asker.ELSEWHERE, Asker.PUT_OUT)
    assert set(await departures(app, filled, outside)) == {
        "GET /api/health: answers someone who is not logged in",
        "GET /api/version: refuses someone who is not logged in",
        "POST /api/things: is of no kind the table knows",
        f"WITHOUT A METHOD {_A_CAMPAIGN}/live: is of no kind the table knows",
        *(
            f"{method} {_A_CAMPAIGN}/unguarded: answers {asker.value}"
            for method in ("GET", "POST")
            for asker in not_part_of_it
        ),
        *(
            f"{method} /api/admins/unguarded: answers {asker.value}"
            for method in ("GET", "POST")
            for asker in no_admin
        ),
        *(
            f"GET {_A_CAMPAIGN}/for-the-archived-too: answers {asker.value}"
            for asker in (Asker.PUT_OUT, Asker.ADMIN_PUT_OUT)
        ),
        # Nobody named it as one that is an admin's too.
        *(f"GET {_A_CAMPAIGN}/for-an-admin-too: answers {asker.value}" for asker in _ADMINS),
        f"GET {_A_CAMPAIGN}/telling: refuses a user who is part of the campaign",
        *(f"{telling} {asker.value} that there is such a campaign" for asker in not_part_of_it),
    }
