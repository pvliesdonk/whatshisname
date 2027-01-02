# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of adding, correcting and finding entities, and of what the database holds of one.

What a change keeps of a request, and when it is remembered, is in
``test_changes.py``.
"""

from __future__ import annotations

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
from datetime import UTC, date, datetime
from threading import Barrier
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest
from sqlalchemy.exc import IntegrityError

from tests.fakes.clock import FakeWallClock
from tests.support.campaigns import (
    add_campaign_with_lists,
    add_entity_in,
    add_entry,
    add_session,
    set_archived,
)
from tests.support.database import a_request, rows, statements
from whatshisname.storage.changes import RequestIdReusedError, SentRequest, record_change
from whatshisname.storage.engines import open_database
from whatshisname.storage.entities import (
    ChangedSinceError,
    EntityCorrection,
    ImpossibleParentError,
    ListArchivedError,
    NewEntity,
    NoSuchEntityError,
    NoSuchListError,
    NoSuchParentError,
    add_entity,
    correct_entity,
    find_all_below,
    find_entities,
    find_entity_written_by,
)
from whatshisname.storage.reading import Position, read_notebook
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.tables import CAMPAIGN, CHANGE, ENTITY, ENTITY_VERSION, ENTRY, LIST

if TYPE_CHECKING:
    from pathlib import Path

    from whatshisname.storage.engines import Database
    from whatshisname.storage.entities import Correctable

pytestmark = pytest.mark.medium

TONIGHT = date(2026, 12, 23)


@pytest.fixture
def quests(database: Database) -> dict[str, Any]:
    """The list Quests of the campaign The Salt Road."""
    add_campaign_with_lists(database)
    return next(each for each in rows(database, LIST) if each["name"] == "Quests")


@pytest.fixture
def places(database: Database, quests: dict[str, Any]) -> UUID:
    """The list Places of the same campaign."""
    [found] = [
        each["id"]
        for each in rows(database, LIST)
        if (each["campaign_id"], each["name"]) == (quests["campaign_id"], "Places")
    ]
    assert isinstance(found, UUID)
    return found


def stranger(quests: dict[str, Any]) -> NewEntity:
    """The hooded stranger, for that list."""
    return NewEntity(
        campaign_id=quests["campaign_id"],
        list_id=quests["id"],
        title=" The hooded stranger ",
        summary="Waits at the Old Mill",
    )


def test_an_entity_is_stored_as_it_was_given_with_its_version(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    added = add_entity(database, stranger(quests), user_id=anna, request=a_request())

    entity = {
        "id": added.entity_id,
        "campaign_id": quests["campaign_id"],
        "list_id": quests["id"],
        "title": " The hooded stranger ",
        "summary": "Waits at the Old Mill",
        "parent_id": None,
        "deleted": 0,
    }
    change = rows(database, CHANGE)[-1]
    assert not added.already_saved
    assert rows(database, ENTITY) == [entity]
    assert rows(database, ENTITY_VERSION) == [
        {**entity, "change_number": change["number"], "removed": 0}
    ]
    assert (change["campaign_id"], change["user_id"]) == (quests["campaign_id"], anna)


def test_a_repeat_gives_the_entity_whatever_became_of_it_and_its_list(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    new, request = stranger(quests), a_request()
    first = add_entity(database, new, user_id=anna, request=request)
    with record_change(database, user_id=anna, campaign_id=new.campaign_id) as write:
        write.change(ENTITY, {"id": first.entity_id, "title": "Aldric"})

    # As if the list were no longer there: it is not looked at.
    gone = NewEntity(new.campaign_id, uuid7(), new.title, new.summary)
    again = add_entity(database, gone, user_id=anna, request=request)

    assert again.already_saved
    assert again.entity_id == first.entity_id
    assert [each["title"] for each in rows(database, ENTITY)] == ["Aldric"]


def test_what_another_request_added_can_be_found_from_the_refusal(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    request = a_request()
    first = add_entity(database, stranger(quests), user_id=anna, request=request)

    with pytest.raises(RequestIdReusedError) as refused:
        add_entity(
            database,
            stranger(quests),
            user_id=anna,
            request=SentRequest(request.request_id, b"b" * 32),
        )

    with database.reader.connect() as connection:
        entity = find_entity_written_by(connection, refused.value.number)
    assert entity is not None
    assert entity["id"] == first.entity_id
    assert len(rows(database, ENTITY)) == 1


def test_one_request_that_arrives_twice_at_once_adds_one_entity(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    new, request, together = stranger(quests), a_request(), Barrier(2)

    def arrive(_which: int) -> tuple[UUID, bool]:
        together.wait(timeout=30)
        added = add_entity(database, new, user_id=anna, request=request)
        return added.entity_id, added.already_saved

    with ThreadPoolExecutor(2) as threads:
        answers = sorted(threads.map(arrive, range(2)), key=lambda answer: answer[1])

    [entity] = rows(database, ENTITY)
    assert answers == [(entity["id"], False), (entity["id"], True)]


def list_elsewhere(database: Database, quests: dict[str, Any]) -> UUID:
    """A list like Quests in another campaign, made here."""
    another, list_id = uuid7(), uuid7()
    with record_change(database, user_id=None, campaign_id=another) as write:
        write.add(
            CAMPAIGN, {"id": another, "name": "Another", "archived": 0, "first_session_number": 1}
        )
        write.add(LIST, {**quests, "id": list_id, "campaign_id": another})
    return list_id


def test_a_list_of_no_or_another_campaign_is_refused_and_the_request_forgotten(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    new, request = stranger(quests), a_request()

    for list_id in (uuid7(), list_elsewhere(database, quests)):
        with pytest.raises(NoSuchListError):
            add_entity(
                database,
                NewEntity(new.campaign_id, list_id, new.title, new.summary),
                user_id=anna,
                request=request,
            )

    assert rows(database, ENTITY) == []
    assert not add_entity(database, new, user_id=anna, request=request).already_saved


def test_a_parent_is_in_the_same_list_once_the_change_is_whole(
    database: Database, quests: dict[str, Any], places: UUID, anna: UUID
) -> None:
    parent, child = (
        add_entity(database, stranger(quests), user_id=anna, request=a_request()).entity_id
        for _ in range(2)
    )
    campaign_id = quests["campaign_id"]
    with record_change(database, user_id=anna, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": child, "parent_id": parent})

    # The parent alone leaves its child behind; the two together are a move.
    with (
        pytest.raises(IntegrityError, match="FOREIGN KEY"),
        record_change(database, user_id=anna, campaign_id=campaign_id) as write,
    ):
        write.change(ENTITY, {"id": parent, "list_id": places})
    with record_change(database, user_id=anna, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": parent, "list_id": places})
        write.change(ENTITY, {"id": child, "list_id": places})

    assert {each["list_id"] for each in rows(database, ENTITY)} == {places}


def test_a_database_from_before_requests_were_kept_goes_on(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0006")
    anna, campaign, quests = uuid7(), uuid7(), uuid7()
    with closing(sqlite3.connect(path)) as older, older:
        for table, row in (
            ("user", (anna.bytes, "https://login.example.org", "a")),
            ("change", (1, None, anna.bytes, "2026-12-23T20:14:07.312Z")),
            ("change", (2, campaign.bytes, anna.bytes, "2026-12-23T20:14:08.312Z")),
            ("campaign", (campaign.bytes, "The Salt Road", 0, 1)),
            ("list", (quests.bytes, campaign.bytes, "Quests", 1, 1, 0)),
        ):
            places = ", ".join("?" * len(row))
            older.execute(f"INSERT INTO {table} VALUES ({places})", row)  # noqa: S608 -- the names above

    apply_revisions(path)

    with closing(open_database(path)) as database:
        kept = [
            (each["request_id"], each["request_fingerprint"]) for each in rows(database, CHANGE)
        ]
        new = NewEntity(campaign, quests, "The hooded stranger", "")
        added = add_entity(database, new, user_id=anna, request=a_request())
        assert kept == [(None, None)] * 2
        assert [each["id"] for each in rows(database, ENTITY)] == [added.entity_id]


def test_an_archived_list_takes_no_new_entity_until_it_is_back(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    new, request = stranger(quests), a_request()
    archived = set_archived(database, quests["id"])

    with pytest.raises(ListArchivedError) as refused:
        add_entity(database, new, user_id=anna, request=request)

    assert dict(refused.value.archived_list) == archived
    assert refused.value.position == position(database)
    assert rows(database, ENTITY) == []
    set_archived(database, quests["id"], archived=0)
    # The refusal has not used up the request.
    assert not add_entity(database, new, user_id=anna, request=request).already_saved


def position(database: Database) -> Position:
    """The position of a read made now."""
    with read_notebook(database) as reading:
        return reading.position


@pytest.fixture
def aldric(database: Database, quests: dict[str, Any], anna: UUID) -> EntityCorrection:
    """The hooded stranger turns out to be Aldric; nothing of it is saved yet."""
    entity = add_entity(database, stranger(quests), user_id=anna, request=a_request())
    return EntityCorrection(
        quests["campaign_id"], entity.entity_id, {"title": "Aldric"}, position(database)
    )


def also(
    correction: EntityCorrection,
    *,
    title: str | None = None,
    summary: str | None = None,
    list_id: UUID | None = None,
) -> EntityCorrection:
    """Another correction from the same read, of the fields that are given."""
    fields: dict[Correctable, str | UUID | None] = {}
    if title is not None:
        fields["title"] = title
    if summary is not None:
        fields["summary"] = summary
    if list_id is not None:
        fields["list_id"] = list_id
    return replace(correction, fields=fields)


def test_a_correction_changes_only_the_fields_it_names(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)

    [entity] = rows(database, ENTITY)
    assert (entity["title"], entity["summary"]) == ("Aldric", "Waits at the Old Mill")
    change = rows(database, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (aldric.campaign_id, anna)
    assert rows(database, ENTITY_VERSION)[-1] == {
        **entity,
        "change_number": change["number"],
        "removed": 0,
    }


def test_two_fields_corrected_from_one_read_do_not_meet(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)
    correct_entity(database, also(aldric, summary="A smith"), user_id=anna)

    [entity] = rows(database, ENTITY)
    assert (entity["title"], entity["summary"]) == ("Aldric", "A smith")


def test_a_field_changed_since_is_refused_with_its_value_now_and_nothing_is_saved(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, also(aldric, title="Aldrik", summary="A smith"), user_id=anna)

    assert refused.value.present == {"title": "Aldric"}
    assert refused.value.position == position(database)
    assert rows(database, CHANGE) == before
    assert rows(database, ENTITY)[0]["summary"] == "Waits at the Old Mill"
    # What the user then chooses is based on what the refusal showed.
    chosen = replace(also(aldric, title="Aldrik"), based_on=refused.value.position)
    correct_entity(database, chosen, user_id=anna)
    assert rows(database, ENTITY)[0]["title"] == "Aldrik"


def test_a_field_changed_and_changed_back_is_refused(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)
    back = replace(also(aldric, title=" The hooded stranger "), based_on=position(database))
    correct_entity(database, back, user_id=anna)

    # As when the first correction arrives a second time, late.
    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, aldric, user_id=anna)
    assert refused.value.present == {"title": " The hooded stranger "}


def test_a_correction_that_arrives_twice_succeeds_and_changes_nothing(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)
    before = rows(database, CHANGE)

    correct_entity(database, aldric, user_id=anna)

    assert rows(database, CHANGE) == before


def test_only_the_field_that_differs_is_refused_or_saved(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)

    # The title is there already, although it was changed since.
    correct_entity(database, also(aldric, title="Aldric", summary="A smith"), user_id=anna)
    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, also(aldric, title="Aldric", summary="A mage"), user_id=anna)

    assert refused.value.present == {"summary": "A smith"}


@pytest.mark.parametrize("unknown", ["no position", "another generation", "never handed out"])
def test_with_an_unknown_position_whatever_differs_is_refused(
    database: Database, aldric: EntityCorrection, anna: UUID, unknown: str
) -> None:
    known = position(database)
    based_on = {
        "no position": None,
        "another generation": Position(bytes(16), known.number),
        "never handed out": Position(known.generation, known.number + 1),
    }[unknown]
    before = rows(database, CHANGE)

    same = also(aldric, title=" The hooded stranger ")
    correct_entity(database, replace(same, based_on=based_on), user_id=anna)
    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, replace(aldric, based_on=based_on), user_id=anna)

    assert refused.value.present == {"title": " The hooded stranger "}
    assert rows(database, CHANGE) == before


def test_an_entity_added_after_the_read_was_not_seen(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    earlier = position(database)
    entity = add_entity(database, stranger(quests), user_id=anna, request=a_request())

    with pytest.raises(ChangedSinceError):
        correct_entity(
            database,
            EntityCorrection(quests["campaign_id"], entity.entity_id, {"title": "Aldric"}, earlier),
            user_id=anna,
        )


def test_a_change_of_something_else_since_refuses_nothing(
    database: Database, quests: dict[str, Any], aldric: EntityCorrection, anna: UUID
) -> None:
    another = add_entity(database, stranger(quests), user_id=anna, request=a_request())
    correct_entity(
        database,
        replace(aldric, entity_id=another.entity_id, based_on=position(database)),
        user_id=anna,
    )

    correct_entity(database, aldric, user_id=anna)

    assert [each["title"] for each in rows(database, ENTITY)] == ["Aldric", "Aldric"]


def test_what_was_written_about_the_entity_since_refuses_no_correction(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    tonight = add_session(database, aldric.campaign_id, on=TONIGHT)
    add_entry(
        database,
        aldric.campaign_id,
        entity_id=aldric.entity_id,
        session_id=tonight,
        text="Asked for Aldric.",
    )

    correct_entity(database, aldric, user_id=anna)

    assert [each["title"] for each in rows(database, ENTITY)] == ["Aldric"]


def test_an_entity_is_corrected_in_its_own_campaign_only(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    for elsewhere in (
        replace(aldric, campaign_id=uuid7()),
        replace(aldric, entity_id=uuid7()),
    ):
        with pytest.raises(NoSuchEntityError):
            correct_entity(database, elsewhere, user_id=anna)
    assert rows(database, ENTITY)[0]["title"] == " The hooded stranger "


def test_of_two_corrections_at_once_the_second_is_refused_with_the_first(
    database: Database, aldric: EntityCorrection, anna: UUID
) -> None:
    together = Barrier(2)

    def arrive(title: str) -> tuple[str, str | UUID | None]:
        """Correct the title, and say what it was instead when that is refused."""
        together.wait(timeout=30)
        try:
            correct_entity(database, also(aldric, title=title), user_id=anna)
        except ChangedSinceError as refused:
            return title, refused.present["title"]
        return title, None

    with ThreadPoolExecutor(2) as threads:
        answers = dict(threads.map(arrive, ("Aldric", "Aldrik")))

    [entity] = rows(database, ENTITY)
    other = "Aldrik" if entity["title"] == "Aldric" else "Aldric"
    assert answers == {entity["title"]: None, other: entity["title"]}
    assert len(rows(database, ENTITY_VERSION)) == 2


def test_a_move_changes_the_list_alone_and_meets_no_other_correction(
    database: Database, aldric: EntityCorrection, places: UUID, anna: UUID
) -> None:
    correct_entity(database, aldric, user_id=anna)

    correct_entity(database, also(aldric, list_id=places), user_id=anna)

    [entity] = rows(database, ENTITY)
    assert (entity["list_id"], entity["title"]) == (places, "Aldric")
    assert rows(database, ENTITY_VERSION)[-1] == {
        **entity,
        "change_number": rows(database, CHANGE)[-1]["number"],
        "removed": 0,
    }


def test_a_move_that_meets_another_is_refused_and_so_is_the_title_with_it(
    database: Database, quests: dict[str, Any], places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    correct_entity(database, also(aldric, list_id=places), user_id=anna)
    before = rows(database, CHANGE)
    [other] = [
        each["id"]
        for each in rows(database, LIST)
        if each["campaign_id"] == quests["campaign_id"] and each["name"] == "Loot"
    ]
    titled_too = also(aldric, title="Aldric", list_id=other)

    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, titled_too, user_id=anna)

    assert refused.value.present == {"list_id": places}
    assert rows(database, CHANGE) == before
    [entity] = rows(database, ENTITY)
    assert (entity["list_id"], entity["title"]) == (places, " The hooded stranger ")


def test_a_move_to_the_list_it_is_in_changes_nothing_whatever_was_read(
    database: Database, places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    move = also(aldric, list_id=places)
    correct_entity(database, move, user_id=anna)
    before = rows(database, CHANGE)

    # As when its answer was lost, and as after a restore.
    correct_entity(database, move, user_id=anna)
    correct_entity(database, replace(move, based_on=None), user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_list_of_no_or_another_campaign_takes_no_entity_of_this_one(
    database: Database, quests: dict[str, Any], aldric: EntityCorrection, anna: UUID
) -> None:
    lists = (uuid7(), list_elsewhere(database, quests))
    before = rows(database, CHANGE)

    for list_id in lists:
        # Also with a position that would have it refused as changed since.
        for based_on in (aldric.based_on, None):
            move = also(aldric, title="Aldric", list_id=list_id)
            with pytest.raises(NoSuchListError):
                correct_entity(database, replace(move, based_on=based_on), user_id=anna)

    assert rows(database, CHANGE) == before


def test_an_archived_list_takes_no_entity_from_another_whatever_was_read(
    database: Database, places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    archived = set_archived(database, places)
    before = rows(database, CHANGE)
    move = also(aldric, title="Aldric", list_id=places)

    # Also with a position that would have it refused as changed since.
    for based_on in (aldric.based_on, None):
        with pytest.raises(ListArchivedError) as refused:
            correct_entity(database, replace(move, based_on=based_on), user_id=anna)
        assert dict(refused.value.archived_list) == archived

    assert rows(database, CHANGE) == before


def test_a_move_that_arrives_again_after_its_list_was_archived_changes_nothing(
    database: Database, places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    move = also(aldric, list_id=places)
    correct_entity(database, move, user_id=anna)
    set_archived(database, places)
    before = rows(database, CHANGE)

    correct_entity(database, move, user_id=anna)

    assert rows(database, CHANGE) == before


def test_an_entity_in_an_archived_list_is_corrected_also_with_its_own_list_beside_it(
    database: Database, quests: dict[str, Any], aldric: EntityCorrection, anna: UUID
) -> None:
    set_archived(database, quests["id"])

    # Only what comes into the list is refused, and it is in there already.
    correct_entity(database, also(aldric, title="Aldric", list_id=quests["id"]), user_id=anna)

    [entity] = rows(database, ENTITY)
    assert (entity["title"], entity["list_id"]) == ("Aldric", quests["id"])


def test_an_entity_is_moved_out_of_an_archived_list(
    database: Database, quests: dict[str, Any], places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    set_archived(database, quests["id"])

    correct_entity(database, also(aldric, list_id=places), user_id=anna)

    assert [each["list_id"] for each in rows(database, ENTITY)] == [places]


def added_below(database: Database, entity: NewEntity, parent_id: UUID | None, anna: UUID) -> UUID:
    """Add an entity like this one, directly below another unless that is None."""
    added = add_entity(database, entity, user_id=anna, request=a_request()).entity_id
    put_below(database, entity.campaign_id, added, parent_id, anna)
    return added


def put_below(
    database: Database, campaign_id: UUID, entity_id: UUID, parent_id: UUID | None, anna: UUID
) -> None:
    """Put an entity below another, or take it out with None, by who has read everything."""
    fields: dict[Correctable, str | UUID | None] = {"parent_id": parent_id}
    correction = EntityCorrection(campaign_id, entity_id, fields, position(database))
    correct_entity(database, correction, user_id=anna)


def parents(database: Database) -> dict[UUID, UUID | None]:
    """The parent of each entity."""
    return {each["id"]: each["parent_id"] for each in rows(database, ENTITY)}


def test_an_entity_is_put_below_another_and_taken_out_again_each_as_one_change(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    mill, cellar = (added_below(database, stranger(quests), None, anna) for _ in range(2))

    put_below(database, quests["campaign_id"], cellar, mill, anna)

    assert parents(database) == {mill: None, cellar: mill}
    [_, version] = [each for each in rows(database, ENTITY_VERSION) if each["id"] == cellar]
    last = rows(database, CHANGE)[-1]
    assert (version["change_number"], version["parent_id"]) == (last["number"], mill)

    put_below(database, quests["campaign_id"], cellar, None, anna)

    assert parents(database) == {mill: None, cellar: None}
    assert rows(database, CHANGE)[-1]["number"] == last["number"] + 1


def test_a_correction_to_the_parent_it_has_changes_nothing_whatever_was_read(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    mill = added_below(database, stranger(quests), None, anna)
    cellar = added_below(database, stranger(quests), mill, anna)
    before = rows(database, CHANGE)

    # As when an answer was lost: a parent given again, and one taken away again.
    for entity_id, parent_id in ((cellar, mill), (mill, None)):
        correct_entity(
            database,
            EntityCorrection(quests["campaign_id"], entity_id, {"parent_id": parent_id}, None),
            user_id=anna,
        )

    assert rows(database, CHANGE) == before


def test_no_entity_is_put_below_itself_or_what_is_below_it_at_any_depth(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    first = added_below(database, stranger(quests), None, anna)
    branch = [first]
    for _ in range(3):
        branch.append(added_below(database, stranger(quests), branch[-1], anna))
    beside = added_below(database, stranger(quests), first, anna)
    before = rows(database, CHANGE)

    for parent_id in (*branch, beside):
        for based_on in (position(database), None):
            correction = EntityCorrection(
                quests["campaign_id"], first, {"title": "Aldric", "parent_id": parent_id}, based_on
            )
            with pytest.raises(ImpossibleParentError) as refused:
                correct_entity(database, correction, user_id=anna)
            assert refused.value.rule == "parent-in-a-cycle"
    assert rows(database, CHANGE) == before

    # A branch goes below an entity that is beside it, with all that is below it.
    put_below(database, quests["campaign_id"], branch[1], beside, anna)
    with database.reader.connect() as connection:
        assert find_all_below(connection, first) == {*branch[1:], beside}
        assert find_all_below(connection, beside) == set(branch[1:])
        assert find_all_below(connection, branch[-1]) == set()


def test_an_entity_is_put_below_one_of_its_own_list_and_campaign_only(
    database: Database, quests: dict[str, Any], places: UUID, aldric: EntityCorrection, anna: UUID
) -> None:
    in_places = added_below(database, replace(stranger(quests), list_id=places), None, anna)
    campaign_id = add_campaign_with_lists(database, "The Salt Sea")
    elsewhere = add_entity_in(database, campaign_id)
    before = rows(database, CHANGE)

    for based_on in (position(database), None):
        in_another_list = replace(aldric, fields={"parent_id": in_places}, based_on=based_on)
        with pytest.raises(ImpossibleParentError) as refused:
            correct_entity(database, in_another_list, user_id=anna)
        assert refused.value.rule == "parent-in-another-list"
        for parent_id in (elsewhere, uuid7()):
            nowhere = replace(aldric, fields={"parent_id": parent_id}, based_on=based_on)
            with pytest.raises(NoSuchParentError):
                correct_entity(database, nowhere, user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_parent_that_was_changed_since_is_not_overwritten_and_one_taken_away_shows(
    database: Database, quests: dict[str, Any], aldric: EntityCorrection, anna: UUID
) -> None:
    mill, inn = (added_below(database, stranger(quests), None, anna) for _ in range(2))
    campaign_id, entity_id = aldric.campaign_id, aldric.entity_id
    read = replace(aldric, based_on=position(database))
    put_below(database, campaign_id, entity_id, mill, anna)

    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, replace(read, fields={"parent_id": inn}), user_id=anna)
    assert refused.value.present == {"parent_id": mill}

    put_below(database, campaign_id, entity_id, None, anna)
    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, replace(read, fields={"parent_id": inn}), user_id=anna)
    assert refused.value.present == {"parent_id": None}

    # It meets no correction of another field.
    correct_entity(database, read, user_id=anna)
    assert parents(database)[entity_id] is None


def test_of_two_entities_put_below_each_other_at_once_one_is_refused(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    mill, cellar = (added_below(database, stranger(quests), None, anna) for _ in range(2))
    read = position(database)
    together = Barrier(2)

    def arrive(way: tuple[UUID, UUID]) -> tuple[UUID, str | None]:
        """Put the first below the second, and say by which rule when that is refused."""
        entity_id, parent_id = way
        correction = EntityCorrection(
            quests["campaign_id"], entity_id, {"parent_id": parent_id}, read
        )
        together.wait(timeout=30)
        try:
            correct_entity(database, correction, user_id=anna)
        except ImpossibleParentError as refused:
            return entity_id, refused.rule
        return entity_id, None

    with ThreadPoolExecutor(2) as threads:
        answers = dict(threads.map(arrive, ((mill, cellar), (cellar, mill))))

    below, above = (mill, cellar) if answers[mill] is None else (cellar, mill)
    assert answers == {below: None, above: "parent-in-a-cycle"}
    assert parents(database) == {below: above, above: None}


def test_an_entity_in_an_archived_list_is_put_below_another_there(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    mill, cellar = (added_below(database, stranger(quests), None, anna) for _ in range(2))
    set_archived(database, quests["id"])

    put_below(database, quests["campaign_id"], cellar, mill, anna)

    assert parents(database) == {mill: None, cellar: mill}


def moving(quests: dict[str, Any], entity_id: UUID, to: UUID, read: Position) -> EntityCorrection:
    """The move of an entity of that list's campaign to another list, from what was read."""
    return EntityCorrection(quests["campaign_id"], entity_id, {"list_id": to}, read)


