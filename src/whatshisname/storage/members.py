# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The members of a campaign, who together are its roster."""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Final, Literal, NamedTuple
from uuid import UUID, uuid7

from sqlalchemy import exists, or_, select

from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import refuse_what_changed_since
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import CAMPAIGN, CAMPAIGN_VERSION, MEMBER, MEMBER_VERSION, USER
from whatshisname.storage.users import comparable_username, find_user_by_preferred_username

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from sqlalchemy import ColumnElement, Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "user_id", "waits_for", "archived"]
"""The name of a field of a member that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("name", "user_id", "waits_for", "archived")
"""Each of those fields."""


class NoSuchMemberError(Exception):
    """The campaign has no member with this identifier."""


class LinkRefusedError(Exception):
    """A member of the campaign cannot be linked to a user, or wait for one."""


class NoSuchUserError(LinkRefusedError):
    """The notebook has no user with this identifier."""


class AnotherMemberError(LinkRefusedError):
    """Another member of the campaign is in the way.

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
        super().__init__("another member of the campaign is in the way")
        self.member = member
        self.position = position


class UserHasAMemberError(AnotherMemberError):
    """The user has a member in the campaign already, and has at most one."""


class UsernameWaitedForError(AnotherMemberError):
    """Another member of the campaign waits for the same ``preferred_username``."""


class MemberIsLinkedError(LinkRefusedError):
    """The member is linked to another user, who has to be unlinked first."""


class Link(NamedTuple):
    """Whom a member is linked to, or whom they wait for: one of the two, or neither.

    The names are those of the columns of ``MEMBER``.

    Attributes:
        user_id: The user they are linked to.
        waits_for: The ``preferred_username`` they wait for, which no user has
            yet, without the spaces around it.
    """

    user_id: UUID | None = None
    waits_for: str | None = None


@dataclass(frozen=True)
class NewMember:
    """What a user says of a member they add.

    Attributes:
        campaign_id: The campaign whose roster they are added to.
        name: What to call them there, stored as it is.
        linked_to: The user they log in as; None for a member without one.
        waits_for: In place of that, the ``preferred_username`` of the user
            they log in as, not blank, whether anyone has it yet or not; None
            for none.
    """

    campaign_id: UUID
    name: str
    linked_to: UUID | None = None
    waits_for: str | None = None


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
            ``user_id``, the user to link or None to unlink the one they have;
            of ``waits_for``, a ``preferred_username``, not blank, or None to
            wait for nobody; and of ``archived``, whether they are no longer
            in use. Of the first two at most one is not None.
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
    """Add a member, once however often the request arrives.

    They have a user, wait for one, or neither. A name to wait for that a user
    has already links them to that user.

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
        LinkRefusedError: They cannot be linked or wait, as in
            ``checked_link``. Nobody is added.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    try:
        with record_change(
            database, user_id=user_id, campaign_id=new.campaign_id, request=request
        ) as write:
            member_id = write_new_member(write, new)
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            added = connection.scalars(_members_added_by(earlier.number)).one()
            return AddedMember(added, already_saved=True)
    return AddedMember(member_id, already_saved=False)


def write_new_member(write: Write, new: NewMember) -> UUID:
    """Write a member who is not there yet, as part of a change.

    Args:
        write: The write that adds them, alone or together with their campaign.
        new: The member.

    Returns:
        Their identifier.

    Raises:
        LinkRefusedError: They cannot be linked or wait, as in ``checked_link``.
    """
    member_id = uuid7()
    link = find_link(write.connection, new.linked_to, new.waits_for)
    write.add(
        MEMBER,
        {
            "id": member_id,
            "campaign_id": new.campaign_id,
            "name": new.name,
            **checked_link(write, new.campaign_id, link),
            "archived": 0,
        },
    )
    return member_id


def correct_member(database: Database, correction: MemberCorrection, *, user_id: UUID) -> None:
    """Rename, link, unlink or archive a member, have them wait, or bring them back.

    All of it is done or none. What is refused is decided in the database
    transaction of the write, and a field that already has the value given is
    left at that, as in ``correct_entity``. The user may be the member's own,
    also when no other member of the campaign then has a user.

    A link and a name to wait for take each other's place, so either makes
    both fields different when the other is there. A name that a user has
    already is a link to that user.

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
        LinkRefusedError: They cannot be linked or wait, as in
            ``checked_link``. Nothing is written then either. A user they have
            is replaced only when the correction unlinks that one as well.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id, member_id = correction.campaign_id, correction.member_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_member(write.connection, campaign_id, member_id)
        if present is None:
            message = "the campaign has no such member"
            raise NoSuchMemberError(message)
        fields = correction.fields
        link = _link_asked_for(write.connection, fields)
        left: dict[Correctable, Any] = dict(fields)
        if link is not None:
            left |= {"user_id": link.user_id, "waits_for": link.waits_for}
        differing: dict[str, Any] = {
            name: value for name, value in left.items() if value != present[name]
        }
        if not differing:
            return
        refuse_what_changed_since(
            write.connection, MEMBER_VERSION, present, differing.keys(), correction.based_on
        )
        if link is not None and not differing.keys().isdisjoint(link._fields):
            unlinks = "user_id" in fields and fields["user_id"] is None
            instead_of = None if unlinks else present["user_id"]
            checked_link(write, campaign_id, link, member_id=member_id, instead_of=instead_of)
        write.change(MEMBER, {"id": member_id, **differing})


