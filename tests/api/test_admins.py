# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of who the operator names as an admin, read from the environment at start.

That a user is told whether they are one is in ``test_me.py``, and that a
mistake ends the start in ``test_serve.py``.
"""

import pytest

from whatshisname.api.admins import ADMINS_VARIABLE, Admins, AdminsSettingError, load_admins
from whatshisname.storage.users import Identity

pytestmark = pytest.mark.small

ISSUER = "https://login.example.org"


@pytest.mark.parametrize(
    ("value", "subjects"),
    [
        ("Anna|A1-b2", {"Anna|A1-b2"}),
        (" anna ,bram,\n  carla\n", {"anna", "bram", "carla"}),
    ],
    ids=["one", "several, with white space around them"],
)
def test_the_setting_names_each_admin_by_their_subject(value: str, subjects: set[str]) -> None:
    assert load_admins({ADMINS_VARIABLE: value}, ISSUER) == Admins(ISSUER, frozenset(subjects))


@pytest.mark.parametrize("environ", [{}, {ADMINS_VARIABLE: ""}, {ADMINS_VARIABLE: " "}])
def test_without_the_setting_nobody_is_named(environ: dict[str, str]) -> None:
    # Compose passes a variable that is not set as an empty one.
    assert load_admins(environ, ISSUER) == Admins(ISSUER, frozenset())


@pytest.mark.parametrize(
    ("value", "told"),
    [
        ("anna,,carla", "admin 2 is empty"),
        ("anna,bram carla", "admin 2 has white space in it; put a comma between two admins"),
    ],
    ids=["empty", "white space"],
)
def test_a_mistake_is_told_by_its_place_and_not_by_what_was_written(value: str, told: str) -> None:
    with pytest.raises(AdminsSettingError) as refused:
        load_admins({ADMINS_VARIABLE: value}, ISSUER)
    assert str(refused.value) == f"{ADMINS_VARIABLE}: {told}"


@pytest.mark.parametrize(
    ("identity", "is_admin"),
    [
        (Identity(ISSUER, "Anna"), True),
        (Identity(ISSUER, "anna"), False),
        (Identity("https://another.example.org", "Anna"), False),
    ],
    ids=["named", "another case", "another login service"],
)
def test_only_the_named_subject_of_the_same_login_service_is_an_admin(
    identity: Identity, *, is_admin: bool
) -> None:
    assert Admins(ISSUER, frozenset({"Anna"})).include(identity) is is_admin


@pytest.mark.parametrize(
    ("value", "named"), [("anna", True), (" ", False)], ids=["somebody", "nobody"]
)
def test_the_admins_say_whether_the_setting_names_anyone(value: str, *, named: bool) -> None:
    assert load_admins({ADMINS_VARIABLE: value}, ISSUER).name_anyone is named
