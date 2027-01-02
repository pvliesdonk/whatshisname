# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The route that corrects an entry. The one that adds text to a journal is the entity's."""

from dataclasses import asdict
from typing import Annotated, Final
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Request
from pydantic import Field
from starlette.status import (
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_410_GONE,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId
from whatshisname.api.entities import (
    adding,
    new_entities_of,
    read_whole,
)
from whatshisname.api.reads import DatabaseDep, position_from_text
from whatshisname.api.schemas import (
    Answer,
    ChangedSince,
    EntityWithJournal,
    EntryToCorrect,
    ListArchived,
    RefusedEntryFields,
    RequestIdReused,
    SavedAndRemoved,
)
from whatshisname.api.writes import CANNOT_SAVE, refusal_to_overwrite, sent_request
from whatshisname.storage.entries import (
    EntryCorrection,
    NoSuchEntryError,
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
            "description": "There is no such campaign, no such entry, no such list for a new "
            "entity, or no such entity as the text mentions"
        },
        HTTP_409_CONFLICT: {
            "model": Annotated[
                ChangedSince[RefusedEntryFields]
                | RequestIdReused[EntityWithJournal]
                | ListArchived,
                Field(discriminator="type"),
            ],
            "description": "The text was changed after based_on; or another request with this "
            "request_id was saved before, and this is the entity it added or wrote about, "
            "or null when there is none or it is in a campaign the user is not part of; or "
            "a list to add a new entity to is archived, and this is that list. Nothing is saved",
        },
        HTTP_410_GONE: {
            "model": SavedAndRemoved,
            "description": "The same request corrected it before, and the entry was emptied since",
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
    changed the text since the user read it. The new entities that the text
    mentions are added with it, once however often the request arrives.
    """
    corrected = EntryCorrection(
        campaign_id,
        entry_id,
        correction.text,
        position_from_text(correction.based_on),
        new_entities_of(correction),
    )
    user_id = request.user.user_id
    sent = None
    if "request_id" in correction.model_fields_set:
        address = f"/campaigns/{campaign_id}/entries/{entry_id}"
        sent = sent_request(address, correction, method="PATCH")
    try:
        with adding(database, campaign_id, user_id, text_at=("body", "text")):
            entity_id = save_correction(database, corrected, user_id=user_id, request=sent)
    except NoSuchEntryError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_ENTRY) from error
    except TextChangedSinceError as changed:
        mentioned = [asdict(each) for each in changed.mentioned_entities]
        refused = RefusedEntryFields.model_validate(
            {**changed.present, "mentioned_entities": mentioned}
        )
        raise refusal_to_overwrite(changed, refused) from changed
    return read_whole(database, campaign_id, entity_id)
