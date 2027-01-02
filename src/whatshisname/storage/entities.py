# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The entities of a campaign.

How a request that arrives twice is recognised, and when a correction is
refused, is in ``docs/design/storage.md``, A request that arrives twice and A
correction that meets another.
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Final, Literal
from uuid import UUID, uuid7

from sqlalchemy import func, select

from whatshisname.domain.order import most_recently_changed_first
from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.history import changes_of_entity, fields_changed_since
from whatshisname.storage.reading import read_position
from whatshisname.storage.tables import ENTITY, ENTITY_VERSION, ENTRY_VERSION, LIST

if TYPE_CHECKING:
    from collections.abc import Collection, Mapping, Sequence

    from sqlalchemy import Connection, RowMapping, Select, Table

    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position

type Correctable = Literal["title", "summary", "list_id", "parent_id"]
"""The name of a field of an entity that a correction may change."""

CORRECTABLE: Final[tuple[Correctable, ...]] = ("title", "summary", "list_id", "parent_id")
"""Each of those fields."""

type ParentRule = Literal["parent-in-another-list", "parent-in-a-cycle"]
"""The name of a rule about which entity can be the parent of which."""


class NoSuchEntityError(Exception):
    """The campaign has no entity with this identifier."""


class ChangedSinceError(Exception):
    """A field to correct was changed after what the user had read.

    Attributes:
        present: Each such field, with its value now.
        position: Up to which change those values are true.
    """

    def __init__(self, present: Mapping[str, Any], position: Position) -> None:
        """Keep what the user has not seen.

        Args:
            present: Each refused field, with its value now.
            position: Up to which change those values are true.
        """
        # Not the values, which would come into a log with the message.
        super().__init__(f"changed since it was read: {', '.join(present)}")
        self.present = present
        self.position = position


class NoSuchListError(Exception):
    """The campaign has no list with this identifier."""


class NoSuchParentError(Exception):
    """The campaign has no entity with the identifier that was given for a parent."""


class ImpossibleParentError(Exception):
    """An entity of the campaign cannot be the parent of this one.

    Attributes:
        rule: The rule that it would break.
    """

    def __init__(self, *, rule: ParentRule) -> None:
        """Keep which rule it is.

        Args:
            rule: The rule that the parent would break.
        """
        super().__init__(rule)
        self.rule = rule


class ListArchivedError(Exception):
    """The list is archived, so nothing is added to it or moved into it.

    Attributes:
        archived_list: That list, as it is now.
        position: Up to which change that is true.
    """

    def __init__(self, archived_list: RowMapping, position: Position) -> None:
        """Keep which list it is.

        Args:
            archived_list: The list.
            position: Up to which change it is as given.
        """
        super().__init__("the list is archived")
        self.archived_list = archived_list
        self.position = position


@dataclass(frozen=True)
class NewEntity:
    """What a user says of an entity they add.

    Attributes:
        campaign_id: The campaign it is in.
        list_id: Its list, one of that campaign's.
        title: What it is called, stored as it is.
        summary: The line that says what it is now, stored as it is; empty
            for none.
    """

    campaign_id: UUID
    list_id: UUID
    title: str
    summary: str


@dataclass(frozen=True)
class AddedEntity:
    """What became of a request to add an entity.

    Attributes:
        entity_id: The entity.
        already_saved: Whether an earlier arrival of the same request added it.
    """

    entity_id: UUID
    already_saved: bool


@dataclass(frozen=True)
class EntityCorrection:
    """What a user makes different about an entity.

    Attributes:
        campaign_id: The campaign it is in.
        entity_id: The entity.
        fields: The new value of each field to correct, stored as it is; of
            ``list_id``, the identifier of the list the entity moves to, and of
            ``parent_id``, that of the entity it is put below, None to take it
            out. Not both of these, since a move takes the entity out as well.
            That is for the caller to see to.
        based_on: The position of what the user had read; None when what they
            gave is no position this server can read. When it is unknown,
            nobody can tell what they had seen, and every field that differs
            is refused.
    """

    campaign_id: UUID
    entity_id: UUID
    fields: Mapping[Correctable, str | UUID | None]
    based_on: Position | None


