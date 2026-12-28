---
name: repository-protection
description: >-
  Use when changing branch rulesets, required checks, merge settings, or the protection workflow: how repository protection is applied and kept in sync.
---

# Repository Protection

## Repository protection (rulesets)

`.github/rulesets/*.json` are the source of truth for this repository's branch rulesets — required PRs, squash merges and merge commits, the `CI Success` check on `main` and `integration/*` (strict on `main` only: a PR to `main` must be up to date with it to merge, a PR to `integration/*` need not be) and CodeQL results on `main`, with deletion (on `main` only) and force-push protection — and `.github/repository-settings.json` for its merge settings; `protection.yml` applies them (rulesets upserted by name) on pushes to `main` touching those files and on manual dispatch, and its weekly run reports where the live state differs (`scripts/check_protection.py`). Never adjust protection in the GitHub UI: the next apply run resets it to the checked-in state. Change the JSON files instead. The workflow applies and checks them with `RELEASE_TOKEN`, a repository admin's token, because `GITHUB_TOKEN` cannot be given `administration: write`. The admin role bypasses only on a pull request (`bypass_mode: pull_request`, #93): a direct push to `main` is refused for the owner too; keep it so unless the owner decides otherwise. `main` allows a merge commit only because an integration branch's final PR needs one, and a ruleset cannot select the source branch; the `merge-method` job in `ci.yml` (`scripts/check_merge_method.py`) fails on `main` after any other merge commit. Posture and bypass model: `docs/contribute/repository-protection.md`.

A check that is not a job in `ci.yml` cannot join the `CI Success` aggregate — `needs:` only reaches jobs in the same workflow — so a domain workflow this project adds is advisory until its context is required outright. Add its context to `required_status_checks` in `.github/rulesets/protect-main.json`, next to `CI Success` (`integration/*` requires `CI Success` alone). Every context listed there must report on *every* PR to `main`: a `paths:` filter or a false job-level `if:` reports nothing, and the merge then waits forever for a check that is not coming. Details and the workflow shape that avoids it: `docs/contribute/repository-protection.md`.
