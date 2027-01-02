---
type: Reference
title: "Authelia 4.39: its forward-auth answers, session cookie and OpenID Connect provider"
description: What Authelia 4.39 answers a forward-auth request it refuses, how its session cookie is scoped and expires (including whether forward-auth checks count as activity), and what its OpenID Connect provider offers a browser app or other client.
subject_version: "Authelia v4.39.28"
valid_for: "Authelia 4.39.x"
generated:
  by: process:researching-references
  at: 2026-12-18T22:00:00+00:00
stale_after: 2027-06-18T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-18T22:30:00+00:00
  - by: process:researching-references
    at: 2026-12-19T12:00:00+00:00
status: stable
sources:
  - id: au-releases
    title: Authelia GitHub releases and tags
    resource: https://github.com/authelia/authelia/releases
    accessed: 2026-12-18
  - id: au-session-doc
    title: Authelia v4.39.28 docs, Session configuration
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/configuration/session/introduction.md
    accessed: 2026-12-18
  - id: au-session-schema
    title: Authelia v4.39.28 source, session schema defaults (L30-33, L83-91)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/configuration/schema/session.go#L83-L91
    accessed: 2026-12-18
  - id: au-session-src
    title: Authelia v4.39.28 source, session provider config (L41-63)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/session/provider_config.go#L41-L63
    accessed: 2026-12-18
  - id: fh-session
    title: fasthttp/session v2.5.9 (pinned by Authelia v4.39.28), Save (session.go L189-214) and cookie set (cookie.go L17-40)
    resource: https://github.com/fasthttp/session/blob/v2.5.9/session.go#L189-L214
    accessed: 2026-12-18
  - id: au-authz-authn
    title: Authelia v4.39.28 source, authz authn strategies (cookie L99-154, validate L475-508, inactivity L510-520)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/handlers/handler_authz_authn.go#L475-L520
    accessed: 2026-12-18
  - id: au-user-session
    title: Authelia v4.39.28 source, user_session.go and handler_firstfactor_password.go L127-130
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/session/user_session.go
    accessed: 2026-12-18
  - id: au-authz-util
    title: Authelia v4.39.28 source, getAuthzRedirectStatusCode (L62-73)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/handlers/handler_authz_util.go#L62-L73
    accessed: 2026-12-18
  - id: au-ctx
    title: Authelia v4.39.28 source, authelia_context.go (session provider L314-349, IsXHR L620-626, AcceptsMIME L629-640, redirects L644-675)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/middlewares/authelia_context.go#L620-L675
    accessed: 2026-12-18
  - id: au-authz
    title: Authelia v4.39.28 source, handler_authz.go (rd and rm, L292-296)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/handlers/handler_authz.go#L292-L296
    accessed: 2026-12-18
  - id: au-proxy-doc
    title: Authelia v4.39.28 docs, Proxy Integration, Response Statuses
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/proxies/introduction.md
    accessed: 2026-12-18
  - id: au-authz-doc
    title: Authelia v4.39.28 docs, Server Authz Endpoints
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/configuration/miscellaneous/server-endpoints-authz.md
    accessed: 2026-12-18
  - id: au-authz-guide
    title: Authelia v4.39.28 docs, Proxy Authorization guide
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/reference/guides/proxy-authorization.md
    accessed: 2026-12-18
  - id: au-bearer-doc
    title: Authelia v4.39.28 docs, OAuth 2.0 Bearer Token Usage
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/oauth-2.0-bearer-token-usage.md
    accessed: 2026-12-18
  - id: au-oidc-provider-doc
    title: Authelia v4.39.28 docs, OpenID Connect 1.0 Provider
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/configuration/identity-providers/openid-connect/provider.md
    accessed: 2026-12-18
  - id: au-oidc-clients-doc
    title: Authelia v4.39.28 docs, OpenID Connect 1.0 Clients
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/configuration/identity-providers/openid-connect/clients.md
    accessed: 2026-12-18
  - id: au-oidc-intro
    title: Authelia v4.39.28 docs, OpenID Connect 1.0 Integration introduction
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/introduction.md
    accessed: 2026-12-18
  - id: au-oidc-claims
    title: Authelia v4.39.28 docs, OpenID Connect 1.0 Claims
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/openid-connect-1.0-claims.md
    accessed: 2026-12-18
  - id: au-oidc-faq
    title: Authelia v4.39.28 docs, OpenID Connect 1.0 FAQ
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/frequently-asked-questions.md
    accessed: 2026-12-18
  - id: au-oidc-faq-site
    title: Authelia documentation site, OpenID Connect 1.0 FAQ (last updated September 2026, no version stated)
    resource: https://www.authelia.com/integration/openid-connect/frequently-asked-questions/
    accessed: 2026-12-19
  - id: au-oidc-clients-site
    title: Authelia documentation site, OpenID Connect 1.0 Clients (last updated September 2026, no version stated)
    resource: https://www.authelia.com/configuration/identity-providers/openid-connect/clients/
    accessed: 2026-12-19
  - id: au-oidc-roadmap
    title: Authelia v4.39.28 docs, roadmap, OpenID Connect 1.0 Provider
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/roadmap/active/openid-connect-1.0-provider.md
    accessed: 2026-12-18
  - id: au-oidc-schema
    title: Authelia v4.39.28 source, OIDC default lifespans (L255-260)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/configuration/schema/identity_providers.go#L255-L260
    accessed: 2026-12-18
  - id: au-oidc-validator
    title: Authelia v4.39.28 source, OIDC client validator (grant types L1236-1273, redirect URIs L1275-1300)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/configuration/validator/identity_providers.go#L1236-L1300
    accessed: 2026-12-18
  - id: au-opaque-src
    title: Authelia v4.39.28 source, oidc/store.go L76-91, model/user_opaque_identifier.go L13-27, storage/const.go L21
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/oidc/store.go#L76-L91
    accessed: 2026-12-18
  - id: au-cli-identifiers
    title: Authelia v4.39.28 docs, CLI storage user identifiers export and import
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/reference/cli/authelia/authelia_storage_user_identifiers_export.md
    accessed: 2026-12-18
  - id: au-export-src
    title: Authelia v4.39.28 source, commands/storage_run.go (runStorageUserIdentifiersExport, L1970) and model/user_opaque_identifier.go
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/commands/storage_run.go#L1970
    accessed: 2026-12-24
  - id: au-oidc-authz-src
    title: Authelia v4.39.28 source, handler_oauth2_authorization.go L106-130 and _consent_core.go L25-60, L88-117
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/handlers/handler_oauth2_authorization.go#L106-L130
    accessed: 2026-12-18
  - id: au-server-handlers
    title: Authelia v4.39.28 source, server/handlers.go (OIDC routes and CORS, L397-530)
    resource: https://github.com/authelia/authelia/blob/v4.39.28/internal/server/handlers.go#L397-L530
    accessed: 2026-12-18
  - id: o2-refresh
    title: authelia/oauth2-provider v0.3.2 (pinned by Authelia v4.39.28), flow_refresh.go (L41-171, L254-279)
    resource: https://github.com/authelia/oauth2-provider/blob/v0.3.2/handler/oauth2/flow_refresh.go
    accessed: 2026-12-18
  - id: o2-introspect
    title: authelia/oauth2-provider v0.3.2, introspection_request_handler.go (L183-235)
    resource: https://github.com/authelia/oauth2-provider/blob/v0.3.2/introspection_request_handler.go#L183-L235
    accessed: 2026-12-18
  - id: au-guide-dashy
    title: Authelia v4.39.28 docs, Dashy integration guide
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/clients/dashy/index.md
    accessed: 2026-12-18
  - id: au-guide-uptime-kuma
    title: Authelia v4.39.28 docs, Uptime Kuma integration guide
    resource: https://github.com/authelia/authelia/blob/v4.39.28/docs/content/integration/openid-connect/clients/uptime-kuma/index.md
    accessed: 2026-12-18
  - id: rfc6265
    title: RFC 6265, HTTP State Management Mechanism, §4.1.2.3 The Domain Attribute
    resource: https://www.rfc-editor.org/rfc/rfc6265#section-4.1.2.3
    accessed: 2026-12-18
