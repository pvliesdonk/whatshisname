# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What the database holds of a campaign's lists, adding one and correcting one.

The lists a campaign begins with are in ``test_campaigns.py``.
"""

from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import replace
from typing import TYPE_CHECKING, Any
from uuid import uuid7

import pytest

from tests.support.campaigns import add_another_campaign, add_campaign_with_lists, add_entity_in
from tests.support.database import a_request, rows
from whatshisname.storage.changes import RequestIdReusedError, SentRequest, record_change
from whatshisname.storage.engines import open_database
from whatshisname.storage.entities import (
    ChangedSinceError,
    NewEntity,
    NoSuchListError,
    add_entity,
)
from whatshisname.storage.lists import (
    LastListInUseError,
    ListCorrection,
    ListNameTakenError,
    NewList,
    NoSuchPlaceError,
    add_list,
    correct_list,
    find_list_added_by,
    find_lists,
)
from whatshisname.storage.members import NewMember, add_member
from whatshisname.storage.reading import read_notebook, read_position
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.tables import (
    CHANGE,
    ENTITY,
    ENTITY_VERSION,
    LIST,
    LIST_VERSION,
)
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path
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
    return add_campaign_with_lists(database)


def names_in_order(database: Database, campaign_id: UUID) -> list[tuple[int, str]]:
    """The place and the name of each list, in the campaign's order."""
    with database.reader.connect() as connection:
        return [(each["place"], each["name"]) for each in find_lists(connection, campaign_id)]


def archive_the_last_two(database: Database, campaign_id: UUID) -> None:
    """Archive Lore & rumours and Loot past the correction, at the places they have."""
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        for each in rows(database, LIST):
            if each["name"] in {"Lore & rumours", "Loot"}:
                write.change(LIST, {"id": each["id"], "archived": 1})


