# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the entities that are added because a text mentions them.

How a text mentions one that is not there yet: ``tests/domain/test_mentions.py``.
Mentions of entities that are there: ``test_mentions.py``. The rest of adding
text and of a first entry: ``test_entries.py``.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from threading import Barrier
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import (
    add_another_campaign,
    add_entity_in,
    add_entry,
    add_session,
    set_archived,
)
from tests.support.database import a_request, rows
from whatshisname.storage.entities import (
    ListArchivedError,
    NewEntity,
    NoSuchListError,
    find_entities,
    find_entity_written_by,
)
from whatshisname.storage.entries import (
    AddedText,
    EntryCorrection,
    FirstEntry,
    NewMentionedEntity,
    NoSuchMentionedEntityError,
    TextChangedSinceError,
    TextToAdd,
    add_entity_with_first_entry,
    add_text,
    correct_entry,
)
from whatshisname.storage.history import Stretch, read_changes
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import SessionStart
from whatshisname.storage.tables import CHANGE, ENTITY, ENTRY, LIST, SESSION

if TYPE_CHECKING:
    from collections.abc import Callable

    from whatshisname.storage.changes import SentRequest
    from whatshisname.storage.engines import Database

    type Save = Callable[[FirstEntry, SentRequest], AddedText]

pytestmark = pytest.mark.medium

TONIGHT = date(2026, 12, 23)


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """A campaign with three lists."""
    return add_another_campaign(database, 1, 2, 3)


@pytest.fixture
def lists(database: Database, campaign_id: UUID) -> list[UUID]:
    """The first two of its lists; the third is archived."""
    first, second, third = (
        each["id"] for each in rows(database, LIST) if each["campaign_id"] == campaign_id
    )
    set_archived(database, third)
    return [first, second]


@pytest.fixture
def mill(database: Database, campaign_id: UUID) -> UUID:
    """An entity that is there already."""
    return add_entity_in(database, campaign_id)


@pytest.fixture
def asking(campaign_id: UUID, lists: list[UUID]) -> FirstEntry:
    """A text about two who are not there yet, for a session that it starts; nothing is saved."""
    return FirstEntry(
        SessionStart(campaign_id, None, TONIGHT),
        "@[new:b] asked for @[new:a]. @[new:b] left.",
        [
            NewMentionedEntity("a", lists[0], "Aldric"),
            NewMentionedEntity("b", lists[1], " The hooded  stranger"),
        ],
    )


@pytest.fixture
def bram(campaign_id: UUID, lists: list[UUID]) -> NewEntity:
    """An entity that is not saved yet, for a text to be its first entry."""
    return NewEntity(campaign_id, lists[0], "Bram", "")


@pytest.fixture(params=["to the mill", "with a new entity"])
def save(
    request: pytest.FixtureRequest, database: Database, mill: UUID, bram: NewEntity, anna: UUID
) -> Save:
    """Saves such a text in either way: for the mill, or as the first entry of Bram."""

    def save_it(text: FirstEntry, sent: SentRequest) -> AddedText:
        if request.param == "with a new entity":
            return add_entity_with_first_entry(database, bram, text, user_id=anna, request=sent)
        addition = TextToAdd(bram.campaign_id, mill, text.session, text.text, text.new_entities)
        return add_text(database, addition, user_id=anna, request=sent)

    return save_it


def everything(database: Database) -> list[list[dict[str, Any]]]:
    """All that such a save can leave behind."""
    return [rows(database, table) for table in (ENTITY, SESSION, ENTRY, CHANGE)]


def by_title(database: Database) -> dict[str, dict[str, Any]]:
    """Every entity, by its title."""
    return {each["title"]: each for each in rows(database, ENTITY)}


def test_the_new_entities_that_a_text_mentions_are_added_with_it_in_one_change(
    database: Database, lists: list[UUID], asking: FirstEntry, save: Save, anna: UUID
) -> None:
    entities, _, _, changes = everything(database)

    added = save(asking, a_request())

    found = by_title(database)
    aldric, stranger = found["Aldric"], found[" The hooded  stranger"]
    first_list, second_list = lists
    assert aldric["list_id"] == first_list
    assert stranger["list_id"] == second_list
    assert (aldric["summary"], aldric["parent_id"], aldric["deleted"]) == ("", None, 0)
    # Once each, though one is mentioned twice.
    assert found.keys() - {each["title"] for each in entities} - {"Bram"} == {
        "Aldric",
        " The hooded  stranger",
    }
    [entry] = rows(database, ENTRY)
    b, a = f"@[e:{stranger['id']}]", f"@[e:{aldric['id']}]"
    assert entry["text"] == f"{b} asked for {a}. {b} left."
    assert (entry["id"], entry["entity_id"]) == (added.entry_id, added.entity_id)
    assert added.entity_id not in {aldric["id"], stranger["id"]}
    [change] = rows(database, CHANGE)[len(changes) :]
    assert change["user_id"] == anna


