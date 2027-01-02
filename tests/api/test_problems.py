# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the errors under /api: what each answers, and how the description names it.

So that each error shows by itself, these tests put the handlers around an
application with routes of their own. That the notebook's
application has them is tested in ``test_version.py`` and ``test_route_errors.py``.
"""

import json
from pathlib import Path
from typing import TYPE_CHECKING, Annotated, Any

import httpx2
import pytest
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, SecretStr

from whatshisname.api.problems import (
    ABOUT_BLANK,
    CAMPAIGN_ARCHIVED,
    FORGED_REQUEST,
    INVALID_REQUEST,
    LAST_LIST_IN_USE,
    LIST_ARCHIVED,
    LIST_NAME_TAKEN,
    MEMBER_IS_LINKED,
    NO_SUCH_USER,
    NOT_AN_ADMIN,
    NOT_LOGGED_IN,
    NOT_POSSIBLE,
    PROBLEM_MEDIA_TYPE,
    REQUEST_ID_REUSED,
    SAVED_AND_REMOVED,
    SESSION_MOVED_ON,
    USER_HAS_A_MEMBER,
    USERNAME_WAITED_FOR,
    answer_errors_as_problems,
    describe_problems,
    problem_response,
)
from whatshisname.api.schemas import NotAnAdmin, RequestIdReused

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

SENT = "hunter2"


class _Password(BaseModel, extra="forbid"):
    """A request body with something in it that must never come back."""

    name: str
    password: SecretStr


def _application() -> FastAPI:
    """An application whose routes fail in each way a route can."""
    app = FastAPI(redirect_slashes=False)
    answer_errors_as_problems(app)

    @app.post("/api/password")
    async def set_password(_body: _Password) -> None: ...

    @app.get("/api/limit")
    async def read_limit(x_limit: Annotated[int, Header()]) -> int:
        return x_limit

    @app.get("/api/plain")
    async def read_plain() -> None: ...

    @app.get("/api/refused/{status}")
    async def refuse(status: int) -> None:
        raise HTTPException(status, "Ask later", headers={"Cache-Control": "max-age=60"})

    @app.get("/api/odd")
    async def refuse_oddly() -> None:
        raise HTTPException(409, {"code": "taken"})

    @app.get("/api/broken")
    async def fail() -> None:
        raise RuntimeError(SENT)

    @app.get("/broken")
    async def fail_outside_the_api() -> None:
        raise RuntimeError(SENT)

    return app


@pytest.fixture
async def http() -> AsyncIterator[httpx2.AsyncClient]:
    """A client of ``_application`` that gets a failure's answer, as a real one does."""
    transport = httpx2.ASGITransport(app=_application(), raise_app_exceptions=False)
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


@pytest.mark.small
@pytest.mark.anyio
async def test_an_error_that_says_no_more_than_its_status_is_about_blank(
    http: httpx2.AsyncClient,
) -> None:
    response = await http.get("/api/nope")
    assert response.status_code == 404
    assert response.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"type": ABOUT_BLANK, "title": "Not Found", "status": 404}


@pytest.mark.small
@pytest.mark.anyio
async def test_a_wrong_method_still_says_which_are_allowed(http: httpx2.AsyncClient) -> None:
    response = await http.post("/api/limit")
    assert response.status_code == 405
    assert response.headers["allow"] == "GET"
    assert response.json()["title"] == "Method Not Allowed"


@pytest.mark.small
@pytest.mark.anyio
async def test_a_routes_own_words_are_the_detail_and_no_cache_keeps_them(
    http: httpx2.AsyncClient,
) -> None:
    response = await http.get("/api/refused/503")
    assert response.json() == {
        "type": ABOUT_BLANK,
        "title": "Service Unavailable",
        "status": 503,
        "detail": "Ask later",
    }
    assert response.headers.get_list("cache-control") == ["no-store"]


