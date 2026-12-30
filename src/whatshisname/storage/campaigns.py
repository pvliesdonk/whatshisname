# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The campaigns, and the one the notebook makes itself.

What the first campaign starts with, and why, is in
``docs/design/storage.md``, The first campaign.
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Final, Literal
from uuid import uuid7

from sqlalchemy import select

from whatshisname.storage.changes import record_change
from whatshisname.storage.entities import refuse_what_changed_since
from whatshisname.storage.members import campaigns_of
from whatshisname.storage.tables import CAMPAIGN, CAMPAIGN_VERSION, LIST

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from uuid import UUID

    from sqlalchemy import Connection, RowMapping

    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "first_session_number"]
"""The name of a field of a campaign that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("name", "first_session_number")
"""Each of those fields."""

_FIRST_LISTS: Final = (
    ("Quests", True),
    ("Places", False),
    ("People & things", False),
    ("Lore & rumours", False),
    ("Loot", True),
)
"""The lists of the first campaign, in their order: the name, and whether it has a checkbox.

Written once. From then on they are the campaign's own, and no other code
knows a list by its name.
"""


class NoCampaignNameError(Exception):
    """There is no campaign yet, and nothing says what to call the first one."""


class NoSuchCampaignError(Exception):
    """The notebook has no campaign with this identifier."""


@dataclass(frozen=True)
class CampaignCorrection:
    """What a user makes different about a campaign.

    Attributes:
        campaign_id: The campaign.
        fields: The new value of each field to correct, stored as it is.
        based_on: The position of what the user had read, or None, as in
            ``EntityCorrection``.
    """

    campaign_id: UUID
    fields: Mapping[Correctable, str | int]
    based_on: Position | None


def make_first_campaign(database: Database, name: str | None) -> None:
    """Make a campaign with its lists when the notebook has none.

    All of it is one change that the notebook itself makes, in the campaign's
    own history: a server killed meanwhile leaves none of it. Where there is a
    campaign already nothing happens, and the name is not looked at.

    Args:
        database: The open database.
        name: What to call the campaign; None when nothing says.

    Raises:
        NoCampaignNameError: There is no campaign, and no name for one.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        if write.connection.scalar(select(CAMPAIGN.c.id).limit(1)) is not None:
            return
        if name is None:
            message = "there is no campaign yet, and no name for the first one"
            raise NoCampaignNameError(message)
        write.add(
            CAMPAIGN,
            {"id": campaign_id, "name": name, "archived": 0, "first_session_number": 1},
        )
        for place, (list_name, has_checkbox) in enumerate(_FIRST_LISTS, start=1):
            write.add(
                LIST,
                {
                    "id": uuid7(),
                    "campaign_id": campaign_id,
                    "name": list_name,
                    "place": place,
                    "has_checkbox": int(has_checkbox),
                    "archived": 0,
                },
            )


def correct_campaign(database: Database, correction: CampaignCorrection, *, user_id: UUID) -> None:
    """Rename a campaign, or give its first session another number.

    All of it is done or none. What is refused is decided in the database
    transaction of the write, and a field that already has the value given is
    left at that, as in ``correct_entity``. Another campaign may have the same
    name. The number of every session follows from the first one's, so no
    session is written.

    Args:
        database: The open database.
        correction: What to correct.
        user_id: The user who corrects it. That they may is for the caller to
            know, and is not looked at again.

    Raises:
        NoSuchCampaignError: There is no such campaign.
        ChangedSinceError: A field that would become different was changed
            since the user read it, or nobody can tell. Nothing is written, of
            the other field either.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = correction.campaign_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_campaign(write.connection, campaign_id)
        if present is None:
            message = "the notebook has no such campaign"
            raise NoSuchCampaignError(message)
        differing: dict[str, str | int] = {
            name: value for name, value in correction.fields.items() if value != present[name]
        }
        if not differing:
            return
        refuse_what_changed_since(
            write.connection, CAMPAIGN_VERSION, present, differing.keys(), correction.based_on
        )
        write.change(CAMPAIGN, {"id": campaign_id, **differing})


def find_campaigns(connection: Connection) -> Sequence[RowMapping]:
    """Find every campaign.

    Args:
        connection: What to read with.

    Returns:
        The campaigns in the order they were made, which their identifiers have.
    """
    return connection.execute(select(CAMPAIGN).order_by(CAMPAIGN.c.id)).mappings().all()


def find_campaigns_of(connection: Connection, user_id: UUID) -> Sequence[RowMapping]:
    """Find the campaigns a user is part of.

    Args:
        connection: What to read with.
        user_id: The user's identifier.

    Returns:
        The campaigns in the order they were made, which their identifiers have.
    """
    campaigns = select(CAMPAIGN).where(CAMPAIGN.c.id.in_(campaigns_of(user_id)))
    return connection.execute(campaigns.order_by(CAMPAIGN.c.id)).mappings().all()


def find_campaign(connection: Connection, campaign_id: UUID) -> RowMapping | None:
    """Find one campaign.

    Args:
        connection: What to read with.
        campaign_id: Its identifier.

    Returns:
        The campaign, or None when there is none.
    """
    return (
        connection.execute(select(CAMPAIGN).where(CAMPAIGN.c.id == campaign_id))
        .mappings()
        .one_or_none()
    )


def find_lists(connection: Connection, campaign_id: UUID) -> Sequence[RowMapping]:
    """Find a campaign's lists, the archived ones too.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.

    Returns:
        The lists by their place, and by their identifier where two have one place.
    """
    lists = select(LIST).where(LIST.c.campaign_id == campaign_id)
    return connection.execute(lists.order_by(LIST.c.place, LIST.c.id)).mappings().all()