def lists_and_parents(database: Database) -> dict[UUID, tuple[UUID, UUID | None]]:
    """The list and the parent of each entity."""
    return {each["id"]: (each["list_id"], each["parent_id"]) for each in rows(database, ENTITY)}


@pytest.fixture
def branch(database: Database, quests: dict[str, Any], anna: UUID) -> list[UUID]:
    """A town, the harbour below it, an inn and a mill below that, and a cellar below the inn."""
    town = added_below(database, stranger(quests), None, anna)
    harbour = added_below(database, stranger(quests), town, anna)
    inn, mill = (added_below(database, stranger(quests), harbour, anna) for _ in range(2))
    return [town, harbour, inn, mill, added_below(database, stranger(quests), inn, anna)]


def test_a_move_takes_everything_below_along_and_nothing_else(
    database: Database, quests: dict[str, Any], places: UUID, branch: list[UUID], anna: UUID
) -> None:
    town, harbour, inn, mill, cellar = branch
    smithy = added_below(database, stranger(quests), town, anna)
    added_below(database, stranger(quests), None, anna)
    before = {each["id"]: each for each in rows(database, ENTITY)}
    last = rows(database, CHANGE)[-1]["number"]

    its_own = {"title": "The harbour", "summary": "Silted up"}
    move = also(moving(quests, harbour, places, position(database)), list_id=places, **its_own)
    correct_entity(database, move, user_id=anna)

    # What moved is below what it was below, but for the harbour itself, which alone has the texts.
    moved = {
        harbour: {**before[harbour], **its_own, "list_id": places, "parent_id": None},
        **{each: {**before[each], "list_id": places} for each in (inn, mill, cellar)},
    }
    assert {each["id"]: each for each in rows(database, ENTITY)} == {**before, **moved}
    assert (before[smithy]["parent_id"], before[cellar]["parent_id"]) == (town, inn)
    # One change, in which each of them has a version, and no other entity has.
    assert [each["number"] for each in rows(database, CHANGE)][-2:] == [last, last + 1]
    versions = [each for each in rows(database, ENTITY_VERSION) if each["change_number"] > last]
    assert {each["id"]: each for each in versions} == {
        each: {**row, "change_number": last + 1, "removed": 0} for each, row in moved.items()
    }
    assert len(versions) == len(moved)


