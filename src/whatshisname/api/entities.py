# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes of a campaign's entities."""

from contextlib import contextmanager
from dataclasses import asdict, dataclass
from typing import TYPE_CHECKING, Annotated, Any, Final
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import Field
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_410_GONE,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.problems import LIST_ARCHIVED, NOT_POSSIBLE, SAVED_AND_REMOVED, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_from_text, position_text
from whatshisname.api.schemas import (
    Answer,
    AnswerToNewEntity,
    AnswerWithSession,
    ChangedSince,
    Entity,
    EntityToAdd,
    EntityToCorrect,
    EntityWithJournal,
    List,
    ListArchived,
    NotPossible,
    RefusedEntityFields,
    RequestIdReused,
    SavedAndRemoved,
    SessionMovedOn,
    TextForSession,
    TextToAdd,
    TextWithMentions,
)
from whatshisname.api.sessions import refusal_of_a_start, session_of
from whatshisname.api.writes import (
    CANNOT_SAVE,
    refusal_of_another,
    refusal_to_overwrite,
    saving,
    sent_request,
)
from whatshisname.domain.entries import BlankTextError
from whatshisname.domain.sessions import SessionMovedOnError, number_sessions
from whatshisname.storage import entries
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.entities import (
    CORRECTABLE,
    ChangedSinceError,
    EntityCorrection,
    ImpossibleParentError,
    ListArchivedError,
    NewEntity,
    NoSuchEntityError,
    NoSuchListError,
    NoSuchParentError,
    find_entities,
    find_entity,
    find_entity_written_by,
)
from whatshisname.storage.entities import add_entity as save_entity
from whatshisname.storage.entities import correct_entity as save_correction
from whatshisname.storage.entries import (
    NoSuchMentionedEntityError,
    NoSuchSessionError,
    find_journal,
    find_latest_sessions,
)
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import SessionStart, find_sessions

if TYPE_CHECKING:
    from collections.abc import Iterable, Iterator

    from sqlalchemy import Connection, RowMapping

    from whatshisname.storage.engines import Database
    from whatshisname.storage.entities import AddedEntity, Correctable

NO_SUCH_ENTITY: Final = "There is no such entity in this campaign"

NO_SUCH_LIST: Final = "There is no such list in this campaign"

NO_SUCH_SESSION: Final = "There is no such session in this campaign"

NO_SUCH_MENTIONED_ENTITY: Final = "The text mentions an entity that this campaign does not have"
"""Not ``NO_SUCH_ENTITY``, by which a client knows that the entity it writes about is not there."""

NO_SUCH_PARENT: Final = "The entity to put this one below is not in this campaign"
"""Not ``NO_SUCH_ENTITY`` either, by which a client knows that the entity it corrects is gone."""

EntityId = Annotated[UUID, Path()]
"""An entity's identifier, from the address only, as ``CampaignId`` is."""


@dataclass(frozen=True)
class EntityAddress:
    """Which entity the address of a request names, as one parameter of a route that has many.

    Attributes:
        campaign_id: The campaign.
        entity_id: The entity, which need not be in it, or be there at all.
    """

    campaign_id: UUID
    entity_id: UUID


def _entity_address(campaign_id: CampaignId, entity_id: EntityId) -> EntityAddress:
    """Read both identifiers from the address."""
    return EntityAddress(campaign_id, entity_id)


entities_router = APIRouter(prefix="/entities")
"""The entities; ``campaign_router`` includes it."""

_REFUSED_ADDITION: Final[dict[str, Any]] = {
    "model": Annotated[
        RequestIdReused[EntityWithJournal] | SessionMovedOn | ListArchived,
        Field(discriminator="type"),
    ],
    "description": "Another request with this request_id was saved before, and this is "
    "the entity it added or wrote about, or null when there is none or it is in a campaign "
    "the user is not part of; or nobody can tell which session the start "
    "means, or it means one about which a new entry asks; or a list to add an entity to is "
    "archived, and this is that list; nothing is saved",
}
"""The 409 of a route that adds an entity or a text, in the API's description."""


