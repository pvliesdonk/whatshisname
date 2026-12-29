---
type: Reference
title: One format for HTTP API errors, and what FastAPI answers without one
description: What RFC 9457 problem details require, what FastAPI 0.168.3 and Starlette 1.11.2 answer for each kind of error and how each answer can be replaced and described in OpenAPI, what openapi-typescript and openapi-fetch make of application/problem+json, how Zalando, Google and Microsoft separate an error's code from its text, and which Python packages exist.
subject_version: "RFC 9457 (August 2023); FastAPI 0.168.3 on Starlette 1.11.2 and Pydantic 2.14.4, Python 3.15.2; openapi-typescript 7.13.0, openapi-fetch 0.17.0, TypeScript 6.0.3; the guidelines and packages as read on 22 December 2026"
valid_for: "RFC 9457 until obsoleted; FastAPI 0.168.x, Starlette 1.11.x, openapi-fetch 0.17.x"
generated:
  by: process:researching-references
  at: 2026-12-22T21:14:03+01:00
stale_after: 2027-06-22T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-22T21:39:02+01:00
status: stable
sources:
  - id: rfc9457
    title: RFC 9457, Problem Details for HTTP APIs (Proposed Standard, August 2023)
    resource: https://www.rfc-editor.org/rfc/rfc9457.html
    accessed: 2026-12-22
  - id: rfc9457-meta
    title: RFC Editor, metadata of RFC 9457 (status, obsoletes, obsoleted_by)
    resource: https://www.rfc-editor.org/rfc/rfc9457.json
    accessed: 2026-12-22
  - id: rfc9457-errata
    title: RFC Editor, errata of RFC 9457
    resource: https://www.rfc-editor.org/errata/rfc9457
    accessed: 2026-12-22
  - id: iana-problems
    title: IANA, HTTP Problem Types registry (last updated 2026-06-26)
    resource: https://www.iana.org/assignments/http-problem-types/http-problem-types.xml
    accessed: 2026-12-22
  - id: iana-media
    title: IANA, media type registration of application/problem+json
    resource: https://www.iana.org/assignments/media-types/application/problem+json
    accessed: 2026-12-22
  - id: fa-errors
    title: FastAPI 0.168.3 docs, Handling Errors
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/tutorial/handling-errors.md
    accessed: 2026-12-22
  - id: fa-responses
    title: FastAPI 0.168.3 docs, Additional Responses in OpenAPI
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/advanced/additional-responses.md
    accessed: 2026-12-22
  - id: fa-extending
    title: FastAPI 0.168.3 docs, Extending OpenAPI
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/how-to/extending-openapi.md
    accessed: 2026-12-22
  - id: fa-limits
    title: FastAPI 0.168.3 docs, Request Body Limits
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/docs/en/docs/advanced/request-body-limits.md
    accessed: 2026-12-22
  - id: fa-handlers-src
    title: FastAPI 0.168.3 source, fastapi/exception_handlers.py (read in .venv)
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/exception_handlers.py
    accessed: 2026-12-22
  - id: fa-app-src
    title: FastAPI 0.168.3 source, fastapi/applications.py (exception_handlers, build_middleware_stack; read in .venv)
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/applications.py
    accessed: 2026-12-22
  - id: fa-routing-src
    title: FastAPI 0.168.3 source, fastapi/routing.py (reading the body; read in .venv)
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/routing.py
    accessed: 2026-12-22
  - id: fa-openapi-src
    title: FastAPI 0.168.3 source, fastapi/openapi/utils.py (get_openapi_path; read in .venv)
    resource: https://github.com/fastapi/fastapi/blob/0.168.3/fastapi/openapi/utils.py
    accessed: 2026-12-22
  - id: fa-release-notes
    title: FastAPI release notes, on master
    resource: https://raw.githubusercontent.com/fastapi/fastapi/master/docs/en/docs/release-notes.md
    accessed: 2026-12-22
  - id: fa-roadmap
    title: FastAPI issue 10370, Roadmap (last updated 2026-06-14)
    resource: https://github.com/fastapi/fastapi/issues/10370
    accessed: 2026-12-22
  - id: fa-pr
    title: FastAPI pull request 15951, Add RFC 9457 Problem Details (closed unmerged 2026-07-07)
    resource: https://github.com/fastapi/fastapi/pull/15951
    accessed: 2026-12-22
  - id: st-exceptions
    title: Starlette 1.11.2 docs, Exceptions
    resource: https://github.com/Kludex/starlette/blob/1.11.2/docs/exceptions.md
    accessed: 2026-12-22
  - id: st-errors-src
    title: Starlette 1.11.2 source, starlette/middleware/errors.py (ServerErrorMiddleware; read in .venv)
    resource: https://github.com/Kludex/starlette/blob/1.11.2/starlette/middleware/errors.py
    accessed: 2026-12-22
  - id: st-limit-src
    title: Starlette 1.11.2 source, starlette/middleware/body_limit.py (read in .venv)
    resource: https://github.com/Kludex/starlette/blob/1.11.2/starlette/middleware/body_limit.py
    accessed: 2026-12-22
  - id: st-changelog
    title: Starlette changelog at tag 1.11.2 (ends at 1.10.0; later notes are on GitHub Releases)
    resource: https://github.com/Kludex/starlette/blob/1.11.2/CHANGELOG.md
    accessed: 2026-12-22
  - id: st-releases
    title: Starlette GitHub Releases, 1.11.0 to 1.11.2
    resource: https://github.com/Kludex/starlette/releases
    accessed: 2026-12-22
  - id: oas311
    title: OpenAPI Specification 3.1.1, Responses Object
    resource: https://spec.openapis.org/oas/v3.1.1.html
    accessed: 2026-12-22
  - id: ofetch-source
    title: openapi-fetch 0.17.0 source, src/index.js and src/index.d.ts (read in client/node_modules)
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-fetch%400.17.0/packages/openapi-fetch/src/index.js
    accessed: 2026-12-22
  - id: zalando
    title: Zalando RESTful API and Event Guidelines (rules 151, 176, 177)
    resource: https://opensource.zalando.com/restful-api-guidelines/
    accessed: 2026-12-22
  - id: zalando-problem
    title: Zalando, problem-1.0.1.yaml (the Problem schema the guidelines reference)
    resource: https://opensource.zalando.com/restful-api-guidelines/models/problem-1.0.1.yaml
    accessed: 2026-12-22
  - id: aip193
    title: Google AIP-193, Errors (latest changelog entry 2024-10-18)
    resource: https://google.aip.dev/193
    accessed: 2026-12-22
  - id: ms-azure
    title: Microsoft Azure REST API Guidelines, Handling Errors (file last changed 2026-10-22)
    resource: https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md
    accessed: 2026-12-22
  - id: ms-graph
    title: Microsoft Graph guidelines, Error condition responses
    resource: https://github.com/microsoft/api-guidelines/blob/vNext/graph/articles/errorResponses.md
    accessed: 2026-12-22
  - id: pypi
    title: PyPI JSON API, release dates and dependencies of the packages named (URL shown for fastapi-problem; the others follow its pattern)
    resource: https://pypi.org/pypi/fastapi-problem/json
    accessed: 2026-12-22
  - id: pkg-fastapi-problem
    title: fastapi-problem 0.13.0 source, src/fastapi_problem/handler.py
    resource: https://github.com/NRWLDev/fastapi-problem/blob/v0.13.0/src/fastapi_problem/handler.py
    accessed: 2026-12-22
  - id: pkg-starlette-problem
    title: starlette-problem 0.14.0 source, src/starlette_problem/handler.py
    resource: https://github.com/NRWLDev/starlette-problem/blob/v0.14.0/src/starlette_problem/handler.py
    accessed: 2026-12-22
  - id: pkg-problem-details
    title: fastapi-problem-details 0.1.5 source, README.md and src/fastapi_problem_details/error_handlers.py
    resource: https://github.com/g0di/fastapi-problem-details/blob/0.1.5/src/fastapi_problem_details/error_handlers.py
    accessed: 2026-12-22
  - id: pkg-rfc9457
    title: fastapi-rfc9457 0.2.5 source, README.md, src/fastapi_rfc9457/handlers.py and openapi.py
    resource: https://github.com/PythonFZ/fastapi-rfc9457/blob/v0.2.5/src/fastapi_rfc9457/handlers.py
    accessed: 2026-12-22
