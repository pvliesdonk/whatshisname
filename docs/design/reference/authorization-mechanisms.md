---
type: Reference
title: "What the standards, Authelia, FastAPI and Python libraries offer for deciding who may do what"
description: What OpenID Connect and OAuth, Authelia, FastAPI, Starlette, Python authorization libraries and SQLite already provide for deciding who may do what, and what each leaves to the application.
subject_version: "OpenID Connect Core 1.0 errata set 2; RFC 6749, 7643, 7662, 9068, 9396, 9700; Authelia v4.39.28; FastAPI 0.168.4; Starlette 1.11.2; pycasbin 2.8.0, sqlalchemy-adapter 1.9.0, cedarpy 4.12.3, oso 0.27.3, openfga-sdk 0.11.0, cerbos 0.16.1, permit 4.0.1, fastapi_permissions 0.2.7, fastapi-authz 1.0.0, fastapi-casbin-auth 1.5.0; SQLite 3.55.0 under Python 3.15.3"
valid_for: "Authelia 4.39.x, FastAPI 0.168.x, Starlette 1.x, SQLite 3.x and the library versions named"
generated:
  by: process:researching-references
  at: 2026-12-27T09:14:00+01:00
stale_after: 2027-06-27T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-27T09:43:00+01:00
status: stable
sources:
  - id: oidc-core
    title: "OpenID Connect Core 1.0 incorporating errata set 2"
    resource: https://openid.net/specs/openid-connect-core-1_0.html
    accessed: 2026-12-29
  - id: rfc6749
    title: "RFC 6749, The OAuth 2.0 Authorization Framework"
    resource: https://www.rfc-editor.org/rfc/rfc6749.txt
    accessed: 2026-12-27
  - id: rfc7643
    title: "RFC 7643, SCIM: Core Schema"
    resource: https://www.rfc-editor.org/rfc/rfc7643.txt
    accessed: 2026-12-27
  - id: rfc7662
    title: "RFC 7662, OAuth 2.0 Token Introspection"
    resource: https://www.rfc-editor.org/rfc/rfc7662.txt
    accessed: 2026-12-27
  - id: rfc9068
    title: "RFC 9068, JWT Profile for OAuth 2.0 Access Tokens"
    resource: https://www.rfc-editor.org/rfc/rfc9068.txt
    accessed: 2026-12-27
  - id: rfc9396
    title: "RFC 9396, OAuth 2.0 Rich Authorization Requests"
    resource: https://www.rfc-editor.org/rfc/rfc9396.txt
    accessed: 2026-12-27
  - id: rfc9700
    title: "RFC 9700, Best Current Practice for OAuth 2.0 Security"
    resource: https://www.rfc-editor.org/rfc/rfc9700.txt
    accessed: 2026-12-27
  - id: au-docs
    title: "Authelia v4.39.28 documentation, docs/content/ (each claim names the page)"
    resource: https://github.com/authelia/authelia/tree/v4.39.28/docs/content
    accessed: 2026-12-27
  - id: au-src
    title: "Authelia v4.39.28 source, internal/ (each claim names the file)"
    resource: https://github.com/authelia/authelia/tree/v4.39.28/internal
    accessed: 2026-12-27
  - id: o2-answer
    title: "authelia/oauth2-provider v0.3.2, introspection_response_writer.go"
    resource: https://github.com/authelia/oauth2-provider/blob/v0.3.2/introspection_response_writer.go
    accessed: 2026-12-27
  - id: o2-refresh
    title: "authelia/oauth2-provider v0.3.2, handler/openid/flow_refresh_token.go"
    resource: https://github.com/authelia/oauth2-provider/blob/v0.3.2/handler/openid/flow_refresh_token.go
    accessed: 2026-12-27
  - id: fa-scopes-doc
    title: "FastAPI 0.168.4 docs, OAuth2 scopes"
    resource: https://github.com/fastapi/fastapi/blob/0.168.4/docs/en/docs/advanced/security/oauth2-scopes.md
    accessed: 2026-12-27
  - id: fa-nav
    title: "FastAPI 0.168.4 docs, navigation (mkdocs.yml)"
    resource: https://github.com/fastapi/fastapi/blob/0.168.4/docs/en/mkdocs.yml
    accessed: 2026-12-27
  - id: fa-security-src
    title: "FastAPI 0.168.4 source, fastapi/security/"
    resource: https://github.com/fastapi/fastapi/tree/0.168.4/fastapi/security
    accessed: 2026-12-27
  - id: fa-params-src
    title: "FastAPI 0.168.4 source, fastapi/params.py and param_functions.py"
    resource: https://github.com/fastapi/fastapi/blob/0.168.4/fastapi/params.py
    accessed: 2026-12-27
  - id: st-auth-src
    title: "Starlette 1.11.2 source, starlette/authentication.py"
    resource: https://github.com/Kludex/starlette/blob/1.11.2/starlette/authentication.py
    accessed: 2026-12-27
  - id: pypi
    title: "PyPI, the JSON record of each package named, at https://pypi.org/pypi/NAME/json"
    resource: https://pypi.org/
    accessed: 2026-12-27
  - id: gh-pycasbin
    title: "Apache Casbin (Incubating), PyCasbin README"
    resource: https://github.com/apache/casbin-pycasbin
    accessed: 2026-12-27
  - id: gh-sqla-adapter
    title: "SQLAlchemy Adapter for PyCasbin, README"
    resource: https://github.com/apache/casbin-python-sqlalchemy-adapter
    accessed: 2026-12-27
  - id: gh-cedarpy
    title: "cedarpy README"
    resource: https://github.com/k9securityio/cedar-py
    accessed: 2026-12-27
  - id: gh-oso
    title: "Oso open-source library, README"
    resource: https://github.com/osohq/oso
    accessed: 2026-12-27
  - id: gh-openfga
    title: "OpenFGA Python SDK, README"
    resource: https://github.com/openfga/python-sdk
    accessed: 2026-12-27
  - id: gh-cerbos
    title: "Cerbos Python SDK, README"
    resource: https://github.com/cerbos/cerbos-sdk-python
    accessed: 2026-12-27
  - id: gh-permit
    title: "Permit.io Python SDK, README"
    resource: https://github.com/permitio/permit-python
    accessed: 2026-12-27
  - id: gh-fastapi-permissions
    title: "fastapi-permissions, README and LICENSE"
    resource: https://github.com/holgi/fastapi-permissions
    accessed: 2026-12-27
  - id: sqlite-omitted
    title: "SQL Features That SQLite Does Not Implement"
    resource: https://www.sqlite.org/omitted.html
    accessed: 2026-12-27
  - id: sqlite-authorizer
    title: "SQLite C Interface, Compile-Time Authorization Callbacks"
    resource: https://www.sqlite.org/c3ref/set_authorizer.html
    accessed: 2026-12-27
  - id: sqlite-action-codes
    title: "SQLite C Interface, Authorizer Action Codes"
    resource: https://www.sqlite.org/c3ref/c_alter_table.html
    accessed: 2026-12-27
  - id: py-sqlite3
    title: "Python 3.15 documentation, sqlite3"
    resource: https://docs.python.org/3.15/library/sqlite3.html
    accessed: 2026-12-27
