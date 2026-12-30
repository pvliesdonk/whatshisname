---
type: Reference
title: The API client's generated types and openapi-fetch
description: How openapi-typescript turns the server's OpenAPI description into the client's schema.ts, and how openapi-fetch calls the server with those types and reports what came back.
subject_version: "openapi-typescript 7.13.0, openapi-fetch 0.17.0, on Node 26.13 and TypeScript 6; the testing sections: the same, TypeScript 6.0.3, Pact's and PactFlow's documentation as read on 22 December 2026"
valid_for: "openapi-typescript 7.x, openapi-fetch 0.17.x"
generated:
  by: process:researching-references
  at: 2026-12-18T10:30:00+00:00
stale_after: 2027-06-18T10:30:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-18T11:00:00+00:00
  - by: process:researching-references
    at: 2026-12-19T14:00:00+00:00
  - by: process:researching-references
    at: 2026-12-22T18:26:00+01:00
status: stable
sources:
  - id: ots-intro
    title: openapi-typescript docs, Introduction
    resource: https://openapi-ts.dev/introduction
    accessed: 2026-12-18
  - id: ots-cli
    title: openapi-typescript docs, CLI (flags)
    resource: https://openapi-ts.dev/cli
    accessed: 2026-12-18
  - id: ots-source
    title: openapi-typescript 7.13.0 source, src/index.ts and src/transform/ (path-item-object, schema-object; read as dist/ in client/node_modules)
    resource: https://github.com/openapi-ts/openapi-typescript/tree/openapi-typescript%407.13.0/packages/openapi-typescript/src
    accessed: 2026-12-18
  - id: ots-changelog
    title: openapi-typescript CHANGELOG.md (read in client/node_modules)
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-typescript%407.13.0/packages/openapi-typescript/CHANGELOG.md
    accessed: 2026-12-18
  - id: ofetch-intro
    title: openapi-fetch docs, Introduction
    resource: https://openapi-ts.dev/openapi-fetch/
    accessed: 2026-12-18
  - id: ofetch-api
    title: openapi-fetch docs, API (createClient options)
    resource: https://openapi-ts.dev/openapi-fetch/api
    accessed: 2026-12-19
  - id: ofetch-source
    title: openapi-fetch 0.17.0 source, src/index.js and src/index.d.ts (read in client/node_modules)
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-fetch%400.17.0/packages/openapi-fetch/src/index.js
    accessed: 2026-12-19
  - id: ofetch-changelog
    title: openapi-fetch CHANGELOG.md (read in client/node_modules)
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-fetch%400.17.0/packages/openapi-fetch/CHANGELOG.md
    accessed: 2026-12-18
  - id: ofetch-testing
    title: openapi-fetch 0.17.0 docs, Testing (docs/openapi-fetch/testing.md)
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-fetch%400.17.0/docs/openapi-fetch/testing.md
    accessed: 2026-12-22
  - id: pact-intro
    title: Pact docs, Introduction (What is contract testing?; Consumer Driven Contracts; Provider contract testing)
    resource: https://docs.pact.io/
    accessed: 2026-12-22
  - id: pact-goodfor
    title: Pact docs, What is Pact good for?
    resource: https://docs.pact.io/getting_started/what_is_pact_good_for
    accessed: 2026-12-22
  - id: pactflow-schemas
    title: PactFlow, Contract testing using JSON schemas and Open API (Part 1)
    resource: https://pactflow.io/blog/contract-testing-using-json-schemas-and-open-api-part-1/
    accessed: 2026-12-22
  - id: pactflow-bdct
    title: PactFlow, Bi-Directional Contract Testing (product page, Frequently Asked Questions)
    resource: https://pactflow.io/bi-directional-contract-testing/
    accessed: 2026-12-22
  - id: robinson-cdc
    title: "Ian Robinson, Consumer-Driven Contracts: A Service Evolution Pattern (martinfowler.com, 12 June 2006)"
    resource: https://martinfowler.com/articles/consumerDrivenContracts.html
    accessed: 2026-12-22
---

# The API client's generated types and openapi-fetch

This page records what `openapi-typescript` writes into `client/src/lib/api/generated/schema.ts` from the server's OpenAPI description, and what `openapi-fetch` does when the client calls the server with those types: how a call is addressed, and what it gives back for each kind of answer. It leaves out the generator's options this project does not pass, openapi-fetch's middleware other than `onResponse`, request bodies and query serialisers, none of which the client uses yet. `client/src/lib/api/client.ts` and the `Makefile`'s `api-client` and `contract` targets depend on it, and so does the `changing-the-api` skill.

