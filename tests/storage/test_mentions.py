# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of which mentions a text is refused for, and of the titles that are read with it.

What in a text is a mention: ``tests/domain/test_mentions.py``. The rest of
adding, correcting and reading text: ``test_entries.py``.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from threading import Barrier
from typing import TYPE_CHECKING
from uuid import UUID, uuid7

import pytest

from tests.support.campaigns import add_another_campaign, add_entity_in, add_entry, add_session
from tests.support.database import a_request, rows, statements
from whatshisname.storage.changes import record_change
from whatshisname.storage.entities import NewEntity, add_entity_within, find_entities
from whatshisname.storage.entries import (
    EntryCorrection,
    FirstEntry,
    JournalEntry,
    MentionedEntity,
    NoSuchMentionedEntityError,
    TextChangedSinceError,
    TextToAdd,
    add_entity_with_first_entry,
    add_text,
    add_text_within,
    correct_entry,
    find_journal,
    find_latest_sessions,
)
from whatshisname.storage.history import Stretch, read_changes
from whatshisname.storage.reading import Position, read_notebook
from whatshisname.storage.sessions import SessionStart, find_sessions
from whatshisname.storage.tables import CHANGE, ENTITY, ENTRY, LIST, SESSION
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium

TONIGHT = date(2026, 12, 23)


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """A campaign with a list."""
    return add_another_campaign(database, 1)


@pytest.fixture
def aldric(database: Database, campaign_id: UUID) -> UUID:
    """An entity to mention."""
    return add_entity_in(database, campaign_id, title="Aldric")


@pytest.fixture
def asking(database: Database, campaign_id: UUID, aldric: UUID) -> TextToAdd:
    """What someone hears at the mill tonight about Aldric; nothing of it is saved yet."""
    mill = add_entity_in(database, campaign_id)
    tonight = add_session(database, campaign_id, on=TONIGHT)
    return TextToAdd(campaign_id, mill, tonight, f"Asked for {token(aldric)}.")


def token(entity_id: UUID) -> str:
    """A mention of this entity, as a text holds it."""
    return f"@[e:{entity_id}]"


def unknown_to(database: Database, wrong: str) -> UUID:
    """An entity that the campaign of these tests does not have."""
    if wrong == "nowhere":
        return uuid7()
    return add_entity_in(database, add_another_campaign(database, 1), title="A secret")


def only_entry(database: Database, addition: TextToAdd) -> JournalEntry:
    """Read the one entry of the entity that the text is about."""
    with database.reader.connect() as connection:
        sessions = find_sessions(connection, addition.campaign_id)
        [entry] = find_journal(connection, addition.campaign_id, addition.entity_id, sessions)
    return entry


def titles_in(entry: JournalEntry) -> list[str]:
    """The titles that are read with an entry."""
    return [each.title for each in entry.mentioned_entities]


def position(database: Database) -> Position:
    """The position of the notebook as it is now."""
    with read_notebook(database) as reading:
        return reading.position


def correction_of(database: Database, addition: TextToAdd, text: str) -> EntryCorrection:
    """The correction of that entry to this text, by someone who has read it just now."""
    entry = only_entry(database, addition)
    return EntryCorrection(addition.campaign_id, entry.id, text, position(database))


wherever = pytest.mark.parametrize("wrong", ["nowhere", "in another campaign"])


@wherever
def test_text_that_mentions_an_entity_the_campaign_lacks_is_refused_and_the_request_forgotten(
    database: Database, asking: TextToAdd, anna: UUID, wrong: str
) -> None:
    unknown = token(unknown_to(database, wrong))
    before, request = rows(database, CHANGE), a_request()

    with pytest.raises(NoSuchMentionedEntityError):
        add_text(
            database, replace(asking, text=asking.text + unknown), user_id=anna, request=request
        )

    assert (rows(database, ENTRY), rows(database, CHANGE)) == ([], before)
    assert not add_text(database, asking, user_id=anna, request=request).already_saved