---

# Authelia 4.39: its forward-auth answers, session cookie and OpenID Connect provider

How Authelia 4.39 behaves as the login service behind a proxy's forward-auth
and as an OpenID Connect provider, read from its documentation and source at
the v4.39.28 tag. The headers the proxy copies onto the forwarded request are
in [Traefik's ForwardAuth middleware](traefik-forward-auth.md); this page
covers what Authelia itself answers and keeps. Claims marked "observed by an
earlier pass" come from an unpublished draft of 18 December 2026 and were not
re-run here.

## Scope

- Covers: the release line; the forward-auth (`/api/authz/forward-auth`) answers to an unauthenticated request; its authentication strategies (cookie, `Authorization` header); the session cookie's scope, lifetime and inactivity accounting; the OpenID Connect provider's flows, client types, tokens, claims, endpoints and CORS; how forward-auth and the provider share a session.
- Does not cover: the `ExtAuthz`, `AuthRequest` and `Legacy` implementations beyond their names; second-factor methods; Redis or database configuration; Authelia's own REST API; browser behaviour (`fetch`, `EventSource`, cookies on home-screen apps).
- Depended on by: research issue #267 (how the notebook authenticates behind Authelia); `docs/design/login.md`; the README, The first campaign. The labels and access rules of the README's example are in [Authelia as the login behind Traefik's ForwardAuth](authelia-forward-auth.md).

## Claims

### Release line

- The newest release is v4.39.28, published 17 September 2026; no 4.40 or 5.0 release or tag exists as of 18 December 2026. [source: au-releases]
- The provider roadmap marks Beta 7 complete in v4.39.0 and Beta 8 in progress for v4.40.0, each announced as carrying breaking changes. [source: au-oidc-roadmap] (Beta 7, Beta 8)

### What Authelia answers an unauthenticated request

- Authelia answers 401 when the request is an XHR (`X-Requested-With: XMLHttpRequest`, case-insensitive) or its `Accept` does not accept `text/html`; otherwise 302 for `GET`, `HEAD`, `OPTIONS` or an empty method, and 303 for any other method. [source: au-authz-util] [source: au-ctx]
- `Accept: */*` counts as accepting `text/html` only when it is the first entry; a missing `Accept` header gets 401. [source: au-ctx] (AcceptsMIME)
- The 401 carries the same `Location` header as the redirect, and a body with a link to it. [source: au-ctx] (SpecialRedirect, setSpecialRedirect)
- The portal address carries the original URL as `rd` and the method as `rm`. [source: au-authz]
- The documentation states the XHR rule, 302 for `GET` and `OPTIONS`, 303 otherwise, and 403 for a policy denial; the `Accept` rule and `HEAD` are in the source alone. [source: au-proxy-doc] [source: au-authz-util]
- On the owner's deployment, an unauthenticated `/tracker/api/me` answered 302 (`rd=...&rm=GET`) for `Accept: */*`, `text/html` and a navigation's `Accept`; 401 with the same `Location` for a JSON or `text/event-stream` `Accept`, no `Accept`, or the XHR header, whatever the method; 303 for `POST`, `PUT`, `PATCH`, `DELETE` without a JSON `Accept`; 302 with `rd=wss%3A%2F%2F...` for a WebSocket upgrade. [observed: `curl` without cookies against the deployment's `/tracker/api/me` and `/tracker/api/version`, by an earlier pass on 18 December 2026, not re-run; Authelia version on the host not read]
- Every refusal set a fresh anonymous `authelia_session` cookie with `path=/; HttpOnly; secure; SameSite=Lax` and the deployment's parent domain, expiring one hour after it was set. [observed: same `curl` runs, by an earlier pass on 18 December 2026, not re-run] The source agrees: the cookie strategy saves an anonymous session on every check. [source: au-authz-authn] (L501-505)

### Forward-auth authentication strategies

- The default `forward-auth` endpoint (`/api/authz/forward-auth`, implementation `ForwardAuth`) tries `HeaderAuthorization` and then `CookieSession`; the first strategy whose input is present decides, and a present but invalid input fails at once. [source: au-authz-guide] (Default Endpoints, Authn Strategies) [source: au-authz-doc] (authn_strategies)
- `HeaderAuthorization` reads the `Authorization` header and on failure answers 401 with `WWW-Authenticate`. [source: au-authz-guide] (HeaderAuthorization)
- Its `schemes` default to `Basic` alone; `Bearer` must be added explicitly. [source: au-authz-doc] (schemes) [source: au-bearer-doc] (Authorization Endpoint Configuration)
- `Basic` carries a username and password checked against the authentication backend; caching of the pair is off by default (`scheme_basic_cache_lifespan: 0`). [source: au-authz-doc] (scheme_basic_cache_lifespan) [source: au-authz-authn] (L460-473)
- `Bearer` accepts only access tokens minted by Authelia's own provider (prefix `authelia_at_`) that were granted the `authelia.bearer.authz` scope and an audience matching the requested URL; any other bearer token is refused. [source: au-bearer-doc] (General Protections, Audience and Resource Request)
- A bearer token from the authorization code grant is matched against `access_control` rules as the consenting user at their authentication level; one from `client_credentials` counts as one factor with the subject `oauth2:client:<id>`. [source: au-bearer-doc] (General Protections, Access Control Configuration)
- A client allowed `authelia.bearer.authz` must use PAR and PKCE `S256`, `explicit` consent, an `audience` list, the `code` response type with `form_post` or `form_post.jwt`, only `client_credentials` or `authorization_code` plus `refresh_token`, and no other scope but `offline_access`; it may be public (`none`) or confidential. [source: au-bearer-doc] (Client Restrictions)

### The session cookie

- Defaults: cookie name `authelia_session`, `same_site` `lax`, `expiration` 1 hour, `inactivity` 5 minutes, `remember_me` 30 days (the documentation says "1 month"). [source: au-session-schema] [source: au-session-doc] (Options)
- `inactivity` is "the period of time the user can be inactive for until the session is destroyed"; `expiration` is overridden by `remember_me` when the box is ticked; `remember_me: -1` disables remembering for that cookie domain. [source: au-session-doc] (cookies)
- The cookie is always `Secure` and `HttpOnly`, has `Path=/`, and carries a `Domain` attribute equal to the configured cookie domain. [source: au-session-src] [source: fh-session] (cookie.go L17-40)
- A cookie with a `Domain` attribute is sent to that host and every host under it. [source: rfc6265] (§4.1.2.3)
- Each `session.cookies[]` entry needs a `domain` and an `authelia_url`; the domain must equal or be a suffix of the `authelia_url` host, must contain a dot, must not be a public suffix, and Authelia denies requests for domains no entry covers. [source: au-session-doc] (cookies, domain, authelia_url)
- The `authelia_url` may carry a path, so the portal can sit under a path of an application's own host. [source: au-session-doc] (authelia_url)
- Authelia picks the cookie entry for a request from the target URL's host. [source: au-ctx] (GetSessionProviderByTargetURI)
- So a session confined to one host needs that host (or a host under it) as the cookie domain and the portal reachable on it; with the portal on a sibling host the cookie must sit on the shared parent domain and reaches every sibling. Read from the two rules above, not stated in the documentation. [source: au-session-doc] [source: rfc6265]

### Inactivity and forward-auth checks

- Every forward-auth check that the cookie strategy decides, for a session without "remember me", sets the session's `LastActivity` to now and saves the session. [source: au-authz-authn] (handleAuthnCookieValidate, L501-505)
- The same check first destroys the session when `LastActivity + inactivity` lies in the past, unless the session is anonymous, remembered, or `inactivity` is 0. [source: au-authz-authn] (L485-489, L510-520)
- So any forward-auth check of a logged-in, non-remembered user counts as activity, including a script's background request; a session expires for inactivity only when no request through forward-auth arrives for longer than `inactivity`. Inferred from the two claims above. [source: au-authz-authn]
- A remembered session ("remember me" ticked) is never checked for inactivity and never has `LastActivity` refreshed. [source: au-authz-authn] (L501, L513)
- `LastActivity` is also set when the user completes the first or second factor. [source: au-user-session]
- In the v4.39.28 source, the forward-auth cookie strategy is the only place that compares `LastActivity` with `inactivity`; the OpenID Connect authorization endpoint does not. [source: au-authz-authn] [source: au-oidc-authz-src] (searched `Inactivity` across `internal/`)
- Each session save re-sends the cookie with `Expires` set to now plus the session's expiration and re-stores the session with that time to live, so `expiration` too runs from the last save rather than from login. [source: fh-session] (Save L189-214, cookie.go L27-33) Whether a browser that keeps making requests thus stays logged in indefinitely without "remember me": [unverified] read from code; confirm by polling a forward-auth host with a logged-in cookie past one hour.
- Ticking "remember me" sets the session's expiration to `remember_me`. [source: au-user-session] (handler_firstfactor_password.go L127-130)

### OpenID Connect provider: flows and clients

- Grant types supported: `authorization_code`, `client_credentials`, `implicit` (deprecated), `refresh_token`, and `urn:ietf:params:oauth:grant-type:device_code`; not supported: `password`, token exchange, SAML and JWT bearer grants, CIBA. [source: au-oidc-intro] (Grant Types)
- The device authorization grant (RFC 8628) arrived in v4.39.0, with claims policies, custom scopes and JWE. [source: au-oidc-roadmap] (Beta 7)
- Response types: `code`, the implicit `id_token token`, `id_token`, `token`, and the hybrid `code token`, `code id_token`, `code id_token token`; the documentation recommends `code` alone. [source: au-oidc-intro] (Response Types) [source: au-oidc-clients-doc] (response_types)
- RP-initiated, front-channel and back-channel logout and session management are listed on the roadmap without a completed status. [source: au-oidc-roadmap] (Miscellaneous)
- A client's `grant_types` default to `authorization_code`, `response_types` to `code`, `scopes` to `openid, groups, profile, email`, `authorization_policy` to `two_factor`. [source: au-oidc-clients-doc]
- `authorization_policy` is `one_factor`, `two_factor`, or a named policy whose rules (by subject and network) may also `deny`; it applies only to authorization requests, and `access_control` rules do not apply to OpenID Connect. [source: au-oidc-clients-doc] (authorization_policy) [source: au-oidc-provider-doc] (authorization_policies)
- `public: true` makes a client public; it needs a blank `client_secret`, and its token endpoint authentication method defaults to `none`; the documentation names SPAs and CLI tools as its use. [source: au-oidc-clients-doc] (public, token_endpoint_auth_method)
- Confidential clients authenticate with `client_secret_basic` (default), `client_secret_post`, `client_secret_jwt` or `private_key_jwt`; mutual TLS is not supported. [source: au-oidc-intro] (Client Authentication Method)
- A confidential client's `client_secret` is stored in the configuration as a digest; the example is `$pbkdf2-sha512$310000$...`, the digest of a secret the client itself holds in plain text. These five claims were read on the live site, not in the v4.39.28 docs; re-check against the tagged docs on the next pass. [source: au-oidc-clients-site] (client_secret) [source: au-oidc-faq-site] (How do I generate a client identifier or client secret?)
- A secret written in plain text (with the `$plaintext$` prefix, or not starting with `$`) is still accepted but deprecated. [source: au-oidc-faq-site] (client secret)
- The FAQ's command `authelia crypto hash generate pbkdf2 --variant sha512 --random --random.length 72 --random.charset rfc3986` prints a random secret, for the client, and its digest, for `client_secret`; identifiers and secrets should be longer than 40 characters. [source: au-oidc-faq-site] (How do I generate a client identifier or client secret?)
- With `client_secret_basic` the client must URL-encode its id and secret; since v4.38.0 the generator prints the URL-encoded form when it differs. [source: au-oidc-faq-site] (client_secret_basic)
- A digest cannot serve `client_secret_jwt`, which needs the secret in the clear. [source: au-oidc-faq-site] (client secret)
- A public client may not use `client_credentials` (configuration error); only a public client may use the special redirect URI `urn:ietf:wg:oauth:2.0:oob`. [source: au-oidc-validator]
- Redirect URIs are matched case-sensitively against the registered list and need an `http` or `https` scheme. [source: au-oidc-clients-doc] (redirect_uris)
- `enforce_pkce` defaults to `public_clients_only`; `require_pkce` or `pkce_challenge_method` enforce it per client; `plain` is refused unless `enable_pkce_plain_challenge` is set. [source: au-oidc-provider-doc] (enforce_pkce, enable_pkce_plain_challenge) [source: au-oidc-clients-doc] (require_pkce, pkce_challenge_method)
- `consent_mode` defaults to `auto`, which is `explicit` unless `pre_configured_consent_duration` is set, then `pre-configured`; `implicit` skips consent and is discouraged. [source: au-oidc-clients-doc] (consent_mode)
- `pre_configured_consent_duration` defaults to one week, and a remembered consent applies only to the same subject, client, scopes and audience. [source: au-oidc-clients-doc] (pre_configured_consent_duration)
- Consent is explicit whatever the mode when a refresh token would be issued, when the client asks for a consent or login prompt, for bearer-authz tokens, and in the device flow. [source: au-oidc-faq] (Why does Authelia ask for Consent ...)
- `audience` is the list of audiences a client may request for access tokens; `requested_audience_mode` defaults to `explicit` (the client must request them). ID tokens always carry the client id as audience. [source: au-oidc-clients-doc] (audience, requested_audience_mode)

### Refresh tokens

- By the documentation, a refresh token is issued only when the client exchanges an authorization code, is configured with the `offline_access` scope and the `refresh_token` grant, and the user consented. [source: au-oidc-claims] (offline_access) The source reads as issuing one in the device flow too ([access tokens for programs](program-access-tokens.md)).
- The configuration validator places no public-client restriction on `refresh_token` (it only warns when `offline_access` or the `code` response type is missing), and the refresh handler checks only the client's grant types, so public clients can receive and use refresh tokens. [source: au-oidc-validator] (L1255-1272) [source: o2-refresh] (L46-48)
- Refresh tokens are single-use and rotated: each refresh mints a new refresh token and revokes the previous access and refresh tokens. [source: au-oidc-claims] (offline_access) [source: au-oidc-faq] (Why isn't the Access Token a JSON Web Token?)
- Presenting an already used refresh token revokes the access and refresh tokens of that grant. [source: o2-refresh] (handleRefreshTokenReuse, L254-279)
- Each refresh sets the new refresh token's expiry to now plus the refresh-token lifespan, so a client that refreshes within the lifespan keeps going. [source: o2-refresh] (L164-170)
- Default lifespans: access token 1 hour, ID token 1 hour, refresh token 90 minutes, authorization code 1 minute, device code 10 minutes; named custom lifespans can be set per client and grant. [source: au-oidc-schema] [source: au-oidc-provider-doc] (lifespans)

### Tokens and endpoints

- Access tokens are opaque by default (`access_token_signed_response_alg: none`); any other value makes them RFC 9068 JWTs, which the documentation recommends only where database validation is too costly. [source: au-oidc-clients-doc] (access_token_signed_response_alg) [source: au-oidc-faq] (Why isn't the Access Token a JSON Web Token?)
- Opaque tokens carry the prefixes `authelia_at_` (access), `authelia_rt_` (refresh) and `authelia_ac_` (authorization code). [source: au-bearer-doc] (General Protections)
- JWT access tokens are still introspected against storage unless `enable_jwt_access_token_stateless_introspection` is set, which is discouraged. [source: au-oidc-provider-doc] (enable_jwt_access_token_stateless_introspection)
- Endpoints, under the Authelia root URL (the issuer): discovery `/.well-known/openid-configuration` and `/.well-known/oauth-authorization-server`, JWKS `/jwks.json`, `/api/oidc/authorization`, `/api/oidc/device-authorization`, `/api/oidc/pushed-authorization-request`, `/api/oidc/token`, `/api/oidc/userinfo`, `/api/oidc/introspection`, `/api/oidc/revocation`. [source: au-oidc-intro] (Endpoint Implementations)
- The introspection endpoint accepts a caller that authenticates as a client by its `introspection_endpoint_auth_method` (by the documentation, default `client_secret_basic` for confidential clients and `none` for public ones; the source refuses `none` there, so a public client cannot authenticate, see [access tokens for programs](program-access-tokens.md)) or presents a bearer access token of its own. [source: au-oidc-clients-doc] (introspection_endpoint_auth_method) [source: o2-introspect]
- Discovery and JWKS always answer CORS; the authorization, device-authorization, PAR, token, revocation, introspection and userinfo endpoints answer CORS only when listed in `cors.endpoints`, and any `https` origin is allowed unless `cors.allowed_origins` is set. [source: au-server-handlers] [source: au-oidc-provider-doc] (cors)

### Claims and the subject

- `sub` is a random UUIDv4 per user, created on the user's first authorization and stored in the `user_opaque_identifier` table keyed by service `openid`, sector identifier and username. [source: au-opaque-src] [source: au-oidc-claims] (openid)
- By default every client sees the same `sub` for a user (public subject type); a client with `sector_identifier_uri` gets a pairwise `sub`, and changing that setting changes the `sub` for all its users. [source: au-oidc-clients-doc] (sector_identifier_uri)
- A lost or reset database therefore gives every user a new `sub` on next login, because a missing row is replaced by a fresh random UUID. Inferred from the code path. [source: au-opaque-src] `authelia storage user identifiers export` and `import` back the identifiers up and restore them. [source: au-cli-identifiers]
- The export is a YAML file, `authelia.export.opaque-identifiers.yml` unless `--file` names another, with a list `identifiers` whose entries have `service`, `sector_id`, `username` and `identifier`, the `sub`. It refuses to write over a file that is there, and makes one only its user can read (mode 0600). [source: au-cli-identifiers] [source: au-export-src]
- Authelia names `iss` plus `sub` as the only supported account link; `email` and `preferred_username` have no stability guarantee and should only prefill a new account. [source: au-oidc-faq] (How should I link user accounts ...) [source: au-oidc-claims] (openid)
- The ID token carries `iss`, `sub`, `aud`, `exp`, `iat`, `auth_time`, `nonce`, `amr`, `azp`, `jti` by default; identity claims go to the userinfo endpoint, not the ID token, unless the client requests them with the claims parameter or its `claims_policy` lists them under `id_token`. [source: au-oidc-claims] (Claims, openid) [source: au-oidc-provider-doc] (claims_policies)
- `profile` gives `name` (display name), `preferred_username` (login username) and the other OIDC profile claims; `email` gives `email`, `email_verified` (always true for now) and `alt_emails`; `groups` gives `groups`. [source: au-oidc-claims] (profile, email, groups)

### Forward-auth and the provider together

- The OpenID Connect authorization endpoint reads the same session store forward-auth uses, picking the cookie entry by the request's host; an anonymous session is sent to the portal to log in, and a session at or above the client's required level proceeds to consent without a new login. [source: au-oidc-authz-src] [source: au-ctx] (GetSessionProvider)
- So a user already logged in through forward-auth, whose cookie reaches the Authelia host, signs in to an OpenID Connect client with no password prompt (consent may still be asked). Inferred from the code path; not stated in the documentation. [source: au-oidc-authz-src]
- `prompt=none` with no logged-in session returns `login_required`. [source: au-oidc-authz-src] (L122-128)
- One official guide puts both on one resource: Uptime Kuma gets a `client_credentials` token with `authelia.bearer.authz` and presents it to forward-auth on the monitored host. [source: au-guide-uptime-kuma]
- Authelia's documentation has no guidance on putting forward-auth in front of an OpenID Connect client application or on bypass rules for its callback. [unverified] searched the v4.39.28 `docs/content` tree for forward-auth mentions under `integration/openid-connect` and found only the bearer-token pages; a full-text read of the proxy guides would settle it.

### A browser app as a public client

- The official Dashy guide, tested on v4.39.28, configures a single-page app as a public client: `public: true`, `require_pkce: true`, `pkce_challenge_method: S256`, `grant_types: [authorization_code]`, `response_types: [code]`, `token_endpoint_auth_method: none`, `authorization_policy: two_factor`. [source: au-guide-dashy]

## Not covered

- Whether continuous requests keep a non-remembered session alive past `expiration`, in practice (above).
- Whether a refresh token survives the end of the portal session it was granted in (the refresh handler checks no session; not tested). [unverified]
- The `ExtAuthz`, `AuthRequest` and `Legacy` implementations, and the `HeaderProxyAuthorization` strategies.
- The deployment's own session and provider settings, which were not read.
