# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Who a login makes a user of, and what that records."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from typing import TYPE_CHECKING

import pytest

from tests.support.database import rows
from whatshisname.storage.tables import CHANGE, USER, USER_VERSION
from whatshisname.storage.users import Identity, find_identity, find_or_add_user

if TYPE_CHECKING:
    from uuid import UUID

    from whatshisname.storage.engines import Database

pytestmark = pytest.mark.medium

ISSUER = "https://login.example"


def test_a_first_login_adds_the_user_as_their_own_change(database: Database) -> None:
    anna = find_or_add_user(database, issuer=ISSUER, subject="anna")

    row = {"id": anna, "issuer": ISSUER, "subject": "anna"}
    assert rows(database, USER) == [row]
    assert rows(database, USER_VERSION) == [{**row, "change_number": 1, "removed": 0}]
    [change] = rows(database, CHANGE)
    assert (change["campaign_id"], change["user_id"]) == (None, anna)


def test_a_later_login_finds_the_user_and_records_nothing(database: Database) -> None:
    first = find_or_add_user(database, issuer=ISSUER, subject="anna")

    assert find_or_add_user(database, issuer=ISSUER, subject="anna") == first
    assert len(rows(database, CHANGE)) == 1


@pytest.mark.parametrize(
    ("issuer", "subject"),
    [(ISSUER, "bram"), ("https://elsewhere.example", "anna")],
    ids=["another subject", "another issuer"],
)
def test_a_user_is_the_same_issuer_and_subject(
    database: Database, issuer: str, subject: str
) -> None:
    anna = find_or_add_user(database, issuer=ISSUER, subject="anna")

    assert find_or_add_user(database, issuer=issuer, subject=subject) != anna
    assert len(rows(database, USER)) == 2


def test_two_first_logins_at_once_make_one_user(database: Database) -> None:
    together = Barrier(2)

    def log_in(_: int) -> UUID:
        together.wait(timeout=30)
        return find_or_add_user(database, issuer=ISSUER, subject="anna")

    with ThreadPoolExecutor(2) as threads:
        first, second = threads.map(log_in, range(2))

    assert first == second
    assert [user["id"] for user in rows(database, USER)] == [first]
    assert len(rows(database, CHANGE)) == 1


def test_a_users_identity_is_given_exactly_as_the_login_service_wrote_it(
    database: Database,
) -> None:
    find_or_add_user(database, issuer=ISSUER, subject="bram")
    anna = find_or_add_user(database, issuer=ISSUER, subject="Anna|A1-b2")

    with database.reader.connect() as connection:
        assert find_identity(connection, anna) == Identity(ISSUER, "Anna|A1-b2")
