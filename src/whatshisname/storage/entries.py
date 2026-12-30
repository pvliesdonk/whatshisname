# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The entries of an entity's journal.

What adding text does when others add too is in ``docs/design/storage.md``,
Adding text to an entry; when a correction is refused, and what becomes of an
entry left without text, in Correcting an entry there; what a text may mention,
in Mentions in a text; how a journal is read, in Reading a journal, and which
session each journal comes to, in The latest session of each entity.
"""

from collections import defaultdict
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, cast
from uuid import UUID, uuid7

from sqlalchemy import exists, select

from whatshisname.domain.entries import corrected_text, with_text_added, writers
from whatshisname.domain.mentions import mentioned_in, with_new_mentions
from whatshisname.domain.sessions import refuse_text_that_should_ask
from whatshisname.storage.changes import RequestAlreadySavedError, record_change
from whatshisname.storage.entities import (
    ChangedSinceError,
    NewEntity,
    NoSuchEntityError,
    add_entity_within,
    find_entity,
    refuse_what_changed_since,
)
from whatshisname.storage.history import MEMBER_ITS_USER_HAD
from whatshisname.storage.sessions import SessionStart, find_sessions, start_session_within
from whatshisname.storage.tables import (
    CHANGE,
    ENTITY,
    ENTRY,
    ENTRY_VERSION,
    MEMBER,
    SESSION,
    SESSION_VERSION,
)

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from sqlalchemy import Connection, RowMapping

    from whatshisname.domain.sessions import Session
    from whatshisname.storage.changes import SentRequest, Write
    from whatshisname.storage.engines import Database
    from whatshisname.storage.reading import Position


class NoSuchSessionError(Exception):
    """The campaign has no session with this identifier."""


class NoSuchEntryError(Exception):
    """No journal of an entity of the campaign's has, or had, an entry with this identifier."""


class SavedAndRemovedError(Exception):
    """An earlier arrival of the request wrote its text, to an entry that was emptied since."""


class NoSuchMentionedEntityError(Exception):
    """A text mentions an entity that the campaign does not have."""


@dataclass(frozen=True)
class MentionedEntity:
    """An entity that a text mentions.

    Attributes:
        id: Its identifier, as it stands in the text.
        title: What it is called now.
    """

    id: UUID
    title: str


class TextChangedSinceError(ChangedSinceError):
    """The text of an entry to correct was changed after what the user had read.

    Attributes:
        mentioned_entities: Each entity that the text now mentions, with its
            title up to the same change.
    """

    def __init__(
        self, changed: ChangedSinceError, mentioned_entities: Sequence[MentionedEntity]
    ) -> None:
        """Keep what the user has not seen.

        Args:
            changed: The refusal, with the text now.
            mentioned_entities: Each entity that text mentions.
        """
        super().__init__(changed.present, changed.position)
        self.mentioned_entities = mentioned_entities


@dataclass(frozen=True)
class NewMentionedEntity:
    """An entity that a text mentions, to be added with that text.

    Attributes:
        key: What the text calls it, in ``@[new:<key>]``.
        list_id: Its list, one of the campaign's.
        title: What it is called, stored as it is.
    """

    key: str
    list_id: UUID
    title: str


@dataclass(frozen=True)
class TextToAdd:
    """What a user writes about an entity for a session.

    Attributes:
        campaign_id: The campaign of both.
        entity_id: The entity whose journal it goes in.
        session: The session whose entry it goes in, or the start of one in
            the same campaign, which decides which session that is.
        text: The text, stored as it is but for its mentions of new entities,
            which become mentions like any other.
        new_entities: Each entity that the text mentions as a new one, once:
            that these are neither more nor fewer is for the caller to see to.
    """

    campaign_id: UUID
    entity_id: UUID
    session: UUID | SessionStart
    text: str
    new_entities: Sequence[NewMentionedEntity] = ()


@dataclass(frozen=True)
class FirstEntry:
    """What a user writes about an entity as they add it.

    Attributes:
        session: The session the entry is for, or the start of one in the
            entity's campaign, as in ``TextToAdd``.
        text: The text, as in ``TextToAdd``.
        new_entities: The entities it mentions as new ones, as in ``TextToAdd``.
    """

    session: UUID | SessionStart
    text: str
    new_entities: Sequence[NewMentionedEntity] = ()


