# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""A member who waits for the ``preferred_username`` of a user who has not logged in yet."""

from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import replace
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import pytest
from sqlalchemy.exc import IntegrityError

from tests.support.campaigns import add_another_campaign, user_named
from tests.support.database import a_request, rows
from whatshisname.storage.changes import record_change
from whatshisname.storage.engines import open_database
from whatshisname.storage.entities import ChangedSinceError
from whatshisname.storage.members import (
    LinkRefusedError,
    MemberCorrection,
    MemberIsLinkedError,
    NewMember,
    UserHasAMemberError,
    UsernameWaitedForError,
    add_member,
    correct_member,
    find_campaigns_waiting_for,
    link_who_waits,
)
from whatshisname.storage.reading import read_notebook, read_position
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.tables import CHANGE, MEMBER, MEMBER_VERSION
from whatshisname.storage.users import UserClaims, keep_claims

if TYPE_CHECKING:
    from pathlib import Path

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """A campaign without members."""
    return add_another_campaign(database)


def logged_in(database: Database, name: str) -> UUID:
    """A user who has this name at the login service."""
    user_id = user_named(database, name)
    keep_claims(database, user_id, UserClaims(None, name))
    return user_id


@pytest.fixture
def anna(database: Database) -> UUID:
    """The user who makes the changes."""
    return logged_in(database, "anna")


def added(database: Database, new: NewMember, *, by: UUID) -> UUID:
    """Add a member; gives their identifier."""
    return add_member(database, new, user_id=by, request=a_request()).member_id


def read_now(database: Database, member_id: UUID, **fields: object) -> MemberCorrection:
    """A correction by someone who has read what is there now."""
    [member] = [each for each in rows(database, MEMBER) if each["id"] == member_id]
    named: Any = fields
    with read_notebook(database) as reading:
        return MemberCorrection(member["campaign_id"], member_id, named, reading.position)


def links(database: Database) -> list[tuple[UUID | None, str | None]]:
    """The user of each member, and the name they wait for, in the order they were added."""
    return [(each["user_id"], each["waits_for"]) for each in rows(database, MEMBER)]


def refused(
    database: Database, refusal: type[LinkRefusedError], correction: MemberCorrection, by: UUID
) -> LinkRefusedError:
    """Hold that a correction is refused, and that nothing of it is saved."""
    before = rows(database, CHANGE)
    with pytest.raises(refusal) as raised:
        correct_member(database, correction, user_id=by)
    assert rows(database, CHANGE) == before
    return raised.value


