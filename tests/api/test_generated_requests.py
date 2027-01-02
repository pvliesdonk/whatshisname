# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Requests that Schemathesis makes up from the API's description, each answer held against it.

Every operation of the description is asked, a new one without anything to add
here, except for one that names something in its request: what it names has to
be in ``tests/support/known_notebook.py`` and in ``_CONFIG``, or it fails for
want of successes. What such a test can and cannot tell, and what Schemathesis
reports wrongly: ``docs/design/reference/api-description-tests.md``.

How often each operation gave which status is in the log:
``uv run pytest tests/api/test_generated_requests.py --log-cli-level=INFO``.
"""

import json
import logging
from collections import Counter
from copy import deepcopy
from typing import TYPE_CHECKING, Any, Final, cast

import pytest
import schemathesis
from fastapi import FastAPI, Response
from hypothesis import HealthCheck, settings
from schemathesis.checks import CheckFunction, negative_data_rejection, positive_data_acceptance
from schemathesis.config import SchemathesisConfig
from schemathesis.errors import FailureGroup
from schemathesis.python.asgi import ASGIClient

from tests.fakes.oidc_provider import CLIENT_ID, CLIENT_SECRET, ISSUER
from tests.support import known_notebook as known
from tests.support.login import AS_DEVELOPER, NOTEBOOK_URL
from whatshisname.api.admins import NO_ADMINS, Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.login_sessions import DEFAULT_ABSOLUTE, DEFAULT_IDLE, LOGIN_SESSION_COOKIE
from whatshisname.api.oidc import OidcLogin
from whatshisname.api.schemas import NotAnAdmin
from whatshisname.storage.login_sessions import LoginSessions

if TYPE_CHECKING:
    from collections.abc import Iterator
    from pathlib import Path
    from uuid import UUID

    from schemathesis.python.asgi import ASGIApp

    from whatshisname.storage.engines import Database

type _Case = schemathesis.Case[Any]

_LOG: Final = logging.getLogger(__name__)

_CONFIG: Final[dict[str, Any]] = {
    # Each operation derives its own from it, so the order of the tests does not matter.
    "seed": 22,
    "base-url": "http://testserver",
    "headers": {REQUEST_HEADER: "tests"},
    # Without it a failure is kept in .hypothesis/ and tried first in the next
    # run, which then sends other requests than the one before.
    "generation": {"database": "none"},
    # A value that comes more often is drawn more often.
    "dictionaries": {
        "campaigns": {"values": [str(known.CAMPAIGN_ID)] * 9 + [str(known.OTHER_CAMPAIGN_ID)]},
        "campaigns_to_correct": {"values": [str(each) for each in known.CAMPAIGN_IDS_TO_CORRECT]},
        "lists": {"values": [str(known.LIST_ID)] * 9 + [str(known.OTHER_LIST_ID)]},
        "lists_to_correct": {"values": [str(each) for each in known.LIST_IDS_TO_CORRECT]},
        "places": {"values": list(range(1, len(known.LIST_IDS_TO_CORRECT) + 1))},
        "entities": {
            "values": [str(known.CORRECTED_ENTITY_ID)] * 15
            + [str(entity_id) for entity_id in known.ENTITY_IDS]
        },
        "entries": {"values": [str(entry_id) for entry_id in known.ENTRY_IDS]},
        "members": {"values": [str(member_id) for member_id in known.MEMBER_IDS]},
        "users": {"values": [str(user_id) for user_id in known.USER_IDS]},
        "used_request_ids": {"values": [str(known.USED_REQUEST_ID)]},
        "positions": {
            "values": [known.POSITION] * 4 + [known.EARLIER_POSITION, known.FOREIGN_POSITION]
        },
        "sessions": {"values": [str(known.SESSION_ID)]},
        "preferred_usernames": {"values": list(known.PREFERRED_USERNAMES)},
        "typed": {"values": ["hood", "aldric"]},
        "cursors": {
            "values": [
                way + position
                for way in ("a", "b")
                for position in (known.POSITION, known.EARLIER_POSITION, known.FOREIGN_POSITION)
            ]
        },
    },
    # Now and then a made-up value stays, for the 404s and the unreadable positions.
    "parameters": {
        "path.campaign_id": {"dictionary": "campaigns", "probability": 0.9},
        "path.entity_id": {"dictionary": "entities", "probability": 0.9},
        "path.entry_id": {"dictionary": "entries", "probability": 0.9},
        "path.member_id": {"dictionary": "members", "probability": 0.9},
        "body.list_id": {"dictionary": "lists", "probability": 0.9},
        # Half of them, so that null, which takes an entity out, comes too.
        "body.parent_id": {"dictionary": "entities", "probability": 0.5},
        # Half of them, so that null, which unlinks, comes too.
        "body.user_id": {"dictionary": "users", "probability": 0.5},
        # Else a made-up name, which nobody has: the member waits for it.
        "body.waits_for": {"dictionary": "preferred_usernames", "probability": 0.3},
        # As of a member who is added.
        "body.first_member.user_id": {"dictionary": "users", "probability": 0.5},
        "body.first_member.waits_for": {
            "dictionary": "preferred_usernames",
            "probability": 0.3,
        },
        "body.request_id": {"dictionary": "used_request_ids", "probability": 0.05},
        "body.based_on": {"dictionary": "positions", "probability": 0.9},
        "body.follows": {"dictionary": "sessions", "probability": 0.5},
        "body.start.follows": {"dictionary": "sessions", "probability": 0.9},
        "body.session_id": {"dictionary": "sessions", "probability": 0.9},
        "body.first_entry.session_id": {"dictionary": "sessions", "probability": 0.9},
        "body.first_entry.start.follows": {"dictionary": "sessions", "probability": 0.9},
        "query.after": {"dictionary": "positions", "probability": 0.9},
        "query.cursor": {"dictionary": "cursors", "probability": 0.9},
        # Most made-up texts match no title, and an answer without one shows no entity.
        "query.typed": {"dictionary": "typed", "probability": 0.5},
        # As of a title: nobody has a made-up name, and an empty list shows no user.
        "query.preferred_username": {"dictionary": "preferred_usernames", "probability": 0.5},
    },
}

_PARAMETERS_OF_ITS_OWN: Final = {
    # Many campaigns, since a correction that is saved can archive one.
    "correct_campaign": {
        "path.campaign_id": {"dictionary": "campaigns_to_correct", "probability": 0.9}
    },
    # Any list of the campaign, since an entity moves only to another than its own.
    "correct_entity": {"body.list_id": {"dictionary": "lists_to_correct", "probability": 0.9}},
    "correct_list": {
        "path.list_id": {"dictionary": "lists_to_correct", "probability": 0.9},
        # Now and then a place no list ever has, for its 422.
        "body.place": {"dictionary": "places", "probability": 0.9},
    },
}
"""What the ``parameters`` of ``_CONFIG`` are for one operation only, by its id.

