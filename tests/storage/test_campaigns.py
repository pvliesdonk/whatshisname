# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The campaign the notebook makes itself, what records it, and correcting a campaign."""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING, Any
from uuid import uuid7

import pytest
from sqlalchemy import event
from sqlalchemy.exc import IntegrityError

from tests.support.campaigns import add_another_campaign, add_member
from tests.support.database import rows
from whatshisname.storage.campaigns import (
    CampaignArchivedError,
    CampaignCorrection,
    NoCampaignNameError,
    NoSuchCampaignError,
    correct_campaign,
    make_first_campaign,
)
from whatshisname.storage.changes import record_change
from whatshisname.storage.entities import ChangedSinceError
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.tables import (
    CAMPAIGN,
    CAMPAIGN_VERSION,
    CHANGE,
    LIST,
    LIST_VERSION,
    MEMBER,
    MEMBER_VERSION,
)
from whatshisname.storage.users import UserClaims, find_or_add_user, keep_claims

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium


def without_ids(row: dict[str, Any]) -> dict[str, Any]:
    """A row without the identifiers, which differ in every notebook."""
    return {name: value for name, value in row.items() if name not in {"id", "campaign_id"}}


def test_the_first_campaign_has_its_name_and_five_lists(database: Database) -> None:
    make_first_campaign(database, "The Salt Road")

    [campaign] = rows(database, CAMPAIGN)
    assert without_ids(campaign) == {
        "name": "The Salt Road",
        "archived": 0,
        "first_session_number": 1,
    }
    lists = rows(database, LIST)
    assert {each["campaign_id"] for each in lists} == {campaign["id"]}
    assert [without_ids(each) for each in sorted(lists, key=lambda each: each["place"])] == [
        {"name": name, "place": place, "has_checkbox": has_checkbox, "archived": 0}
        for place, name, has_checkbox in [
            (1, "Quests", 1),
            (2, "Places", 0),
            (3, "People & things", 0),
            (4, "Lore & rumours", 0),
            (5, "Loot", 1),
        ]
    ]


def test_it_is_one_change_of_the_notebooks_own_in_the_campaigns_history(
    database: Database,
) -> None:
    make_first_campaign(database, "The Salt Road")

    [campaign] = rows(database, CAMPAIGN)
    [change] = rows(database, CHANGE)
    assert (change["campaign_id"], change["user_id"]) == (campaign["id"], None)
    recorded = {"change_number": change["number"], "removed": 0}
    assert rows(database, CAMPAIGN_VERSION) == [{**campaign, **recorded}]
    assert rows(database, LIST_VERSION) == [{**each, **recorded} for each in rows(database, LIST)]


@pytest.mark.parametrize("name", ["Another", None])
def test_where_there_is_a_campaign_nothing_happens(database: Database, name: str | None) -> None:
    make_first_campaign(database, "The Salt Road")

    make_first_campaign(database, name)

    assert [each["name"] for each in rows(database, CAMPAIGN)] == ["The Salt Road"]
    assert len(rows(database, LIST)) == 5
    assert len(rows(database, CHANGE)) == 1


def test_without_a_campaign_and_a_name_nothing_is_written(database: Database) -> None:
    with pytest.raises(NoCampaignNameError):
        make_first_campaign(database, None)

    assert rows(database, CHANGE) == []


def test_one_that_is_cut_off_leaves_nothing_and_is_made_whole_the_next_time(
    database: Database,
) -> None:
    class CutOffError(Exception):
        """Stands for what ends the server between two statements."""

    def cut_off(_connection: object, _cursor: object, statement: str, *_: object) -> None:
        if statement.startswith("INSERT INTO list_version"):
            raise CutOffError

    event.listen(database.writer, "before_cursor_execute", cut_off)
    with pytest.raises(CutOffError):
        make_first_campaign(database, "The Salt Road")
    event.remove(database.writer, "before_cursor_execute", cut_off)
    left = [rows(database, table) for table in (CAMPAIGN, LIST, CHANGE)]

    make_first_campaign(database, "The Salt Road")

    assert left == [[], [], []]
    assert len(rows(database, LIST)) == 5


