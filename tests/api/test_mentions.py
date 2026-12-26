# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what the routes answer to a text with a mention, and give beside one.

Which texts are refused, that nothing of a refused one stays, and which title
is read: ``tests/storage/test_mentions.py``. What is a mention:
``tests/domain/test_mentions.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, add_entity_in, add_session
from tests.support.database import rows
from whatshisname.api.entities import NO_SUCH_MENTIONED_ENTITY
from whatshisname.api.problems import CHANGED_SINCE, PROBLEM_MEDIA_TYPE, REQUEST_ID_REUSED
from whatshisname.storage.tables import LIST

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def aldric(notebook: Database, campaign_id: UUID) -> UUID:
    """An entity to mention."""
    return add_entity_in(notebook, campaign_id, title="Aldric")


@pytest.fixture
def mill(notebook: Database, campaign_id: UUID) -> str:
    """The address of the Old Mill, which nobody wrote about yet."""
    return f"/api/campaigns/{campaign_id}/entities/{add_entity_in(notebook, campaign_id)}"


@pytest.fixture
def asking(notebook: Database, campaign_id: UUID, aldric: UUID) -> dict[str, Any]:
    """The body of a request that adds text about Aldric for the campaign's one session."""
    return {
        "request_id": str(uuid7()),
        "session_id": str(add_session(notebook, campaign_id, on=date(2026, 12, 23))),
        "text": f"Asked for @[e:{aldric}].",
    }


@pytest.mark.parametrize("saved_by", ["adding text", "adding an entity", "correcting"])
async def test_whether_another_campaign_has_the_entity_makes_no_difference_to_the_refusal(
    notebook: Database,
    writer: httpx2.AsyncClient,
    mill: str,
    asking: dict[str, Any],
    saved_by: str,
) -> None:
    added = (await writer.post(f"{mill}/journal/append", json=asking)).json()
    entities = mill.rpartition("/")[0]
    entry = f"{entities.removesuffix('entities')}entries/{added['data']['journal'][0]['id']}"
    stranger = {
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The hooded stranger",
        "summary": "",
    }
    secret = add_entity_in(notebook, add_another_campaign(notebook, 1), title="A secret")

    refusals = []
    for unknown in (uuid7(), secret):
        said = {"session_id": asking["session_id"], "text": f"It is @[e:{unknown}]."}
        method, address, body = {
            "adding text": ("POST", f"{mill}/journal/append", said),
            "adding an entity": ("POST", entities, {**stranger, "first_entry": said}),
            "correcting": ("PATCH", entry, {"based_on": added["position"], "text": said["text"]}),
        }[saved_by]
        if method == "POST":
            body = {**body, "request_id": str(uuid7())}
        refusals.append(await writer.request(method, address, json=body))

    for refused in refusals:
        assert refused.status_code == 404
        assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert refused.json() == {
            "type": "about:blank",
            "title": "Not Found",
            "status": 404,
            "detail": NO_SUCH_MENTIONED_ENTITY,
        }


async def test_every_answer_with_an_entrys_text_has_the_entities_it_mentions_beside_it(
    writer: httpx2.AsyncClient, mill: str, aldric: UUID, asking: dict[str, Any]
) -> None:
    mentioned = [{"id": str(aldric), "title": "Aldric"}]

    added = await writer.post(f"{mill}/journal/append", json=asking)

    [entry] = added.json()["data"]["journal"]
    assert (entry["text"], entry["mentioned_entities"]) == (asking["text"], mentioned)
    assert (await writer.get(mill)).json()["data"] == added.json()["data"]

    another = {**asking, "text": "It creaks."}
    reused = await writer.post(f"{mill}/journal/append", json=another)
    assert (reused.status_code, reused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert reused.json()["data"]["journal"] == [entry]

    address = f"{mill.partition('/entities/')[0]}/entries/{entry['id']}"
    correction = {"based_on": "x", "text": "It creaks."}
    refused = await writer.patch(address, json=correction)
    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"text": asking["text"], "mentioned_entities": mentioned}


async def test_the_history_gives_a_text_as_it_was_stored_without_titles(
    writer: httpx2.AsyncClient, mill: str, asking: dict[str, Any]
) -> None:
    await writer.post(f"{mill}/journal/append", json=asking)

    history = await writer.get(f"{mill}/changes")

    [thing] = history.json()["data"][0]["things"]
    assert (thing["kind"], thing["value"]["text"]) == ("entry", asking["text"])
    assert "mentioned_entities" not in thing["value"]
