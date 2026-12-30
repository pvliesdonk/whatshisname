---
type: Reference
title: Renovate's auto-merge, release age, custom managers and commit author
description: How Renovate merges an update through the platform, holds a release to a minimum age, finds a version with a regex manager, and which author its commits carry when Mend's hosted app makes them.
subject_version: "Renovate documentation as of 2026-12-15 (Renovate 45.x); the validator `make check-renovate` runs is `RENOVATE_VERSION` in the `Makefile`, which Renovate itself bumps: 45.32.5 when this page was written, 45.38.0 after the hosted app's first run"
valid_for: "Renovate 45.x, and Mend's hosted Renovate app as of December 2026"
generated:
  by: process:researching-references
  at: 2026-12-15T15:30:00+00:00
stale_after: 2027-06-15T15:30:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-15T15:40:00+00:00
status: stable
sources:
  - id: config-options
    title: Configuration Options
    resource: https://docs.renovatebot.com/configuration-options/
    accessed: 2026-12-15
  - id: automerge
    title: Automated merging
    resource: https://docs.renovatebot.com/key-concepts/automerge/
    accessed: 2026-12-15
  - id: release-age
    title: Minimum Release Age
    resource: https://docs.renovatebot.com/key-concepts/minimum-release-age/
    accessed: 2026-12-15
  - id: regex-manager
    title: Custom Manager Support using Regex
    resource: https://docs.renovatebot.com/modules/manager/regex/
    accessed: 2026-12-15
  - id: npm-datasource
    title: Npm Datasource
    resource: https://docs.renovatebot.com/modules/datasource/npm/
    accessed: 2026-12-15
  - id: github-platform
    title: GitHub and GitHub Enterprise Server
    resource: https://docs.renovatebot.com/modules/platform/github/
    accessed: 2026-12-15
  - id: reuse-ts
    title: "Renovate source, lib/workers/repository/update/branch/reuse.ts"
    resource: https://github.com/renovatebot/renovate/blob/main/lib/workers/repository/update/branch/reuse.ts
    accessed: 2026-12-30
---

# Renovate's auto-merge, release age, custom managers and commit author

This page records the Renovate behaviours that `renovate.json5` relies on: how an update merges itself, how long a release is held, how the version in the `Makefile` is found, and who authors the commits of Mend's hosted app. It leaves out scheduling, grouping and the Dependency Dashboard, which the file uses but nothing here depends on.

## Scope

- Covers: `platformAutomerge`, `minimumReleaseAge` and `minimumReleaseAgeBehaviour`, lock file maintenance and the release age, regex custom managers, `gitAuthor` and platform commits, the hosted app, disabling updates with a package rule and pruning stale branches.
- Does not cover: schedules, grouping, presets other than the ones `renovate.json5` extends, self-hosted runs.
- Depended on by: `renovate.json5`; `docs/design/threat-model.md`, T8 and T11.
- Not pinned: no test asserts these claims. `make check-renovate` validates the options in `renovate.json5`, not how Renovate behaves with them.

## Claims

### Auto-merge