@pytest.mark.small
@pytest.mark.anyio
async def test_a_detail_that_is_no_text_is_left_out(http: httpx2.AsyncClient) -> None:
    # RFC 9457 allows only a string; FastAPI's exception takes any value.
    response = await http.get("/api/odd")
    assert response.json() == {"type": ABOUT_BLANK, "title": "Conflict", "status": 409}


@pytest.mark.small
@pytest.mark.anyio
async def test_an_answer_that_is_no_error_stays_as_it_is(http: httpx2.AsyncClient) -> None:
    response = await http.get("/api/refused/304")
    assert response.status_code == 304
    assert response.content == b""


@pytest.mark.small
@pytest.mark.anyio
@pytest.mark.parametrize(
    ("body", "mistakes"),
    [
        (
            # Pydantic's input for a missing field is the whole object around it.
            b'{"password": "hunter2"}',
            [{"place": ["body", "name"], "kind": "missing"}],
        ),
        (
            b'{"name": "alice", "password": ["hunter2"], "pasword": "hunter2"}',
            [
                {"place": ["body", "password"], "kind": "string_type"},
                {"place": ["body", "pasword"], "kind": "extra_forbidden"},
            ],
        ),
        (b'{"password": hunter2}', [{"place": ["body", 13], "kind": "json_invalid"}]),
    ],
    ids=["missing", "two-mistakes", "not-json"],
)
async def test_an_invalid_body_names_each_mistake_and_repeats_nothing(
    http: httpx2.AsyncClient, body: bytes, mistakes: list[dict[str, Any]]
) -> None:
    response = await http.post(
        "/api/password", content=body, headers={"content-type": "application/json"}
    )
    assert response.status_code == 422
    assert response.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert SENT not in response.text
    problem = response.json()
    assert problem["type"] == INVALID_REQUEST
    assert problem["errors"] == mistakes


@pytest.mark.small
@pytest.mark.anyio
async def test_a_body_that_is_neither_json_nor_text_is_an_invalid_request(
    http: httpx2.AsyncClient,
) -> None:
    # FastAPI's own handler fails on it, since it encodes the bytes it repeats.
    response = await http.post(
        "/api/password", content=b"\xff", headers={"content-type": "application/x-protobuf"}
    )
    assert response.status_code == 422


@pytest.mark.small
@pytest.mark.anyio
async def test_an_invalid_header_is_not_repeated(http: httpx2.AsyncClient) -> None:
    response = await http.get("/api/limit", headers={"x-limit": SENT})
    assert response.json()["errors"] == [{"place": ["header", "x-limit"], "kind": "int_parsing"}]
    assert SENT not in response.text


@pytest.mark.small
@pytest.mark.anyio
async def test_a_failure_of_the_server_says_nothing_about_itself(
    http: httpx2.AsyncClient,
) -> None:
    response = await http.get("/api/broken")
    assert response.status_code == 500
    assert response.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert response.json() == {
        "type": ABOUT_BLANK,
        "title": "Internal Server Error",
        "status": 500,
    }


@pytest.mark.small
@pytest.mark.anyio
async def test_a_failure_still_reaches_the_servers_log() -> None:
    # uvicorn logs, with its traceback, what the application raises.
    transport = httpx2.ASGITransport(app=_application())
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as client:
        with pytest.raises(RuntimeError, match=SENT):
            await client.get("/api/broken")


@pytest.mark.small
@pytest.mark.anyio
async def test_outside_the_api_errors_stay_as_the_framework_makes_them(
    http: httpx2.AsyncClient,
) -> None:
    missing = await http.get("/nope")
    broken = await http.get("/broken")
    assert missing.json() == {"detail": "Not Found"}
    assert (broken.status_code, broken.text) == (500, "Internal Server Error")
    assert broken.headers["content-type"] == "text/plain; charset=utf-8"


