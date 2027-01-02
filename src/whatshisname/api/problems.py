# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Every error under /api as an RFC 9457 problem.

``problem_response`` is the one place that makes such an answer, for a route,
an exception handler or a middleware. What each error answers, and the types:
``docs/design/errors.md``; what FastAPI and Starlette answer by themselves:
``docs/design/reference/http-api-errors.md``.
"""

from http import HTTPStatus
from typing import TYPE_CHECKING, Any, Final

from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError

# Private, and what Starlette's routing matches on; the same function keeps
# this check in step with it (docs/design/reference/asgi-root-path.md).
from starlette._utils import get_route_path
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse, PlainTextResponse, Response
from starlette.status import (
    HTTP_400_BAD_REQUEST,
    HTTP_422_UNPROCESSABLE_CONTENT,
    HTTP_500_INTERNAL_SERVER_ERROR,
)

from whatshisname.api.client_files import is_api_path
from whatshisname.api.schemas import (
    CampaignArchived,
    ForgedRequest,
    InvalidRequest,
    Mistake,
    NotLoggedIn,
    PlainProblem,
    Problem,
)

if TYPE_CHECKING:
    from collections.abc import Mapping

    from fastapi import FastAPI
    from starlette.requests import Request

PROBLEM_MEDIA_TYPE: Final = "application/problem+json"

_JSON_MEDIA_TYPE: Final = "application/json"

ABOUT_BLANK: Final = "about:blank"
"""The type of a problem that says no more than its status (RFC 9457, 4.2.1)."""

INVALID_REQUEST: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request"
)
"""The type of a request that does not fit the description. It never changes."""

NOT_LOGGED_IN: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-logged-in"
)
"""The type of a request without a live login session. It never changes."""

FORGED_REQUEST: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#forged-request"
)
"""The type of a request another site may have made a browser send. It never changes."""

NOT_AN_ADMIN: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-an-admin"
)
"""The type of a request only an admin may make, from another user. It never changes."""

REQUEST_ID_REUSED: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#request-id-reused"
)
"""The type of an addition with the ``request_id`` of another one. It never changes."""

CHANGED_SINCE: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since"
)
"""The type of a correction of what was changed since it was read. It never changes."""

SAVED_AND_REMOVED: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#saved-and-removed"
)
"""The type of a repeated addition whose entry was emptied since. It never changes."""

POSITION_UNKNOWN: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#position-unknown"
)
"""The type of a read of the history from an unknown position. It never changes."""

SESSION_MOVED_ON: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#session-moved-on"
)
"""The type of a start after which the campaign has moved on. It never changes."""

NO_SUCH_USER: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#no-such-user"
)
"""The type of a link to a user there is not. It never changes."""

USER_HAS_A_MEMBER: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member"
)
"""The type of a link to a user who has a member in the campaign. It never changes."""

MEMBER_IS_LINKED: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#member-is-linked"
)
"""The type of a link or a wait of a member who is linked to another user. It never changes."""

USERNAME_WAITED_FOR: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#username-waited-for"
)
"""The type of a wait for a name another member waits for. It never changes."""

CAMPAIGN_ARCHIVED: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#campaign-archived"
)
"""The type of a change in an archived campaign. It never changes."""

LIST_NAME_TAKEN: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken"
)
"""The type of a name for a list that another list in use has. It never changes."""

LIST_ARCHIVED: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-archived"
)
"""The type of an entity for an archived list. It never changes."""

LAST_LIST_IN_USE: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#last-list-in-use"
)
"""The type of archiving the one list in use. It never changes."""

NOT_POSSIBLE: Final = (
    "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-possible"
)
"""The type of what a rule of the notebook does not allow. It never changes."""

_SCHEMA_REF: Final = "#/components/schemas/"
_FASTAPI_ERROR_SCHEMAS: Final = ("HTTPValidationError", "ValidationError")


class ProblemError(Exception):
    """Ends a request with a problem that has a type of its own.

    For an error that says no more than its status, a route raises FastAPI's
    ``HTTPException``.

    Attributes:
        problem: What went wrong.
    """

    def __init__(self, problem: Problem) -> None:
        """Keep the problem.

        Args:
            problem: What went wrong; its status is the answer's.
        """
        super().__init__(problem.title)
        self.problem = problem


def problem_response(problem: Problem, headers: Mapping[str, str] | None = None) -> Response:
    """Answer a request with a problem.

    Args:
        problem: What went wrong; its status is the answer's.
        headers: Header fields the answer keeps, such as a 405's ``Allow``.

    Returns:
        The answer, which no cache may keep.
    """
    response = JSONResponse(
        # What nobody set is left out, and a detail of None. Any other null
        # says something.
        problem.model_dump(
            mode="json",
            exclude={"detail"} if problem.detail is None else None,
            exclude_unset=True,
        ),
        status_code=problem.status,
        headers=headers,
        media_type=PROBLEM_MEDIA_TYPE,
    )
    response.headers["cache-control"] = "no-store"
    return response


def plain_problem(status: int, detail: str | None = None) -> PlainProblem:
    """Make a problem whose type says no more than its status.

    Args:
        status: The HTTP status.
        detail: What else helps whoever builds a client, never what was sent.
            Left out when it only repeats the status's own phrase.

    Returns:
        The problem, titled with the status's phrase.
    """
    title = HTTPStatus(status).phrase
    return PlainProblem(
        type=ABOUT_BLANK,
        title=title,
        status=status,
        detail=None if detail == title else detail,
    )


def answer_errors_as_problems(app: FastAPI) -> None:
    """Make the framework's own errors under /api problems.

    An answer outside /api stays as the framework makes it, since it is for a
    browser opening a page.

    Args:
        app: The application whose exception handlers are replaced.
    """

    # Starlette's exception and not FastAPI's subclass of it: the router
    # raises the first for an unknown address and a wrong method.
    @app.exception_handler(HTTPException)
    async def answer_http_exception(request: Request, exc: HTTPException) -> Response:
        is_error = exc.status_code >= HTTP_400_BAD_REQUEST
        if not is_error or not is_api_path(get_route_path(request.scope)):
            return await http_exception_handler(request, exc)
        # FastAPI's HTTPException takes any value here; RFC 9457 only a string.
        detail = exc.detail if isinstance(exc.detail, str) else None
        return problem_response(plain_problem(exc.status_code, detail), exc.headers)

    # Only a route or its dependencies raise it, and every route is under /api.
    @app.exception_handler(ProblemError)
    async def answer_problem(_request: Request, exc: ProblemError) -> Response:
        return problem_response(exc.problem)

    # Only a route reads input, and every route is under /api.
    @app.exception_handler(RequestValidationError)
    async def answer_invalid_request(_request: Request, exc: RequestValidationError) -> Response:
        return problem_response(_invalid_request(exc))

    # Starlette raises the exception again after this answer, so that the
    # server still logs it with its traceback.
    @app.exception_handler(Exception)
    async def answer_failure(request: Request, _exc: Exception) -> Response:
        if is_api_path(get_route_path(request.scope)):
            return problem_response(plain_problem(HTTP_500_INTERNAL_SERVER_ERROR))
        return PlainTextResponse("Internal Server Error", HTTP_500_INTERNAL_SERVER_ERROR)


def _invalid_request(exc: RequestValidationError) -> InvalidRequest:
    """Name the place and the kind of each mistake, and nothing else.

    Pydantic's ``input`` is what was sent, and its ``msg`` and ``ctx`` can
    quote it, so none of the three is passed on.
    """
    return InvalidRequest(
        type=INVALID_REQUEST,
        title="The request does not fit the API's description",
        status=HTTP_422_UNPROCESSABLE_CONTENT,
        errors=[Mistake(place=list(error["loc"]), kind=error["type"]) for error in exc.errors()],
    )


def describe_problems(
    description: dict[str, Any],
    *,
    open_paths: frozenset[str],
    safe_methods: frozenset[str],
    campaign_path: str,
) -> dict[str, Any]:
    """Name the problems in the API's description, in place of FastAPI's error schemas.

    Every operation gets ``PlainProblem`` as its ``default`` answer: any error
    it does not name by status says no more than that status. An operation that
    takes input, for which FastAPI describes a 422, gets ``InvalidRequest``
    there. Any other error a route lists is a ``PlainProblem``, or the problem
    the route gives as its ``model``. Three refusals are given in front of the
    routes, where FastAPI does not see them: ``NotLoggedIn`` on every path that
    needs a login, ``ForgedRequest`` on every method that may change
    something, beside the 403 a route lists itself, and ``CampaignArchived``
    on every such method in a campaign, beside its own 409.
    Describing a description again changes nothing.

    Args:
        description: The OpenAPI description FastAPI made, changed in place.
        open_paths: The paths answered without a login.
        safe_methods: The methods that change nothing, in capitals.
        campaign_path: The path of one campaign; what is in it is below that.

    Returns:
        The same description.
    """
    schemas = description.setdefault("components", {}).setdefault("schemas", {})
    for name in _FASTAPI_ERROR_SCHEMAS:
        schemas.pop(name, None)
    for path, operations in description["paths"].items():
        for method, operation in operations.items():
            responses = operation["responses"]
            _describe_listed_errors(responses, schemas)
            if path not in open_paths:
                responses["401"] = _described("Not logged in", schemas, NotLoggedIn)
            if method.upper() not in safe_methods:
                forged = _described("Forged request", schemas, ForgedRequest)
                responses["403"] = _beside_its_own(forged, responses.get("403"), schemas)
                if f"{path}/".startswith(f"{campaign_path}/"):
                    archived = _described("The campaign is archived", schemas, CampaignArchived)
                    responses["409"] = _beside_its_own(archived, responses.get("409"), schemas)
            responses["default"] = _described("Any other error", schemas, PlainProblem)
    return description


def _beside_its_own(
    shared: dict[str, Any], own: dict[str, Any] | None, schemas: dict[str, Any]
) -> dict[str, Any]:
    """One answer of an operation: a refusal given in front of it, or what it lists itself."""
    if own is None:
        return shared
    shared_schema = shared["content"][PROBLEM_MEDIA_TYPE]["schema"]
    own_schema = own["content"][PROBLEM_MEDIA_TYPE]["schema"]
    own_schemas = own_schema.get("oneOf", [own_schema])
    if shared_schema in own_schemas:
        # Described before.
        return own
    either = [shared_schema, *own_schemas]
    types = {_type_of(each, schemas): each["$ref"] for each in either}
    schema = {"oneOf": either, "discriminator": {"propertyName": "type", "mapping": types}}
    return {
        "description": f"{shared['description']}, or: {own['description']}",
        "content": {PROBLEM_MEDIA_TYPE: {"schema": schema}},
    }


def _type_of(reference: dict[str, str], schemas: dict[str, Any]) -> str:
    """The one ``type`` of the kind of problem a reference is to."""
    schema = schemas[reference["$ref"].removeprefix(_SCHEMA_REF)]
    kind: str = schema["properties"]["type"]["const"]
    return kind


def _describe_listed_errors(responses: dict[str, Any], schemas: dict[str, Any]) -> None:
    """Name the problem of each error an operation lists itself."""
    if "422" in responses:
        responses["422"] = _described("Invalid request", schemas, InvalidRequest)
    for status, answer in responses.items():
        if status[0] not in "45":
            continue
        if "content" not in answer:
            responses[status] = _described(answer["description"], schemas, PlainProblem)
        elif _JSON_MEDIA_TYPE in answer["content"]:
            # FastAPI describes a model under the media type of the route's answers.
            answer["content"][PROBLEM_MEDIA_TYPE] = answer["content"].pop(_JSON_MEDIA_TYPE)


def _described(description: str, schemas: dict[str, Any], problem: type[Problem]) -> dict[str, Any]:
    """One answer of an operation, with the schemas it refers to added to ``schemas``."""
    schema = problem.model_json_schema(ref_template=_SCHEMA_REF + "{model}")
    schemas.update(schema.pop("$defs", {}))
    schemas[problem.__name__] = schema
    reference = {"$ref": _SCHEMA_REF + problem.__name__}
    return {"description": description, "content": {PROBLEM_MEDIA_TYPE: {"schema": reference}}}
