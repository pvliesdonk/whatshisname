# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The campaigns, and the router everything in a campaign hangs on."""

import logging
from typing import TYPE_CHECKING, Annotated, Final
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from starlette.status import HTTP_404_NOT_FOUND

from whatshisname.api.reads import DatabaseDep, answer
from whatshisname.api.schemas import Answer, Campaign, List, Member
from whatshisname.domain.sessions import next_session_number
from whatshisname.storage.campaigns import find_campaign, find_campaigns_of, find_lists
from whatshisname.storage.members import find_members, is_part_of
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import find_sessions

if TYPE_CHECKING:
    from sqlalchemy import Connection, RowMapping

_LOG: Final = logging.getLogger(__name__)

NO_SUCH_CAMPAIGN: Final = "There is no such campaign"

CampaignId = Annotated[UUID, Path()]
"""A campaign's identifier, from the address only.

Without ``Path``, FastAPI would take it from the query on a route whose address
lacks it, and the caller would choose which campaign is checked
(``docs/design/reference/fastapi-shared-checks.md``, A check that reads a path
parameter).
"""


def require_member(request: Request, campaign_id: CampaignId, database: DatabaseDep) -> None:
    """Let a request through only from a user who is part of the campaign.

    Anyone else is answered as for a campaign that is not there, and is not
    told which it is. The refusal is logged, without the address's query: that
    can hold what a user typed (``docs/design/threat-model.md``, T25).

    Args:
        request: The request, from a user who is logged in.
        campaign_id: The campaign in the address.
        database: The open database.

    Raises:
        HTTPException: The user is not part of the campaign, or there is none.
    """
    user_id = request.user.user_id
    with read_notebook(database) as reading:
        if is_part_of(reading.connection, campaign_id, user_id):
            return
    # The path is decoded, so it could hold a line break.
    address = quote(request.scope["path"])
    _LOG.warning(
        "Refused user %s, not part of the campaign: %s %s", user_id, request.method, address
    )
    raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_CAMPAIGN)


campaigns_router = APIRouter(prefix="/campaigns")
"""The campaigns themselves."""

campaign_router = APIRouter(
    prefix="/campaigns/{campaign_id}",
    dependencies=[Depends(require_member)],
    responses={HTTP_404_NOT_FOUND: {"description": NO_SUCH_CAMPAIGN}},
)
"""Every route in a campaign, one campaign itself included, for those who are part of it only."""


@campaigns_router.get("")
def read_campaigns(request: Request, database: DatabaseDep) -> Answer[list[Campaign]]:
    """Give the campaigns the user is part of, the oldest first; none is an empty list."""
    with read_notebook(database) as reading:
        campaigns = [
            _with_next_session_number(reading.connection, campaign)
            for campaign in find_campaigns_of(reading.connection, request.user.user_id)
        ]
        return answer(reading.position, campaigns)


@campaign_router.get("")
def read_campaign(campaign_id: CampaignId, database: DatabaseDep) -> Answer[Campaign]:
    """Give one campaign."""
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        return answer(reading.position, _with_next_session_number(reading.connection, campaign))


@campaign_router.get("/lists")
def read_lists(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[List]]:
    """Give the campaign's lists in their order, the archived ones too."""
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        lists = [List.model_validate(each) for each in find_lists(reading.connection, campaign_id)]
        return answer(reading.position, lists)


@campaign_router.get("/members")
def read_members(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[Member]]:
    """Give the campaign's members in the order they were added, the archived ones too."""
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        members = [
            Member.model_validate(each) for each in find_members(reading.connection, campaign_id)
        ]
        return answer(reading.position, members)


def _with_next_session_number(connection: Connection, campaign: RowMapping) -> Campaign:
    """Give a campaign, as storage has it, with the number a session started now gets."""
    sessions = find_sessions(connection, campaign["id"])
    number = next_session_number(sessions, first=campaign["first_session_number"])
    return Campaign.model_validate({**campaign, "next_session_number": number})


def existing_campaign(connection: Connection, campaign_id: UUID) -> RowMapping:
    """Find a campaign, or answer the request with a 404.

    Args:
        connection: What the route reads with.
        campaign_id: The campaign in the address.

    Returns:
        The campaign, as storage has it.

    Raises:
        HTTPException: There is no such campaign.
    """
    campaign = find_campaign(connection, campaign_id)
    if campaign is None:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_CAMPAIGN)
    return campaign
