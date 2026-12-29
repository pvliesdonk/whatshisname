---
description: "The branch rules and merge settings that decide what reaches main."
kind: explanation
---

# Repository Protection

This repository keeps GitHub repository rulesets that gate what reaches
`main`. The rules live as JSON files in `.github/rulesets/`, the merge
settings in `.github/repository-settings.json`, and the `protection.yml`
workflow applies them, so the effective protection
state is checked in, reviewed, and re-applied rather than clicked together
in the UI and forgotten.

## What ships

Two rulesets, and the merge settings:

| File | Targets | Rules |
|---|---|---|
| `protect-main.json` | the default branch | pull request required (zero approvals, squash merge or merge commit), `CI Success` status check from the GitHub Actions app, on a branch up to date with `main`, CodeQL results without an error or a high or critical security alert, no deletion, no force push |
| `protect-integration-branches.json` | `integration/*` branches | pull request required (zero approvals, squash merge or merge commit), `CI Success` status check from the GitHub Actions app, no force push |
| `repository-settings.json` | the repository | squash merges, with the pull request's title and description as the commit message, merge commits, and auto-merge allowed, which Renovate uses (`renovate.json5`) |

The reasoning:

- **`main`** requires a pull request and the aggregate `CI Success` check.
  Zero required approvals is deliberate: a solo-maintainer account has no
  second reviewer, and requiring one would deadlock the Renovate
  patch/minor auto-merge. The pull request requirement still routes every
  change through CI and the review tooling; the check requirement is what
  holds an auto-merge until CI is green.
- **The branch must be up to date with `main`** (strict status checks,
  #129). Otherwise two pull requests green on the same base both merge, and
  nothing ran CI on the two together until the push run on `main`. Renovate
  rebases its own branches when they fall behind (`rebaseWhen` `auto` turns
  into `behind-base-branch` when it auto-merges or `main` requires
  up-to-date branches, `docs/design/reference/renovate.md`). Because every
  merge sends each open pull request back for an update and a fresh CI run,
  an agent keeps one pull request, or one stack, that it built itself open to
  `main` at a time, beside an integration branch's final one (`AGENTS.md`, PR
  Discipline).