@pytest.mark.small
@pytest.mark.anyio
async def test_under_a_root_path_an_api_address_is_still_told_apart() -> None:
    # uvicorn puts the root path in front of the request's path
    # (docs/design/reference/asgi-root-path.md).
    transport = httpx2.ASGITransport(
        app=_application(), root_path="/tracker", raise_app_exceptions=False
    )
    async with httpx2.AsyncClient(transport=transport, base_url="http://testserver") as client:
        missing = await client.get("/tracker/api/nope")
        broken = await client.get("/tracker/api/broken")
        outside = await client.get("/tracker/nope")
    assert missing.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert broken.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert outside.headers["content-type"] == "application/json"


def _described(app: FastAPI) -> dict[str, Any]:
    """The application's description, with only GET safe, one path open, and one a campaign's."""
    return describe_problems(
        app.openapi(),
        open_paths=frozenset({"/api/plain"}),
        safe_methods=frozenset({"GET"}),
        campaign_path="/api/c",
    )


def _error_schema(description: dict[str, Any], path: str, method: str, status: str) -> str:
    """The name of the schema an operation gives for one status, as a problem."""
    answer = description["paths"][path][method]["responses"][status]
    reference: str = answer["content"][PROBLEM_MEDIA_TYPE]["schema"]["$ref"]
    return reference.rpartition("/")[2]


@pytest.mark.small
def test_the_description_names_the_problems_instead_of_fastapis_schemas() -> None:
    description = _described(_application())
    assert _error_schema(description, "/api/password", "post", "422") == "InvalidRequest"
    assert _error_schema(description, "/api/password", "post", "default") == "PlainProblem"
    assert set(description["components"]["schemas"]) == {
        "_Password",
        "ForgedRequest",
        "InvalidRequest",
        "Mistake",
        "NotLoggedIn",
        "PlainProblem",
    }


@pytest.mark.small
def test_an_operation_without_input_has_no_invalid_request() -> None:
    description = _described(_application())
    assert set(description["paths"]["/api/plain"]["get"]["responses"]) == {"200", "default"}


@pytest.mark.small
def test_the_refusals_are_named_where_they_can_be_given() -> None:
    description = _described(_application())
    assert _error_schema(description, "/api/password", "post", "401") == "NotLoggedIn"
    assert _error_schema(description, "/api/password", "post", "403") == "ForgedRequest"
    assert set(description["paths"]["/api/odd"]["get"]["responses"]) == {"200", "401", "default"}


@pytest.mark.small
def test_an_error_a_route_lists_without_a_body_is_a_plain_problem() -> None:
    app = _application()

    @app.get("/api/thing", responses={404: {"description": "No such thing"}})
    async def read_thing() -> None: ...

    description = _described(app)
    assert _error_schema(description, "/api/thing", "get", "404") == "PlainProblem"
    answer = description["paths"]["/api/thing"]["get"]["responses"]["404"]
    assert answer["description"] == "No such thing"


@pytest.mark.small
def test_a_problem_a_route_gives_as_its_model_is_described_as_a_problem() -> None:
    app = _application()

    @app.get("/api/thing", responses={409: {"model": RequestIdReused[int], "description": "No"}})
    async def read_thing() -> None: ...

    # Twice, since FastAPI gives the same description again.
    _described(app)
    description = _described(app)

    assert _error_schema(description, "/api/thing", "get", "409") == "RequestIdReused_int_"
    answer = description["paths"]["/api/thing"]["get"]["responses"]["409"]
    assert set(answer["content"]) == {PROBLEM_MEDIA_TYPE}


