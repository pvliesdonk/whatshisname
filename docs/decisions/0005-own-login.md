# 0005. The notebook logs its users in itself, with OpenID Connect

- Status: Accepted; that a user is identified by issuer and subject is refined by [0022](0022-user-and-credential.md)
- Reworded: 20 December 2026, in the ontology's terms ([`ontology.md`](../design/ontology.md)): "person" and "people" for those who log in became user and users, and a bare "session" the login session. Proposed in [#325](https://github.com/pvliesdonk/rpg-tracker/pull/325), which closes #319 without naming this record; the owner's merge of it is the approval. The decision is unchanged
- Date: 19 December 2026
- Decided by: the owner, on 19 December 2026, in refining A login of its own ([#275](https://github.com/pvliesdonk/rpg-tracker/issues/275), [#280](https://github.com/pvliesdonk/rpg-tracker/issues/280)); recorded by the agent

## Context

The product spec (`docs/superpowers/specs/2026-12-12-party-notebook-design.md`, section 10, provisional) puts the app behind Traefik forward-auth, trusting the username the proxy passes in a header, with `header` as the default mode; "OIDC is not in v1, but the interface must let it be added later". Running at home built exactly that (`docs/design/login.md`).

The options paper for #267 (`docs/superpowers/specs/2026-12-18-web-api-auth-options.md`) compared four designs against current practice. RFC 10017 §7.1 gives a same-domain browser app OpenID Connect for login and then a server-side login session of its own; under forward-auth the login session is the login service's cookie on the parent domain, which the app cannot shape or end.

The owner, 19 December 2026: "What we wanted is a standards compliant best practices approach", and "Previous design is: API hijacks on a cookie set by a proprietary solution. This design is: API does oauth."

## Options considered

As in the options paper, section 2; the summaries below are the record writer's.

- **A. Forward-auth for everything, hardened.** A few dozen lines; the cookie and its lifetime stay the login service's.
- **B. The server as backend-for-frontend.** A confidential OpenID Connect client (code flow with PKCE) and a login session of its own behind a `__Host-` cookie.
- **C. The page as a public OpenID Connect client, the server as resource server.** Tokens in the browser, which RFC 10017 does not recommend for personal data.
- **D. A SvelteKit server as the backend-for-frontend.** A second runtime for no gain over B.

## Decision

B. The server logs its users in with OpenID Connect against any provider that follows it (Authelia documented and tried), and keeps its own login session. This replaces the spec's default of trusting the proxy's header. Settled with it (`stated`, by the owner's agreement to the agent's proposals on #280):

- A user is identified by the provider's issuer and subject, never by username. The name shown is the `name` claim, else `preferred_username`.
- Nothing about a user is stored. Login sessions live in the server's memory, and are documented as temporary: the owner, "I want the actual (domain) data to lead it's design, not a security feature".
- Every login session has an idle and an absolute timeout, both operator settings.
- The login session cookie follows RFC 10017 §6.1.3.2: `Secure`, `HttpOnly`, `SameSite=Strict` unless the return from the login service proves it cannot survive (then `Lax`, with the reason recorded), `Path=/`, no `Domain`.
- The proxy-header login stays selectable until #283 removes it, the last feature of the milestone.

## Consequences

- The proxy no longer gates the notebook: forward-auth comes off its route, and the server alone decides who is logged in (threat model, boundary 1).
- The server holds a client secret, and login sessions in memory: a restart logs everyone out. Accepted while nothing is stored; the domain's first stored record of a user decides where a lasting login session would live.
- The login session cookie covers the whole host, so the notebook should be the only application on its host (`docs/design/reference/browser-app-oauth-practice.md`, Cookie mechanics).
- A login session kept in a cookie needs a defence against forged requests from other sites: #281.
- The page still goes through the login service's portal on another host to log in, so whether a phone's home-screen app keeps the login stays open until #284.
- The spec's section 10 `header` default and its non-goal "OIDC login inside the app" are overtaken; the spec stays the plan for what is not built.
