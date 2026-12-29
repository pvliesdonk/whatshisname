# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of reading a campaign's history.

What a change records is in ``test_changes.py``; which fields were changed
since a position, in ``test_entities.py``.
"""

from __future__ import annotations

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, add_entry, add_member, add_session
from tests.support.database import rows, statements
from whatshisname.storage.campaigns import make_first_campaign
from whatshisname.storage.changes import record_change
from whatshisname.storage.history import Change, Stretch, read_changes
from whatshisname.storage.tables import CAMPAIGN, CHANGE, ENTITY, ENTRY, LIST, MEMBER
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium

ISSUER = "https://login.example.org"

TONIGHT = date(2026, 12, 23)

ENTITY_FIELDS = ["list_id", "title", "summary", "parent_id", "deleted"]


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """The campaign The Salt Road, whose making is the first change."""
    make_first_campaign(database, "The Salt Road")
    [campaign] = rows(database, CAMPAIGN)
    found: UUID = campaign["id"]
    return found


@pytest.fixture
def anna(database: Database) -> UUID:
    """A user, whose first login is a change of the notebook's own history."""
    return find_or_add_user(database, issuer=ISSUER, subject="anna-at-the-login")


def write_down(database: Database, campaign_id: UUID, *titles: str) -> list[UUID]:
    """Add entities to the campaign's first list, all in one change."""
    lists = [each for each in rows(database, LIST) if each["campaign_id"] == campaign_id]
    added = []
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        for title in titles:
            added.append(uuid7())
            entity = {"id": added[-1], "campaign_id": campaign_id, "list_id": lists[0]["id"]}
            nothing_more = {"summary": "", "parent_id": None, "deleted": 0}
            write.add(ENTITY, {**entity, "title": title, **nothing_more})
    return added


def rename(database: Database, entity_id: UUID, title: str, by: UUID | None = None) -> None:
    """Give an entity another title."""
    [entity] = [each for each in rows(database, ENTITY) if each["id"] == entity_id]
    with record_change(database, user_id=by, campaign_id=entity["campaign_id"]) as write:
        write.change(ENTITY, {"id": entity_id, "title": title})


def read(database: Database, stretch: Stretch, at_most: int = 100) -> tuple[list[Change], bool]:
    """Read part of a history."""
    with database.reader.connect() as connection:
        changes, more = read_changes(connection, stretch, at_most=at_most)
    return list(changes), more


def titles(changes: list[Change]) -> list[Any]:
    """The titles of the entities each change left."""
    return [[each.fields["title"] for each in change.versions] for change in changes]


def test_the_first_change_holds_the_campaign_and_its_lists_whole(
    database: Database, campaign_id: UUID
) -> None:
    [change], more = read(database, Stretch(campaign_id))

    [recorded] = rows(database, CHANGE)
    assert not more
    assert (change.number, change.moment) == (recorded["number"], recorded["moment"])
    assert (change.user_id, change.member_name) == (None, None)
    assert [each.kind for each in change.versions] == ["campaign"] + ["list"] * 5
    campaign, quests = change.versions[:2]
    assert (campaign.thing_id, campaign.removed) == (campaign_id, False)
    assert campaign.fields == {
        "name": "The Salt Road",
        "archived": 0,
        "first_session_number": 1,
    }
    assert quests.fields == {"name": "Quests", "place": 1, "has_checkbox": 1, "archived": 0}
    assert quests.changed == ["name", "place", "has_checkbox", "archived"]


def test_a_later_change_names_what_differs_and_shows_the_whole_thing(
    database: Database, campaign_id: UUID
) -> None:
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    rename(database, stranger, "Aldric")

    # The version before is not among the changes that are read.
    [change], _more = read(database, Stretch(campaign_id), at_most=1)

    [version] = change.versions
    [entity] = rows(database, ENTITY)
    assert (version.kind, version.thing_id, version.changed) == ("entity", stranger, ["title"])
    assert version.fields == {name: entity[name] for name in ENTITY_FIELDS}


def test_a_thing_that_is_removed_and_comes_back_says_so(
    database: Database, campaign_id: UUID
) -> None:
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    [entity] = rows(database, ENTITY)
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.remove(ENTITY, {"id": stranger})
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.add(ENTITY, {**entity, "title": "Aldric"})

    changes, _more = read(database, Stretch(campaign_id), at_most=2)

    back, gone = (change.versions[0] for change in changes)
    assert (gone.removed, gone.changed) == (True, [])
    assert gone.fields["title"] == "The hooded stranger"
    assert (back.removed, back.changed) == (False, ["title"])


