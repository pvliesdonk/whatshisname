---
type: Reference
title: How GitHub stacks pull requests
description: What makes a chain of pull requests a GitHub stack, how to create one without the gh-stack extension, and what merging and rebasing it do.
subject_version: "gh-stack at 80b6d6e (2026-11-16) and GitHub.com, as of 2026-12-22"
valid_for: "GitHub.com stacked pull requests; re-check when rule bypass for stacks arrives"
generated:
  by: process:researching-references
  at: 2026-12-22T12:40:00+01:00
stale_after: 2027-06-22T12:40:00+01:00
verified:
  - by: process:researching-references
    at: 2026-12-22T12:52:00+01:00
status: stable
sources:
  - id: overview
    title: "GitHub Stacked PRs: Overview"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/introduction/overview.md
    accessed: 2026-12-22
  - id: faq
    title: "GitHub Stacked PRs: FAQ"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/faq.md
    accessed: 2026-12-22
  - id: ui
    title: "GitHub Stacked PRs: Stacked PRs in the GitHub UI"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/guides/ui.md
    accessed: 2026-12-22
  - id: rest-api
    title: "GitHub Stacked PRs: REST API"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/reference/rest-api.md
    accessed: 2026-12-22
  - id: merge-api
    title: "GitHub Stacked PRs: Merge API"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/reference/merge-api.md
    accessed: 2026-12-22
  - id: rest-description
    title: "GitHub's OpenAPI description of its REST API"
    resource: https://github.com/github/rest-api-description/blob/969698b2f8d0d511d3ed208a3868d0772d4f5df6/descriptions/api.github.com/api.github.com.json
    accessed: 2026-12-30
  - id: cli
    title: "GitHub Stacked PRs: CLI reference"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/docs/src/content/docs/reference/cli.md
    accessed: 2026-12-22
  - id: submit-go
    title: "gh-stack, cmd/submit.go"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/cmd/submit.go
    accessed: 2026-12-22
  - id: link-go
    title: "gh-stack, cmd/link.go"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/cmd/link.go
    accessed: 2026-12-22
  - id: merge-go
    title: "gh-stack, cmd/merge.go"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/cmd/merge.go
    accessed: 2026-12-22
  - id: client-go
    title: "gh-stack, internal/github/github.go"
    resource: https://github.com/github/gh-stack/blob/80b6d6e910cc1b7eaa26b961d7721ade21084fed/internal/github/github.go
    accessed: 2026-12-22
---

# How GitHub stacks pull requests

