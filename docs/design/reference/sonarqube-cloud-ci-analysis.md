---
type: Reference
title: SonarQube Cloud analysis from CI for Python and TypeScript
description: How SonarQube Cloud analyses a Python and TypeScript repository from GitHub Actions, which coverage formats each language accepts, how a pull request is analysed, and how a failed quality gate fails the job.
subject_version: "SonarQube Cloud as of 2026-12-13; SonarSource/sonarqube-scan-action v8.5.1 with SonarScanner CLI 8.5.0"
valid_for: "SonarQube Cloud of December 2026 and sonarqube-scan-action v8; the service carries no version number, so the date is the expiry condition"
generated:
  by: process:researching-references
  at: 2026-12-13T17:20:00+00:00
stale_after: 2027-06-13T17:20:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-13T17:25:00+00:00
status: stable
sources:
  - id: js-coverage
    title: JavaScript / TypeScript test coverage
    resource: https://docs.sonarsource.com/sonarqube-cloud/enriching/test-coverage/javascript-typescript-test-coverage
    accessed: 2026-12-13
  - id: py-coverage
    title: Python test coverage
    resource: https://docs.sonarsource.com/sonarqube-cloud/enriching/test-coverage/python-test-coverage
    accessed: 2026-12-13
  - id: coverage-params
    title: Test coverage parameters
    resource: https://docs.sonarsource.com/sonarqube-cloud/enriching/test-coverage/test-coverage-parameters
    accessed: 2026-12-13
  - id: gh-actions
    title: GitHub Actions for SonarQube Cloud
    resource: https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/ci-based-analysis/github-actions-for-sonarcloud
    accessed: 2026-12-13
  - id: params
    title: Parameters not settable in the UI
    resource: https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/analysis-parameters/parameters-not-settable-in-ui
    accessed: 2026-12-13
  - id: quality-gates
    title: Understanding quality gates
    resource: https://docs.sonarsource.com/sonarqube-cloud/improving/quality-gates
    accessed: 2026-12-13
  - id: pr-analysis
    title: Pull request analysis
    resource: https://docs.sonarsource.com/sonarqube-cloud/improving/pull-request-analysis
    accessed: 2026-12-13
  - id: js-language
    title: JavaScript/TypeScript/CSS
    resource: https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/languages/javascript-typescript-css
    accessed: 2026-12-13
  - id: plans
    title: Subscription plans
    resource: https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans
    accessed: 2026-12-29
---

# SonarQube Cloud analysis from CI for Python and TypeScript

What SonarQube Cloud needs from a GitHub Actions run to analyse this
repository's two languages with their coverage, how it treats a pull
request, and how its quality gate can fail the job that ran the scan. It
leaves out automatic analysis (turned off for this project), secretless
analysis, the fork workflows, and every language but Python and
TypeScript.

## Scope

- Covers: the coverage report format and parameter of each language; how
  report paths and the file names inside them are read; analysis scope
  (sources, tests, exclusions); pull-request detection and what a
  pull-request analysis reports; the quality gate, its default conditions
  and how the scanner fails on it; runs without the token; what a run
  outside a pull request on a branch other than `main` ends in.
- Does not cover: automatic analysis, secretless analysis, the three-workflow
  set-up for fork pull requests, branch analysis on a paid plan, and the
  project's settings in the SonarQube Cloud interface.
- Depended on by: the `sonar` job in `.github/workflows/ci.yml`,
  `sonar-project.properties`, the coverage reporters in
  `client/vite.config.ts`; `docs/superpowers/specs/2026-12-13-repo-foundation-design.md`
  § 10 (SonarQube Cloud).
- No test pins how SonarQube Cloud behaves. The `sonar` job is what exercises them: a
  coverage report it cannot read, or a gate it cannot reach, shows in that
  job's log, and the observations below come from it.

## Claims

### Coverage formats

- For JavaScript and TypeScript, SonarQube Cloud reads coverage in the LCOV
  format; any other tool's output must be converted to the generic test
  data format. Cobertura is not named for these languages. [source: js-coverage]
- The LCOV parameter for both JavaScript and TypeScript is
  `sonar.javascript.lcov.reportPaths`; `sonar.typescript.lcov.reportPaths`
  is deprecated. [source: js-coverage]
- The LCOV report path may be absolute or relative to the project root, and
  the parameter takes a comma-separated list. [source: coverage-params]
- In a repository analysed as one project, the file names inside each LCOV
  report must be unique across the repository; running the coverage tool so
  that the names include the workspace folder (`packages/billing/src/app.ts`)
  is the suggested way. [source: js-coverage]
