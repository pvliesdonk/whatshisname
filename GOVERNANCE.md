# Governance

Whatshisname is a single-maintainer project with a single operator: it is
built for the maintainer to run for their own group. The best practices
still apply, but what only a second maintainer or a second operator would
need is built when one arrives, not before (the Shared maintenance and
First release milestones in `docs/design/roadmap.md`). This page says who
decides, how, and what changes when a second maintainer joins.

## Roles

- **Maintainer**: [@pvliesdonk](https://github.com/pvliesdonk), the
  repository owner and its only admin. The maintainer sets direction
  (`docs/design/roadmap.md`), triages issues, reviews and merges pull
  requests, handles security reports (`SECURITY.md`) and enforces the code
  of conduct (`CODE_OF_CONDUCT.md`). The maintainer is a security
  professional, certified CISSP, ISSAP, CISM and
  CSSLP, and designs the
  project's security (`docs/design/threat-model.md`).
- **Contributor**: anyone who files an issue or opens a pull request, under
  `CONTRIBUTING.md`.
- **Agents**: coding agents work under the maintainer's account. What they
  post is a proposal, marked with the `Agent-authored:` footer
  (`CONTRIBUTING.md`, "Agent-authored posts"); it becomes a decision only
  when the maintainer adopts it in a reply. What an agent records under
  Decisions as the owner's dated answer, on an issue labelled `ready`, is the
  maintainer's answer, given to the agent directly.

## Decisions

The maintainer decides. A decision is recorded where it applies:

- direction and the order of work: `docs/design/roadmap.md`, the
  milestones, and the issues' dependencies on GitHub;
- architecture: an architecture decision record in `docs/decisions/`;
- how the system behaves: `docs/design/`, entered at `architecture.md`,
  which every change conforms to or changes in the same pull request;
- anything else: a reply on the issue or pull request concerned.

Disagreement goes on the issue or pull request, where the maintainer
answers it. A decision can be revisited the same way, by a new issue that
names what has changed.

## Review and merging

Every change reaches `main` through a pull request with a green
`CI Success` check. It is squash-merged, except an integration branch's
final pull request, which takes a merge commit
(`docs/contribute/repository-protection.md`). The ruleset requires no
approving review, because there is no second person to give one; the
maintainer merges. The one exception is Renovate's non-major dependency
updates, which merge themselves once CI passes (`renovate.json5`). The
maintainer alone merges every other pull request into `main`. An agent marks
its own pull request ready for review once it is finished
(`docs/contribute/lifecycle.md`), and merges it into an integration branch
itself once it is settled (`docs/contribute/integration-branches.md`); that
work reaches `main` only when the maintainer merges the branch's final pull
request.

## Known gaps

- **One maintainer.** There is no second maintainer and no second reviewer,
  so the project has no continuity if the maintainer becomes unavailable,
  and no change gets a human review independent of its author.
- **Access.** Only the maintainer holds admin access and the release and
  protection credentials.

## Adding a maintainer

A contributor with a record of accepted pull requests can be invited by the
maintainer. When a second maintainer joins, in the same pull request:

- list them under Roles here;
- raise the required approvals in `.github/rulesets/protect-main.json` from
  zero to one, so that every human change gets a review from someone other
  than its author, and decide how Renovate's auto-merge keeps working,
  since a required approval holds it
  (`docs/contribute/repository-protection.md`);
- update Known gaps.