---

# What the standards, Authelia, FastAPI and Python libraries offer for deciding who may do what

What already exists for deciding who may do what, at each layer the server
has, so that the project invents only what does not exist.

## Scope

- Covers: claims and scopes for groups, roles or permissions; Authelia's `groups`, their freshness and its policy for a client; FastAPI's `Security`; Starlette's `requires`; Python authorization libraries and whether each runs in one process beside SQLite; access control in SQLite.
- Does not cover: which model the project should choose; guidance on designing access control, which is in [models of who may do what](access-control-guidance.md); what the documentation of other applications says, which is in [comparable applications](membership-in-comparable-apps.md); authorization at the proxy ([forward-auth](authelia-forward-auth.md)).
- See also, for claims not repeated here: [Authelia](authelia.md) (OpenID Connect provider: flows and clients; Refresh tokens, where an access token lasts 1 hour; Claims and the subject), [access tokens for programs](program-access-tokens.md) (What the answer says; Presenting a token, and refusing one), [shared checks in FastAPI](fastapi-shared-checks.md) (what the scopes of a `Security(...)` do to the description and to caching; Proving that every route has the check), [authentication building blocks](python-web-auth-libraries.md) (fastapi.security at request time) and [Starlette's authentication middleware](starlette-authentication.md) (Users).
- Depended on by: the model of who may do what that research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328) decides, and `src/whatshisname/api/admins.py`, which compares subjects. What `src/whatshisname/api/campaigns.py` and `src/whatshisname/api/login_sessions.py` do today is under Where this project departs from the subject.