Not in its ``operations``: with an entry there, ``include`` below leaves out nothing.
"""

_LEAST_SHARE_OF_SUCCESSES: Final = 0.05
"""Below this the identifiers an operation needs are not known, or it never works.

The lowest is correcting an entry, at one in eleven: a saved one makes the read it is based
on too old for the next one of the same entry.
"""


def _query(case: _Case) -> dict[str, Any]:
    """The query parameters a request has, of which a made-up one may have none."""
    return case.query if isinstance(case.query, dict) else {}


def _query_names(case: _Case) -> set[str]:
    """The names of those."""
    return set(_query(case))


_BLANK_TO_ONE_OF_THE_TWO: Final = {
    "title": "\u0085\ufeff",
    # The server also takes the last four for blank in these: it asks str.strip. Of a
    # name only when it is a list's, and this does not know whose it is.
    "name": "\u0085\ufeff\u001c\u001d\u001e\u001f",
    "preferred_username": "\u0085\ufeff\u001c\u001d\u001e\u001f",
    "waits_for": "\u0085\ufeff\u001c\u001d\u001e\u001f",
    "text": "\u0085\ufeff\u001c\u001d\u001e\u001f",
}
"""The characters that are a space to only one of the description and the server, by the
field or the query parameter.

None of them is blank (\\S). JSON Schema's regular expressions are JavaScript's,
where U+FEFF is a space and U+0085 is none; in the server's it is the other way round.
"""


def _is_judged_by_the_description(_context: object, case: _Case) -> bool:
    """Leave out the requests of which the description cannot say whether they fit.

    Every check stays as strict as it is for the others.
    """
    if case.generation_mode == schemathesis.GenerationMode.POSITIVE and (
        {"after", "cursor"} <= _query_names(case)
    ):
        # Not together: the description says so in words only, and the answer is a 422.
        return False
    new_entities = [each for body in _bodies(case) for each in _new_entities_of(body)]
    keys = [each.get("key") for each in new_entities]
    if case.generation_mode == schemathesis.GenerationMode.POSITIVE and len(set(keys)) < len(keys):
        # One key for two is a 422 as well, by the description's words only.
        return False
    return not any(
        _is_blank_to_one_of_the_two(body.get(field), unsure)
        for body in (*_bodies(case), *new_entities, _query(case))
        for field, unsure in _BLANK_TO_ONE_OF_THE_TWO.items()
    )


def _bodies(case: _Case) -> list[dict[str, Any]]:
    """What can have a text or a name: the body, and a first entry or a first member inside it."""
    if not isinstance(case.body, dict):
        return []
    bodies = [case.body, case.body.get("first_entry"), case.body.get("first_member")]
    return [body for body in bodies if isinstance(body, dict)]


def _new_entities_of(body: dict[str, Any]) -> list[dict[str, Any]]:
    """The entities to add with a text, as far as they have the form of one."""
    new_entities = body.get("new_entities")
    if not isinstance(new_entities, list):
        return []
    return [each for each in new_entities if isinstance(each, dict)]


def _mention_the_new_entities(_context: object, case: _Case) -> _Case:
    """Have a text mention each entity to add with it, which the description asks in words only.

    A request that is made not to fit stays as it is.
    """
    if case.generation_mode == schemathesis.GenerationMode.POSITIVE:
        # Schemathesis makes other requests from parts of this body.
        case.body = deepcopy(case.body)
        for body in _bodies(case):
            for new in _new_entities_of(body):
                body["text"] += f"@[new:{new['key']}]"
                # Now and then a list of another campaign, for the 404.
                a_list = known.LIST_ID if len(new["title"]) % 5 else known.OTHER_LIST_ID
                new["list_id"] = str(a_list)
    return case


def _is_blank_to_one_of_the_two(text: object, unsure: str) -> bool:
    """Whether the description and the server can differ on a text being blank."""
    return (
        isinstance(text, str)
        and not set(text).isdisjoint(unsure)
        and not text.replace("\ufeff", " ").strip()
    )


def _operations() -> dict[str, Any]:
    """Each operation of the description by its id, as a description of its own.

    Schemathesis tries the methods an address does not take only once per
    address of a description. In one for all, the operation that happens to
    run first would get those requests.
    """
    description = create_app(AS_DEVELOPER).openapi()
    found = {}
    for operations in description["paths"].values():
        for operation in operations.values():
            name = operation["operationId"]
            its_own = _PARAMETERS_OF_ITS_OWN.get(name, {})
            parameters = {**_CONFIG["parameters"], **its_own}
            config = SchemathesisConfig.from_dict({**_CONFIG, "parameters": parameters})
            one = schemathesis.openapi.from_dict(description, config=config)
            one.hooks.hook("filter_case")(_is_judged_by_the_description)
            one.hooks.hook("map_case")(_mention_the_new_entities)
            found[name] = one.include(operation_id=name)
    return found


def _python_cannot_read(body: object) -> bool:
    """Whether a body cannot be read for another reason than not being JSON.

    Its bytes are not text at all, or it has a number of more digits than Python reads.
    """
    if not isinstance(body, bytes):
        return False
    try:
        json.loads(body)
    except json.JSONDecodeError:
        return False
    except ValueError:
        return True
    return False


def _lists_its_status(
    _context: schemathesis.CheckContext, response: schemathesis.Response, case: _Case
) -> None:
    """Fail for a status the operation does not list.

    Schemathesis's own check cannot: every operation has a ``default``
    answer, which takes any status.
    """
    listed = case.operation.definition.raw["responses"]
    not_its_own = {
        # Another method than the operation's, which only a made-up request has.
        405: case.method.upper() != case.operation.method.upper(),
        # FastAPI's own (docs/design/errors.md), and only for this.
        400: _python_cannot_read(response.request.body),
        # not_a_server_error says so, with the traceback.
        500: True,
    }
    status = response.status_code
    if str(status) not in listed and not not_its_own.get(status):
        message = f"{case.operation.label} answered {status}, and lists only {', '.join(listed)}"
        raise AssertionError(message)


def _checks_that_do_not_know(case: _Case, status: int) -> list[CheckFunction]:
    """The checks that would take this answer for a mistake, though it is meant."""
    reads_history = case.operation.path.endswith("/changes")
    if status == 410 and reads_history and {"after", "cursor"} & _query_names(case):
        # The position is unknown, which the description cannot tell of a text. It is
        # also refused before another mistake in the request is looked at.
        return [positive_data_acceptance, negative_data_rejection]
    corrects_list = case.operation.definition.raw["operationId"] == "correct_list"
    if status == 422 and corrects_list and isinstance(case.body, dict) and "place" in case.body:
        # How many lists are in use is not in the description, nor whether this one is:
        # earlier requests archive some.
        return [positive_data_acceptance]
    return []


def _check_successes(statuses: Counter[int]) -> None:
    """Fail when too few of the requests of an operation did what they asked."""
    successes = sum(count for status, count in statuses.items() if 200 <= status < 300)
    if successes < _LEAST_SHARE_OF_SUCCESSES * statuses.total():
        message = f"too few requests did what they asked: {dict(sorted(statuses.items()))}"
        raise AssertionError(message)


def _is_the_admins(operation: dict[str, Any]) -> bool:
    """Whether an operation, as the description has it, refuses whoever is no admin."""
    return NotAnAdmin.__name__ in json.dumps(operation["responses"].get("403", {}))


class _Alice:
    """Sends requests to the known notebook, as its page does while Alice is logged in.

    She is an admin for the operations that are the admin's, which would answer her
    with nothing but the 403 otherwise, and for no other.
    """

    def __init__(
        self, app: ASGIClient, admins_app: ASGIClient, login_sessions: LoginSessions, user_id: UUID
    ) -> None:
        self._app = app
        self._admins_app = admins_app
        self._login_sessions = login_sessions
        self._user_id = user_id
        self._session_id = ""
        self.statuses: Counter[int] = Counter()
        self.last_one_fitted = True

    def asks(self, case: _Case) -> None:
        """Send a request, and hold the answer against the description."""
        # Logged in again after a request that logged her out.
        if self._login_sessions.find(self._session_id) is None:
            self._session_id = self._login_sessions.begin(user_id=self._user_id, name="Alice")
        self.last_one_fitted = False
        its_admins = _is_the_admins(case.operation.definition.raw)
        app = self._admins_app if its_admins else self._app
        response = case.call(session=app, cookies={LOGIN_SESSION_COOKIE: self._session_id})
        self.statuses[response.status_code] += 1
        case.validate_response(
            response,
            additional_checks=[_lists_its_status],
            excluded_checks=_checks_that_do_not_know(case, response.status_code),
        )
        self.last_one_fitted = True


@pytest.fixture
def alice(
    database: Database,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    request: pytest.FixtureRequest,
) -> Iterator[_Alice]:
    """Alice, whose requests for one operation have to succeed often enough to mean something."""
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    user_id = known.fill(database, tmp_path / "notebook.db")
    login = OidcLogin(
        issuer=ISSUER, client_id=CLIENT_ID, client_secret=CLIENT_SECRET, public_url=NOTEBOOK_URL
    )
    # With an exception as the 500 a client gets, a failure shows the request that led to it.
    app, admins_app = (
        ASGIClient(cast("ASGIApp", create_app(login, database, admins)), raise_app_exceptions=False)
        for admins in (NO_ADMINS, Admins(ISSUER, frozenset({"alice"})))
    )
    login_sessions = LoginSessions(database, idle=DEFAULT_IDLE, absolute=DEFAULT_ABSOLUTE)
    asking = _Alice(app, admins_app, login_sessions, user_id)
    yield asking
    _LOG.info("%s: %s", request.node.name, dict(sorted(asking.statuses.items())))
    # After an answer that does not fit, the requests stop early.
    if asking.last_one_fitted:
        _check_successes(asking.statuses)


@pytest.mark.medium
@schemathesis.pytest.parametrize(**_operations())
@settings(
    suppress_health_check=[
        # One notebook for all requests of an operation, so that a write meets earlier ones.
        HealthCheck.function_scoped_fixture,
        # It measures time, so a slow machine would fail it.
        HealthCheck.too_slow,
    ]
)
def test_every_answer_is_one_the_description_has(case: _Case, alice: _Alice) -> None:
    alice.asks(case)


@pytest.mark.medium
def test_a_status_the_operation_does_not_list_is_found() -> None:
    app = FastAPI()

    @app.get("/planted", responses={"default": {"description": "Any error"}})
    async def planted() -> Response:
        return Response("null", status_code=418, media_type="application/json")

    operation = schemathesis.openapi.from_dict(app.openapi())["/planted"]["GET"]
    case = operation.Case()
    response = case.call(base_url="http://testserver", session=ASGIClient(cast("ASGIApp", app)))

    # Schemathesis's own checks take the 418 for the default answer.
    case.validate_response(response)
    with pytest.raises(FailureGroup, match="answered 418, and lists only 200, default"):
        case.validate_response(response, additional_checks=[_lists_its_status])


@pytest.mark.small
def test_the_operations_that_are_the_admins_are_told_by_their_refusal() -> None:
    app = create_app(AS_DEVELOPER)

    @app.post("/api/planted", responses={403: {"model": NotAnAdmin}})
    async def planted() -> None: ...

    paths = app.openapi()["paths"]

    assert _is_the_admins(paths["/api/admin/users"]["get"])
    # Its 403 is the forged request's too.
    assert _is_the_admins(paths["/api/planted"]["post"])
    # One that is refused as forged only, and a read that is never refused.
    assert not _is_the_admins(paths["/api/campaigns/{campaign_id}/members"]["post"])
    assert not _is_the_admins(paths["/api/campaigns/{campaign_id}/users"]["get"])


@pytest.mark.small
def test_an_operation_that_hardly_ever_succeeds_is_found() -> None:
    _check_successes(Counter({200: 5, 404: 95}))
    with pytest.raises(AssertionError, match="too few requests did what they asked"):
        _check_successes(Counter({200: 4, 404: 96}))
