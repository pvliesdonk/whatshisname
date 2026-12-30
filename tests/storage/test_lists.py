# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What the database holds of a campaign's lists, and adding one.

The lists a campaign begins with are in ``test_campaigns.py``.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from tests.support.campaigns import add_another_campaign
from tests.support.database import a_request, rows
from whatshisname.storage.campaigns import make_first_campaign
from whatshisname.storage.changes import RequestIdReusedError, SentRequest, record_change
from whatshisname.storage.entities import NewEntity, add_entity
from whatshisname.storage.lists import (
    ListNameTakenError,
    NewList,
    add_list,
    find_list_added_by,
    find_lists,
)
from whatshisname.storage.members import NewMember, add_member
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import CAMPAIGN, CHANGE, LIST, LIST_VERSION
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium


@pytest.fixture
def anna(database: Database) -> UUID:
    """The user who adds."""
    return find_or_add_user(database, issuer="https://login.example.org", subject="a")


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """The one campaign, with its five lists in use."""
    make_first_campaign(database, "The Salt Road")
    found: UUID = rows(database, CAMPAIGN)[0]["id"]
    return found


def names_in_order(database: Database, campaign_id: UUID) -> list[tuple[int, str]]:
    """The place and the name of each list, in the campaign's order."""
    with database.reader.connect() as connection:
        return [(each["place"], each["name"]) for each in find_lists(connection, campaign_id)]


def archive_the_last_two(database: Database, campaign_id: UUID) -> None:
    """Archive Lore & rumours and Loot, which nothing in the notebook does yet."""
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        for each in rows(database, LIST):
            if each["name"] in {"Lore & rumours", "Loot"}:
                write.change(LIST, {"id": each["id"], "archived": 1})


@pytest.mark.parametrize("has_checkbox", [True, False])
def test_a_list_is_added_after_the_others_as_one_change_of_the_users(
    database: Database, campaign_id: UUID, anna: UUID, *, has_checkbox: bool
) -> None:
    before = rows(database, LIST_VERSION)

    added = add_list(
        database, NewList(campaign_id, " Ships ", has_checkbox), user_id=anna, request=a_request()
    )

    ships = {
        "id": added.list_id,
        "campaign_id": campaign_id,
        "name": " Ships ",
        "place": 6,
        "has_checkbox": int(has_checkbox),
        "archived": 0,
    }
    assert not added.already_saved
    assert [each for each in rows(database, LIST) if each["id"] == added.list_id] == [ships]
    change = rows(database, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (campaign_id, anna)
    [version] = [each for each in rows(database, LIST_VERSION) if each not in before]
    assert version == {**ships, "change_number": change["number"], "removed": 0}


def test_it_stands_before_the_archived_lists_which_make_room_in_the_same_change(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)

    add_list(
        database,
        NewList(campaign_id, "Ships", has_checkbox=False),
        user_id=anna,
        request=a_request(),
    )

    assert names_in_order(database, campaign_id) == [
        (1, "Quests"),
        (2, "Places"),
        (3, "People & things"),
        (4, "Ships"),
        (5, "Lore & rumours"),
        (6, "Loot"),
    ]
    number = rows(database, CHANGE)[-1]["number"]
    moved = [each for each in rows(database, LIST_VERSION) if each["change_number"] == number]
    assert {each["name"] for each in moved} == {"Ships", "Lore & rumours", "Loot"}


def test_the_first_list_in_use_stands_first(database: Database, anna: UUID) -> None:
    all_archived = add_another_campaign(database, 1, 2)
    without_lists = add_another_campaign(database)

    for campaign_id in (all_archived, without_lists):
        add_list(
            database,
            NewList(campaign_id, "Ships", has_checkbox=False),
            user_id=anna,
            request=a_request(),
        )

    assert names_in_order(database, all_archived) == [(1, "Ships"), (2, "List 1"), (3, "List 2")]
    assert names_in_order(database, without_lists) == [(1, "Ships")]


@pytest.mark.parametrize("name", ["Quests", " qUESTS\t"])
def test_a_name_of_a_list_in_use_is_refused_with_that_list(
    database: Database, campaign_id: UUID, anna: UUID, name: str
) -> None:
    before = rows(database, CHANGE)
    request = a_request()

    with pytest.raises(ListNameTakenError) as refused:
        add_list(
            database, NewList(campaign_id, name, has_checkbox=False), user_id=anna, request=request
        )

    [quests] = [each for each in rows(database, LIST) if each["name"] == "Quests"]
    assert dict(refused.value.list_in_use) == quests
    with database.reader.connect() as connection:
        assert refused.value.position == read_position(connection)
    assert rows(database, CHANGE) == before
    # The request was not saved, so it can be sent with another name.
    ships = NewList(campaign_id, "Ships", has_checkbox=False)
    assert not add_list(database, ships, user_id=anna, request=request).already_saved


def test_the_name_of_an_archived_list_or_of_one_elsewhere_is_free(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    another = add_another_campaign(database)

    for where, name in ((campaign_id, "Loot"), (another, "Quests")):
        add_list(
            database, NewList(where, name, has_checkbox=True), user_id=anna, request=a_request()
        )

    names = [name for _, name in names_in_order(database, campaign_id)]
    assert names.count("Loot") == 2
    assert names_in_order(database, another) == [(1, "Quests")]


def test_a_repeat_finds_the_list_also_when_others_made_room_for_it(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    ships, request = NewList(campaign_id, "Ships", has_checkbox=False), a_request()
    first = add_list(database, ships, user_id=anna, request=request)
    before = rows(database, CHANGE)

    again = add_list(database, ships, user_id=anna, request=request)

    assert (again.list_id, again.already_saved) == (first.list_id, True)
    assert rows(database, CHANGE) == before
    with pytest.raises(RequestIdReusedError) as refused:
        add_list(
            database,
            NewList(campaign_id, "Boats", has_checkbox=False),
            user_id=anna,
            request=SentRequest(request.request_id, b"b" * 32),
        )
    with database.reader.connect() as connection:
        found = find_list_added_by(connection, refused.value.number)
    assert found is not None
    assert found["id"] == first.list_id


def test_what_a_request_added_is_no_list_when_it_is_something_else(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    add_member(database, NewMember(campaign_id, "Joost"), user_id=anna, request=a_request())
    mill = NewEntity(campaign_id, rows(database, LIST)[0]["id"], "The Old Mill", "")
    add_entity(database, mill, user_id=anna, request=a_request())

    with database.reader.connect() as connection:
        for change in rows(database, CHANGE)[-2:]:
            assert find_list_added_by(connection, change["number"]) is None