Authelia was read, in its documentation and source at v4.39.28, and not run:
what follows from its source is marked as inferred. The observations were made
on 27 December 2026 on Python 3.15.3 with SQLite 3.55.0.

## Claims

### What the standards define

- OpenID Connect's standard claims are twenty, and none is about groups, roles or permissions. [source: oidc-core] (§5.1, Table 1) In the whole text, "groups" is a claim only in the made-up `http://example.info/claims/groups` of an example. [observed: a search of the whole text for group, role, permission and entitlement, eight lines, none a claim or scope it defines]
- `sub` is "A locally unique and never reassigned identifier within the Issuer for the End-User". "It MUST NOT exceed 255 ASCII [...] characters in length. The sub value is a case-sensitive string." [source: oidc-core] (§2) Nothing there keeps a comma or a space out of it. [observed: the definition in §2 read in full] [pins: tests/api/test_admins.py::test_only_the_named_subject_of_the_same_login_service_is_an_admin]
- "The sub (subject) and iss (issuer) Claims from the ID Token, used together, are the only Claims that an RP can rely upon as a stable identifier for the End-User". [source: oidc-core] (§5.7) So a subject without its issuer names nobody. Inferred.
- More claims are allowed: "other Claims MAY be used in conjunction with the standard Claims." [source: oidc-core] (§5.1.2) So a `groups` claim is the login service's own addition. Inferred.
- An authorization server that puts such things in a JWT access token "SHOULD use the "groups", "roles", and "entitlements" attributes of the "User" resource schema" of SCIM, and "No specific vocabulary is provided for "roles" and "entitlements"." [source: rfc9068] (§2.2.3.1)
- What the resource server does with them "is beyond the scope of this profile specification". [source: rfc9068] (§4) SCIM gives `groups` no meaning either: "no explicit authorization model is defined". [source: rfc7643] (§4.1.2)
- A scope is a string "defined by the authorization server". [source: rfc6749] (§3.3) Tokens "represent specific scopes and durations of access, granted by the resource owner, and enforced by the resource server and authorization server." [source: rfc6749] (§1.4)
- Restricting a token's privileges "prevents clients from exceeding the privileges authorized by the resource owner. It also prevents users from exceeding their privileges authorized by the respective security policy." [source: rfc9700] (§2.3)
- So a scope narrows what a client may do with the resource owner's access, and the owner's own rights are decided elsewhere. That is an inference from the two claims above: RFC 6749 §3.3 has no sentence on whether a scope can give a client more than its user may do. [observed: the section read in full]
- Of an introspection answer's members, `scope`, `client_id`, `username` and `sub` bear on the decision. None is for groups, roles or permissions, but implementations "MAY extend this structure with their own service-specific response names". [source: rfc7662] (§2.2)
- RFC 9396 "specifies a new parameter authorization_details that is used to carry fine-grained authorization data in OAuth messages", where a scope serves "coarse-grained authorization requests". [source: rfc9396] (Abstract; §1)

### Authelia: where `groups` come from and how fresh they are

- The `groups` scope gives "the groups the authentication backend reports the user is a member of", a list of strings. [source: au-docs] (`openid-connect-1.0-claims.md`, groups) The backend is LDAP or a users file, in which each user has a `groups` list. [source: au-docs] (`first-factor/introduction.md`; `guides/passwords.md`, YAML Format)
- An ID token's claims come from a reading of the backend when the user authorizes. [source: au-src] (`handlers/handler_oauth2_authorization.go` L136-142; `handler_oauth2_authorization_claims.go` L67) No other route builds them. [observed: a search of the source for callers of HydrateIDTokenClaims found the authorization and device-authorization handlers and a debug command] An ID token issued on a refresh is made from the claims stored with the login, with only its expiry, its identifier, its issue time and its hashes set anew. [source: o2-refresh] (`HandleTokenEndpointRequest` L46-49; `PopulateTokenEndpointResponse` L72-80) So its `groups` are as of the authorization too. Inferred.
- The userinfo endpoint reads the user from the backend again on every call and builds the claims of the granted scopes from that. [source: au-src] (`handlers/handler_oauth2_oidc_userinfo.go` L146, L158; `oidc/subject.go` L39-54; `oidc/claims.go` L664-680) So its `groups` are as fresh as the backend, not as old as the token. Inferred.
- The file backend answers from a copy of the file in memory; `watch` (default `false`) "Enables reloading the database by watching it for changes." [source: au-docs] (`first-factor/file.md`, watch) Only the watcher reloads it. [source: au-src] (`authentication/file_user_provider.go` L59-83, L120-132; `service/file_watcher.go` L20-37, L168) [observed: a search of the source for callers of Reload and for SIGHUP found the watcher alone, and a SIGHUP handler that only reopens the log] So with `watch` off, a changed group reaches no token and no userinfo answer until Authelia restarts. Inferred.
- When userinfo cannot load the user it does not refuse: it answers with the claims of a client-credentials token. [source: au-src] (`handlers/handler_oauth2_oidc_userinfo.go` L146-157) What that holds for a user removed from the backend is [unverified]; calling userinfo with such a user's token would settle it.
- The introspection handler never asks the backend. [observed: a search of handler_oauth2_introspection.go for the user provider found nothing] Its answer is the token's stored session with the session's extra claims. [source: o2-answer] (L232-278) Authelia fills those only for a client with JWT-profile access tokens, at the token endpoint, with the claims its claims policy lists under `access_token`. [source: au-src] (`oidc/session.go` L260-273; `handlers/handler_oauth2_token.go` L136-186; `oidc/claims.go` L424-425, L494-496, L696-702)
- So with opaque tokens, the default, an introspection answer has no `groups`; where it has, they are as of the token's issue. Inferred.