@wherever
def test_nothing_is_left_of_an_entity_whose_first_entry_mentions_one_the_campaign_lacks(
    database: Database, campaign_id: UUID, anna: UUID, wrong: str
) -> None:
    unknown = token(unknown_to(database, wrong))
    [quests] = [each for each in rows(database, LIST) if each["campaign_id"] == campaign_id]
    stranger = NewEntity(campaign_id, quests["id"], "The hooded stranger", "")
    # The session it would start is not to stay either.
    first_entry = FirstEntry(SessionStart(campaign_id, None, TONIGHT), f"Asked for {unknown}.")
    tables = (ENTITY, SESSION, ENTRY, CHANGE)
    before = [rows(database, table) for table in tables]

    with pytest.raises(NoSuchMentionedEntityError):
        add_entity_with_first_entry(
            database, stranger, first_entry, user_id=anna, request=a_request()
        )

    assert [rows(database, table) for table in tables] == before


@wherever
def test_a_correction_that_mentions_an_entity_the_campaign_lacks_is_refused(
    database: Database, asking: TextToAdd, anna: UUID, wrong: str
) -> None:
    add_text(database, asking, user_id=anna, request=a_request())
    unknown = token(unknown_to(database, wrong))
    correction = correction_of(database, asking, f"{asking.text} And for {unknown}.")
    before = rows(database, CHANGE)

    # Also when the text was changed since: with the present position it would be refused again.
    for based_on in (correction.based_on, None):
        with pytest.raises(NoSuchMentionedEntityError):
            correct_entry(database, replace(correction, based_on=based_on), user_id=anna)

    assert rows(database, CHANGE) == before


