# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The check that every route's errors are the problems its description names.

It walks the routes with FastAPI's ``iter_route_contexts``, which also sees
those of an included router (``docs/design/reference/fastapi-shared-checks.md``),
asks each one without a login, as another site would, with a query parameter it
cannot know, and as a user who is part of the campaign, and compares what comes
back with the API's description. An error only a route itself can give is
compared as far as the description goes; the route's own tests hold the rest.
"""

import re
from typing import TYPE_CHECKING, Any, Final
from uuid import UUID, uuid7

import httpx2
import pytest
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from fastapi.routing import iter_route_contexts

from tests.support.campaigns import add_member
from tests.support.database import rows
from tests.support.login import HEADER_ISSUER, WITHOUT_A_LOGIN_SESSION, HeaderLogin
from whatshisname.api.admins import admin_router
from whatshisname.api.app import create_app
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.parameters import RefuseUnknownParameters
from whatshisname.api.problems import PROBLEM_MEDIA_TYPE
from whatshisname.api.schemas import Health
from whatshisname.storage.tables import CAMPAIGN
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import Iterator

    from fastapi import FastAPI

    from whatshisname.api.login import Login
    from whatshisname.storage.engines import Database

NOT_DESCRIBED: Final = {
    "/api/openapi.json": "it is the description",
    "/api/docs": "a page for a person, made from the description",
    "/api/login": "a step of a browser's login, which answers with a page",
    "/api/login/callback": "a step of a browser's login, which answers with a page",
}
"""The routes the description leaves out, each with the reason."""

AS_ZOE: Final = {"x-test-user": "zoe"}

FROM_THE_PAGE: Final = AS_ZOE | {REQUEST_HEADER: "tests"}

UNKNOWN: Final = "no-such-parameter"

REFUSALS: Final[dict[str, dict[str, Any]]] = {
    "401": {},
    # As another site makes a logged-in browser ask.
    "403": {"headers": AS_ZOE},
    "422": {"headers": FROM_THE_PAGE, "params": {UNKNOWN: ""}},
}
"""What to ask every route so that it refuses, by the status of the refusal."""


def _operations(app: FastAPI) -> Iterator[tuple[str, str, dict[str, Any] | None]]:
    """Every route's method and path, with its operation in the description."""
    paths = app.openapi()["paths"]
    for route in iter_route_contexts(app.routes):
        assert route.path is not None
        for method in sorted(route.methods or ()):
            yield method, route.path, paths.get(route.path, {}).get(method.lower())


def _types_described(app: FastAPI, answer: dict[str, Any]) -> set[str]:
    """The types of problem an answer in the description has; none when it can be anything else."""
    content = answer.get("content", {})
    if set(content) != {PROBLEM_MEDIA_TYPE}:
        return set()
    schema = content[PROBLEM_MEDIA_TYPE]["schema"]
    schemas = app.openapi()["components"]["schemas"]
    names = [each.get("$ref", "").rpartition("/")[2] for each in schema.get("oneOf", [schema])]
    types = [
        schemas.get(name, {}).get("properties", {}).get("type", {}).get("const") for name in names
    ]
    return set(types) if all(types) else set()


def _type_given(response: httpx2.Response) -> str | None:
    """The type of the problem a request was answered with, or ``None`` for another format."""
    if response.headers.get("content-type") != PROBLEM_MEDIA_TYPE:
        return None
    given: str = response.json()["type"]
    return given


def _names_the_unknown(response: httpx2.Response) -> bool:
    """Whether a request was refused for its unknown parameter, and not for something else."""
    if response.status_code != 422:
        return False
    return ["query", UNKNOWN] in [mistake["place"] for mistake in response.json()["errors"]]


