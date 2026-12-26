# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what tells one request that adds something from another."""

import hashlib
from uuid import UUID, uuid7

import pytest

from whatshisname.api.schemas import Addition
from whatshisname.api.writes import sent_request

pytestmark = pytest.mark.small


class _Lamp(Addition):
    """A lamp, as a later version of the API might take it."""

    name: str
    oil: str = "whale"


def lamp(**said: object) -> _Lamp:
    """A lamp as a client sent it, always with one request_id."""
    request_id = "0193e4a5-7c00-7000-8000-000000000001"
    return _Lamp.model_validate({"request_id": request_id, "name": "Zoë's lamp", **said})


def test_a_request_is_known_by_its_request_id_and_a_fingerprint_that_never_changes() -> None:
    # The value is in databases: a server that made another one would take a
    # repeat of a request from before its upgrade for another request.
    request = sent_request("/lamps", lamp())
    assert request.request_id == UUID("0193e4a5-7c00-7000-8000-000000000001")
    said = (
        b'["POST","/lamps",'
        b'{"name":"Zo\\u00eb\'s lamp","request_id":"0193e4a5-7c00-7000-8000-000000000001"}]'
    )
    assert request.fingerprint == hashlib.sha256(said).digest()


def test_the_order_of_the_fields_makes_no_other_request() -> None:
    one = _Lamp.model_validate_json(
        b'{"request_id":"0193e4a5-7c00-7000-8000-000000000001","name":"lamp"}'
    )
    other = _Lamp.model_validate_json(
        b'{ "name": "lamp", "request_id": "0193E4A5-7C00-7000-8000-000000000001" }'
    )
    assert sent_request("/lamps", one) == sent_request("/lamps", other)


@pytest.mark.parametrize(
    ("address", "said"),
    [
        ("/lanterns", {}),
        ("/lamps", {"name": "Zoë's lamp "}),
        ("/lamps", {"name": "Zoe\u0308's lamp"}),
        ("/lamps", {"oil": "whale"}),
        ("/lamps", {"request_id": str(uuid7())}),
    ],
    ids=["address", "a space", "another way to write a letter", "a field more", "request_id"],
)
def test_whatever_else_differs_makes_another_request(address: str, said: dict[str, str]) -> None:
    other = sent_request(address, lamp(**said))
    assert other.fingerprint != sent_request("/lamps", lamp()).fingerprint


def test_the_same_said_with_another_method_is_another_request() -> None:
    corrected = sent_request("/lamps", lamp(), method="PATCH")
    assert corrected.fingerprint != sent_request("/lamps", lamp()).fingerprint