- **`main` allows a merge commit** beside a squash (#665), for an integration
  branch's final pull request. A ruleset cannot allow a merge commit only
  from `integration/*`: its conditions select the target branch, and
  `allowed_merge_methods` then holds for every pull request into it. So the
  `merge-method` job in `ci.yml` (`scripts/check_merge_method.py`) runs on
  every push to `main` and fails when a new commit on `main` is a merge
  commit whose pull request did not come from an `integration/*` branch. It
  cannot prevent the merge; it turns `main` red at once, and that push
  publishes no image.
- **`integration/*`** branches park the child pull requests of a stack or a
  milestone until the whole goes to `main` at once; the
  [integration branches](integration-branches.md) page covers the workflow.
  Child pull requests need a pull request and `CI Success`, and force pushes
  are blocked because a rebase would rewrite the commits every open child is
  based on. A squash merge is for the children, a merge commit for bringing
  `main` in. Deletion stays open, so the branch can be removed once its final
  pull request merges; deleted earlier, it closes the pull requests open on
  it, whose own branches keep their commits. The code scanning rule of the main ruleset, and any
  extra check it requires (below), are not required here: the
  final pull request to `main` has to pass them anyway. The ruleset is not
  strict: pull requests to an integration branch merge while their base has
  moved on, and its final pull request passes the strict check on its way to
  `main`. The ruleset has no bypass entry.
- **CodeQL's findings block a merge** (#78). CodeQL runs as a workflow of
  its own (`codeql.yml`), so `CI Success` cannot wait for it; the
  ruleset's code scanning rule does instead. A pull request cannot merge
  while CodeQL's analysis is still running, or when it finds an alert of
  severity "error" or of security severity high or critical. The thresholds
  are a proposal on #78 for the owner to confirm. Scorecard's alerts are
  practice checks, not findings in the code, and the rule does not require
  Scorecard.

  A pull request is also held when CodeQL has no analysis for it: a run
  cancelled by a newer push is replaced by that push's run, so wait for it;
  a run that failed is re-run from the Actions tab. Whether a pull request
  from a fork gets its analysis uploaded is not yet known. An alert that is
  wrong is dismissed in code scanning with its reason; one that is right is
  fixed. If an alert already open on `main` turns out to hold every pull
  request, the owner merges the fix with the pull-request bypass (#93),
  which is what that bypass is kept for.
- **`CI Success` must come from the GitHub Actions app** (`integration_id`
  15368, `gh api /apps/github-actions`). Unpinned, a required check is
  satisfied by a commit status or check run of that name from anyone allowed
  to post one; the Renovate app holds that right, so it could pass its own
  pull request without CI (#117).
- **A run of CI started by hand does not report `CI Success`** on a branch
  other than `main`. It runs on the same commit as the branch's pull request,
  but without SonarQube, the title check and the sign-off check, so it
  reports `CI Success (by hand)`, which no ruleset requires (#636). GitHub
  documents that checks of such a run do not count for a ruleset anyway
  ([reference](../design/reference/github-actions-ci-mechanics.md)); the name
  makes the rule hold without relying on that.

## Who bypasses, and how

Ruleset bypass lists name roles, teams, apps, or deploy keys, not user
accounts. The shipped entry grants bypass to the **repository admin role**
(`actor_id` 5, the one actor a checked-in file can name without knowing an
account), with `bypass_mode: pull_request`: an admin can bypass the rules
only on a pull request, never on a direct push
([reference](../design/reference/github-rulesets.md)).

So a direct push to `main` is refused for the owner as for everyone else,
and every change reaches `main` through a pull request. The owner keeps one
deliberate override: merging a pull request whose `CI Success` has not
passed, for when a broken check blocks its own fix. The owner chose this
over `always`, which also let an admin push straight to `main`, on #93
(17 December 2026). The rulesets stay editable by an admin either way, so
neither choice can lock the owner out.

Everyone below admin, including outside collaborators, write-role
contributors, and any workflow using the default `GITHUB_TOKEN`, goes
through a pull request with green CI.

## The files own the state

`protection.yml` applies `repository-settings.json` and upserts each
ruleset by name: a ruleset whose name matches is replaced wholesale with
the checked-in state, and a missing one is created. Edits made by hand in
the GitHub UI are reset on the next run, so change the JSON files instead.
A push to `main` that touches `.github/repository-settings.json`,
`.github/rulesets/`, the workflow or `scripts/check_protection.py`
re-applies automatically; `workflow_dispatch` re-applies on demand. After
applying, the workflow compares the live state with the files
(`scripts/check_protection.py`) and checks that a direct push to `main` is
refused; its weekly run only compares. Rulesets with other names are never
touched, but the comparison reports them.

The apply step needs `administration: write`, a permission the default
`GITHUB_TOKEN` cannot be granted, so it runs with `RELEASE_TOKEN`, a
repository admin's token.

The `apply` and `check` jobs name the deployment environment `protection`
(#94), but `RELEASE_TOKEN` stays a repository secret. The token is shared
with the release and container-publishing workflows on the roadmap, so it
is not moved into the environment, and a workflow on any branch can still
read it. The environment is created the first time `protection.yml` runs,
with no branch policy. Giving each workflow a credential of its own, with
the admin one kept in `protection` and limited to `main`, waits until those
workflows run (#220).

## Requiring a check outside `ci.yml`

`CI Success` is the only context the shipped rulesets require, and it is an
aggregate: it passes when every job in `ci.yml` passed, so
adding a job there needs no ruleset change. A check that lives outside that
workflow is a different matter. A workflow cannot list another workflow's
job in its own `needs:`, so a domain workflow the project added itself
cannot join the aggregate: it runs, it shows red on the pull request, and
nothing stops the merge.

List its context in the `required_status_checks` array of
`.github/rulesets/protect-main.json` instead, next to `CI Success`:

```json
{ "context": "CI Success", "integration_id": 15368 },
{ "context": "SPA source up-to-date", "integration_id": 15368 }
```

Write each name as the check appears on the pull request. That is the job's
`name:` when it has one and the job id otherwise, not the workflow's name,
and not the file it lives in. Pin it to the app that reports it, as for
`CI Success`; a test holds every required check to the GitHub Actions app.

The edited files reach GitHub the same way as any other ruleset change:
commit them and merge to `main`, and the `.github/rulesets/` path filter
starts `protection.yml`; a `workflow_dispatch` run applies them on demand.

> **A required check must report on every pull request.**
> A required context that never reports blocks the merge forever. The
> pull request waits for a check that is not coming, and there is no
> timeout. This is easy to trigger by accident, because the natural way
> to write a domain workflow is to scope it:
>
> - a `paths:` filter means the check reports on the pull requests that
>   touch those files and no others,
> - a job-level `if:` that evaluates false skips the job, which reports
>   nothing,
> - a workflow that runs only on `push` never reports on a pull request
>   at all.
>
> Let the workflow run on every pull request to a protected branch and
> decide inside the job whether there is work to do, exiting zero when
> there is not. Verify on a pull request that touches nothing the check
> cares about: the context must still appear, and pass.

## Applying by hand

Without the protection workflow (or when importing into another repository):

```bash
gh api -X POST "repos/OWNER/REPO/rulesets" \
  --input .github/rulesets/protect-main.json
```

or import each file in the UI under **Settings → Rules → Rulesets →
New ruleset → Import a ruleset**. The JSON files use the same schema the
UI exports.

## Plan limits

GitHub enforces rulesets on public repositories on every plan; private
repositories need a paid plan. On a Free-plan private repository the
ruleset API rejects the apply and the `Apply settings and rulesets` job
fails, and the rulesets take effect once the repository is public or the
plan allows enforcement.