---

# One format for HTTP API errors, and what FastAPI answers without one

What the standard for error bodies in HTTP APIs asks for, which different
error bodies a FastAPI application sends when nothing is done, and what it
takes to turn them into one, in the answers, in the OpenAPI description and
in the generated client.

## Scope

- Covers: RFC 9457; each error FastAPI and Starlette answer themselves;
  exception handlers and what they do not reach; declaring an error shape in
  OpenAPI; how the client's generator and openapi-fetch treat it; what four
  published guidelines say about codes, texts and languages; Python packages.
- Does not cover: which status code fits which situation, retries, errors
  inside an event stream or a WebSocket, and MCP's error format.
- Depended on by: the API design of issue #391, `docs/design/errors.md` and
  `src/whatshisname/api/problems.py`. Touches `app.py`, `forgery.py`,
  `login.py`, `oidc.py` and `client/src/lib/api/client.ts`.

The observations come from scratch scripts, not kept in the repository, that
called a bare `FastAPI()` and this repository's `create_app()` in-process
through httpx2's `ASGITransport` with `raise_app_exceptions=False`, on the
versions in `subject_version`.

## Claims

### RFC 9457: status and media type

- RFC 9457 is a Proposed Standard of August 2023; it obsoletes RFC 7807, and
  nothing obsoletes or updates it. [source: rfc9457-meta] Its two
  errata both concern the example schema in Appendix A: its title still says
  7807 (Reported), and it could state `"additionalProperties": true` (Held for
  Document Update). [source: rfc9457-errata]