def add_entity(
    database: Database, new: NewEntity, *, user_id: UUID, request: SentRequest
) -> AddedEntity:
    """Add an entity, once however often the request arrives.

    Args:
        database: The open database.
        new: The entity.
        user_id: The user who adds it. That they may is for the caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The entity, and whether it was there already.

    Raises:
        NoSuchListError: The campaign has no such list.
        ListArchivedError: The list is archived.
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved; ``find_entity_written_by`` finds the entity
            it added or wrote about, if any.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    try:
        with record_change(
            database, user_id=user_id, campaign_id=new.campaign_id, request=request
        ) as write:
            entity_id = add_entity_within(write, new)
    except RequestAlreadySavedError as earlier:
        with database.reader.connect() as connection:
            # The same request, so it added an entity and wrote no entry.
            entity_id = connection.scalars(_entities_touched_by(earlier.number)).one()
            return AddedEntity(entity_id, already_saved=True)
    return AddedEntity(entity_id, already_saved=False)


def add_entity_within(write: Write, new: NewEntity) -> UUID:
    """Add an entity as part of a change that does more, such as writing its first entry.

    Args:
        write: The write, in the history of the entity's campaign.
        new: The entity.

    Returns:
        Its identifier.

    Raises:
        NoSuchListError: The campaign has no such list.
        ListArchivedError: The list is archived.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    _check_list(write.connection, new.campaign_id, new.list_id)
    entity_id = uuid7()
    write.add(
        ENTITY,
        {
            "id": entity_id,
            "campaign_id": new.campaign_id,
            "list_id": new.list_id,
            "title": new.title,
            "summary": new.summary,
            "parent_id": None,
            "deleted": 0,
        },
    )
    return entity_id


def _check_list(connection: Connection, campaign_id: UUID, list_id: UUID) -> None:
    """Raise when no entity can come into the list.

    The table refuses a list that is not one of the campaign's too, without
    saying which of its keys was broken. It takes an archived one.

    Raises:
        NoSuchListError: The campaign has no such list.
        ListArchivedError: The list is archived.
    """
    one = select(LIST).where(LIST.c.campaign_id == campaign_id, LIST.c.id == list_id)
    found = connection.execute(one).mappings().one_or_none()
    if found is None:
        message = "the campaign has no such list"
        raise NoSuchListError(message)
    if found["archived"]:
        raise ListArchivedError(found, read_position(connection))


def _check_parent(connection: Connection, entity: RowMapping, parent_id: UUID) -> None:
    """Raise when an entity cannot be put below another.

    The table refuses a parent in another list too, without saying so. It
    takes one that is below the entity.

    Raises:
        NoSuchParentError: The entity's campaign has no such parent.
        ImpossibleParentError: The parent is in another list than the entity,
            or is the entity itself or anywhere below it.
    """
    parent = find_entity(connection, entity["campaign_id"], parent_id)
    if parent is None:
        message = "the campaign has no such entity to be a parent"
        raise NoSuchParentError(message)
    if parent["list_id"] != entity["list_id"]:
        raise ImpossibleParentError(rule="parent-in-another-list")
    if parent_id in {entity["id"], *find_all_below(connection, entity["id"])}:
        raise ImpossibleParentError(rule="parent-in-a-cycle")


def find_all_below(connection: Connection, entity_id: UUID) -> set[UUID]:
    """Find what is below an entity, to any depth.

    Args:
        connection: What to read with.
        entity_id: The entity.

    Returns:
        The identifiers of the entities below it, without its own.
    """
    below = select(ENTITY.c.id).where(ENTITY.c.parent_id == entity_id).cte("below", recursive=True)
    # UNION and not UNION ALL, which would never end in a cycle.
    below = below.union(select(ENTITY.c.id).join(below, ENTITY.c.parent_id == below.c.id))
    return set(connection.scalars(select(below.c.id)))