def test_a_member_does_not_wait_and_have_a_user(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    both = {"id": uuid7(), "campaign_id": campaign_id, "name": "Anna", "archived": 0}

    with (
        pytest.raises(IntegrityError, match="ck_member_waits_for"),
        record_change(database, user_id=None, campaign_id=campaign_id) as write,
    ):
        write.add(MEMBER, {**both, "user_id": anna, "waits_for": "anna"})


def test_members_from_before_wait_for_nobody_and_keep_their_user(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0012")
    campaign_id, anna, member_id = uuid7(), uuid7(), uuid7()
    with closing(sqlite3.connect(path)) as older, older:
        older.execute("INSERT INTO user VALUES (?, 'https://login', 'anna')", (anna.bytes,))
        older.execute("INSERT INTO campaign VALUES (?, 'Salt', 0, 1)", (campaign_id.bytes,))
        older.execute(
            "INSERT INTO change (number, campaign_id, moment)"
            " VALUES (1, ?, '2026-12-23T20:14:07.312Z')",
            (campaign_id.bytes,),
        )
        member = (member_id.bytes, campaign_id.bytes, "Anna", anna.bytes, 0)
        older.execute("INSERT INTO member VALUES (?, ?, ?, ?, ?)", member)
        older.execute("INSERT INTO member_version VALUES (?, ?, ?, ?, ?, 1, 0)", member)

    apply_revisions(path)

    with closing(open_database(path)) as database:
        for table in (MEMBER, MEMBER_VERSION):
            [row] = rows(database, table)
            assert (row["id"], row["user_id"], row["waits_for"]) == (member_id, anna, None)


def test_a_name_nobody_has_is_kept_as_typed_without_the_spaces_around_it(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for=" Bram|b "), by=anna)
    assert links(database) == [(None, "Bram|b")]

    correct_member(database, read_now(database, member_id, waits_for=" BRAM "), user_id=anna)

    assert links(database) == [(None, "BRAM")]
    assert [each["waits_for"] for each in rows(database, MEMBER_VERSION)] == ["Bram|b", "BRAM"]


def test_a_name_that_a_user_has_links_them_at_once(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    bram, carla = logged_in(database, "bram"), logged_in(database, "carla")
    added(database, NewMember(campaign_id, "Bram", waits_for=" BRAM "), by=anna)
    member_id = added(database, NewMember(campaign_id, "Carla"), by=anna)

    late = read_now(database, member_id, waits_for="carla")
    correct_member(database, late, user_id=anna)

    assert links(database) == [(bram, None), (carla, None)]
    # Its answer was lost: she is the one it linked, so nothing is left to do.
    before = rows(database, CHANGE)
    correct_member(database, late, user_id=anna)
    assert rows(database, CHANGE) == before


def test_a_link_takes_the_name_away_and_unlinking_does_not_bring_it_back(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    # Another user than the one who was waited for.
    carla = logged_in(database, "carla")
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)

    correct_member(database, read_now(database, member_id, user_id=carla), user_id=anna)
    assert links(database) == [(carla, None)]

    correct_member(database, read_now(database, member_id, user_id=None), user_id=anna)
    assert links(database) == [(None, None)]


def test_unlinking_a_member_who_has_no_user_leaves_them_waiting(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)

    correct_member(database, read_now(database, member_id, user_id=None), user_id=anna)

    assert links(database) == [(None, "bram")]


def test_a_linked_member_waits_only_when_the_same_correction_unlinks_them(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    carla, dirk = logged_in(database, "carla"), logged_in(database, "dirk")
    member_id = added(database, NewMember(campaign_id, "Carla", linked_to=carla), by=anna)

    for name in ("bram", "dirk"):
        correction = read_now(database, member_id, waits_for=name, name="Again")
        refused(database, MemberIsLinkedError, correction, anna)

    both = read_now(database, member_id, user_id=None, waits_for="bram")
    correct_member(database, both, user_id=anna)
    assert links(database) == [(None, "bram")]

    correct_member(database, read_now(database, member_id, user_id=carla), user_id=anna)
    both = read_now(database, member_id, user_id=None, waits_for="dirk")
    correct_member(database, both, user_id=anna)
    assert links(database) == [(dirk, None)]


@pytest.mark.parametrize("archived", [0, 1])
def test_a_name_another_member_waits_for_is_refused_with_that_member(
    database: Database, campaign_id: UUID, anna: UUID, archived: int
) -> None:
    waiting = added(database, NewMember(campaign_id, "Bram", waits_for="STRASSE"), by=anna)
    correct_member(database, read_now(database, waiting, archived=archived), user_id=anna)
    # Linked as well: that the name is waited for is said first.
    member_id = added(database, NewMember(campaign_id, "Anna", linked_to=anna), by=anna)
    [first, _] = rows(database, MEMBER)
    before = rows(database, CHANGE)

    with pytest.raises(UsernameWaitedForError):
        added(database, NewMember(campaign_id, "Again", waits_for="straße"), by=anna)
    assert rows(database, CHANGE) == before
    correction = read_now(database, member_id, waits_for=" straße ")
    refusal = refused(database, UsernameWaitedForError, correction, anna)

    assert isinstance(refusal, UsernameWaitedForError)
    assert dict(refusal.member) == first
    with database.reader.connect() as connection:
        assert refusal.position == read_position(connection)


def test_one_name_is_waited_for_in_two_campaigns(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    for each in (campaign_id, add_another_campaign(database)):
        added(database, NewMember(each, "Bram", waits_for="bram"), by=anna)

    assert links(database) == [(None, "bram")] * 2


def test_a_name_of_a_user_with_a_member_is_refused_as_a_link_to_them_is(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    added(database, NewMember(campaign_id, "Anna", linked_to=anna), by=anna)
    member_id = added(database, NewMember(campaign_id, "Bram"), by=anna)

    correction = read_now(database, member_id, waits_for="Anna")
    refusal = refused(database, UserHasAMemberError, correction, anna)

    assert isinstance(refusal, UserHasAMemberError)
    assert refusal.member["user_id"] == anna


def test_a_name_someone_set_since_is_not_taken_away_unseen_by_a_link(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    carla = logged_in(database, "carla")
    member_id = added(database, NewMember(campaign_id, "Bram"), by=anna)
    link = read_now(database, member_id, user_id=carla)
    correct_member(database, replace(link, fields={"waits_for": "bram"}), user_id=anna)

    overwriting: list[Any] = [
        {"user_id": carla},
        {"waits_for": "b.bakker"},
        {"waits_for": "carla"},
    ]
    for fields in overwriting:
        with pytest.raises(ChangedSinceError) as raised:
            correct_member(database, replace(link, fields=fields), user_id=anna)
        assert raised.value.present == {"waits_for": "bram"}
    assert links(database) == [(None, "bram")]


@pytest.mark.parametrize(
    "fields",
    [{"user_id": None}, {"user_id": None, "waits_for": "b.bakker"}, {"waits_for": "b.bakker"}],
    ids=["unlink", "unlink and wait", "wait"],
)
def test_a_user_linked_since_is_not_unlinked_or_replaced_unseen(
    database: Database, campaign_id: UUID, anna: UUID, fields: dict[Any, Any]
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)
    read_before = read_now(database, member_id)
    bram = logged_in(database, "bram")
    link_who_waits(database, campaign_id, user_id=bram, preferred_username="bram")

    with pytest.raises(ChangedSinceError) as raised:
        correct_member(database, replace(read_before, fields=fields), user_id=anna)

    assert raised.value.present["user_id"] == bram
    assert links(database) == [(bram, None)]


def test_a_correction_of_something_else_is_saved_though_a_user_was_linked_since(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)
    read_before = read_now(database, member_id, name="Abraham")
    bram = logged_in(database, "bram")
    # The same name again, which is his by now, links him.
    correct_member(database, replace(read_before, fields={"waits_for": "bram"}), user_id=anna)

    correct_member(database, read_before, user_id=anna)

    assert [each["name"] for each in rows(database, MEMBER)] == ["Abraham"]
    assert links(database) == [(bram, None)]


def test_the_name_of_the_user_a_member_has_leaves_them_linked_also_when_it_unlinks(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member_id = added(database, NewMember(campaign_id, "Anna", linked_to=anna), by=anna)
    before = rows(database, CHANGE)

    both = read_now(database, member_id, user_id=None, waits_for=" ANNA ")
    correct_member(database, both, user_id=anna)

    assert links(database) == [(anna, None)]
    assert rows(database, CHANGE) == before


@pytest.mark.parametrize("archived", [0, 1])
def test_who_waits_is_linked_to_the_user_who_logs_in_by_a_change_of_the_notebooks_own(
    database: Database, campaign_id: UUID, anna: UUID, archived: int
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="STRASSE"), by=anna)
    correct_member(database, read_now(database, member_id, archived=archived), user_id=anna)
    added(database, NewMember(campaign_id, "Carla", waits_for="carla"), by=anna)
    [waiting, carla] = rows(database, MEMBER)
    before = rows(database, CHANGE)
    bram = logged_in(database, "straße")

    link_who_waits(database, campaign_id, user_id=bram, preferred_username=" straße ")

    assert rows(database, MEMBER) == [{**waiting, "user_id": bram, "waits_for": None}, carla]
    [change] = [
        each for each in rows(database, CHANGE) if each["campaign_id"] and each not in before
    ]
    assert (change["campaign_id"], change["user_id"]) == (campaign_id, None)


def test_the_campaigns_where_a_name_is_waited_for_are_found(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    another, without = add_another_campaign(database), add_another_campaign(database)
    added(database, NewMember(campaign_id, "Bram", waits_for="Bram"), by=anna)
    added(database, NewMember(another, "Abraham", waits_for="bram"), by=anna)
    added(database, NewMember(without, "Bram", waits_for="b.bakker"), by=anna)

    with database.reader.connect() as connection:
        assert find_campaigns_waiting_for(connection, " BRAM ") == [campaign_id, another]


@pytest.mark.parametrize("archived", [0, 1])
def test_who_waits_is_passed_over_while_the_user_has_another_member(
    database: Database, campaign_id: UUID, anna: UUID, archived: int
) -> None:
    added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)
    bram = logged_in(database, "bram")
    other = added(database, NewMember(campaign_id, "Abraham", linked_to=bram), by=anna)
    correct_member(database, read_now(database, other, archived=archived), user_id=anna)
    before = rows(database, CHANGE)

    link_who_waits(database, campaign_id, user_id=bram, preferred_username="bram")

    assert links(database) == [(None, "bram"), (bram, None)]
    assert rows(database, CHANGE) == before

    # Unlinking that one links nobody by itself; the next login does.
    correct_member(database, read_now(database, other, user_id=None), user_id=anna)
    assert links(database) == [(None, "bram"), (None, None)]
    link_who_waits(database, campaign_id, user_id=bram, preferred_username="bram")
    assert links(database) == [(bram, None), (None, None)]


def test_a_login_passes_an_archived_campaign_over(database: Database, anna: UUID) -> None:
    archived_id = add_another_campaign(database, archived=1)
    added(database, NewMember(archived_id, "Bram", waits_for="bram"), by=anna)
    bram = logged_in(database, "bram")
    before = rows(database, CHANGE)

    link_who_waits(database, archived_id, user_id=bram, preferred_username="bram")

    assert links(database) == [(None, "bram")]
    assert rows(database, CHANGE) == before


def test_a_login_changes_nothing_where_nobody_waits_for_the_name_any_longer(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    member_id = added(database, NewMember(campaign_id, "Bram", waits_for="bram"), by=anna)
    another = add_another_campaign(database)
    added(database, NewMember(another, "Bram", waits_for="bram"), by=anna)
    correct_member(database, read_now(database, member_id, waits_for=None), user_id=anna)
    bram = logged_in(database, "bram")
    before = rows(database, CHANGE)

    link_who_waits(database, campaign_id, user_id=bram, preferred_username="bram")

    assert links(database) == [(None, None), (None, "bram")]
    assert rows(database, CHANGE) == before