@entities_router.get("")
def read_entities(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[Entity]]:
    """Give every entity of the campaign, whatever its list, the most recently changed first."""
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        entities = find_entities(reading.connection, campaign_id)
        return answer(
            reading.position, with_latest_sessions(reading.connection, campaign, entities)
        )


@entities_router.get(
    "/{entity_id}",
    responses={HTTP_404_NOT_FOUND: {"description": "There is no such campaign, or no such entity"}},
)
def read_entity(
    campaign_id: CampaignId, entity_id: EntityId, database: DatabaseDep
) -> Answer[EntityWithJournal]:
    """Give one entity of the campaign, with its journal in the order of the sessions."""
    return read_whole(database, campaign_id, entity_id)


@entities_router.post(
    "",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": AnswerToNewEntity,
            "description": "The same request added it before; this is the entity as it is now",
        },
        HTTP_404_NOT_FOUND: {
            "description": "There is no such campaign, no such list, no such session, or no "
            "such entity as the text of the first entry mentions"
        },
        HTTP_409_CONFLICT: _REFUSED_ADDITION,
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def add_entity(
    campaign_id: CampaignId,
    new: EntityToAdd,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> AnswerToNewEntity:
    """Add an entity to a list of the campaign, once however often the request arrives.

    With a first entry, the entity, the entry, the session it may start and the
    new entities it mentions are saved together or not at all.
    """
    user_id = request.user.user_id
    entity = NewEntity(campaign_id, new.list_id, new.title, new.summary)
    sent = sent_request(f"/campaigns/{campaign_id}/entities", new)
    added: AddedEntity | entries.AddedText
    with adding(database, campaign_id, user_id, text_at=("body", "first_entry", "text")):
        if "first_entry" in new.model_fields_set:
            first_entry = entries.FirstEntry(
                _session_for(campaign_id, new.first_entry),
                new.first_entry.text,
                new_entities_of(new.first_entry),
            )
            added = entries.add_entity_with_first_entry(
                database, entity, first_entry, user_id=user_id, request=sent
            )
        else:
            added = save_entity(database, entity, user_id=user_id, request=sent)
    if added.already_saved:
        response.status_code = HTTP_200_OK
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        saved = existing_entity(reading.connection, campaign_id, added.entity_id)
        session, session_started = None, False
        if isinstance(added, entries.AddedText):
            session = session_of(reading.connection, campaign, added.session_id)
            session_started = added.session_started
        return AnswerToNewEntity(
            position=position_text(reading.position),
            data=_with_journal(reading.connection, campaign, saved),
            session=session,
            session_started=session_started,
        )


@entities_router.patch(
    "/{entity_id}",
    responses={
        HTTP_404_NOT_FOUND: {
            "description": "There is no such campaign, no such entity, no such list, or no "
            "such entity to put this one below"
        },
        HTTP_409_CONFLICT: {
            "model": Annotated[
                ChangedSince[RefusedEntityFields] | ListArchived | NotPossible,
                Field(discriminator="type"),
            ],
            "description": "A field to correct was changed after based_on; or the list to move "
            "to is archived, and this is that list; or the entity cannot be below the one given, "
            "by the rule named; nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def correct_entity(
    campaign_id: CampaignId,
    entity_id: EntityId,
    correction: EntityToCorrect,
    request: Request,
    database: DatabaseDep,
) -> Answer[EntityWithJournal]:
    """Correct an entity's title or summary, move it to another list, or put it below another.

    A move takes everything below the entity along, and leaves the entity itself below none.
    Nothing is saved when someone else changed one of the fields since the user read it.
    """
    fields: dict[Correctable, str | UUID | None] = {
        name: getattr(correction, name)
        for name in CORRECTABLE
        if name in correction.model_fields_set
    }
    based_on = position_from_text(correction.based_on)
    try:
        with saving():
            save_correction(
                database,
                EntityCorrection(campaign_id, entity_id, fields, based_on),
                user_id=request.user.user_id,
            )
    except NoSuchEntityError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_ENTITY) from error
    except NoSuchListError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_LIST) from error
    except ListArchivedError as archived:
        raise _refusal_of_a_list(archived) from archived
    except NoSuchParentError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_PARENT) from error
    except ImpossibleParentError as impossible:
        raise _refusal_of_a_parent(impossible) from impossible
    except ChangedSinceError as changed:
        refused = RefusedEntityFields.model_validate(changed.present)
        raise refusal_to_overwrite(changed, refused) from changed
    return read_whole(database, campaign_id, entity_id)


