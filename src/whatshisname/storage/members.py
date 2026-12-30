# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The members of a campaign, who together are its roster."""

from dataclasses import dataclass
from typing import TYPE_CHECKING
from uuid import UUID, uuid7

from sqlalchemy import select

from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.tables import MEMBER, MEMBER_VERSION

if TYPE_CHECKING:
    from collections.abc import Sequence

    from sqlalchemy import Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest
    from whatshisname.storage.engines import Database


@dataclass(frozen=True)
class NewMember:
    """What a user says of a member they add.

    Attributes:
        campaign_id: The campaign whose roster they are added to.
        name: What to call them there, stored as it is.
    """

    campaign_id: UUID
    name: str


@dataclass(frozen=True)
class AddedMember:
    """What became of a request to add a member.

    Attributes:
        member_id: The member.
        already_saved: Whether an earlier arrival of the same request added them.
    """

    member_id: UUID
    already_saved: bool


def add_member(
    database: Database, new: NewMember, *, user_id: UUID, request: SentRequest
) -> AddedMember:
    """Add a member without a user, once however often the request arrives.

    Args:
        database: The open database.
        new: The member.
        user_id: The user who adds them. That they may is for the caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The member, and whether they were there already.

    Raises:
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved; ``find_member_added_by`` finds the member it
            added, if any.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    member_id = uuid7()
    try:
        with record_change(
            database, user_id=user_id, campaign_id=new.campaign_id, request=request
        ) as write:
            write.add(
                MEMBER,
                {
                    "id": member_id,
                    "campaign_id": new.campaign_id,
                    "name": new.name,
                    "user_id": None,
                    "archived": 0,
                },
            )
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            added = connection.scalars(_members_touched_by(earlier.number)).one()
            return AddedMember(added, already_saved=True)
    return AddedMember(member_id, already_saved=False)


def campaigns_of(user_id: UUID) -> Select[tuple[UUID]]:
    """Select the campaigns a user is part of.

    That takes a member who is linked to the user and is not archived: an
    archived one is no longer in use.

    Args:
        user_id: The user's identifier.

    Returns:
        The query, which gives the identifiers of the campaigns.
    """
    return select(MEMBER.c.campaign_id).where(MEMBER.c.user_id == user_id, MEMBER.c.archived == 0)


def is_part_of(connection: Connection, campaign_id: UUID, user_id: UUID) -> bool:
    """Tell whether a user is part of a campaign.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        user_id: The user's identifier.

    Returns:
        Whether they are; False as well when there is no such campaign.
    """
    found = campaigns_of(user_id).where(MEMBER.c.campaign_id == campaign_id)
    return connection.scalar(found) is not None


def find_members(connection: Connection, campaign_id: UUID) -> Sequence[RowMapping]:
    """Find a campaign's members, the archived ones too.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.

    Returns:
        The members in the order they were added, which their identifiers have.
    """
    members = select(MEMBER).where(MEMBER.c.campaign_id == campaign_id)
    return connection.execute(members.order_by(MEMBER.c.id)).mappings().all()


def find_member_added_by(connection: Connection, change_number: int) -> RowMapping | None:
    """Find the member a request added, by the change that was made for it.

    Args:
        connection: What to read with.
        change_number: The number of the change, made for a request with a
            ``request_id``.

    Returns:
        The member as they are now, in whichever campaign that is; None when
        the request added something else.

    Raises:
        sqlalchemy.exc.MultipleResultsFound: The change touched several members.
    """
    member = select(MEMBER).where(MEMBER.c.id.in_(_members_touched_by(change_number)))
    return connection.execute(member).mappings().one_or_none()


def _members_touched_by(change_number: int) -> Select[UUID]:
    """Select the identifiers of the members a change touched."""
    return select(MEMBER_VERSION.c.id).where(MEMBER_VERSION.c.change_number == change_number)
