# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The members of a campaign, who together are its roster."""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Final, Literal
from uuid import UUID, uuid7

from sqlalchemy import select

from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import refuse_what_changed_since
from whatshisname.storage.tables import MEMBER, MEMBER_VERSION

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from sqlalchemy import Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "archived"]
"""The name of a field of a member that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("name", "archived")
"""Each of those fields."""


class NoSuchMemberError(Exception):
    """The campaign has no member with this identifier."""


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


@dataclass(frozen=True)
class MemberCorrection:
    """What a user makes different about a member.

    Attributes:
        campaign_id: The campaign whose roster they are on.
        member_id: The member, who may be archived.
        fields: The new value of each field to correct, stored as it is; of
            ``archived``, whether they are no longer in use.
        based_on: The position of what the user had read, or None, as in
            ``EntityCorrection``.
    """

    campaign_id: UUID
    member_id: UUID
    fields: Mapping[Correctable, str | bool]
    based_on: Position | None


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


def correct_member(database: Database, correction: MemberCorrection, *, user_id: UUID) -> None:
    """Rename a member, archive them or bring them back, or do none of it.

    What is refused is decided in the database transaction of the write, and a
    field that already has the value given is left at that, as in
    ``correct_entity``. The user may be the member's own, also when no other
    member of the campaign then has a user.

    Args:
        database: The open database.
        correction: What to correct.
        user_id: The user who corrects it. That they may is for the caller to
            know, and is not looked at again: whoever is put out meanwhile
            still makes this change.

    Raises:
        NoSuchMemberError: The campaign has no such member.
        ChangedSinceError: A field that would become different was changed
            since the user read it, or nobody can tell. Nothing is written, of
            the other fields either.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id, member_id = correction.campaign_id, correction.member_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_member(write.connection, campaign_id, member_id)
        if present is None:
            message = "the campaign has no such member"
            raise NoSuchMemberError(message)
        differing: dict[str, Any] = {
            name: value for name, value in correction.fields.items() if value != present[name]
        }
        if not differing:
            return
        refuse_what_changed_since(
            write.connection, MEMBER_VERSION, present, differing.keys(), correction.based_on
        )
        write.change(MEMBER, {"id": member_id, **differing})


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


def find_member(connection: Connection, campaign_id: UUID, member_id: UUID) -> RowMapping | None:
    """Find one member of a campaign, archived or not.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        member_id: The member's.

    Returns:
        The member, or None when the campaign has no such one.
    """
    member = select(MEMBER).where(MEMBER.c.campaign_id == campaign_id, MEMBER.c.id == member_id)
    return connection.execute(member).mappings().one_or_none()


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
