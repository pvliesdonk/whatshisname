---
type: Reference
title: GitHub and git behaviour behind integration branches
description: Closing keywords on a base other than the default branch, what deleting a branch does to its pull requests, merge methods, finding a commit's pull request, and git's tools for reviewing merges and rebases.
subject_version: "GitHub.com and its documentation as of 2026-12-28; git 2.36 and later"
valid_for: "GitHub.com as of 2026-12, git 2.x"
generated:
  by: process:researching-references
  at: 2026-12-28T08:06:26+01:00
stale_after: 2027-06-28T09:00:00+02:00
status: stable
sources:
  - id: linking-issues
    title: Linking a pull request to an issue
    resource: https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue
    accessed: 2026-12-28
  - id: branch-deletion
    title: Creating and deleting branches within your repository
    resource: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-and-deleting-branches-within-your-repository
    accessed: 2026-12-28
  - id: merge-methods
    title: About pull request merges
    resource: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/incorporating-changes-from-a-pull-request/about-pull-request-merges
    accessed: 2026-12-28
  - id: rest-commits
    title: REST API endpoints for commits
    resource: https://docs.github.com/en/rest/commits/commits
    accessed: 2026-12-28
  - id: git-2-36
    title: Git 2.36 release notes
    resource: https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.36.0.adoc
    accessed: 2026-12-28
  - id: range-diff
    title: git-range-diff documentation
    resource: https://git-scm.com/docs/git-range-diff
    accessed: 2026-12-28
---

# GitHub and git behaviour behind integration branches

An integration branch takes the pull requests of a stack or a milestone and reaches `main` through one final pull request, merged with a merge commit. This page records what GitHub and git do on that way. What a ruleset can and cannot say about it is in [GitHub repository rulesets](github-rulesets.md), and what a squash commit does with sign-offs in [GitHub squash merges](github-squash-sign-off.md).

## Scope

- Covers: closing keywords, deleting a base branch, merge methods, the pull request a commit came from, and reviewing merges and rebases with git.
- Depended on by: `docs/contribute/integration-branches.md`; `scripts/check_merge_method.py`.
- Not covered: how a stack is built and merged ([GitHub stacks](github-stacks.md)); merge queues; rebase merges.

## Claims

### Closing keywords

- A closing keyword in a pull request's description counts only when the pull request targets the default branch. On any other base "these keywords are ignored, no links are created, and merging the PR has no effect on the issues." [source: linking-issues] (the note under "About linked issues and pull requests")
- A closing keyword in a commit message closes the issue "when you merge the commit into the default branch", and the pull request that contains the commit is not listed as linked. [source: linking-issues] ("Linking a pull request to an issue using a keyword")
- A squash commit in this repository has the pull request's description as its message (`squash_merge_commit_message: PR_BODY`, `.github/repository-settings.json`). So a keyword in the description of a pull request squashed into an integration branch closes its issue when that branch reaches `main`. [observed: pvliesdonk/markdown-vault-mcp#2730, a final pull request merged with a merge commit: issues named only in its children's squash commits closed within seconds, as that repository's reference on integration branches records; not seen here yet]
- A keyword may be followed by a colon or be in capitals. [source: linking-issues] (same section) It counts where the sentence denies it too. [observed: in pvliesdonk/markdown-vault-mcp, "does not close: #1238" in a commit on `main` closed #1238, as the same reference records]

### Deleting a branch

- Deleting a branch that is associated with an open pull request closes that pull request. [source: branch-deletion]
- When a head branch is deleted after its pull request merged, GitHub changes the base of every open pull request that was based on it to the merged pull request's base. [source: branch-deletion]

### Merge methods

- A squash merge combines a pull request's commits into one. A merge commit adds all commits of the head branch to the base, with `--no-ff`. [source: merge-methods] So only a merge commit keeps the children's commits on `main`.

### The pull request a commit came from

- `GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls` "Lists the merged pull request that introduced the commit to the repository." [source: rest-commits] ("List pull requests associated with a commit") `scripts/check_merge_method.py` reads the head branch from it. [pins: tests/scripts/test_check_merge_method.py::test_a_branch_of_a_fork_is_not_an_integration_branch]
- Whether the endpoint already lists the pull request when a workflow starts on the push that merged it is [unverified]. The script therefore asks again, three times over 35 seconds, before it takes an empty answer for the truth. [pins: tests/scripts/test_check_merge_method.py::test_a_pull_request_github_lists_late_is_found]
- A pull request merged in a stack is listed with the base it had, not `main`. [observed: `gh api repos/pvliesdonk/whatshisname/commits/<sha>/pulls` for b133902 and 458dd49 on `main` gives #660 and #657, each with a `refactor/` branch as base, 2026-12-28] So the base cannot be used to pick the pull request.

### Reviewing merges and rebases

- `git log --remerge-diff` "shows the difference from mechanical merge result and the result that is actually recorded in a merge commit", since git 2.36. [source: git-2-36] That difference is the conflict resolution.
- `git range-diff` "shows the differences between two versions of a patch series". [source: range-diff]