- Compared with RFC 7807 it adds a registry of problem types, clarifies
  multiple problems, and gives guidance on type URIs that cannot be
  dereferenced. [source: rfc9457] (Appendix D)
- The JSON form is identified by `application/problem+json`; an XML form
  exists. [source: rfc9457] (§3, Appendix B) The media type is registered with
  no required or optional parameters. [source: iana-media]
- A server may answer with it although the client's `Accept` did not list it.
  [source: rfc9457] (§3)

### RFC 9457: members

- All five members are optional: `type` (URI reference), `status` (number),
  `title`, `detail` (strings), `instance` (URI reference). A member of the
  wrong JSON type MUST be ignored by the consumer. [source: rfc9457] (§3.1)
  FastAPI's `HTTPException` allows an object there: a handler that copied it
  sent `"detail":{"code":"taken"}` as `application/problem+json`, which a
  consumer must then ignore. [observed: the script with three handlers]
- `type` identifies the kind of problem: consumers MUST use it, resolved if
  necessary, as the primary identifier. Absent, it means `about:blank`.
  [source: rfc9457] (§3.1.1)
- A resolvable `type` SHOULD lead to human-readable documentation, but
  consumers SHOULD NOT fetch it automatically. A non-resolvable URI, such as
  a `tag:` URI, is allowed; resolvable ones are encouraged, because changing
  later gives the type a new identity, a breaking change. [source: rfc9457]
  (§3.1.1)
- Absolute URIs are RECOMMENDED; a relative one resolves against the
  document's base URI, so it should carry the full path (`/types/123`).
  [source: rfc9457] (§3.1.1) A full path still omits a prefix the application
  is served under, so one type then has a different resolved URI per
  deployment; this follows from the resolution rule.
- `about:blank` means the problem adds nothing to the status code; its
  `title` SHOULD then be the status phrase. [source: rfc9457] (§4.2.1)
- `status` is advisory and MUST equal the real status code when generated.
  [source: rfc9457] (§3.1.2)
- `title` summarises the type and SHOULD NOT change between occurrences
  except for localisation. `detail` explains this occurrence, ought to help
  the client correct the problem, and SHOULD NOT be parsed. [source: rfc9457]
  (§3.1.3, §3.1.4)
- `instance` identifies the occurrence; if not dereferenceable it is opaque
  to the client. [source: rfc9457] (§3.1.5)
- A problem type MAY add members of its own; clients MUST ignore those they
  do not recognise. Names SHOULD start with a letter, use letters, digits and
  `_`, and have three characters or more. [source: rfc9457] (§3.2, §4)
- The language of the human-readable strings can be negotiated with
  `Accept-Language`. [source: rfc9457] (§1)

### RFC 9457: defining types, several problems, security

- A new type MUST document its URI, a short title and its status code. A
  generic condition is better left to the plain status code: a "write access
  disallowed" type is "probably unnecessary" beside a 403. [source: rfc9457]
  (§4)