- An LCOV report whose `SF:` lines name files from the repository root
  (`client/src/lib/domain/purse.ts`), written by Vitest's `lcovonly`
  reporter with `projectRoot: '..'`, is read when the scan runs at the
  root: the file shows 10 of 10 coverable lines covered in the
  pull-request analysis. [observed: run 49138677448 of CI on pull request #83, job SonarQube, whose log names client/coverage/lcov.info after Analysing; the SonarQube tools' file coverage for client/src/lib/domain/purse.ts]
- For Python, SonarQube Cloud reads coverage in the Cobertura XML format,
  as Coverage.py's `coverage xml` writes it; the parameter is
  `sonar.python.coverage.reportPaths`, which takes wildcards and a
  comma-separated list, and defaults to `coverage-reports/*coverage-*.xml`.
  [source: py-coverage] [source: coverage-params]
- The Python coverage page sets Coverage.py's `relative_files = True` "to
  ensure that GitHub Actions will correctly parse your coverage results".
  [source: py-coverage]
- Coverage.py's XML report with `relative_files = true`, written by one job
  and handed to the scan job as an artifact, is read: `src/rpg_tracker/domain/text.py`
  shows 9 of 9 lines and 2 of 2 conditions covered. [observed: run 49138677448, job SonarQube, whose log names coverage.xml after Parsing report; the SonarQube tools' file coverage for that file]
- The parameter table describes `sonar.python.coverage.reportPaths` as
  taking Cobertura XML reports and `sonar.javascript.lcov.reportPaths` as
  taking LCOV reports; it names no other format for either. [source: coverage-params]

### Analysis scope

- `sonar.sources` defaults to the project's base directory; `sonar.tests`
  has no default, and without it no file is analysed as test code.
  [source: params]
- A file may not be both a source and a test file, so where tests sit beside
  the code the test patterns must also be excluded from the sources.
  [unverified] The scanner's refusal was not reproduced; this project
  follows the pattern (`sonar.test.inclusions` restated in
  `sonar.exclusions`), and a run without the restatement would settle it
  (#90).
- Files that git ignores are left out of the analysis: a run after
  `npm ci` reported "11170 files ignored because of scm ignore settings"
  and indexed 90 files, against the 92 that git tracks outside
  `prototype/`, so `client/node_modules`, which no exclusion names, was not
  indexed. [observed: run 49138677448, job SonarQube]
- The TypeScript analysis reads the client's `tsconfig.json`; when the
  configuration it extends (`client/.svelte-kit/tsconfig.json`, written by
  `svelte-kit sync`) is absent, the scanner warns "At least one
  referenced/extended tsconfig.json could not be resolved" and still
  analyses. [observed: run 49138297417 of CI on pull request #83, job SonarQube, which installs no dependencies] This project accepts that
  warning for now rather than install dependencies in the job that holds
  the token; #89 tracks it.
- Svelte components (`.svelte`) are not analysed: the JavaScript analyzer's
  supported tools list React JSX, Angular, Vue.js, Node.js, Express and
  Flow, and not Svelte. [source: js-language] A throwaway commit that put
  `40 + (40 - 40)` in `client/src/routes/+page.svelte` left that file out
  of the pull-request analysis (2 files, ts and yaml; the API does not find
  it) and raised no issue, while the same rule (typescript:S1764) had
  flagged `amount - amount` in a `.ts` file. [observed: run 49140078383 of CI on pull request #83, read through the SonarQube tools]

### Running from GitHub Actions

- The scan step is `SonarSource/sonarqube-scan-action`; the older
  `sonarcloud-github-action` is replaced by it. Version 8 checks the
  Scanner CLI with GPG. [source: gh-actions]
- The token is the `SONAR_TOKEN` secret, passed to the step in `env`.
  [source: gh-actions]
- The examples check out with `fetch-depth: 0`: "Shallow clones should be
  disabled for a better relevancy of analysis". [source: gh-actions]
- GitHub does not give repository secrets to a workflow run for a pull
  request from a fork, so a workflow that builds and analyses in one run
  cannot analyse a fork's pull request. [source: gh-actions]

### Pull-request analysis

- In a `pull_request` run of GitHub Actions the scanner sets the
  pull-request parameters itself: with no `sonar.pullrequest.*` given, it
  logged "Auto-configuring pull request '83'" and "Pull request 83 for merge
  into feat/references from ci/sonarqube". [observed: run 49138297417, job SonarQube] The
  documentation's fork example sets them explicitly. [source: gh-actions]
- `sonar.pullrequest.key`, `sonar.pullrequest.branch` and
  `sonar.pullrequest.base` are the parameters; the base defaults to the main
  branch. [source: params]
- A pull-request analysis reports only the issues the pull request
  introduced: it compares the head of the source branch with the most
  recent scan of the target branch, so an outdated scan of the target lets
  the target's newer issues appear in the pull request.
  [source: pr-analysis]
- The quality gate of a pull request applies only the conditions on new
  code. [source: pr-analysis] [source: quality-gates]
- The quality gate status and a summary also appear on the pull request in
  GitHub ("pull request decoration"). [source: pr-analysis] On GitHub this
  arrives as a separate check named "SonarCloud Code Analysis", reported by
  SonarQube Cloud, beside the workflow's own job. [observed: gh pr checks 83, 2026-12-13]
- Before analysing pull requests from CI, the pull request's branch must be
  checked out, the target branch fetched, the `.git` metadata present, and
  the local code equal to the remote. [source: pr-analysis]

### A branch other than `main`, outside a pull request

- In a `workflow_dispatch` run the scanner has no pull request to configure:
  it logs "Auto-configuring branch 'fix/625-warnings-above-list'" and "Branch
  name: fix/625-warnings-above-list, type: short", analyses, and uploads its
  report. With `sonar.qualitygate.wait=true` it then ends in "Failed to get
  Quality Gate status - Organization is not allowed to access data from non
  main branches." and exit code 3. [observed: job
  SonarQube of the CI runs 51919328348, 51945466691 and 52139701789, started
  by hand on 26 and 27 December 2026; the first two name their own branches]
- The Free plan has "Only main branch analysis". [source: plans] This
  organisation is on it. [observed: `"subscription":"FREE"` in SonarQube
  Cloud's `api/navigation/organization?organization=pvliesdonk`, 2026-12-29]
- The same page gives the Free plan pull-request analysis "Only if the target
  branch is the main branch". [source: plans] This organisation's pull
  requests into other branches are analysed all the same, with a computed
  gate. [observed: job SonarQube of CI run 52464995942 on pull request #703:
  "Pull request 703 for merge into integration/586-main-page from
  sync/586-main-page", then `QUALITY GATE STATUS: PASSED`] How long that
  lasts is [unverified]; a refusal would show in that job on the first pull
  request of a stack.

### Quality gate

- `sonar.qualitygate.wait` "Forces the analysis step to poll the server
  instance and wait for the Quality Gate status" and "will fail the pipeline
  if the quality gate fails"; it defaults to `false`.
  `sonar.qualitygate.timeout` is the number of seconds to wait for the
  report to be processed, default 300. [source: params] [source: gh-actions]
- With `sonar.qualitygate.wait=true` and a failed gate, the scanner logs
  `ERROR QUALITY GATE STATUS: FAILED` and `EXECUTION FAILURE`, and the
  action fails the step: "The process '.../sonar-scanner' failed with exit
  code 3". [observed: run 49138677448 of CI on pull request #83, after a throwaway commit added amount - amount to client/src/lib/domain/purse.ts (rule typescript:S1764, a bug); new reliability rating 3 against a threshold of 1]
- On a passed gate the scanner logs `QUALITY GATE STATUS: PASSED` and
  `EXECUTION SUCCESS`. [observed: run 49138297417, job SonarQube]
- The built-in "Sonar way" gate's conditions are: new reliability,
  security and maintainability ratings A; all new security hotspots
  reviewed; coverage of new code at least 80.0 %; duplication of new code at
  most 3.0 %. [source: quality-gates] [observed: the SonarQube tools' quality gate list, 2026-12-13, the same six conditions on the new-code metrics]
- The fudge factor ignores the coverage and duplication conditions until a
  change has at least 20 new lines; it is on by default for an organisation
  and a project administrator can override it. [source: quality-gates]
- A quality gate is not computed after only one analysis (it is computed
  from the second), nor when the project has no new code definition.
  [source: quality-gates] `main` showed the status `NONE` with one
  analysis, made by automatic analysis before CI analysis began.
  [observed: the SonarQube tools on project pvliesdonk_rpg-tracker, 2026-12-13]
- How the scanner treats a gate that is not computed under
  `sonar.qualitygate.wait` is not documented. [unverified] The first run on
  `main` after this change, its second analysis, settles it (#90).

### Runs without the token

- GitHub sets `github.event.pull_request.head.repo.fork` on a pull request
  run; the `sonar` job reads it to tell a fork's pull request from any other
  run. [unverified: not run from a real fork; the throwaway below forced the value (#90)]
- With the token missing on a pull request from this repository, a step that
  ends with an error annotation and exit 1 fails the job and CI Success.
  [observed: run 49155548246 of CI on pull request #83, a throwaway commit that read the absent secret SONAR_TOKEN_THROWAWAY_ABSENT: the error "SONAR_TOKEN is missing. Only a pull request from a fork may run without it; add the secret to the repository."]
- With the token missing and the run taken for a fork's, the step skips the
  checkout, download and scan steps and writes a notice, and the job passes.
  [observed: run 49155701203 of CI on pull request #83, a throwaway commit that also forced the fork test to true: the notice "SONAR_TOKEN is not available to a pull request from a fork, so the SonarQube analysis was skipped", the job and CI Success passed]

## Where this project departs from the subject

- The documentation's examples analyse in the job that built and tested.
  This project scans in a job of its own, fed both coverage reports as
  artifacts, so that `SONAR_TOKEN` is never in the environment the tests
  ran in: design § 10.
- A run started by hand on a branch other than `main` leaves the `sonar` job
  out; `CI Success` accepts that and reports under another name there (#636).
  [pins: tests/scripts/test_ci_success.py::test_a_run_by_hand_on_a_branch_passes_without_sonarqube]
- Fork pull requests are not analysed (no `workflow_run` set-up); the scan
  is skipped with a notice instead: design § 10.

## Not covered

- Whether a scan with test patterns not restated in `sonar.exclusions`
  fails, or only warns (see Analysis scope): #90.
- How the scanner treats a `NONE` gate status under
  `sonar.qualitygate.wait` (see Quality gate): #90.
- The TypeScript analysis with the client's full `tsconfig.json`: #89.
- Analysis of Svelte components: none is offered; #88 tracks what to do
  about it.