# Both are off in every other test here.
@pytest.mark.parametrize("nesting", [(1, 0), (0, 1)], ids=["out of nesting", "into nesting"])
def test_nesting_plays_no_part_in_a_parent_or_in_a_move(
    database: Database, quests: dict[str, Any], places: UUID, anna: UUID, nesting: tuple[int, int]
) -> None:
    with record_change(database, user_id=anna, campaign_id=quests["campaign_id"]) as write:
        for list_id, has_nesting in zip((quests["id"], places), nesting, strict=True):
            write.change(LIST, {"id": list_id, "has_nesting": has_nesting})
    town = added_below(database, stranger(quests), None, anna)
    inn = added_below(database, stranger(quests), town, anna)
    cellar = added_below(database, stranger(quests), inn, anna)
    assert parents(database) == {town: None, inn: town, cellar: inn}

    correct_entity(database, moving(quests, inn, places, position(database)), user_id=anna)

    assert lists_and_parents(database) == {
        town: (quests["id"], None),
        inn: (places, None),
        cellar: (places, inn),
    }


def test_a_move_to_the_list_it_is_in_leaves_it_below_its_parent_whatever_was_read(
    database: Database, quests: dict[str, Any], branch: list[UUID], anna: UUID
) -> None:
    before = rows(database, CHANGE)

    to_its_own = moving(quests, branch[1], quests["id"], position(database))
    correct_entity(database, to_its_own, user_id=anna)
    correct_entity(database, replace(to_its_own, based_on=None), user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_move_is_refused_when_the_parent_was_changed_since_also_when_it_was_taken_away(
    database: Database, quests: dict[str, Any], places: UUID, branch: list[UUID], anna: UUID
) -> None:
    town, harbour, inn, *_ = branch
    move = moving(quests, inn, places, position(database))

    for parent_id in (town, None):
        put_below(database, quests["campaign_id"], inn, parent_id, anna)
        before = lists_and_parents(database)
        with pytest.raises(ChangedSinceError) as refused:
            correct_entity(database, move, user_id=anna)
        assert refused.value.present == {"parent_id": parent_id}
        assert lists_and_parents(database) == before

    # A move clears it, so one that meets another has both to show.
    put_below(database, quests["campaign_id"], inn, harbour, anna)
    read = position(database)
    correct_entity(database, moving(quests, inn, places, read), user_id=anna)
    [loot] = [
        each["id"]
        for each in rows(database, LIST)
        if (each["campaign_id"], each["name"]) == (quests["campaign_id"], "Loot")
    ]
    with pytest.raises(ChangedSinceError) as refused:
        correct_entity(database, moving(quests, inn, loot, read), user_id=anna)
    assert refused.value.present == {"list_id": places, "parent_id": None}


def test_with_an_unknown_position_a_move_is_refused_with_the_parent_too(
    database: Database, quests: dict[str, Any], places: UUID, branch: list[UUID], anna: UUID
) -> None:
    town, harbour, *_ = branch

    # Nobody can tell whether the user saw the town below another either.
    for entity_id, parent_id in ((harbour, town), (town, None)):
        unknown = EntityCorrection(quests["campaign_id"], entity_id, {"list_id": places}, None)
        with pytest.raises(ChangedSinceError) as refused:
            correct_entity(database, unknown, user_id=anna)
        assert refused.value.present == {"list_id": quests["id"], "parent_id": parent_id}


def test_what_became_of_the_others_since_refuses_no_move_and_what_is_below_now_goes_along(
    database: Database, quests: dict[str, Any], places: UUID, branch: list[UUID], anna: UUID
) -> None:
    town, harbour, inn, mill, cellar = branch
    campaign_id, read = quests["campaign_id"], position(database)
    boat = added_below(database, stranger(quests), harbour, anna)
    put_below(database, campaign_id, mill, None, anna)
    titled = EntityCorrection(campaign_id, inn, {"title": "The Anchor"}, position(database))
    correct_entity(database, titled, user_id=anna)

    correct_entity(database, moving(quests, harbour, places, read), user_id=anna)

    assert lists_and_parents(database) == {
        town: (quests["id"], None),
        harbour: (places, None),
        inn: (places, harbour),
        mill: (quests["id"], None),
        cellar: (places, inn),
        boat: (places, harbour),
    }


def test_an_entity_put_below_one_that_moves_at_once_goes_along_or_is_refused(
    database: Database, quests: dict[str, Any], places: UUID, anna: UUID
) -> None:
    town, inn = (added_below(database, stranger(quests), None, anna) for _ in range(2))
    read = position(database)
    below = EntityCorrection(quests["campaign_id"], inn, {"parent_id": town}, read)
    together = Barrier(2)

    def arrive(correction: EntityCorrection) -> str | None:
        """Correct it, and say by which rule when that is refused."""
        together.wait(timeout=30)
        try:
            correct_entity(database, correction, user_id=anna)
        except ImpossibleParentError as refused:
            return refused.rule
        return None

    with ThreadPoolExecutor(2) as threads:
        moved, put = threads.map(arrive, (moving(quests, town, places, read), below))

    assert moved is None
    its_place = (places, town) if put is None else (quests["id"], None)
    assert put in {None, "parent-in-another-list"}
    assert lists_and_parents(database) == {town: (places, None), inn: its_place}


def titles_in_order(database: Database, campaign_id: UUID) -> list[str]:
    """The titles of a campaign's entities, in the order they are found."""
    with database.reader.connect() as connection:
        return [each["title"] for each in find_entities(connection, campaign_id)]


def test_a_correction_moves_an_entity_to_the_top_unless_it_changes_nothing(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    campaign_id = quests["campaign_id"]
    added = {
        title: add_entity(
            database,
            replace(stranger(quests), title=title),
            user_id=anna,
            request=a_request(),
        ).entity_id
        for title in ("Mira", "The Old Mill", "The brass key")
    }
    assert titles_in_order(database, campaign_id) == ["The brass key", "The Old Mill", "Mira"]

    for title, summary in (("Mira", "Has the key"), ("The Old Mill", "Waits at the Old Mill")):
        correction = EntityCorrection(
            campaign_id, added[title], {"summary": summary}, position(database)
        )
        correct_entity(database, correction, user_id=anna)

    # The second is the summary the mill had already.
    assert titles_in_order(database, campaign_id) == ["Mira", "The brass key", "The Old Mill"]


def test_an_entity_that_is_moved_to_another_list_comes_to_the_top_there(
    database: Database, quests: dict[str, Any], places: UUID, anna: UUID
) -> None:
    mira, _mill = (
        add_entity(
            database,
            replace(stranger(quests), title=title, list_id=in_list),
            user_id=anna,
            request=a_request(),
        ).entity_id
        for title, in_list in (("Mira", quests["id"]), ("The Old Mill", places))
    )

    correct_entity(
        database,
        EntityCorrection(quests["campaign_id"], mira, {"list_id": places}, position(database)),
        user_id=anna,
    )

    assert titles_in_order(database, quests["campaign_id"]) == ["Mira", "The Old Mill"]


def test_a_change_of_its_entry_moves_an_entity_to_the_top(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    campaign_id = quests["campaign_id"]
    mira, mill, key = (
        add_entity(
            database, replace(stranger(quests), title=title), user_id=anna, request=a_request()
        ).entity_id
        for title in ("Mira", "The Old Mill", "The brass key")
    )
    tonight = add_session(database, campaign_id, on=TONIGHT)

    about_mira, about_mill = (
        add_entry(database, campaign_id, entity_id=about, session_id=tonight, text="Seen.")
        for about in (mira, mill)
    )
    assert titles_in_order(database, campaign_id) == ["The Old Mill", "Mira", "The brass key"]

    # Neither is a change of an entity: the campaign's own journal, and the same text again.
    add_entry(database, campaign_id, entity_id=None, session_id=tonight, text="It rained.")
    with record_change(database, user_id=anna, campaign_id=campaign_id) as write:
        write.change(ENTRY, {"id": about_mira, "text": "Seen."})
    assert titles_in_order(database, campaign_id) == ["The Old Mill", "Mira", "The brass key"]

    # An entry that is emptied is gone, and has versions only.
    with record_change(database, user_id=anna, campaign_id=campaign_id) as write:
        write.remove(ENTRY, {"id": about_mira})
    assert titles_in_order(database, campaign_id) == ["Mira", "The Old Mill", "The brass key"]

    # One change of all three, two by an entry: the one added last comes first.
    with record_change(database, user_id=anna, campaign_id=campaign_id) as write:
        write.change(ENTITY, {"id": key, "summary": "Fits the mill"})
        write.change(ENTRY, {"id": about_mill, "text": "Seen again."})
        entry = {"campaign_id": campaign_id, "entity_id": mira, "session_id": tonight}
        write.add(ENTRY, {"id": about_mira, **entry, "text": "Has the key."})
    assert titles_in_order(database, campaign_id) == ["The brass key", "The Old Mill", "Mira"]


def test_a_clock_that_is_set_back_does_not_change_the_order(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    mira, _mill = (
        add_entity(
            database, replace(stranger(quests), title=title), user_id=anna, request=a_request()
        ).entity_id
        for title in ("Mira", "The Old Mill")
    )
    long_ago = FakeWallClock(datetime(2020, 1, 1, tzinfo=UTC))

    with record_change(
        database, user_id=anna, campaign_id=quests["campaign_id"], clock=long_ago
    ) as write:
        write.change(ENTITY, {"id": mira, "summary": "Has the key"})

    assert titles_in_order(database, quests["campaign_id"]) == ["Mira", "The Old Mill"]


def test_more_entities_take_no_more_queries(
    database: Database, quests: dict[str, Any], anna: UUID
) -> None:
    add_entity(database, stranger(quests), user_id=anna, request=a_request())
    with statements(database) as for_one:
        titles_in_order(database, quests["campaign_id"])
    for _ in range(9):
        add_entity(database, stranger(quests), user_id=anna, request=a_request())

    with statements(database) as for_ten:
        found = titles_in_order(database, quests["campaign_id"])

    assert len(found) == 10
    assert len(for_ten) == len(for_one)