@pytest.mark.parametrize("wrong", ["the last list", "an archived list", "another mention"])
def test_nothing_is_left_when_any_part_is_refused_and_the_request_is_free(
    database: Database, asking: FirstEntry, save: Save, wrong: str
) -> None:
    first, last = asking.new_entities
    [archived] = [each["id"] for each in rows(database, LIST) if each["archived"]]
    refused, refusal = {
        "the last list": (
            replace(asking, new_entities=[first, replace(last, list_id=uuid7())]),
            NoSuchListError,
        ),
        "an archived list": (
            replace(asking, new_entities=[first, replace(last, list_id=archived)]),
            ListArchivedError,
        ),
        "another mention": (
            replace(asking, text=f"{asking.text} @[e:{uuid7()}]"),
            NoSuchMentionedEntityError,
        ),
    }[wrong]
    before, request = everything(database), a_request()

    with pytest.raises(refusal):
        save(refused, request)

    assert everything(database) == before
    assert not save(asking, request).already_saved


def test_a_request_that_arrives_again_adds_nothing_and_tells_the_same(
    database: Database, asking: FirstEntry, save: Save
) -> None:
    request = a_request()
    first = save(asking, request)
    before = everything(database)

    # As if a list were no longer there: it is not looked at.
    gone = [replace(each, list_id=uuid7()) for each in asking.new_entities]
    again = save(replace(asking, new_entities=gone), request)

    assert again == replace(first, already_saved=True)
    assert everything(database) == before


def test_a_request_that_arrives_twice_at_once_adds_everything_once(
    database: Database, asking: FirstEntry, save: Save
) -> None:
    entities, *_ = everything(database)
    request, together = a_request(), Barrier(2)

    def arrive(_: int) -> AddedText:
        together.wait(timeout=30)
        return save(asking, request)

    with ThreadPoolExecutor(2) as threads:
        one, other = threads.map(arrive, range(2))

    assert {one.already_saved, other.already_saved} == {True, False}
    assert replace(one, already_saved=True) == replace(other, already_saved=True)
    titles = [each["title"] for each in rows(database, ENTITY)[len(entities) :]]
    assert sorted(set(titles) - {"Bram"}) == [" The hooded  stranger", "Aldric"]
    assert len(titles) == len(set(titles))
    assert len(rows(database, ENTRY)) == 1


def test_the_entity_found_by_such_a_change_is_the_one_the_text_is_about(
    database: Database, asking: FirstEntry, save: Save
) -> None:
    added = save(asking, a_request())

    number = rows(database, CHANGE)[-1]["number"]
    with database.reader.connect() as connection:
        entity = find_entity_written_by(connection, number)
    assert entity is not None
    assert entity["id"] == added.entity_id


def test_of_the_entities_of_one_save_the_one_added_last_comes_first(
    database: Database, campaign_id: UUID, asking: FirstEntry, save: Save
) -> None:
    later = add_entity_in(database, campaign_id, title="Later")

    added = save(asking, a_request())

    found = by_title(database)
    with database.reader.connect() as connection:
        order = [each["id"] for each in find_entities(connection, campaign_id)]
    # In the order of new_entities, after the entity the text is about.
    assert order[:4] == [
        found[" The hooded  stranger"]["id"],
        found["Aldric"]["id"],
        added.entity_id,
        later,
    ]


def test_each_entity_of_one_save_has_the_whole_change_once_in_its_history(
    database: Database, campaign_id: UUID, mill: UUID, asking: FirstEntry, save: Save
) -> None:
    added = save(asking, a_request())

    found = by_title(database)
    aldric, stranger = found["Aldric"]["id"], found[" The hooded  stranger"]["id"]
    new_ones = (
        [aldric, stranger] if added.entity_id == mill else [added.entity_id, aldric, stranger]
    )
    for entity_id in (added.entity_id, aldric, stranger):
        with database.reader.connect() as connection:
            stretch = Stretch(campaign_id, entity_id=entity_id)
            [change, *earlier], _more = read_changes(connection, stretch, at_most=5)
        assert [(each.kind, each.thing_id) for each in change.versions] == [
            *(("entity", each) for each in new_ones),
            ("session", added.session_id),
            ("entry", added.entry_id),
        ]
        # Only the mill was there before.
        assert len(earlier) == (entity_id == mill)