- `platformAutomerge` defaults to `true`. With `automerge` on, Renovate then uses the platform's native auto-merge, which merges once the branch's required checks have passed. [source: config-options] ("platformAutomerge") [observed: on 2026-12-15 the hosted app's routine pull requests #131, #133, #134, #178, #179 and #180 each carried GitHub's auto-merge with squash and were merged by `renovate[bot]` once `CI Success` passed. They were minor, patch and lock-file-maintenance updates in the groups `renovate.json5` sets; no major update was among them; `gh api repos/pvliesdonk/rpg-tracker/pulls/<n>`, fields `auto_merge` and `merged_by`]
- Native auto-merge uses `automergeStrategy` to choose the merge method. [source: config-options] ("platformAutomerge")
- On GitHub, Renovate enables native auto-merge again whenever it rebases the pull request. [source: config-options] ("platformAutomerge")
- GitHub may auto-merge a Renovate branch that is behind its base, so `rebaseWhen=auto` no longer guarantees an up-to-date merge. [source: config-options] ("platformAutomerge")
- `rebaseWhen` defaults to `auto`, which becomes `behind-base-branch` when Renovate is set to auto-merge or the repository requires pull requests to be up to date, and `conflicted` otherwise. `behind-base-branch` rebases whenever the branch falls one or more commits behind its base. [source: config-options] ("rebaseWhen") Renovate decides this for each branch: its `automerge` counts first, then whether the platform requires up-to-date branches. [source: reuse-ts] (`determineRebaseWhenValue`, read on Renovate's `main`, 2026-12-30) So without the strict check, which `main` dropped (#796), the updates `renovate.json5` lets merge themselves are still rebased when they fall behind, and the others (major updates, `uv_build`, the images) only on a conflict. Until Renovate's next run, GitHub can merge a branch that is behind.
- Without required status checks, GitHub may merge a Renovate pull request before its checks have run, or after they failed. [source: config-options] ("platformAutomerge", note)
- GitHub's native auto-merge needs the repository setting "Allow auto-merge". [source: automerge] ("GitHub Merge Queue")
- When native auto-merge is not available, Renovate falls back to merging the pull request itself. [source: config-options] ("platformAutomerge")

### Release age

- With `minimumReleaseAge` set, Renovate raises an update only once that much time has passed since the release, checked for each version separately. Until then the branch carries a pending `renovate/stability-days` status. [source: config-options] ("minimumReleaseAge")
- `minimumReleaseAgeBehaviour` defaults to `timestamp-required`: a release without a timestamp is held. With `timestamp-optional` it is raised at once, with a warning. [source: config-options] ("minimumReleaseAgeBehaviour") [source: release-age] ("How long does Renovate wait?")
- Before Renovate 42, a release without a timestamp was treated as old enough. [source: release-age] ("What happens if the datasource and/or registry does not provide a release timestamp")
- The npm datasource gives release timestamps, taken from the registry's `time` field. [source: npm-datasource] ("Table of values")
- Lock file maintenance has no release timestamp. With `timestamp-required` and a `minimumReleaseAge`, its `renovate/stability-days` status stays pending, unless the manager syncs the age with its package manager (`minimumReleaseAgePackageManagerSync`). Setting `minimumReleaseAge` to `null` on lock file maintenance lets it through, as Renovate's own `security:minimumReleaseAge*` presets do. [source: release-age] ("lockFileMaintenance updates")
- Renovate's own `security:minimumReleaseAge*` presets set `minimumReleaseAge` to `null` for pins and replacements, because Renovate "does not currently wire in the release age" for them. [source: release-age] (the presets' notes)

### Custom regex managers

- A `customManagers` entry with `customType: 'regex'` finds a dependency in the files `managerFilePatterns` matches, with named groups in `matchStrings` (`currentValue` at least). `depNameTemplate` and `datasourceTemplate` supply what the match does not capture. [source: regex-manager] [source: config-options] ("customManagers")
- When `enabledManagers` is set, it must list `custom.regex` for regex managers to run. [source: regex-manager] [source: config-options] ("enabledManagers")
- `matchManagers: ['custom.regex']` in a package rule matches the updates a regex manager finds. The pages show `custom.regex` only in `enabledManagers`. [observed: on 2026-12-15 the hosted app's first run raised the `RENOVATE_VERSION` line of the `Makefile`, which only the regex manager in `renovate.json5` finds, as pull request #178 on the branch `renovate/renovate-validator`. That slug comes from `groupName: 'Renovate validator'`, which only the rule with `matchManagers: ['custom.regex']` and `matchPackageNames: ['renovate']` sets, and a rule applies only when all its matchers match]
- Regex managers use the RE2 engine, ECMAScript flavour. [source: regex-manager]

### Disabled updates

- `enabled: false` in a package rule turns Renovate off for the updates the rule matches; the documentation's examples disable all `eslint` packages, and npm `devDependencies`. [source: config-options] ("enabled")
- Renovate prunes its own branches that it no longer needs, which includes the branch of an update a rule now disables: if its pull request is open, Renovate appends " - autoclosed" to the title, closes it and deletes the branch. If someone other than Renovate modified the branch, it appends " - abandoned" and comments instead. `pruneStaleBranches`, on by default, controls it. [source: config-options] ("pruneStaleBranches")

### Commit author and the hosted app

- `platformCommit` defaults to `auto`. When Renovate commits through GitHub's API, GitHub sets the author and Renovate's `gitAuthor` is ignored. It applies only when Renovate runs as a GitHub App. [source: config-options] ("platformCommit", "gitAuthor")
- The hosted app's commits on this repository carry the author `renovate[bot] <29139614+renovate[bot]@users.noreply.github.com>`, are verified by GitHub, and ended with the sign-off `Signed-off-by: Renovate Bot <bot@renovateapp.com>`, which `renovate.json5` then built from its `gitAuthor`. [observed: `gh api repos/pvliesdonk/rpg-tracker/commits/<head of #131>`, on 2026-12-15]
- With the `commitBody` in `renovate.json5`, the hosted app's commits end with `Signed-off-by: renovate[bot] <29139614+renovate[bot]@users.noreply.github.com>`, the author GitHub records. [observed: commits 01be520 (#178) and a979247 (#131) on `main`, `gh api repos/pvliesdonk/rpg-tracker/commits/<sha>`]
- Mend's hosted app authenticates itself, keeps its tokens, and chooses and updates the Renovate version it runs. [source: github-platform] ("Easiest way to run Renovate")