@dataclass(frozen=True)
class EntryCorrection:
    """What a user makes of an entry.

    Attributes:
        campaign_id: The campaign it is in.
        entry_id: The entry, which can have been emptied.
        text: The whole text it gets, stored as in ``TextToAdd``; blank to empty it.
        based_on: The position of what the user had read, as in
            ``whatshisname.storage.entities.EntityCorrection``.
        new_entities: The entities it mentions as new ones, as in ``TextToAdd``.
    """

    campaign_id: UUID
    entry_id: UUID
    text: str
    based_on: Position | None
    new_entities: Sequence[NewMentionedEntity] = ()


@dataclass(frozen=True)
class AddedText:
    """What became of a request to add text, with the entity it is about or by itself.

    Attributes:
        entity_id: The entity it is about.
        entry_id: The entry the text is in.
        session_id: The session that entry is for.
        session_started: Whether the request started that session, at its first
            arrival; not when it named the session, or found it started already.
        already_saved: Whether an earlier arrival of the same request added it.
    """

    entity_id: UUID
    entry_id: UUID
    session_id: UUID
    session_started: bool
    already_saved: bool


@dataclass(frozen=True)
class Writer:
    """A user who wrote an entry, as one of the members they had in the campaign.

    Attributes:
        user_id: The user.
        name: What the member they had as they wrote is called now; None when
            they had none.
    """

    user_id: UUID
    name: str | None


@dataclass(frozen=True)
class JournalEntry:
    """An entry, with who wrote it.

    Attributes:
        id: Its identifier.
        session_id: The session it is for.
        text: Its text, as it is stored.
        mentioned_entities: Each entity that the text mentions, once, in the
            order in which they first come.
        written_by: Each user who wrote it, once for each member they had as they
            did, in the order in which they first did.
    """

    id: UUID
    session_id: UUID
    text: str
    mentioned_entities: Sequence[MentionedEntity]
    written_by: Sequence[Writer]


def add_text(
    database: Database, addition: TextToAdd, *, user_id: UUID, request: SentRequest
) -> AddedText:
    """Add text to an entity's entry for a session, once however often the request arrives.

    The new entities that it mentions are added in the same change, or none is.

    Args:
        database: The open database.
        addition: The text, and where it goes.
        user_id: The user who adds it. That they may is for the caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The entry, its session, whether the request started that one, and
        whether an earlier arrival of it added the text.

    Raises:
        whatshisname.storage.entities.NoSuchEntityError: The campaign has no
            such entity.
        NoSuchSessionError: The campaign has no such session.
        whatshisname.domain.sessions.SessionMovedOnError: Nobody can tell
            which session the start means, or a new entry asks about that one.
        whatshisname.storage.entities.NoSuchListError: The campaign has no such
            list to add a new entity to that the text mentions. Looked at once
            the entity and the session are there.
        whatshisname.storage.entities.ListArchivedError: That list is archived.
        whatshisname.domain.entries.BlankTextError: There is no text in it.
            Only looked at once the entity and the session are there.
        NoSuchMentionedEntityError: The text mentions an entity the campaign
            does not have. Looked at last.
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved;
            ``whatshisname.storage.entities.find_entity_written_by`` finds
            the entity it added or wrote about, if any.
        SavedAndRemovedError: An earlier arrival of the request added the
            text, and its entry was emptied since and is still gone.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    try:
        with record_change(
            database, user_id=user_id, campaign_id=addition.campaign_id, request=request
        ) as write:
            add_text_within(write, addition)
    except RequestAlreadySavedError as earlier:
        return _find_saved_text(database, earlier)
    # Text always changes its entry, so there is a change.
    number = cast("int", write.number)
    return _find_added_text(database, number, already_saved=False)


def add_entity_with_first_entry(
    database: Database,
    new: NewEntity,
    first_entry: FirstEntry,
    *,
    user_id: UUID,
    request: SentRequest,
) -> AddedText:
    """Add an entity and what is written about it at once, however often the request arrives.

    The entity, its entry, the session that the entry may start and the new
    entities that it mentions are one change: when any of them is refused,
    none is there. A repeat is told the same when the entry was emptied since,
    for the entity it added is there.

    Args:
        database: The open database.
        new: The entity.
        first_entry: The text, and the session it is for.
        user_id: The user who adds them. That they may is for the caller to know.
        request: What recognises the request when it arrives again.

    Returns:
        The entity, its entry, the session of that, whether the request
        started that one, and whether an earlier arrival of it added them.

    Raises:
        whatshisname.storage.entities.NoSuchListError: The campaign has no such
            list. Looked at before the entry. Or none to add a new entity
            to that the entry mentions, looked at after its session.
        whatshisname.storage.entities.ListArchivedError: One of these lists is
            archived, looked at at the same moment.
        NoSuchSessionError: The campaign has no such session.
        whatshisname.domain.sessions.SessionMovedOnError: Nobody can tell
            which session the start means, or a new entry asks about that one.
        whatshisname.domain.entries.BlankTextError: There is no text in the
            entry. Only looked at once the session is there.
        NoSuchMentionedEntityError: The entry mentions an entity the campaign
            does not have. Looked at last.
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved, as for ``add_text``.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = new.campaign_id
    try:
        with record_change(
            database, user_id=user_id, campaign_id=campaign_id, request=request
        ) as write:
            entity_id = add_entity_within(write, new)
            addition = TextToAdd(
                campaign_id,
                entity_id,
                first_entry.session,
                first_entry.text,
                first_entry.new_entities,
            )
            add_text_within(write, addition)
    except RequestAlreadySavedError as earlier:
        return _find_added_text(database, earlier.number, already_saved=True)
    # An entity is always new, so there is a change.
    number = cast("int", write.number)
    return _find_added_text(database, number, already_saved=False)


