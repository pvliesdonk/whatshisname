# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The campaigns, and the two routers everything in a campaign hangs on."""

import logging
from typing import TYPE_CHECKING, Annotated, Final
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from starlette.status import HTTP_404_NOT_FOUND, HTTP_409_CONFLICT, HTTP_503_SERVICE_UNAVAILABLE

from whatshisname.api.forgery import SAFE_METHODS
from whatshisname.api.problems import CAMPAIGN_ARCHIVED, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_from_text
from whatshisname.api.schemas import (
    Answer,
    Campaign,
    CampaignArchived,
    CampaignForAdmin,
    CampaignToCorrect,
    ChangedSince,
    CorrectedCampaign,
    RefusedCampaignFields,
)
from whatshisname.api.writes import CANNOT_SAVE, refusal_to_overwrite, saving
from whatshisname.domain.sessions import next_session_number
from whatshisname.storage.campaigns import (
    CORRECTABLE,
    CampaignArchivedError,
    CampaignCorrection,
    NoSuchCampaignError,
    find_campaign,
    find_campaigns_of,
    find_campaigns_with_member_counts,
)
from whatshisname.storage.campaigns import correct_campaign as save_correction
from whatshisname.storage.entities import ChangedSinceError
from whatshisname.storage.members import is_part_of
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import find_sessions
from whatshisname.storage.users import find_identity

if TYPE_CHECKING:
    from sqlalchemy import Connection, RowMapping

    from whatshisname.storage.campaigns import Correctable
    from whatshisname.storage.engines import Database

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
    raise _refusal_of_an_outsider(request)


def require_member_or_admin(
    request: Request, campaign_id: CampaignId, database: DatabaseDep
) -> bool:
    """Let a request through from a user who is part of the campaign, and from an admin.

    Anyone else is answered and logged as by ``require_member``, and so is an
    admin who asks for a campaign that is not there. An admin whose own member
    in the campaign is archived is let through as an admin.

    Args:
        request: The request, from a user who is logged in.
        campaign_id: The campaign in the address.
        database: The open database.

    Returns:
        Whether the user is part of the campaign; False for an admin who is
        not. FastAPI runs a check once for each request, so a route that
        depends on it too goes by the same answer.

    Raises:
        HTTPException: There is no such campaign, or the user is neither part
            of it nor an admin.
    """
    user_id = request.user.user_id
    with read_notebook(database) as reading:
        connection = reading.connection
        if is_part_of(connection, campaign_id, user_id):
            return True
        is_admin = request.app.state.admins.include(find_identity(connection, user_id))
        if is_admin and find_campaign(connection, campaign_id) is not None:
            return False
    raise _refusal_of_an_outsider(request)


IsPartOfIt = Annotated[bool, Depends(require_member_or_admin)]
"""Whether the user is part of the campaign, and not an admin who is let through as one."""


async def _refuse_number_from_an_outsider(request: Request, is_part_of_it: IsPartOfIt) -> None:
    """Refuse a correction of the first session's number by an admin not part of the campaign.

    The whole correction finds no campaign, whatever else is in it. It is a
    dependency because those run before the body is held against its
    description: so a number that does not fit is answered alike.

    Raises:
        HTTPException: The user is not part of the campaign, and the body has
            the number.
    """
    if is_part_of_it:
        return
    try:
        body = await request.json()
    except ValueError, RecursionError:
        # No JSON, sent as something else: the 422 for that comes next.
        return
    if isinstance(body, dict) and "first_session_number" in body:
        raise _refusal_of_an_outsider(request)


def _refusal_of_an_outsider(request: Request) -> HTTPException:
    """Log a request in a campaign that is not its user's, and say that there is no such one."""
    # The path is decoded, so it could hold a line break.
    address = quote(request.scope["path"])
    _LOG.warning(
        "Refused user %s, not part of the campaign: %s %s",
        request.user.user_id,
        request.method,
        address,
    )
    return HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_CAMPAIGN)


def require_in_use(request: Request, campaign_id: CampaignId, database: DatabaseDep) -> None:
    """Refuse a request that may change something in an archived campaign.

    It comes after the check of who asks, so that nobody else learns that the
    campaign is archived. One route is let through, the correction of the
    campaign itself: whether that brings the campaign back, which is the one
    change allowed, only its body says. ``correct_campaign`` in storage
    decides it, once the body is known to fit.

    Args:
        request: The request, from a user who may make it.
        campaign_id: The campaign in the address.
        database: The open database.

    Raises:
        ProblemError: The campaign is archived.
    """
    # The route function's name is the operation id (_operation_id in app.py).
    is_let_through = request.scope["route"].name == correct_campaign.__name__
    if request.method in SAFE_METHODS or is_let_through:
        return
    with read_notebook(database) as reading:
        campaign = find_campaign(reading.connection, campaign_id)
    if campaign is not None and campaign["archived"]:
        raise _refusal_of_a_change()