### Authelia: what a client's authorization policy can do

- A named policy under `authorization_policies` is "useful if you wish to only allow specific users to access specific clients i.e. RBAC". Its rules apply `one_factor`, `two_factor` or `deny` by subject, by network or both; the first matching rule wins, and `deny` ends the request with `access_denied`. [source: au-docs] (`openid-connect/provider.md`, authorization_policies)
- A subject is `user:<username>` or `group:<group name>`. The access-control page that the policy's documentation points to also has `oauth2:client:<id>`, but the validator of these policies refuses it. [source: au-docs] (`openid-connect/provider.md`, subject; `security/access-control.md`, subject) [source: au-src] (`configuration/validator/identity_providers.go` L114-138; `access_control.go` L216-218)
- The validator accepts `deny` as a policy's `default_policy`. [source: au-src] (`configuration/validator/identity_providers.go` L90-96) So the operator can limit, for each client, who may log in to it at all, by user or group. Inferred.
- The policy is looked at when the user authorizes and never again: such policies "specifically apply solely to Authorization Requests". [source: au-docs] (`openid-connect/provider.md`, authorization_policies) "The Authorization Code Flow only occurs a single time, meaning the policy is only considered during the initial login." [source: au-docs] (`architecture-decision-log/1.md`, Rational)
- So a user removed from an allowed group keeps the tokens already issued, and a client that refreshes keeps getting new ones. Inferred.
- Authelia recommends that the application decides: "the correct means to handle access control is nearly always at the client application". [source: au-docs] (`architecture-decision-log/1.md`, Context)

### Authelia: claims of the operator's own, and managing users

- A claims policy, given to a client, can add `custom_claims` anchored to user attributes; a custom scope under `scopes` names the claims it makes available. [source: au-docs] (`openid-connect/provider.md`, claims_policies; scopes) An attribute can be computed from the groups, such as `is_admin` as `"admin" in groups`. [source: au-docs] (`definitions/user-attributes.md`)
- So the operator can give an application a claim of the application's own naming, and the application need not know the group names. Inferred.
- Authelia has no admin API and no user management: its routes are the portal's own and the authorization and OpenID Connect endpoints. [source: au-src] (`server/handlers.go`) [observed: a list of the registered routes, and a search of the handlers and commands for invite and create user, found nothing that creates, lists or removes a user or changes a group]
- An administrator interface is on the roadmap: a first stage for v4.40.0, and "User Management" without a version. [source: au-docs] (`roadmap/active/dashboard-control-panel-and-cli-for-admins.md`, Stages) So in 4.39 a person is added, or put in a group, in the users file or the LDAP directory. Inferred.

### FastAPI 0.168.4

- Of the fifteen names `fastapi.security` exports, one bears on authorization: `SecurityScopes`, used with `Security(dependency, scopes=[...])`. [source: fa-security-src] (`__init__.py`)
- `Security` is `Depends` with a `scopes` field, and `SecurityScopes` holds "The list of all the scopes required by dependencies"; neither compares them with anything. [source: fa-params-src] (`params.py` L822-824) [source: fa-security-src] (`oauth2.py` L653-693)
- The comparing is the application's: "you still enforce those scopes, or any other security/authorization requirement, however you need, in your code." [source: fa-scopes-doc] (the opening warning)
- It has nothing built in for roles, permissions or a check on one object: its security documentation is the tutorial, "OAuth2 scopes", "HTTP Basic Auth" and the reference page. [source: fa-nav] (L125-129, L155-157, L227) [observed: a search of the installed fastapi/security package for role and permission found two docstrings on the format of a scope]