- Several problems of one type can go in an extension member. The RFC's
  example is a 422 with `errors`, each with a `detail` and a `pointer`, a
  JSON Pointer into the request's content such as `#/profile/color`. The name
  `errors` is an example, not a standard member. [source: rfc9457] (§3)
- For problems of different types it is RECOMMENDED to send the most relevant
  or urgent one; a generic "batch" type does "not map well into HTTP
  semantics". [source: rfc9457] (§3)
- The IANA registry's policy is Specification Required, and
  application-specific types cannot be registered. [source: rfc9457] (§4.2)
  It holds six: `about:blank`, `date`, `ohttp-key` and three about digest
  fields. None is about validation, a conflict or a stale version. [source:
  iana-problems]
- Problem details are "not a debugging tool for the underlying
  implementation"; both the type's definition and each generated problem must
  be vetted for information that helps an attacker or harms a user's privacy,
  and generators are "encouraged to avoid" making a stack dump reachable.
  [source: rfc9457] (§4, §5)

### What FastAPI answers by default

- Three kinds of body: `detail` as a string, `detail` as a list, and plain text.
  [observed: a scratch script against a bare `FastAPI()`, every row]

  | Case | Status | Content type | Body |
  | --- | --- | --- | --- |
  | `HTTPException(409, "taken")` | 409 | `application/json` | `{"detail":"taken"}` |
  | Unknown route | 404 | `application/json` | `{"detail":"Not Found"}` |
  | Wrong method | 405, with `Allow` | `application/json` | `{"detail":"Method Not Allowed"}` |
  | Invalid parameter or body | 422 | `application/json` | `{"detail":[{"type","loc","msg","input","ctx"?}]}` |
  | Malformed JSON | 422 | `application/json` | the same, one error of type `json_invalid`, `loc` `["body", <offset>]` |
  | JSON body that is not UTF-8 | 400 | `application/json` | `{"detail":"There was an error parsing the body"}` |
  | Unhandled exception | 500 | `text/plain` | `Internal Server Error` |
  | Return value that fails its response model | 500 | `text/plain` | `Internal Server Error` |
  | Body over `max_body_size`, by `Content-Length` | 413 | `text/plain` | `Content Too Large` |
  | Body over `max_body_size`, sent in chunks | 413 | `application/json` | `{"detail":"Content Too Large"}` |

- `HTTPException` also accepts any other value that can be turned into JSON
  as its `detail`. [source: fa-errors] (The resulting response) [source:
  fa-handlers-src]
- A JSON body without a JSON `Content-Type` is not parsed ([Starlette's
  authentication](starlette-authentication.md)): the answer is a 422 with the
  raw body text as `input`. [observed: the same script, no `Content-Type` and
  `text/plain`]
- A body that is neither JSON by its `Content-Type` nor valid UTF-8 gives a
  500, not a 422: the default handler fails while encoding the raw bytes in
  `input`. [observed: the same script, `application/x-protobuf`; with a
  handler that leaves `input` out it is a 422]
- With `app.frontend(..., fallback=...)`, an unknown path under `/api` answers
  the JSON 404, unless the request looks like a browser's navigation
  (`Accept: text/html`): that gets the client's page with 200. [observed: the
  same script with a one-page build]

### The default 422 repeats what was sent

- Each error's `input` is the value that failed, and for a missing field it is
  the whole object around it. Posting `password` and `token` without the
  required `name` answered `"input":{"password":"hunter2","token":"tok-1"}`.
  [observed: the same script]
- Declaring the field `SecretStr` does not prevent this, nor does
  `hide_input_in_errors=True` in the model's configuration. [observed: `token`
  above was a `SecretStr`; a second model with the setting answered the same]
- A header or cookie parameter that fails is repeated too: a bad
  `Authorization` and a bad cookie both came back as `input`. [observed: the
  same script, with both declared as `int`]
- Malformed JSON is not repeated: its `input` is `{}`. [observed: the same
  script] The exception's `body` attribute holds the whole text. [source:
  fa-routing-src] (the `JSONDecodeError` branch)
- The exception's string form carries the file name and line of the route;
  FastAPI warns against returning it. [source: fa-errors] (Override the
  HTTPException error handler, Warning)

### Problem details in FastAPI and Starlette