def _refusal_of_a_change() -> ProblemError:
    """Say that the campaign is archived."""
    return ProblemError(
        CampaignArchived(
            type=CAMPAIGN_ARCHIVED,
            title="The campaign is archived, and nothing in it changes until it is brought back",
            status=HTTP_409_CONFLICT,
        )
    )


campaigns_router = APIRouter(prefix="/campaigns")
"""The campaigns themselves."""

every_campaign_router = APIRouter(prefix="/admin/campaigns")
"""Every campaign; ``admin_router`` includes it."""

campaign_router = APIRouter(
    prefix="/campaigns/{campaign_id}",
    dependencies=[Depends(require_member), Depends(require_in_use)],
    responses={HTTP_404_NOT_FOUND: {"description": NO_SUCH_CAMPAIGN}},
)
"""Every route in a campaign, one campaign itself included, for those who are part of it only.

None changes anything while the campaign is archived.
"""

member_or_admin_router = APIRouter(
    prefix=campaign_router.prefix,
    dependencies=[Depends(require_member_or_admin), Depends(require_in_use)],
    responses=campaign_router.responses,
)
"""The routes in a campaign that are an admin's too, who need not be part of it.

Everything else in a campaign hangs on ``campaign_router``. None of these
changes anything while the campaign is archived either, but to bring it back.
"""


@campaigns_router.get("")
def read_campaigns(request: Request, database: DatabaseDep) -> Answer[list[Campaign]]:
    """Give the campaigns the user is part of, the oldest first; none is an empty list."""
    with read_notebook(database) as reading:
        campaigns = [
            with_next_session_number(reading.connection, campaign)
            for campaign in find_campaigns_of(reading.connection, request.user.user_id)
        ]
        return answer(reading.position, campaigns)


@every_campaign_router.get("")
def read_every_campaign(database: DatabaseDep) -> Answer[list[CampaignForAdmin]]:
    """Give every campaign of the notebook, the oldest first, with how many members it has.

    The admin need not be part of any, and gets nothing else of them here.
    """
    with read_notebook(database) as reading:
        campaigns = find_campaigns_with_member_counts(reading.connection)
        return answer(
            reading.position, [CampaignForAdmin.model_validate(each) for each in campaigns]
        )


@campaign_router.get("")
def read_campaign(campaign_id: CampaignId, database: DatabaseDep) -> Answer[Campaign]:
    """Give one campaign."""
    return _read_campaign(database, campaign_id)


@member_or_admin_router.patch(
    "",
    dependencies=[Depends(_refuse_number_from_an_outsider)],
    responses={
        HTTP_409_CONFLICT: {
            "model": ChangedSince[RefusedCampaignFields],
            "description": "A field to correct was changed after based_on; nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def correct_campaign(
    campaign_id: CampaignId,
    correction: CampaignToCorrect,
    request: Request,
    database: DatabaseDep,
    is_part_of_it: IsPartOfIt,
) -> Answer[CorrectedCampaign]:
    """Rename a campaign, give its first session another number, archive it or bring it back.

    Every other session's number follows the first one's. Bringing the campaign
    back is the one change an archived campaign takes, and goes alone. Nothing
    is saved when someone else changed one of the fields since the user read it.
    An admin who is not part of the campaign may correct all but the number:
    with that in the correction there is no such campaign, and the answer has
    null for that number and the next.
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
                CampaignCorrection(campaign_id, fields, based_on),
                user_id=request.user.user_id,
            )
    except NoSuchCampaignError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_CAMPAIGN) from error
    except CampaignArchivedError as error:
        raise _refusal_of_a_change() from error
    except ChangedSinceError as changed:
        refused = RefusedCampaignFields.model_validate(changed.present)
        raise refusal_to_overwrite(changed, refused) from changed
    corrected = _read_campaign(database, campaign_id)
    unseen = () if is_part_of_it else ("first_session_number", "next_session_number")
    shown = {**corrected.data.model_dump(), **dict.fromkeys(unseen)}
    return Answer(position=corrected.position, data=CorrectedCampaign.model_validate(shown))


def _read_campaign(database: Database, campaign_id: UUID) -> Answer[Campaign]:
    """Answer with a campaign as it is now."""
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        return answer(reading.position, with_next_session_number(reading.connection, campaign))


def with_next_session_number(connection: Connection, campaign: RowMapping) -> Campaign:
    """Give a campaign as an answer shows it, with the number a session started now gets.

    Args:
        connection: What the route reads with.
        campaign: The campaign, as storage has it.

    Returns:
        The campaign.
    """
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