### Starlette 1.11.2: `requires`

- `requires(scopes, status_code=403, redirect=None)` lets the call through only when every named scope is in `request.auth.scopes`; otherwise it raises `HTTPException(status_code)` or redirects. [source: st-auth-src] (`has_required_scope`, `requires`)
- It finds the request by name: the decorated function needs a parameter called `request` or `websocket`, or decorating it raises. [source: st-auth-src] (`requires`) [observed: a function with only a path parameter]
- It works on a FastAPI route function that takes `request: Request`, async or sync, also beside a path parameter, and on a function used as a dependency: 403 without the scope, 200 with it. [observed: a small application on FastAPI 0.168.4 and Starlette 1.11.2 with AuthenticationMiddleware and a backend that takes scopes from a header]
- Without `AuthenticationMiddleware` such a route answers 500, and with it the description shows no `security` and no 403 for the route. [observed: the same application, with and without the middleware, and its OpenAPI]
- A scope is a string about the request and not about an object: the check gets the connection and the names, and no path parameter. [source: st-auth-src] (`has_required_scope`) So "a member of this campaign" cannot be a fixed scope. Inferred.

### Python authorization libraries

| Library (PyPI name) | Version, released | Licence | Model | Needs at run time | In one process with SQLite |
| --- | --- | --- | --- | --- | --- |
| PyCasbin (`pycasbin`) | 2.8.0, 2 Feb 2026 | Apache-2.0 | ACL, RBAC (also per domain), ABAC, by a model file | an adapter to keep the policy in a database | yes, it ran |
| Cedar (`cedarpy`) | 4.12.3, 21 Dec 2026 | Apache-2.0 | policies over principal, action, resource, context | nothing: policies and entities are passed in | yes, it ran; it stores nothing |
| Oso (`oso`) | 0.27.3, 13 Jan 2024 | Apache-2.0 | the Polar policy language | nothing | no: archived, no wheel after Python 3.12 |
| OpenFGA (`openfga-sdk`) | 0.11.0, 2 Dec 2026 | Apache-2.0 | relationship tuples | an OpenFGA server | no: a client |
| Cerbos (`cerbos`) | 0.16.1, 12 Oct 2026 | Apache-2.0 | policies over roles and attributes | a Cerbos server | no: a client |
| Permit.io (`permit`) | 4.0.1, 16 Dec 2026 | Apache-2.0 | roles, attributes, relationship tuples | Permit's API and a decision point | no: a client |
| `fastapi-permissions` | 0.2.7, 5 Oct 2020 | Beer-Ware | access-control lists on objects | nothing | not tried: no release since 2020 |
| `fastapi-authz` | 1.0.0, 29 Mar 2024 | Apache-2.0 | Casbin as a middleware | `casbin`, PyCasbin's earlier name | yes, it ran |
| `fastapi-casbin-auth` | 1.5.0, 14 Nov 2025 | Apache-2.0 | Casbin as a middleware | PyCasbin | no: pins `fastapi==0.121.2` |