def test_an_entry_is_read_with_each_entity_it_mentions_once_also_its_own(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    text = f"{token(asking.entity_id)}: {token(aldric)} knows {token(aldric)}."

    add_text(database, replace(asking, text=text), user_id=anna, request=a_request())

    entry = only_entry(database, asking)
    assert entry.text == text
    assert entry.mentioned_entities == [
        MentionedEntity(asking.entity_id, "The Old Mill"),
        MentionedEntity(aldric, "Aldric"),
    ]


def test_a_title_corrected_after_the_mention_is_the_one_that_is_read(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    add_text(database, asking, user_id=anna, request=a_request())
    with record_change(database, user_id=anna, campaign_id=asking.campaign_id) as write:
        write.change(ENTITY, {"id": aldric, "title": "Sir Aldric"})

    entry = only_entry(database, asking)

    assert (entry.text, titles_in(entry)) == (asking.text, ["Sir Aldric"])


def test_a_mention_is_no_change_of_the_mentioned_entity(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    # Changed after Aldric, so it stays above him.
    bram = add_entity_in(database, asking.campaign_id, title="Bram")

    add_text(database, asking, user_id=anna, request=a_request())

    with database.reader.connect() as connection:
        order = [each["id"] for each in find_entities(connection, asking.campaign_id)]
        sessions = find_sessions(connection, asking.campaign_id)
        latest = find_latest_sessions(connection, asking.campaign_id, sessions)
        journal = find_journal(connection, asking.campaign_id, aldric, sessions)
        history = Stretch(asking.campaign_id, entity_id=aldric)
        changes, _more = read_changes(connection, history, at_most=5)
    assert order == [asking.entity_id, bram, aldric]
    assert (list(latest), journal) == ([asking.entity_id], [])
    # The one that added it.
    assert len(changes) == 1


def test_a_text_can_mention_an_entity_that_the_same_write_added(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    [quests] = {each["list_id"] for each in rows(database, ENTITY)}
    bram = NewEntity(asking.campaign_id, quests, "Bram", "")

    with record_change(database, user_id=anna, campaign_id=asking.campaign_id) as write:
        both = f"{token(add_entity_within(write, bram))} and {token(aldric)}"
        add_text_within(write, replace(asking, text=both))

    assert titles_in(only_entry(database, asking)) == ["Bram", "Aldric"]


def test_a_correction_keeps_adds_and_drops_mentions(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    bram, carla = (
        add_entity_in(database, asking.campaign_id, title=title) for title in ("Bram", "Carla")
    )
    both = replace(asking, text=f"{token(aldric)} and {token(bram)}.")
    add_text(database, both, user_id=anna, request=a_request())

    for text, titles in (
        (f"{token(carla)} and {token(bram)}.", ["Carla", "Bram"]),
        ("Nobody.", []),
    ):
        correct_entry(database, correction_of(database, asking, text), user_id=anna)
        assert titles_in(only_entry(database, asking)) == titles


def test_a_refused_correction_has_the_present_titles_of_the_text_it_would_overwrite(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    mill = replace(asking, text="It creaks.")
    add_text(database, mill, user_id=anna, request=a_request())
    correction = correction_of(database, asking, "It burns.")
    add_text(database, asking, user_id=anna, request=a_request())
    with record_change(database, user_id=anna, campaign_id=asking.campaign_id) as write:
        write.change(ENTITY, {"id": aldric, "title": "Sir Aldric"})

    with pytest.raises(TextChangedSinceError) as refused:
        correct_entry(database, correction, user_id=anna)

    assert refused.value.present == {"text": f"It creaks.\n\n{asking.text}"}
    assert refused.value.mentioned_entities == [MentionedEntity(aldric, "Sir Aldric")]
    assert refused.value.position == position(database)


@wherever
def test_an_old_text_with_what_looks_like_a_mention_stays_and_can_be_added_to(
    database: Database, asking: TextToAdd, anna: UUID, wrong: str
) -> None:
    # As it was saved when nothing looked at it.
    old = f"Copied {token(unknown_to(database, wrong))}."
    add_entry(
        database,
        asking.campaign_id,
        entity_id=asking.entity_id,
        session_id=rows(database, SESSION)[0]["id"],
        text=old,
    )

    read = only_entry(database, asking)
    # The same text is no correction, and is not looked at.
    correct_entry(database, correction_of(database, asking, old), user_id=anna)
    add_text(database, asking, user_id=anna, request=a_request())

    # Not the title that it has in the other campaign.
    assert (read.text, read.mentioned_entities) == (old, [])
    more = only_entry(database, asking)
    assert (more.text, titles_in(more)) == (f"{old}\n\n{asking.text}", ["Aldric"])
    # A correction has to put it right.
    correction = correction_of(database, asking, f"{old} Or not.")
    with pytest.raises(NoSuchMentionedEntityError):
        correct_entry(database, correction, user_id=anna)
    correct_entry(database, correction_of(database, asking, "Copied."), user_id=anna)


def test_a_repeat_of_a_text_with_a_mention_adds_nothing(
    database: Database, asking: TextToAdd, anna: UUID
) -> None:
    request = a_request()
    first = add_text(database, asking, user_id=anna, request=request)

    again = add_text(database, asking, user_id=anna, request=request)

    assert again == replace(first, already_saved=True)
    entry = only_entry(database, asking)
    assert (entry.text, titles_in(entry)) == (asking.text, ["Aldric"])


def test_two_users_who_mention_at_once_both_keep_their_mention(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    bram = find_or_add_user(database, issuer="https://login.example.org", subject="b")
    typed, together = {anna: token(aldric), bram: token(asking.entity_id)}, Barrier(2)

    def arrive(user_id: UUID) -> None:
        """Add what this user typed."""
        addition = replace(asking, text=typed[user_id])
        together.wait(timeout=30)
        add_text(database, addition, user_id=user_id, request=a_request())

    with ThreadPoolExecutor(2) as threads:
        list(threads.map(arrive, typed))

    entry = only_entry(database, asking)
    assert sorted(entry.text.split("\n\n")) == sorted(typed.values())
    assert sorted(titles_in(entry)) == ["Aldric", "The Old Mill"]


def test_a_text_can_mention_more_entities_than_a_statement_takes_parameters(
    database: Database, asking: TextToAdd, aldric: UUID, anna: UUID
) -> None:
    # In the image that is 32,766: docs/design/reference/sqlite-in-the-image.md.
    nobody = " ".join(token(uuid7()) for _ in range(33_000))

    with pytest.raises(NoSuchMentionedEntityError):
        add_text(database, replace(asking, text=nobody), user_id=anna, request=a_request())

    long = " ".join([token(aldric)] * 33_000)
    add_text(database, replace(asking, text=long), user_id=anna, request=a_request())
    entry = only_entry(database, asking)
    assert (len(entry.text), titles_in(entry)) == (len(long), ["Aldric"])


def test_more_mentions_take_no_more_queries(
    database: Database, asking: TextToAdd, anna: UUID
) -> None:
    add_text(database, asking, user_id=anna, request=a_request())
    with statements(database) as for_one:
        only_entry(database, asking)
    for title in ("Bram", "Carla", "Daan"):
        mentioned = add_entity_in(database, asking.campaign_id, title=title)
        addition = replace(asking, text=token(mentioned))
        add_text(database, addition, user_id=anna, request=a_request())

    with statements(database) as for_four:
        entry = only_entry(database, asking)

    assert titles_in(entry) == ["Aldric", "Bram", "Carla", "Daan"]
    assert len(for_four) == len(for_one)
