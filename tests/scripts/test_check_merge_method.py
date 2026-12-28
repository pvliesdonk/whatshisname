# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the script that checks how the new commits on main were merged."""

import subprocess
from typing import TYPE_CHECKING

import pytest

from scripts.check_merge_method import (
    main,
    merge_commits,
    problems,
    pull_request_head,
    source_branch,
)

if TYPE_CHECKING:
    from pathlib import Path

MESSAGE = "only an integration branch's final pull request is merged with a merge commit"


def _git(*args: str) -> str:
    return subprocess.run(  # noqa: S603 -- fixed git arguments, no shell
        ["git", *args],  # noqa: S607 -- git on PATH
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()


class Repo:
    """The repository in the working directory, with ``main`` checked out."""

    def head(self) -> str:
        """The commit ``main`` points to."""
        return _git("rev-parse", "main")

    def commit(self, subject: str) -> None:
        """Commit on the branch that is checked out."""
        _git("commit", "-q", "--allow-empty", "-m", subject)

    def merge(self, branch: str) -> str:
        """Commit on ``branch``, new or not, and merge it into ``main``; returns the merge."""
        if not _git("branch", "--list", branch):
            _git("branch", branch)
        _git("switch", "-q", branch)
        self.commit(f"feat: work on {branch}")
        _git("switch", "-q", "main")
        _git("merge", "-q", "--no-ff", "-m", f"merge {branch}", branch)
        return self.head()

    def branch_with_merge_of_main(self, branch: str) -> None:
        """Create ``branch``, move ``main`` on, and merge ``main`` into ``branch``."""
        _git("switch", "-q", "-c", branch)
        self.commit("feat: on the branch")
        _git("switch", "-q", "main")
        self.commit("fix: on main")
        _git("switch", "-q", branch)
        _git("merge", "-q", "--no-ff", "-m", "merge main", "main")
        _git("switch", "-q", "main")


@pytest.fixture
def repo(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Repo:
    """A repository with one commit on ``main``, as the working directory."""
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", "/dev/null")
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    for role in ("AUTHOR", "COMMITTER"):
        monkeypatch.setenv(f"GIT_{role}_NAME", "Test")
        monkeypatch.setenv(f"GIT_{role}_EMAIL", "test@example.invalid")
    monkeypatch.chdir(tmp_path)
    _git("init", "-q", "-b", "main")
    repository = Repo()
    repository.commit("first")
    return repository


@pytest.mark.medium
def test_merge_commit_from_an_integration_branch_passes(repo: Repo) -> None:
    sha = repo.merge("integration/sessions")
    assert problems([sha], head_ref=lambda _: "integration/sessions") == []


@pytest.mark.medium
def test_merge_commit_from_another_branch_fails(repo: Repo) -> None:
    sha = repo.merge("feat/x")
    assert problems([sha], head_ref=lambda _: "feat/x") == [
        f"{sha[:7]}: merge commit from `feat/x`; {MESSAGE}"
    ]


@pytest.mark.medium
def test_merge_commit_without_pull_request_fails(repo: Repo) -> None:
    sha = repo.merge("feat/x")
    assert problems([sha], head_ref=lambda _: None) == [
        f"{sha[:7]}: merge commit that belongs to no pull request; {MESSAGE}"
    ]


@pytest.mark.medium
def test_squash_commits_are_not_listed(repo: Repo) -> None:
    before = repo.head()
    repo.commit("feat: one")
    assert merge_commits(before, repo.head()) == []


@pytest.mark.medium
def test_merges_inside_an_integration_branch_are_not_listed(repo: Repo) -> None:
    before = repo.head()
    repo.branch_with_merge_of_main("integration/sessions")  # main merged into it first
    final = repo.merge("integration/sessions")
    assert merge_commits(before, repo.head()) == [final]


@pytest.mark.medium
def test_zero_before_checks_the_head_commit_only(repo: Repo) -> None:
    repo.merge("integration/earlier")
    sha = repo.merge("integration/sessions")
    assert merge_commits("0" * 40, sha) == [sha]


@pytest.mark.small
@pytest.mark.parametrize(
    ("head_repo", "expected"),
    [
        pytest.param({"full_name": "o/r"}, "integration/x", id="this-repository"),
        pytest.param({"full_name": "someone/r"}, "fork:integration/x", id="fork"),
        pytest.param(None, "fork:integration/x", id="deleted-fork"),
    ],
)
def test_a_branch_of_a_fork_is_not_an_integration_branch(
    head_repo: dict[str, str] | None, expected: str
) -> None:
    pulls = [{"head": {"ref": "integration/x", "repo": head_repo}}]
    assert source_branch(pulls, "o/r") == expected


@pytest.mark.small
def test_a_commit_without_pull_request_has_no_source_branch() -> None:
    assert source_branch([], "o/r") is None


@pytest.mark.small
def test_a_pull_request_github_lists_late_is_found() -> None:
    pull = {"head": {"ref": "integration/x", "repo": {"full_name": "o/r"}}}
    answers = iter([[], [], [pull]])
    waited: list[float] = []

    head = pull_request_head("o/r", "abc", lambda _repo, _sha: next(answers), waited.append)

    assert head == "integration/x"
    assert waited == [5, 10]


@pytest.mark.small
def test_the_search_for_a_pull_request_ends() -> None:
    waited: list[float] = []

    assert pull_request_head("o/r", "abc", lambda _repo, _sha: [], waited.append) is None
    assert waited == [5, 10, 20]


@pytest.mark.medium
@pytest.mark.parametrize(
    ("branch", "status"),
    [("integration/sessions", 0), ("feat/x", 1)],
    ids=["integration-branch", "another-branch"],
)
def test_main_fails_a_push_with_a_merge_commit_from_another_branch(
    repo: Repo,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    branch: str,
    status: int,
) -> None:
    monkeypatch.setenv("REPO", "o/r")
    before = repo.head()
    sha = repo.merge(branch)

    assert main([before, sha], head_ref=lambda _repo, _sha: branch) == status
    assert (sha[:7] in capsys.readouterr().err) == bool(status)


@pytest.mark.medium
def test_main_fails_when_git_cannot_list_the_commits(
    repo: Repo, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    # A shallow clone, or a force push, leaves the earlier commit out.
    monkeypatch.setenv("REPO", "o/r")

    assert main(["1" * 40, repo.head()], head_ref=lambda _repo, _sha: None) == 1
    assert capsys.readouterr().err.startswith("merge-method: git rev-list failed: ")


@pytest.mark.small
def test_main_asks_for_the_repository(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.delenv("REPO", raising=False)

    with pytest.raises(SystemExit) as stopped:
        main(["a", "b"])

    assert stopped.value.code == 2
    assert "set REPO" in capsys.readouterr().err