async def _errors_that_differ(app: FastAPI, campaign_id: UUID) -> list[str]:
    """Name each described route's errors that are no problem, or not the one described."""

    def note_another(response: httpx2.Response) -> None:
        described = types.get(str(response.status_code), types["default"])
        if response.is_error and _type_given(response) not in described:
            found.append(f"{method} {path}: gives another {response.status_code} than described")

    found = []
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as http:
        for method, path, operation in _operations(app):
            if operation is None:
                continue
            answers = operation["responses"]
            errors = {key: value for key, value in answers.items() if key[0] not in "123"}
            types = {status: _types_described(app, answer) for status, answer in errors.items()}
            found += [f"{method} {path}: {key} is no problem" for key in types if not types[key]]
            # An identifier that could be one, so that only what is asked is refused.
            address = re.sub(r"\{\w+\}", str(uuid7()), path)
            for refusal, asked in REFUSALS.items():
                response = await http.request(method, address, **asked)
                status = str(response.status_code)
                if refusal == "422" and not _names_the_unknown(response):
                    found.append(f"{method} {path}: takes a query parameter it does not know")
                elif refusal in types and status != refusal:
                    found.append(f"{method} {path}: lists {refusal} but gives {status}")
                note_another(response)
            # Zoe is part of this one, so that the route itself answers.
            address = path.replace("{campaign_id}", str(campaign_id))
            address = re.sub(r"\{\w+\}", str(uuid7()), address)
            note_another(await http.request(method, address, headers=FROM_THE_PAGE))
    # One request after another can show the same difference.
    return list(dict.fromkeys(found))


@pytest.mark.medium
@pytest.mark.anyio
async def test_every_route_answers_the_errors_its_description_names(
    notebook: Database, campaign_id: UUID
) -> None:
    zoe = find_or_add_user(notebook, issuer=HEADER_ISSUER, subject="zoe")
    add_member(notebook, campaign_id, name="Zoe", user_id=zoe, archived=0)
    app = create_app(HeaderLogin(notebook), notebook)
    assert await _errors_that_differ(app, campaign_id) == []


@pytest.mark.small
@pytest.mark.parametrize(
    "login", [HeaderLogin(), WITHOUT_A_LOGIN_SESSION], ids=["another-login", "the-notebooks-own"]
)
def test_every_route_is_described_or_named_with_a_reason(login: Login) -> None:
    app = create_app(login)
    missing = {path for _method, path, operation in _operations(app) if operation is None}
    assert missing - set(NOT_DESCRIBED) == set()


@pytest.mark.medium
@pytest.mark.anyio
async def test_a_route_that_is_the_admins_answers_the_errors_its_description_names(
    notebook: Database, campaign_id: UUID
) -> None:
    # No route of the notebook's is the admin's yet, so two of the test's own are.
    app = create_app(HeaderLogin(), notebook)
    router = APIRouter(
        prefix="/api",
        dependencies=[Depends(RefuseUnknownParameters()), *admin_router.dependencies],
        responses={422: {"description": "Invalid request"}, **admin_router.responses},
    )

    @router.get("/things")
    async def read_things() -> None: ...

    @router.post("/things")
    async def add_thing() -> None: ...

    app.include_router(router)

    assert await _errors_that_differ(app, campaign_id) == []


@pytest.mark.medium
@pytest.mark.anyio
async def test_the_check_finds_the_routes_whose_errors_differ(
    notebook: Database, campaign_id: UUID
) -> None:
    app = create_app(HeaderLogin(), notebook)
    router = APIRouter(prefix="/api")

    @router.get("/described-as-json", responses={409: {"model": Health}})
    async def describe_as_json() -> None: ...

    @router.get("/answered-as-json")
    async def answer_as_json() -> JSONResponse:
        return JSONResponse({"detail": "taken"}, 409)

    @router.get("/never-refused", responses={403: {"description": "Never given"}})
    async def never_refuse() -> None: ...

    @router.get("/things/{thing_id}")
    async def read_thing(thing_id: UUID) -> None: ...

    @router.get("/campaigns/{campaign_id}/things")
    async def answer_in_a_campaign_there_is(campaign_id: UUID) -> JSONResponse:
        found = any(each["id"] == campaign_id for each in rows(notebook, CAMPAIGN))
        return JSONResponse({"detail": "taken"}, 409 if found else 200)

    app.include_router(router)

    assert await _errors_that_differ(app, campaign_id) == [
        "GET /api/described-as-json: 409 is no problem",
        "GET /api/described-as-json: takes a query parameter it does not know",
        "GET /api/answered-as-json: gives another 409 than described",
        "GET /api/answered-as-json: takes a query parameter it does not know",
        "GET /api/never-refused: lists 403 but gives 200",
        "GET /api/never-refused: takes a query parameter it does not know",
        "GET /api/things/{thing_id}: takes a query parameter it does not know",
        "GET /api/campaigns/{campaign_id}/things: takes a query parameter it does not know",
        "GET /api/campaigns/{campaign_id}/things: gives another 409 than described",
    ]