@entities_router.post(
    "/{entity_id}/journal/append",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": AnswerWithSession,
            "description": "The same request added it before; this is the entity as it is now",
        },
        HTTP_404_NOT_FOUND: {
            "description": "There is no such campaign, no such entity, no such session, no such "
            "list for a new entity, or no such entity as the text mentions"
        },
        HTTP_409_CONFLICT: _REFUSED_ADDITION,
        HTTP_410_GONE: {
            "model": SavedAndRemoved,
            "description": "The same request added it before, and its entry was emptied since",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def add_text(
    address: Annotated[EntityAddress, Depends(_entity_address)],
    new: TextToAdd,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> AnswerWithSession:
    """Add text to the entity's entry for a session, once however often the request arrives.

    The session is one that is there, or the one that the text's own start means.
    The new entities that the text mentions are added with it, or nothing is saved.
    """
    campaign_id, entity_id = address.campaign_id, address.entity_id
    user_id = request.user.user_id
    with adding(database, campaign_id, user_id, text_at=("body", "text")):
        added = entries.add_text(
            database,
            entries.TextToAdd(
                campaign_id,
                entity_id,
                _session_for(campaign_id, new),
                new.text,
                new_entities_of(new),
            ),
            user_id=user_id,
            request=sent_request(
                f"/campaigns/{campaign_id}/entities/{entity_id}/journal/append", new
            ),
        )
    if added.already_saved:
        response.status_code = HTTP_200_OK
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        entity = existing_entity(reading.connection, campaign_id, entity_id)
        return AnswerWithSession(
            position=position_text(reading.position),
            data=_with_journal(reading.connection, campaign, entity),
            session=session_of(reading.connection, campaign, added.session_id),
            session_started=added.session_started,
        )


@contextmanager
def adding(
    database: Database, campaign_id: UUID, user_id: UUID, *, text_at: tuple[str, ...]
) -> Iterator[None]:
    """Answer each refusal of a write that adds an entity, a text or both, or may do so.

    Args:
        database: The open database.
        campaign_id: The campaign in the address.
        user_id: The user asking.
        text_at: Where in the request the text for an entry is.

    Raises:
        HTTPException: The campaign lacks what the request names, or the
            database could not be written.
        ProblemError: The ``request_id`` was used, nobody can tell which
            session a start means or a new entry asks about that one, a list
            to add an entity to is archived, or the text was saved before and
            its entry is gone.
        RequestValidationError: The text is blank.
    """
    try:
        with saving():
            yield
    except NoSuchListError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_LIST) from error
    except ListArchivedError as archived:
        raise _refusal_of_a_list(archived) from archived
    except NoSuchEntityError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_ENTITY) from error
    except NoSuchSessionError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_SESSION) from error
    except NoSuchMentionedEntityError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_MENTIONED_ENTITY) from error
    except SessionMovedOnError as error:
        raise refusal_of_a_start(database, campaign_id) from error
    except BlankTextError as error:
        # As the pattern of the text refuses any other blank one.
        raise RequestValidationError(
            [{"type": "string_pattern_mismatch", "loc": text_at}]
        ) from error
    except RequestIdReusedError as earlier:
        raise refusal_of_another(
            database, earlier, user_id, find=find_entity_written_by, show=_whole
        ) from earlier
    except entries.SavedAndRemovedError as error:
        raise ProblemError(
            SavedAndRemoved(
                type=SAVED_AND_REMOVED,
                title="The text was saved before, and its entry was emptied since",
                status=HTTP_410_GONE,
            )
        ) from error


