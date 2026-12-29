# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What the database holds of a campaign's members, and adding and correcting one."""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING
from uuid import UUID, uuid7

import pytest
from sqlalchemy.exc import IntegrityError

from tests.support.database import a_request, rows
from whatshisname.storage.campaigns import make_first_campaign
from whatshisname.storage.changes import record_change
from whatshisname.storage.entities import (
    ChangedSinceError,
    NewEntity,
    add_entity,
    find_entity_written_by,
)
from whatshisname.storage.members import (
    MemberCorrection,
    NewMember,
    NoSuchMemberError,
    add_member,
    correct_member,
    find_member_added_by,
    is_part_of,
)
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.tables import CAMPAIGN, CHANGE, LIST, MEMBER, MEMBER_VERSION
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium


def add_two_members(database: Database, user_id: UUID | None) -> None:
    """Add two members to the one campaign, both linked to this user, or to none."""
    [campaign] = rows(database, CAMPAIGN)
    with record_change(database, user_id=None, campaign_id=campaign["id"]) as write:
        for name in ("Anna", "Bram"):
            member = {"id": uuid7(), "campaign_id": campaign["id"], "name": name}
            write.add(MEMBER, {**member, "user_id": user_id, "archived": 0})


def test_a_user_has_at_most_one_member_in_a_campaign(database: Database) -> None:
    make_first_campaign(database, "The Salt Road")
    anna = find_or_add_user(database, issuer="https://login.example.org", subject="a")

    with pytest.raises(IntegrityError, match=r"member\.campaign_id, member\.user_id"):
        add_two_members(database, anna)

    assert rows(database, MEMBER) == []


def test_any_number_of_members_have_no_user(database: Database) -> None:
    make_first_campaign(database, "The Salt Road")

    add_two_members(database, None)

    assert len(rows(database, MEMBER)) == 2


@pytest.fixture
def campaign_id(database: Database) -> UUID:
    """The one campaign, which has no members."""
    make_first_campaign(database, "The Salt Road")
    found: UUID = rows(database, CAMPAIGN)[0]["id"]
    return found


def test_a_member_is_added_without_a_user_as_one_change_of_the_campaigns(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    added = add_member(
        database, NewMember(campaign_id, " Joost "), user_id=anna, request=a_request()
    )

    member = {
        "id": added.member_id,
        "campaign_id": campaign_id,
        "name": " Joost ",
        "user_id": None,
        "archived": 0,
    }
    assert not added.already_saved
    assert rows(database, MEMBER) == [member]
    change = rows(database, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (campaign_id, anna)
    assert rows(database, MEMBER_VERSION) == [
        {**member, "change_number": change["number"], "removed": 0}
    ]


def test_two_members_may_have_one_name_and_a_repeat_adds_neither_again(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    joost, requests = NewMember(campaign_id, "Joost"), (a_request(), a_request())
    first, second = [
        add_member(database, joost, user_id=anna, request=request) for request in requests
    ]

    again = [add_member(database, joost, user_id=anna, request=request) for request in requests]

    assert [each["id"] for each in rows(database, MEMBER)] == [first.member_id, second.member_id]
    assert all(each.already_saved for each in again)
    assert [each.member_id for each in again] == [first.member_id, second.member_id]


def test_what_a_request_added_is_found_as_the_kind_it_is_and_no_other(
    database: Database, campaign_id: UUID, anna: UUID
) -> None:
    added = add_member(database, NewMember(campaign_id, "Joost"), user_id=anna, request=a_request())
    for_the_member = rows(database, CHANGE)[-1]["number"]
    mill = NewEntity(campaign_id, rows(database, LIST)[0]["id"], "The Old Mill", "")
    add_entity(database, mill, user_id=anna, request=a_request())
    for_the_entity = rows(database, CHANGE)[-1]["number"]

    with database.reader.connect() as connection:
        found = find_member_added_by(connection, for_the_member)
        assert find_entity_written_by(connection, for_the_member) is None
        assert find_member_added_by(connection, for_the_entity) is None

    assert found is not None
    assert found["id"] == added.member_id


@pytest.fixture
def joost(database: Database, campaign_id: UUID, anna: UUID) -> MemberCorrection:
    """Joost turns out to be called Joris; nothing of it is saved yet."""
    added = add_member(database, NewMember(campaign_id, "Joost"), user_id=anna, request=a_request())
    with read_notebook(database) as reading:
        return MemberCorrection(campaign_id, added.member_id, {"name": "Joris"}, reading.position)


def test_a_correction_changes_only_the_field_it_names_as_one_change(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    [before] = rows(database, MEMBER)

    correct_member(database, joost, user_id=anna)
    correct_member(database, replace(joost, fields={"archived": True}), user_id=anna)

    renamed, archived = rows(database, CHANGE)[-2:]
    assert [(each["campaign_id"], each["user_id"]) for each in (renamed, archived)] == [
        (joost.campaign_id, anna)
    ] * 2
    # From one read: the two do not meet.
    after = {**before, "name": "Joris"}
    assert rows(database, MEMBER_VERSION)[1:] == [
        {**after, "change_number": renamed["number"], "removed": 0},
        {**after, "archived": 1, "change_number": archived["number"], "removed": 0},
    ]


def test_a_correction_that_arrives_twice_succeeds_and_changes_nothing(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    both = replace(joost, fields={"name": "Joris", "archived": True})
    correct_member(database, both, user_id=anna)
    before = rows(database, CHANGE)

    correct_member(database, both, user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_field_changed_since_is_refused_with_its_value_now_and_nothing_is_saved(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    correct_member(database, joost, user_id=anna)
    before = rows(database, CHANGE)

    with pytest.raises(ChangedSinceError) as refused:
        correct_member(
            database, replace(joost, fields={"name": "Jorn", "archived": True}), user_id=anna
        )

    assert refused.value.present == {"name": "Joris"}
    assert rows(database, CHANGE) == before


def test_an_archived_member_is_corrected_like_any_other(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    correct_member(database, replace(joost, fields={"archived": True}), user_id=anna)
    with read_notebook(database) as reading:
        now = reading.position

    correct_member(database, joost, user_id=anna)
    assert [(each["name"], each["archived"]) for each in rows(database, MEMBER)] == [("Joris", 1)]

    correct_member(database, replace(joost, fields={"archived": False}, based_on=now), user_id=anna)
    assert [(each["name"], each["archived"]) for each in rows(database, MEMBER)] == [("Joris", 0)]


def test_a_member_is_corrected_in_their_own_campaign_only(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    for elsewhere in (replace(joost, campaign_id=uuid7()), replace(joost, member_id=uuid7())):
        with pytest.raises(NoSuchMemberError):
            correct_member(database, elsewhere, user_id=anna)
    assert [each["name"] for each in rows(database, MEMBER)] == ["Joost"]


def test_what_was_let_through_before_its_user_was_put_out_is_still_saved(
    database: Database, joost: MemberCorrection, anna: UUID
) -> None:
    with record_change(database, user_id=None, campaign_id=joost.campaign_id) as write:
        write.change(MEMBER, {"id": joost.member_id, "user_id": anna, "archived": 1})
    with database.reader.connect() as connection:
        assert not is_part_of(connection, joost.campaign_id, anna)

    # The API has checked that she may before this, in another database transaction.
    correct_member(database, joost, user_id=anna)

    assert [each["name"] for each in rows(database, MEMBER)] == ["Joris"]
