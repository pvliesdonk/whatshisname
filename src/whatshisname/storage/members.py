# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The members of a campaign, who together are its roster."""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Final, Literal
from uuid import UUID, uuid7

from sqlalchemy import or_, select

from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import refuse_what_changed_since
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import MEMBER, MEMBER_VERSION, USER

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from sqlalchemy import ColumnElement, Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "user_id", "archived"]
"""The name of a field of a member that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("name", "user_id", "archived")
"""Each of those fields."""


class NoSuchMemberError(Exception):
    """The campaign has no member with this identifier."""


class LinkRefusedError(Exception):
    """A user cannot be linked to a member of the campaign."""


class NoSuchUserError(LinkRefusedError):
    """The notebook has no user with this identifier."""


class UserHasAMemberError(LinkRefusedError):
    """The user has a member in the campaign already, and has at most one.

    Attributes:
        member: That member, archived or not, as they are now.
        position: Up to which change that is true.
    """

    def __init__(self, member: RowMapping, position: Position) -> None:
        """Keep which member it is.

        Args:
            member: The member.
            position: Up to which change it is as given.
        """
        super().__init__("the user has a member in the campaign already")
        self.member = member
        self.position = position


class MemberIsLinkedError(LinkRefusedError):
    """The member is linked to another user, who has to be unlinked first."""


@dataclass(frozen=True)
class NewMember:
    """What a user says of a member they add.

    Attributes:
        campaign_id: The campaign whose roster they are added to.
        name: What to call them there, stored as it is.
        linked_to: The user they log in as; None for a member without one.
    """

    campaign_id: UUID
    name: str
    linked_to: UUID | None = None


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
            ``user_id``, the user to link or None to unlink the one they have,
            and of ``archived``, whether they are no longer in use.
        based_on: The position of what the user had read, or None, as in
            ``EntityCorrection``.
    """

    campaign_id: UUID
    member_id: UUID
    fields: Mapping[Correctable, str | UUID | bool | None]
    based_on: Position | None


def add_member(
    database: Database, new: NewMember, *, user_id: UUID, request: SentRequest
) -> AddedMember:
    """Add a member, with their user or without one, once however often the request arrives.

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
        LinkRefusedError: The user cannot be linked, as in ``checked_link``.
            Nobody is added.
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
                    **checked_link(write, new.campaign_id, new.linked_to),
                    "archived": 0,
                },
            )
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            added = connection.scalars(_members_touched_by(earlier.number)).one()
            return AddedMember(added, already_saved=True)
    return AddedMember(member_id, already_saved=False)


def correct_member(database: Database, correction: MemberCorrection, *, user_id: UUID) -> None:
    """Rename, link, unlink or archive a member or bring them back, or do none of it.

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
            the other fields either. It goes before the refusal of a link.
        LinkRefusedError: The user cannot be linked, as in ``checked_link``.
            Nothing is written then either.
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
        if "user_id" in differing:
            differing |= checked_link(
                write, campaign_id, differing["user_id"], instead_of=present["user_id"]
            )
        write.change(MEMBER, {"id": member_id, **differing})


def checked_link(
    write: Write, campaign_id: UUID, user_id: UUID | None, *, instead_of: UUID | None = None
) -> dict[str, UUID | None]:
    """Give what to write of a member to link them to a user, or refuse it.

    No other write comes between this and that one, so what it finds still holds.

    Args:
        write: The write that goes on to add or change the member.
        campaign_id: The campaign whose roster they are on.
        user_id: The user to link, or None to leave the member without one.
        instead_of: Another user, whom the member is linked to now, if any.

    Returns:
        The columns of ``MEMBER`` that say whom they are linked to.

    Raises:
        NoSuchUserError: There is no such user.
        UserHasAMemberError: The user has a member in the campaign. This is
            said first when the member is linked too, since unlinking that
            member would then put someone out for nothing.
        MemberIsLinkedError: The member is linked to ``instead_of``.
    """
    if user_id is None:
        return {"user_id": None}
    if write.connection.scalar(select(USER.c.id).where(USER.c.id == user_id)) is None:
        message = "the notebook has no such user"
        raise NoSuchUserError(message)
    # Archived or not: the user has at most one of either.
    theirs = select(MEMBER).where(MEMBER.c.campaign_id == campaign_id, MEMBER.c.user_id == user_id)
    member = write.connection.execute(theirs).mappings().one_or_none()
    if member is not None:
        raise UserHasAMemberError(member, read_position(write.connection))
    if instead_of is not None:
        message = "the member is linked to another user"
        raise MemberIsLinkedError(message)
    return {"user_id": user_id}


def campaigns_of(user_id: UUID | ColumnElement[UUID]) -> Select[tuple[UUID]]:
    """Select the campaigns a user is part of.

    That takes a member who is linked to the user and is not archived: an
    archived one is no longer in use.

    Args:
        user_id: The user's identifier, or the column of a query around this
            one that has it.

    Returns:
        The query, which gives the identifiers of the campaigns.
    """
    return select(MEMBER.c.campaign_id).where(MEMBER.c.user_id == user_id, MEMBER.c.archived == 0)


def users_to_link(campaign_id: UUID, user_id: UUID) -> Select[UUID]:
    """Select the users whom someone may choose from to link one in a campaign.

    They are those with a member in it, archived or not, those who are part of
    a campaign that the one who chooses is part of, and those who are part of
    none (``docs/decisions/0021-users-found-by-name.md``).

    Args:
        campaign_id: The campaign, which the one who chooses is part of.
        user_id: The user who chooses.

    Returns:
        The query, which gives the identifiers of the users.
    """
    here = select(MEMBER.c.user_id).where(
        MEMBER.c.campaign_id == campaign_id, MEMBER.c.user_id.is_not(None)
    )
    theirs = campaigns_of(USER.c.id)
    # A query of its own: it would otherwise share its MEMBER with ``theirs`` around it.
    of_the_one_who_chooses = campaigns_of(user_id).correlate(None)
    return select(USER.c.id).where(
        or_(
            USER.c.id.in_(here),
            theirs.where(MEMBER.c.campaign_id.in_(of_the_one_who_chooses)).exists(),
            ~theirs.exists(),
        )
    )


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
