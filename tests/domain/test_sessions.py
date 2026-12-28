# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the order of the sessions, their numbers, and where a start leads."""

from datetime import UTC, date, datetime, timedelta
from uuid import UUID

import pytest

from whatshisname.domain.sessions import (
    Session,
    SessionMovedOnError,
    asks_from,
    date_and_place_after,
    in_order,
    next_session_number,
    number_sessions,
    refuse_text_that_should_ask,
    session_already_started,
)

pytestmark = pytest.mark.small

A_WEEK_AGO, TONIGHT = date(2026, 12, 16), date(2026, 12, 23)


def a_session(which: int, on: date, place: int = 1) -> Session:
    """A session of that date, at that place among those of the date."""
    return Session(
        id=UUID(int=which),
        date=on,
        title=None,
        place=place,
        started=datetime(2026, 12, 23, 20, 14, 7, 312000, tzinfo=UTC),
    )


# A week ago, and then a marathon of two.
FIRST, SECOND, THIRD = (
    a_session(9, A_WEEK_AGO, place=2),
    a_session(5, TONIGHT, place=1),
    a_session(7, TONIGHT, place=2),
)


def test_sessions_are_in_the_order_of_their_date_and_then_their_place() -> None:
    assert in_order([THIRD, FIRST, SECOND]) == [FIRST, SECOND, THIRD]


def test_sessions_are_numbered_from_the_campaigns_first_number() -> None:
    assert number_sessions([FIRST, SECOND], first=40) == {FIRST.id: 40, SECOND.id: 41}


@pytest.mark.parametrize(
    ("sessions", "number"),
    [([], 40), ([FIRST, SECOND], 42)],
    ids=["no session", "after the latest"],
)
def test_the_next_session_is_numbered_after_those_there_are(
    sessions: list[Session], number: int
) -> None:
    assert next_session_number(sessions, first=40) == number


def test_a_new_entry_asks_from_exactly_20_hours_after_the_start() -> None:
    assert asks_from(FIRST) == datetime(2026, 12, 24, 16, 14, 7, 312000, tzinfo=UTC)


def test_text_is_refused_from_the_moment_on_which_a_new_entry_asks() -> None:
    limit = asks_from(FIRST)

    refuse_text_that_should_ask(FIRST, limit - timedelta(microseconds=1))
    with pytest.raises(SessionMovedOnError):
        refuse_text_that_should_ask(FIRST, limit)


@pytest.mark.parametrize(
    ("sessions", "follows"),
    [([], None), ([FIRST, SECOND], SECOND.id)],
    ids=["the campaign has no session", "it names the latest"],
)
def test_a_start_that_knows_every_session_is_still_to_be_made(
    sessions: list[Session], follows: UUID | None
) -> None:
    assert session_already_started(sessions, follows) is None


@pytest.mark.parametrize(
    ("sessions", "follows"),
    [([SECOND], None), ([FIRST, SECOND], FIRST.id)],
    ids=["knowing of none", "knowing the one before"],
)
def test_a_start_means_the_only_session_it_does_not_know(
    sessions: list[Session], follows: UUID | None
) -> None:
    assert session_already_started(sessions, follows) == SECOND


@pytest.mark.parametrize(
    ("sessions", "follows"),
    [
        ([FIRST, SECOND], None),
        ([FIRST, SECOND, THIRD], FIRST.id),
        ([FIRST], UUID(int=1)),
    ],
    ids=["two unknown to none", "two further on", "no such session"],
)
def test_a_start_is_refused_when_nobody_can_tell_which_session_it_means(
    sessions: list[Session], follows: UUID | None
) -> None:
    with pytest.raises(SessionMovedOnError):
        session_already_started(sessions, follows)


@pytest.mark.parametrize(
    ("latest", "expected"),
    [
        (None, (TONIGHT, 1)),
        (FIRST, (TONIGHT, 1)),
        # The same date and an earlier one are apart: only the second shows
        # that the date sent gives way.
        (THIRD, (TONIGHT, 3)),
        (a_session(1, date(2026, 12, 24), place=4), (date(2026, 12, 24), 5)),
    ],
    ids=["the first", "a later date", "the same date", "an earlier date"],
)
def test_a_session_started_now_comes_after_the_latest(
    latest: Session | None, expected: tuple[date, int]
) -> None:
    assert date_and_place_after(latest, TONIGHT) == expected
