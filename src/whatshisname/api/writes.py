# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What every route that writes shares (``docs/design/api.md``, A route that writes)."""

import hashlib
import json
import logging
from contextlib import contextmanager
from typing import TYPE_CHECKING, Final, Literal

from fastapi import HTTPException
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as NoConnectionError
from starlette.status import HTTP_409_CONFLICT, HTTP_503_SERVICE_UNAVAILABLE

from whatshisname.api.problems import CHANGED_SINCE, REQUEST_ID_REUSED, ProblemError
from whatshisname.api.reads import position_text
from whatshisname.api.schemas import ChangedSince, RequestIdReused
from whatshisname.storage.changes import SentRequest
from whatshisname.storage.members import is_part_of
from whatshisname.storage.reading import read_notebook

if TYPE_CHECKING:
    from collections.abc import Callable, Iterator
    from uuid import UUID

    from pydantic import BaseModel
    from sqlalchemy import Connection, RowMapping

    from whatshisname.api.schemas import Addition, EntryToCorrect
    from whatshisname.storage.changes import RequestIdReusedError
    from whatshisname.storage.engines import Database
    from whatshisname.storage.entities import ChangedSinceError

CANNOT_SAVE: Final = "The notebook cannot save this right now; send the same request again"

_LOG: Final = logging.getLogger(__name__)


def sent_request(
    address: str, body: Addition | EntryToCorrect, *, method: Literal["POST", "PATCH"] = "POST"
) -> SentRequest:
    """Tell a request that adds something from every other one of its user's.

    The fingerprint is of what the request says, not of its bytes: the same
    request written with other spaces or its fields in another order is the
    same one.

    Args:
        address: Where it was sent, below ``/api``, with each identifier in it
            written as the server writes one.
        body: Its body, which has a ``request_id``.
        method: How it was sent.

    Returns:
        What storage recognises the request by when it arrives again.
    """
    # What was left out stays out, so a field added to the API later changes
    # no request a client is still repeating.
    said = [method, address, body.model_dump(mode="json", exclude_unset=True)]
    written = json.dumps(said, sort_keys=True, separators=(",", ":"))
    return SentRequest(body.request_id, hashlib.sha256(written.encode("ascii")).digest())


@contextmanager
def saving() -> Iterator[None]:
    """Answer 503 when the block cannot write because of the database, not of the request.

    Mostly another write held it for too long, or its disk is full. The
    client can send the same request again, which a refusal would not help.

    Raises:
        HTTPException: The database could not be written.
    """
    try:
        yield
    except (OperationalError, NoConnectionError) as error:
        # The error names the statement, and not what it was given.
        _LOG.warning("A user's change could not be saved.", exc_info=True)
        raise HTTPException(HTTP_503_SERVICE_UNAVAILABLE, CANNOT_SAVE) from error


def refusal_to_overwrite(changed: ChangedSinceError, refused: BaseModel) -> ProblemError:
    """Refuse a correction, and show what it would have overwritten.

    Args:
        changed: The refusal, as storage gives it.
        refused: The refused fields, as the answer shows them.

    Returns:
        The problem to answer with.
    """
    return ProblemError(
        ChangedSince(
            type=CHANGED_SINCE,
            title="What the correction would overwrite was changed after based_on",
            status=HTTP_409_CONFLICT,
            position=position_text(changed.position),
            data=refused,
        )
    )


def refusal_of_another(
    database: Database,
    earlier: RequestIdReusedError,
    user_id: UUID,
    *,
    find: Callable[[Connection, int], RowMapping | None],
    show: Callable[[Connection, RowMapping], BaseModel],
) -> ProblemError:
    """Refuse a request with the ``request_id`` of another, and show what that one was about.

    There is nothing to show when that one was about something of another
    kind, or in a campaign that the user is not part of any more.

    Args:
        database: The open database.
        earlier: The refusal, as storage gives it.
        user_id: The user who asks.
        find: Finds what a change was about, of the kind this request is
            about, by the change's number; None when that is of another kind.
            It has its ``campaign_id``.
        show: Gives what was found as the answer shows it.

    Returns:
        The problem to answer with.
    """
    with read_notebook(database) as reading:
        found = find(reading.connection, earlier.number)
        shown = None
        if found is not None and is_part_of(reading.connection, found["campaign_id"], user_id):
            shown = show(reading.connection, found)
        return ProblemError(
            RequestIdReused(
                type=REQUEST_ID_REUSED,
                title="Another request with this request_id was saved before",
                status=HTTP_409_CONFLICT,
                position=position_text(reading.position),
                data=shown,
            )
        )