def add_text_within(write: Write, addition: TextToAdd) -> None:
    """Add text as part of a change that does more, such as adding its entity.

    The entry it goes in, the journal's one for that session, is made when
    there is none, or continued when it was emptied. A start of a session is
    part of the same change, and so are the new entities that the text mentions.

    What the entry holds is read in the write's database transaction, so no
    other addition comes between, and the entity and the session may be ones
    this write added.

    Args:
        write: The write, in the history of the addition's campaign.
        addition: The text, and where it goes.

    Raises:
        whatshisname.storage.entities.NoSuchEntityError: The campaign has no
            such entity.
        NoSuchSessionError: The campaign has no such session.
        whatshisname.domain.sessions.SessionMovedOnError: Nobody can tell
            which session the start means, or a new entry asks about that one.
        whatshisname.storage.entities.NoSuchListError: The campaign has no such
            list to add a new entity to that the text mentions. Looked at once
            the entity and the session are there.
        whatshisname.storage.entities.ListArchivedError: That list is archived.
        whatshisname.domain.entries.BlankTextError: There is no text in it.
            Only looked at once the entity and the session are there.
        NoSuchMentionedEntityError: The text mentions an entity the campaign
            does not have. Looked at last.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    if find_entity(write.connection, addition.campaign_id, addition.entity_id) is None:
        message = "the campaign has no such entity"
        raise NoSuchEntityError(message)
    session_id = _settle_session(write, addition)
    entry = _find_entry_for(write.connection, addition.entity_id, session_id)
    added = _add_mentioned(write, addition)
    text = with_text_added("" if entry is None else entry["text"], added)
    _check_mentioned(write.connection, addition.campaign_id, added)
    if entry is not None:
        write.change(ENTRY, {"id": entry["id"], "text": text})
        return
    write.add(
        ENTRY,
        {
            "id": _find_emptied_entry(write.connection, addition.entity_id, session_id) or uuid7(),
            "campaign_id": addition.campaign_id,
            "entity_id": addition.entity_id,
            "session_id": session_id,
            "text": text,
        },
    )


def _add_mentioned(write: Write, sent: TextToAdd | EntryCorrection) -> str:
    """Add the new entities that a text mentions, and give the text that mentions them by now.

    Raises:
        whatshisname.storage.entities.NoSuchListError: The campaign has no
            such list to add one of them to.
        whatshisname.storage.entities.ListArchivedError: That list is archived.
        KeyError: The text mentions a new entity that is not among those sent.
    """
    campaign_id = sent.campaign_id
    made = {
        new.key: add_entity_within(write, NewEntity(campaign_id, new.list_id, new.title, ""))
        for new in sent.new_entities
    }
    return with_new_mentions(sent.text, made)


def _settle_session(write: Write, addition: TextToAdd) -> UUID:
    """Tell which session the text is for, and start that one when it has to be.

    Raises:
        NoSuchSessionError: It names one the campaign does not have. The table
            refuses that too, without saying which of its keys was broken.
        whatshisname.domain.sessions.SessionMovedOnError: Nobody can tell
            which session the start means, or a new entry asks about that one.
    """
    if isinstance(addition.session, SessionStart):
        started = start_session_within(write, addition.session)
        if started.already_started:
            # A start only ever finds the campaign's latest session.
            latest = find_sessions(write.connection, addition.campaign_id)[-1]
            refuse_text_that_should_ask(latest, write.clock())
        return started.session_id
    session = select(SESSION.c.id).where(
        SESSION.c.campaign_id == addition.campaign_id, SESSION.c.id == addition.session
    )
    if write.connection.scalar(session) is None:
        message = "the campaign has no such session"
        raise NoSuchSessionError(message)
    return addition.session


def _find_entry_for(connection: Connection, entity_id: UUID, session_id: UUID) -> RowMapping | None:
    """Find the entry the text goes in; None when it is still to be made."""
    entry = select(ENTRY).where(ENTRY.c.entity_id == entity_id, ENTRY.c.session_id == session_id)
    return connection.execute(entry).mappings().one_or_none()


def _find_emptied_entry(connection: Connection, entity_id: UUID, session_id: UUID) -> UUID | None:
    """Find which entry a journal without one for this session had before; None when it had none.

    Any of its versions will do: only ``add_text_within`` makes entries, and it
    gives an entity and a session the same one each time.
    """
    emptied = (
        select(ENTRY_VERSION.c.id)
        .where(ENTRY_VERSION.c.entity_id == entity_id, ENTRY_VERSION.c.session_id == session_id)
        .limit(1)
    )
    entry_id: UUID | None = connection.scalar(emptied)
    return entry_id


def correct_entry(
    database: Database,
    correction: EntryCorrection,
    *,
    user_id: UUID,
    request: SentRequest | None = None,
) -> UUID:
    """Replace an entry's text, unless that was changed since the user read it.

    Blank text empties the entry: it no longer exists, and its versions stay.
    The text of an emptied entry counts as empty, so giving it one brings it
    back. What is refused is decided in the database transaction of the
    write, as by ``whatshisname.storage.entities.correct_entity``: when the
    entry has the text given already, no change is recorded.

    The new entities that the text mentions are added in the same change, or
    none is. An entry never has the text of such a correction already, since
    the entities get their identifiers here, so a repeat is told by its request.

    Args:
        database: The open database.
        correction: The entry, and its new text.
        user_id: The user who corrects it. That they may is for the caller to know.
        request: What recognises the request when it arrives again, for a
            correction that adds entities; None for any other.

    Returns:
        The entity whose journal the entry is or was in.

    Raises:
        NoSuchEntryError: The campaign never had such an entry, or it is in
            the campaign's own journal.
        whatshisname.storage.entities.NoSuchListError: The campaign has no such
            list to add a new entity to that the text mentions, whatever was
            changed since the user read it.
        whatshisname.storage.entities.ListArchivedError: That list is archived,
            whatever was changed since.
        NoSuchMentionedEntityError: The text would become different and
            mentions an entity the campaign does not have, whatever was
            changed since the user read it.
        TextChangedSinceError: The text would become different and was changed
            since the user read it, or nobody can tell. It has the ``text``
            now, empty for an emptied entry.
        RequestIdReusedError: Another request of the user's with the same
            identifier was saved, as for ``add_text``.
        SavedAndRemovedError: An earlier arrival of the request corrected the
            entry, which was emptied since and is still gone.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    campaign_id = correction.campaign_id
    try:
        with record_change(
            database, user_id=user_id, campaign_id=campaign_id, request=request
        ) as write:
            entry = _find_entry_or_emptied(write.connection, campaign_id, correction.entry_id)
            text = corrected_text(_add_mentioned(write, correction))
            if text != entry["text"]:
                _check_mentioned(write.connection, campaign_id, text)
                _refuse_a_text_changed_since(write.connection, entry, correction.based_on)
                _replace_text(write, entry, text)
    except RequestAlreadySavedError as earlier:
        return _find_saved_text(database, earlier).entity_id
    entity_id: UUID = entry["entity_id"]
    return entity_id


