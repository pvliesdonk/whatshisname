# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the script that checks every commit is signed off by its author."""

import io
import subprocess
from typing import TYPE_CHECKING

import pytest

from scripts.check_sign_off import (
    Commit,
    absolute_git_dir,
    check_commit,
    main,
    next_commit_author,
    parse_log,
    read_commits,
)

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

PERSON = ("Ada Lovelace", "ada@example.org")
AUTHOR = "Ada Lovelace <ada@example.org>"
RENOVATE = ("renovate[bot]", "29139614+renovate[bot]@users.noreply.github.com")


def _commit(author: tuple[str, str], message: str) -> Commit:
    return Commit("0123456789abcdef", author[0], author[1], message)


@pytest.mark.small
@pytest.mark.parametrize(
    "message",
    [
        "fix: round down\n\nSigned-off-by: Ada Lovelace <ada@example.org>\n",
        "fix: round down\n\nsigned-off-by: Ada Lovelace <ADA@example.org>\n",
        (
            "fix: round down\n\nSigned-off-by: Someone Else <else@example.org>\n"
            "Signed-off-by: Ada L. <ada@example.org>\n"
        ),
    ],
    ids=["exact", "case-of-key-and-address", "one-of-several"],
)
def test_a_sign_off_with_the_authors_address_passes(message: str) -> None:
    assert check_commit(_commit(PERSON, message)) is None


@pytest.mark.small
def test_a_commit_without_a_sign_off_fails() -> None:
    problem = check_commit(_commit(PERSON, "fix: round down\n"))

    assert problem == f"0123456789ab by {AUTHOR} has no Signed-off-by line."


@pytest.mark.small
def test_a_sign_off_by_someone_else_fails() -> None:
    message = "fix: round down\n\nSigned-off-by: Someone Else <else@example.org>\n"

    problem = check_commit(_commit(PERSON, message))

    assert problem == f"0123456789ab by {AUTHOR} is not signed off by its author."


@pytest.mark.small
@pytest.mark.parametrize(
    "sign_off",
    [
        "renovate[bot] <29139614+renovate[bot]@users.noreply.github.com>",
        "renovate[bot] <bot@renovateapp.com>",
    ],
    ids=["recorded-address", "other-address"],
)
def test_a_bots_sign_off_passes_by_its_name_whatever_the_address(sign_off: str) -> None:
    message = f"chore(deps): update vite\n\nSigned-off-by: {sign_off}\n"

    assert check_commit(_commit(RENOVATE, message)) is None


@pytest.mark.small
def test_a_person_is_not_matched_by_name_alone() -> None:
    message = "fix: round down\n\nSigned-off-by: Ada Lovelace <other@example.org>\n"

    assert check_commit(_commit(PERSON, message)) is not None


@pytest.mark.small
def test_the_log_is_split_into_commits_with_their_whole_message() -> None:
    log = (
        "aaa\x1fAda\x1fada@example.org\x1ffix: one\n\nbody\n\x1e\n"
        "bbb\x1frenovate[bot]\x1fbot@example.org\x1fchore: two\n\x1e\n"
    )

    assert parse_log(log) == [
        Commit("aaa", "Ada", "ada@example.org", "fix: one\n\nbody"),
        Commit("bbb", "renovate[bot]", "bot@example.org", "chore: two"),
    ]


@pytest.mark.small
def test_main_fails_and_names_each_unsigned_commit(capsys: pytest.CaptureFixture[str]) -> None:
    signed = _commit(PERSON, "fix: a\n\nSigned-off-by: Ada Lovelace <ada@example.org>\n")
    unsigned = _commit(PERSON, "fix: b\n")

    status = main(["origin/main..HEAD"], read=lambda _: [signed, unsigned])

    out, err = capsys.readouterr()
    assert status == 1
    assert out == f"::error title=Sign-off::0123456789ab by {AUTHOR} has no Signed-off-by line.\n"
    assert "git commit -s" in err


@pytest.mark.small
def test_main_passes_when_every_commit_is_signed_off(capsys: pytest.CaptureFixture[str]) -> None:
    signed = _commit(PERSON, "fix: a\n\nSigned-off-by: Ada Lovelace <ada@example.org>\n")

    assert main(["origin/main..HEAD"], read=lambda _: [signed]) == 0
    assert "1 checked" in capsys.readouterr().out


