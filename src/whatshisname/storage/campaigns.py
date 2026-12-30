# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The campaigns, those an admin makes and the one the notebook makes itself.

What a campaign starts with, and why, is in ``docs/design/storage.md``, A new
campaign.
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Final, Literal
from uuid import uuid7

from sqlalchemy import and_, func, select

from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import refuse_what_changed_since
from whatshisname.storage.members import (
    NewMember,
    campaigns_of,
    link_all_who_wait,
    write_new_member,
)
from whatshisname.storage.tables import CAMPAIGN, CAMPAIGN_VERSION, LIST, MEMBER

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from uuid import UUID

    from sqlalchemy import Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "first_session_number", "archived"]
"""The name of a field of a campaign that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("name", "first_session_number", "archived")
"""Each of those fields."""

_FIRST_LISTS: Final = (
    ("Quests", True),
    ("Places", False),
    ("People & things", False),
    ("Lore & rumours", False),
    ("Loot", True),
)
"""The lists a campaign starts with, in their order: the name, and whether it has a checkbox.

Written once. From then on they are the campaign's own, and no other code
knows a list by its name.
"""


class NoCampaignNameError(Exception):
    """There is no campaign yet, and nothing says what to call the first one."""


class NoSuchCampaignError(Exception):
    """The notebook has no campaign with this identifier."""


class CampaignArchivedError(Exception):
    """The campaign is archived, and this does not bring it back."""


@dataclass(frozen=True)
class NewCampaign:
    """What an admin says of a campaign they make.

    Attributes:
        name: What to call it, stored as it is.
        first_member: What to call its first member, stored as it is.
        linked_to: The user that member logs in as; None when ``waits_for``
            says who they are.
        waits_for: In place of that, the user's ``preferred_username``, not
            blank, whether anyone has it yet or not.
    """

    name: str
    first_member: str
    linked_to: UUID | None
    waits_for: str | None


@dataclass(frozen=True)
class MadeCampaign:
    """What became of a request to make a campaign.

    Attributes:
        campaign_id: The campaign.
        already_saved: Whether an earlier arrival of the same request made it.
    """

    campaign_id: UUID
    already_saved: bool


@dataclass(frozen=True)
class CampaignCorrection:
    """What a user makes different about a campaign.

    Attributes:
        campaign_id: The campaign.
        fields: The new value of each field to correct, stored as it is.
            ``archived`` says whether the campaign is no longer in use.
        based_on: The position of what the user had read, or None, as in
            ``EntityCorrection``.
    """

    campaign_id: UUID
    fields: Mapping[Correctable, str | int | bool]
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
        write_new_campaign(write, campaign_id, name)


def make_campaign(
    database: Database, new: NewCampaign, *, user_id: UUID, request: SentRequest
) -> MadeCampaign:
    """Make a campaign with its lists and its first member, once however often the request arrives.

    All of it is one change, in the new campaign's own history. Another
    campaign may have the same name.

    Args:
        database: The open database.
        new: The campaign.
        user_id: The user who makes it. That they are an admin is for the
            caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The campaign, and whether it was there already.

    Raises:
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved; ``find_campaign_made_by`` finds the campaign
            it made, if any.
        NoSuchUserError: There is no such user to link the first member to.
            Nothing is made. ``checked_link`` refuses nothing else here, where
            nobody else is a member.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = uuid7()
    try:
        with record_change(
            database, user_id=user_id, campaign_id=campaign_id, request=request
        ) as write:
            write_new_campaign(write, campaign_id, new.name)
            write_new_member(
                write, NewMember(campaign_id, new.first_member, new.linked_to, new.waits_for)
            )
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            made = connection.scalars(_campaigns_made_by(earlier.number)).one()
            return MadeCampaign(made, already_saved=True)
    return MadeCampaign(campaign_id, already_saved=False)