def _find_entry_or_emptied(
    connection: Connection, campaign_id: UUID, entry_id: UUID
) -> Mapping[str, Any]:
    """Find an entry of an entity's journal by its last version, with no text when it is emptied.

    Raises:
        NoSuchEntryError: There never was one.
    """
    last_version = (
        select(ENTRY_VERSION)
        .where(
            ENTRY_VERSION.c.campaign_id == campaign_id,
            ENTRY_VERSION.c.id == entry_id,
            ENTRY_VERSION.c.entity_id.is_not(None),
        )
        .order_by(ENTRY_VERSION.c.change_number.desc())
        .limit(1)
    )
    version = connection.execute(last_version).mappings().one_or_none()
    if version is None:
        message = "the campaign has no such entry"
        raise NoSuchEntryError(message)
    entry = {column.name: version[column.name] for column in ENTRY.c}
    return {**entry, "text": ""} if version["removed"] else entry


def _refuse_a_text_changed_since(
    connection: Connection, entry: Mapping[str, Any], based_on: Position | None
) -> None:
    """Raise when a correction would overwrite a text its user has not seen.

    Raises:
        TextChangedSinceError: It would, or nobody can tell.
    """
    try:
        refuse_what_changed_since(connection, ENTRY_VERSION, entry, ["text"], based_on)
    except ChangedSinceError as changed:
        # Read here, where no other change comes between: the titles are then as old as the text.
        [mentioned] = _find_mentioned(connection, entry["campaign_id"], [entry["text"]])
        raise TextChangedSinceError(changed, mentioned) from changed