- Neither has them. The installed source of both contains no
  `problem+json`, `9457` or `7807`. [observed: grep over both packages in
  `.venv`] Nor do FastAPI's release notes up to 0.168.4 (21 December 2026), or
  Starlette's changelog, which ends at 1.10.0, or its release notes for 1.11.0
  to 1.11.2. [source: fa-release-notes] [source: st-changelog] [source:
  st-releases]
- FastAPI's roadmap lists "Errors based on RFC 9457", unticked. [source:
  fa-roadmap] A pull request adding `FastAPI(problem_details=True)` was closed
  unmerged on 7 July 2026; a member of the FastAPI organisation on GitHub wrote it stays closed "until maintainers
  can review the discussion and decide". [source: fa-pr] No date is given.

### Replacing the answers

- FastAPI installs replaceable handlers for Starlette's `HTTPException` and
  for `RequestValidationError`; one registered for `Exception` or 500 goes to
  `ServerErrorMiddleware`. [source: fa-app-src] (`build_middleware_stack`)
- Register for Starlette's `HTTPException`, not FastAPI's subclass. [source:
  fa-errors] (FastAPI's HTTPException vs Starlette's HTTPException) With only
  the subclass handled, the 404 of an unknown route and the 405 kept
  `{"detail": ...}`. [observed: the same script in that mode]
- A handler must pass on `exc.headers`, or a 405 loses its `Allow`.
  [observed: a handler without them]
- With handlers for those two and `Exception`, every row of the table became
  `application/problem+json`, except one: the 413 decided from
  `Content-Length`. [observed: the same script with three handlers]
- That 413 is sent by Starlette's body limiter, which FastAPI puts outside the
  application's own middleware, as fixed plain text. [source: st-limit-src]
  [source: fa-app-src] No limit is set by default. [source: fa-limits]
- The `Exception` handler runs outside every middleware the application added,
  so a header such a middleware adds is missing from that 500; the exception is
  raised again after the answer, so the server still logs it. [source:
  st-errors-src] [source: st-exceptions] (Errors and handled exceptions) In
  debug mode the handler is bypassed and a traceback is answered. [source:
  st-errors-src]
- An error after the response has started cannot be turned into an error
  answer. [source: st-errors-src] (`response_started`)

### Answers made outside the handlers

- Exception handlers sit inside the application's middleware, and Starlette
  says middleware should return responses itself rather than raise
  `HTTPException`. [source: st-exceptions] (HTTPException) So a shared shape
  needs the middleware to build it too; `JSONResponse` takes a `media_type`.
- In this repository, with all three handlers replaced, these stayed as they
  are [observed: a script on `create_app(DevLogin(...))`, now
  `FixedNameLogin` in `scripts/developer_server.py`, and on
  `RequireLogin` with an anonymous backend, under `/api`; the plain text
  outside it read in the source]:
  - `forgery.py`: 403 `{"detail":"Not sent by the notebook's page"}`, plain
    text outside `/api`;
  - `login.py`: 401 `{"detail":"Not logged in"}`, plain text outside `/api`;
  - `app.py`: `/api/logout`'s 404 under a login without a logout, a returned
    `JSONResponse`, not a raised exception.
- `oidc.py` answers its failures (400, 409, 502) as small HTML pages, since a
  person's browser opens those addresses, not the API client. [observed:
  reading `_page` and its callers]
- Starlette's `AuthenticationMiddleware` answers a backend's
  `AuthenticationError` with a plain-text 400 by default ([Starlette's
  authentication](starlette-authentication.md)). Neither of this repository's
  backends raises it. [observed: grep over `src/`]

### Describing the shape in OpenAPI

