# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes of a campaign's lists (``docs/design/api.md``)."""

from typing import TYPE_CHECKING, Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import Field
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.entities import NO_SUCH_LIST
from whatshisname.api.problems import LAST_LIST_IN_USE, LIST_NAME_TAKEN, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_from_text, position_text
from whatshisname.api.schemas import (
    Answer,
    ChangedSince,
    LastListInUse,
    List,
    ListNameTaken,
    ListToAdd,
    ListToCorrect,
    RefusedListFields,
    RequestIdReused,
)
from whatshisname.api.writes import (
    CANNOT_SAVE,
    refusal_of_another,
    refusal_to_overwrite,
    saving,
    sent_request,
)
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.entities import ChangedSinceError, NoSuchListError
from whatshisname.storage.lists import (
    CORRECTABLE,
    LastListInUseError,
    ListCorrection,
    ListNameTakenError,
    NewList,
    NoSuchPlaceError,
    find_list,
    find_list_added_by,
    find_lists,
)
from whatshisname.storage.lists import add_list as save_list
from whatshisname.storage.lists import correct_list as save_correction
from whatshisname.storage.reading import read_notebook

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database
    from whatshisname.storage.lists import Correctable

ListId = Annotated[UUID, Path()]
"""A list's identifier, from the address only, as ``CampaignId`` is."""

lists_router = APIRouter(prefix="/lists")
"""The lists; ``campaign_router`` includes it."""


@lists_router.get("")
def read_lists(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[List]]:
    """Give the campaign's lists in their order, the archived ones too."""
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        lists = [List.model_validate(each) for each in find_lists(reading.connection, campaign_id)]
        return answer(reading.position, lists)


@lists_router.post(
    "",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": Answer[List],
            "description": "The same request added it before; this is the list as it is now",
        },
        HTTP_409_CONFLICT: {
            "model": Annotated[RequestIdReused[List] | ListNameTaken, Field(discriminator="type")],
            "description": "Another request with this request_id was saved before, and this is "
            "the list it added, or null when it added none or one in a campaign the user is not "
            "part of; or another list in use has the name, and this is that list; nothing is "
            "saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def add_list(
    campaign_id: CampaignId,
    new: ListToAdd,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> Answer[List]:
    """Add a list to the campaign, once however often the request arrives.

    It comes last of the lists in use, and before the archived ones.
    """
    user_id = request.user.user_id
    try:
        with saving():
            added = save_list(
                database,
                NewList(campaign_id, new.name, new.has_checkbox, new.has_nesting),
                user_id=user_id,
                request=sent_request(f"/campaigns/{campaign_id}/lists", new),
            )
    except RequestIdReusedError as earlier:
        raise refusal_of_another(
            database,
            earlier,
            user_id,
            find=find_list_added_by,
            show=lambda _connection, found: List.model_validate(found),
        ) from earlier
    except ListNameTakenError as taken:
        raise _refusal_of_a_name(taken) from taken
    if added.already_saved:
        response.status_code = HTTP_200_OK
    return _read_list(database, campaign_id, added.list_id)


@lists_router.patch(
    "/{list_id}",
    responses={
        HTTP_404_NOT_FOUND: {"description": "There is no such campaign, or no such list"},
        HTTP_409_CONFLICT: {
            "model": Annotated[
                ChangedSince[RefusedListFields] | LastListInUse | ListNameTaken,
                Field(discriminator="type"),
            ],
            "description": "A field to correct was changed after based_on; or the list to archive "
            "is the only one in use; or another list in use has the name, and this is that list; "
            "nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def correct_list(
    campaign_id: CampaignId,
    list_id: ListId,
    correction: ListToCorrect,
    request: Request,
    database: DatabaseDep,
) -> Answer[List]:
    """Rename a list, move it, set its checkbox and its nesting, archive it or bring it back.

    A move takes the lists between along. An archived list keeps its entities.
    Nothing is saved when someone else changed one of the fields since the user
    read it.
    """
    fields: dict[Correctable, str | int | bool] = {
        name: getattr(correction, name)
        for name in CORRECTABLE
        if name in correction.model_fields_set
    }
    based_on = position_from_text(correction.based_on)
    try:
        with saving():
            save_correction(
                database,
                ListCorrection(campaign_id, list_id, fields, based_on),
                user_id=request.user.user_id,
            )
    except NoSuchListError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_LIST) from error
    except ChangedSinceError as changed:
        refused = RefusedListFields.model_validate(changed.present)
        raise refusal_to_overwrite(changed, refused) from changed
    except NoSuchPlaceError as error:
        # Only the write knows how many lists are in use, so the shape cannot refuse it.
        raise RequestValidationError([{"type": "value_error", "loc": ("body", "place")}]) from error
    except LastListInUseError as last:
        raise ProblemError(
            LastListInUse(
                type=LAST_LIST_IN_USE,
                title="A campaign keeps at least one list in use",
                status=HTTP_409_CONFLICT,
            )
        ) from last
    except ListNameTakenError as taken:
        raise _refusal_of_a_name(taken) from taken
    return _read_list(database, campaign_id, list_id)


def _read_list(database: Database, campaign_id: UUID, list_id: UUID) -> Answer[List]:
    """Answer with a list that was just saved, as it is now."""
    with read_notebook(database) as reading:
        saved = find_list(reading.connection, campaign_id, list_id)
        return answer(reading.position, List.model_validate(saved))


def _refusal_of_a_name(taken: ListNameTakenError) -> ProblemError:
    """Say that a name is taken, and show the list that has it."""
    return ProblemError(
        ListNameTaken(
            type=LIST_NAME_TAKEN,
            title="Another list in use has that name",
            status=HTTP_409_CONFLICT,
            position=position_text(taken.position),
            data=List.model_validate(taken.list_in_use),
        )
    )
