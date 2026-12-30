# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Check that every commit is signed off by its author.

A sign-off is a ``Signed-off-by: Name <address>`` line in the commit message
(the Developer Certificate of Origin; ``git commit -s`` writes it). A commit
passes when one of its sign-offs gives the author's address. A bot's commit
passes when a sign-off gives the bot's name, whatever the address: GitHub
records the author of a commit made through its API, and Renovate writes its
sign-off as fixed text, so the two addresses may be written differently (#138).

Merge commits are skipped. GitHub's "Update branch" writes one with no
sign-off; the commits it brings in are already on ``main``. Pull requests are
squash-merged, and GitHub carries the commits' sign-offs into the squash
commit (docs/design/reference/github-squash-sign-off.md). An integration
branch's final pull request is merged with a merge commit instead; the
commits it brings to ``main`` are such squash commits, and are checked on
that pull request.

A pull request that merges ``main`` into an integration branch brings in
commits that ``main`` has already. ``--not-on`` leaves those out: they were
checked on their own pull request, and this one cannot change them. The author
GitHub gave such a squash commit may not be the one who signed off (#805).

Three ways to run it, one per place it is checked:

- ``python -m scripts.check_sign_off BASE..HEAD --not-on origin/main``: the
  commits of a range that ``main`` lacks (``make sign-off``, CI's ``Sign-off``
  job). A branch that git does not know fails the check.
- ``python -m scripts.check_sign_off --hook``: the commits a push sends that
  no remote branch has yet, read from the lines git gives a pre-push hook on
  stdin (``lefthook.yml``).
- ``python -m scripts.check_sign_off --message FILE``: the message of the
  commit being made, against its author (the ``commit-msg`` hook). A merge
  passes, as above. git gives the hook a file in its git directory, so a
  path outside that directory is refused rather than read.
"""

import argparse
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from scripts.check_self_review import pushed_commits

if TYPE_CHECKING:
    from collections.abc import Callable, Sequence
    from typing import TextIO

# Fields within a commit and commits within the log, as `git log` writes them
# with the format below: characters no name, address or message holds.
_FIELD = "\x1f"
_RECORD = "\x1e"
_FORMAT = f"--format=%H{_FIELD}%an{_FIELD}%ae{_FIELD}%B{_RECORD}"

# A sign-off line. The key is matched without regard to case, as the DCO app
# does; the name and the address are what git writes, on the same line.
_SIGN_OFF = re.compile(
    r"^signed-off-by:[ \t]*(?P<name>.*?)[ \t]*<(?P<address>[^<>]*)>[ \t]*$",
    re.IGNORECASE | re.MULTILINE,
)

_HOW_TO_FIX = (
    "Sign off with your own name and address: 'git commit -s', or for earlier\n"
    "commits 'git rebase --signoff origin/main', then push with --force-with-lease."
)


@dataclass(frozen=True)
class Commit:
    """One commit, as far as a sign-off is concerned."""

    sha: str
    author_name: str
    author_address: str
    message: str

    @property
    def label(self) -> str:
        """How a report names the commit: its short hash, or "The commit" before it exists."""
        return self.sha[:12] or "The commit"


def parse_log(log: str) -> list[Commit]:
    """Return the commits in the output of ``git log`` with this module's format."""
    commits = []
    for record in log.split(_RECORD):
        if not record.strip():
            continue
        sha, name, address, message = record.strip("\n").split(_FIELD, 3)
        commits.append(Commit(sha, name, address, message))
    return commits


def check_commit(commit: Commit) -> str | None:
    """Return what is wrong with a commit's sign-off, or None when it has one."""
    sign_offs = [(m["name"], m["address"]) for m in _SIGN_OFF.finditer(commit.message)]
    author = f"{commit.author_name} <{commit.author_address}>"
    if not sign_offs:
        return f"{commit.label} by {author} has no Signed-off-by line."
    if any(address.casefold() == commit.author_address.casefold() for _, address in sign_offs):
        return None
    if commit.author_name.endswith("[bot]") and any(
        name.casefold() == commit.author_name.casefold() for name, _ in sign_offs
    ):
        return None
    return f"{commit.label} by {author} is not signed off by its author."


def _git(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # noqa: S603 -- git with a fixed argument list
        ["git", *args],  # noqa: S607 -- git from PATH, as make and the hooks run it
        check=False,
        capture_output=True,
        text=True,
    )


def read_commits(revisions: Sequence[str]) -> list[Commit]:
    """Return the commits ``git log`` lists for ``revisions``, merges left out.

    Raises:
        subprocess.CalledProcessError: git could not list them.
    """
    # The last argument keeps git from taking a name for a file, and leaving commits out by it.
    done = _git("log", "--no-merges", _FORMAT, *revisions, "--")
    done.check_returncode()
    return parse_log(done.stdout)


# What `git var GIT_AUTHOR_IDENT` prints: name, address, time and zone.
_IDENT = re.compile(r"(?P<name>.*?) <(?P<address>[^<>]*)> \d+ [+-]\d{4}")


def next_commit_author() -> tuple[str, str] | None:
    """Return the name and address of the commit being made, or None during a merge."""
    if _git("rev-parse", "-q", "--verify", "MERGE_HEAD").returncode == 0:
        return None
    ident = _git("var", "GIT_AUTHOR_IDENT")
    ident.check_returncode()
    match = _IDENT.fullmatch(ident.stdout.strip())
    if match is None:
        message = f"git gave an author ident this script cannot read: {ident.stdout!r}"
        raise ValueError(message)
    return match["name"], match["address"]


def absolute_git_dir() -> Path:
    """Return the git directory of the repository the script runs in.

    Raises:
        subprocess.CalledProcessError: the script runs outside a repository.
    """
    done = _git("rev-parse", "--absolute-git-dir")
    done.check_returncode()
    return Path(done.stdout.strip()).resolve()


def _report(problems: list[str], checked: int) -> int:
    if not problems:
        sys.stdout.write(f"Every commit is signed off by its author ({checked} checked).\n")
        return 0
    for problem in problems:
        sys.stderr.write(f"{problem}\n")
        sys.stdout.write(f"::error title=Sign-off::{problem}\n")
    sys.stderr.write(f"{_HOW_TO_FIX}\n")
    return 1


def _check_revisions(
    revisions: Sequence[str], read: Callable[[Sequence[str]], list[Commit]]
) -> int:
    try:
        commits = read(revisions)
    except subprocess.CalledProcessError as error:
        sys.stderr.write(
            f"git could not list the commits of {' '.join(revisions)}:\n{error.stderr}"
        )
        return 2
    return _report([p for p in map(check_commit, commits) if p is not None], len(commits))


def _check_message(
    path: str, author: Callable[[], tuple[str, str] | None], git_dir: Callable[[], Path]
) -> int:
    try:
        who = author()
        if who is None:
            return 0
        inside = git_dir()
    except (subprocess.CalledProcessError, ValueError) as error:
        detail = error.stderr if isinstance(error, subprocess.CalledProcessError) else error
        sys.stderr.write(f"git could not answer the commit-msg check:\n{detail}\n")
        return 2
    message = Path(path).resolve()
    if not message.is_relative_to(inside):
        sys.stderr.write(f"{path} is not a commit message git gave this hook.\n")
        return 2
    commit = Commit("", who[0], who[1], message.read_text(encoding="utf-8"))
    problem = check_commit(commit)
    return _report([] if problem is None else [problem], 1)


def main(
    argv: Sequence[str],
    read: Callable[[Sequence[str]], list[Commit]] = read_commits,
    stdin: TextIO = sys.stdin,
    author: Callable[[], tuple[str, str] | None] = next_commit_author,
    git_dir: Callable[[], Path] = absolute_git_dir,
) -> int:
    """Run the check the arguments ask for; return the exit status."""
    parser = argparse.ArgumentParser(prog="python -m scripts.check_sign_off")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("range", nargs="?", help="the commits to check, e.g. origin/main..HEAD")
    parser.add_argument(
        "--not-on", metavar="BRANCH", help="leave out the commits of the range that BRANCH has"
    )
    mode.add_argument("--hook", action="store_true", help="read a pre-push hook's lines on stdin")
    mode.add_argument("--message", metavar="FILE", help="check the commit message in FILE")
    try:
        args = parser.parse_args(argv)
        if args.not_on is not None and args.range is None:
            parser.error("--not-on goes with a range")
    except SystemExit as exit_:
        return 2 if exit_.code else 0
    if args.message is not None:
        return _check_message(args.message, author, git_dir)
    if args.hook:
        tips = [sha for _, sha in pushed_commits(stdin.read())]
        if not tips:
            return 0
        # What the push sends that no remote branch has yet.
        return _check_revisions([*tips, "--not", "--remotes"], read)
    left_out = [] if args.not_on is None else ["--not", args.not_on]
    return _check_revisions([args.range, *left_out], read)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
