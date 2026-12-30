# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Who a login makes a user of, and what that records."""

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import timedelta
from threading import Barrier
from typing import TYPE_CHECKING
from uuid import uuid7

import pytest
from sqlalchemy.exc import IntegrityError

from tests.fakes.clock import FakeWallClock
from tests.support.database import rows
from whatshisname.storage.engines import open_database
from whatshisname.storage.revisions import apply_revisions
from whatshisname.storage.tables import CHANGE, USER, USER_CLAIMS, USER_VERSION
from whatshisname.storage.users import (
    Identity,
    UserClaims,
    find_identities,
    find_identity,
    find_or_add_user,
    find_preferred_username,
    keep_claims,
)

if TYPE_CHECKING:
    from pathlib import Path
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


def test_users_are_found_by_their_subject_to_the_letter_at_every_login_service(
    database: Database,
) -> None:
    elsewhere = "https://elsewhere.example"
    for issuer, subject in ((ISSUER, "Anna"), (elsewhere, "Anna"), (ISSUER, "anna")):
        find_or_add_user(database, issuer=issuer, subject=subject)

    with database.reader.connect() as connection:
        found = find_identities(connection, {"Anna", "nobody"})
        none = find_identities(connection, frozenset())

    assert sorted(found) == [Identity(elsewhere, "Anna"), Identity(ISSUER, "Anna")]
    assert none == []


def test_each_login_puts_its_names_and_its_moment_in_the_place_of_the_last(
    database: Database, anna: UUID
) -> None:
    clock = FakeWallClock()
    first, second = clock.next, clock.next + timedelta(seconds=1)

    keep_claims(database, anna, UserClaims("Anna", " Anna|a "), clock=clock)
    [kept] = rows(database, USER_CLAIMS)
    keep_claims(database, anna, UserClaims("Anna de Wit", "anna"), clock=clock)

    assert kept == {
        "user_id": anna,
        "name": "Anna",
        "preferred_username": " Anna|a ",
        "logged_in_at": first,
    }
    assert rows(database, USER_CLAIMS) == [
        {
            "user_id": anna,
            "name": "Anna de Wit",
            "preferred_username": "anna",
            "logged_in_at": second,
        }
    ]
    # The one change is her first login: names are no part of the history.
    assert len(rows(database, CHANGE)) == 1


def test_a_name_the_login_service_no_longer_gives_is_not_kept(
    database: Database, anna: UUID
) -> None:
    keep_claims(database, anna, UserClaims("Anna", "anna"))

    keep_claims(database, anna, UserClaims(None, None))

    [kept] = rows(database, USER_CLAIMS)
    assert (kept["name"], kept["preferred_username"]) == (None, None)


def test_the_names_of_one_user_leave_those_of_another(database: Database, anna: UUID) -> None:
    bram = find_or_add_user(database, issuer=ISSUER, subject="bram")
    for user_id, name in ((anna, "Anna"), (bram, "Bram"), (anna, "Ann")):
        keep_claims(database, user_id, UserClaims(name, "the same"))

    assert {row["user_id"]: row["name"] for row in rows(database, USER_CLAIMS)} == {
        anna: "Ann",
        bram: "Bram",
    }


def test_a_users_preferred_username_is_found_as_the_login_service_gave_it(
    database: Database, anna: UUID
) -> None:
    bram = find_or_add_user(database, issuer=ISSUER, subject="bram")
    carla = find_or_add_user(database, issuer=ISSUER, subject="carla")
    keep_claims(database, anna, UserClaims("Anna", " Anna|a "))
    keep_claims(database, bram, UserClaims("Bram", None))

    with database.reader.connect() as connection:
        found = [find_preferred_username(connection, each) for each in (anna, bram, carla)]

    # Bram's login service gave none, and Carla has not logged in since names are kept.
    assert found == [" Anna|a ", None, None]


def test_two_logins_at_once_leave_the_names_of_one_of_them_whole(
    database: Database, anna: UUID
) -> None:
    together = Barrier(2)
    logins = [UserClaims("Anna", "anna"), UserClaims("Ann", "ann")]

    def log_in(claims: UserClaims) -> None:
        together.wait(timeout=30)
        keep_claims(database, anna, claims)

    with ThreadPoolExecutor(2) as threads:
        list(threads.map(log_in, logins))

    [kept] = rows(database, USER_CLAIMS)
    assert UserClaims(kept["name"], kept["preferred_username"]) in logins


def test_names_of_nobody_the_notebook_knows_are_refused(database: Database) -> None:
    with pytest.raises(IntegrityError):
        keep_claims(database, uuid7(), UserClaims("Anna", "anna"))


def test_a_user_from_before_names_were_kept_has_none_until_they_log_in(tmp_path: Path) -> None:
    path = tmp_path / "older.db"
    apply_revisions(path, up_to="0011")
    anna = uuid7()
    with closing(sqlite3.connect(path)) as older, older:
        older.execute("INSERT INTO user VALUES (?, ?, 'anna')", (anna.bytes, ISSUER))

    apply_revisions(path)

    with closing(open_database(path)) as database:
        before = rows(database, USER_CLAIMS)
        assert find_or_add_user(database, issuer=ISSUER, subject="anna") == anna
        keep_claims(database, anna, UserClaims("Anna", "anna"))
        after = rows(database, USER_CLAIMS)
    assert before == []
    assert [row["name"] for row in after] == ["Anna"]