@pytest.mark.small
def test_a_routes_own_403_stands_beside_the_one_of_a_forged_request() -> None:
    app = _application()
    refusal: dict[int | str, dict[str, Any]] = {403: {"model": NotAnAdmin, "description": "No"}}

    @app.get("/api/thing", responses=refusal)
    async def read_thing() -> None: ...

    @app.post("/api/thing", responses=refusal)
    async def add_thing() -> None: ...

    # Twice, since FastAPI gives the same description again.
    once = str(_described(app))
    description = _described(app)

    assert str(description) == once
    # A read is never refused as forged.
    assert _error_schema(description, "/api/thing", "get", "403") == "NotAnAdmin"
    answer = description["paths"]["/api/thing"]["post"]["responses"]["403"]
    forged, own = "#/components/schemas/ForgedRequest", "#/components/schemas/NotAnAdmin"
    assert answer == {
        "description": "Forged request, or: No",
        "content": {
            PROBLEM_MEDIA_TYPE: {
                "schema": {
                    "oneOf": [{"$ref": forged}, {"$ref": own}],
                    "discriminator": {
                        "propertyName": "type",
                        "mapping": {FORGED_REQUEST: forged, NOT_AN_ADMIN: own},
                    },
                }
            }
        },
    }


@pytest.mark.small
def test_every_change_in_a_campaign_can_be_refused_since_it_is_archived() -> None:
    app = _application()
    refusal: dict[int | str, dict[str, Any]] = {
        409: {"model": RequestIdReused[int], "description": "No"}
    }

    @app.patch("/api/c")
    async def correct_campaign() -> None: ...

    @app.post("/api/c/things", responses=refusal)
    async def add_thing() -> None: ...

    @app.get("/api/c/things")
    async def read_things() -> None: ...

    @app.post("/api/cities")
    async def add_city() -> None: ...

    description = _described(app)

    assert _error_schema(description, "/api/c", "patch", "409") == "CampaignArchived"
    of_its_own = description["paths"]["/api/c/things"]["post"]["responses"]["409"]
    assert of_its_own["description"] == "The campaign is archived, or: No"
    either = of_its_own["content"][PROBLEM_MEDIA_TYPE]["schema"]["oneOf"]
    assert [each["$ref"] for each in either] == [
        "#/components/schemas/CampaignArchived",
        "#/components/schemas/RequestIdReused_int_",
    ]
    for path, method in (("/api/c/things", "get"), ("/api/cities", "post")):
        assert "409" not in description["paths"][path][method]["responses"]


@pytest.mark.small
def test_nothing_but_a_missing_detail_is_left_out_of_a_problem() -> None:
    problem = RequestIdReused[dict[str, None]](
        type=REQUEST_ID_REUSED, title="No", status=409, position="p", data={"parent_id": None}
    )
    assert json.loads(bytes(problem_response(problem).body)) == {
        "type": REQUEST_ID_REUSED,
        "title": "No",
        "status": 409,
        "position": "p",
        "data": {"parent_id": None},
    }


@pytest.mark.small
def test_describing_the_problems_again_changes_nothing() -> None:
    # FastAPI keeps the description it made and gives the same object again.
    app = _application()
    once = str(_described(app))
    assert str(_described(app)) == once


@pytest.mark.medium
@pytest.mark.parametrize(
    "problem_type",
    [
        INVALID_REQUEST,
        NOT_LOGGED_IN,
        NOT_AN_ADMIN,
        FORGED_REQUEST,
        REQUEST_ID_REUSED,
        SAVED_AND_REMOVED,
        SESSION_MOVED_ON,
        NO_SUCH_USER,
        USER_HAS_A_MEMBER,
        MEMBER_IS_LINKED,
        USERNAME_WAITED_FOR,
        CAMPAIGN_ARCHIVED,
        LIST_NAME_TAKEN,
        LIST_ARCHIVED,
        LAST_LIST_IN_USE,
        NOT_POSSIBLE,
    ],
)
def test_every_problem_type_leads_to_its_section_of_the_documentation(problem_type: str) -> None:
    # The address is part of the API: neither the page nor its heading may move.
    page = Path(__file__).parents[2] / "docs" / "design" / "errors.md"
    address, _, name = problem_type.partition("#")
    assert address.endswith("/blob/main/docs/design/errors.md")
    assert f"\n### {name}\n" in page.read_text(encoding="utf-8")
