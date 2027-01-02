# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that serve a campaign's entities, add one, correct one and match titles.

That an unknown campaign is a 404 on every route is in
``test_who_may_ask.py``; that only a member writes, in ``test_membership.py``;
what of a request is recognised when it arrives again, in ``test_writes.py``
and ``tests/storage/test_entities.py``; and which correction is refused, in the
last of those. Which titles match, and how well: ``tests/domain/test_matching.py``.
What a journal holds, in what order, and which session is an entity's latest:
``tests/storage/test_entries.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from scripts.developer_server import DEVELOPER_ISSUER
from tests.support.campaigns import (
    add_another_campaign,
    add_entity_in,
    add_entry,
    add_member,
    add_session,
    let_in,
    set_archived,
)
from tests.support.database import a_request, another_writing, rows
from whatshisname.api.entities import NO_SUCH_ENTITY, NO_SUCH_LIST, NO_SUCH_PARENT
from whatshisname.api.problems import (
    CHANGED_SINCE,
    INVALID_REQUEST,
    LIST_ARCHIVED,
    NOT_POSSIBLE,
    PROBLEM_MEDIA_TYPE,
    REQUEST_ID_REUSED,
)
from whatshisname.api.reads import position_text
from whatshisname.api.title_matches import LONGEST_TYPED, MOST_MATCHES
from whatshisname.api.writes import CANNOT_SAVE
from whatshisname.storage.changes import SentRequest, record_change
from whatshisname.storage.entities import NewEntity, add_entity
from whatshisname.storage.entries import TextToAdd, add_text
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.tables import CHANGE, ENTITY, LIST, MEMBER
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path

    import httpx2

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


def write_down(
    database: Database, campaign_id: UUID, title: str, summary: str = "", *, place: int = 1
) -> UUID:
    """Add an entity to the list at a place of a campaign, past the API."""
    [its_list] = [
        each["id"]
        for each in rows(database, LIST)
        if (each["campaign_id"], each["place"]) == (campaign_id, place)
    ]
    added = add_entity(
        database,
        NewEntity(campaign_id, its_list, title, summary),
        user_id=find_or_add_user(database, issuer="https://login.example.org", subject="a"),
        request=SentRequest(uuid7(), bytes(32)),
    )
    return added.entity_id


