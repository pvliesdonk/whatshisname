# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The checks that every route keeps the API's conventions (``docs/design/api.md``).

Each check returns what departs, so that a second test can show that it
finds a departure. The errors have a walk of their own, in
``test_route_errors.py``, and so has who may ask, in ``test_who_may_ask.py``.
"""

import re
from typing import TYPE_CHECKING, Annotated, Any, Final

import pytest
from fastapi import Query
from pydantic import BaseModel

from tests.support.login import AS_DEVELOPER
from whatshisname.api.app import create_app
from whatshisname.api.forgery import SAFE_METHODS
from whatshisname.api.schemas import Answer, User

if TYPE_CHECKING:
    from collections.abc import Iterator

    from fastapi import FastAPI


WITHOUT_THE_ENVELOPE: Final = {
    "/api/health": "whether the server is up, for the image's health check",
    "/api/me": "who is asking, which no change in the history alters",
    "/api/version": "which software answers",
}
"""The reads that give nothing of what the notebook records, each with the reason."""

WHAT_MAKES_IT_SAFE: Final = {"request_id", "based_on", "follows"}
"""What a write carries, so that it can meet another one and arrive twice."""

WITHOUT_WHAT_MAKES_IT_SAFE: Final = {
    "POST /api/logout": "touches none of the notebook's data, and has no body",
}
"""The writes that carry none of those, each with the reason."""

RECOGNISED_BY_FOLLOWS: Final = {
    "POST /api/campaigns/{campaign_id}/sessions/start": "a repeat finds the session it started",
}
"""The writes that add something without a request_id, each with the reason."""

IN_A_CAMPAIGN: Final = "/api/campaigns/{campaign_id}"

_SNAKE_CASE: Final = re.compile(r"[a-z][a-z0-9]*(_[a-z0-9]+)*")


def _resolve(description: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
    """The schema itself, where the description only refers to it."""
    name = schema.get("$ref", "").rpartition("/")[2]
    found: dict[str, Any] = description["components"]["schemas"][name] if name else schema
    return found


def names_that_are_not_snake_case(app: FastAPI) -> set[str]:
    """Every such name of a field, a parameter or a part of an address."""
    description = app.openapi()
    names = {
        field
        for schema in description["components"]["schemas"].values()
        for field in schema.get("properties", {})
    }
    for path, operations in description["paths"].items():
        names |= {part.strip("{}") for part in path.split("/") if part}
        names |= {
            parameter["name"]
            for operation in operations.values()
            for parameter in operation.get("parameters", ())
        }
    return {name for name in names if not _SNAKE_CASE.fullmatch(name)}


def reads_without_the_envelope(app: FastAPI) -> set[str]:
    """The addresses whose GET gives something else than a position and data."""
    description = app.openapi()
    found = set()
    for path, operations in description["paths"].items():
        if "get" not in operations:
            continue
        content = operations["get"]["responses"]["200"]["content"]
        schema = _resolve(description, content.get("application/json", {}).get("schema", {}))
        if not {"position", "data"} <= set(schema.get("required", ())):
            found.add(path)
    return found


def _fields(
    description: dict[str, Any], part: object, seen: frozenset[str] = frozenset()
) -> set[str]:
    """The name of every field a part of the description has, at any depth."""
    if isinstance(part, list):
        return {name for each in part for name in _fields(description, each, seen)}
    if not isinstance(part, dict):
        return set()
    names = set(part.get("properties", {}))
    reference = part.get("$ref")
    if reference and reference not in seen:
        names |= _fields(description, _resolve(description, part), seen | {reference})
    return names.union(*(_fields(description, each, seen) for each in part.values()))


def answers_that_name_a_user_at_the_login_service(app: FastAPI) -> set[str]:
    """Every operation with an answer, an error included, that has a subject or an issuer."""
    description = app.openapi()
    return {
        f"{method.upper()} {path}"
        for path, operations in description["paths"].items()
        for method, operation in operations.items()
        if _fields(description, operation["responses"]) & {"subject", "issuer"}
    }


def _bodies(app: FastAPI) -> Iterator[tuple[str, dict[str, Any], dict[str, Any]]]:
    """Every operation that may change something, with the schema of its body, if it has one."""
    description = app.openapi()
    for path, operations in description["paths"].items():
        for method, operation in operations.items():
            if method.upper() in SAFE_METHODS:
                continue
            content = operation.get("requestBody", {}).get("content", {})
            schema = content.get("application/json", {}).get("schema", {})
            yield f"{method.upper()} {path}", operation, _resolve(description, schema)


def writes_that_do_not_say_what_makes_them_safe(app: FastAPI) -> set[str]:
    """Every write whose body need not have one of the three, or that adds without a request_id."""
    found = set()
    for name, operation, body in _bodies(app):
        carried = WHAT_MAKES_IT_SAFE & set(body.get("required", ()))
        adds = "201" in operation["responses"]
        if not carried or (adds and "request_id" not in carried):
            found.add(name)
    return found


def bodies_that_take_an_unknown_field(app: FastAPI) -> set[str]:
    """Every request whose body may have a field the description does not name."""
    return {
        name
        for name, _operation, body in _bodies(app)
        if body and body.get("additionalProperties") is not False
    }


@pytest.mark.small
def test_every_name_is_in_snake_case() -> None:
    assert names_that_are_not_snake_case(create_app(AS_DEVELOPER)) == set()


@pytest.mark.small
def test_every_read_has_the_envelope_or_is_named_with_a_reason() -> None:
    assert reads_without_the_envelope(create_app(AS_DEVELOPER)) == set(WITHOUT_THE_ENVELOPE)


@pytest.mark.small
def test_only_the_user_asking_is_told_a_subject() -> None:
    app = create_app(AS_DEVELOPER)
    assert answers_that_name_a_user_at_the_login_service(app) == {"GET /api/me"}


@pytest.mark.small
def test_the_check_finds_a_subject_deep_in_an_answer_and_in_an_error() -> None:
    app = create_app(AS_DEVELOPER)

    @app.get("/api/users")
    async def read_users() -> Answer[list[User]]:
        return Answer(position="", data=[])

    @app.get("/api/refused", responses={409: {"model": User}})
    async def refuse() -> None: ...

    assert answers_that_name_a_user_at_the_login_service(app) == {
        "GET /api/me",
        "GET /api/users",
        "GET /api/refused",
    }


@pytest.mark.small
def test_every_write_says_what_makes_it_safe_or_is_named_with_a_reason() -> None:
    app = create_app(AS_DEVELOPER)
    assert writes_that_do_not_say_what_makes_them_safe(app) == {
        *WITHOUT_WHAT_MAKES_IT_SAFE,
        *RECOGNISED_BY_FOLLOWS,
    }
    assert bodies_that_take_an_unknown_field(app) == set()


class _Correction(BaseModel):
    """A body that has what a correction needs, and takes any field."""

    based_on: str
    request_id: str = ""


@pytest.mark.small
def test_the_check_finds_the_writes_that_are_not_safe() -> None:
    app = create_app(AS_DEVELOPER)

    @app.patch("/api/corrected")
    async def correct(_body: _Correction) -> None: ...

    @app.post("/api/added", status_code=201)
    async def add(_body: _Correction) -> None: ...

    @app.post("/api/bare")
    async def write_bare() -> None: ...

    assert writes_that_do_not_say_what_makes_them_safe(app) == {
        *WITHOUT_WHAT_MAKES_IT_SAFE,
        *RECOGNISED_BY_FOLLOWS,
        "POST /api/added",
        "POST /api/bare",
    }
    assert bodies_that_take_an_unknown_field(app) == {"PATCH /api/corrected", "POST /api/added"}


class _Odd(BaseModel):
    """A field with a name the API does not use."""

    listId: int  # noqa: N815 -- what the check has to find


@pytest.mark.small
def test_the_checks_find_what_departs() -> None:
    app = create_app(AS_DEVELOPER)
    path = f"{IN_A_CAMPAIGN}/oddThings/{{thingId}}"

    @app.get(path)
    async def read_odd(
        thingId: str,  # noqa: N803 -- what the check has to find
        sortBy: Annotated[str, Query()] = "",  # noqa: N803 -- as above
    ) -> _Odd:
        return _Odd(listId=len(thingId + sortBy))

    assert names_that_are_not_snake_case(app) == {"oddThings", "thingId", "sortBy", "listId"}
    assert reads_without_the_envelope(app) == {*WITHOUT_THE_ENVELOPE, path}