def test_an_older_text_that_is_added_to_keeps_what_looks_like_a_new_mention(
    database: Database, campaign_id: UUID, lists: list[UUID], mill: UUID, anna: UUID
) -> None:
    session_id = add_session(database, campaign_id, on=TONIGHT)
    add_entry(database, campaign_id, entity_id=mill, session_id=session_id, text="Copied @[new:a].")
    new = [NewMentionedEntity("a", lists[0], "Aldric")]
    addition = TextToAdd(campaign_id, mill, session_id, "Met @[new:a].", new)

    add_text(database, addition, user_id=anna, request=a_request())

    whole = f"Copied @[new:a].\n\nMet @[e:{by_title(database)['Aldric']['id']}]."
    assert [each["text"] for each in rows(database, ENTRY)] == [whole]


@pytest.fixture
def naming(
    database: Database, campaign_id: UUID, mill: UUID, asking: FirstEntry
) -> EntryCorrection:
    """That same text in place of what an entry about the mill says, by who has read it."""
    session_id = add_session(database, campaign_id, on=TONIGHT)
    entry_id = add_entry(
        database, campaign_id, entity_id=mill, session_id=session_id, text="It creaks."
    )
    with read_notebook(database) as reading:
        return EntryCorrection(
            campaign_id, entry_id, asking.text, reading.position, asking.new_entities
        )


def test_a_correction_adds_the_new_entities_it_mentions_in_one_change(
    database: Database, mill: UUID, naming: EntryCorrection, anna: UUID
) -> None:
    changes = rows(database, CHANGE)

    assert correct_entry(database, naming, user_id=anna, request=a_request()) == mill

    found = by_title(database)
    aldric, stranger = found["Aldric"]["id"], found[" The hooded  stranger"]["id"]
    [entry] = rows(database, ENTRY)
    b = f"@[e:{stranger}]"
    assert (entry["id"], entry["text"]) == (
        naming.entry_id,
        f"{b} asked for @[e:{aldric}]. {b} left.",
    )
    assert len(rows(database, CHANGE)) == len(changes) + 1
    for entity_id in (mill, aldric, stranger):
        with database.reader.connect() as connection:
            stretch = Stretch(naming.campaign_id, entity_id=entity_id)
            [change, *_], _more = read_changes(connection, stretch, at_most=5)
        assert [(each.kind, each.thing_id) for each in change.versions] == [
            ("entity", aldric),
            ("entity", stranger),
            ("entry", naming.entry_id),
        ]


def test_a_correction_that_meets_another_adds_no_entity_and_can_be_sent_again(
    database: Database, naming: EntryCorrection, anna: UUID
) -> None:
    others = replace(naming, text="It burned down.", new_entities=[])
    correct_entry(database, others, user_id=anna)
    before, request = everything(database), a_request()

    with pytest.raises(TextChangedSinceError) as refused:
        correct_entry(database, naming, user_id=anna, request=request)

    assert everything(database) == before
    chosen = replace(naming, based_on=refused.value.position)
    correct_entry(database, chosen, user_id=anna, request=request)
    assert "Aldric" in by_title(database)


@pytest.mark.parametrize("wrong", ["not there", "archived"])
def test_a_correction_with_a_list_that_takes_no_entity_leaves_nothing(
    database: Database, naming: EntryCorrection, anna: UUID, wrong: str
) -> None:
    first, last = naming.new_entities
    [archived] = [each["id"] for each in rows(database, LIST) if each["archived"]]
    list_id, refusal = {
        "not there": (uuid7(), NoSuchListError),
        "archived": (archived, ListArchivedError),
    }[wrong]
    refused = replace(naming, new_entities=[first, replace(last, list_id=list_id)])
    before = everything(database)

    with pytest.raises(refusal):
        correct_entry(database, refused, user_id=anna, request=a_request())

    assert everything(database) == before


def test_a_correction_that_arrives_twice_at_once_adds_everything_once(
    database: Database, mill: UUID, naming: EntryCorrection, anna: UUID
) -> None:
    entities, _, _, changes = everything(database)
    request, together = a_request(), Barrier(2)

    def arrive(_: int) -> UUID:
        together.wait(timeout=30)
        return correct_entry(database, naming, user_id=anna, request=request)

    with ThreadPoolExecutor(2) as threads:
        assert list(threads.map(arrive, range(2))) == [mill, mill]

    assert len(rows(database, ENTITY)) == len(entities) + 2
    assert len(rows(database, CHANGE)) == len(changes) + 1
