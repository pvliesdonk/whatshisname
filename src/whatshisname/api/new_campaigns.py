# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The route by which an admin makes a campaign (``docs/design/api.md``, Making a campaign).

Apart from the other routes of the campaigns, since those of the members, whose
refusals this one shares, build on them.
"""

from typing import TYPE_CHECKING

from fastapi import APIRouter, Request, Response
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import with_next_session_number
from whatshisname.api.members import refusal_to_link
from whatshisname.api.reads import DatabaseDep, answer
from whatshisname.api.schemas import Answer, Campaign, CampaignToMake, NoSuchUser, RequestIdReused
from whatshisname.api.writes import CANNOT_SAVE, refusal_of_another, saving, sent_request
from whatshisname.storage.campaigns import (
    NewCampaign,
    find_campaign_as_made,
    find_campaign_made_by,
)
from whatshisname.storage.campaigns import make_campaign as save_campaign
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.members import LinkRefusedError
from whatshisname.storage.reading import Position, read_notebook

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

new_campaigns_router = APIRouter(prefix="/campaigns")
"""The campaigns to make; ``admin_router`` includes it."""


@new_campaigns_router.post(
    "",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": Answer[Campaign],
            "description": "The same request made it before; this is the campaign as it was then",
        },
        HTTP_404_NOT_FOUND: {
            "model": NoSuchUser,
            "description": "There is no such user to link; nothing is saved",
        },
        HTTP_409_CONFLICT: {
            "model": RequestIdReused[Campaign],
            "description": "Another request with this request_id was saved before, and this is "
            "the campaign it made, or null when it made none or one the user is not part of; "
            "nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def make_campaign(
    new: CampaignToMake, request: Request, response: Response, database: DatabaseDep
) -> Answer[Campaign]:
    """Make a campaign with five lists and its first member, once however often the request arrives.

    That member's user alone is part of it: an admin who makes it for someone else is not.
    The answer is the campaign as it was made, also when it was changed since.
    """
    user_id = request.user.user_id
    member = new.first_member
    linked_to = member.user_id if "user_id" in member.model_fields_set else None
    waits_for = member.waits_for if "waits_for" in member.model_fields_set else None
    try:
        with saving():
            made = save_campaign(
                database,
                NewCampaign(new.name, member.name, linked_to, waits_for),
                user_id=user_id,
                request=sent_request("/campaigns", new),
            )
    except RequestIdReusedError as earlier:
        raise refusal_of_another(
            database,
            earlier,
            user_id,
            find=find_campaign_made_by,
            show=with_next_session_number,
        ) from earlier
    except LinkRefusedError as refused:
        raise refusal_to_link(refused) from refused
    if made.already_saved:
        response.status_code = HTTP_200_OK
    return _read_as_made(database, made.campaign_id)


def _read_as_made(database: Database, campaign_id: UUID) -> Answer[Campaign]:
    """Answer with a campaign as it was made, at the position of that change.

    Not as it is now: whoever made it need not be part of it, and would learn
    from a repeat what the group did there since.
    """
    with read_notebook(database) as reading:
        campaign = find_campaign_as_made(reading.connection, campaign_id)
    its_position = Position(reading.position.generation, campaign["change_number"])
    number = campaign["first_session_number"]
    return answer(
        its_position, Campaign.model_validate({**campaign, "next_session_number": number})
    )