def write_new_campaign(write: Write, campaign_id: UUID, name: str) -> None:
    """Write a campaign as each one starts, as part of a change in its own history.

    It has the five lists of the notebook, a first session numbered 1, and
    nobody in it.

    Args:
        write: The write that makes it.
        campaign_id: The identifier it gets.
        name: What to call it.
    """
    write.add(CAMPAIGN, {"id": campaign_id, "name": name, "archived": 0, "first_session_number": 1})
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
    """Rename a campaign, give its first session another number, archive it or bring it back.

    All of it is done or none. What is refused is decided in the database
    transaction of the write, and a field that already has the value given is
    left at that, as in ``correct_entity``. Another campaign may have the same
    name. The number of every session follows from the first one's, so no
    session is written.

    An archived campaign takes one correction: ``archived`` false and nothing
    else. That also links, in the same change, each member who waits for a
    name that a user has by now (``link_all_who_wait``).

    Args:
        database: The open database.
        correction: What to correct.
        user_id: The user who corrects it. That they may is for the caller to
            know, and is not looked at again.

    Raises:
        NoSuchCampaignError: There is no such campaign.
        CampaignArchivedError: The campaign is archived, and the correction
            asks something else than to bring it back, also when it would
            change nothing. Nothing is written.
        ChangedSinceError: A field that would become different was changed
            since the user read it, or nobody can tell. Nothing is written, of
            the other fields either.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = correction.campaign_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_campaign(write.connection, campaign_id)
        if present is None:
            message = "the notebook has no such campaign"
            raise NoSuchCampaignError(message)
        if present["archived"] and correction.fields != {"archived": False}:
            message = "the campaign is archived"
            raise CampaignArchivedError(message)
        differing: dict[str, str | int | bool] = {
            name: value for name, value in correction.fields.items() if value != present[name]
        }
        if not differing:
            return
        refuse_what_changed_since(
            write.connection, CAMPAIGN_VERSION, present, differing.keys(), correction.based_on
        )
        write.change(CAMPAIGN, {"id": campaign_id, **differing})
        if present["archived"]:
            link_all_who_wait(write, campaign_id)


def find_campaigns(connection: Connection) -> Sequence[RowMapping]:
    """Find every campaign.

    Args:
        connection: What to read with.

    Returns:
        The campaigns in the order they were made, which their identifiers have.
    """
    return connection.execute(select(CAMPAIGN).order_by(CAMPAIGN.c.id)).mappings().all()


def find_campaigns_with_member_counts(connection: Connection) -> Sequence[RowMapping]:
    """Find every campaign by its name, with how many members it has.

    Nothing else of a campaign is read: an admin, whom this is for, need not
    be part of it.

    Args:
        connection: What to read with.

    Returns:
        Of each campaign its ``id``, ``name`` and ``archived``; ``members``,
        how many it has that are not archived; and ``linked_members``, how
        many of those have a user. In the order they were made, which their
        identifiers have.
    """
    in_use = and_(MEMBER.c.campaign_id == CAMPAIGN.c.id, MEMBER.c.archived == 0)
    campaigns = (
        select(
            CAMPAIGN.c.id,
            CAMPAIGN.c.name,
            CAMPAIGN.c.archived,
            # A count of a column leaves the nulls out: a campaign without members has one row.
            func.count(MEMBER.c.id).label("members"),
            func.count(MEMBER.c.user_id).label("linked_members"),
        )
        .outerjoin(MEMBER, in_use)
        .group_by(CAMPAIGN.c.id)
        .order_by(CAMPAIGN.c.id)
    )
    return connection.execute(campaigns).mappings().all()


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


def find_campaign_as_made(connection: Connection, campaign_id: UUID) -> RowMapping:
    """Find a campaign as the change that made it left it, whatever became of it since.

    Args:
        connection: What to read with.
        campaign_id: Its identifier.

    Returns:
        Its first version, with the ``change_number`` of that change.

    Raises:
        sqlalchemy.exc.NoResultFound: There never was such a campaign.
    """
    versions = select(CAMPAIGN_VERSION).where(CAMPAIGN_VERSION.c.id == campaign_id)
    first = versions.order_by(CAMPAIGN_VERSION.c.change_number).limit(1)
    return connection.execute(first).mappings().one()


def find_campaign_made_by(connection: Connection, change_number: int) -> RowMapping | None:
    """Find the campaign a request made, by the change that was made for it.

    Args:
        connection: What to read with.
        change_number: The number of the change, made for a request with a
            ``request_id``.

    Returns:
        The campaign as it is now, with its identifier as its ``campaign_id``
        too, as everything in a campaign has it; None when the request added
        something else.
    """
    made = select(CAMPAIGN, CAMPAIGN.c.id.label("campaign_id")).where(
        CAMPAIGN.c.id.in_(_campaigns_made_by(change_number))
    )
    return connection.execute(made).mappings().one_or_none()


def _campaigns_made_by(change_number: int) -> Select[UUID]:
    """Select the identifier of the campaign that the change made for a request touched.

    Only making one touches a campaign with a ``request_id``: a correction has none.
    """
    return select(CAMPAIGN_VERSION.c.id).where(CAMPAIGN_VERSION.c.change_number == change_number)