- Versions, release dates, licences, requirements and wheels are each package's record on PyPI on 27 December 2026. [source: pypi] `cedarpy` has no licence there; its repository is Apache-2.0 and says it is "_not_ officially supported by AWS or the Cedar Policy team". [source: gh-cedarpy]
- PyCasbin is "an effort undergoing incubation at the Apache Software Foundation". It does not "manage the list of users or roles", but "stores the user-role mapping for the RBAC scenario", also with "different role sets for different domains/tenants". [source: gh-pycasbin] Its repository has a tag v2.9.0 and a release candidate of December 2026 that are not on PyPI. [observed: its tags and releases through the GitHub API]
- `sqlalchemy-adapter` 1.9.0 of 17 November 2025 lists SQLite and keeps the rules in a table `casbin_rule`, which it creates unless told not to. [source: pypi] [source: gh-sqla-adapter]
- PyCasbin ran in one process with SQLite and no server: an RBAC model with domains, a rule and a role added through the adapter, then one decision allowed, one refused for another domain and one for another user. [observed: a script with pycasbin 2.8.0, sqlalchemy-adapter 1.9.0 and SQLAlchemy 2.1.10 on Python 3.15.3]
- The adapter takes an engine as well as a URL, and a table class of the application's own with `create_table=False`, but it makes its own `sessionmaker` and commits after each operation. [observed: the installed `sqlalchemy_adapter/adapter.py` of 1.9.0 read, its constructor and `_session_scope`] So it can share the application's engine and migrations and not a transaction of the application's: a change to its rules is never part of another write. Inferred.
- `cedarpy` decides in one call, `is_authorized(request, policies, entities)`. [source: gh-cedarpy] A policy that permits when the principal is among the resource's members allowed the member and refused another user. [observed: a script with cedarpy 4.12.3 on Python 3.15.3]
- `fastapi-authz` ran on FastAPI 0.168.4: only its policy's user got in. [observed: a script on casbin 1.43.0, casbin-sqlalchemy-adapter 1.4.0 and SQLite]
- Oso: "It's no longer maintained, and this repository is archived and read-only." [source: gh-oso] OpenFGA's `api_url` is "required". [source: gh-openfga] Cerbos's examples open `CerbosClient("localhost:3593", ...)`. [source: gh-cerbos] Permit sends to `https://api.permit.io` and to a decision point at `http://localhost:7766` by default. [source: gh-permit] (Server URLs)
- `fastapi-permissions` gives a resource an `__acl__()` of tuples such as `(Allow, "role:admin", "edit")`, and its licence file is Beer-Ware. [source: gh-fastapi-permissions] Whether it works on FastAPI 0.168 is [unverified]; running its example there would settle it.

### SQLite

- SQLite has no access control inside the database: "the only access permissions that can be applied are the normal file access permissions of the underlying operating system. The GRANT and REVOKE commands commonly found on client/server RDBMSes are not implemented". [source: sqlite-omitted]
- It has an authorizer callback for each connection, called "as SQL statements are being compiled", which allows, ignores or denies an action. [source: sqlite-authorizer] The action codes pass a table name and, for a read or an update, a column name; never a row. [source: sqlite-action-codes]
- It cannot see values: "Authorization is not performed during statement evaluation in sqlite3_step()". [source: sqlite-authorizer]
- Python has it as `Connection.set_authorizer`. [source: py-sqlite3] The callback ran once for each column while the statement was prepared, with table and column names and no row, and not again when the same statement ran with another parameter. [observed: a script on Python 3.15.3 with SQLite 3.55.0]
- So which rows a user may read or change cannot be put in SQLite: it has to be in the application's queries or in a check before them. Inferred.

## Where this project departs from the subject

None of the above decides who may read or write in the project today. `require_member`
in `src/whatshisname/api/campaigns.py` is a FastAPI dependency on the router of
everything in a campaign but its roster and the correction of the campaign
itself: it refuses every request of a user with no member, or an archived one, in
the campaign of the address. On the router of those two
`require_member_or_admin` does, which lets an admin through as well
([API](../api.md), Who may read and change a campaign). The
authentication backend in `src/whatshisname/api/login_sessions.py` gives every
logged-in user the one Starlette scope `authenticated`, which no code reads
with `requires`; no claim of the login service and no OAuth scope takes part.
`tests/api/test_who_may_ask.py` asks every route, reads and changes alike, as
users who are and are not part of the campaign, and names each route outside a
campaign with the reason; `GET /api/campaigns` gives a user only the campaigns
they are part of (29 December 2026). The owner answered the questions of
research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328)
on 27 December 2026 and approved the model that follows (the
[model page](../../superpowers/specs/2026-12-27-who-may-do-what.md); decision
[0020](../../decisions/0020-campaigns-apart-admin-above.md)); of the
admin, these are built: the setting that names them, `GET /api/me`, which tells a
user whether they are one, and `require_admin` in `src/whatshisname/api/admins.py`,
a dependency on the router for what only an admin may do, with the routes there
([API](../api.md), What only an admin may do).

## Not covered

- Nothing was run against an Authelia instance. A run would settle the claims marked as inferred there, and that a `deny` default with a rule for a group works as an allow-list.
- Which backend the deployment's Authelia uses, and its `watch` setting; groups from LDAP; whether Authelia supports RFC 9396.
- How PyCasbin reloads a policy with several workers; `cedar-python`, a second binding of Cedar; SpiceDB, Open Policy Agent and other engines.
- SQLite views, triggers or a database file for each campaign as a way to separate campaigns; SQLAlchemy's hooks for adding a filter to every query.