def test_lists_from_before_nesting_have_it_off_in_every_version(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0013")
    campaign_id, list_id = uuid7(), uuid7()
    with closing(sqlite3.connect(path)) as older, older:
        older.execute("INSERT INTO campaign VALUES (?, 'Salt', 0, 1)", (campaign_id.bytes,))
        older.execute(
            "INSERT INTO change (number, campaign_id, moment)"
            " VALUES (1, ?1, '2026-12-23T20:14:07.312Z'), (2, ?1, '2026-12-23T20:15:07.312Z')",
            (campaign_id.bytes,),
        )
        places = (list_id.bytes, campaign_id.bytes, "Places", 1, 1, 0)
        older.execute("INSERT INTO list VALUES (?, ?, ?, ?, ?, ?)", places)
        for number in (1, 2):
            older.execute(
                "INSERT INTO list_version VALUES (?, ?, ?, ?, ?, ?, ?, 0)", (*places, number)
            )

    apply_revisions(path)

    with closing(open_database(path)) as database:
        for table, count in ((LIST, 1), (LIST_VERSION, 2)):
            found = [
                (each["id"], each["name"], each["has_nesting"]) for each in rows(database, table)
            ]
            assert found == [(list_id, "Places", 0)] * count


@pytest.mark.parametrize(("has_checkbox", "has_nesting"), [(True, False), (False, True)])
def test_a_list_is_added_after_the_others_as_one_change_of_the_users(
    database: Database, campaign_id: UUID, anna: UUID, *, has_checkbox: bool, has_nesting: bool
) -> None:
    before = rows(database, LIST_VERSION)

    new = NewList(campaign_id, " Ships ", has_checkbox, has_nesting)
    added = add_list(database, new, user_id=anna, request=a_request())

    ships = {
        "id": added.list_id,
        "campaign_id": campaign_id,
        "name": " Ships ",
        "place": 6,
        "has_checkbox": int(has_checkbox),
        "has_nesting": int(has_nesting),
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
        NewList(campaign_id, "Ships", has_checkbox=False, has_nesting=False),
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
    all_archived = add_another_campaign(database, 1, 2, lists_archived=1)
    without_lists = add_another_campaign(database)

    for campaign_id in (all_archived, without_lists):
        add_list(
            database,
            NewList(campaign_id, "Ships", has_checkbox=False, has_nesting=False),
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
            database,
            NewList(campaign_id, name, has_checkbox=False, has_nesting=False),
            user_id=anna,
            request=request,
        )

    [quests] = [each for each in rows(database, LIST) if each["name"] == "Quests"]
    assert dict(refused.value.list_in_use) == quests
    with database.reader.connect() as connection:
        assert refused.value.position == read_position(connection)
    assert rows(database, CHANGE) == before
    # The request was not saved, so it can be sent with another name.
    ships = NewList(campaign_id, "Ships", has_checkbox=False, has_nesting=False)
    assert not add_list(database, ships, user_id=anna, request=request).already_saved


def test_the_name_of_an_archived_list_or_of_one_elsewhere_is_free(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    another = add_another_campaign(database)

    for where, name in ((campaign_id, "Loot"), (another, "Quests")):
        add_list(
            database,
            NewList(where, name, has_checkbox=True, has_nesting=False),
            user_id=anna,
            request=a_request(),
        )

    names = [name for _, name in names_in_order(database, campaign_id)]
    assert names.count("Loot") == 2
    assert names_in_order(database, another) == [(1, "Quests")]


def test_a_repeat_finds_the_list_also_when_others_made_room_for_it(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    ships, request = (
        NewList(campaign_id, "Ships", has_checkbox=False, has_nesting=False),
        a_request(),
    )
    first = add_list(database, ships, user_id=anna, request=request)
    before = rows(database, CHANGE)

    again = add_list(database, ships, user_id=anna, request=request)

    assert (again.list_id, again.already_saved) == (first.list_id, True)
    assert rows(database, CHANGE) == before
    with pytest.raises(RequestIdReusedError) as refused:
        add_list(
            database,
            NewList(campaign_id, "Boats", has_checkbox=False, has_nesting=False),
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


def list_named(database: Database, name: str) -> dict[str, Any]:
    """The one list of this name, as it is now."""
    [found] = [each for each in rows(database, LIST) if each["name"] == name]
    return found


def read_now(database: Database, called: str, **fields: object) -> ListCorrection:
    """A correction of the list that is called this by someone who has read what is there now."""
    of = list_named(database, called)
    named: Any = fields
    with read_notebook(database) as reading:
        return ListCorrection(of["campaign_id"], of["id"], named, reading.position)


@pytest.fixture
def renaming(database: Database, campaign_id: UUID) -> ListCorrection:
    """Quests gets another name; nothing of it is saved yet."""
    correction = read_now(database, "Quests", name=" Errands ")
    assert correction.campaign_id == campaign_id
    return correction


def test_a_correction_changes_only_the_field_it_names_as_one_change(
    database: Database, renaming: ListCorrection, anna: UUID
) -> None:
    quests = list_named(database, "Quests")
    before = len(rows(database, CHANGE))

    correct_list(database, renaming, user_id=anna)
    correct_list(database, replace(renaming, fields={"has_checkbox": False}), user_id=anna)

    changes = rows(database, CHANGE)[before:]
    assert [(each["campaign_id"], each["user_id"]) for each in changes] == [
        (renaming.campaign_id, anna)
    ] * 2
    # From one read: the two do not meet.
    renamed, unchecked = changes
    after = {**quests, "name": " Errands "}
    assert [
        each
        for each in rows(database, LIST_VERSION)
        if each["change_number"] in {renamed["number"], unchecked["number"]}
    ] == [
        {**after, "change_number": renamed["number"], "removed": 0},
        {**after, "has_checkbox": 0, "change_number": unchecked["number"], "removed": 0},
    ]


@pytest.mark.parametrize("setting", ["has_checkbox", "has_nesting"])
def test_a_setting_that_goes_and_comes_back_leaves_the_entities_as_they_were(
    database: Database, campaign_id: UUID, anna: UUID, setting: str
) -> None:
    mill, cellar = (add_entity_in(database, campaign_id) for _ in range(2))
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": cellar, "parent_id": mill})
    [of] = [each["list_id"] for each in rows(database, ENTITY) if each["id"] == mill]
    assert of == list_named(database, "Quests")["id"]
    before = rows(database, ENTITY), rows(database, ENTITY_VERSION)

    for is_on in (True, False, True):
        correct_list(database, read_now(database, "Quests", **{setting: is_on}), user_id=anna)
        assert list_named(database, "Quests")[setting] == int(is_on)
        assert (rows(database, ENTITY), rows(database, ENTITY_VERSION)) == before


def test_a_correction_that_arrives_twice_succeeds_and_changes_nothing(
    database: Database, renaming: ListCorrection, anna: UUID
) -> None:
    correct_list(database, renaming, user_id=anna)
    before = rows(database, CHANGE)

    correct_list(database, renaming, user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_field_changed_since_is_refused_with_its_value_now_before_a_name_that_is_taken(
    database: Database, renaming: ListCorrection, anna: UUID
) -> None:
    correct_list(database, renaming, user_id=anna)
    before = rows(database, CHANGE)

    both = replace(renaming, fields={"name": "Places", "has_checkbox": False})
    with pytest.raises(ChangedSinceError) as refused:
        correct_list(database, both, user_id=anna)

    assert refused.value.present == {"name": " Errands "}
    assert rows(database, CHANGE) == before


def test_the_name_of_another_list_in_use_is_refused_with_that_list_and_nothing_is_saved(
    database: Database, renaming: ListCorrection, anna: UUID
) -> None:
    before = rows(database, CHANGE)

    both = replace(renaming, fields={"name": " pLACES", "has_checkbox": False})
    with pytest.raises(ListNameTakenError) as refused:
        correct_list(database, both, user_id=anna)

    assert dict(refused.value.list_in_use) == list_named(database, "Places")
    with database.reader.connect() as connection:
        assert refused.value.position == read_position(connection)
    assert rows(database, CHANGE) == before


def test_its_own_name_in_other_capitals_and_that_of_an_archived_list_are_free(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)

    for called, name in (("Quests", "QUESTS "), ("Places", "loot")):
        correct_list(database, read_now(database, called, name=name), user_id=anna)

    names = [name for _, name in names_in_order(database, campaign_id)]
    assert names == ["QUESTS ", "loot", "People & things", "Lore & rumours", "Loot"]


def test_an_archived_list_is_corrected_like_any_other_and_may_have_a_name_in_use(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    loot = list_named(database, "Loot")

    correct_list(
        database, read_now(database, "Loot", name="Quests", has_checkbox=False), user_id=anna
    )

    [now] = [each for each in rows(database, LIST) if each["id"] == loot["id"]]
    assert now == {**loot, "name": "Quests", "has_checkbox": 0}


def test_a_list_that_made_room_for_another_since_can_still_be_renamed(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    renaming = read_now(database, "Loot", name="Treasure")
    ships = NewList(campaign_id, "Ships", has_checkbox=False, has_nesting=False)
    add_list(database, ships, user_id=anna, request=a_request())

    correct_list(database, renaming, user_id=anna)

    assert names_in_order(database, campaign_id)[-1] == (6, "Treasure")


def order_of(database: Database, campaign_id: UUID) -> list[str]:
    """The names in the campaign's order, whose places have to run from 1 without a gap."""
    found = names_in_order(database, campaign_id)
    assert [place for place, _ in found] == list(range(1, len(found) + 1))
    return [name for _, name in found]


@pytest.mark.parametrize(
    ("called", "after"),
    [
        (
            "Places",
            ["Quests", "People & things", "Lore & rumours", "Places", "Loot"],
        ),
        (
            "Lore & rumours",
            ["Quests", "Lore & rumours", "Places", "People & things", "Loot"],
        ),
        ("Loot", ["Loot", "Quests", "Places", "People & things", "Lore & rumours"]),
        ("Quests", ["Places", "People & things", "Lore & rumours", "Loot", "Quests"]),
    ],
    ids=["down", "up", "to the first place", "to the last place"],
)
def test_a_move_takes_the_lists_between_along_in_one_change(
    database: Database, campaign_id: UUID, anna: UUID, called: str, after: list[str]
) -> None:
    before = names_in_order(database, campaign_id)
    changes = len(rows(database, CHANGE))
    place = after.index(called) + 1

    correct_list(database, read_now(database, called, place=place), user_id=anna)

    assert order_of(database, campaign_id) == after
    [change] = rows(database, CHANGE)[changes:]
    touched = {
        (each["place"], each["name"])
        for each in rows(database, LIST_VERSION)
        if each["change_number"] == change["number"]
    }
    assert touched == set(names_in_order(database, campaign_id)) - set(before)


def test_a_move_of_a_list_that_has_shifted_since_is_refused_and_of_another_is_not(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    # All three from one read.
    first = read_now(database, "Quests", place=3)
    shifted = read_now(database, "Places", place=4)
    not_shifted = read_now(database, "Loot", place=2)
    correct_list(database, first, user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(ChangedSinceError) as refused:
        correct_list(database, shifted, user_id=anna)

    assert refused.value.present == {"place": 1}
    assert rows(database, CHANGE) == before
    correct_list(database, not_shifted, user_id=anna)
    # At the place asked for, though other lists stand around it than its user saw.
    assert order_of(database, campaign_id) == [
        "Places",
        "Loot",
        "People & things",
        "Quests",
        "Lore & rumours",
    ]


def test_a_list_that_shifted_to_the_place_asked_for_is_left_there(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    to_the_first = read_now(database, "Places", place=1)
    correct_list(database, read_now(database, "Quests", place=3), user_id=anna)
    before = rows(database, CHANGE)

    correct_list(database, to_the_first, user_id=anna)

    assert order_of(database, campaign_id)[0] == "Places"
    assert rows(database, CHANGE) == before


def test_a_move_and_a_new_name_are_one_change_and_one_version_of_the_list(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    quests = list_named(database, "Quests")

    correct_list(database, read_now(database, "Quests", place=2, name="Errands"), user_id=anna)

    assert order_of(database, campaign_id)[:2] == ["Places", "Errands"]
    number = rows(database, CHANGE)[-1]["number"]
    of_quests = [each for each in rows(database, LIST_VERSION) if each["id"] == quests["id"]]
    assert of_quests[1:] == [
        {**quests, "place": 2, "name": "Errands", "change_number": number, "removed": 0}
    ]


@pytest.mark.parametrize(
    ("fields", "refusal"),
    [
        ({"place": 2, "name": "Loot"}, ListNameTakenError),
        ({"place": 6, "name": "Errands"}, NoSuchPlaceError),
        ({"place": 6, "name": "Loot"}, NoSuchPlaceError),
    ],
    ids=["a name that is taken", "a place that is not there", "both"],
)
def test_a_move_and_a_new_name_are_both_refused_for_either(
    database: Database,
    campaign_id: UUID,
    anna: UUID,
    fields: dict[str, Any],
    refusal: type[Exception],
) -> None:
    before = names_in_order(database, campaign_id), rows(database, CHANGE)

    with pytest.raises(refusal):
        correct_list(database, read_now(database, "Quests", **fields), user_id=anna)

    assert (names_in_order(database, campaign_id), rows(database, CHANGE)) == before


@pytest.mark.parametrize("place", [0, 4])
def test_a_place_that_no_list_in_use_has_is_refused(
    database: Database, campaign_id: UUID, anna: UUID, place: int
) -> None:
    # Three stay in use; the archived ones have places 4 and 5.
    archive_the_last_two(database, campaign_id)
    before = rows(database, CHANGE)

    with pytest.raises(NoSuchPlaceError):
        correct_list(database, read_now(database, "Quests", place=place), user_id=anna)

    assert rows(database, CHANGE) == before


@pytest.mark.parametrize("place", [1, 4])
def test_an_archived_list_is_given_no_other_place(
    database: Database, campaign_id: UUID, anna: UUID, place: int
) -> None:
    archive_the_last_two(database, campaign_id)
    before = rows(database, CHANGE)

    with pytest.raises(NoSuchPlaceError):
        correct_list(database, read_now(database, "Loot", place=place), user_id=anna)

    assert rows(database, CHANGE) == before


@pytest.mark.usefixtures("campaign_id")
def test_a_repeated_move_to_the_last_place_changes_nothing_when_the_list_was_archived_since(
    database: Database, anna: UUID
) -> None:
    correct_list(database, read_now(database, "Loot", archived=True), user_id=anna)
    to_the_last = read_now(database, "Quests", place=4)
    correct_list(database, to_the_last, user_id=anna)
    correct_list(database, read_now(database, "Quests", archived=True), user_id=anna)
    before = rows(database, CHANGE)

    correct_list(database, to_the_last, user_id=anna)

    assert rows(database, CHANGE) == before


def test_whoever_read_before_the_list_shifted_is_told_that_and_not_that_the_place_is_gone(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    to_the_last = read_now(database, "Quests", place=5)
    correct_list(database, read_now(database, "Quests", place=2), user_id=anna)
    archive_the_last_two(database, campaign_id)

    with pytest.raises(ChangedSinceError) as refused:
        correct_list(database, to_the_last, user_id=anna)

    assert refused.value.present == {"place": 2}


@pytest.mark.usefixtures("campaign_id")
def test_a_place_that_went_with_another_list_is_refused_to_a_list_that_did_not_shift(
    database: Database, anna: UUID
) -> None:
    to_the_last = read_now(database, "Quests", place=5)
    correct_list(database, read_now(database, "Loot", archived=True), user_id=anna)

    with pytest.raises(NoSuchPlaceError):
        correct_list(database, to_the_last, user_id=anna)


def test_a_move_leaves_the_places_from_1_without_a_gap_whatever_they_were(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    # An archived list among those in use, a gap, and two at one place: nothing makes these.
    stored = {"Quests": 1, "Loot": 2, "Places": 4, "People & things": 4, "Lore & rumours": 9}
    archive_the_last_two(database, campaign_id)
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        for name, place in stored.items():
            write.change(LIST, {"id": list_named(database, name)["id"], "place": place})

    correct_list(database, read_now(database, "Quests", place=3), user_id=anna)

    assert order_of(database, campaign_id) == [
        "Places",
        "People & things",
        "Quests",
        "Loot",
        "Lore & rumours",
    ]


def test_there_is_nothing_to_correct_of_a_list_the_campaign_does_not_have(
    database: Database, renaming: ListCorrection, anna: UUID
) -> None:
    elsewhere = add_another_campaign(database, 1)
    before = rows(database, CHANGE)

    for wrong in (replace(renaming, list_id=uuid7()), replace(renaming, campaign_id=elsewhere)):
        with pytest.raises(NoSuchListError):
            correct_list(database, wrong, user_id=anna)

    assert rows(database, CHANGE) == before


def in_use(database: Database) -> list[str]:
    """The names of the lists in use, in the order of their places."""
    found = [each for each in rows(database, LIST) if not each["archived"]]
    return [each["name"] for each in sorted(found, key=lambda each: each["place"])]


def test_an_archived_list_goes_right_after_those_in_use_in_one_change(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    correct_list(database, read_now(database, "Loot", archived=True), user_id=anna)
    places = list_named(database, "Places")
    changes = len(rows(database, CHANGE))

    correct_list(database, read_now(database, "Places", archived=True), user_id=anna)

    assert in_use(database) == ["Quests", "People & things", "Lore & rumours"]
    assert order_of(database, campaign_id) == [*in_use(database), "Places", "Loot"]
    [change] = rows(database, CHANGE)[changes:]
    assert change["user_id"] == anna
    touched = [
        each for each in rows(database, LIST_VERSION) if each["change_number"] == change["number"]
    ]
    assert {each["name"] for each in touched} == {"Places", "People & things", "Lore & rumours"}
    assert list_named(database, "Places") == {**places, "place": 4, "archived": 1}


def test_archiving_a_list_and_bringing_it_back_leave_its_entities_as_they_were(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    add_entity_in(database, campaign_id)
    before = rows(database, ENTITY), rows(database, ENTITY_VERSION)
    assert before[0][0]["list_id"] == list_named(database, "Quests")["id"]

    for archived in (True, False):
        correct_list(database, read_now(database, "Quests", archived=archived), user_id=anna)
        assert (rows(database, ENTITY), rows(database, ENTITY_VERSION)) == before


@pytest.mark.parametrize(
    ("fields", "after"),
    [
        ({}, ["Quests", "Places", "People & things", "Loot"]),
        ({"place": 1}, ["Loot", "Quests", "Places", "People & things"]),
        ({"place": 4}, ["Quests", "Places", "People & things", "Loot"]),
    ],
    ids=["last by itself", "at the first place", "at the one after the last"],
)
def test_a_list_brought_back_stands_last_of_those_in_use_or_at_the_place_given(
    database: Database, campaign_id: UUID, anna: UUID, fields: dict[str, Any], after: list[str]
) -> None:
    archive_the_last_two(database, campaign_id)

    correct_list(database, read_now(database, "Loot", archived=False, **fields), user_id=anna)

    assert in_use(database) == after
    assert order_of(database, campaign_id) == [*after, "Lore & rumours"]


@pytest.mark.parametrize(
    ("called", "fields"),
    [
        # It has that place among the archived ones, and four are in use then.
        ("Loot", {"archived": False, "place": 5}),
        ("Quests", {"archived": True, "place": 1}),
    ],
    ids=["brought back at a place after the last", "archived with a place"],
)
def test_its_own_place_is_refused_to_a_list_that_cannot_keep_it(
    database: Database, campaign_id: UUID, anna: UUID, called: str, fields: dict[str, Any]
) -> None:
    archive_the_last_two(database, campaign_id)
    before = rows(database, CHANGE)

    with pytest.raises(NoSuchPlaceError):
        correct_list(database, read_now(database, called, **fields), user_id=anna)

    assert rows(database, CHANGE) == before


@pytest.mark.usefixtures("campaign_id")
def test_a_list_that_shifted_since_can_still_be_archived(database: Database, anna: UUID) -> None:
    archiving = read_now(database, "Quests", archived=True)
    correct_list(database, read_now(database, "Loot", place=1), user_id=anna)

    correct_list(database, archiving, user_id=anna)

    assert in_use(database) == ["Loot", "Places", "People & things", "Lore & rumours"]


def test_a_list_that_shifted_since_is_brought_back_without_a_place_and_not_with_one(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    archive_the_last_two(database, campaign_id)
    alone = read_now(database, "Lore & rumours", archived=False)
    at_a_place = replace(alone, fields={"archived": False, "place": 1})
    correct_list(database, read_now(database, "Loot", archived=False), user_id=anna)

    with pytest.raises(ChangedSinceError) as refused:
        correct_list(database, at_a_place, user_id=anna)
    correct_list(database, alone, user_id=anna)

    assert refused.value.present == {"place": 5}
    assert in_use(database)[-2:] == ["Loot", "Lore & rumours"]


@pytest.mark.parametrize("archived", [True, False], ids=["archived", "brought back"])
def test_archiving_or_bringing_back_that_arrives_twice_changes_nothing(
    database: Database, campaign_id: UUID, anna: UUID, *, archived: bool
) -> None:
    archive_the_last_two(database, campaign_id)
    called, place = ("Quests", {}) if archived else ("Loot", {"place": 2})
    correction = read_now(database, called, archived=archived, **place)
    correct_list(database, correction, user_id=anna)
    before = rows(database, CHANGE)

    correct_list(database, correction, user_id=anna)

    assert rows(database, CHANGE) == before


def test_the_last_list_in_use_is_not_archived(database: Database, anna: UUID) -> None:
    add_another_campaign(database, 1, 2)
    correct_list(database, read_now(database, "List 2", archived=True), user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(LastListInUseError):
        correct_list(
            database, read_now(database, "List 1", archived=True, name="Ships"), user_id=anna
        )

    assert rows(database, CHANGE) == before


@pytest.mark.parametrize(
    ("fields", "holder"),
    [
        ({}, "LOOT "),
        ({"name": "quests"}, "Quests"),
    ],
    ids=["its own", "a new one"],
)
def test_a_list_is_not_brought_back_with_a_name_that_is_taken(
    database: Database, campaign_id: UUID, anna: UUID, fields: dict[str, Any], holder: str
) -> None:
    correct_list(database, read_now(database, "Loot", archived=True), user_id=anna)
    correct_list(database, read_now(database, "Places", name="LOOT "), user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(ListNameTakenError) as refused:
        correct_list(database, read_now(database, "Loot", archived=False, **fields), user_id=anna)

    assert dict(refused.value.list_in_use) == list_named(database, holder)
    assert rows(database, CHANGE) == before
    # With a name of its own it comes back, in one change.
    treasure = read_now(database, "Loot", archived=False, name="Treasure")
    correct_list(database, treasure, user_id=anna)
    assert len(rows(database, CHANGE)) == len(before) + 1
    assert order_of(database, campaign_id)[-1] == "Treasure"


def test_a_list_is_archived_with_a_name_that_another_in_use_has(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    quests = list_named(database, "Quests")

    correct_list(database, read_now(database, "Quests", archived=True, name="Loot"), user_id=anna)

    assert order_of(database, campaign_id)[-1] == "Loot"
    [now] = [each for each in rows(database, LIST) if each["id"] == quests["id"]]
    assert (now["name"], now["archived"]) == ("Loot", 1)


@pytest.mark.usefixtures("campaign_id")
@pytest.mark.parametrize(
    "fields",
    [{"place": 9, "name": "Quests"}, {"name": "Quests"}],
    ids=["a place that is not there", "a name that is taken"],
)
def test_whoever_read_before_the_list_was_archived_is_told_that_first(
    database: Database, anna: UUID, fields: dict[str, Any]
) -> None:
    bringing_back = read_now(database, "Loot", archived=False, **fields)
    correct_list(database, read_now(database, "Loot", archived=True), user_id=anna)

    with pytest.raises(ChangedSinceError) as refused:
        correct_list(database, bringing_back, user_id=anna)

    assert refused.value.present == {"archived": 1}
