---
type: Reference
title: GitHub squash merges and the sign-off line
description: Whether the commit a squash merge writes on main carries the pull request's sign-offs.
subject_version: "GitHub.com pull request merges, as of 2026-12-17"
valid_for: "GitHub.com squash merges; re-check when GitHub changes its squash message options"
generated:
  by: process:researching-references
  at: 2026-12-17T21:30:00+01:00
stale_after: 2027-06-17T21:30:00+01:00
verified:
  - by: process:researching-references
    at: 2026-12-17T21:40:00+01:00
status: stable
sources:
  - id: merges
    title: About pull request merges
    resource: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/about-pull-request-merges
    accessed: 2026-12-17
  - id: squashing
    title: Configuring commit squashing for pull requests
    resource: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/configuring-commit-squashing-for-pull-requests
    accessed: 2026-12-17
---

# GitHub squash merges and the sign-off line

The project needs every commit on `main` to be signed off (#213). Pull requests are squash-merged, all but an integration branch's final one, so a commit on `main` is a new one that GitHub writes. The final one brings its branch's squash commits to `main` as they are ([integration branches](github-integration-branches.md)). `scripts/check_sign_off.py` checks the pull request's commits; this page records why that is enough when their author is also the author GitHub gives the squash commit: the squash commit carries their sign-offs. On an integration branch it is not enough when the two differ, and the final pull request fails. A squash commit of that kind that is on `main` already does not fail a later pull request that merges `main` into an integration branch: the check leaves out what `main` has (#805).

## Scope

- Covers: the sign-off lines of a squash commit, with the message set to the pull request's title and body (`squash_merge_commit_message: PR_BODY` in `.github/repository-settings.json`).
- Depended on by: `scripts/check_sign_off.py` (its module docstring); `.github/workflows/ci.yml`, the `sign-off` job, which runs on pull requests only.
- Not pinned: no test can squash-merge. A squash commit on `main` without a `Signed-off-by` line would show the claim broken.

## Claims

- A squash merge writes one new commit on the base branch, with a message GitHub builds from the repository's settings. [source: merges] [source: squashing] The documentation does not say what happens to the commits' sign-off lines. [source: merges] [source: squashing]
- The squash commit carries the sign-offs of the pull request's commits, after the body. They are copied from the commits, not added for whoever merges. [observed: #122, merged by the owner; its one commit was signed off by Renovate Bot, and its squash commit c38c125 carries that sign-off and none of the owner's. Also f899419 (#221) and 7f88729 (#217)]
- The author of a squash commit is the account that opened the pull request, not the one that merged it, nor the author of its commits. [observed: #122, opened by Renovate and merged by the owner, has Renovate as the author of its squash commit; the children of #793, opened under the owner's account with commits by Claude, have the owner as author and only Claude's sign-off, and failed `Sign-off` on #793, 2026-12-30]
- A pull request whose commits carry no sign-off gets a squash commit with none. [observed: 8663ed9 (#209) and 1fb8b07 (#210), made before sign-off was required]