## Scope

- Covers: the interfaces the generator emits, how an operation id is used, optional and required properties, OpenAPI versions, the header, whether the output is stable; openapi-fetch's addressing, result object, and its handling of error statuses, network failures, non-JSON and empty bodies, `baseUrl` and `fetch`; what the types check in the client's tests, and what published practice calls a contract test between the server and the client (added 22 December 2026).
- Does not cover: generator flags beyond `--default-non-nullable`, openapi-fetch middleware other than `onResponse`, `parseAs` values other than the default, request bodies and parameters as sent.
- Depended on by: `client/src/lib/api/client.ts` (`createApi`, `readVersion`), `client/src/routes/[[campaign]]/[[entity]]/+page.ts`, `Makefile` (`generate-api-schema`, `api-client`, `contract`), `client/eslint.config.js` (the restricted imports), `.agents/skills/changing-the-api/SKILL.md`.

The client's own tests are Vitest tests, which `[pins: ...]` cannot name (the checker accepts only pytest paths). Where one asserts a claim, it is named in prose: "asserted by" and the test's title in `client/src/lib/api/client.test.ts`.

## Claims

### What the generator writes

- openapi-typescript reads OpenAPI 3.0 and 3.1; OpenAPI 2.x is supported only by versions 5.x and earlier. [source: ots-intro] Given a `swagger: "2.0"` document, 7.13.0 stops with "Unsupported Swagger version: 2.x. Use OpenAPI 3.x instead." [observed: the generator on a scratch two-line Swagger 2.0 document in a temporary directory] The server's description is OpenAPI 3.1.0. [observed: uv run python -m scripts.export_openapi at d7305b7]
- The output always declares `paths`, `webhooks`, `components`, `$defs` and `operations`, even when the document has no webhooks or `$defs` (then each is `Record<string, never>`), and `components` lists all its sections, `never` where empty. [observed: the generator on the server's description at d7305b7, whose output is the committed schema.ts less its two header lines]
- Each path item under `paths` lists all eight methods; those the document lacks are `?: never`. [observed: the same run]
- An operation with an `operationId` is written once, under that id as a key of `operations`, and its method under `paths` is a reference to it, such as `get: operations["read_version"]`. An operation without one is written inline under `paths`. [source: ots-source] (path-item-object, the `operationId` branch) [observed: a scratch 3.1 document with one operation of each kind] The server's ids are its route functions' names. [pins: tests/api/test_app.py::test_an_operation_id_is_the_name_of_its_route_function]
- Two operations with one `operationId` are both written as `operations` keys without any warning from the generator, and TypeScript then fails on the file with TS2300, "Duplicate identifier". [observed: the generator and tsc --strict on a scratch document with two operations named alike] The server already turns FastAPI's duplicate-id warning into a test failure (`filterwarnings = ["error"]` in `pyproject.toml`). [pins: tests/api/test_app.py::test_two_routes_with_one_function_name_are_warned_about]
- Renaming an operation id changes only the `operations` key and the reference to it; a call by path, `api.GET('/api/version')`, still type-checks. [observed: the server's description with read_version renamed by sed, regenerated, and a two-line caller checked with tsc --strict]
- The file starts with a comment that says it "was auto-generated by openapi-typescript" and asks for no direct changes. [source: ots-source] (`COMMENT_HEADER` in src/index.ts) The `Makefile` puts the two SPDX lines in front of it.

### Optional, required and default

- A property listed in its schema's `required` is required; one not listed is optional (`?`). A 3.1 `anyOf` with `null`, and a 3.0 `nullable: true`, add `| null` to the type without making the property required. [observed: scratch 3.1 and 3.0 documents in a temporary directory]
- `--default-non-nullable` defaults to `true` in 7.x, and makes a property with a `default` required (no `?`). The docs except parameters from it. [source: ots-cli] (Flags) [source: ots-changelog] (7.0.0, "Breaking", `defaultNonNullable` now defaults to `true`) The project passes no flag, so the default applies.
- The exception is decided by where the generator is in the document, not by how a schema is used: a property with a default stays optional only when written under `parameters`, `requestBody` or `requestBodies`. [source: ots-source] (schema-object, the `optional` test on `options.path`) A schema in `components/schemas` that an operation's request body references is written with its defaulted property required, so the client has to send it. [observed: a scratch 3.1 document whose `Thing` has `size` with `default: 1`, used as a request body through `$ref`; output `size: number`, and `size?: number` with `--default-non-nullable=false`]

### Is the output stable

- The same document, generated twice by the same version, gives byte-identical output, and the description of d7305b7 gives exactly the committed schema.ts. [observed: two runs on the server's description compared with cmp, and diff against schema.ts less its header, at d7305b7]
- Paths are written in the document's order, not sorted (the CLI's `--alphabetize` sorts, and is not passed). [observed: a scratch document with `/b` before `/a` kept that order] [source: ots-cli] (Flags) So moving routes around in the server changes `schema.ts` with no change to the API.
- A generator release can change the output for an unchanged document: 7.10.1 fixed multi-line JSDoc comments, and 7.7.2 stopped removing `null` from a type with a default. [source: ots-changelog] (7.10.1, 7.7.2) A `make contract` failure after a Renovate bump of `openapi-typescript` can therefore come from the generator, not from the server.
- openapi-typescript declares a peer dependency on TypeScript `^5.x`; `client/package.json` overrides it with the project's TypeScript 6. The output under TypeScript 6 matched the committed file. [observed: client/node_modules/openapi-typescript/package.json, and the d7305b7 diff above] There is no `redocly.yaml`, so no configuration file changes the output. [observed: ls of the repository root and client/]

### How openapi-fetch calls the server

- A call is addressed by path and method: `GET(path, init)`, `POST(...)` and so on, where the path must match a key of `paths` literally. There is no call by operation id. [source: ofetch-intro] (Basic usage) [source: ofetch-source] (the methods `createClient` returns)
- The URL is `baseUrl` followed by the path, with one trailing slash taken off `baseUrl`. [source: ofetch-source] (`createFinalURL`, `removeTrailingSlash`) Asserted by `asks the version route at the base address`.
- `fetch` defaults to `globalThis.fetch`, and openapi-fetch calls it with a `Request` it built, plus a second argument that is `undefined` unless `requestInitExt` is set under Node. [source: ofetch-source] (`coreFetch`) [source: ofetch-api] (Options) The typed option is `(input: Request) => Promise<Response>`, which `ApiOptions.fetch` in client.ts repeats. [source: ofetch-source] (index.d.ts, `ClientOptions`)
- `createClient`'s `headers` option is merged into every request's headers, before the call's own `headers` and `params.header`, a later value replacing an earlier one and `null` removing one. [source: ofetch-source] (`coreFetch`, `mergeHeaders`) Asserted by `marks every call as the notebook's own`.
- The `Request` is built with the global `Request` before `fetch` is called, so with `baseUrl: ''` the URL is relative. Under Node that throws a TypeError ("Failed to parse URL") before the given `fetch` runs. [observed: a Node 26 script calling the installed openapi-fetch with baseUrl ''] In a browser the Fetch standard resolves a relative URL against the page's base URL; that this holds for the client's own-origin default is [unverified]: a Playwright run of the built client against the server would settle it. Since #262 the client's default is `baseUrl: '.'`, so it asks `./api/...`; in Chromium that resolves against the page, at the root and under `/tracker/`, asserted by both tests in `client/e2e/page.spec.ts`.

### What a call gives back

- Every method resolves to `{ data, error, response }`: `data` for a 2xx, `error` for a 4xx, 5xx or default response, and `response` the original `Response`. [source: ofetch-intro] (Basic usage) The type makes `data` and `error` exclusive. [source: ofetch-source] (index.d.ts, `FetchResponse`)
- A non-2xx answer does not throw. Its body is read as text and parsed as JSON when it can be, else kept as the text. [source: ofetch-source] (`coreFetch`, "handle errors") The body's `Content-Type` plays no part, so an `application/problem+json` is parsed too. [source: ofetch-source] (`coreFetch`, "handle errors") [observed: a Node 26 script: a 404 JSON body gave the object, a 502 text body gave the string] Asserted by `names the status when the server answers with an error` and `names the status of an error whose body is not JSON`.
- `error` is not a reliable test for failure: a non-2xx answer to a HEAD, or with `Content-Length: 0` (not chunked), gives `error: undefined`, and an empty body without a length gives the empty string. [source: ofetch-source] (`coreFetch`, "handle empty content") `response.ok` is the test that always holds, and client.ts uses it.
- A failure of `fetch` itself is thrown as it came, after any `onError` middleware. [source: ofetch-source] (`coreFetch`, the `catch` around `fetch`) [observed: a fetch rejecting with TypeError gave a thrown TypeError] Asserted by `says the server could not be reached when the request fails`.
- A 2xx answer with status 204, to a HEAD, or with `Content-Length: 0` (not chunked) gives `data: undefined` without reading the body. [source: ofetch-source] (`coreFetch`, "handle empty content") [source: ofetch-changelog] (0.17.0, chunked) A 2xx with no `Content-Length` and an empty body also gives `data: undefined`. [source: ofetch-changelog] (0.15.2) [observed: a Node 26 script, for 204, an empty 200, and a 200 with Content-Length 0] Asserted by `says the answer was unreadable when a success is empty`.
- A 2xx whose body is not JSON makes the call reject with a SyntaxError, whatever its `Content-Type`: with no `Content-Length` from `JSON.parse` on the text, with one from `response.json()`. [source: ofetch-source] (`getResponseData`) [observed: a Node 26 script, an HTML 200 with and without Content-Length, both SyntaxError] This is what client.ts's comment says. Asserted by `says the answer was unreadable when a success is not JSON`, for the case without a length only.
- Middleware is an object with `onRequest()`, `onResponse()` and `onError()`, registered with `client.use(...)` and removed with `client.eject(...)`; `onResponse` returning `undefined` leaves the response untouched. [source: ofetch-api] (Middleware)
- `onResponse` runs after the `fetch` the client was given (the default `globalThis.fetch` or one passed to `createClient`), for every response whatever its status; error statuses are meant to be checked there, since `onError` sees only a failure of `fetch` itself. [source: ofetch-source] (`coreFetch`, the loop over `onResponse` after `fetch`; read in the installed 0.17.0 `dist/index.mjs` on 19 December 2026) [source: ofetch-api] (Middleware, Error Handling) Asserted by `is told when any call finds nobody logged in` and `is not told about any other answer` (`client/src/lib/api/client.test.ts`).
- `onResponse` may be async: `coreFetch` awaits it, and reads the answer's body only afterwards, from the same `Response`. A middleware that reads the body itself takes it from the call, whose own read then fails, so it reads a `response.clone()`. [source: ofetch-source] (`coreFetch`, the `await` in the loop over `onResponse` and the reads after it; `dist/index.mjs`, 23 December 2026) [observed: with `response.json()` in place of `response.clone().json()` in client.ts, the calls answered with a 401 gave `unreachable`, 23 December 2026] Asserted by `is told when any call finds nobody logged in`.
- A 2xx whose body is the JSON `null` gives `data: null`, which client.ts's `data === undefined` test lets through as a success. [observed: a Node 26 script with a 200 body of null]

### Testing the client against the description

- openapi-typescript 7.13.0 has a `--check` flag, "Check that the generated types are up-to-date". [observed: `openapi-typescript --help`] It fails on this repository's `schema.ts`, because the `Makefile` puts the SPDX lines in front of the generator's output; the same file without those lines passed. [observed: `--check -o` against a copy of `schema.ts` with and without its first three lines, 22 December 2026] `make contract` regenerates the file and compares it with `diff` ([the server's page](fastapi-openapi.md#testing-the-description-and-the-contract-with-the-client)).
- openapi-fetch's testing page passes a spy as the client's `fetch` to check the requests it sends, and "highly" recommends Mock Service Worker for answers; neither example types the answer's body with the generated types. [source: ofetch-testing] (Mocking Requests, Mocking Responses) This repository injects a `fetch` that answers `Response` objects written in the test; how and at which size is on [the client component tests page](client-component-tests.md#doubles-for-the-network-and-the-generated-client).
- Such a double's body is not checked against `schema.ts`: `Response.json` takes `data: any`, and the injected `fetch` returns a plain `Response`. A `fetch` answering `{ name: 42, versoin: true }` to `readVersion` passed `tsc --strict`, while a deliberate type error in the same file was reported. [source: ofetch-source] (index.d.ts, `ClientOptions`) [observed: a scratch file importing `client.ts`, checked with the client's TypeScript 6.0.3, 22 December 2026]
- What the types do check is the client's own code: a call names a key of `paths`, and code reading `data` reads the generated response type, so a change `make contract` brings into `schema.ts` fails `tsc` where the client's code uses what changed. [source: ofetch-intro] (Basic usage) [observed: a scratch file reading `answer.value.versoin` from `readVersion` failed `tsc --strict` with TS2551, 22 December 2026] The tests' hand-written answers keep the old shape until someone changes them, except the server's refusal of a request without a login: `client/tests/support/problems.ts` gives it the generated type, so that a change to it fails the type check.

### What published practice calls a contract test here

- Pact defines contract testing as "checking each application in isolation to ensure the messages it sends or receives conform to a shared understanding that is documented in a 'contract'", commonly by checking "that all the calls to your test doubles return the same results as a call to the real application would". [source: pact-intro] (What is contract testing?) Fowler's ContractTest and the other sources' meanings are on [the ported page](test-sizes-and-levels.md#integration-and-contract-tests).
- Pact's contracts are consumer-driven: they come from running the consumer's tests, so "only parts of the communication that are actually used by the consumer(s) get tested", and, unlike a schema "which is a static artefact that describes all possible states of a resource", a Pact contract is "contract by example". [source: pact-intro] (Consumer Driven Contracts)
- Pact notes that other literature calls a check that a provider's behaviour conforms to its own description, such as an OpenAPI document, "provider contract testing": it keeps code and description in step, but "does not provide any test based assurance that the consumers are calling the provider in the correct manner". [source: pact-intro] (Provider contract testing)
- Pact lists where it is most valuable: one team or organisation controls both sides, both are under active development, the provider controls its answers' data, consumers' needs drive the provider, and there are few enough consumers for the provider to manage each relationship; it is not for "Functional testing of the provider", which "the provider's own tests should do". [source: pact-goodfor] (What is Pact good for?; What is it not good for?)
- PactFlow separates a schema test, which "asserts that a single system is compatible with a schema (such as an OAS) at a point in time", from a contract test between two systems. Among schema-based tests' drawbacks it lists that a schema cannot say which inputs give which status, that being "not incompatible with the spec" is not implementing it, and that consumers who generate types from a schema "naturally consume all of the available API surface area", so a provider cannot tell what each consumer needs. [source: pactflow-schemas] (Specification vs Schema vs Contract; Schema-based contract tests: cons)
- PactFlow's bi-directional contract testing compares a consumer's contract, captured from its mocks (Mock Service Worker among them), with a provider's OpenAPI description, and asks the provider to "ensure that your OAS is compatible with your code"; it is a PactFlow feature, not in the open-source Pact Broker. [source: pactflow-bdct] (Frequently Asked Questions)
- Robinson's provider contract is "closed and complete" with respect to what the provider offers, and a consumer contract is "open and incomplete", the subset one consumer expects; "document schemas are only a portion" of a provider contract. [source: robinson-cdc] (Provider Contracts; Consumer Contracts; Consumer-Driven Contracts)
- This page's reading of the claims above, not a source's: `make contract` keeps the client's types in step with the description, and FastAPI's response validation keeps a called route with a response model inside it ([the server's page](fastapi-openapi.md#testing-the-description-and-the-contract-with-the-client)); together they are the provider-side check Pact describes as "provider contract testing". Nothing checks the client's hand-written answers against the server, which is what Pact and Fowler call a contract test. Choosing a tool for tests generated from the description is #22's.

## Where this project departs from the subject

- client.ts gives back an `Answer` and never throws, unlike openapi-fetch, which throws on a network failure and on a non-JSON success. It tells the two apart by `instanceof SyntaxError`; a failure of `fetch` that is itself a SyntaxError would read as unreadable.
- The generator's raw output is never committed as written: the `Makefile` adds the SPDX header in front of the generator's own (`docs/design/reference/reuse.md`).

## Not covered

- Whether a relative `baseUrl` resolves against the page in browsers other than Chromium, which the browser tests run (`client/e2e/page.spec.ts`).
- How FastAPI's input and output schemas (`-Input`, `-Output` names) meet the defaulted-property rule above; a server model with a default and a request body would settle it.
- `parseAs`, request bodies, path and query serialisation: the client does not use them yet. Of the middleware it uses only `onResponse`.
