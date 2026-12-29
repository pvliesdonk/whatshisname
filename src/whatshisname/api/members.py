# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes of a campaign's roster: its members (``docs/design/api.md``)."""

from typing import TYPE_CHECKING

from fastapi import APIRouter, Request, Response
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.problems import REQUEST_ID_REUSED, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_text
from whatshisname.api.schemas import Answer, Member, MemberToAdd, RequestIdReused
from whatshisname.api.writes import CANNOT_SAVE, saving, sent_request
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.members import (
    NewMember,
    find_member_added_by,
    find_members,
    is_part_of,
)
from whatshisname.storage.members import add_member as save_member
from whatshisname.storage.reading import read_notebook

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

members_router = APIRouter(prefix="/members")
"""The members; ``campaign_router`` includes it."""


@members_router.get("")
def read_members(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[Member]]:
    """Give the campaign's members in the order they were added, the archived ones too."""
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        members = [
            Member.model_validate(each) for each in find_members(reading.connection, campaign_id)
        ]
        return answer(reading.position, members)


@members_router.post(
    "",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": Answer[Member],
            "description": "The same request added them before; this is the member as they are now",
        },
        HTTP_409_CONFLICT: {
            "model": RequestIdReused[Member],
            "description": "Another request with this request_id was saved before, and this is "
            "the member it added, or null when it added none or one in a campaign the user is "
            "not part of; nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def add_member(
    campaign_id: CampaignId,
    new: MemberToAdd,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> Answer[Member]:
    """Add a member without a user to the campaign, once however often the request arrives."""
    user_id = request.user.user_id
    try:
        with saving():
            added = save_member(
                database,
                NewMember(campaign_id, new.name),
                user_id=user_id,
                request=sent_request(f"/campaigns/{campaign_id}/members", new),
            )
    except RequestIdReusedError as earlier:
        raise _refusal_of_another(database, earlier, user_id) from earlier
    if added.already_saved:
        response.status_code = HTTP_200_OK
    with read_notebook(database) as reading:
        members = find_members(reading.connection, campaign_id)
        [member] = [each for each in members if each["id"] == added.member_id]
        return answer(reading.position, Member.model_validate(member))


def _refusal_of_another(
    database: Database, earlier: RequestIdReusedError, user_id: UUID
) -> ProblemError:
    """Refuse a request with the identifier of another, and show the member that one added.

    Not when it added something else, or a member of a campaign that the user
    is not part of any more.
    """
    with read_notebook(database) as reading:
        member = find_member_added_by(reading.connection, earlier.number)
        is_shown = member is not None and is_part_of(
            reading.connection, member["campaign_id"], user_id
        )
        return ProblemError(
            RequestIdReused[Member](
                type=REQUEST_ID_REUSED,
                title="Another request with this request_id was saved before",
                status=HTTP_409_CONFLICT,
                position=position_text(reading.position),
                data=Member.model_validate(member) if is_shown else None,
            )
        )