async def test_the_entities_of_every_list_come_whole_with_the_latest_change_first(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    stranger = write_down(notebook, campaign_id, "The hooded stranger", "Waits at the Old Mill")
    mill = write_down(notebook, campaign_id, "The Old Mill", place=2)
    key = write_down(notebook, campaign_id, "The brass key")
    write_down(notebook, add_another_campaign(notebook, 1), "Elsewhere")
    first, second = (each["id"] for each in rows(notebook, LIST)[:2])
    with read_notebook(notebook) as reading:
        position = position_text(reading.position)

    response = await reader.get(f"/api/campaigns/{campaign_id}/entities")

    assert response.status_code == 200
    assert response.json() == {
        "position": position,
        "data": [
            {
                "id": str(key),
                "list_id": str(first),
                "title": "The brass key",
                "summary": "",
                "parent_id": None,
                "latest_session_number": None,
            },
            {
                "id": str(mill),
                "list_id": str(second),
                "title": "The Old Mill",
                "summary": "",
                "parent_id": None,
                "latest_session_number": None,
            },
            {
                "id": str(stranger),
                "list_id": str(first),
                "title": "The hooded stranger",
                "summary": "Waits at the Old Mill",
                "parent_id": None,
                "latest_session_number": None,
            },
        ],
    }


async def test_one_entity_comes_as_it_does_among_the_others_and_with_its_journal(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    mill = write_down(notebook, campaign_id, "The Old Mill")
    write_down(notebook, campaign_id, "The hooded stranger")
    address = f"/api/campaigns/{campaign_id}/entities"

    every, one = await reader.get(address), await reader.get(f"{address}/{mill}")

    assert one.status_code == 200
    assert one.json() == {
        "position": every.json()["position"],
        "data": {**every.json()["data"][1], "journal": []},
    }


async def test_each_entry_of_a_journal_names_its_session_and_who_wrote_it(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    # Its first session has the number 40.
    campaign_id = add_another_campaign(notebook, 1)
    let_in(notebook, campaign_id)
    mill = add_entity_in(notebook, campaign_id)
    _first, second = (
        add_session(notebook, campaign_id, on=date(2026, 12, day)) for day in (16, 23)
    )
    anna, guest = (
        find_or_add_user(notebook, issuer="https://login.example.org", subject=subject)
        for subject in ("anna", "guest")
    )
    add_member(notebook, campaign_id, name="Anna", user_id=anna, archived=0)
    addition = TextToAdd(campaign_id, mill, second, " It creaks. \r\n")
    for user_id in (anna, guest):
        added = add_text(notebook, addition, user_id=user_id, request=a_request())

    response = await notebook_client.get(f"/api/campaigns/{campaign_id}/entities/{mill}")

    assert response.status_code == 200
    assert response.json()["data"]["journal"] == [
        {
            "id": str(added.entry_id),
            "session_id": str(second),
            "session_number": 41,
            "text": " It creaks. \r\n\n\n It creaks. \r\n",
            "mentioned_entities": [],
            "written_by": [
                {"user_id": str(anna), "name": "Anna"},
                {"user_id": str(guest), "name": None},
            ],
        }
    ]


async def test_an_entity_has_the_number_of_its_latest_session_wherever_it_is_given(
    notebook: Database, notebook_client: httpx2.AsyncClient
) -> None:
    # Its first session has the number 40.
    campaign_id = add_another_campaign(notebook, 1)
    let_in(notebook, campaign_id)
    mill, unwritten = (add_entity_in(notebook, campaign_id) for _ in range(2))
    first, second, _later = (
        add_session(notebook, campaign_id, on=date(2026, 12, day)) for day in (9, 16, 23)
    )
    for session_id in (second, first):
        add_entry(notebook, campaign_id, entity_id=mill, session_id=session_id, text="It creaks.")
    address = f"/api/campaigns/{campaign_id}"

    every = await notebook_client.get(f"{address}/entities")
    matches = await notebook_client.get(f"{address}/title_matches", params={"typed": "mill"})
    alone = [await notebook_client.get(f"{address}/entities/{each}") for each in (mill, unwritten)]

    for several in (every, matches):
        numbers = {each["id"]: each["latest_session_number"] for each in several.json()["data"]}
        assert numbers == {str(mill): 41, str(unwritten): None}
    assert [each.json()["data"]["latest_session_number"] for each in alone] == [41, None]


async def test_an_entity_is_found_in_its_own_campaign_only(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    elsewhere = write_down(notebook, add_another_campaign(notebook, 1), "Elsewhere")

    response = await reader.get(f"/api/campaigns/{campaign_id}/entities/{elsewhere}")

    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_ENTITY)


async def test_the_matches_come_from_every_list_the_best_first_then_the_last_changed(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    write_down(notebook, campaign_id, "Miller's rest")
    write_down(notebook, campaign_id, "The Old Mill", "Burnt down", place=2)
    write_down(notebook, campaign_id, "The brass key", "Opens the mill")
    write_down(notebook, campaign_id, "The Water Mill")
    write_down(notebook, add_another_campaign(notebook, 1), "Mill road")
    address = f"/api/campaigns/{campaign_id}"

    every = (await reader.get(f"{address}/entities")).json()
    response = await reader.get(f"{address}/title_matches", params={"typed": "mill"})

    water_mill, _key, old_mill, rest = every["data"]
    assert response.status_code == 200
    assert response.json() == {"position": every["position"], "data": [rest, water_mill, old_mill]}
    # What was typed is in the address, which a cache would keep.
    assert response.headers["cache-control"] == "no-store"


async def test_one_answer_has_the_best_matches_only(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    write_down(notebook, campaign_id, "Goblin king")
    for _ in range(MOST_MATCHES):
        write_down(notebook, campaign_id, "A goblin")

    response = await reader.get(
        f"/api/campaigns/{campaign_id}/title_matches", params={"typed": "goblin"}
    )

    titles = [each["title"] for each in response.json()["data"]]
    assert titles == ["Goblin king"] + ["A goblin"] * (MOST_MATCHES - 1)


@pytest.mark.parametrize("params", [{}, {"typed": ""}, {"typed": "x" * LONGEST_TYPED}])
async def test_a_text_that_matches_nothing_gets_an_empty_answer(
    notebook: Database,
    reader: httpx2.AsyncClient,
    campaign_id: UUID,
    params: dict[str, str],
) -> None:
    write_down(notebook, campaign_id, "The Old Mill")

    response = await reader.get(f"/api/campaigns/{campaign_id}/title_matches", params=params)

    assert (response.status_code, response.json()["data"]) == (200, [])


async def test_a_text_that_is_too_long_is_refused_and_not_repeated(
    reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    response = await reader.get(
        f"/api/campaigns/{campaign_id}/title_matches",
        params={"typed": "x" * (LONGEST_TYPED + 1)},
    )

    assert response.status_code == 422
    assert response.json()["errors"] == [{"place": ["query", "typed"], "kind": "string_too_long"}]
    assert "xx" not in response.text


@pytest.fixture
def stranger(notebook: Database) -> dict[str, Any]:
    """The body of a request that adds the hooded stranger to the first list."""
    return {
        "request_id": str(uuid7()),
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        # Spaces around it, and an e with an accent of its own, not to be touched.
        "title": " The hooded e\u0301tranger ",
        "summary": "<b>Waits</b> at the Old Mill",
    }


async def test_an_entity_is_added_as_it_was_sent(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities"

    response = await writer.post(address, json=stranger)

    assert response.status_code == 201
    added = response.json()
    [entity] = rows(notebook, ENTITY)
    assert added["data"] == {
        "id": str(entity["id"]),
        **{field: stranger[field] for field in ("list_id", "title", "summary")},
        "parent_id": None,
        "latest_session_number": None,
        "journal": [],
    }
    # Without a first entry there is no session to tell.
    read = (await writer.get(f"{address}/{entity['id']}")).json()
    assert added == {**read, "session": None, "session_started": False}
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    assert rows(notebook, CHANGE)[-1]["user_id"] == alice


async def test_the_same_request_again_gives_the_entity_as_it_is_now(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities"
    first = (await writer.post(address, json=stranger)).json()
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": UUID(first["data"]["id"]), "title": "Aldric"})

    again = await writer.post(f"/api/campaigns/{str(campaign_id).upper()}/entities", json=stranger)

    assert again.status_code == 200
    assert again.json()["data"] == {**first["data"], "title": "Aldric"}
    assert again.json()["position"] != first["position"]
    assert len(rows(notebook, ENTITY)) == 1


async def test_another_request_with_its_request_id_is_refused_with_what_was_added(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities"
    first = (await writer.post(address, json=stranger)).json()

    refused = await writer.post(address, json={**stranger, "title": "Aldric"})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": REQUEST_ID_REUSED,
        "title": "Another request with this request_id was saved before",
        "status": 409,
        "position": first["position"],
        "data": first["data"],
    }
    assert len(rows(notebook, ENTITY)) == 1


async def test_a_request_id_used_in_another_campaign_is_refused_too(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    first = (await writer.post(f"/api/campaigns/{campaign_id}/entities", json=stranger)).json()
    added = UUID(first["data"]["id"])
    tonight = add_session(notebook, campaign_id, on=date(2026, 12, 23))
    add_entry(notebook, campaign_id, entity_id=added, session_id=tonight, text="Asked.")
    another = add_another_campaign(notebook, 1)
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    add_member(notebook, another, name="Alice", user_id=alice, archived=0)

    refused = await writer.post(f"/api/campaigns/{another}/entities", json=stranger)

    assert refused.status_code == 409
    found = refused.json()["data"]
    assert (found["id"], found["title"]) == (first["data"]["id"], stranger["title"])
    # Its journal is numbered as in its own campaign; the other one begins at 40.
    [entry] = found["journal"]
    assert (entry["text"], entry["session_number"]) == ("Asked.", 1)
    assert found["latest_session_number"] == 1


@pytest.mark.parametrize("left", [{"archived": 1}, {"user_id": None}], ids=["archived", "unlinked"])
async def test_a_request_id_used_in_a_campaign_the_user_was_put_out_of_shows_nothing_of_it(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    stranger: dict[str, Any],
    left: dict[str, Any],
) -> None:
    await writer.post(f"/api/campaigns/{campaign_id}/entities", json=stranger)
    another = add_another_campaign(notebook, 1)
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    add_member(notebook, another, name="Alice", user_id=alice, archived=0)
    [member] = [each for each in rows(notebook, MEMBER) if each["campaign_id"] == campaign_id]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": member["id"], **left})
    position = (await writer.get("/api/campaigns")).json()["position"]

    refused = await writer.post(f"/api/campaigns/{another}/entities", json=stranger)

    assert refused.status_code == 409
    assert refused.json() == {
        "type": REQUEST_ID_REUSED,
        "title": "Another request with this request_id was saved before",
        "status": 409,
        "position": position,
        "data": None,
    }
    assert len(rows(notebook, ENTITY)) == 1


async def test_a_list_the_campaign_does_not_have_is_not_found(
    writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    response = await writer.post(
        f"/api/campaigns/{campaign_id}/entities", json={**stranger, "list_id": str(uuid7())}
    )
    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_LIST)


async def test_an_archived_list_refuses_an_entity_and_is_shown(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    set_archived(notebook, UUID(stranger["list_id"]))
    read = (await writer.get(f"/api/campaigns/{campaign_id}/lists")).json()

    refused = await writer.post(f"/api/campaigns/{campaign_id}/entities", json=stranger)

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": LIST_ARCHIVED,
        "title": "Nothing is added to an archived list or moved into it",
        "status": 409,
        "position": read["position"],
        "data": read["data"][0],
    }
    assert rows(notebook, ENTITY) == []


async def test_an_addition_that_arrives_again_after_its_list_was_archived_was_saved(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities"
    first = await writer.post(address, json=stranger)
    set_archived(notebook, UUID(stranger["list_id"]))

    again = await writer.post(address, json=stranger)

    assert (again.status_code, again.json()["data"]) == (200, first.json()["data"])
    assert len(rows(notebook, ENTITY)) == 1


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({"title": " \u00a0\t"}, "title"),
        ({"summary": "Waits\nat the Old Mill"}, "summary"),
        ({"summary": "Waits\n"}, "summary"),
        ({"titel": "The hooded stranger"}, "titel"),
    ],
    ids=["a blank title", "two lines", "a line break at the end", "an unknown field"],
)
async def test_what_does_not_fit_is_refused(
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    stranger: dict[str, Any],
    said: dict[str, str],
    place: str,
) -> None:
    response = await writer.post(
        f"/api/campaigns/{campaign_id}/entities", json={**stranger, **said}
    )

    assert response.json()["type"] == INVALID_REQUEST
    assert [mistake["place"] for mistake in response.json()["errors"]] == [["body", place]]


async def test_a_database_that_cannot_be_written_is_no_refusal(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    stranger: dict[str, Any],
    tmp_path: Path,
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities"
    with another_writing(notebook, tmp_path / "notebook.db"):
        busy = await writer.post(address, json=stranger)
    retried = await writer.post(address, json=stranger)

    assert (busy.status_code, busy.json()["detail"]) == (503, CANNOT_SAVE)
    assert retried.status_code == 201


async def test_a_failed_write_tells_the_log_nothing_of_what_was_sent(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    stranger: dict[str, Any],
    caplog: pytest.LogCaptureFixture,
) -> None:
    with notebook.writer.connect() as connection:
        # As when the disk is full: the row of the entity is the first to need it.
        pages = connection.exec_driver_sql("PRAGMA page_count").scalar_one()
        connection.exec_driver_sql(f"PRAGMA max_page_count = {pages}")
    stranger["title"] = "The hooded stranger" * 2_000

    response = await writer.post(f"/api/campaigns/{campaign_id}/entities", json=stranger)

    assert response.status_code == 503
    assert "INSERT INTO entity" in caplog.text
    assert "hooded" not in caplog.text
    assert UUID(stranger["request_id"]).hex not in caplog.text.replace("-", "")


@pytest.fixture
async def added(
    writer: httpx2.AsyncClient, campaign_id: UUID, stranger: dict[str, Any]
) -> dict[str, Any]:
    """The hooded stranger as alice's phone has it: the answer to adding it, and its address."""
    address = f"/api/campaigns/{campaign_id}/entities"
    answer: dict[str, Any] = (await writer.post(address, json=stranger)).json()
    return {**answer, "address": f"{address}/{answer['data']['id']}"}


async def test_a_correction_is_answered_with_the_entity_as_it_now_is(
    notebook: Database, writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    corrected = await writer.patch(
        added["address"], json={"based_on": added["position"], "title": " Aldric\n"}
    )

    assert corrected.status_code == 200
    assert corrected.json()["data"] == {**added["data"], "title": " Aldric\n"}
    assert corrected.json() == (await writer.get(added["address"])).json()
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    assert rows(notebook, CHANGE)[-1]["user_id"] == alice


async def test_a_correction_of_what_was_changed_since_is_refused_with_only_that(
    writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    said = {"based_on": added["position"], "title": "Aldric"}
    now = (await writer.patch(added["address"], json=said)).json()

    refused = await writer.patch(
        added["address"], json={**said, "title": "Aldrik", "summary": "A smith"}
    )

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CHANGED_SINCE,
        "title": "What the correction would overwrite was changed after based_on",
        "status": 409,
        "position": now["position"],
        "data": {"title": "Aldric"},
    }
    assert (await writer.get(added["address"])).json() == now


async def test_a_text_that_is_no_position_is_an_unknown_one(
    writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    refused = await writer.patch(added["address"], json={"based_on": "x", "summary": "A smith"})
    assert refused.json()["type"] == CHANGED_SINCE
    assert refused.json()["data"] == {"summary": added["data"]["summary"]}


async def test_a_correction_that_names_no_field_changes_nothing(
    writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    response = await writer.patch(added["address"], json={"based_on": added["position"]})
    assert response.status_code == 200
    assert response.json() == {"position": added["position"], "data": added["data"]}


async def test_an_entity_there_is_not_cannot_be_corrected(
    writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    response = await writer.patch(
        f"/api/campaigns/{campaign_id}/entities/{uuid7()}",
        json={"based_on": added["position"], "title": "Aldric"},
    )
    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_ENTITY)


async def test_a_move_is_answered_with_the_entity_in_its_new_list_and_is_in_its_history(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    tonight = add_session(notebook, campaign_id, on=date(2026, 12, 23))
    entity_id = UUID(added["data"]["id"])
    add_entry(notebook, campaign_id, entity_id=entity_id, session_id=tonight, text="Asked.")
    before = (await writer.get(added["address"])).json()["data"]
    places = str(rows(notebook, LIST)[1]["id"])

    moved = await writer.patch(
        added["address"], json={"based_on": added["position"], "list_id": places}
    )

    assert moved.status_code == 200
    # Its journal and its latest session go along unchanged.
    assert moved.json()["data"] == {**before, "list_id": places}
    history = (await writer.get(f"{added['address']}/changes")).json()["data"]
    [thing] = history[0]["things"]
    assert (thing["changed"], thing["value"]["list_id"]) == (["list_id"], places)


async def test_a_move_gives_what_is_below_in_the_new_list_too_and_is_one_change_of_each(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    mill, inn = (str(write_down(notebook, campaign_id, title)) for title in ("Mill", "Inn"))
    entities = f"/api/campaigns/{campaign_id}/entities"
    places = str(rows(notebook, LIST)[1]["id"])
    stranger = added["data"]["id"]
    position = added["position"]
    for entity_id, parent_id in ((stranger, mill), (inn, stranger)):
        said = {"based_on": position, "parent_id": parent_id}
        position = (await writer.patch(f"{entities}/{entity_id}", json=said)).json()["position"]

    moved = await writer.patch(added["address"], json={"based_on": position, "list_id": places})

    assert moved.status_code == 200
    assert moved.json()["data"] == {**added["data"], "list_id": places, "parent_id": None}
    given = (await writer.get(entities)).json()["data"]
    assert {each["id"]: (each["list_id"], each["parent_id"]) for each in given} == {
        mill: (added["data"]["list_id"], None),
        stranger: (places, None),
        inn: (places, stranger),
    }
    # The history of what went along has the same change, which shows all it touched.
    changes = [
        (await writer.get(f"{entities}/{entity_id}/changes")).json()["data"][0]
        for entity_id in (stranger, inn)
    ]
    assert changes[0] == changes[1]
    assert {thing["id"]: thing["changed"] for thing in changes[0]["things"]} == {
        stranger: ["list_id", "parent_id"],
        inn: ["list_id"],
    }


async def test_a_move_that_meets_another_is_refused_with_the_list_it_is_in_now(
    notebook: Database, writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    second, third = (str(each["id"]) for each in rows(notebook, LIST)[1:3])
    said = {"based_on": added["position"], "list_id": second}
    now = (await writer.patch(added["address"], json=said)).json()

    refused = await writer.patch(
        added["address"], json={**said, "list_id": third, "title": "Aldric"}
    )

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"list_id": second}
    assert (await writer.get(added["address"])).json() == now


async def test_an_entity_is_not_moved_to_a_list_the_campaign_does_not_have(
    writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    response = await writer.patch(
        added["address"], json={"based_on": added["position"], "list_id": str(uuid7())}
    )
    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_LIST)


async def test_an_entity_is_not_moved_to_an_archived_list(
    notebook: Database, writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    places = rows(notebook, LIST)[1]["id"]
    set_archived(notebook, places)

    refused = await writer.patch(
        added["address"], json={"based_on": added["position"], "list_id": str(places)}
    )

    assert (refused.status_code, refused.json()["type"]) == (409, LIST_ARCHIVED)
    assert (refused.json()["data"]["id"], refused.json()["data"]["archived"]) == (str(places), True)
    assert (await writer.get(added["address"])).json()["data"] == added["data"]


async def test_an_entity_in_an_archived_list_is_read_like_any_other(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    campaign = f"/api/campaigns/{campaign_id}"
    addresses = (added["address"], f"{campaign}/entities", f"{campaign}/title_matches?typed=hood")
    before = [(await writer.get(address)).json()["data"] for address in addresses]
    set_archived(notebook, UUID(added["data"]["list_id"]))

    after = [(await writer.get(address)).json()["data"] for address in addresses]

    assert after == before
    whole, everyone, matching = after
    assert [each["id"] for each in (*everyone, *matching)] == [whole["id"]] * 2


async def test_an_entity_in_an_archived_list_is_written_about_like_any_other(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    tonight = str(add_session(notebook, campaign_id, on=date(2026, 12, 23)))
    set_archived(notebook, UUID(added["data"]["list_id"]))
    said = {"request_id": str(uuid7()), "session_id": tonight, "text": "Asked."}

    written = await writer.post(f"{added['address']}/journal/append", json=said)
    [entry] = written.json()["data"]["journal"]
    corrected = await writer.patch(
        f"/api/campaigns/{campaign_id}/entries/{entry['id']}",
        json={"based_on": written.json()["position"], "text": "Asked for Mira."},
    )

    assert (written.status_code, corrected.status_code) == (201, 200)
    [entry] = corrected.json()["data"]["journal"]
    assert entry["text"] == "Asked for Mira."


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({"title": None}, "title"),
        ({"title": " "}, "title"),
        ({"summary": None}, "summary"),
        ({"summary": "Two\nlines"}, "summary"),
        ({"based_on": "no position"}, "based_on"),
        ({"based_on": "A" * 101}, "based_on"),
        ({"list_id": None}, "list_id"),
        ({"list_id": "Places"}, "list_id"),
        ({"parent_id": "The Old Mill"}, "parent_id"),
    ],
    ids=[
        "no title",
        "a blank title",
        "a summary that is null",
        "two lines",
        "a position with a space",
        "a position that is too long",
        "a list that is null",
        "a list by its name",
        "a parent by its title",
    ],
)
async def test_a_correction_that_does_not_fit_is_refused(
    writer: httpx2.AsyncClient, added: dict[str, Any], said: dict[str, Any], place: str
) -> None:
    response = await writer.patch(added["address"], json={"based_on": added["position"], **said})
    assert response.json()["type"] == INVALID_REQUEST
    assert [mistake["place"] for mistake in response.json()["errors"]] == [["body", place]]


@pytest.mark.parametrize("parent_id", [None, str(uuid7())], ids=["taken out", "put below"])
async def test_a_correction_does_not_name_a_list_and_a_parent(
    writer: httpx2.AsyncClient, added: dict[str, Any], parent_id: str | None
) -> None:
    said = {"list_id": added["data"]["list_id"], "parent_id": parent_id}

    response = await writer.patch(added["address"], json={"based_on": added["position"], **said})

    assert response.json()["type"] == INVALID_REQUEST
    assert response.json()["errors"] == [{"place": ["body"], "kind": "value_error"}]


async def test_an_entity_has_its_parent_wherever_it_is_given(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    mill = str(write_down(notebook, campaign_id, "The Old Mill"))
    campaign = f"/api/campaigns/{campaign_id}"

    put_below = await writer.patch(
        added["address"], json={"based_on": added["position"], "parent_id": mill}
    )

    assert put_below.status_code == 200
    assert put_below.json()["data"] == {**added["data"], "parent_id": mill}
    alone = await writer.get(added["address"])
    assert alone.json() == put_below.json()
    for several in (f"{campaign}/entities", f"{campaign}/title_matches?typed=the"):
        given = (await writer.get(several)).json()["data"]
        assert {each["id"]: each["parent_id"] for each in given} == {
            added["data"]["id"]: mill,
            mill: None,
        }

    # Null says something, and a field that is left out does not.
    titled = {"based_on": put_below.json()["position"], "title": "Aldric"}
    renamed = await writer.patch(added["address"], json=titled)
    assert renamed.json()["data"]["parent_id"] == mill
    taken_out = {"based_on": renamed.json()["position"], "parent_id": None}
    out = await writer.patch(added["address"], json=taken_out)
    assert out.json()["data"] == {**added["data"], "title": "Aldric"}


async def test_a_parent_that_was_taken_away_since_is_shown_as_null(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    mill, inn = (str(write_down(notebook, campaign_id, title)) for title in ("Mill", "Inn"))
    first = {"based_on": added["position"], "parent_id": mill}
    now = (await writer.patch(added["address"], json=first)).json()
    await writer.patch(added["address"], json={"based_on": now["position"], "parent_id": None})

    refused = await writer.patch(added["address"], json={**first, "parent_id": inn})

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"parent_id": None}


async def test_an_entity_is_not_put_below_one_the_campaign_does_not_have(
    notebook: Database, writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    elsewhere = add_entity_in(notebook, add_another_campaign(notebook, 1))

    # One answer, which does not say whether another campaign has it.
    for parent_id in (elsewhere, uuid7()):
        response = await writer.patch(
            added["address"], json={"based_on": added["position"], "parent_id": str(parent_id)}
        )
        assert response.status_code == 404
        assert response.json() == {
            "type": "about:blank",
            "title": "Not Found",
            "status": 404,
            "detail": NO_SUCH_PARENT,
        }


async def test_a_parent_that_a_rule_forbids_is_refused_with_that_rule(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, added: dict[str, Any]
) -> None:
    in_places = str(write_down(notebook, campaign_id, "The Old Mill", place=2))

    for parent_id, rule in (
        (in_places, "parent-in-another-list"),
        (added["data"]["id"], "parent-in-a-cycle"),
    ):
        refused = await writer.patch(
            added["address"], json={"based_on": added["position"], "parent_id": parent_id}
        )
        assert refused.status_code == 409
        assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert refused.json() == {
            "type": NOT_POSSIBLE,
            "title": "A rule of the notebook does not allow it",
            "status": 409,
            "rule": rule,
        }
    assert (await writer.get(added["address"])).json()["data"] == added["data"]
