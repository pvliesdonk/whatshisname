# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Whom a member of a campaign is shown when they link a user (decision 0021)."""

from typing import TYPE_CHECKING

import pytest

from tests.support.campaigns import add_another_campaign, add_member, user_named
from tests.support.database import rows
from whatshisname.storage.campaigns import make_first_campaign
from whatshisname.storage.members import users_to_link
from whatshisname.storage.tables import CAMPAIGN

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium


@pytest.fixture
def here(database: Database) -> UUID:
    """The campaign to link someone in, in use, which Anna is part of."""
    make_first_campaign(database, "The Salt Road")
    campaign_id: UUID = rows(database, CAMPAIGN)[0]["id"]
    add_member(database, campaign_id, name="Anna", user_id=user_named(database, "anna"), archived=0)
    # A member without a user, whom no part of the question may trip over.
    add_member(database, campaign_id, name="Nobody", user_id=None, archived=0)
    return campaign_id


@pytest.fixture
def shared(database: Database) -> UUID:
    """Another campaign, archived, which Anna is part of too."""
    campaign_id = add_another_campaign(database)
    add_member(database, campaign_id, name="Anna", user_id=user_named(database, "anna"), archived=0)
    return campaign_id


@pytest.fixture
def not_annas(database: Database) -> UUID:
    """A campaign that Anna is not part of."""
    return add_another_campaign(database)


def shown_to_anna(database: Database, campaign_id: UUID) -> set[UUID]:
    """The users whom Anna is shown for this campaign."""
    with database.reader.connect() as connection:
        found = connection.scalars(users_to_link(campaign_id, user_named(database, "anna"))).all()
    assert len(found) == len(set(found))
    return set(found)


def test_the_one_who_asks_is_shown_themselves(database: Database, here: UUID) -> None:
    assert shown_to_anna(database, here) == {user_named(database, "anna")}


@pytest.mark.parametrize("archived", [0, 1], ids=["in use", "archived"])
def test_a_user_with_a_member_here_is_shown_whatever_else_they_are_part_of(
    database: Database, here: UUID, not_annas: UUID, archived: int
) -> None:
    bram = user_named(database, "bram")
    add_member(database, here, name="Bram", user_id=bram, archived=archived)
    add_member(database, not_annas, name="Bram", user_id=bram, archived=0)

    assert bram in shown_to_anna(database, here)


def test_a_user_of_another_campaign_that_the_one_who_asks_is_part_of_is_shown(
    database: Database, here: UUID, shared: UUID, not_annas: UUID
) -> None:
    bram = user_named(database, "bram")
    for campaign_id in (shared, not_annas):
        add_member(database, campaign_id, name="Bram", user_id=bram, archived=0)

    assert bram in shown_to_anna(database, here)


def test_a_user_who_is_part_of_none_is_shown(
    database: Database, here: UUID, not_annas: UUID
) -> None:
    never, put_out = user_named(database, "never"), user_named(database, "put out")
    add_member(database, not_annas, name="Put out", user_id=put_out, archived=1)

    assert {never, put_out} <= shown_to_anna(database, here)


def test_a_user_of_a_campaign_that_the_one_who_asks_is_not_part_of_is_not_shown(
    database: Database, here: UUID, shared: UUID, not_annas: UUID
) -> None:
    bram, carla, dirk = (user_named(database, name) for name in ("bram", "carla", "dirk"))
    for user_id in (bram, carla, dirk):
        add_member(database, not_annas, name="Someone", user_id=user_id, archived=0)
    # Carla was put out of the campaign she shared with Anna, and Anna out of Dirk's.
    add_member(database, shared, name="Carla", user_id=carla, archived=1)
    was_annas = add_another_campaign(database)
    add_member(database, was_annas, name="Dirk", user_id=dirk, archived=0)
    add_member(database, was_annas, name="Anna", user_id=user_named(database, "anna"), archived=1)

    assert shown_to_anna(database, here) == {user_named(database, "anna")}
