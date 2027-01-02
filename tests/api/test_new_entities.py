# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what the routes that write text take and answer for new entities it mentions.

That they, the text and the session it starts are one change or none, what a
repeat finds, their order and their history: ``tests/storage/test_new_entities.py``.
How a text mentions one: ``tests/domain/test_mentions.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any, NamedTuple
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_entity_in, add_entry, add_session, set_archived
from tests.support.database import rows
from whatshisname.api.entities import NO_SUCH_LIST
from whatshisname.api.problems import (
    INVALID_REQUEST,
    LIST_ARCHIVED,
    REQUEST_ID_REUSED,
    SAVED_AND_REMOVED,
)
from whatshisname.api.reads import position_text
from whatshisname.storage.reading import read_notebook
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


class Write(NamedTuple):
    """One of the routes that write text, to be sent a text with new entities."""

    method: str
    address: str
    beside: dict[str, Any]
    """What the body has beside the text."""
    place: list[str]
    """Where the text and its new entities stand in the request."""
    first_time: int
    """The status of the first arrival."""

    async def send(self, writer: httpx2.AsyncClient, text: dict[str, Any]) -> httpx2.Response:
        """Send this text there."""
        if self.method == "PATCH":
            # An entry stays in its session.
            text = {name: said for name, said in text.items() if name != "session_id"}
        if "first_entry" in self.place:
            text = {"first_entry": text}
        return await writer.request(self.method, self.address, json={**self.beside, **text})


@pytest.fixture
def correcting(notebook: Database, campaign_id: UUID, entities: str) -> Write:
    """The route that corrects an entry, for one that says something else."""
    mill = add_entity_in(notebook, campaign_id)
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 3))
    entry_id = add_entry(
        notebook, campaign_id, entity_id=mill, session_id=session_id, text="It creaks."
    )
    with read_notebook(notebook) as reading:
        said = {"request_id": str(uuid7()), "based_on": position_text(reading.position)}
    address = entities.replace("/entities", f"/entries/{entry_id}")
    return Write("PATCH", address, said, ["body"], 200)


@pytest.fixture(params=["adding text", "adding an entity", "correcting an entry"])
def write(
    request: pytest.FixtureRequest,
    notebook: Database,
    campaign_id: UUID,
    entities: str,
    quests: str,
) -> Write:
    """Each of the routes that write text."""
    if request.param == "correcting an entry":
        found: Write = request.getfixturevalue("correcting")
        return found
    said: dict[str, Any] = {"request_id": str(uuid7())}
    if request.param == "adding text":
        mill = add_entity_in(notebook, campaign_id)
        return Write("POST", f"{entities}/{mill}/journal/append", said, ["body"], 201)
    said |= {"list_id": quests, "title": "Bram", "summary": ""}
    return Write("POST", entities, said, ["body", "first_entry"], 201)


async def test_a_text_is_answered_with_the_entity_it_added_and_a_repeat_the_same(
    notebook: Database,
    writer: httpx2.AsyncClient,
    entities: str,
    asking: dict[str, Any],
    write: Write,
) -> None:
    [new] = asking["new_entities"]

    added = await write.send(writer, asking)

    assert added.status_code == write.first_time
    everyone = (await writer.get(entities)).json()["data"]
    [aldric] = [each for each in everyone if each["title"] == "Aldric"]
    assert aldric == {
        "id": aldric["id"],
        "list_id": new["list_id"],
        "title": "Aldric",
        "summary": "",
        "parent_id": None,
        "latest_session_number": None,
    }
    [entry] = added.json()["data"]["journal"]
    assert entry["text"] == f"Asked for @[e:{aldric['id']}]."
    assert entry["mentioned_entities"] == [{"id": aldric["id"], "title": "Aldric"}]

    before = rows(notebook, CHANGE)
    again = await write.send(writer, asking)
    reused = await write.send(writer, {**asking, "new_entities": [{**new, "title": "Al"}]})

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

    refused = await write.send(writer, {**asking, "text": text, "new_entities": new_entities})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert refused.json()["errors"] == [{"place": write.place, "kind": "value_error"}]
    assert rows(notebook, CHANGE) == before


@pytest.mark.parametrize(
    "made", ["", ":019b2a00-0000-7000-8000-0000000000ef"], ids=["still to be made", "made since"]
)
async def test_the_clients_own_token_for_a_new_entity_is_refused_and_not_stored(
    notebook: Database,
    writer: httpx2.AsyncClient,
    asking: dict[str, Any],
    write: Write,
    made: str,
) -> None:
    """The client writes it so for that: an older page in another tab sends one as it is."""
    text = f"Asked for @[new:{asking['new_entities'][0]['list_id']}](Old%20Aldric{made})."
    if write.method == "PATCH":
        # Such a page corrects without one.
        del write.beside["request_id"]
    before = rows(notebook, CHANGE)

    refused = await write.send(writer, {"session_id": asking["session_id"], "text": text})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert refused.json()["errors"] == [{"place": write.place, "kind": "value_error"}]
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

    refused = await write.send(writer, {**asking, "new_entities": [new]})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    [field] = wrong
    place = [*write.place, "new_entities", 0, field]
    assert refused.json()["errors"] == [{"place": place, "kind": kind}]


async def test_a_new_entity_for_a_list_there_is_not_is_not_found(
    notebook: Database, writer: httpx2.AsyncClient, asking: dict[str, Any], write: Write
) -> None:
    before = rows(notebook, CHANGE)
    new = {**asking["new_entities"][0], "list_id": str(uuid7())}

    refused = await write.send(writer, {**asking, "new_entities": [new]})

    assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_LIST)
    assert rows(notebook, CHANGE) == before