@pytest.mark.small
def test_a_sign_off_must_name_its_signer_on_one_line() -> None:
    message = "fix: round down\n\nSigned-off-by:\n<ada@example.org>\n"

    assert check_commit(_commit(PERSON, message)) is not None


@pytest.mark.small
def test_main_reports_a_range_git_cannot_read(capsys: pytest.CaptureFixture[str]) -> None:
    def unreadable(revisions: Sequence[str]) -> list[Commit]:
        raise subprocess.CalledProcessError(128, ["git", "log", *revisions], stderr="bad range\n")

    assert main(["nowhere..HEAD"], read=unreadable) == 2
    err = capsys.readouterr().err
    assert err == "git could not list the commits of nowhere..HEAD:\nbad range\n"


@pytest.mark.small
@pytest.mark.parametrize(
    "mode", [["--hook"], ["--message", "COMMIT_EDITMSG"]], ids=["hook", "message"]
)
def test_only_a_range_can_leave_a_branch_out(mode: list[str]) -> None:
    assert main([*mode, "--not-on", "main"], stdin=io.StringIO("")) == 2


SIGNED = "fix: a\n\nSigned-off-by: Ada Lovelace <ada@example.org>\n"
TIP = "a" * 40
ZERO = "0" * 40


@pytest.mark.small
def test_the_hook_checks_what_the_push_sends_that_no_remote_has() -> None:
    asked: list[Sequence[str]] = []

    def read(revisions: Sequence[str]) -> list[Commit]:
        asked.append(revisions)
        return [_commit(PERSON, SIGNED)]

    stdin = io.StringIO(f"refs/heads/work {TIP} refs/heads/work {ZERO}\n")

    assert main(["--hook"], read=read, stdin=stdin) == 0
    assert asked == [[TIP, "--not", "--remotes"]]


@pytest.mark.small
def test_the_hook_refuses_a_push_with_an_unsigned_commit() -> None:
    stdin = io.StringIO(f"refs/heads/work {TIP} refs/heads/work {ZERO}\n")

    assert main(["--hook"], read=lambda _: [_commit(PERSON, "fix: b\n")], stdin=stdin) == 1


@pytest.mark.small
def test_the_hook_passes_a_push_that_only_deletes() -> None:
    def read(revisions: Sequence[str]) -> list[Commit]:
        raise AssertionError(revisions)

    stdin = io.StringIO(f"(delete) {ZERO} refs/heads/work {TIP}\n")

    assert main(["--hook"], read=read, stdin=stdin) == 0


@pytest.mark.medium
@pytest.mark.parametrize(
    ("message", "status"),
    [(SIGNED, 0), ("fix: a\n", 1)],
    ids=["signed", "unsigned"],
)
def test_a_commit_message_is_held_to_its_authors_sign_off(
    tmp_path: Path, message: str, status: int, capsys: pytest.CaptureFixture[str]
) -> None:
    path = tmp_path / "COMMIT_EDITMSG"
    path.write_text(message, encoding="utf-8")

    assert main(["--message", str(path)], author=lambda: PERSON, git_dir=lambda: tmp_path) == status
    if status:
        assert f"The commit by {AUTHOR} has no Signed-off-by line." in capsys.readouterr().err


@pytest.mark.medium
def test_a_merge_message_needs_no_sign_off(tmp_path: Path) -> None:
    path = tmp_path / "MERGE_MSG"
    path.write_text("Merge branch 'main'\n", encoding="utf-8")

    assert main(["--message", str(path)], author=lambda: None, git_dir=lambda: tmp_path) == 0