def _refusal_of_a_list(refused: ListArchivedError) -> ProblemError:
    """Say that no entity can come into a list, and show that list."""
    return ProblemError(
        ListArchived(
            type=LIST_ARCHIVED,
            title="Nothing is added to an archived list or moved into it",
            status=HTTP_409_CONFLICT,
            position=position_text(refused.position),
            data=List.model_validate(refused.archived_list),
        )
    )


def _refusal_of_a_parent(refused: ImpossibleParentError) -> ProblemError:
    """Say by which rule an entity cannot be below another."""
    return ProblemError(
        NotPossible(
            type=NOT_POSSIBLE,
            title="A rule of the notebook does not allow it",
            status=HTTP_409_CONFLICT,
            rule=refused.rule,
        )
    )


def _session_for(campaign_id: UUID, text: TextForSession) -> UUID | SessionStart:
    """Give the session a text names, or the start it has instead, as storage takes them."""
    if "start" in text.model_fields_set:
        return SessionStart(campaign_id, text.start.follows, text.start.date)
    return text.session_id


def new_entities_of(text: TextWithMentions) -> list[entries.NewMentionedEntity]:
    """Give the entities to add with a text, as storage takes them.

    Args:
        text: The text, as it was sent.

    Returns:
        The new entities, in the order in which they were sent.
    """
    return [
        entries.NewMentionedEntity(each.key, each.list_id, each.title) for each in text.new_entities
    ]


def existing_entity(connection: Connection, campaign_id: UUID, entity_id: UUID) -> RowMapping:
    """Find an entity of the campaign, or answer the request with a 404.

    Args:
        connection: What the route reads with.
        campaign_id: The campaign in the address.
        entity_id: The entity in the address.

    Returns:
        The entity, as storage has it.

    Raises:
        HTTPException: The campaign has no such entity.
    """
    entity = find_entity(connection, campaign_id, entity_id)
    if entity is None:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_ENTITY)
    return entity


def with_latest_sessions(
    connection: Connection, campaign: RowMapping, entities: Iterable[RowMapping]
) -> list[Entity]:
    """Give entities of a campaign, each with the number of its latest session.

    Args:
        connection: What the route reads with.
        campaign: The campaign, as storage has it.
        entities: The entities, as storage has them.

    Returns:
        The entities, in the order given.
    """
    sessions = find_sessions(connection, campaign["id"])
    numbers = number_sessions(sessions, first=campaign["first_session_number"])
    latest = find_latest_sessions(connection, campaign["id"], sessions)
    latest_numbers = {entity_id: numbers[session_id] for entity_id, session_id in latest.items()}
    return [
        Entity.model_validate({**each, "latest_session_number": latest_numbers.get(each["id"])})
        for each in entities
    ]


def read_whole(database: Database, campaign_id: UUID, entity_id: UUID) -> Answer[EntityWithJournal]:
    """Answer with one entity as it is now, with its journal.

    Args:
        database: The open database.
        campaign_id: The campaign in the address.
        entity_id: The entity.

    Returns:
        The entity, and up to which change that is true.

    Raises:
        HTTPException: There is no such campaign, or it has no such entity.
    """
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        entity = existing_entity(reading.connection, campaign_id, entity_id)
        return answer(reading.position, _with_journal(reading.connection, campaign, entity))


def _with_journal(
    connection: Connection, campaign: RowMapping, entity: RowMapping
) -> EntityWithJournal:
    """Give an entity of the campaign with the entries of its journal, both as storage has them."""
    sessions = find_sessions(connection, campaign["id"])
    numbers = number_sessions(sessions, first=campaign["first_session_number"])
    journal = [
        {**asdict(entry), "session_number": numbers[entry.session_id]}
        for entry in find_journal(connection, campaign["id"], entity["id"], sessions)
    ]
    # The entries are in the order of the sessions, so the last one's is the latest.
    latest = journal[-1]["session_number"] if journal else None
    return EntityWithJournal.model_validate(
        {**entity, "latest_session_number": latest, "journal": journal}
    )


def _whole(connection: Connection, entity: RowMapping) -> EntityWithJournal:
    """Give an entity of whichever campaign, as storage has it, with its journal."""
    campaign = existing_campaign(connection, entity["campaign_id"])
    return _with_journal(connection, campaign, entity)