async def test_a_new_entity_for_an_archived_list_is_refused_with_that_list(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    asking: dict[str, Any],
    write: Write,
) -> None:
    loot = rows(notebook, LIST)[-1]["id"]
    set_archived(notebook, loot)
    read = (await writer.get(f"/api/campaigns/{campaign_id}/lists")).json()
    before = rows(notebook, CHANGE)
    new = {**asking["new_entities"][0], "list_id": str(loot)}

    refused = await write.send(writer, {**asking, "new_entities": [new]})

    assert (refused.status_code, refused.json()["type"]) == (409, LIST_ARCHIVED)
    assert refused.json()["position"] == read["position"]
    assert refused.json()["data"] == read["data"][-1]
    assert rows(notebook, CHANGE) == before


@pytest.mark.parametrize(
    "wrong",
    [("request_id", "@[new:1]"), ("new_entities", "It burns."), ("", " ")],
    ids=["no request_id", "no new_entities", "an emptied entry"],
)
async def test_a_correction_has_new_entities_with_a_request_id_and_a_text_or_not_at_all(
    notebook: Database,
    writer: httpx2.AsyncClient,
    asking: dict[str, Any],
    correcting: Write,
    wrong: tuple[str, str],
) -> None:
    left_out, text = wrong
    before = rows(notebook, CHANGE)
    said = {**correcting.beside, "text": text, "new_entities": asking["new_entities"]}
    said.pop(left_out, None)

    refused = await writer.patch(correcting.address, json=said)

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert refused.json()["errors"] == [{"place": ["body"], "kind": "value_error"}]
    assert rows(notebook, CHANGE) == before


async def test_a_correction_without_new_entities_leaves_them_out(
    notebook: Database, writer: httpx2.AsyncClient, correcting: Write
) -> None:
    before = rows(notebook, CHANGE)

    refused = await correcting.send(writer, {"text": "", "new_entities": []})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert refused.json()["errors"] == [{"place": ["body", "new_entities"], "kind": "too_short"}]
    assert rows(notebook, CHANGE) == before


async def test_what_looks_like_a_new_mention_has_to_go_from_an_older_text_to_correct_it(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, entities: str
) -> None:
    entry_id = add_entry(
        notebook,
        campaign_id,
        entity_id=add_entity_in(notebook, campaign_id),
        session_id=add_session(notebook, campaign_id, on=date(2026, 12, 3)),
        text="Copied @[new:1].",
    )
    address = entities.replace("/entities", f"/entries/{entry_id}")
    with read_notebook(notebook) as reading:
        said = {"based_on": position_text(reading.position)}

    statuses = [
        (await writer.patch(address, json={**said, "text": text})).status_code
        # The text it has already is refused too, though it would change nothing.
        for text in ("Copied @[new:1]. Left.", "Copied @[new:1].", "Copied. Left.")
    ]

    assert statuses == [422, 422, 200]


async def test_a_correction_that_arrives_again_is_known_whatever_became_of_the_entry(
    notebook: Database, writer: httpx2.AsyncClient, asking: dict[str, Any], correcting: Write
) -> None:
    saved = (await correcting.send(writer, asking)).json()
    since = {"based_on": saved["position"], "text": "It burned down."}
    corrected = (await writer.patch(correcting.address, json=since)).json()

    again = await correcting.send(writer, asking)

    # Not refused for what was changed since: it is not a new correction.
    assert (again.status_code, again.json()) == (200, corrected)

    since = {"based_on": corrected["position"], "text": ""}
    await writer.patch(correcting.address, json=since)
    before = rows(notebook, CHANGE)

    gone = await correcting.send(writer, asking)

    assert (gone.status_code, gone.json()["type"]) == (410, SAVED_AND_REMOVED)
    assert rows(notebook, CHANGE) == before


async def test_a_request_id_that_added_an_entity_cannot_correct_an_entry(
    notebook: Database,
    writer: httpx2.AsyncClient,
    entities: str,
    asking: dict[str, Any],
    correcting: Write,
) -> None:
    bram = {
        "request_id": correcting.beside["request_id"],
        "list_id": asking["new_entities"][0]["list_id"],
        "title": "Bram",
        "summary": "",
    }
    added = await writer.post(entities, json=bram)
    before = rows(notebook, CHANGE)

    refused = await correcting.send(writer, asking)

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert refused.json()["data"] == added.json()["data"]
    assert rows(notebook, CHANGE) == before


@pytest.fixture(
    params=[("members", {"name": "Joost"}), ("lists", {"name": "Ships", "has_checkbox": False})],
    ids=["a member", "a list"],
)
async def _another_kind_was_added(
    request: pytest.FixtureRequest, writer: httpx2.AsyncClient, campaign_id: UUID, write: Write
) -> None:
    """Something that is no entity was added with the ``request_id`` that ``write`` has."""
    kind, said = request.param
    other = {"request_id": write.beside["request_id"], **said}
    added = await writer.post(f"/api/campaigns/{campaign_id}/{kind}", json=other)
    assert added.status_code == 201


@pytest.mark.usefixtures("_another_kind_was_added")
async def test_a_request_id_that_added_another_kind_is_refused_with_no_entity_to_show(
    notebook: Database, writer: httpx2.AsyncClient, asking: dict[str, Any], write: Write
) -> None:
    before = rows(notebook, CHANGE)

    refused = await write.send(writer, asking)

    assert (refused.status_code, refused.json()["type"]) == (409, REQUEST_ID_REUSED)
    assert refused.json()["data"] is None
    assert rows(notebook, CHANGE) == before