def correct_entity(database: Database, correction: EntityCorrection, *, user_id: UUID) -> None:
    """Correct an entity's title, summary, list or parent, or none when one was changed since.

    What is refused is decided in the database transaction of the write, so
    no other change comes between. A field that already has the value given is
    left at that, whoever gave it; when no other is left, no change is recorded.
    So an entity in an archived list is corrected like any other, also with its
    own list among the fields, and is put below another there.

    A move to another list takes everything below the entity along, as it is
    there at that moment, and what was below what stays so. The entity itself
    has no parent in its new list.

    Args:
        database: The open database.
        correction: What to correct.
        user_id: The user who corrects it. That they may is for the caller to know.

    Raises:
        NoSuchEntityError: The campaign has no such entity.
        NoSuchListError: The campaign has no such list to move it to.
        ListArchivedError: The list to move it to is archived. Like the one
            above and the two below, whatever was changed since the user read
            the entity.
        NoSuchParentError: The campaign has no such entity to put it below.
        ImpossibleParentError: It has, and that one is in another list, or is
            the entity itself or below it.
        ChangedSinceError: A field that would become different was changed
            since the user read it, or nobody can tell. Of an entity that
            moves, its parent counts as such a field, also when it has none.
            Nothing is written, of the other fields either.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id, entity_id = correction.campaign_id, correction.entity_id
    with record_change(database, user_id=user_id, campaign_id=campaign_id) as write:
        present = find_entity(write.connection, campaign_id, entity_id)
        if present is None:
            message = "the campaign has no such entity"
            raise NoSuchEntityError(message)
        differing: dict[str, Any] = {
            name: value for name, value in correction.fields.items() if value != present[name]
        }
        if not differing:
            return
        if "list_id" in differing:
            _check_list(write.connection, campaign_id, differing["list_id"])
            # Also when it has none now, so that one that was taken away since shows.
            differing["parent_id"] = None
        if differing.get("parent_id") is not None:
            _check_parent(write.connection, present, differing["parent_id"])
        refuse_what_changed_since(
            write.connection, ENTITY_VERSION, present, differing.keys(), correction.based_on
        )
        write.change(ENTITY, {"id": entity_id, **differing})
        if "list_id" in differing:
            for below_id in find_all_below(write.connection, entity_id):
                write.change(ENTITY, {"id": below_id, "list_id": differing["list_id"]})


def refuse_what_changed_since(
    connection: Connection,
    versions: Table,
    present: Mapping[str, Any] | RowMapping,
    differing: Collection[str],
    based_on: Position | None,
) -> None:
    """Raise when a correction would overwrite what its user has not seen.

    Args:
        connection: The correction's own write, in which no other change comes
            between this and what it goes on to write.
        versions: The versions table of the kind of thing it corrects.
        present: The thing as it is now, with its ``id`` and at least those fields.
        differing: The fields the correction would make different.
        based_on: The position of what the user had read, as in ``EntityCorrection``.

    Raises:
        ChangedSinceError: One of those fields was changed after that
            position, or nobody can tell.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be read.
    """
    now = read_position(connection)
    unseen = (
        fields_changed_since(connection, versions, present["id"], based_on.number)
        if based_on is not None and now.knows(based_on)
        else differing
    )
    refused = {name: present[name] for name in differing if name in unseen}
    if refused:
        raise ChangedSinceError(refused, now)


def find_entities(connection: Connection, campaign_id: UUID) -> Sequence[RowMapping]:
    """Find a campaign's entities, in every list.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.

    Returns:
        The entities, the most recently changed first, each with the number of
        its last change as ``last_change``.
    """
    changes = changes_of_entity(ENTITY.c.id).subquery()
    last_change = select(func.max(changes.c.change_number)).scalar_subquery()
    statement = select(ENTITY, last_change.label("last_change")).where(
        ENTITY.c.campaign_id == campaign_id
    )
    found = {each["id"]: each for each in connection.execute(statement).mappings()}
    order = most_recently_changed_first({key: each["last_change"] for key, each in found.items()})
    return [found[key] for key in order]


def find_entity(connection: Connection, campaign_id: UUID, entity_id: UUID) -> RowMapping | None:
    """Find one entity of a campaign.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        entity_id: The entity's.

    Returns:
        The entity, or None when the campaign has no such one.
    """
    entity = select(ENTITY).where(ENTITY.c.campaign_id == campaign_id, ENTITY.c.id == entity_id)
    return connection.execute(entity).mappings().one_or_none()


def find_entity_written_by(connection: Connection, change_number: int) -> RowMapping | None:
    """Find the entity a request added or wrote about, by the change that was made for it.

    One ``request_id`` can come with an addition of any kind, so whoever
    looks up the earlier request does not know which it was. A change that
    wrote an entry is about the entity of that one, whatever others it added
    because the text mentions them.

    Args:
        connection: What to read with.
        change_number: The number of the change.

    Returns:
        The entity as it is now, in whichever campaign that is; None when the
        change touched no entity and no entry in the journal of one, as one
        that added a member.

    Raises:
        sqlalchemy.exc.MultipleResultsFound: It wrote several entries, or
            none and touched several entities.
    """
    written_about = select(ENTRY_VERSION.c.entity_id).where(
        ENTRY_VERSION.c.change_number == change_number
    )
    entity_id = connection.scalars(written_about).one_or_none()
    if entity_id is None:
        entity_id = connection.scalars(_entities_touched_by(change_number)).one_or_none()
    if entity_id is None:
        return None
    return connection.execute(select(ENTITY).where(ENTITY.c.id == entity_id)).mappings().one()


def _entities_touched_by(change_number: int) -> Select[UUID]:
    """Select the identifiers of the entities a change touched."""
    return select(ENTITY_VERSION.c.id).where(ENTITY_VERSION.c.change_number == change_number)
