# Review instructions

<!-- DOMAIN-REVIEW-START -->
## CI result

Read CI's result for the commit you review: the run of the workflow `CI` on
that commit that the pull request started (event `pull_request`), the latest
one that was not cancelled. Runs of other workflows do not count, and neither
does a run of `CI` started by hand, which leaves gates out.

## Verdict

Open the report with the commit you reviewed and one of three verdicts:

- `Ready to merge`: that CI run succeeded and no finding is an action.
- `Waiting for CI`: no finding is an action, and that CI run has not
  finished.
- `Actions required`: followed by the actions as a numbered list, each with
  its place (`file:line`) and what to do. An action is a finding that needs
  a change, or a CI run that failed or does not exist. A run that has not
  finished is never an action.

After the verdict, list each nit under `Nits`, by its place and in one line.
A nit is a finding the `code-review` skill marks as a nit: it needs no
action and leaves the verdict as it is.

Then list each finding the skill marks as pre-existing under `Pre-existing`,
by its place and in one line. It is not an action and leaves the verdict as
it is. For each one that is not a nit, propose a Decay issue
(`.github/ISSUE_TEMPLATE/decay.yml`): its What, Where, Why it compounds and
Suggested direction, for the account holder to file.

## Tests

For a diff that adds or changes a test, fixture or conftest under `tests/`
or `client/`, report each departure from the `writing-tests` skill
(`.agents/skills/writing-tests/SKILL.md`) as a
written-rule violation, citing the rule's section: a condition tested above the lowest
level that observes it or repeated at a higher level, a test larger than its
behaviour needs, another unit's private attributes asserted on or a unit's
own helpers patched, a fake defined inside one test file, a `time.sleep` or a
wall-clock assertion, a parametrized case that repeats another's branch, or a
bug fix without a regression test.

List every test function the diff deletes. For each, find where its
condition is still tested, or confirm the diff removes the behaviour it
checks; report as an action a deleted test whose condition the code still
has and no other test checks.

## Design as built

`docs/design/` describes the system on `main` (`AGENTS.md`, Design). Report
as an action, citing the place in the diff:

- a change in behaviour that `docs/design/` describes, without the page
  changed to match;
- a part of the product built in the diff that no page in `docs/design/`
  describes;
- a new trust boundary, or something newly stored, without an entry in
  `docs/design/threat-model.md`.

## Beyond the diff

Pages restate one another, so a change is often described in files the diff
does not touch. List the names the diff removes, renames or changes the
meaning of: settings, routes, functions, tests, user-facing text, and issues
whose state the change settles. Search the whole repository for each one,
with whatever search tool you are given, and read every hit outside the
diff. Report as an action a hit in `README.md`, `docs/`, `compose.yaml`,
`AGENTS.md`, a skill or a code comment that still describes the old
behaviour. Leave alone what records history: `docs/decisions/`,
`docs/superpowers/` and `docs/design/reference/log.md`.
<!-- DOMAIN-REVIEW-END -->

## Don't reproduce CI

CI (`.github/workflows/ci.yml`) already enforces the full gate. Do **not** report
findings those checks already cover, and do **not** re-run them. When you need a check's result, read it from CI
(`gh run view`) instead of running it yourself.

## Investigate narrowly

You may run a single targeted command to confirm one specific hypothesis (for
example, one test or `mypy` on one file). This is for verifying a finding — not
for re-executing the suite.

## Focus

Report correctness bugs, security issues, and regressions introduced by this
diff. Behavior claims need a `file:line` citation in the source, not an
inference from naming.

## Converge

After the first review of a PR, suppress repeat nits and post Important
findings only. A one-line fix should not reach round seven on style.