def test_no_change_touches_a_campaign_other_than_its_own(database: Database) -> None:
    make_first_campaign(database, "The Salt Road")
    [campaign] = rows(database, CAMPAIGN)
    [quests, *_] = rows(database, LIST)

    for table, row in ((CAMPAIGN, campaign), (LIST, quests)):
        for another in (uuid7(), None):
            with (
                pytest.raises(IntegrityError, match="FOREIGN KEY"),
                record_change(database, user_id=None, campaign_id=another) as write,
            ):
                write.change(table, {"id": row["id"], "name": "Renamed"})

    assert len(rows(database, CHANGE)) == 1


@pytest.fixture
def anna(database: Database) -> UUID:
    """A user."""
    return find_or_add_user(database, issuer="https://login.example.org", subject="a")


@pytest.fixture
def renaming(database: Database) -> CampaignCorrection:
    """The Salt Road gets another name; nothing of it is saved yet."""
    make_first_campaign(database, "The Salt Road")
    [campaign] = rows(database, CAMPAIGN)
    with read_notebook(database) as reading:
        return CampaignCorrection(campaign["id"], {"name": "The Salt Sea"}, reading.position)


def test_a_correction_changes_only_the_field_it_names_as_one_change(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    [before] = rows(database, CAMPAIGN)

    correct_campaign(database, renaming, user_id=anna)
    correct_campaign(database, replace(renaming, fields={"first_session_number": 0}), user_id=anna)

    renamed, numbered = rows(database, CHANGE)[-2:]
    assert [(each["campaign_id"], each["user_id"]) for each in (renamed, numbered)] == [
        (renaming.campaign_id, anna)
    ] * 2
    # From one read: the two do not meet.
    after = {**before, "name": "The Salt Sea"}
    assert rows(database, CAMPAIGN_VERSION)[1:] == [
        {**after, "change_number": renamed["number"], "removed": 0},
        {**after, "first_session_number": 0, "change_number": numbered["number"], "removed": 0},
    ]


def test_a_correction_that_arrives_twice_succeeds_and_changes_nothing(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    correct_campaign(database, renaming, user_id=anna)
    before = rows(database, CHANGE)

    correct_campaign(database, renaming, user_id=anna)

    assert rows(database, CHANGE) == before


def test_a_field_changed_since_is_refused_with_its_value_now_and_nothing_is_saved(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    correct_campaign(database, renaming, user_id=anna)
    before = rows(database, CHANGE)

    both = replace(renaming, fields={"name": "The Salt Lake", "first_session_number": 0})
    with pytest.raises(ChangedSinceError) as refused:
        correct_campaign(database, both, user_id=anna)

    assert refused.value.present == {"name": "The Salt Sea"}
    assert rows(database, CHANGE) == before


def test_two_campaigns_may_have_one_name(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    add_another_campaign(database)

    correct_campaign(database, replace(renaming, fields={"name": "Another"}), user_id=anna)

    assert [each["name"] for each in rows(database, CAMPAIGN)] == ["Another", "Another"]


def test_there_is_nothing_to_correct_of_a_campaign_there_is_not(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    before = rows(database, CHANGE)

    with pytest.raises(NoSuchCampaignError):
        correct_campaign(database, replace(renaming, campaign_id=uuid7()), user_id=anna)

    assert rows(database, CHANGE) == before


def read_now(database: Database, campaign_id: UUID, **fields: object) -> CampaignCorrection:
    """A correction by someone who has read what is there now."""
    named: Any = fields
    with read_notebook(database) as reading:
        return CampaignCorrection(campaign_id, named, reading.position)


@pytest.fixture
def archived_id(database: Database, renaming: CampaignCorrection, anna: UUID) -> UUID:
    """The Salt Road, archived."""
    correct_campaign(database, replace(renaming, fields={"archived": True}), user_id=anna)
    return renaming.campaign_id


def test_archiving_and_bringing_back_are_each_a_change_of_that_alone(
    database: Database, archived_id: UUID, anna: UUID
) -> None:
    correct_campaign(database, read_now(database, archived_id, archived=False), user_id=anna)

    made, archived, back = rows(database, CAMPAIGN_VERSION)
    assert [each["archived"] for each in (made, archived, back)] == [0, 1, 0]
    assert {each["name"] for each in (made, archived, back)} == {"The Salt Road"}
    assert [each["user_id"] for each in rows(database, CHANGE)[-2:]] == [anna, anna]


def test_bringing_back_what_is_in_use_changes_nothing_and_links_nobody(
    database: Database, renaming: CampaignCorrection, anna: UUID
) -> None:
    add_member(database, renaming.campaign_id, name="Anna", waits_for="anna", archived=0)
    keep_claims(database, anna, UserClaims(None, "anna"))
    before = rows(database, CHANGE)

    # Also by someone whose position nobody knows any longer.
    back = replace(renaming, fields={"archived": False}, based_on=None)
    correct_campaign(database, back, user_id=anna)

    assert rows(database, CHANGE) == before


@pytest.mark.parametrize(
    "fields",
    [{"name": "II"}, {"archived": True}, {"archived": False, "first_session_number": 1}],
)
def test_an_archived_campaign_takes_nothing_but_being_brought_back(
    database: Database, archived_id: UUID, anna: UUID, fields: dict[str, Any]
) -> None:
    before = rows(database, CHANGE)

    with pytest.raises(CampaignArchivedError):
        correct_campaign(database, read_now(database, archived_id, **fields), user_id=anna)

    assert rows(database, CHANGE) == before


def test_bringing_back_links_who_waits_for_someone_who_is_here_by_now_in_the_same_change(
    database: Database, archived_id: UUID, anna: UUID
) -> None:
    bram, carla = (
        find_or_add_user(database, issuer="https://login.example.org", subject=each)
        for each in ("b", "c")
    )
    # Past the correction, which takes nothing in an archived campaign.
    for fields in (
        {"name": "Waits for Bram", "waits_for": "BRAM", "archived": 1},
        {"name": "Waits for Carla", "waits_for": "carla", "archived": 0},
        {"name": "Carla", "user_id": carla, "archived": 0},
        {"name": "Waits for nobody known", "waits_for": "dirk", "archived": 0},
        {"name": "Waits for Anna", "waits_for": "anna", "archived": 0},
    ):
        add_member(database, archived_id, **fields)
    elsewhere = add_another_campaign(database)
    add_member(database, elsewhere, name="Elsewhere", waits_for="bram", archived=0)
    for user_id, name in ((anna, "anna"), (bram, " bram "), (carla, "carla")):
        keep_claims(database, user_id, UserClaims(None, name))

    correct_campaign(database, read_now(database, archived_id, archived=False), user_id=anna)

    assert [(each["user_id"], each["waits_for"]) for each in rows(database, MEMBER)] == [
        (bram, None),
        (None, "carla"),
        (carla, None),
        (None, "dirk"),
        (anna, None),
        (None, "bram"),
    ]
    last = rows(database, CHANGE)[-1]
    assert last["user_id"] == anna
    touched = {
        table: [
            each["id"] for each in rows(database, table) if each["change_number"] == last["number"]
        ]
        for table in (CAMPAIGN_VERSION, MEMBER_VERSION)
    }
    assert touched[CAMPAIGN_VERSION] == [archived_id]
    assert len(touched[MEMBER_VERSION]) == 2


def test_bringing_back_that_is_refused_links_nobody(
    database: Database, renaming: CampaignCorrection, archived_id: UUID, anna: UUID
) -> None:
    add_member(database, archived_id, name="Anna", waits_for="anna", archived=0)
    keep_claims(database, anna, UserClaims(None, "anna"))

    # Based on a read from before it was archived.
    with pytest.raises(ChangedSinceError):
        correct_campaign(database, replace(renaming, fields={"archived": False}), user_id=anna)

    assert [each["user_id"] for each in rows(database, MEMBER)] == [None]
