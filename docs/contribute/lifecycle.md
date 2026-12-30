---
description: "The states a milestone, an issue and a pull request go through, how each is recognised, and when an issue is ready to build."
kind: reference
---

# The lifecycle of work

This page says what the states are and how to recognise them. The skills say
how to move work from one to the next.

## Milestone

A milestone is an epic. There is no separate epic object.

| State | How it is recognised | Moves on when | Who | Skill |
|---|---|---|---|---|
| Charted | Its refinement issue is open | Its features cover the acceptance, and every major question that can be answered now has been | Agent, with the owner's answers | `refining` |
| Refined | It is open, its refinement issue is closed, and no other one is open | Its acceptance is met | Owner closes it | `roadmapping`, "Revisiting" |
| Closed | Closed on GitHub | | | |

- Refining again opens a new refinement issue, which puts the milestone back
  in Charted.
- Feature issues filed early do not make a milestone refined.
- A milestone that never had a refinement issue counts as Charted. The agent
  that finds it files the missing issue.

## Issue

This covers every issue that changes the repository's behaviour or structure:
a feature, a bug or decay.

| State | How it is recognised | Moves on when | Who | Skill |
|---|---|---|---|---|
| Filed | Open, without the label `ready` | It meets the definition of ready | Agent labels it | `refining` |
| Ready | Labelled `ready` | A pull request closes or refers to it | Agent | `shipping-prs` |
| In progress | An open pull request closes or refers to it | The pull request that closes it merges into `main` | Owner merges | |
| Done | Closed as completed | | | |

- **Blocked is not a state.** GitHub's issue dependencies hold it. A `ready`
  issue can start when every blocker is closed, or is settled lower in the
  same stack, or merged into the integration branch the work belongs to. With
  one subagent per pull request, the pull request directly below need only be
  self-reviewed and pushed (the `stacking-prs` skill, step 2).
- **On an integration branch an issue stays in progress** after the pull
  request that completes it merges there. The branch's final pull request
  lists it too, and the issue is done once that one merges into `main`.
- **A major question that surfaces later takes `ready` off.** The agent writes
  the question on the issue and brings it to the owner.
- **An issue only the owner can do**, such as a check on their own phone, says
  so in its body and never gets `ready`.
- **Bugs and decay need no milestone.** They get one only when a milestone's
  acceptance depends on them. The definition of ready is the same.

## Research and refinement issues

These are open, then closed. They never get `ready`, and can start as soon as
nothing blocks them, also when their answer ships as a pull request. The
`roadmapping` skill says when each is done.

## Pull request

| State | How it is recognised | Moves on when | Who | Skill |
|---|---|---|---|---|
| Draft | GitHub's draft | The agent has finished: self-reviewed, pushed, CI green, title and body complete | Agent marks it ready for review | `shipping-prs` |
| In review | Not a draft | It is settled | Agent | `shipping-prs` |
| Settled | The hosted review has come, every finding of it but the nits is fixed or answered, and CI is green on the latest commit | It is merged | Owner into `main`, agent into an `integration/` branch | [integration branches](integration-branches.md), step 3 |

- **A pull request from an `integration/` or `sync/` branch gets no hosted
  review.** It is settled on green CI and on the self-review that
  [integration branches](integration-branches.md) describes for it.
- **When the hosted review never comes**, because its run failed or the pull
  request changes the review workflow, green CI settles it (the `shipping-prs`
  skill, step 6), and the owner merges it, also into an integration branch.
- **A stack is settled** when every pull request in it is settled and GitHub
  lists them as one stack.
- **A self-review that does not converge** leaves the pull request a draft, or
  unopened. The agent hands the remaining findings to the owner, as the
  `self-reviewing` skill says, and starts no pull request above it.
- **When `main` moves, a settled pull request stays settled**, and merges as it
  is. Only a conflict with `main`, or a stack GitHub refuses to merge until it
  is rebased, needs an update, once, just before the merge: by the owner
  with GitHub's "Rebase Stack" button, or by the agent, when asked or when it
  merges into an integration branch itself. A clean
  rebase needs green CI and, when the agent pushes it, a new self-review
  record, but no new hosted review.
  [Integration branches](integration-branches.md), step 4, says when such a
  branch takes `main` in.

An issue is `ready`; a pull request is "ready for review". These are different
things.

## Definition of ready

An issue is `ready` when:

1. It holds one feature or problem, with an outcome someone can check.
2. Every major question is answered, not only asked.
3. The facts it relies on have been looked up.
4. Smaller choices are listed as left to the implementer.
5. Its blockers are recorded. They need not be closed.

**A question is major** when its answer changes what a user sees or does, what
is stored, the API, a trust boundary, or the scope. The exact threshold
matters less than that someone thought about it; no refinement removes every
risk.

**The agent applies the label.** If it asked the owner anything, it first gets
their confirmation that the understanding is shared. If no major question was
open, it labels the issue and says so.

**Depth follows distance.** An item far in the future is filed with its open
questions and without `ready`. An item that is simple to finish now is
finished now.
