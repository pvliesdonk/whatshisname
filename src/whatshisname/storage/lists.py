# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The lists of a campaign, in which the group sorts its entities."""

from dataclasses import dataclass
from typing import TYPE_CHECKING
from uuid import UUID, uuid7

from sqlalchemy import exists, select

from whatshisname.domain.text import comparable_name
from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import LIST, LIST_VERSION

if TYPE_CHECKING:
    from collections.abc import Sequence

    from sqlalchemy import Connection, RowMapping, Select

    from whatshisname.storage.changes import SentRequest
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position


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


@dataclass(frozen=True)
class NewList:
    """What a user says of a list they add.

    Attributes:
        campaign_id: The campaign whose list it is.
        name: What to call it, stored as it is.
        has_checkbox: Whether its entities can be done.
    """

    campaign_id: UUID
    name: str
    has_checkbox: bool


@dataclass(frozen=True)
class AddedList:
    """What became of a request to add a list.

    Attributes:
        list_id: The list.
        already_saved: Whether an earlier arrival of the same request added it.
    """

    list_id: UUID
    already_saved: bool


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
                    "archived": 0,
                },
            )
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            added = connection.scalars(_lists_added_by(earlier.number)).one()
            return AddedList(added, already_saved=True)
    return AddedList(list_id, already_saved=False)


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
        request added something else.

    Raises:
        sqlalchemy.exc.MultipleResultsFound: The change added several lists.
    """
    added = select(LIST).where(LIST.c.id.in_(_lists_added_by(change_number)))
    return connection.execute(added).mappings().one_or_none()


def _lists_added_by(change_number: int) -> Select[UUID]:
    """Select the identifiers of the lists that began with a change.

    Not of every list it touched: adding one moves the archived ones up.
    """
    before = LIST_VERSION.alias()
    return select(LIST_VERSION.c.id).where(
        LIST_VERSION.c.change_number == change_number,
        ~exists().where(before.c.id == LIST_VERSION.c.id, before.c.change_number < change_number),
    )
