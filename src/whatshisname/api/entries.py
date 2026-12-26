# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The route that corrects an entry. The one that adds text to a journal is the entity's."""

from dataclasses import asdict
from typing import Annotated, Final
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Request
from starlette.status import (
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId
from whatshisname.api.entities import (
    NO_SUCH_MENTIONED_ENTITY,
    read_whole,
    refusal_to_overwrite,
)
from whatshisname.api.reads import DatabaseDep, position_from_text
from whatshisname.api.schemas import (
    Answer,
    ChangedSince,
    EntityWithJournal,
    EntryToCorrect,
    RefusedEntryFields,
)
from whatshisname.api.writes import CANNOT_SAVE, saving
from whatshisname.storage.entries import (
    EntryCorrection,
    NoSuchEntryError,
    NoSuchMentionedEntityError,
    TextChangedSinceError,
)
from whatshisname.storage.entries import correct_entry as save_correction

NO_SUCH_ENTRY: Final = "There is no such entry in this campaign"

EntryId = Annotated[UUID, Path()]
"""An entry's identifier, from the address only, as ``CampaignId`` is."""

entries_router = APIRouter(prefix="/entries")
"""The entries; ``campaign_router`` includes it."""


@entries_router.patch(
    "/{entry_id}",
    responses={
        HTTP_404_NOT_FOUND: {
            "description": "There is no such campaign, no such entry, or no such entity as the "
            "text mentions"
        },
        HTTP_409_CONFLICT: {
            "model": ChangedSince[RefusedEntryFields],
            "description": "The text was changed after based_on; nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def correct_entry(
    campaign_id: CampaignId,
    entry_id: EntryId,
    correction: EntryToCorrect,
    request: Request,
    database: DatabaseDep,
) -> Answer[EntityWithJournal]:
    """Correct an entry of an entity's journal, for any session, and answer with that entity.

    Blank text empties the entry, which the journal then no longer has; text
    given to an emptied one brings it back. Nothing is saved when someone else
    changed the text since the user read it.
    """
    based_on = position_from_text(correction.based_on)
    try:
        with saving():
            entity_id = save_correction(
                database,
                EntryCorrection(campaign_id, entry_id, correction.text, based_on),
                user_id=request.user.user_id,
            )
    except NoSuchEntryError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_ENTRY) from error
    except NoSuchMentionedEntityError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_MENTIONED_ENTITY) from error
    except TextChangedSinceError as changed:
        mentioned = [asdict(each) for each in changed.mentioned_entities]
        refused = RefusedEntryFields.model_validate(
            {**changed.present, "mentioned_entities": mentioned}
        )
        raise refusal_to_overwrite(changed, refused) from changed
    return read_whole(database, campaign_id, entity_id)
