# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that give a campaign's history.

Which changes a part of it has, whole and in which order, is in
``tests/storage/test_history.py``; that an unknown campaign is a 404 on every
route, in ``test_who_may_ask.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any, get_args
from uuid import UUID, uuid7

import pytest

from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import add_another_campaign, add_entry, add_member, add_session, let_in
from tests.support.database import rows
from whatshisname.api.changes import CHANGES_ON_A_PAGE
from whatshisname.api.entities import NO_SUCH_ENTITY
from whatshisname.api.problems import INVALID_REQUEST, POSITION_UNKNOWN, PROBLEM_MEDIA_TYPE
from whatshisname.api.reads import position_text
from whatshisname.api.schemas import Thing
from whatshisname.storage.changes import SentRequest, record_change
from whatshisname.storage.history import VERSIONS_IN_A_CAMPAIGN
from whatshisname.storage.reading import Position, read_notebook
from whatshisname.storage.tables import CHANGE, ENTITY, LIST
from whatshisname.storage.users import find_or_add_user
from whatshisname.storage.values import moment_text

if TYPE_CHECKING:
    import httpx2

    from whatshisname.storage.engines import Database

ISSUER = "https://login.example.org"


@pytest.fixture
def anna(notebook: Database, campaign_id: UUID) -> UUID:
    """A user with a member in the campaign."""
    user_id = find_or_add_user(notebook, issuer=ISSUER, subject="anna-at-the-login")
    add_member(notebook, campaign_id, name="Anna", user_id=user_id, archived=0)
    return user_id


@pytest.fixture
def stranger(notebook: Database, campaign_id: UUID, anna: UUID) -> UUID:
    """The hooded stranger, whom Anna added on a request."""
    entity_id = uuid7()
    quests = next(each["id"] for each in rows(notebook, LIST) if each["name"] == "Quests")
    with record_change(
        notebook,
        user_id=anna,
        campaign_id=campaign_id,
        request=SentRequest(uuid7(), bytes(32)),
    ) as write:
        write.add(
            ENTITY,
            {
                "id": entity_id,
                "campaign_id": campaign_id,
                "list_id": quests,
                "title": "The hooded stranger",
                "summary": "",
                "parent_id": None,
                "deleted": 0,
            },
        )
    return entity_id


def rename(database: Database, campaign_id: UUID, entity_id: UUID, *titles: str) -> None:
    """Give an entity each of these titles, one change after another."""
    for title in titles:
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            write.change(ENTITY, {"id": entity_id, "title": title})


def position_now(database: Database) -> Position:
    """The position of a read made now."""
    with read_notebook(database) as reading:
        return reading.position


def titles(answer: dict[str, Any]) -> list[str]:
    """The title each change on a page left, of changes that touched one entity."""
    return [change["things"][0]["value"]["title"] for change in answer["data"]]


@pytest.mark.small
def test_the_history_shows_every_kind_of_thing_with_all_that_is_recorded_of_it() -> None:
    # A new table, or a new column, needs its place in Thing.
    models = [each.model_fields for each in get_args(get_args(Thing)[0])]
    shown = {
        kind: set(fields["value"].annotation.model_fields)
        for fields in models
        for kind in get_args(fields["kind"].annotation)
    }
    which_version = {"id", "campaign_id", "change_number", "removed"}
    assert shown == {
        kind: set(table.c.keys()) - which_version for kind, table in VERSIONS_IN_A_CAMPAIGN.items()
    }


@pytest.mark.medium
@pytest.mark.anyio
async def test_a_change_says_who_made_it_when_and_what_it_left(
    notebook: Database,
    reader: httpx2.AsyncClient,
    campaign_id: UUID,
    anna: UUID,
    stranger: UUID,
) -> None:
    response = await reader.get(f"/api/campaigns/{campaign_id}/changes")

    assert response.status_code == 200
    now, recorded = position_now(notebook), rows(notebook, CHANGE)
    assert set(response.json()) == {"position", "data", "next"}
    assert (response.json()["position"], response.json()["next"]) == (position_text(now), None)
    added, _anna, _alice, making = response.json()["data"]
    [entity] = rows(notebook, ENTITY)
    # Nothing of the request that added it, whatever a client may expect.
    assert added == {
        "position": position_text(Position(now.generation, recorded[-1]["number"])),
        "moment": moment_text(recorded[-1]["moment"]),
        "made_by": {"user_id": str(anna), "name": "Anna"},
        "things": [
            {
                "kind": "entity",
                "id": str(stranger),
                "removed": False,
                "changed": ["list_id", "title", "summary", "parent_id", "deleted"],
                "value": {
                    "list_id": str(entity["list_id"]),
                    "title": "The hooded stranger",
                    "summary": "",
                    "parent_id": None,
                    "deleted": False,
                },
            }
        ],
    }
    assert making["made_by"] is None
    assert [each["kind"] for each in making["things"]] == ["campaign"] + ["list"] * 5
    assert making["things"][1]["value"] == {
        "name": "Quests",
        "place": 1,
        "has_checkbox": True,
        "has_nesting": False,
        "archived": False,
    }
    assert ISSUER not in response.text
    assert "anna-at-the-login" not in response.text


@pytest.mark.medium
@pytest.mark.anyio
async def test_a_session_has_its_date_and_no_number(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 3))

    response = await reader.get(f"/api/campaigns/{campaign_id}/changes")

    # A session added before it later would make a number untrue.
    assert response.json()["data"][0]["things"] == [
        {
            "kind": "session",
            "id": str(session_id),
            "removed": False,
            "changed": ["date", "title", "place"],
            "value": {"date": "2026-12-03", "title": None, "place": 1},
        }
    ]


