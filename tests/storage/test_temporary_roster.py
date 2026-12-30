# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Temporary: the roster from a file. It goes with what it tests (#488)."""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING
from uuid import uuid7

import pytest

from tests.support.database import a_request, rows
from whatshisname.storage.campaigns import make_first_campaign
from whatshisname.storage.changes import record_change
from whatshisname.storage.members import NewMember, add_member
from whatshisname.storage.tables import CAMPAIGN, CHANGE, MEMBER, MEMBER_VERSION, USER
from whatshisname.storage.temporary_roster import (
    ListedMember,
    TemporaryRoster,
    TemporaryRosterError,
    fill_roster,
    parse_members,
    read_temporary_roster,
)
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path

    from whatshisname.storage.engines import Database

ISSUER = "https://login.example.org"

FILE = """
# The group.
[[member]]
name = " Anna "
subject = " subject-a "

[[member]]
name = "Bram"
subject = "subject-b"
"""


@pytest.fixture
def notebook(database: Database) -> Database:
    """A database with its one campaign, whose roster is empty."""
    make_first_campaign(database, "The Salt Road")
    return database


def roster(**names: str) -> TemporaryRoster:
    """What a file says that gives each subject a name."""
    members = (ListedMember(name=name, subject=subject) for subject, name in names.items())
    return TemporaryRoster(ISSUER, tuple(members))


def names_by_user(database: Database) -> dict[object, str]:
    """The name of each member, by the user they are linked to."""
    return {member["user_id"]: member["name"] for member in rows(database, MEMBER)}


@pytest.mark.small
def test_the_file_lists_a_name_and_a_subject_for_each_member() -> None:
    assert parse_members(FILE) == (
        ListedMember(name="Anna", subject="subject-a"),
        ListedMember(name="Bram", subject="subject-b"),
    )


@pytest.mark.small
def test_a_file_without_members_lists_nobody() -> None:
    assert parse_members("# Nobody yet.\n") == ()


@pytest.mark.small
def test_two_members_may_have_one_name() -> None:
    # The model keeps names apart nowhere: a group may have two Annas.
    assert len(parse_members(FILE.replace("Bram", "Anna"))) == 2


@pytest.mark.small
@pytest.mark.parametrize(
    ("before", "after", "told"),
    [
        ('"Bram"', "{Bram = 1, Bram = 2}", "line 8 is not TOML"),
        ("# The group.", 'Bram = "subject-b"', "it has something else than members"),
        (FILE, '[member]\nname = "Anna"', r"each member .* \[\[member\]\], in double brackets"),
        (FILE, 'member = ["Anna"]', r"each member .* \[\[member\]\], in double brackets"),
        ('name = "Bram"', 'Bram = "Bram"', "member 2 has something else than a name and a subject"),
        ('name = "Bram"', "", "member 2 has no name"),
        ('subject = "subject-b"', "", "member 2 has no subject"),
        ('"Bram"', "5", "the name of member 2 is not a text in quotes"),
        ('"Bram"', '" "', "the name of member 2 is blank"),
        ('"subject-b"', '""', "the subject of member 2 is blank"),
        ("subject-b", "subject-a", "members 1 and 2 have the same subject"),
    ],
)
def test_a_mistake_is_refused_by_its_place_and_repeats_nobody(
    before: str, after: str, told: str
) -> None:
    with pytest.raises(TemporaryRosterError, match=f"^{told}") as refused:
        parse_members(FILE.replace(before, after))
    # The message goes to the log.
    assert not any(said in str(refused.value) for said in ("Bram", "subject-"))


@pytest.mark.medium
def test_the_file_is_read_with_its_login_service(tmp_path: Path) -> None:
    (tmp_path / "roster.toml").write_text('[[member]]\nname = "Zoë"\nsubject = "z"\n', "utf-8")
    assert read_temporary_roster(tmp_path / "roster.toml", issuer=ISSUER) == roster(z="Zoë")


@pytest.mark.medium
@pytest.mark.parametrize(
    ("content", "told"),
    [
        (None, " cannot be read: No such file or directory"),
        (b'name = "Zo\xeb"', " is not a text file in UTF-8"),
        (b"[[member]]", ": member 1 has no name"),
    ],
)
def test_a_file_that_cannot_be_used_is_named(
    tmp_path: Path, content: bytes | None, told: str
) -> None:
    path = tmp_path / "roster.toml"
    if content is not None:
        path.write_bytes(content)
    with pytest.raises(TemporaryRosterError) as refused:
        read_temporary_roster(path, issuer=ISSUER)
    assert str(refused.value) == f"{path}{told}"


@pytest.mark.medium
def test_members_are_added_in_one_change_of_the_notebooks_own(notebook: Database) -> None:
    [campaign] = rows(notebook, CAMPAIGN)
    anna, bram = (find_or_add_user(notebook, issuer=ISSUER, subject=each) for each in "ab")

    fill_roster(notebook, roster(a="Anna", b="Bram"))

    members = rows(notebook, MEMBER)
    assert [{**each, "id": None} for each in members] == [
        {
            "id": None,
            "campaign_id": campaign["id"],
            "name": name,
            "user_id": user,
            "archived": 0,
            "waits_for": None,
        }
        for name, user in (("Anna", anna), ("Bram", bram))
    ]
    change = rows(notebook, CHANGE)[-1]
    assert (change["campaign_id"], change["user_id"]) == (campaign["id"], None)
    recorded = {"change_number": change["number"], "removed": 0}
    assert rows(notebook, MEMBER_VERSION) == [{**each, **recorded} for each in members]


