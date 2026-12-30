---
type: Reference
title: "Shared checks in FastAPI: security schemes in the description, dependencies or middleware, and proving every route has the check"
description: How FastAPI describes a cookie-or-bearer choice in OpenAPI, what an application-wide or router-wide dependency covers compared with a middleware, when a dependency runs once, how to walk the routes to assert a check is present, and how a dependency reads a path parameter.
subject_version: "FastAPI 0.168.3 on Starlette 1.11.2, Python 3.15.2; OpenAPI 3.1.0"
valid_for: "FastAPI 0.168.x"
generated:
  by: process:researching-references
  at: 2026-12-22T21:16:00+01:00
stale_after: 2027-06-22T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-22T21:40:00+01:00
status: stable
sources:
  - id: fa-global
    title: "FastAPI 0.168.3 docs, Global Dependencies"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/tutorial/dependencies/global-dependencies.md
    accessed: 2026-12-22
  - id: fa-sub
    title: "FastAPI 0.168.3 docs, Sub-dependencies"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/tutorial/dependencies/sub-dependencies.md
    accessed: 2026-12-22
  - id: fa-bigger
    title: "FastAPI 0.168.3 docs, Bigger Applications"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/tutorial/bigger-applications.md
    accessed: 2026-12-22
  - id: fa-middleware
    title: "FastAPI 0.168.3 docs, Middleware"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/tutorial/middleware.md
    accessed: 2026-12-22
  - id: fa-notes
    title: "FastAPI release notes, 0.137.0, 0.137.2 and the app.frontend() entries"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/release-notes.md
    accessed: 2026-12-22
  - id: fa-openapi-src
    title: "FastAPI 0.168.3 source, fastapi/openapi/utils.py"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/openapi/utils.py
    accessed: 2026-12-22
  - id: fa-models-src
    title: "FastAPI 0.168.3 source, fastapi/openapi/models.py (OAuthFlows)"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/openapi/models.py
    accessed: 2026-12-22
  - id: fa-deps-src
    title: "FastAPI 0.168.3 source, fastapi/dependencies/models.py and utils.py"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/dependencies/models.py
    accessed: 2026-12-22
  - id: fa-routing-src
    title: "FastAPI 0.168.3 source, fastapi/routing.py"
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/routing.py
    accessed: 2026-12-22
  - id: oas31
    title: "OpenAPI Specification 3.1.0"
    resource: https://github.com/OAI/OpenAPI-Specification/blob/main/versions/3.1.0.md
    accessed: 2026-12-22
  - id: oas32
    title: "OpenAPI Specification 3.2.0"
    resource: https://github.com/OAI/OpenAPI-Specification/blob/main/versions/3.2.0.md
    accessed: 2026-12-22
---

# Shared checks in FastAPI: security schemes in the description, dependencies or middleware, and proving every route has the check

How one check, such as "is this request from someone, and may they write
here", can be put in one place in a FastAPI application, what each place
covers, and how the description says it. What the `fastapi.security` classes
do with a request is in
[authentication building blocks](python-web-auth-libraries.md), and is not
repeated here.

## Scope

- Covers: the `security` part of the generated OpenAPI, alternatives between schemes, `dependencies=` on the application and on routers compared with a Starlette middleware, dependency caching and order, walking the routes in a test, and a check that reads a path parameter.
- Does not cover: token checking ([access tokens for programs](program-access-tokens.md)); Starlette's `AuthenticationMiddleware` ([its page](starlette-authentication.md)); the rest of the description ([FastAPI's OpenAPI](fastapi-openapi.md)).
- Depended on by: `require_member`, `require_member_or_admin` and `require_in_use` in `whatshisname.api.campaigns` and `require_admin` in `whatshisname.api.admins`, each a check on a router, `_refuse_number_from_an_outsider` in `whatshisname.api.campaigns`, a check on one route that goes by what the router's check found and runs before the body is held against its description, and `tests/api/test_app.py`, `tests/api/test_route_errors.py` and `tests/api/test_who_may_ask.py`, which walk the routes. Informs the API design of issue #391.

Every observation was made on 22 December 2026 with small applications and
`fastapi.testclient.TestClient` on the versions above.

## Claims

### Cookie or bearer in the description

