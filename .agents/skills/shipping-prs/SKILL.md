---
name: shipping-prs
description: >-
  Use when starting work on an issue, sizing a change before coding,
  opening a pull request, marking one ready for review, or answering its
  hosted review in this repository. Sizes the change to one PR, applies
  CONTRIBUTING.md before anything is posted, and carries the PR until it is
  settled.
---

# Shipping pull requests

`CONTRIBUTING.md` holds the agent-post footer; `AGENTS.md` and
`.github/PULL_REQUEST_TEMPLATE.md` hold the PR rules. This skill adds the
order of operations, the sizing procedure and its limits; it states none
of the other rules itself.

## Procedure

### 1. Read CONTRIBUTING.md — now, not from memory

Read `CONTRIBUTING.md` (repository root) before drafting a single sentence,
even if you believe you remember it:

- "Pull requests" — which `AGENTS.md` sections and template govern a PR,
  and the merge style.

Where this skill and `CONTRIBUTING.md` disagree, the file wins.

### 2. Check that the issue can start

A feature, a bug or decay starts only from an issue labelled `ready` whose
blockers are closed, or settled lower in the same stack (with one subagent
per PR, self-reviewed and pushed directly below), or merged into the
integration branch the work belongs to. Without the label, invoke the
`refining` skill first. A research or refinement issue needs no label. The
states: `docs/contribute/lifecycle.md`.

### 3. Size the change before coding

Estimate the pull request from the plan, before the first edit; a line
count arrives only after the author's focus has been spent, and a diff
split after the fact keeps the defects that grew in it. Two questions,
answered in this order, with different remedies:

- **One feature per issue.** If the issue holds more than one feature (a
  frontend and a backend), stop implementing: it goes back to refinement
  (the `refining` skill). File each new issue with the `filing-issues` skill
  as a task of its own; it starts without `ready` until refinement makes it
  so, and the session implements none of them. Never serve such an issue
  with several PRs, and never split it into issues for size alone.
- **One behaviour per PR.** Write the PR title now, as a conventional commit. If
  it needs `and`, or a refactoring rides with a behaviour change, that is
  two PRs; a local rename inside the change may stay. A new tool and its
  registration are one behaviour.
- **At most five source files.** Count the files whose logic the plan
  changes: code, scripts, workflows, config, and instruction files such as
  `AGENTS.md` and a `SKILL.md`. Leave out tests, docs pages, reference
  pages, generated files, lockfiles, and a file that only gains a pointer
  to the change (a skills-list line, a cross-reference). One mechanical
  edit repeated at every site (a rename, a signature update at each
  caller) counts as one file. A sixth file for one behaviour means the
  behaviour is bigger than one PR.
- **Past either limit**, plan several PRs for the same issue, each
  passing both tests: `Refs #N` on each, `Closes #N` on the last. Never
  ship the work of several issues in one PR.
- **One PR at a time.** Take the current PR to settled (step 6) before you
  start the next; `AGENTS.md`, "PR Discipline", has the reasons and what
  holds with a subagent per PR. The `stacking-prs` skill runs a stack, and
  says when the next PR of one may start and be pushed.
- **The line count is the backstop.** Count the changed lines in the files
  the file test counts, so tests, docs and reference pages stay out of it.
  Past 400, check the diff against the one-behaviour test and say in the
  PR body why it still passes; a single new module with its tests often
  does. Past 1,000, stop: re-plan the work into PRs that pass the
  tests above and implement each on a fresh branch in a fresh session.
  Carving the existing diff into pieces keeps the problems that grew in
  it.

The numbers and their sources: `docs/design/reference/pull-request-size.md`.

### 4. Open the pull request as a draft

Open the PR in the same repo as its issue, always as a draft, then follow
`CONTRIBUTING.md`'s "Pull requests" section: first run the gates and the
`self-reviewing` skill that `AGENTS.md`, "Hard PR Acceptance Gates", asks of
the push, and fill every section of the PR template.

Pick the base branch before creating the PR: when the work belongs to a
stack, a milestone or a feature of several PRs that runs on an integration
branch (`AGENTS.md`, "PR Discipline", says when), pass
`--base integration/<name>` (in a stack, for the bottom PR). The plan or the
milestone's refinement issue names the branch.
Write `Closes #N` and `Refs #N` as in a PR to `main`; the issue
stays open until the branch reaches `main`. The final
`integration/<name>` → `main` PR lists every `Closes` line as well and is
merged with a merge commit; `docs/contribute/integration-branches.md` has the
whole workflow.

### 5. Mark it ready for review

When CI is green on the latest commit and nothing is left to do, mark the PR
ready for review without asking. That starts the hosted review.

### 6. Stay with it until it is settled

A PR is settled when every finding of the hosted review but the nits is fixed
or answered and CI is green on the latest commit.

- **Wait for the hosted review**, then fix each action or answer it in a
  reply. Pass each Decay issue it proposes under `Pre-existing` on to the
  owner, which needs no push. A fix is a push like any other: `AGENTS.md`,
  "Hard PR Acceptance Gates", says what it needs first.
- **Never push for nits alone**, because each push costs a CI run and, in a
  stack, a restack of every PR above. When the review lists only nits, leave
  them, without a reply. When an action needs a push, take along the nits you
  agree with.
- **Expect `Ready to merge` at once.** The hosted review is not a second
  opinion: `Actions required` means the self-review missed something.
- **One hosted review per PR.** Ask for another, with an `@claude` mention,
  only when your fixes change behaviour the first one did not see.
- **When no hosted review comes**, because its run failed or the PR changes
  the review workflow itself, say so on the PR. It is then settled once CI is
  green, and the owner merges it, also into an `integration/` branch.
- **A PR from an `integration/` or `sync/` branch gets no hosted review.** It
  is settled on green CI and on the self-review
  `docs/contribute/integration-branches.md` describes for it.

Once it is settled:

- **In a stack with a PR still to build or settle**, go on with the stack (the
  `stacking-prs` skill, step 2) and merge none of it yet.
- **A single PR into an `integration/` branch, or a finished stack whose
  bottom PR targets one**: merge it yourself
  (`docs/contribute/integration-branches.md`, step 3).
- **A single PR into `main`, or a finished stack whose bottom PR targets
  it**: tell the owner, who merges. Never merge into `main`, and never enable
  auto-merge on any PR.

### 7. Identify yourself on every post

End every post this skill produces, comments and reviews included, with the
footer in `CONTRIBUTING.md`'s "Agent-authored posts" section, and follow
what that section says about writing and reading such posts.