- `responses=` on `FastAPI(...)` reaches every route, those without parameters
  and those of nested included routers too. [observed: eight descriptions of a
  two-route application, and two routers included before and after their routes
  were added] Declaring `422`, `4XX` or `default` there removes the automatic
  422 and its two components, by the rule in [how FastAPI builds the OpenAPI
  document](fastapi-openapi.md#the-422-response); declaring only 500 does not.
  [source: fa-openapi-src] (`http422`) [observed: the same descriptions]
- This only changes the description. The body sent changes only with the
  handlers, and nothing in FastAPI compares the two. [observed: the two were
  set separately in the scripts]
- OpenAPI's `default` stands for all codes not declared individually, and an
  explicit code takes precedence over a range such as `4XX`. [source: oas311]
  (Responses Object)
- `{"model": Problem}` is documented under the route's main media type, so
  `application/json`. [source: fa-responses] (note under Additional media
  types) [observed: the same descriptions] The ways to get
  `application/problem+json`:
  - `content` with a `$ref` and no `model`: the component is never added, and
    openapi-typescript fails on the dangling reference;
  - `model` and `content` together: both media types are listed;
  - `content` with the model's JSON schema inline: correct, but repeated in
    every operation and without a component name;
  - `model`, then an `app.openapi` replacement that renames the media type:
    one component, one media type. Replacing `app.openapi` is documented.
    [source: fa-extending] [observed: each built and given to
    openapi-typescript 7.13.0]
- Models with a `Literal` `type` can share one status as a discriminated
  union: `Annotated[A | B, Field(discriminator="type")]` became `oneOf` with
  a `discriminator`. [observed: a 409 with two problem models]
- A `oneOf` of two such models without a `discriminator` became the union
  `ForgedRequest | NotAMember` in TypeScript, each with its literal `type`.
  [observed: for #451, openapi-typescript 7.13.0; the project has no `NotAMember` since #681]

### What the generated client makes of it

- openapi-typescript writes the media type as it stands:
  `content: { "application/problem+json": components["schemas"]["Problem"] }`.
  [observed: the generator on the renamed description]
- openapi-fetch types `error` from it without any option, because its default
  `Media` is any `${string}/${string}`. [source: ofetch-source] (index.d.ts,
  `createClient`, `FetchResponse`) [observed: `tsc --strict` accepted
  `error.type` as `string`]
- Narrowing it to `createClient<paths, 'application/json'>` breaks this:
  `error` becomes the map from media type to body. The helper type
  `ErrorResponseJSON` does the same, as its pattern `${string}/json` does not
  match `problem+json`. [observed: `tsc --strict`]
- At run time an error body is parsed as JSON whatever its content type ([the
  client's page](openapi-typescript-client.md#what-a-call-gives-back)):
  `application/problem+json` gave the object, and a plain-text 413 the string
  `"Content Too Large"`, although the type says an object. [observed: a Node
  26.15 script]
- `error` is the union over all declared error statuses, `default` included;
  the status code does not narrow it. [source: ofetch-source] [observed:
  `tsc --strict`]
- Checking `error.type` narrows a union of problem models with literal types.
  When the generic `Problem` (`type: string`) is in the union too, as it is
  with `default`, it stays in the narrowed type, and with extra members
  allowed the specific member reads as `unknown`. [observed: `tsc --strict`]
- On a route that declares no error, `error` is typed `undefined`. [observed:
  `tsc --strict`]

### For a program and for a person: four guidelines

- **Zalando** requires every endpoint to be able to answer problem JSON for
  4xx and 5xx, and tells clients not to rely on it, since infrastructure may
  answer otherwise. [source: zalando] (rule 176) The program reads `type`. It
  departs from the RFC on purpose: types are not meant to be resolved, and are
  relative references such as `/problems/out-of-stock`, because documentation
  URLs are "not very stable". [source: zalando] (rule 176)
- Its schema describes `title` and `detail` as written in English "for
  engineers", usually not suited to non-technical stakeholders, and "not
  localized". [source: zalando-problem] It documents errors with a `default`
  response of `application/problem+json`, plus explicit codes where a client
  can act on them. [source: zalando] (rule 151) Stack traces must not be
  exposed. [source: zalando] (rule 177)
- **Google AIP-193** has its own shape, `{"error": {code, message, status,
  details}}`. Every error must carry an `ErrorInfo` with `reason`
  (UPPER_SNAKE_CASE), `domain` and `metadata`; the pair (reason, domain)
  identifies the error, and every variable part of a message must be in
  `metadata`, so that no program parses text. [source: aip193] (ErrorInfo)
- There `message` is for developers; a text for users goes in a separate
  `LocalizedMessage` with its `locale`. [source: aip193] (Status.message,
  LocalizedMessage) The page contradicts itself on the language of
  `message`: the text says it should be English, the changelog entry of
  2023-05-17 says the service's native language. [source: aip193]
- **Microsoft Azure** uses `{"error": {code, message, target, details,
  innererror}}` and repeats `code` in the header `x-ms-error-code`. The
  top-level codes are part of the API contract; the other fields are not.
  [source: ms-azure] (Handling Errors) **Microsoft Graph** has the same shape,
  fixes `code` to the status phrase in camelCase, puts more specific codes in nested `innererror` objects, and has clients use
  the deepest one they understand. [source: ms-graph]
- Graph's `message` is an aid to developers, "not suitable for exposure to end
  users", and services SHOULD NOT localise it; a text for users goes in a
  property of its own. Its example has the client build "the client's own
  localized messaging" from the values sent beside the code. [source: ms-graph]
- All four therefore keep a stable code apart from the text, and all but Azure
  say the main text is written for developers. They differ on whether the server sends a
  user's text at all: Google has a place for it, Graph allows one, Zalando's
  schema has none. This compares the claims above.

### Python packages

Read as source and documentation, not run here. All dates are PyPI upload
dates. [source: pypi]

| Package | Latest | What it does |
| --- | --- | --- |
| `fastapi-problem` (on `starlette-problem` 0.14.0 and `rfc9457` 0.5.0, same authors) | 0.13.0, 2026-12-18; 51 releases since 2024-05 | Exception classes per status, handlers for all three kinds, rewrites the 422 and adds generic error responses in OpenAPI |
| `fastapi-problem-details` | 0.1.5, 2026-08-06; 6 releases since 2024-07 | `init_app`: the same handlers, and an inline `default` problem response |
| `fastapi-rfc9457` | 0.2.5, 2026-12-01; 8 releases since 2026-06 | One class per problem gives the exception, the body and the OpenAPI model; pages that document each `type`; parses problems in a Python client |

- By default all three put Pydantic's errors in
  `errors` with their `input`, so the echo described above stays. [source:
  pkg-fastapi-problem] (`request_validation_handler_`) [source:
  pkg-problem-details] (`handle_validation_error`) [source: pkg-rfc9457]
  (`validation_handler`) `fastapi-rfc9457` drops it with
  `strip_debug=True`. [source: pkg-rfc9457]
- For an unhandled exception, `fastapi-problem` puts `str(exc)` in `detail`
  and `fastapi-rfc9457` the class name and message, unless told otherwise;
  `fastapi-problem-details` sends a fixed sentence. [source:
  pkg-starlette-problem] (`_resolve`) [source: pkg-rfc9457]
  (`unhandled_handler`) [source: pkg-problem-details] (README, Unexpected
  errors handling)
- `fastapi-problem`'s own types are bare relative references such as
  `request-validation-failed`, which the RFC advises against. [source:
  pkg-fastapi-problem] (`request_validation_handler_`) [source: rfc9457]
  (§3.1.1)
- All three work through exception handlers, so answers made by middleware and
  the `Content-Length` 413 stay outside them. This follows from the claims
  above.

## Where this project departs from the subject

Decision [0017](../../decisions/0017-one-format-for-errors.md) chose RFC 9457,
and #441 builds it; [Errors](../errors.md) says what is built.

- The framework's own errors under `/api` are problems, and so are the
  answers of `forgery.py`, `login.py` and `app.py` listed above, whose bodies
  there are those of 22 December 2026. `oidc.py` still answers with pages.
- A 422 passes on only each error's `loc` and `type`: Pydantic's `msg` and
  `ctx` can quote the input too, as its `union_tag_invalid` does. [observed:
  a discriminated union given the tag `hunter2`, Pydantic 2.14.4, 23 December
  2026]
- The description is completed after FastAPI made it, by a subclass that
  extends `openapi()`, with the problem schemas added by hand. A route's
  `responses=` names a status and a description only, never a `model`, so no
  media type needs renaming.
- The `default` answer names a model whose `type` is only `about:blank`, so
  that it does not spoil telling the other types apart.

## Not covered

- The 413 when middleware reads the body, or in a mounted application, where
  FastAPI calls its stock handler directly. [unverified] The same script with
  such a middleware would settle it.
- The packages' real answers on FastAPI 0.168.3. [unverified] Running each
  against the table's cases would settle it.
- Whether the interactive page at `/api/docs` shows
  `application/problem+json` responses well. [unverified] Opening it with such
  a description would settle it.
- How generators for a native app treat `application/problem+json` and a
  `oneOf` with a discriminator. [unverified] Running the chosen generator on
  the description would settle it.
- What an MCP server should do with a problem document. [unverified] MCP's
  specification of tool errors would settle it.
- What the reverse proxy answers when the server is down. [unverified] A
  request through it with the server stopped would settle it.
