---
type: Reference
title: GitHub repository rulesets, as the protection files use them
description: How a branch ruleset's bypass list behaves, by bypass mode, how to read which bypass the calling account holds, and how a required status check is tied to the app that must report it.
subject_version: "GitHub REST API 2022-11-28 (repository rules) and GitHub's ruleset documentation, as of 2026-12-17"
valid_for: "GitHub.com repository rulesets, REST API version 2022-11-28"
generated:
  by: process:researching-references
  at: 2026-12-17T10:00:00+01:00
stale_after: 2027-06-17T10:00:00+01:00
verified:
  - by: process:researching-references
    at: 2026-12-17T10:10:00+01:00
status: stable
sources:
  - id: rest-rules
    title: REST API endpoints for rules (repository rulesets)
    resource: https://docs.github.com/en/rest/repos/rules
    accessed: 2026-12-17
  - id: rest-repos
    title: REST API endpoints for repositories
    resource: https://docs.github.com/en/rest/repos/repos
    accessed: 2026-12-17
  - id: available
    title: Available rules for rulesets
    resource: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
    accessed: 2026-12-17
  - id: creating
    title: Creating rulesets for a repository
    resource: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository
    accessed: 2026-12-17
  - id: scorecard-checks
    title: OpenSSF Scorecard, "Check Documentation"
    resource: https://raw.githubusercontent.com/ossf/scorecard/main/docs/checks.md
    accessed: 2026-12-30
  - id: badge-criteria
    title: OpenSSF Best Practices Badge, criteria.yml
    resource: https://raw.githubusercontent.com/coreinfrastructure/best-practices-badge/main/criteria/criteria.yml
    accessed: 2026-12-30
  - id: baseline-criteria
    title: OpenSSF Best Practices Badge, baseline_criteria.yml
    resource: https://raw.githubusercontent.com/coreinfrastructure/best-practices-badge/main/criteria/baseline_criteria.yml
    accessed: 2026-12-30
---

# GitHub repository rulesets, as the protection files use them

This page records how GitHub's repository rulesets behave, as far as `.github/rulesets/protect-main.json`, `protection.yml` and `scripts/check_protection.py` depend on it. It starts with the bypass list, for the owner's decision on #93. The other Foundation protection issues (#117, #129, #78) extend it with the facets they depend on. It leaves out push rulesets, tag rulesets and organization rulesets.

## Scope

- Covers: bypass actors and their modes, how to read the calling account's bypass, pinning a required status check to an app, strict status checks, allowed merge methods, creating a branch, code scanning merge protection, and what OpenSSF asks about an up-to-date branch.
- Depended on by: the files in `.github/rulesets/`; `scripts/check_merge_method.py`; `docs/contribute/repository-protection.md`, "What ships" and "Who bypasses, and how"; `docs/contribute/integration-branches.md`, step 1.
- Pinned: the required check's app, by `tests/scripts/test_check_protection.py`. Not pinned: the bypass claims; `protection.yml`'s `probe` job pushes to `main` with `GITHUB_TOKEN`, which is no bypass actor, so it does not exercise the bypass list.

## Claims

### Bypass list

- A bypass actor has an `actor_type`, one of `Integration`, `OrganizationAdmin`, `RepositoryRole`, `Team`, `DeployKey` or `User`, an `actor_id`, and a `bypass_mode`, one of `always`, `pull_request` or `exempt`. The default is `always`. [source: rest-rules] ("Create a repository ruleset", body parameter `bypass_actors`)
- `pull_request` means the actor can bypass the rules only on pull requests. It applies only to branch rulesets, and not to the `DeployKey` actor type. [source: rest-rules] (`bypass_mode`)
- With "For pull requests only", the actor has to open a pull request to change the branch, and can then bypass the branch's rules and merge that pull request. [source: creating] ("Granting bypass permissions for your branch or tag ruleset", step 3) So the admin can still merge a pull request whose required check failed, and cannot push to the branch directly.
- With `exempt`, the rules are not run for the actor, and no bypass audit entry is created. [source: rest-rules] (`bypass_mode`)
- Repository admins, organization and enterprise owners, the maintain and write roles and roles based on them, teams, and apps are eligible for bypass. [source: creating] ("Granting bypass permissions for your branch or tag ruleset")

### Reading the bypass the calling account holds

- `GET /repos/{owner}/{repo}/rulesets/{ruleset_id}` returns `current_user_can_bypass`, one of `always`, `pull_requests_only`, `never` or `exempt`. [source: rest-rules] (response schema) This is a way to see the owner's bypass without pushing.
  - Before #93 the owner's token read `always`, with `bypass_actors` `[{"actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always"}]`. [observed: `gh api repos/pvliesdonk/rpg-tracker/rulesets/<id>`, 2026-12-17]
  - After #93 is applied it should read `pull_requests_only`. [unverified] The same call after the apply run confirms it.