def _link_asked_for(
    connection: Connection, fields: Mapping[Correctable, str | UUID | bool | None]
) -> Link | None:
    """Find what a correction puts in the place of a member's link and of whom they wait for.

    None when it puts nothing there: it leaves both alone, or takes away the
    one it names, or both.
    """
    user_id: Any = fields.get("user_id")
    waits_for: Any = fields.get("waits_for")
    if user_id is None and waits_for is None:
        return None
    return find_link(connection, user_id, waits_for)


def find_link(connection: Connection, user_id: UUID | None, waits_for: str | None) -> Link:
    """Find what a member gets who is to be linked to a user, or to wait for a name.

    A name that a user has means that user, whether or not whoever typed it
    is shown them (the owner on #745, 29 December 2026). Whether it can be done is
    for ``checked_link`` to say.

    Args:
        connection: That of the write that goes on to add or change the member.
        user_id: The user to link; None for none.
        waits_for: In place of that, a ``preferred_username`` as a person
            typed it, not blank; None for none.

    Returns:
        A link to the user, or the name without the spaces around it, which
        make no difference to whose it is. Capitals are kept as typed.
    """
    if waits_for is None:
        return Link(user_id=user_id)
    known = find_user_by_preferred_username(connection, waits_for)
    if known is not None:
        return Link(user_id=known.id)
    return Link(waits_for=waits_for.strip())


def checked_link(
    write: Write,
    campaign_id: UUID,
    link: Link,
    *,
    member_id: UUID | None = None,
    instead_of: UUID | None = None,
) -> dict[str, UUID | str | None]:
    """Give what to write of a member to link them to a user or have them wait, or refuse it.

    No other write comes between this and that one, so what it finds still holds.

    Args:
        write: The write that goes on to add or change the member.
        campaign_id: The campaign whose roster they are on.
        link: The user to link or the name to wait for, or neither, as
            ``find_link`` gives it.
        member_id: The member; None for one who is still to be added.
        instead_of: Another user, whom the member is linked to now and whom
            nobody asked to unlink, if any.

    Returns:
        Both columns of ``MEMBER`` that say whom they are linked to or wait
        for: a link takes the name away.

    Raises:
        NoSuchUserError: There is no such user.
        UserHasAMemberError: The user has a member in the campaign.
        UsernameWaitedForError: Another member there waits for the name. This
            and the one before are said first when the member is linked too,
            since unlinking that member would then put someone out for nothing.
        MemberIsLinkedError: The member is linked to ``instead_of``.
    """
    if link.user_id is not None:
        _refuse_a_user_with_a_member(write.connection, campaign_id, link.user_id)
    elif link.waits_for is not None:
        _refuse_a_name_waited_for(write.connection, campaign_id, link.waits_for, member_id)
    else:
        return link._asdict()
    if instead_of is not None:
        message = "the member is linked to another user"
        raise MemberIsLinkedError(message)
    return link._asdict()


def _refuse_a_user_with_a_member(connection: Connection, campaign_id: UUID, user_id: UUID) -> None:
    """Raise when the user has a member in the campaign, or there is no such user."""
    if connection.scalar(select(USER.c.id).where(USER.c.id == user_id)) is None:
        message = "the notebook has no such user"
        raise NoSuchUserError(message)
    # Archived or not: the user has at most one of either.
    theirs = select(MEMBER).where(MEMBER.c.campaign_id == campaign_id, MEMBER.c.user_id == user_id)
    member = connection.execute(theirs).mappings().one_or_none()
    if member is not None:
        raise UserHasAMemberError(member, read_position(connection))


