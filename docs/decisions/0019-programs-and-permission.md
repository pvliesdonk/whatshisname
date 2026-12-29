# 0019. A program logs in by the OAuth standards and acts as a person, and being a member is checked in one place

- Status: Accepted; the issuer and subject that name the user are their credential ([0022](0022-user-and-credential.md))
- Date: 23 December 2026
- Decided by: the owner, in the conversation that researched issue [#391](https://github.com/pvliesdonk/whatshisname/issues/391): agreeing to Q11 to Q13 on 23 December 2026 ("9 to 17 accepted an 7 as well", [round 2](https://github.com/pvliesdonk/whatshisname/issues/391#issuecomment-7982528238)), and refusing Q20 the same day ("20 is a typical oauth flow that you should not be inventing yourself", [round 3](https://github.com/pvliesdonk/whatshisname/issues/391#issuecomment-7984399114)); then approving the design on 23 December 2026, after [#437](https://github.com/pvliesdonk/whatshisname/pull/437) merged ("Yes", [comment](https://github.com/pvliesdonk/whatshisname/issues/391#issuecomment-7986497948)); recorded by the agent

## Context

Decision [0005](0005-own-login.md) has the notebook log its users in with OpenID Connect and identify them by issuer and subject. A program that is not a browser cannot follow a login page ([#278](https://github.com/pvliesdonk/whatshisname/issues/278)). And a write needs a member in the campaign ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 8), which every write route has to check.

The evidence is in two references, read on 22 December 2026: [access tokens for programs](../design/reference/program-access-tokens.md) and [one check for many routes in FastAPI](../design/reference/fastapi-shared-checks.md). The [API design](../superpowers/specs/2026-12-23-api-design.md), sections 8 and 9, holds the details.

## Options considered

The summaries below are the record writer's, from the design page, the round comments on #391 and the references.

- **Checking a token** (Q12).
  - *Asking the login service on every request.* A withdrawn token stops working at once.
  - *Keeping the answer for a while.* Fewer requests, but a withdrawn token works until the copy expires.
- **Which user a token names** (Q20).
  - *Its issuer and subject*, as OpenID Connect Core §5.7 has it and as the web login does.
  - *A rule of the notebook's own*, that somebody logs in with a browser first. The agent proposed it and the owner refused it.
- **Where membership is checked** (Q11).
  - *One dependency on the router of every campaign route.*
  - *A check in each route.* A forgotten one would go unnoticed.

## Decision

- **A program follows the OAuth 2.0 standards**, with the login service as the authorization server. The notebook adds no step or rule of its own; the design page names the standard each part follows. The notebook issues no tokens.
- **A program acts as a person, with that person's permissions.** The token's issuer and subject name the user. A token without a person, or not meant for the notebook, is refused.
- **The login service is asked about the token on every request.**
- **With a bearer token only the token counts**, and the check against forged requests is skipped for it. The cookie is then not looked at.
- **Being a member is checked in one place**, a dependency that every campaign route has, behind the login check that stays in front of everything. A test fails when a write route lacks it.

## Consequences

The reasoning below is the record writer's.

- **A program depends on the login service for every request**, and gets 503 when that does not answer. Users of the page do not notice.
- **The operator registers each program** with the login service.
- **The threat model grows** when #278 is built: a refresh token that counts as active at Authelia, and made-up tokens that make the server ask the login service.
- **The model of who may do what stays postponed** ([#328](https://github.com/pvliesdonk/whatshisname/issues/328)). The one check is where it would go.
- **Not yet observed:** that Authelia gives a program and the web login the same subject for one person. A test login settles it when #278 is built.
- **Revisit** if asking on every request is too slow for a program in use.
