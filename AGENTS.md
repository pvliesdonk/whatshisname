# Whatshisname

A self-hosted, shared notebook for a tabletop roleplaying group

## Design
<!-- DOMAIN-START -->
`docs/design/` is the specification of the system as built. [`architecture.md`](docs/design/architecture.md) is its entry point; each part of the product gets a page of its own there, linked from it, with the pull request that builds its first feature. Make every change conform to it; when code and `docs/design/` disagree, fix one of them in the same pull request, and when in doubt the design wins.

- A pull request that builds part of the product spec (`docs/superpowers/specs/2026-12-12-party-notebook-design.md`) describes what it built, as built, in `docs/design/` in the same pull request. The spec stays the plan for what is not built yet.
- A pull request that adds a trust boundary or stores something new extends [`docs/design/threat-model.md`](docs/design/threat-model.md) in the same pull request.
- [`docs/design/ontology.md`](docs/design/ontology.md) defines the domain's terms (entity, journal, entry, session, user). In domain code, API shapes, interface text and documents, use each term with only the meaning given there, and no other word for its concept. Read a page written before a term changed with that page's "Words no longer used" table.
- Where a text uses domain terms and a development concept shares a word with one, qualify the development concept ("the login session", "the database's journal", "a log entry") and leave the domain term bare.
- Before proposing a new or changed domain term, read that page's "Choosing or changing a term"; the owner decides each term.
<!-- DOMAIN-END -->

## Conventions

- Write commit subjects and pull-request titles as conventional commits: one type from `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`, an optional scope (`feat(client): ...`), and `!` for a breaking change. The `Pull-request title` job fails any other title; retitle to clear it, no push needed. Accepted types: `scripts/check_pr_title.py`.
- `Revert "..."` titles pass the title job.
- Sign off every commit with your own name and address (`git commit -s`, the Developer Certificate of Origin); the `Sign-off` job fails a pull request with a commit that lacks it (`scripts/check_sign_off.py`).
- Write a Google-style docstring on every public function and a type hint on every signature.
- Start every source file whose format has comments with the two header lines, in its comment syntax: `SPDX-FileCopyrightText: <year> Peter van Liesdonk` and `SPDX-License-Identifier: MIT` (OpenSSF `copyright_per_file`, `license_per_file`). Files without comments (JSON, lockfiles, `.node-version`) and Markdown files carry none; `REUSE.toml` gives them their licensing, one explicit path or one file-type glob per entry, never a catch-all (`docs/design/reference/reuse.md`). `make licences` (`reuse lint`) checks that every file has both; Ruff's `CPY001` also checks the exact lines in Python files.
- Silence a lint or type finding on the one line or file that needs it, with the reason in a comment beside it (OpenSSF `coding_standards_enforced`, `warnings_fixed`).

## Skills

Skills live under `.agents/skills/`; Claude Code reads them through the `.claude/skills/` symlinks. They load only when invoked, so invoke the one that matches before you start. Where a plugin's or a personal skill covers the same moment, use the one listed here:

- `writing-tests` — before writing, changing or deleting a test, fixture or conftest, under `tests/` or `client/`; it applies alongside any test-first workflow.
- `changing-the-api` — before adding, changing or removing a route, a request or response shape, an operation id or a docstring in the server's API, or when `make contract` fails.
- `repository-protection` — before changing rulesets, required checks, merge settings, or the protection workflow.
- `filing-issues` — when filing an issue or writing up a finding worth tracking.
- `grilling` — when a plan or decision needs questioning until every open choice is settled. It is copied from `mattpocock/skills`; do not edit it here.
- `refining` — when turning a milestone into features, or getting an issue ready to build.
- `shipping-prs` — when starting work on an issue, sizing a change before coding, opening a PR, marking one ready, or answering its hosted review.
- `self-reviewing` — before opening a PR, marking one ready, or pushing further commits to a branch with an open PR: self-review the cumulative diff.
- `stacking-prs` — when work ships as several dependent PRs (a stack): plan it, start and push each PR when its step 2 allows, link the chain as a GitHub stack, and restack it.
- `roadmapping` — when charting or revisiting the roadmap index or a milestone; before planning work that spans PRs.
- `researching-references` — when a change depends on how something outside the repo behaves (a markdown dialect, git, a file format, a vendor API) and `docs/design/reference/` has no current page for it.

Project-owned skills follow the same shape: a directory under `.agents/skills/` plus a relative symlink in `.claude/skills/`. FastAPI's own skill is not committed: `make install-server` links it into the installed package with `library-skills`. The plugins this repository expects are enabled in `.claude/settings.json` (`README.md`, Development, says how to install them).

## Hard PR Acceptance Gates

Nothing is released untested, and each check runs where what it finds is still cheap to repair. The full gate, `make check`, judges finished work; find out what is wrong with narrower checks:

- **While building**, run the tests of what you touch, and `make types-server` or `make types-client` for the side you change.
- **Before a push that changes anything but documentation or comments**, the push that opens the PR included, run the full gate once, on the commit you will push. Beside it, have a subagent that did not write the change run the `self-reviewing` skill on the cumulative diff, because an author misses or explains away their own mistakes; where you cannot start one, run the skill yourself and say so in the report's coverage line. Fix or justify each finding, and have the fix reviewed as the skill's "Converge, then stop" says. When a fix changes more than documentation or comments, stop a gate that still runs and run it on the new commit.
- **Before a push of documentation or comments alone, or of a restack without conflicts**, run the self-review and leave the full gate to CI, which runs it on every push to a PR. For documentation, also run the tests that read the files you changed.

The gates:

1. Tests: `make test`, both sides.
2. Lint: `make format`, then `make lint`, in that order.
3. Types: `make types`.
4. Patch coverage ≥ 90% on the lines the PR adds or changes: `make coverage`, which also holds each side's total floors; the gate is a floor: cover each new or changed behaviour with a test that would fail if the behaviour broke (the `writing-tests` skill).
5. Docs: `README.md` and `docs/**` reflect every user-facing change in the same commit (Documentation Discipline below).
6. The rest: `make check` runs every gate above with the boundary, API-contract, client-build, reference, licence, Renovate and sign-off checks; `make help` lists each target.
7. Browser tests, `make test-browser` (`make install-browser` once first), which CI runs on no pull request but Renovate's. A run takes over ten minutes, so where it goes depends on what a late find costs:
   - On a PR to `main` or higher in a stack on it, an integration branch's final PR aside, run them before a push whose changes reach `client/`, `src/` or `uv.lock`, because the next run is after the merge.
   - On a PR to an integration branch or higher in its stack, run them before a push whose changes reach `client/`, the generated `client/src/lib/api/generated/schema.ts` aside, which holds only types and which `make contract` checks. For everything else they run once, on the integration branch before its final PR merges (`docs/contribute/integration-branches.md`, step 5), where a further PR repairs a break and nothing needs a restack.

   Never run them while `make check` runs: both write `client/.svelte-kit/output`. On a Linux machine where Docker containers may start or stop during the run, run `make test-browser-isolated` for Chromium and then `make test-browser BROWSER_TEST_ARGS="--project=iphone"` for WebKit, since each start or stop can fail Chromium's requests.