- In OpenAPI, a list of security requirements means "only one [...] needs to be satisfied", and several schemes inside one requirement mean all of them. An empty requirement (`{}`) makes security optional. [source: oas31] (Security Requirement Object; Operation Object, `security`)
- FastAPI writes one requirement per scheme, so several schemes on a route always read as alternatives. [source: fa-openapi-src] (`_get_openapi_security_definitions`, L132-156)
- One dependency that takes `HTTPBearer(auto_error=False)` and `APIKeyCookie(auto_error=False)` and refuses when both are empty is therefore described correctly: `"security": [{"bearer": []}, {"cookie": []}]`. Either credential gave 200, neither gave the dependency's 401. [observed: two routes, four combinations of credentials]
- A route that requires both schemes, each with its default `auto_error`, gets the same `security` list, although it answers 401 unless both are present. The description is then wrong. [observed: the same application]
- `openapi_extra={"security": [...]}` does not replace the generated list; the two are joined, with duplicates. [observed: a route with both] [source: fa-openapi-src] (`deep_dict_update`, L530)
- The schemes come from the dependencies. A check in a middleware leaves no `security` in the description. [observed: a route behind a middleware only]
- The dependency's own 401 and 403 are not described; the route's `responses` listed only 200. [observed: the same routes]
- `OAuth2AuthorizationCodeBearer` publishes its URLs and scopes, and `Security(scheme, scopes=["w"])` puts `["w"]` in the requirement; `OpenIdConnect` publishes only the discovery URL. [observed: a route with both]
- The device flow cannot be described: OpenAPI has `deviceAuthorization` only from 3.2.0, and FastAPI's `OAuthFlows` model has no such field. [source: oas32] (OAuth Flows Object) [source: fa-models-src] (L375-379)

### What an application-wide dependency covers, and a middleware

- `FastAPI(dependencies=[...])` applies to "all the *path operations* in the application", routers included. [source: fa-global] [source: fa-bigger] A middleware works with every request "before it is processed by any specific *path operation*". [source: fa-middleware]
- Dependencies do not run when no route matches. Running them for a 404 was considered and "discarded". [source: fa-notes] (0.137.0, Non Objectives)
- The same check, both ways, on requests without a credential. [observed: one application built twice]

| Request | Dependency on the application | Middleware |
| --- | --- | --- |
| A route, or a route added through `include_router` | 401 | 401 |
| A path parameter of the wrong type | 401 | 401 |
| A JSON body of the wrong shape | 401 | 401 |
| A body that is not JSON | 422 | 401 |
| An unknown path | 404 | 401 |
| A wrong method | 405 | 401 |
| `/docs`, `/openapi.json` | 200 | 401 |
| A plain Starlette `Route` | 200 | 401 |
| A mounted application | 200 | 401 |

