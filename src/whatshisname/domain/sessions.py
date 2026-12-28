# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""A campaign's sessions: their order, their numbers, and when the next one starts.

What each rule is for is in ``docs/design/storage.md``, Starting a session.
"""

import datetime as dt
from dataclasses import dataclass
from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping, Sequence
    from uuid import UUID

ASKS_AFTER: Final = dt.timedelta(hours=20)
"""How long after a session started a new entry goes into it without asking."""


class SessionMovedOnError(Exception):
    """The campaign's sessions went on, and the start does not say which one is meant now."""


@dataclass(frozen=True)
class Session:
    """A session, with when it started.

    Attributes:
        id: Its identifier.
        date: Its date.
        title: Its title; None for none.
        place: Its place among the campaign's sessions of the same date.
        started: The moment of the change that made it.
    """

    id: UUID
    date: dt.date
    title: str | None
    place: int
    started: dt.datetime


def in_order(sessions: Iterable[Session]) -> list[Session]:
    """Put a campaign's sessions in their order, the latest last.

    When they started plays no part: the server's clock can be set back.

    Args:
        sessions: The sessions, in any order.

    Returns:
        The sessions by date, and by place where they share one.
    """
    return sorted(sessions, key=lambda each: (each.date, each.place))


def number_sessions(sessions: Sequence[Session], *, first: int) -> Mapping[UUID, int]:
    """Work out the number of each of a campaign's sessions.

    Args:
        sessions: All of the campaign's sessions, in their order.
        first: The number the campaign gives its first session.

    Returns:
        The numbers, by the session's identifier.
    """
    return {each.id: number for number, each in enumerate(sessions, start=first)}


def next_session_number(sessions: Sequence[Session], *, first: int) -> int:
    """Work out the number a session started now gets, which comes after every other one.

    Args:
        sessions: All of the campaign's sessions.
        first: The number the campaign gives its first session.

    Returns:
        The number after the latest session's; ``first`` when there is none.
    """
    return first + len(sessions)


def asks_from(latest: Session) -> dt.datetime:
    """Tell from which moment a new entry asks whether it is still the same session.

    Args:
        latest: The campaign's latest session.

    Returns:
        The first moment at which it asks. Before it, the entry goes into that
        session.
    """
    return latest.started + ASKS_AFTER


def refuse_text_that_should_ask(session: Session, now: dt.datetime) -> None:
    """Refuse text that would go unasked into a session about which a new entry asks.

    Args:
        session: The session that a start with text means, and that someone
            else started: the campaign's latest.
        now: The moment by the server's clock.

    Raises:
        SessionMovedOnError: A new entry asks by now.
    """
    if now >= asks_from(session):
        message = "the session started since is one a new entry asks about"
        raise SessionMovedOnError(message)


def session_already_started(sessions: Sequence[Session], follows: UUID | None) -> Session | None:
    """Find the session a start means, when someone else started it already.

    Args:
        sessions: All of the campaign's sessions, in their order.
        follows: The latest session that whoever starts one knows; None when
            they know of none.

    Returns:
        The one session after it, or None when the next one is still to be made.

    Raises:
        SessionMovedOnError: There are several after it, or the campaign has
            no such session, so nobody can tell which one is meant.
    """
    after = sessions
    if follows is not None:
        known = [each.id for each in sessions]
        if follows not in known:
            message = "the campaign has no such session to follow"
            raise SessionMovedOnError(message)
        after = sessions[known.index(follows) + 1 :]
    if len(after) > 1:
        message = "several sessions were started since"
        raise SessionMovedOnError(message)
    return after[0] if after else None


def date_and_place_after(latest: Session | None, date: dt.date) -> tuple[dt.date, int]:
    """Decide where a session goes that is started now: after every other one.

    Args:
        latest: The campaign's latest session; None when it has none.
        date: The date on the phone that starts it.

    Returns:
        Its date, which is never before the latest session's, and its place
        among the sessions of that date, from 1.
    """
    if latest is None or latest.date < date:
        return date, 1
    return latest.date, latest.place + 1
