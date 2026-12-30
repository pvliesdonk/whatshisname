# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes of a campaign's lists (``docs/design/api.md``)."""

from typing import Annotated

from fastapi import APIRouter, Request, Response
from pydantic import Field
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.problems import LIST_NAME_TAKEN, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_text
from whatshisname.api.schemas import Answer, List, ListNameTaken, ListToAdd, RequestIdReused
from whatshisname.api.writes import CANNOT_SAVE, refusal_of_another, saving, sent_request
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.lists import (
    ListNameTakenError,
    NewList,
    find_list,
    find_list_added_by,
    find_lists,
)
from whatshisname.storage.lists import add_list as save_list
from whatshisname.storage.reading import read_notebook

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
                NewList(campaign_id, new.name, new.has_checkbox),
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
    with read_notebook(database) as reading:
        saved = find_list(reading.connection, campaign_id, added.list_id)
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
