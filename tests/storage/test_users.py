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
    NamedUser,
    UserClaims,
    find_identities,
    find_identity,
    find_named_users,
    find_or_add_user,
    find_preferred_username,
    find_user_by_preferred_username,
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


def add_named(database: Database, subject: str, claims: UserClaims, clock: FakeWallClock) -> UUID:
    """A user who has logged in with these names."""
    user_id = find_or_add_user(database, issuer=ISSUER, subject=subject)
    keep_claims(database, user_id, claims, clock=clock)
    return user_id


def id_by_preferred_username(database: Database, preferred_username: str) -> UUID | None:
    """The identifier of the user whom this name means."""
    with database.reader.connect() as connection:
        found = find_user_by_preferred_username(connection, preferred_username)
    return found.id if found else None


def test_users_come_by_the_name_a_person_looks_for(database: Database) -> None:
    clock = FakeWallClock()
    names = [
        UserClaims("Zoë", "a"),
        UserClaims(None, " Émile "),
        UserClaims("emma", "e2"),
        UserClaims("Emma", "E1"),
        UserClaims("Emma", None),
        UserClaims("anna", None),
    ]
    for number, claims in enumerate(names):
        add_named(database, str(number), claims, clock)

    with database.reader.connect() as connection:
        found = [each[1:] for each in find_named_users(connection)]

    assert found == [
        ("anna", None),
        (None, " Émile "),
        ("Emma", None),
        ("Emma", "E1"),
        ("emma", "e2"),
        ("Zoë", "a"),
    ]


def test_a_user_without_any_name_is_not_among_those_with_one(
    database: Database, anna: UUID
) -> None:
    bram = add_named(database, "bram", UserClaims(None, None), FakeWallClock())

    with database.reader.connect() as connection:
        found = find_named_users(connection)

    # Anna has not logged in since the names are kept; Bram's login service gives none.
    assert {row["id"] for row in rows(database, USER)} == {anna, bram}
    assert found == []


@pytest.mark.parametrize(
    ("kept", "typed", "is_found"),
    [
        (" Bram ", "bRAM", True),
        ("bram", "\tbram ", True),
        ("ÉMILE", "émile", True),
        ("Strauß", "STRAUSS", True),
        ("émile", "emile", False),
        ("bram", "bra", False),
    ],
)
def test_a_preferred_username_is_compared_without_capitals_and_the_spaces_around_it(
    database: Database, kept: str, typed: str, *, is_found: bool
) -> None:
    bram = add_named(database, "b", UserClaims("Bram", kept), FakeWallClock())

    with database.reader.connect() as connection:
        found = find_user_by_preferred_username(connection, typed)

    assert found == (NamedUser(bram, "Bram", kept) if is_found else None)


def test_a_blank_preferred_username_finds_nobody(database: Database) -> None:
    add_named(database, "b", UserClaims("Bram", None), FakeWallClock())

    assert id_by_preferred_username(database, " ") is None


def test_of_two_users_with_one_preferred_username_it_means_the_last_to_log_in(
    database: Database,
) -> None:
    clock = FakeWallClock()
    first = add_named(database, "1", UserClaims("First", "bram"), clock)
    second = add_named(database, "2", UserClaims("Second", "Bram"), clock)
    before = id_by_preferred_username(database, "bram")

    keep_claims(database, first, UserClaims("First", "bram"), clock=clock)

    assert (before, id_by_preferred_username(database, "bram")) == (second, first)


def test_of_two_who_logged_in_at_one_moment_the_name_means_the_one_added_last(
    database: Database,
) -> None:
    moment = FakeWallClock().next
    first, second = (
        find_or_add_user(database, issuer=ISSUER, subject=subject) for subject in ("1", "2")
    )
    for user_id in (second, first):
        keep_claims(database, user_id, UserClaims("Bram", "bram"), clock=lambda: moment)

    assert id_by_preferred_username(database, "bram") == second