@pytest.mark.medium
def test_the_same_file_again_changes_nothing(notebook: Database) -> None:
    find_or_add_user(notebook, issuer=ISSUER, subject="a")
    fill_roster(notebook, roster(a="Anna"))
    before = rows(notebook, CHANGE), rows(notebook, MEMBER)

    fill_roster(notebook, roster(a="Anna"))

    assert (rows(notebook, CHANGE), rows(notebook, MEMBER)) == before


@pytest.mark.medium
def test_a_member_is_renamed_by_their_user_and_stays_archived(notebook: Database) -> None:
    find_or_add_user(notebook, issuer=ISSUER, subject="a")
    fill_roster(notebook, roster(a="Anna"))
    [member] = rows(notebook, MEMBER)
    with record_change(notebook, user_id=None, campaign_id=member["campaign_id"]) as write:
        write.change(MEMBER, {"id": member["id"], "archived": 1})

    fill_roster(notebook, roster(a="Annabel"))

    assert rows(notebook, MEMBER) == [{**member, "name": "Annabel", "archived": 1}]


@pytest.mark.medium
def test_a_member_who_waits_is_left_at_that_beside_the_ones_of_the_file(
    notebook: Database,
) -> None:
    anna = find_or_add_user(notebook, issuer=ISSUER, subject="a")
    waiting = NewMember(rows(notebook, CAMPAIGN)[0]["id"], "Anna", waits_for="anna")
    add_member(notebook, waiting, user_id=anna, request=a_request())

    fill_roster(notebook, roster(a="Anna"))

    assert [(each["user_id"], each["waits_for"]) for each in rows(notebook, MEMBER)] == [
        (None, "anna"),
        (anna, None),
    ]


@pytest.mark.medium
def test_nothing_changes_in_an_archived_campaign_until_it_is_back(
    notebook: Database, caplog: pytest.LogCaptureFixture
) -> None:
    anna = find_or_add_user(notebook, issuer=ISSUER, subject="a")
    fill_roster(notebook, roster(a="Anna"))
    find_or_add_user(notebook, issuer=ISSUER, subject="b")
    listed = roster(a="Annabel", b="Bram")
    campaign_id = rows(notebook, CAMPAIGN)[0]["id"]

    def set_archived(archived: int) -> None:
        with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
            write.change(CAMPAIGN, {"id": campaign_id, "archived": archived})

    set_archived(1)
    before = rows(notebook, CHANGE)

    with caplog.at_level(logging.WARNING, logger="whatshisname"):
        fill_roster(notebook, listed)

    assert names_by_user(notebook) == {anna: "Anna"}
    assert rows(notebook, CHANGE) == before
    assert caplog.messages == ["the temporary roster file is passed over: the campaign is archived"]

    set_archived(0)
    fill_roster(notebook, listed)
    assert sorted(names_by_user(notebook).values()) == ["Annabel", "Bram"]


@pytest.mark.medium
def test_a_member_the_file_no_longer_lists_stays(notebook: Database) -> None:
    anna, bram = (find_or_add_user(notebook, issuer=ISSUER, subject=each) for each in "ab")
    fill_roster(notebook, roster(a="Anna", b="Bram"))

    fill_roster(notebook, roster(b="Bram"))

    assert names_by_user(notebook) == {anna: "Anna", bram: "Bram"}


@pytest.mark.medium
def test_a_member_waits_for_the_first_login_of_their_user(
    notebook: Database, caplog: pytest.LogCaptureFixture
) -> None:
    anna = find_or_add_user(notebook, issuer=ISSUER, subject="a")
    # The same subject at another login service is someone else.
    find_or_add_user(notebook, issuer="https://other.example.org", subject="b")
    listed = roster(a="Anna", b="Bram")

    with caplog.at_level(logging.WARNING, logger="whatshisname"):
        fill_roster(notebook, listed)

    [told] = caplog.messages
    assert told.startswith("member 2 of the temporary roster file is not in the campaign")
    assert "Bram" not in told
    assert names_by_user(notebook) == {anna: "Anna"}
    assert len(rows(notebook, USER)) == 2

    bram = find_or_add_user(notebook, issuer=ISSUER, subject="b")
    fill_roster(notebook, listed)
    assert names_by_user(notebook) == {anna: "Anna", bram: "Bram"}


@pytest.mark.medium
@pytest.mark.parametrize("campaigns", [0, 2])
def test_it_does_not_guess_which_campaign_the_file_is_for(
    database: Database, campaigns: int
) -> None:
    find_or_add_user(database, issuer=ISSUER, subject="a")
    for _ in range(campaigns):
        campaign_id = uuid7()
        with record_change(database, user_id=None, campaign_id=campaign_id) as write:
            write.add(
                CAMPAIGN,
                {"id": campaign_id, "name": "One", "archived": 0, "first_session_number": 1},
            )

    with pytest.raises(TemporaryRosterError, match=f"there are {campaigns}$"):
        fill_roster(database, roster(a="Anna"))

    assert rows(database, MEMBER) == []
