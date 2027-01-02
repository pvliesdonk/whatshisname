---
description: "Each OpenSSF Best Practices criterion at passing, silver and gold, and whether and where this project meets it."
kind: reference
---

# OpenSSF criteria map

One row per criterion of the OpenSSF Best Practices badge at the passing,
silver and gold levels, saying whether this project meets it and where.
The criteria's text is in
[the reference page](../design/reference/openssf-best-practices-criteria.md);
which of them the project aims for is decided in the
[foundation design, section 8](../superpowers/specs/2026-12-13-repo-foundation-design.md#8-the-practice-checklist).
The badge is wanted when it is cheap, not at any price; registering waits
for the first release, which two passing criteria need (#222). Until then
the map keeps "we follow the practices" checkable without it.

Checked against `main` on 16 December 2026. A change that meets a
criterion, or stops meeting one, updates its row in the same pull request.

| Verdict | Meaning |
|---|---|
| Met | Met now, at the place named |
| Not yet | Not met yet; built when the milestone or issue the row names needs it |
| Trade-off | Deliberately not met, because following the criterion would leave the project less safe; the argument is in `docs/design/threat-model.md`, Trade-offs |
| N/A | Does not apply to this project, for the reason given; the badge counts N/A as met where the criterion allows it |

"Asks" is the criterion's key word at that level.

## Summary

The project has one maintainer and one operator: it is built for the
maintainer to run for their own group (`GOVERNANCE.md`). The criteria still
apply, but what only a second maintainer, a second operator or a release
would need is built when the milestone that needs it arrives, not before.

The project meets every passing criterion that does not need a release, a
second person or something the software does not do yet. What it does
not meet falls in four groups:

- **No release yet:** version numbers, release notes, signed releases,
  installation and an upgrade path, reproducible builds and the security
  review. All belong to the
  [First release](https://github.com/pvliesdonk/whatshisname/milestone/11)
  milestone.
- **One person:** continuity, a bus factor of two, unassociated
  contributors and review by a second person. All belong to the
  [Shared maintenance](https://github.com/pvliesdonk/whatshisname/milestone/12)
  milestone, and `GOVERNANCE.md` records them as known gaps.
- **Not built yet:** hardening, run-time assertions in the software, and a
  quick start for users. The notebook itself does not exist yet
  ([README](../../README.md), Status).
- **Trade-offs:** TLS inside the server, where common practice would leave
  the project less safe (`docs/design/threat-model.md`, Trade-offs).

## Passing

| Criterion | Asks | Verdict | Where, or why not |
|---|---|---|---|
| `description_good` | MUST | Met | `README.md`, first paragraph |
| `interact` | MUST | Met | `README.md`: Development (obtain), Feedback and contributing |
| `contribution` | MUST | Met | `CONTRIBUTING.md`, Pull requests |
| `contribution_requirements` | SHOULD | Met | `CONTRIBUTING.md`, What a contribution needs to be accepted |
| `floss_license` | MUST | Met | MIT, `LICENSE` |
| `floss_license_osi` | SUGGESTED | Met | MIT is OSI-approved |
| `license_location` | MUST | Met | `LICENSE` at the repository root |
| `documentation_basics` | MUST | Met | `README.md`; `docs/design/architecture.md` |
| `documentation_interface` | MUST | Met | `docs/design/architecture.md`, the API's routes; the OpenAPI description at `/api/openapi.json` |
| `sites_https` | MUST | Met | The project's only site is its GitHub repository, served over HTTPS |
| `discussion` | MUST | Met | GitHub issues and pull requests |
| `english` | SHOULD | Met | All documentation, issues and reviews are in English |
| `maintained` | MUST | Met | Commits and issue activity on `main` |
| `repo_public` | MUST | Met | <https://github.com/pvliesdonk/whatshisname> |
| `repo_track` | MUST | Met | git history |
| `repo_interim` | MUST | Met | Every change lands through a pull request (`docs/contribute/repository-protection.md`) |
| `repo_distributed` | SUGGESTED | Met | git |
| `version_unique` | MUST | Not yet | Nothing is released; First release milestone |
| `version_semver` | SUGGESTED | Not yet | No versioning scheme is stated yet; First release milestone |
| `version_tags` | SUGGESTED | Not yet | No release to tag; First release milestone |
| `release_notes` | MUST | Not yet | No release; First release milestone |
| `release_notes_vulns` | MUST | N/A | No release notes and no publicly known vulnerability yet, the case the criterion names for N/A |
| `report_process` | MUST | Met | Issue forms, `.github/ISSUE_TEMPLATE/`; `CONTRIBUTING.md`, Filing issues |
| `report_tracker` | SHOULD | Met | GitHub issues |
| `report_responses` | MUST | Met | Bug reports come in as GitHub issues, which the maintainer triages (`GOVERNANCE.md`, Roles); re-check the 2–12 month window before an application |
| `enhancement_responses` | SHOULD | Met | As `report_responses` |
| `report_archive` | MUST | Met | GitHub issues, open and closed, searchable |
| `vulnerability_report_process` | MUST | Met | `SECURITY.md` |
| `vulnerability_report_private` | MUST | Met | `SECURITY.md`: GitHub private vulnerability reporting, enabled on the repository |
| `vulnerability_report_response` | MUST | N/A | No vulnerability report received in the last six months; target: 7 days (`SECURITY.md`) |
| `build` | MUST | Met | `make check` builds the client (`make build-client`); the server installs with `uv` |
| `build_common_tools` | SUGGESTED | Met | Make, uv, npm, Vite |
| `build_floss_tools` | SHOULD | Met | Every build tool is FLOSS |
| `test` | MUST | Met | pytest and Vitest suites, run by `make test`; `CONTRIBUTING.md`, Tests |
| `test_invocation` | SHOULD | Met | `uv run pytest`; `npm test` in `client/`; `make test` runs both |
| `test_most` | SUGGESTED | Met | Coverage floors of 90 % of statements and 80 % of branches on both sides (`make coverage`) |
| `test_continuous_integration` | SUGGESTED | Met | `.github/workflows/ci.yml` on every pull request and push to `main` |
| `test_policy` | MUST | Met | `CONTRIBUTING.md`, Tests |
| `tests_are_added` | MUST | Met | CI fails a pull request whose changed lines are under 90 % covered (`make coverage`) |
| `tests_documented_added` | SUGGESTED | Met | `CONTRIBUTING.md`, Tests; `AGENTS.md`, Hard PR Acceptance Gates |
| `warnings` | MUST | Met | Ruff, mypy, ESLint, `svelte-check`, stylelint (`CONTRIBUTING.md`, Coding standards) |
| `warnings_fixed` | MUST | Met | CI fails on any finding (`eslint --max-warnings=0`, `svelte-check --fail-on-warnings`, `stylelint --max-warnings=0`); a silenced finding carries its reason (`AGENTS.md`, Conventions) |
| `warnings_strict` | SUGGESTED | Met | Ruff with every rule selected; mypy strict (`pyproject.toml`); `typescript-eslint`'s strict type-checked rules (`client/eslint.config.js`) |
| `know_secure_design` | MUST | Met | The maintainer, a security professional certified CISSP, ISSAP, CISM and CSSLP (`GOVERNANCE.md`, Roles); applied in `docs/design/threat-model.md`, Design rules and Trade-offs |
| `know_common_errors` | MUST | Met | As `know_secure_design`; the threats and their counters are in `docs/design/threat-model.md`, Threats |
| `crypto_published` | MUST | N/A | The software implements and calls no cryptography; TLS is the reverse proxy's (`docs/design/threat-model.md`, Trust boundaries) |
| `crypto_call` | SHOULD | N/A | As `crypto_published` |
| `crypto_floss` | MUST | N/A | As `crypto_published` |
| `crypto_keylength` | MUST | N/A | As `crypto_published` |
| `crypto_working` | MUST | N/A | As `crypto_published` |
| `crypto_weaknesses` | SHOULD NOT | N/A | As `crypto_published` |
| `crypto_pfs` | SHOULD | N/A | As `crypto_published` |
| `crypto_password_storage` | MUST | N/A | The software stores no passwords; the reverse proxy authenticates (`docs/design/threat-model.md`) |
| `crypto_random` | MUST | N/A | The software generates no keys or nonces |
| `delivery_mitm` | MUST | Met | Source and dependencies arrive over HTTPS (GitHub, PyPI, npm) |
| `delivery_unsigned` | MUST NOT | Met | Lockfile hashes arrive with the lockfiles over HTTPS; nothing fetches a hash over HTTP |
| `vulnerabilities_fixed_60_days` | MUST | Met | CI's dependency audits fail a change while a dependency has a known vulnerability; a reported one is fixed within the targets of `SECURITY.md` |
| `vulnerabilities_critical_fixed` | SHOULD | Met | `SECURITY.md`, Response targets and scope |
| `no_leaked_credentials` | MUST | Met | CI's secret scan reads every new commit (`.github/workflows/ci.yml`, Secret scan) |
| `static_analysis` | MUST | Met | Ruff's security rules, CodeQL (`.github/workflows/codeql.yml`) and SonarQube on every pull request |
| `static_analysis_common_vulnerabilities` | SUGGESTED | Met | CodeQL for Python, TypeScript and workflows; Ruff's `S` rules |
| `static_analysis_fixed` | MUST | Met | CodeQL reports its findings as code-scanning alerts on each pull request, and one of severity error or of high or critical security severity blocks the merge (`protect-main.json`), and a confirmed vulnerability is fixed within the targets of `SECURITY.md`; Scorecard's alerts there are practice checks, not vulnerabilities |
| `static_analysis_often` | SUGGESTED | Met | Every pull request and every push to `main` |
| `dynamic_analysis` | SUGGESTED | Met | Schemathesis sends every API operation generated input on every pull request (`tests/api/test_generated_requests.py`; `docs/design/testing.md`, Tests generated from the API's description) |
| `dynamic_analysis_unsafe` | SUGGESTED | N/A | Python and TypeScript only; no memory-unsafe language |
| `dynamic_analysis_enable_assertions` | SUGGESTED | Met | The test suites run with assertions enabled |
| `dynamic_analysis_fixed` | MUST | N/A | No dynamic analysis has found a vulnerability |

## Silver

| Criterion | Asks | Verdict | Where, or why not |
|---|---|---|---|
| `achieve_passing` | MUST | Not yet | Passing's release criteria wait for the First release milestone |
| `contribution_requirements` | MUST | Met | `CONTRIBUTING.md`, What a contribution needs to be accepted |
| `dco` | SHOULD | Met | Every commit of a pull request is signed off by its author, checked by the `Sign-off` job (`scripts/check_sign_off.py`, `CONTRIBUTING.md`); a bot's sign-off passes by its name whatever the address, so Renovate's fixed line cannot stop its updates (#138, #213) |
| `governance` | MUST | Met | `GOVERNANCE.md` |
| `code_of_conduct` | MUST | Met | `CODE_OF_CONDUCT.md`, the Contributor Covenant 3.0 |
| `roles_responsibilities` | MUST | Met | `GOVERNANCE.md`, Roles |
| `access_continuity` | MUST | Not yet | One person holds every credential (`GOVERNANCE.md`, Known gaps); Shared maintenance milestone |
| `bus_factor` | SHOULD | Not yet | As `access_continuity` |
| `documentation_roadmap` | MUST | Met | `docs/design/roadmap.md`, with Not on the roadmap |
| `documentation_architecture` | MUST | Met | `docs/design/architecture.md` |
| `documentation_security` | MUST | Met | `docs/design/threat-model.md`, What users can and cannot expect |
| `documentation_quick_start` | MUST | Not yet | `README.md` has an operator's steps (Running the image, The first campaign) and a developer's (Development); whether they meet the criterion is not judged yet |
| `documentation_current` | MUST | Met | `AGENTS.md`, Documentation Discipline: a change updates its docs in the same pull request |
| `documentation_achievements` | MUST | Met | No achievement yet; one would be linked from `README.md` |
| `accessibility_best_practices` | SHOULD | Met | The browser tests hold the page to WCAG 2.2 A and AA with axe (`client/e2e/page.spec.ts`) |
| `internationalization` | SHOULD | Met | Text shown to users comes from a message catalogue (`client/messages/`); only English ships |
| `sites_password_security` | MUST | N/A | The project's sites are on GitHub and store no passwords of the project's |
| `maintenance_or_update` | MUST | Not yet | No release to upgrade from; First release milestone |
| `report_tracker` | MUST | Met | GitHub issues |
| `vulnerability_report_credit` | MUST | N/A | No vulnerability resolved in the last 12 months; credit is promised in `SECURITY.md`, Disclosure and credit |
| `vulnerability_response_process` | MUST | Met | `SECURITY.md`: response targets, where a fix lands, disclosure and credit |
| `coding_standards` | MUST | Met | `CONTRIBUTING.md`, Coding standards |
| `coding_standards_enforced` | MUST | Met | CI's lint and type jobs (`.github/workflows/ci.yml`) |
| `build_standard_variables` | MUST | N/A | No native binaries |
| `build_preserve_debug` | SHOULD | N/A | No native binaries, so no debugging information to strip |
| `build_non_recursive` | MUST NOT | Met | One `Makefile`; no recursive make |
| `build_repeatable` | MUST | Not yet | Not checked; whether the image builds reproducibly is an unknown of the First release milestone |
| `installation_common` | MUST | Not yet | No end-user installation yet; First release milestone |
| `installation_standard_variables` | MUST | Not yet | As `installation_common` |
| `installation_development_quick` | MUST | Met | `make install`, then `make check` (`README.md`, Development) |
| `external_dependencies` | MUST | Met | `pyproject.toml` and `uv.lock`; `client/package.json` and `client/package-lock.json` |
| `dependency_monitoring` | MUST | Met | CI's dependency audits on both sides; Renovate (`renovate.json5`) |
| `updateable_reused_components` | MUST | Met | No vendored copies; every dependency comes from a lockfile that Renovate updates |
| `interfaces_current` | SHOULD | Met | Renovate keeps dependencies current; Ruff's `UP` rules flag outdated Python idioms |
| `automated_integration_testing` | MUST | Met | `.github/workflows/ci.yml` on every pull request and push to `main`, reporting per job |
| `regression_tests_added50` | MUST | Met | `CONTRIBUTING.md`, Tests: a bug fix adds a regression test; re-check the six-month window before an application |
| `test_statement_coverage80` | MUST | Met | 90 % statement floor on both sides (`make coverage`) |
| `test_policy_mandated` | MUST | Met | `CONTRIBUTING.md`, Tests |
| `tests_documented_added` | MUST | Met | `CONTRIBUTING.md`, Tests |
| `warnings_strict` | MUST | Met | As at passing |
| `implement_secure_design` | MUST | Met | `docs/design/threat-model.md`, Design rules |
| `crypto_weaknesses` | MUST NOT | N/A | As `crypto_published` at passing |
| `crypto_algorithm_agility` | SHOULD | N/A | As `crypto_published` at passing |
| `crypto_credential_agility` | MUST | N/A | The software processes no credentials or keys yet |
| `crypto_used_network` | SHOULD | Trade-off | TLS ends at the operator's reverse proxy, and the server's port is not published past it; a TLS stack maintained inside the app would be the weaker choice |
| `crypto_tls12` | SHOULD | N/A | The software does not use TLS itself |
| `crypto_certificate_verification` | MUST | N/A | As `crypto_tls12` |
| `crypto_verification_private` | MUST | N/A | As `crypto_tls12` |
| `signed_releases` | MUST | Not yet | No release; First release milestone |
| `version_tags_signed` | SUGGESTED | Not yet | As `signed_releases` |
| `input_validation` | MUST | Met | Every API input is parsed by a schema and refused if invalid (`docs/design/threat-model.md`, Design rules) |
| `hardening` | SHOULD | Not yet | No hardening mechanisms (security headers and the like) yet |
| `assurance_case` | MUST | Met | `docs/design/threat-model.md`: threat model, trust boundaries, design rules, threats and their counters; it grows with each milestone |
| `static_analysis_common_vulnerabilities` | MUST | Met | As at passing |
| `dynamic_analysis_unsafe` | MUST | N/A | No memory-unsafe language |

## Gold

| Criterion | Asks | Verdict | Where, or why not |
|---|---|---|---|
| `achieve_silver` | MUST | Not yet | Silver is not met |
| `bus_factor` | MUST | Not yet | As at silver; Shared maintenance milestone |
| `contributors_unassociated` | MUST | Not yet | One contributor; Shared maintenance milestone |
| `copyright_per_file` | MUST | Met | A header in each source file whose format has comments, except Markdown (`AGENTS.md`, Conventions); `REUSE.toml` for Markdown, the files without comments and the plugin-installed `tests/support/size_guard.py`; `make licences` (`reuse lint`) checks every tracked file in CI. Met only if `REUSE.toml` counts as the statement "in each source file" for those |
| `license_per_file` | MUST | Met | As `copyright_per_file` |
| `repo_distributed` | MUST | Met | git |
| `small_tasks` | MUST | Not yet | The `good first issue` label exists (`.github/labels.toml`); no issue carries it yet |
| `require_2FA` | MUST | Not yet | Not required by the project; it needs an organization setting, and the repository belongs to a personal account |
| `secure_2FA` | SHOULD | Not yet | As `require_2FA` |
| `code_review_standards` | MUST | Met | `REVIEW.md`; the `self-reviewing` skill |
| `two_person_review` | MUST | Not yet | No second person; zero required approvals by decision (`GOVERNANCE.md`); Shared maintenance milestone |
| `build_reproducible` | MUST | Not yet | As `build_repeatable` at silver |
| `test_invocation` | MUST | Met | As at passing |
| `test_continuous_integration` | MUST | Met | As at passing |
| `test_statement_coverage90` | MUST | Met | 90 % statement floor on both sides (`make coverage`) |
| `test_branch_coverage80` | MUST | Met | 80 % branch floor on both sides (`make coverage`) |
| `crypto_used_network` | MUST | Trade-off | As at silver. The gold wording requires secure protocols for all network communication, which rules out the plain-HTTP hop behind a TLS-terminating proxy that FastAPI's deployment guidance describes; gold stays out of reach on this criterion until it allows for that |
| `crypto_tls12` | MUST | N/A | As at silver |
| `hardened_site` | MUST | Met | Every project site is on GitHub, which serves HSTS, CSP, `X-Frame-Options` and `X-Content-Type-Options` (observed 16 December 2026; re-check before an application) |
| `security_review` | MUST | Not yet | Scheduled before the first release; who performs it is an unknown of the First release milestone |
| `hardening` | MUST | Not yet | As at silver |
| `dynamic_analysis` | MUST | Met | As at passing |
| `dynamic_analysis_enable_assertions` | SHOULD | Not yet | The software has few run-time assertions yet; domain rules raise on a broken precondition (`docs/design/threat-model.md`, Design rules) |