def change_member(
    database: Database, campaign_id: UUID, member: str, *, by: UUID | None = None, **fields: object
) -> None:
    """Give a member other fields: another name, or another user."""
    with record_change(database, user_id=by, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": UUID(member), **fields})


def names(database: Database, campaign_id: UUID, user_id: UUID) -> list[str | None]:
    """The name on each change this user made in the campaign, the oldest first."""
    changes, _more = read(database, Stretch(campaign_id, onward=True))
    return [change.member_name for change in changes if change.user_id == user_id]


def test_a_change_has_the_present_name_of_the_member_its_user_had(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    # A member she has elsewhere is not hers here.
    another = add_another_campaign(database)
    add_member(database, another, name="Another Anna", user_id=anna, archived=0)
    rename(database, stranger, "Aldric", by=anna)
    member = add_member(database, campaign_id, name="Anna", user_id=anna, archived=1)
    rename(database, stranger, "Aldric the Grey", by=anna)
    change_member(database, campaign_id, member, name="Annie")

    # She had none here at her first change, and has none for it now.
    assert names(database, campaign_id, anna) == [None, "Annie"]


def test_a_change_keeps_its_member_when_that_member_is_unlinked(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    member = add_member(database, campaign_id, name="Anna", user_id=anna, archived=0)
    rename(database, stranger, "Aldric", by=anna)
    change_member(database, campaign_id, member, user_id=None)
    rename(database, stranger, "Aldric the Grey", by=anna)

    assert names(database, campaign_id, anna) == ["Anna", None]


def test_a_change_keeps_its_member_when_its_user_gets_another(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    bram = find_or_add_user(database, issuer=ISSUER, subject="bram-at-the-login")
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    first = add_member(database, campaign_id, name="Anna", user_id=anna, archived=0)
    second = add_member(database, campaign_id, name="Annie", user_id=None, archived=0)
    rename(database, stranger, "Aldric", by=anna)
    change_member(database, campaign_id, first, user_id=None)
    change_member(database, campaign_id, second, user_id=anna)
    # Whoever has her first member now did not make her change.
    change_member(database, campaign_id, first, user_id=bram)
    rename(database, stranger, "Aldric the Grey", by=anna)

    assert names(database, campaign_id, anna) == ["Anna", "Annie"]


def test_who_links_themselves_has_no_name_for_it_and_who_unlinks_themselves_has(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member = add_member(database, campaign_id, name="Anna", user_id=None, archived=0)
    change_member(database, campaign_id, member, by=anna, user_id=anna)
    change_member(database, campaign_id, member, by=anna, user_id=None)

    assert names(database, campaign_id, anna) == [None, "Anna"]


@pytest.mark.parametrize("onward", [False, True], ids=["newest first", "oldest first"])
def test_pages_skip_nothing_and_repeat_nothing_while_changes_are_made(
    database: Database,
    campaign_id: UUID,
    onward: bool,  # noqa: FBT001 -- pytest passes it by name
) -> None:
    [stranger] = write_down(database, campaign_id, "0")
    for title in "1234":
        rename(database, stranger, title)
    another = add_another_campaign(database, 1)

    found: list[Change] = []
    more, number = True, 1 if onward else None
    while more:
        page, more = read(database, Stretch(campaign_id, number, onward), at_most=2)
        found += page
        number = page[-1].number
        if len(found) == 2:
            rename(database, stranger, "5")
            write_down(database, another, "Elsewhere")

    # Going on, the change made meanwhile is still to come; going back, it is
    # newer than where the reading began.
    expected = [["0"], ["1"], ["2"], ["3"], ["4"], ["5"]]
    if not onward:
        campaign_made = found.pop()
        assert len(campaign_made.versions) == 6
        expected = expected[4::-1]
    assert titles(found) == expected


def test_what_came_after_the_latest_change_is_nothing(
    database: Database, campaign_id: UUID
) -> None:
    latest = rows(database, CHANGE)[-1]["number"]
    assert read(database, Stretch(campaign_id, latest, onward=True)) == ([], False)


def test_the_history_of_an_entity_has_its_changes_only_and_each_of_them_whole(
    database: Database, campaign_id: UUID
) -> None:
    stranger, mill = write_down(database, campaign_id, "The hooded stranger", "The Old Mill")
    rename(database, mill, "The Burnt Mill")
    rename(database, stranger, "Aldric")

    back, more = read(database, Stretch(campaign_id, entity_id=stranger), at_most=2)
    onward, _more = read(
        database, Stretch(campaign_id, back[-1].number, onward=True, entity_id=stranger)
    )
    before, _more = read(database, Stretch(campaign_id, back[0].number, entity_id=stranger))

    assert titles(back) == [["Aldric"], ["The hooded stranger", "The Old Mill"]]
    assert not more
    assert onward == [back[0]]
    assert before == [back[1]]


def test_the_history_of_an_entity_has_the_changes_of_its_entries_the_emptied_ones_too(
    database: Database, campaign_id: UUID
) -> None:
    stranger, mill = write_down(database, campaign_id, "The hooded stranger", "The Old Mill")
    tonight = add_session(database, campaign_id, on=TONIGHT)
    seen, _creaks, _own = (
        add_entry(database, campaign_id, entity_id=about, session_id=tonight, text="Seen.")
        for about in (stranger, mill, None)
    )
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.remove(ENTRY, {"id": seen})

    changes, more = read(database, Stretch(campaign_id, entity_id=stranger))

    assert not more
    assert [[(each.kind, each.removed) for each in change.versions] for change in changes] == [
        [("entry", True)],
        [("entry", False)],
        [("entity", False), ("entity", False)],
    ]
    assert [change.versions[0].thing_id for change in changes[:2]] == [seen, seen]


@pytest.mark.parametrize("onward", [False, True], ids=["newest first", "oldest first"])
def test_a_change_of_an_entity_and_its_entries_comes_once_and_whole(
    database: Database,
    campaign_id: UUID,
    onward: bool,  # noqa: FBT001 -- pytest passes it by name
) -> None:
    stranger, mill = write_down(database, campaign_id, "The hooded stranger", "The Old Mill")
    tonight, later = (add_session(database, campaign_id, on=TONIGHT, place=n) for n in (1, 2))
    entries = [
        add_entry(database, campaign_id, entity_id=about, session_id=session_id, text="Seen.")
        for about, session_id in ((stranger, tonight), (stranger, later), (mill, later))
    ]
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": stranger, "title": "Aldric"})
        for entry_id in entries:
            write.change(ENTRY, {"id": entry_id, "text": "Seen again."})
    rename(database, stranger, "Aldric the Grey")

    found: list[Change] = []
    more, number = True, 1 if onward else None
    while more:
        stretch = Stretch(campaign_id, number, onward, entity_id=stranger)
        page, more = read(database, stretch, at_most=1)
        found += page
        number = page[-1].number

    in_order = found if onward else found[::-1]
    touched = [[each.thing_id for each in change.versions] for change in in_order]
    assert touched == [
        [stranger, mill],
        [entries[0]],
        [entries[1]],
        [stranger, *entries],
        [stranger],
    ]


def test_an_entity_has_no_history_in_another_campaign(
    database: Database, campaign_id: UUID
) -> None:
    [stranger] = write_down(database, campaign_id, "The hooded stranger")
    another = add_another_campaign(database)
    assert read(database, Stretch(another, entity_id=stranger)) == ([], False)


def test_no_history_of_a_campaign_shows_who_a_user_is_at_the_login_service(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    add_member(database, campaign_id, name="Anna", user_id=anna, archived=0)
    write_down(database, campaign_id, "The hooded stranger")

    changes, _more = read(database, Stretch(campaign_id))

    recorded = [each for each in rows(database, CHANGE) if each["campaign_id"] == campaign_id]
    assert len(changes) == len(recorded) == len(rows(database, CHANGE)) - 1
    assert "Anna" in repr(changes)
    assert ISSUER not in repr(changes)
    assert "anna-at-the-login" not in repr(changes)


def test_more_changes_take_no_more_queries(database: Database, campaign_id: UUID) -> None:
    [stranger] = write_down(database, campaign_id, "0")
    for title in "123456789":
        rename(database, stranger, title)

    with statements(database) as for_one:
        read(database, Stretch(campaign_id), at_most=1)
    with statements(database) as for_ten:
        changes, _more = read(database, Stretch(campaign_id), at_most=10)

    assert len(changes) == 10
    assert len(for_ten) == len(for_one)