- The 422 comes first because FastAPI reads and parses the body before it solves dependencies. [source: fa-routing-src] (L470-535) [pins: tests/api/test_membership.py::test_only_a_body_that_is_no_json_is_refused_before_the_user_is]
- `app.frontend()` files are covered by an application-wide dependency: both a file and the fallback page gave 401. [observed: a one-page directory] Support for that was added on purpose. [source: fa-notes] (PR #15908) So a check on the application also guards the client's files when the application serves them; one on a router does not.
- A WebSocket route is covered too. A dependency that takes a `Request` fails there with a `TypeError`; one that takes an `HTTPConnection` works. [observed: both]
- A middleware runs before routing, so `scope` has no `path_params` and no `route` yet; a dependency has both. [observed: a middleware and a dependency that report them]

### Once per request, and in which order

- A dependency declared several times for one route runs once per request, and its value is shared; `use_cache=False` runs it again. [source: fa-sub] [observed: declared on the application, the router, the route and a sub-dependency, called once]
- The cache key is the function, its scopes and its lifetime. [source: fa-deps-src] (`_get_cache_key`) So `Security(check, scopes=["x"])` beside `Depends(check)` runs `check` twice. [observed: two calls] Below a `Security(...)` with scopes, a costly check, such as a call to a login service, stays single only if neither it nor anything below it takes a security scheme or `SecurityScopes`: with `HTTPBearer` below it, the scopes of the `Security(...)` above it join its key. Beside a plain `Depends` of the same check it then ran twice; with a second `Security(...)` of other scopes, three times. [source: fa-deps-src] (`_uses_scopes`) [observed: a check with and without `HTTPBearer`, on the application and under `Security(guard, scopes=["x"])` and `["y"]`]
- A dependency with `SecurityScopes` sees only the scopes on its own path: declared on the application with `["r"]` and on the route with `["w"]`, the route's value held `["w"]` alone. [observed: one route]
- The order is outermost first: application, `include_router`, router, decorator, then the function's parameters. [source: fa-bigger] [observed: nested routers, each with a logging dependency]
- `app.dependency_overrides` replaces a check in tests wherever it was declared. [observed: an application-wide dependency]

### Proving that every route has the check

- Since 0.137.0 `app.routes` is a tree: an included router is one entry, not its routes. The release notes call `router.routes` "an internal implementation detail". [source: fa-notes] (0.137.0, Specific Breaking Changes)
- A test that loops over `app.routes` looking for `APIRoute` therefore passes while it sees nothing of the included routers: of three routes it found the one declared on the application. [observed: a router with a nested router]
- `fastapi.routing.iter_route_contexts(app.routes)` gives every route with its full path, methods and effective `dependant`. [source: fa-notes] (0.137.2) [source: fa-routing-src] (L1984-1995) [pins: tests/api/test_app.py::test_the_prefix_check_sees_the_routes_of_an_included_router] `dependant` is not a declared attribute of what it yields: it is passed through from a private object (`RouteContext.__getattr__`), so an upgrade could move it. [source: fa-routing-src] (L1679-1718) FastAPI builds the description with it. [source: fa-openapi-src] (L620)
- Walking `dependant.dependencies` recursively and comparing each `call` with the check told guarded routes from unguarded ones, for a check on the application, on a router above a nested router, and nowhere. [observed: three builds of one application]
- Plain Starlette routes and mounts come out of the same walk without a `dependant`, so a test can refuse them or list them by name. `app.frontend()` does not come out at all. [observed: the same applications, and one with a frontend]
- This proves the check is attached, not that it refuses. A request without credentials to each path and method would; path parameters need values for that. This is reasoning, not a sourced claim.

### A check that reads a path parameter

- A dependency can declare the path parameter by name, or read `request.path_params`, and can read `request.method`. A router with `prefix="/campaigns/{campaign_id}"` and one such dependency refused a `POST` with 403 and let a `GET` through, on routes that did not mention the check. [observed: two routes, two campaigns]
- A route function that also declares the parameter does not duplicate it in the description. [observed: the same router]
- A value of the wrong type gives 422 and the check does not run. [observed: `/campaigns/abc/journal`]
- If the route has no such path parameter, a plain `campaign_id: int` silently becomes a required *query* parameter: the caller then chooses the value that is checked. On a route with `{cid}` in its path and a check that allows only campaign 1, `POST /campaigns/2/x?campaign_id=1` answered 200 and acted on campaign 2. [observed: one route]
- With `Annotated[int, Path()]` the same mistake answers 422 on every request, so it fails closed. [observed: a route without the parameter]

### A check on the query parameters

Observed on 24 December 2026 with FastAPI 0.168.4.

- A query parameter no route or dependency declares is ignored. [observed: `?q=1` on a route without it, 200]
- A parameter model with `extra="forbid"` refuses one, as `extra_forbidden` at `["query", <name>]`, when it is the route's only query parameter; an empty model does so for a route that takes none. [observed: three routes]
- Such an empty model on a router's dependency also refuses what a route below it declares, so it cannot be the shared check. [observed: `?after=1` on a route with a model of its own that has `after`, 422]
- In a request, `request.scope["route"]` is the route as it was declared: its `path` lacks the prefix of the routers around it. [observed: `/{cid}/x` for `/api/c/{cid}/x`] The description has the whole path and the parameters of those routers' dependencies too. [observed: a parameter of a dependency given to `include_router`] [pins: tests/api/test_parameters.py::test_the_parameters_of_a_route_and_of_a_router_around_it_are_known]

## Where this project departs from the subject

A query parameter that the description does not name is refused by one
dependency on the router of the whole API, which looks the operation up in the
description by its id (`whatshisname.api.parameters`).

Whether the user is part of the campaign is a dependency on the router of
everything in a campaign ([API](../api.md), Who may read and change a
campaign), and a second one after it refuses every change while the campaign is
archived (there, An archived campaign). `tests/api/test_who_may_ask.py` asks every route as users who are and
are not part of the campaign, and reads no route's `dependant`.

The login is a middleware ([the login](../login.md)), so the description has no
`security`; the 401 and 403 it gives are added to the description afterwards
([Errors](../errors.md), In the API's description). Three tests walk the routes
with `iter_route_contexts`: that every route is under `/api`
(`tests/api/test_app.py`), that every route's errors are those described
(`tests/api/test_route_errors.py`), and the one above; the last two ask each
route. Until 23 December 2026 the first looped over `app.routes` and
would not have seen the routes of an included router.

## Not covered

- What openapi-typescript does with `security`; it was not run.
- How the interactive page behaves with two alternative schemes.
- The cost of a dependency compared with a middleware.
