# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Require that a merge commit on main comes from an integration branch.

The ruleset of ``main`` allows a squash and a merge commit for every pull
request, because a ruleset selects the target branch and not the source. Only
an integration branch's final pull request is merged with a merge commit
(``docs/contribute/integration-branches.md``). The ``Merge method`` job of
``ci.yml`` runs this script on every push to ``main``, so it reports a wrong
merge after the fact; it cannot prevent one. What GitHub does here:
``docs/design/reference/github-integration-branches.md``.

Only the first-parent line of the push is read: a merge of ``main`` inside an
integration branch is part of that branch's history and passes.

Usage, with ``REPO`` set to ``owner/name`` and ``gh`` signed in::

    uv run python -m scripts.check_merge_method BEFORE AFTER
"""

import argparse
import json
import os
import re
import subprocess
import sys
import time
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from collections.abc import Callable, Sequence

INTEGRATION_PREFIX = "integration/"
RULE = "only an integration branch's final pull request is merged with a merge commit"
_ZERO = re.compile(r"0{40}|0{64}")
# Seconds to wait before each further look for a commit's pull request.
_WAITS = (5, 10, 20)


def _run(*command: str) -> str:
    return subprocess.run(  # noqa: S603 -- git or gh with fixed arguments, no shell
        command,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()


def merge_commits(before: str, after: str) -> list[str]:
    """The merge commits a push added to the branch itself, oldest first.

    Args:
        before: The commit the branch pointed to before the push, or all
            zeros when the push created the branch; then only ``after`` is
            looked at.
        after: The commit the branch points to now.
    """
    commits = ["--no-walk", after] if _ZERO.fullmatch(before) else [f"{before}..{after}"]
    return _run(
        "git", "rev-list", "--first-parent", "--min-parents=2", "--reverse", *commits
    ).splitlines()


def problems(shas: Sequence[str], head_ref: Callable[[str], str | None]) -> list[str]:
    """Say which merge commits did not come from an integration branch.

    Args:
        shas: The merge commits to check.
        head_ref: Gives the source branch of the pull request a commit
            belongs to, or ``None`` when it belongs to none.
    """
    found: list[str] = []
    for sha in shas:
        ref = head_ref(sha)
        if ref is None:
            found.append(f"{sha[:7]}: merge commit that belongs to no pull request; {RULE}")
        elif not ref.startswith(INTEGRATION_PREFIX):
            found.append(f"{sha[:7]}: merge commit from `{ref}`; {RULE}")
    return found


def source_branch(pulls: Sequence[dict[str, Any]], repo: str) -> str | None:
    """The source branch of a commit's pull request, or ``None`` without one.

    A fork can name a branch ``integration/x`` too, so a branch that is not in
    ``repo`` is given as ``fork:<branch>``.

    Args:
        pulls: The pull requests GitHub's API lists for the commit.
        repo: The repository the commit is in, as ``owner/name``.
    """
    if not pulls:
        return None
    head = pulls[0]["head"]
    # GitHub gives null for the repository of a deleted fork.
    if head["repo"] is None or head["repo"]["full_name"] != repo:
        return f"fork:{head['ref']}"
    ref: str = head["ref"]
    return ref


def _pulls(repo: str, sha: str) -> list[dict[str, Any]]:
    """The pull requests GitHub's API lists for a commit."""
    pulls: list[dict[str, Any]] = json.loads(_run("gh", "api", f"repos/{repo}/commits/{sha}/pulls"))
    return pulls


def pull_request_head(
    repo: str,
    sha: str,
    pulls: Callable[[str, str], Sequence[dict[str, Any]]] = _pulls,
    wait: Callable[[float], None] = time.sleep,
) -> str | None:
    """Look up the source branch of the pull request that brought in a commit.

    The job starts on the push of the merge itself, and nothing says that
    GitHub lists the pull request by then, so an empty answer is asked again.

    Args:
        repo: The repository, as ``owner/name``.
        sha: The commit.
        pulls: Gives the pull requests of a commit, from the repository and
            the commit.
        wait: Waits a number of seconds.
    """
    found = pulls(repo, sha)
    for seconds in _WAITS:
        if found:
            break
        wait(seconds)
        found = pulls(repo, sha)
    return source_branch(found, repo)


def main(
    argv: Sequence[str] | None = None,
    head_ref: Callable[[str, str], str | None] = pull_request_head,
) -> int:
    """Check the commits of one push; returns 1 when there is a problem.

    Args:
        argv: The arguments, or ``None`` for the command line's.
        head_ref: Gives the source branch of the pull request that brought a
            commit into a repository, from the repository and the commit.
    """
    parser = argparse.ArgumentParser(
        description="Require that a merge commit on main comes from an integration branch."
    )
    parser.add_argument("before", help="the commit main pointed to before the push")
    parser.add_argument("after", help="the commit main points to now")
    args = parser.parse_args(argv)
    repo = os.environ.get("REPO")
    if not repo:
        parser.error("set REPO to the repository, as owner/name")
    try:
        found = problems(
            merge_commits(args.before, args.after),
            head_ref=lambda sha: head_ref(repo, sha),
        )
    except subprocess.CalledProcessError as error:
        # A commit git does not have, or a refused API call: one line, not a traceback.
        command = " ".join(error.cmd[:2])
        reason = (error.stderr or "").strip().splitlines()
        sys.stderr.write(
            f"merge-method: {command} failed: {reason[0] if reason else error.returncode}\n"
        )
        return 1
    except OSError as error:
        # git or gh not on PATH.
        sys.stderr.write(f"merge-method: {error}\n")
        return 1
    for problem in found:
        sys.stderr.write(f"merge-method: {problem}\n")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