@pytest.mark.medium
def test_a_message_outside_the_git_directory_is_not_read(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    git_dir = tmp_path / ".git"
    git_dir.mkdir()
    for path in (tmp_path / "elsewhere", git_dir / ".." / "elsewhere"):
        path.write_text(SIGNED, encoding="utf-8")

        assert main(["--message", str(path)], author=lambda: PERSON, git_dir=lambda: git_dir) == 2
        assert "is not a commit message git gave this hook" in capsys.readouterr().err


@pytest.mark.small
@pytest.mark.parametrize(
    "error",
    [
        subprocess.CalledProcessError(128, ["git", "var"], stderr="no ident"),
        ValueError("no ident"),
    ],
    ids=["git-fails", "unreadable-ident"],
)
def test_a_message_check_reports_an_author_git_cannot_give(
    error: Exception, capsys: pytest.CaptureFixture[str]
) -> None:
    def author() -> tuple[str, str]:
        raise error

    assert main(["--message", "COMMIT_EDITMSG"], author=author) == 2
    assert capsys.readouterr().err == "git could not answer the commit-msg check:\nno ident\n"


@pytest.mark.small
def test_main_wants_one_way_to_run() -> None:
    assert main([], read=lambda _: []) == 2


_ENV = {
    "GIT_AUTHOR_NAME": PERSON[0],
    "GIT_AUTHOR_EMAIL": PERSON[1],
    "GIT_COMMITTER_NAME": PERSON[0],
    "GIT_COMMITTER_EMAIL": PERSON[1],
    "GIT_CONFIG_GLOBAL": "/dev/null",
    "GIT_CONFIG_NOSYSTEM": "1",
    "PATH": "/usr/bin:/bin",
}


def _git(repo: Path, *args: str) -> str:
    return subprocess.run(  # noqa: S603 -- git with fixed arguments in a temporary repository
        ["git", "-C", str(repo), *args],  # noqa: S607 -- git from PATH
        check=True,
        capture_output=True,
        text=True,
        env=_ENV,
    ).stdout.strip()


@pytest.mark.medium
def test_git_gives_the_range_without_its_merges(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _git(tmp_path, "init", "-q", "-b", "main")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "chore: base")
    _git(tmp_path, "switch", "-q", "-c", "work")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-s", "-m", "fix: signed")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "fix: unsigned")
    _git(tmp_path, "switch", "-q", "main")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "chore: later on main")
    _git(tmp_path, "switch", "-q", "work")
    _git(tmp_path, "merge", "-q", "--no-edit", "main")
    monkeypatch.chdir(tmp_path)

    commits = read_commits(["main..work"])

    assert [c.message.splitlines()[0] for c in commits] == ["fix: unsigned", "fix: signed"]
    assert [check_commit(c) is None for c in commits] == [False, True]


@pytest.mark.medium
def test_a_merge_of_main_is_held_to_its_own_commits_only(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    _git(tmp_path, "init", "-q", "-b", "main")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "chore: base")
    _git(tmp_path, "branch", "integration")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "fix: unsigned on main")
    _git(tmp_path, "switch", "-q", "-c", "sync", "integration")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-s", "-m", "fix: signed on the branch")
    _git(tmp_path, "merge", "-q", "--no-edit", "main")
    monkeypatch.chdir(tmp_path)

    assert main(["integration..sync", "--not-on", "main"]) == 0
    assert "(1 checked)" in capsys.readouterr().out

    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "fix: unsigned on the branch")

    assert main(["integration..sync", "--not-on", "main"]) == 1
    assert capsys.readouterr().out.count("::error") == 1


@pytest.mark.medium
def test_a_file_is_not_taken_for_the_branch_to_leave_out(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    _git(tmp_path, "init", "-q", "-b", "work")
    (tmp_path / "main").write_text("a file, and no branch\n", encoding="utf-8")
    _git(tmp_path, "add", "main")
    _git(tmp_path, "commit", "-q", "-m", "chore: base")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "fix: unsigned")
    monkeypatch.chdir(tmp_path)

    assert main(["HEAD~1..HEAD", "--not-on", "main"]) == 2
    assert "git could not list the commits" in capsys.readouterr().err


@pytest.mark.medium
def test_the_next_commits_author_comes_from_git_and_a_merge_has_none(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _git(tmp_path, "init", "-q", "-b", "main")
    _git(tmp_path, "commit", "-q", "--allow-empty", "-m", "chore: base")
    for name, value in _ENV.items():
        monkeypatch.setenv(name, value)
    monkeypatch.chdir(tmp_path)

    assert next_commit_author() == PERSON
    assert absolute_git_dir() == (tmp_path / ".git").resolve()

    (tmp_path / ".git" / "MERGE_HEAD").write_text(_git(tmp_path, "rev-parse", "HEAD") + "\n")

    assert next_commit_author() is None