def _check_mentioned(connection: Connection, campaign_id: UUID, text: str) -> None:
    """Raise when a text mentions an entity the campaign does not have.

    It does not say which, nor whether another campaign has it.
    """
    [mentioned] = _find_mentioned(connection, campaign_id, [text])
    if len(mentioned) < len(mentioned_in(text)):
        message = "the campaign has no such entity to mention"
        raise NoSuchMentionedEntityError(message)


def _find_mentioned(
    connection: Connection, campaign_id: UUID, texts: Sequence[str]
) -> list[list[MentionedEntity]]:
    """Find the entities that each of these texts mentions and the campaign has."""
    mentioned = [mentioned_in(text) for text in texts]
    if not any(mentioned):
        return [[] for _ in texts]
    # All of the campaign's, since a text can mention more than a statement takes parameters.
    statement = select(ENTITY.c.id, ENTITY.c.title).where(ENTITY.c.campaign_id == campaign_id)
    titles = dict(connection.execute(statement).all())
    return [
        [MentionedEntity(each, titles[each]) for each in in_one if each in titles]
        for in_one in mentioned
    ]


def _replace_text(write: Write, entry: Mapping[str, Any], text: str) -> None:
    """Give an entry another text than it has, where either of the two can be empty."""
    if not text:
        write.remove(ENTRY, entry)
    elif not entry["text"]:
        write.add(ENTRY, {**entry, "text": text})
    else:
        write.change(ENTRY, {"id": entry["id"], "text": text})


def _find_saved_text(database: Database, earlier: RequestAlreadySavedError) -> AddedText:
    """Tell a repeat what became of the text that its first arrival wrote.

    Raises:
        SavedAndRemovedError: The entry it is in was emptied since.
    """
    saved = _find_added_text(database, earlier.number, already_saved=True)
    if not _is_there(database, saved.entry_id):
        message = "the entry this text was written to was emptied since"
        raise SavedAndRemovedError(message) from earlier
    return saved


def _is_there(database: Database, entry_id: UUID) -> bool:
    """Whether an entry exists now."""
    with database.reader.connect() as connection:
        return connection.scalar(select(ENTRY.c.id).where(ENTRY.c.id == entry_id)) is not None


def _find_added_text(database: Database, change_number: int, *, already_saved: bool) -> AddedText:
    """Tell from its change what became of a text, so that a repeat is told the same."""
    with database.reader.connect() as connection:
        entry = find_entry_written_by(connection, change_number)
        # Of a session, such a change can only have made it.
        started = select(exists().where(SESSION_VERSION.c.change_number == change_number))
        return AddedText(
            entry["entity_id"],
            entry["id"],
            entry["session_id"],
            session_started=connection.execute(started).scalar_one(),
            already_saved=already_saved,
        )


