# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Check that a pull-request title is a Conventional Commit subject.

Pull requests are squash-merged, so the title becomes the commit subject on
``main``; an integration branch's final pull request is the one exception.
The types accepted are the ones ``AGENTS.md`` lists; a test holds the two in
step. A ``Revert "..."`` title, as ``git revert`` and GitHub's revert button
write it, passes too.

Usage: ``python -m scripts.check_pr_title "feat(client): show the purse"``
"""

import re
import sys
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Sequence

#: The commit types AGENTS.md lists under Conventions.
ALLOWED_TYPES: tuple[str, ...] = (
    "build",
    "chore",
    "ci",
    "docs",
    "feat",
    "fix",
    "perf",
    "refactor",
    "revert",
    "style",
    "test",
)

# type, an optional (scope), an optional ! for a breaking change, a colon,
# a space, and a subject that does not start with a space. Matched with
# fullmatch: `$` would also accept a title that ends in a newline.
_SUBJECT = re.compile(
    r"(?P<type>[A-Za-z]+)(?:\([^()\s][^()]*\))?!?: (?P<subject>\S.*)",
)

# `Revert "<original title>"`, with the one space git writes; the greedy `.+`
# also takes a revert of a revert, `Revert "Revert "feat: x""`. The quoted
# title is not checked, as in markdown-vault-mcp: a revert names whatever it
# reverts.
_GIT_REVERT = re.compile(r'Revert ".+"')

_TYPES = ", ".join(ALLOWED_TYPES)
_HOW_TO_FIX = (
    "Shape: type(optional scope)!: subject, for example 'feat(client): show the purse'.\n"
    f"Types: {_TYPES}.\n"
    "Retitle the pull request: the check runs again on the edit."
)


def check_title(title: str) -> str | None:
    """Return what is wrong with a pull-request title, or None when it conforms."""
    if _GIT_REVERT.fullmatch(title):
        return None
    match = _SUBJECT.fullmatch(title)
    if match is None:
        return f"The title {title!r} is not a Conventional Commit subject.\n{_HOW_TO_FIX}"
    commit_type = match.group("type")
    if commit_type not in ALLOWED_TYPES:
        return f"The title's type {commit_type!r} is not one this project uses.\n{_HOW_TO_FIX}"
    return None


def main(argv: Sequence[str]) -> int:
    """Check the one title given; return the exit status."""
    if len(argv) != 1:
        sys.stderr.write("usage: python -m scripts.check_pr_title TITLE\n")
        return 2
    problem = check_title(argv[0])
    if problem is None:
        sys.stdout.write(f"The title is a Conventional Commit subject: {argv[0]}\n")
        return 0
    sys.stderr.write(f"{problem}\n")
    sys.stdout.write(f"::error title=Pull-request title::{problem.splitlines()[0]}\n")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