@pytest.mark.medium
@pytest.mark.anyio
async def test_an_entry_has_its_entity_its_session_and_its_whole_text(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID, stranger: UUID
) -> None:
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 3))
    entry_id = add_entry(
        notebook, campaign_id, entity_id=stranger, session_id=session_id, text="Asked for Aldric."
    )

    response = await reader.get(f"/api/campaigns/{campaign_id}/changes")

    assert response.json()["data"][0]["things"] == [
        {
            "kind": "entry",
            "id": str(entry_id),
            "removed": False,
            "changed": ["entity_id", "session_id", "text"],
            "value": {
                "entity_id": str(stranger),
                "session_id": str(session_id),
                "text": "Asked for Aldric.",
            },
        }
    ]


@pytest.mark.medium
@pytest.mark.anyio
async def test_a_moment_has_one_form_on_a_whole_second_too(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID, stranger: UUID
) -> None:
    clock = FakeWallClock()
    with record_change(notebook, user_id=None, campaign_id=campaign_id, clock=clock) as write:
        write.change(ENTITY, {"id": stranger, "title": "Aldric"})

    response = await reader.get(f"/api/campaigns/{campaign_id}/changes")

    assert response.json()["data"][0]["moment"] == "2026-12-23T20:14:07.000Z"


@pytest.mark.medium
@pytest.mark.anyio
async def test_the_pages_go_back_to_the_first_change(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID, stranger: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/entities/{stranger}/changes"
    names = [str(number) for number in range(CHANGES_ON_A_PAGE)]
    rename(notebook, campaign_id, stranger, *names)

    first = (await reader.get(address)).json()
    rename(notebook, campaign_id, stranger, "Meanwhile")
    last = (await reader.get(address, params={"cursor": first["next"]})).json()

    assert titles(first) == names[::-1]
    assert (titles(last), last["next"]) == (["The hooded stranger"], None)
    assert last["position"] != first["position"]


@pytest.mark.medium
@pytest.mark.anyio
async def test_what_came_after_a_read_is_given_oldest_first_and_only_that(
    notebook: Database, reader: httpx2.AsyncClient, campaign_id: UUID, stranger: UUID
) -> None:
    address = f"/api/campaigns/{campaign_id}/changes"
    # The position of a read of something else.
    read = (await reader.get(f"/api/campaigns/{campaign_id}/lists")).json()
    names = [str(number) for number in range(CHANGES_ON_A_PAGE + 1)]
    rename(notebook, campaign_id, stranger, *names)
    add_another_campaign(notebook, 1)
    find_or_add_user(notebook, issuer=ISSUER, subject="bram")

    first = (await reader.get(address, params={"after": read["position"]})).json()
    last = (await reader.get(address, params={"cursor": first["next"]})).json()
    nothing = (await reader.get(address, params={"after": last["position"]})).json()

    assert titles(first) + titles(last) == names
    assert last["next"] is None
    assert nothing == {"position": last["position"], "data": [], "next": None}


@pytest.mark.medium
@pytest.mark.anyio
@pytest.mark.parametrize("asked", ["after", "cursor"])
@pytest.mark.parametrize("unknown", ["another generation", "never handed out", "no position"])
async def test_an_unknown_position_is_gone(
    notebook: Database,
    reader: httpx2.AsyncClient,
    campaign_id: UUID,
    asked: str,
    unknown: str,
) -> None:
    now = position_now(notebook)
    text = {
        # As after a restore, for the cursor of a reading that was under way.
        "another generation": position_text(Position(bytes(16), now.number)),
        "never handed out": position_text(Position(now.generation, now.number + 1)),
        "no position": "x",
    }[unknown]
    way = {"after": "", "cursor": "a"}[asked]

    response = await reader.get(f"/api/campaigns/{campaign_id}/changes", params={asked: way + text})

    assert response.status_code == 410
    assert response.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert response.json() == {
        "type": POSITION_UNKNOWN,
        "title": "The position is not known here; read afresh",
        "status": 410,
    }


@pytest.mark.medium
@pytest.mark.anyio
async def test_a_position_is_no_cursor(reader: httpx2.AsyncClient, campaign_id: UUID) -> None:
    # A generation that makes its text begin with neither letter of a cursor.
    position = position_text(Position(bytes(16), 1))
    response = await reader.get(
        f"/api/campaigns/{campaign_id}/changes", params={"cursor": position}
    )
    assert response.json()["type"] == POSITION_UNKNOWN


@pytest.mark.medium
@pytest.mark.anyio
@pytest.mark.parametrize(
    ("asked", "place"),
    [
        ({"after": "x", "cursor": "x"}, "after"),
        ({"after": "no position"}, "after"),
        ({"cursor": ""}, "cursor"),
    ],
    ids=["both", "a space", "nothing"],
)
async def test_what_is_no_question_is_refused(
    reader: httpx2.AsyncClient, campaign_id: UUID, asked: dict[str, str], place: str
) -> None:
    response = await reader.get(f"/api/campaigns/{campaign_id}/changes", params=asked)
    assert response.json()["type"] == INVALID_REQUEST
    assert [mistake["place"] for mistake in response.json()["errors"]] == [["query", place]]


@pytest.mark.medium
@pytest.mark.anyio
async def test_an_entity_has_its_history_in_its_own_campaign_only(
    notebook: Database, notebook_client: httpx2.AsyncClient, stranger: UUID
) -> None:
    another = add_another_campaign(notebook)
    let_in(notebook, another)
    response = await notebook_client.get(f"/api/campaigns/{another}/entities/{stranger}/changes")
    assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_ENTITY)
