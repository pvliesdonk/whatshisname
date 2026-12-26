# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what the routes that add text take and answer for new entities the text mentions.

That they, the text and the session it starts are one change or none, what a
repeat finds, their order and their history: ``tests/storage/test_new_entities.py``.
How a text mentions one: ``tests/domain/test_mentions.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_entity_in, add_session
from tests.support.database import rows
from whatshisname.api.entities import NO_SUCH_LIST
from whatshisname.api.problems import INVALID_REQUEST, REQUEST_ID_REUSED
from whatshisname.storage.tables import CHANGE, LIST

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def entities(campaign_id: UUID) -> str:
    """The address of the campaign's entities."""
    return f"/api/campaigns/{campaign_id}/entities"


@pytest.fixture
def quests(notebook: Database, campaign_id: UUID) -> str:
    """One of its lists."""
    return next(
        str(each["id"]) for each in rows(notebook, LIST) if each["campaign_id"] == campaign_id
    )


@pytest.fixture
def asking(notebook: Database, campaign_id: UUID, quests: str) -> dict[str, Any]:
    """A text for the campaign's one session, about Aldric, who is not there yet."""
    return {
        "session_id": str(add_session(notebook, campaign_id, on=date(2026, 12, 23))),
        "text": "Asked for @[new:1].",
        "new_entities": [{"key": "1", "list_id": quests, "title": "Aldric"}],
    }


@pytest.fixture(params=["adding text", "adding an entity"])
def write(
    request: pytest.FixtureRequest,
    notebook: Database,
    campaign_id: UUID,
    entities: str,
    quests: str,
) -> tuple[str, dict[str, Any], list[str]]:
    """Where either route is, what its body has beside the text, and where the text stands in it."""
    said: dict[str, Any] = {"request_id": str(uuid7())}
    if request.param == "adding text":
        mill = add_entity_in(notebook, campaign_id)
        return f"{entities}/{mill}/journal/append", said, ["body"]
    said |= {"list_id": quests, "title": "Bram", "summary": ""}
    return entities, said, ["body", "first_entry"]


type Write = tuple[str, dict[str, Any], list[str]]


def with_text(write: Write, text: dict[str, Any]) -> dict[str, Any]:
    """The body of a request with this text."""
    _, said, place = write
    return {**said, "first_entry": text} if "first_entry" in place else {**said, **text}


async def test_a_text_is_answered_with_the_entity_it_added_and_a_repeat_the_same(
    notebook: Database,
    writer: httpx2.AsyncClient,
    entities: str,
    asking: dict[str, Any],
    write: Write,
) -> None:
    [new] = asking["new_entities"]
    body = with_text(write, asking)

    added = await writer.post(write[0], json=body)

    assert added.status_code == 201
    everyone = (await writer.get(entities)).json()["data"]
    [aldric] = [each for each in everyone if each["title"] == "Aldric"]
    assert aldric == {
        "id": aldric["id"],
        "list_id": new["list_id"],
        "title": "Aldric",
        "summary": "",
        "latest_session_number": None,
    }
    [entry] = added.json()["data"]["journal"]
    assert entry["text"] == f"Asked for @[e:{aldric['id']}]."
    assert entry["mentioned_entities"] == [{"id": aldric["id"], "title": "Aldric"}]

    before = rows(notebook, CHANGE)
    again = await writer.post(write[0], json=body)
    another = with_text(write, {**asking, "new_entities": [{**new, "title": "Al"}]})
    reused = await writer.post(write[0], json=another)

    assert (again.status_code, again.json()) == (200, added.json())
    # The entity the text is about, and not the one it added.
    assert (reused.status_code, reused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert reused.json()["data"] == added.json()["data"]
    assert rows(notebook, CHANGE) == before


@pytest.mark.parametrize(
    "said",
    [("@[new:1] and @[new:2]", "1"), ("@[new:1]", "12"), ("@[new:1]", "11")],
    ids=["one is missing", "one is not mentioned", "one key for two"],
)
async def test_a_text_and_its_new_entities_have_to_name_the_same(
    notebook: Database,
    writer: httpx2.AsyncClient,
    asking: dict[str, Any],
    write: Write,
    said: tuple[str, str],
) -> None:
    text, keys = said
    before = rows(notebook, CHANGE)
    new_entities = [{**asking["new_entities"][0], "key": key} for key in keys]
    body = with_text(write, {**asking, "text": text, "new_entities": new_entities})

    refused = await writer.post(write[0], json=body)

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert refused.json()["errors"] == [{"place": write[2], "kind": "value_error"}]
    assert rows(notebook, CHANGE) == before


@pytest.mark.parametrize(
    ("wrong", "kind"),
    [
        ({"key": "a key"}, "string_pattern_mismatch"),
        ({"title": " "}, "string_pattern_mismatch"),
        ({"summary": "Lost."}, "extra_forbidden"),
    ],
    ids=["the key", "a blank title", "a summary"],
)
async def test_a_new_entity_that_does_not_fit_is_refused_by_its_place(
    writer: httpx2.AsyncClient,
    asking: dict[str, Any],
    write: Write,
    wrong: dict[str, str],
    kind: str,
) -> None:
    new = {**asking["new_entities"][0], **wrong}

    refused = await writer.post(write[0], json=with_text(write, {**asking, "new_entities": [new]}))

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    [field] = wrong
    place = [*write[2], "new_entities", 0, field]
    assert refused.json()["errors"] == [{"place": place, "kind": kind}]


async def test_a_new_entity_for_a_list_there_is_not_is_not_found(
    notebook: Database, writer: httpx2.AsyncClient, asking: dict[str, Any], write: Write
) -> None:
    before = rows(notebook, CHANGE)
    new = {**asking["new_entities"][0], "list_id": str(uuid7())}

    refused = await writer.post(write[0], json=with_text(write, {**asking, "new_entities": [new]}))

    assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_LIST)
    assert rows(notebook, CHANGE) == before