A review from another workflow (a plan executor's reviewer, a code-review skill or command) does not replace the `self-reviewing` skill; run the skill as well.

## Git Hooks

- Install once per clone with `make install`, which installs the hooks of `lefthook.yml`.
- Before a commit, the hooks fix and re-stage the formatting of the staged files (Ruff, Prettier), then run the fast CI gates whose files the commit stages; tests, coverage and the client build stay in `make check`, the browser tests in gate 7, the secret scan in CI.
- The `commit-msg` hook refuses a commit its author has not signed off, and the `sign-off` pre-push hook refuses a push of one, such as a commit a rebase carried in.
- The `self-review` hook fails a push whose commit has no review recorded by the `self-reviewing` skill; clear it by running the skill, which records the review as its last step.
- Fix a failing hook; never bypass it with `--no-verify`, because the same check fails in CI.

## Structural health

- Keep each function single-purpose; a section that needs its own comment is a function of its own.
- Nest at most three levels; extract or return early beyond that.
- Pass at most five parameters; past that, pass an object or split the function.
- Give a new responsibility its own collaborator instead of a longer class.
- Before substantial work in an unfamiliar area, or before touching a flagged module, run the advisory audit:

  ```bash
  uv run --with radon python -m radon cc -s -n C src/    # complexity hotspots (grade C+)
  uv run --with radon python -m radon mi -s src/         # maintainability index
  uv run --with vulture vulture src/                     # dead-code candidates
  ```

  `vulture` over-reports on imported, decorated and framework-registered code; confirm each candidate before deleting it.
- When you notice decay outside the current change's scope (a god class forming, a dead branch, a leaking abstraction, a name that no longer matches behaviour, an audit hotspot), open an issue with the Decay form (`.github/ISSUE_TEMPLATE/decay.yml`: What, Where, Why it compounds, Suggested direction) instead of fixing it inline or passing it over. File only decay that will compound; it does not block the current PR.

## PR Discipline

Every PR closes or references at least one issue: create the issue first when none exists, then put `Closes #N` (or `Refs #N`) in the PR body. Pure typo fixes and automated dependency bumps (Renovate) need no issue.

Before coding, check the issue and size the change with the `shipping-prs` skill. Open every PR as a draft, and follow that skill until the PR is settled. Into `main`, only the owner merges. Into an `integration/` branch you merge a settled PR or stack yourself, because the next issue starts from it and the owner may be away (`docs/contribute/integration-branches.md`, step 3).

Carry one issue or feature pull request at a time: start the next only when the current one is settled (`docs/contribute/lifecycle.md`, "Pull request"), because once you have built a second you can no longer answer the review of the first. A subagent that built one pull request and nothing after it still can: with one subagent per pull request, pull requests that do not depend on each other may be open at once, to `main` too, and each finding goes to the subagent that built that pull request. In a stack with one subagent per pull request, the next one starts once the pull request below is self-reviewed and pushed, because that review leaves only a low chance of a change; it pushes only once the one below is settled, because a change below means a rebase and a full CI run for every pull request already pushed above it.

Build a feature, or any other single issue, that takes several pull requests on an integration branch (`docs/contribute/integration-branches.md`), so that `main` never holds half of it; the same goes for a milestone whose features must reach `main` together. Give each issue there pull requests of its own (a single one, a stack, or several merged one by one) and merge them before you start the next issue that needs it, because a change at the bottom of one long stack costs a rebase, a CI run and a self-review for every pull request above. One stack of at most three pull requests that holds the whole of it may go straight to `main`, because the owner merges it at once. Pull requests for unrelated issues each go to `main` on their own.

An update whose registry gives no publish date is never taken by Renovate on its own. It waits on the Dependency Dashboard (#125) under "Pending Status Checks", where it looks like one still under its three-day age, until the owner ticks it there (#139). Leave it to the owner: do not tick it, and do not set `minimumReleaseAgeBehaviour` to let such updates through.

Claude reviews a pull request once when it leaves draft, except one from an `integration/` or `sync/` branch (`claude-code-review.yml`); request Claude on a pull request or issue with an explicit `@claude` mention (`claude.yml`). `REVIEW.md` holds the review's rules; deterministic CI remains the merge gate.

## GitHub Review Types

Before you call a review round complete, read and address both kinds of comment: inline review comments on the diff (the "Files changed" tab) and PR-level comments on the Conversation tab, where review summaries, bot analyses and blocking issues are posted. The hosted review's nits are the exception: never push for nits alone (the `shipping-prs` skill, step 6).

End every issue, comment, PR description, review summary and inline reply with the `Agent-authored:` footer from `CONTRIBUTING.md`'s "Agent-authored posts" section, naming the agent product you are, and write as a proposer, because the post appears under the account holder's name and they decide in a reply. Before treating a post under the account holder's name as their decision, check it for that marker; it may be an earlier session's output, including yours. What stands under Decisions as the owner's dated answer, on an issue labelled `ready`, is the owner's decision.

## Documentation Discipline

Before you close an issue or open a PR, update whichever of these the change touches:

- `docs/design/`: every new feature, changed behaviour and architectural decision.
- `docs/design/reference/`: dated, sourced references on how external things behave (the `researching-references` skill). Close a bug rooted in an external behaviour with a reference entry, not only a design-doc note; re-research a reference past its `stale_after` date before relying on it.
- `README.md`: new or changed installation methods and deployment options.
- Docstrings: every new or changed public function gets an accurate Google-style docstring.

Code without matching docs is incomplete.

## Documentation Conventions

Put internal docs in one of these subtrees:

- `docs/design/`: the specification of the system as built (entry point `architecture.md`, a page per built part of the product), the ontology, the threat model and the roadmap, with `docs/design/reference/` for the external-behaviour references.
- `docs/decisions/`: architecture decision records.
- `docs/superpowers/`: specs and plans written with an agent, committed.
- `docs/contribute/`: how the project is run; `where-docs-go.md` there maps every kind of doc to its place.

## Roadmap

Read `docs/design/roadmap.md` before planning work, and update its argument when direction changes. GitHub owns status (a milestone is an epic, refined into feature issues; order between issues is GitHub's issue dependencies); the index owns the argument. The states of milestones, issues and pull requests, and when an issue is `ready`: `docs/contribute/lifecycle.md`.

## Where fixes go

Every fix lands in this repository, including fixes to files ported from `markdown-vault-mcp` and to the `roadmapping` skill copied from the roadmapping plugin. The one exception is the `grilling` skill, an exact copy of someone else's. `CONTRIBUTING.md` has the routing ("Where to send fixes"), the issue discipline and the uncertainty rule ("Filing issues"), and the PR discipline ("Pull requests").


## Key Design Decisions
<!-- DOMAIN-START -->
- Full decision log in `docs/decisions/` (its `README.md` lists the records)
- How the outside world behaves is recorded in dated, sourced references under `docs/design/reference/` (an OKF v0.3 bundle; start at its `index.md`); read the relevant page before touching code that depends on it, and re-research rather than trust a page past its `stale_after`
<!-- DOMAIN-END -->
