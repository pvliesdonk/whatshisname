# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes that serve a campaign's sessions and start one (``docs/design/api.md``)."""

from typing import TYPE_CHECKING

from fastapi import APIRouter, Request, Response
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.problems import SESSION_MOVED_ON, ProblemError
from whatshisname.api.reads import DatabaseDep, answer, position_text
from whatshisname.api.schemas import Answer, Session, SessionMovedOn, SessionToStart
from whatshisname.api.writes import CANNOT_SAVE, saving
from whatshisname.domain.sessions import SessionMovedOnError, asks_from, number_sessions
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.sessions import SessionStart, find_sessions
from whatshisname.storage.sessions import start_session as save_start

if TYPE_CHECKING:
    from uuid import UUID

    from sqlalchemy import Connection, RowMapping

    from whatshisname.storage.engines import Database

sessions_router = APIRouter()
"""The sessions; ``campaign_router`` includes it."""


@sessions_router.get("/sessions")
def read_sessions(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[Session]]:
    """Give the campaign's sessions in their order, the latest last."""
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        return answer(reading.position, sessions_of(reading.connection, campaign))


@sessions_router.post(
    "/sessions/start",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": Answer[Session],
            "description": "It was started before; this is the session as it is now",
        },
        HTTP_409_CONFLICT: {
            "model": SessionMovedOn,
            "description": "Nobody can tell which session it means; none is started",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def start_session(
    campaign_id: CampaignId,
    start: SessionToStart,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> Answer[Session]:
    """Start the session that follows another, or give the one that was started since."""
    try:
        with saving():
            started = save_start(
                database,
                SessionStart(campaign_id, start.follows, start.date),
                user_id=request.user.user_id,
            )
    except SessionMovedOnError as error:
        raise refusal_of_a_start(database, campaign_id) from error
    if started.already_started:
        response.status_code = HTTP_200_OK
    with read_notebook(database) as reading:
        campaign = existing_campaign(reading.connection, campaign_id)
        return answer(
            reading.position, session_of(reading.connection, campaign, started.session_id)
        )


def sessions_of(connection: Connection, campaign: RowMapping) -> list[Session]:
    """Give a campaign's sessions with what is worked out about each.

    Args:
        connection: What the route reads with.
        campaign: The campaign, as storage has it.

    Returns:
        The sessions in their order, the latest last.
    """
    sessions = find_sessions(connection, campaign["id"])
    numbers = number_sessions(sessions, first=campaign["first_session_number"])
    return [
        Session(
            id=each.id,
            number=numbers[each.id],
            date=each.date,
            title=each.title,
            asks_from=asks_from(each) if each.id == sessions[-1].id else None,
        )
        for each in sessions
    ]


def session_of(connection: Connection, campaign: RowMapping, session_id: UUID) -> Session:
    """Give the session a write was about, which need not be the latest by now.

    Args:
        connection: What the route reads with.
        campaign: The campaign, as storage has it.
        session_id: One of its sessions.

    Returns:
        The session, as the campaign's sessions have it.
    """
    [session] = [each for each in sessions_of(connection, campaign) if each.id == session_id]
    return session


def refusal_of_a_start(database: Database, campaign_id: UUID) -> ProblemError:
    """Refuse a start because the campaign has moved on, and show the latest session.

    Args:
        database: The open database.
        campaign_id: The campaign of the start.

    Returns:
        The refusal, for the route to raise.
    """
    with read_notebook(database) as reading:
        sessions = sessions_of(
            reading.connection, existing_campaign(reading.connection, campaign_id)
        )
        return ProblemError(
            SessionMovedOn(
                type=SESSION_MOVED_ON,
                title="The campaign has moved on since the session this start follows",
                status=HTTP_409_CONFLICT,
                position=position_text(reading.position),
                data=sessions[-1] if sessions else None,
            )
        )
