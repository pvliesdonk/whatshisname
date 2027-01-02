# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The lists of a campaign, in which the group sorts its entities."""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Final, Literal
from uuid import UUID, uuid7

from sqlalchemy import exists, select

from whatshisname.domain.text import comparable_name
from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import NoSuchListError, refuse_what_changed_since
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import CAMPAIGN_VERSION, LIST, LIST_VERSION

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from sqlalchemy import Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["name", "place", "has_checkbox", "has_nesting", "archived"]
"""The name of a field of a list that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = (
    "name",
    "place",
    "has_checkbox",
    "has_nesting",
    "archived",
)
"""Each of those fields."""


class ListNameTakenError(Exception):
    """Another list in use in the campaign has the name.

    Attributes:
        list_in_use: That list, as it is now.
        position: Up to which change that is true.
    """

    def __init__(self, list_in_use: RowMapping, position: Position) -> None:
        """Keep which list it is.

        Args:
            list_in_use: The list.
            position: Up to which change it is as given.
        """
        super().__init__("another list in use has the name")
        self.list_in_use = list_in_use
        self.position = position


class NoSuchPlaceError(Exception):
    """The place asked for is none of those of the lists in use, or the list is not to be in use."""


class LastListInUseError(Exception):
    """The list is the only one in use, and a campaign keeps one."""


@dataclass(frozen=True)
class NewList:
    """What a user says of a list they add.

    Attributes:
        campaign_id: The campaign whose list it is.
        name: What to call it, stored as it is.
        has_checkbox: Whether its entities can be done.
        has_nesting: Whether the app shows which of its entities is below which.
    """

    campaign_id: UUID
    name: str
    has_checkbox: bool
    has_nesting: bool


@dataclass(frozen=True)
class AddedList:
    """What became of a request to add a list.

    Attributes:
        list_id: The list.
        already_saved: Whether an earlier arrival of the same request added it.
    """

    list_id: UUID
    already_saved: bool


@dataclass(frozen=True)
class ListCorrection:
    """What a user makes different about a list.

    Attributes:
        campaign_id: The campaign whose list it is.
        list_id: The list.
        fields: The new value of each field to correct, stored as it is.
        based_on: The position of what the user had read, or None, as in
            ``EntityCorrection``.
    """

    campaign_id: UUID
    list_id: UUID
    fields: Mapping[Correctable, str | int | bool]
    based_on: Position | None


def add_list(database: Database, new: NewList, *, user_id: UUID, request: SentRequest) -> AddedList:
    """Add a list, once however often the request arrives.

    It stands last of the lists in use. The archived ones come after those,
    so each makes room, in the same change.

    Args:
        database: The open database.
        new: The list.
        user_id: The user who adds it. That they may is for the caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The list, and whether it was there already.

    Raises:
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved; ``find_list_added_by`` finds the list it
            added, if any.
        ListNameTakenError: Another list in use has the name. Nothing is added.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    list_id = uuid7()
    try:
        with record_change(
            database, user_id=user_id, campaign_id=new.campaign_id, request=request
        ) as write:
            lists = find_lists(write.connection, new.campaign_id)
            in_use = [each for each in lists if not each["archived"]]
            _refuse_a_name_in_use(write.connection, in_use, new.name)
            place = in_use[-1]["place"] + 1 if in_use else 1
            # No key of the table is on the place, so two may share one meanwhile.
            archived = (each for each in lists if each["archived"])
            for after, each in enumerate(archived, start=place + 1):
                write.change(LIST, {"id": each["id"], "place": after})
            write.add(
                LIST,
                {
                    "id": list_id,
                    "campaign_id": new.campaign_id,
                    "name": new.name,
                    "place": place,
                    "has_checkbox": int(new.has_checkbox),
                    "has_nesting": int(new.has_nesting),
                    "archived": 0,
                },
            )
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            added = connection.scalars(_lists_added_by(earlier.number)).one()
            return AddedList(added, already_saved=True)
    return AddedList(list_id, already_saved=False)