def find_entry_written_by(connection: Connection, change_number: int) -> RowMapping:
    """Find the entry a request added text to, by the change that was made for it.

    Args:
        connection: What to read with.
        change_number: The number of the change.

    Returns:
        The entry as that change left it, in whichever campaign that is; it
        can have been emptied since.

    Raises:
        sqlalchemy.exc.NoResultFound: The change wrote no entry.
        sqlalchemy.exc.MultipleResultsFound: It wrote several.
    """
    written = select(ENTRY_VERSION).where(ENTRY_VERSION.c.change_number == change_number)
    return connection.execute(written).mappings().one()


def find_journal(
    connection: Connection, campaign_id: UUID, entity_id: UUID, sessions: Sequence[Session]
) -> list[JournalEntry]:
    """Find the entries of an entity's journal, in the order of their sessions.

    Args:
        connection: What to read with.
        campaign_id: The entity's campaign.
        entity_id: The entity's identifier.
        sessions: All sessions of that campaign, in their order.

    Returns:
        The entries, the one for the latest session last; none when nobody
        wrote about the entity.
    """
    found = connection.execute(select(ENTRY).where(ENTRY.c.entity_id == entity_id)).mappings()
    entries = {each["session_id"]: each for each in found}
    texts = [entry["text"] for entry in entries.values()]
    mentioned = dict(zip(entries, _find_mentioned(connection, campaign_id, texts), strict=True))
    written_by = _find_writers(connection, entity_id)
    return [
        JournalEntry(
            id=entry["id"],
            session_id=session.id,
            text=entry["text"],
            mentioned_entities=mentioned[session.id],
            written_by=written_by[entry["id"]],
        )
        for session in sessions
        if (entry := entries.get(session.id)) is not None
    ]


def find_latest_sessions(
    connection: Connection, campaign_id: UUID, sessions: Sequence[Session]
) -> Mapping[UUID, UUID]:
    """Find the latest session each of a campaign's entities has an entry for.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        sessions: All sessions of the campaign, in their order. The latest is
            the last of them, whenever its entry was written.

    Returns:
        The session, by the entity; nothing for an entity without an entry.
    """
    # By way of the entities, which leaves out the campaign's own journal and
    # finds each entity's entries in an index, without reading their texts.
    statement = (
        select(ENTRY.c.entity_id, ENTRY.c.session_id)
        .join(ENTITY, ENTITY.c.id == ENTRY.c.entity_id)
        .where(ENTITY.c.campaign_id == campaign_id)
    )
    written_about: defaultdict[UUID, list[UUID]] = defaultdict(list)
    for entity_id, session_id in connection.execute(statement):
        written_about[session_id].append(entity_id)
    # A later session takes the place of an earlier one.
    return {
        entity_id: session.id for session in sessions for entity_id in written_about[session.id]
    }


def _find_writers(connection: Connection, entity_id: UUID) -> Mapping[UUID, Sequence[Writer]]:
    """Find who wrote each entry of an entity's journal, by the entry."""
    statement = (
        select(ENTRY.c.id, CHANGE.c.user_id, MEMBER.c.id, MEMBER.c.name)
        .select_from(ENTRY)
        .join(ENTRY_VERSION, ENTRY_VERSION.c.id == ENTRY.c.id)
        .join(CHANGE, CHANGE.c.number == ENTRY_VERSION.c.change_number)
        .outerjoin(MEMBER, MEMBER_ITS_USER_HAD)
        .where(ENTRY.c.entity_id == entity_id)
        .order_by(CHANGE.c.number)
    )
    changed_by: defaultdict[UUID, list[tuple[UUID | None, UUID | None]]] = defaultdict(list)
    names: dict[UUID | None, str | None] = {}
    for entry_id, user_id, member_id, name in connection.execute(statement):
        changed_by[entry_id].append((user_id, member_id))
        names[member_id] = name
    return {
        entry_id: [Writer(user_id, names[member_id]) for user_id, member_id in writers(changes)]
        for entry_id, changes in changed_by.items()
    }