### Required status checks and the app that reports them

- Each entry of `required_status_checks` has a `context`, the name the status check must have on the commit, and an optional `integration_id`, "the optional integration ID that this status check must originate from". Both the create and the update endpoints accept it. [source: rest-rules] (`required_status_checks` rule parameters) [pins: tests/scripts/test_check_protection.py::test_every_required_check_must_come_from_github_actions]
- Without `integration_id`, nothing in the rule says who must report the check, so a status of that name from any account or app allowed to post statuses counts. [source: rest-rules] (the parameter is optional and is the only one naming a source) [unverified] that GitHub then accepts a status from any poster; #117's "Done when" asks for a throwaway status posted by a token other than GitHub Actions' to settle it.
- `GET /repos/{owner}/{repo}/rulesets/{id}` returns an unpinned check with no `integration_id` key: `[{"context": "CI Success"}]`. [observed: the live `protect-main` ruleset before #117, 2026-12-17] `scripts/check_protection.py` compares every key the file sets, so once the file pins the check, a live check without the key, or with another app, is reported as a difference.
- The GitHub Actions app has id 15368, and CI's `CI Success` check runs on `main` carry that app. [observed: `gh api /apps/github-actions` and `gh api repos/pvliesdonk/rpg-tracker/commits/<sha>/check-runs`, field `app.id`, 2026-12-17]
- `strict_required_status_checks_policy` (required, boolean) decides "whether pull requests targeting a matching branch must be tested with the latest code"; it "will not take effect unless at least one status check is enabled". [source: rest-rules] (`required_status_checks` rule parameters)
- The repository setting `allow_update_branch` is described as "`true` to always allow a pull request head branch that is behind its base branch to be updated even if it is not required to be up to date before merging". [source: rest-repos] ("Update a repository", `allow_update_branch`) `main`'s check was strict from #129 to #796.
- OpenSSF Scorecard's Branch-Protection check gives points for "Require branch to be up to date before merging", or a merge queue, in tier 2, beside "Require at least 1 reviewer for approval before merging". A tier's points are partial until it is complete, and the next tier counts only after that. [source: scorecard-checks] ("Branch-Protection") The criteria of the OpenSSF Best Practices badge and of its Baseline name no such requirement; Baseline asks that status checks pass before a merge. [source: badge-criteria] [source: baseline-criteria] (both files searched for "up to date" and "before merg", not read in full)
- `do_not_enforce_on_create` is described as "Allow repositories and branches to be created if a check would otherwise prohibit it." [source: rest-rules] (`required_status_checks` rule parameters; read 2026-12-28) The integration ruleset sets it. That its pull-request rule lets a new branch be created too is [unverified]; the first integration branch shows it.

### Allowed merge methods

- The `pull_request` rule takes `allowed_merge_methods`: "Array of allowed merge methods. Allowed values include `merge`, `squash`, and `rebase`. At least one option must be enabled." [source: rest-rules] (`pull_request` rule parameters; read 2026-12-28) [pins: tests/scripts/test_check_protection.py::test_every_ruleset_allows_the_two_merge_methods_the_repository_offers]
- The rule's parameters name no head branch. [source: rest-rules] (same place) So a branch that takes a merge commit from some pull requests allows it for all, and which pull request used it is for a check outside the ruleset. [pins: tests/scripts/test_check_merge_method.py::test_merge_commit_from_another_branch_fails]

### Code scanning merge protection

- A `code_scanning` rule holds `code_scanning_tools`, each with a `tool` name, an `alerts_threshold` (`none`, `errors`, `errors_and_warnings`, `all`) and a `security_alerts_threshold` (`none`, `critical`, `high_or_higher`, `medium_or_higher`, `all`), all three required. [source: rest-rules] (`code_scanning` rule)
- With the rule, a pull request cannot merge while a required tool finds an alert at the ruleset's severity, while a required tool's analysis is still in progress, or when a required tool is not configured for the repository. [source: available] ("Require code scanning results")
- So a required tool must analyse every pull request to the branch, or the merge waits. CodeQL runs on every `pull_request` here, with no path filter (`.github/workflows/codeql.yml`). [observed: CodeQL analyses for `refs/pull/214/merge` and `refs/pull/215/merge`, `gh api repos/pvliesdonk/rpg-tracker/code-scanning/analyses`, 2026-12-17]
- CodeQL's analyses are recorded under the tool name `CodeQL`, one per language category. [observed: same call, field `tool.name`, 2026-12-17] The open alerts on `main` on that day were all Scorecard's, so a rule requiring only CodeQL does not block on them. [observed: `gh api repos/pvliesdonk/rpg-tracker/code-scanning/alerts?state=open`, 2026-12-17]
- Whether the rule counts only alerts a pull request introduces, or also alerts already open on the base, is [unverified]. A pull request that adds a finding at the threshold, after merge, settles it.