def correct_list(database: Database, correction: ListCorrection, *, user_id: UUID) -> None:
    """Rename a list, move it, set its checkbox and its nesting, archive it or bring it back.

    All of it is done or none. What is refused is decided in the database
    transaction of the write, and a field that already has the value given is
    left at that, as in ``correct_entity``. No entity in the list is touched.

    A move takes the lists between along, in the same change, and leaves all
    of the campaign's with places from 1 without a gap.

    An archived list goes right after those in use, so the last of them keeps
    its place. One that is brought back stands at the place given, or else
    last of those in use. The others make room, as for a move.

    An archived list can get any name, since only the names of lists in use
    have to differ. So the name of one that is brought back is looked at,
    also when it is not corrected.

    Args:
        database: The open database.
        correction: What to correct.
        user_id: The user who corrects it. That they may is for the caller to know.

    Raises:
        NoSuchListError: The campaign has no such list.
        ChangedSinceError: A field that would become different was changed
            since the user read it, or nobody can tell. Nothing is written, of
            the other fields either. It goes before the three below.
        NoSuchPlaceError: No list in use can stand at the place given, or the
            list is archived afterwards, when it has no place to choose.
            Nothing is written then either, nor for the two below.
        LastListInUseError: No other list is in use, and this one is archived.
        ListNameTakenError: The list is in use afterwards, and another one in
            use has its name.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id, list_id = correction.campaign_id, correction.list_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_list(write.connection, campaign_id, list_id)
        if present is None:
            message = "the campaign has no such list"
            raise NoSuchListError(message)
        differing: dict[str, Any] = {
            name: value for name, value in correction.fields.items() if value != present[name]
        }
        refuse_what_changed_since(
            write.connection, LIST_VERSION, present, differing.keys(), correction.based_on
        )
        lists = find_lists(write.connection, campaign_id)
        others = [each for each in lists if each["id"] != list_id]
        others_in_use = [each for each in others if not each["archived"]]
        after = {**present, **differing}
        comes_or_goes = "archived" in differing
        moves = comes_or_goes or "place" in differing
        if moves:
            after["place"] = _place_among(others_in_use, correction, archived=after["archived"])
        if comes_or_goes and after["archived"] and not others_in_use:
            message = "no other list is in use"
            raise LastListInUseError(message)
        if not after["archived"] and (comes_or_goes or "name" in differing):
            _refuse_a_name_in_use(write.connection, others_in_use, after["name"])
        if moves:
            _make_room_at(write, after["place"], others)
        if differing:
            write.change(LIST, {"id": list_id, **differing, "place": after["place"]})


def _place_among(
    others_in_use: Sequence[RowMapping], correction: ListCorrection, *, archived: bool
) -> object:
    """Find the place of a list that is moved, archived or brought back.

    Args:
        others_in_use: The other lists in use.
        correction: What to correct about it.
        archived: Whether it is archived afterwards.

    Returns:
        The place the correction gives, or else the first one after those lists.

    Raises:
        NoSuchPlaceError: The correction gives one that the list cannot have.
    """
    after_them = len(others_in_use) + 1
    place = correction.fields.get("place", after_them)
    if "place" in correction.fields and (archived or place not in range(1, after_them + 1)):
        message = "no list in use can stand at that place"
        raise NoSuchPlaceError(message)
    return place


def _make_room_at(write: Write, place: int, others: Sequence[RowMapping]) -> None:
    """Number a campaign's lists from 1, the archived ones last, and leave one place free.

    Args:
        write: The write that puts a list at that place.
        place: The place, of those of the lists in use or the first after them.
        others: The campaign's other lists, in their order.
    """
    in_order = sorted(others, key=lambda each: each["archived"])
    for number, each in enumerate(in_order, start=1):
        its_place = number if number < place else number + 1
        if its_place != each["place"]:
            write.change(LIST, {"id": each["id"], "place": its_place})


def _refuse_a_name_in_use(connection: Connection, in_use: Sequence[RowMapping], name: str) -> None:
    """Raise when one of the lists in use has the name.

    No key of the table holds this: SQLite would compare the names as they
    were typed.
    """
    sought = comparable_name(name)
    for each in in_use:
        if comparable_name(each["name"]) == sought:
            raise ListNameTakenError(each, read_position(connection))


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


def find_list(connection: Connection, campaign_id: UUID, list_id: UUID) -> RowMapping | None:
    """Find one list of a campaign, archived or not.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        list_id: The list's.

    Returns:
        The list, or None when the campaign has no such one.
    """
    one = select(LIST).where(LIST.c.campaign_id == campaign_id, LIST.c.id == list_id)
    return connection.execute(one).mappings().one_or_none()


def find_list_added_by(connection: Connection, change_number: int) -> RowMapping | None:
    """Find the list a request added, by the change that was made for it.

    Args:
        connection: What to read with.
        change_number: The number of the change, made for a request with a
            ``request_id``.

    Returns:
        The list as it is now, in whichever campaign that is; None when the
        request added something else, a campaign with its lists included.
    """
    added = select(LIST).where(LIST.c.id.in_(_lists_added_by(change_number)))
    return connection.execute(added).mappings().one_or_none()


def _lists_added_by(change_number: int) -> Select[UUID]:
    """Select the identifiers of the lists that began with a change.

    Not of every list it touched: adding one moves the archived ones up. None
    when it made the campaign, which begins with several.
    """
    before = LIST_VERSION.alias()
    return select(LIST_VERSION.c.id).where(
        LIST_VERSION.c.change_number == change_number,
        ~exists().where(before.c.id == LIST_VERSION.c.id, before.c.change_number < change_number),
        ~exists().where(CAMPAIGN_VERSION.c.change_number == change_number),
    )