def _refuse_a_name_waited_for(
    connection: Connection, campaign_id: UUID, waits_for: str, member_id: UUID | None
) -> None:
    """Raise when a member of the campaign other than this one waits for the name.

    No key of the table holds this: SQLite would compare the names as they
    were typed.
    """
    for member in _who_wait_for(connection, waits_for, campaign_id):
        if member["id"] != member_id:
            raise UsernameWaitedForError(member, read_position(connection))


def _who_wait_for(
    connection: Connection, preferred_username: str, campaign_id: UUID | None = None
) -> list[RowMapping]:
    """Find the members who wait for a name, archived or not: at most one in a campaign.

    None for the campaign looks in all of them.
    """
    waiting = select(MEMBER).where(MEMBER.c.waits_for.is_not(None)).order_by(MEMBER.c.id)
    if campaign_id is not None:
        waiting = waiting.where(MEMBER.c.campaign_id == campaign_id)
    sought = comparable_username(preferred_username)
    return [
        member
        for member in connection.execute(waiting).mappings()
        if comparable_username(member["waits_for"]) == sought
    ]


def find_campaigns_waiting_for(connection: Connection, preferred_username: str) -> list[UUID]:
    """Find the campaigns in which a member, archived or not, waits for a name.

    Args:
        connection: What to read with.
        preferred_username: The name, as the login service gives it.

    Returns:
        The identifiers of the campaigns, by the member who was added first.
    """
    return [member["campaign_id"] for member in _who_wait_for(connection, preferred_username)]


def link_who_waits(
    database: Database, campaign_id: UUID, *, user_id: UUID, preferred_username: str
) -> None:
    """Link the member of a campaign who waits for a name to the user who logged in with it.

    It is a change that the notebook itself makes. Whether there is anything
    to link is looked at in its own database transaction. There is not, and
    then no change is recorded, when nobody there waits for the name any
    longer, when the user has a member there already, archived or not, and
    when the campaign is archived. In the last two cases the one who waits
    goes on waiting. Bringing an archived campaign back looks for their user
    again (``link_all_who_wait``).

    Args:
        database: The open database.
        campaign_id: The campaign.
        user_id: The user who logged in.
        preferred_username: The name they have at the login service.

    Raises:
        NoSuchUserError: There is no such user.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        in_use = select(CAMPAIGN.c.id).where(CAMPAIGN.c.id == campaign_id, CAMPAIGN.c.archived == 0)
        if write.connection.scalar(in_use) is None:
            return
        for member in _who_wait_for(write.connection, preferred_username, campaign_id):
            _link_unless_the_user_has_a_member(write, member, user_id)


def link_all_who_wait(write: Write, campaign_id: UUID) -> None:
    """Link each member of a campaign who waits for a name that a user has by now.

    It is part of the change that brings the campaign back: a login while it
    was archived passed them over. A member is passed over, and goes on
    waiting, when nobody has the name yet or its user has a member there.

    Args:
        write: The write that brings the campaign back.
        campaign_id: The campaign.
    """
    waiting = select(MEMBER).where(
        MEMBER.c.campaign_id == campaign_id, MEMBER.c.waits_for.is_not(None)
    )
    for member in write.connection.execute(waiting.order_by(MEMBER.c.id)).mappings().all():
        user = find_user_by_preferred_username(write.connection, member["waits_for"])
        if user is not None:
            _link_unless_the_user_has_a_member(write, member, user.id)


def _link_unless_the_user_has_a_member(write: Write, member: RowMapping, user_id: UUID) -> None:
    """Link a member who waits, or leave them waiting when the user has a member there already."""
    link = Link(user_id=user_id)
    try:
        linked = checked_link(write, member["campaign_id"], link, member_id=member["id"])
    except UserHasAMemberError:
        return
    write.change(MEMBER, {"id": member["id"], **linked})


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
        the request added something else, a campaign with its first member
        included.

    Raises:
        sqlalchemy.exc.MultipleResultsFound: The change touched several members.
    """
    member = select(MEMBER).where(MEMBER.c.id.in_(_members_added_by(change_number)))
    return connection.execute(member).mappings().one_or_none()


def _members_added_by(change_number: int) -> Select[UUID]:
    """Select the identifiers of the members that the change made for a request touched.

    None when the request made the campaign: that is what it added.
    """
    return select(MEMBER_VERSION.c.id).where(
        MEMBER_VERSION.c.change_number == change_number,
        ~exists().where(CAMPAIGN_VERSION.c.change_number == change_number),
    )