Four pull requests with chained bases were merged one after the other in the web interface, and only the bottom one reached `main` (#256). This page records what GitHub treats as a stack, so that `stacking-prs` opens and merges one that lands whole.

The documentation read here is the source of the `gh-stack` documentation site, in the extension's repository. The pages on docs.github.com could not be reached from the session that wrote this.

## Scope

- Covers: how a chain becomes a stack, the REST calls, what the extension's commands do, merging, rebasing and CI.
- Does not cover: local work with `gh stack` (adding, moving and reordering layers), webhooks, merge queues, which `main` does not use.
- Depended on by: `.agents/skills/stacking-prs/SKILL.md`, `docs/contribute/integration-branches.md`.
- Not pinned: no test here can open or merge a pull request.

## Claims

### What makes a chain a stack

- A stack is two or more pull requests in one repository. The bottom one targets the trunk, each other one targets the branch of the pull request below it. [source: overview] It holds at most 100, and forks cannot take part. [source: faq]
- Chained bases alone do not make a stack. For open pull requests whose branches line up, GitHub shows a banner that offers to link them; they are stacked once someone confirms. [source: ui]
- A pull request in a stack has a `stack` object in the REST API, with the stack's number, its size and the pull request's position. For any other the field is `null`. [source: rest-api] [observed: `gh api repos/pvliesdonk/whatshisname/pulls/409` gives stack 402, position 6 of 6]
- **An unlinked chain merges as separate pull requests, each into its own base.** #248 to #251 were never linked: their `stack` is `null`, #249 to #251 still name the branch below as their base, and only #248 reached `main`. [observed: `gh api` on #248 to #251, and #256]

### Linking through the REST API

- `GET /repos/{owner}/{repo}/stacks` lists stacks, newest first; `?pull_request=N` finds the one that holds a pull request. `GET .../stacks/{number}` reads one, bottom first. [source: rest-api] [observed: both the list and stack 402 read from a cloud agent session]
- `POST .../stacks` with `{"pull_requests": [bottom, next]}` creates a stack. It takes 2 to 100 numbers, bottom first, and each base must be the head branch of the one before. [source: rest-api] [observed: created stack 402 from #398 and #401 in a cloud agent session, with #401 still a draft]
- `POST .../stacks/{number}/add` with `{"pull_requests": [N]}` puts pull requests on top; send only the new ones. [source: rest-api] [observed: added #403, #405, #408 and #409 to stack 402 the same way] One that is already in a stack is refused with 422, "already part of a stack". [observed: the same call for #409 a second time]
- `POST .../stacks/{number}/unstack`, without a body, takes the open, draft and closed pull requests out. Merged and queued ones stay. [source: rest-api] [source: ui] [observed: it dissolved stack 402, whose eight pull requests were all open, with 204]
- No REST call reorders a stack or takes out one pull request. [source: rest-api] Unstack and create it again [observed: #413 was put below #411 this way], or use `gh stack modify`, which needs an interactive terminal. [source: faq] [source: ui]

### The extension

- `gh stack submit --auto` pushes every active branch of the stack it tracks locally, opens a draft for each branch without a pull request, and links them. [source: cli] The title is the commit's subject when the branch has one commit, otherwise words made from the branch's name. The body is the repository's pull-request template, unfilled, when there is one. [source: submit-go]
- `gh stack submit --open` opens new pull requests as ready for review, and marks existing drafts in the stack ready too. [source: cli] [source: submit-go] Without `--auto`, in an interactive terminal, the editor also starts each new pull request as ready for review. [source: cli]
- `gh stack link A B C` links existing pull requests or branches without local tracking. It opens drafts for branches without one, pushes the branches it is given, corrects bases that do not match the chain, and only ever adds to a stack. [source: cli] It refuses a pull request that is merged, closed, queued or set to auto-merge. [source: link-go]
- **`gh stack link` moves the bottom pull request to the default branch unless `--base` names another.** It sets the base of the first pull request it is given to `--base`, or without the flag to the repository's default branch, also when that pull request is open with another base. [source: link-go] Given a stack's number first, it ignores `--base` and leaves the bases already in the stack as they are. [source: link-go] `gh stack init` takes the default branch as the trunk too, unless `--base` names another. [source: cli]
- `submit` and `link` look up and create pull requests through GraphQL. [source: client-go] A Claude Code cloud session refuses GraphQL, so there the REST calls above are the way to link. [observed: `gh api graphql` answers 403, "GitHub GraphQL is not available from Claude Code sessions"] That the two commands fail there follows from this and was not tried. [unverified] Running them in such a session would settle it.

### Merging

- Merging a pull request in a stack merges every unmerged one below it too. A direct merge is one atomic operation: all of them land, or none. A squash merge writes one commit for each pull request. [source: faq] [observed: stack 366, 17 pull requests, 17 consecutive squash commits on `main` from a75f391 to 7380dfd]
- Pull requests merged together keep the base they had: only the lowest names the trunk. The base therefore does not tell whether the work reached `main`; the merge commit does. [observed: `gh api` on stack 385: #384 has base `fix/336-floor-checks-webkit`, and its merge commit 9359bd6 is on `main`]
- After a partial merge, GitHub points the lowest unmerged pull request at the trunk and rebases the remaining branches. [source: faq] [observed: stack 64: #62 merged at 15:44:37, #63's base changed at 15:44:38 and its branch was force-pushed at 15:44:41]
- Every pull request being merged must meet the rules of the stack's base, and the history must be linear from the trunk up. [source: faq] Rules cannot be bypassed. [source: faq] The same page says that auto-merge is not available for stacks, but GitHub enabled it on stack 402. [observed: `auto_merge` was set on #411, the top one, on 2026-12-22] It was turned off again before CI was green, so what it merges was not seen.
- `gh stack merge` merges the whole stack, or up to the pull request it is given. It asks first in an interactive terminal, unless given `--yes`; in any other it merges without asking. [source: cli] Where it does not ask and has no pull request to stop at, it refuses when one in the stack is a draft or closed, and names the highest one below it. The interactive picker offers only the ones below. [source: merge-go]
- The older merge calls, REST and GraphQL, do not merge a stack. `PUT .../pulls/{number}/merge-async` does, and `gh stack merge` uses it. Without a `merge_method` it makes a merge commit, and a `pending` answer has to be polled, because the rules are checked only when the merge runs. [source: merge-api] `main` allowed squash merges only until #665. [observed: `gh api repos/pvliesdonk/whatshisname/rules/branches/main`, 2026-12-22] Its ruleset now allows a merge commit too, for an integration branch's final pull request, so a stack merged without naming the squash method can put a merge commit on `main`; the `merge-method` job then fails there ([integration branches](../../contribute/integration-branches.md)). Not tried here yet: only the owner merges into `main`, and agents have merged into an integration branch themselves only since #801.
- `merge-async` works on a single pull request too, and on a stack takes along every open one below. `sha` must be the head commit of the pull request it is called on, and a push between the request and the merge cancels it. `bypass_rules` asks to bypass rules the caller may bypass. A new request answers `202` with a `uuid`; `GET .../pulls/{number}/merge-async/{uuid}` gives the result for 24 hours: `pending`, then `merged`, `enqueued` (in a merge queue, not merged) or `failed`, with the reason. A closed or draft pull request is refused at once with `400`. [source: rest-description]
- A closed pull request in the middle blocks every one above it. [source: faq]

### Rebasing and CI

- When `main` or a lower branch has moved, "Rebase Stack" in the merge box rebases every unmerged branch, bottom first, onto the latest trunk and force-pushes them. CI runs again on each. [source: ui]
- A stack that is behind `main` can still merge. [observed: the bottom pull requests #457, #593, #644 and #666 merged one to three commits behind `main`, from their commits on GitHub, 2026-12-30]
- When `main` moves, the whole stack is behind, not only the bottom pull request. [observed: after #404 merged, `mergeable_state` was `behind` on every pull request of stack 402]
- The documentation says that commits made by that rebase are not signed. [source: ui] The ones GitHub made on stack 402 are, by GitHub itself. [observed: `verification` is valid on six of them, such as 77fd8ff, with GitHub as committer, 2026-12-22] `main`'s ruleset does not ask for signatures. [observed: the same call for `main`'s rules] The `Signed-off-by` line is part of the message and survives. [observed: #63's commit bcfd370, written by GitHub's rebase after the partial merge]
- `gh stack rebase` does the same locally, signs as git is set up to, and leaves pushing to `gh stack push`. [source: ui] [source: cli] With `--no-trunk` it only rebases the stack's branches onto each other: it fetches nothing and leaves the trunk out. [source: cli]
- Rules, required checks and `pull_request` workflows are evaluated as if each pull request targets the stack's base, so a workflow limited to `main` runs for every layer. [source: faq] `ci.yml` sets no branch filter, so nothing here shows the difference.
- Joining a stack happens after a pull request is opened, so the `opened` event never carries the `stack` object. [source: faq]
- When a stack's base branch is deleted, GitHub moves the stack to a new base and does not rebase its branches. [source: cli]

## Where this project departs from the subject

- The extension's documentation offers merging part of a stack. Here a stack merges whole, when every layer is settled (`docs/superpowers/specs/2026-12-22-work-lifecycle-design.md`, section 5): by the owner into `main`, by the agent into an integration branch ([integration branches](../../contribute/integration-branches.md), step 3).
- `submit --open` is not used: a pull request leaves draft only when it is finished (`shipping-prs`, "Mark it ready for review").

## Not covered

- What `delete_branch_on_merge` does to an unlinked chain. The setting is off, and #256 leaves it out. Merging a throwaway chain with the setting on would settle it.
- Whether "Rebase Stack" keeps the verified mark of a commit it does not have to change. The commits of #63 were unsigned before the rebase as well.
