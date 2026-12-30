---
name: changing-the-api
description: Use when adding, changing or removing a route, a request or response shape, an operation id, or a docstring of a route or model in the server's API (src/whatshisname/api/), or when the CI job "Contract (API client)" or `make contract` fails.
---

<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->

# Changing the API

The client reaches the server only through types generated from the server's API description, committed in `client/src/lib/api/generated/schema.ts`. `make contract` regenerates them and fails on any difference, so every API change lands together with the client change that follows it.

## Steps

1. Change the server in `src/whatshisname/api/`, test first. Every route lives under `/api/`, on the router of `_api_router` in `app.py` or one included in it, which refuses a query parameter the description does not name; one in a campaign hangs on `campaign_router`, or, when an admin who is not part of the campaign may ask it too, on `member_or_admin_router` beside it, and is then named in `FOR_AN_ADMIN_TOO` of `tests/api/test_who_may_ask.py`, with the reason; one that only an admin may ask hangs on `admin_router` in `admins.py`. One outside a campaign, the admin's included, is named in `OUTSIDE_A_CAMPAIGN` of `tests/api/test_who_may_ask.py`, under the kind that says whom it is for (`Kind.FOR_ADMINS` for the admin's), with the reason. How a route reads the database, and the envelope it answers in: `docs/design/api.md`, A route that reads; how one writes, and what its body must carry: A route that writes, there. An error it answers is a problem; a new type of error gets its section in `docs/design/errors.md`. The refusals of the login, of a forged request and of a change in an archived campaign are described for every route that gives them, without your naming them; that of a user who is not part of the campaign is the 404 for a campaign there is not, which both routers of a campaign list, and that of a user who is no admin the 403 `not-an-admin`, which `admin_router` lists; an error of the route's own that says no more than its status goes in `responses=` as a status and a description, without a `model`; one with a type of its own goes there with its problem as the `model` (`docs/design/errors.md`, In the API's description).
2. Name the route function for what the client will call it: its name is the operation id (`read_version`). Pass neither `operation_id=` nor `name=` to the route decorator; either overrides that name. Two routes with one name only make FastAPI warn, and `make api-client` still succeeds; the tests fail on it because `pyproject.toml` turns warnings into errors.
3. Run `make api-client`. Never edit `schema.ts` by hand.
4. Read the diff of `schema.ts`: it is the API change as the client sees it. A removed or renamed field there breaks every client that still reads it. Look for these, which change it without looking like an API change:
   - Route and model docstrings and field titles are comments in `schema.ts`, so editing one alone changes it.
   - A model whose input and output schemas differ (a computed field, say) becomes two types, `Name-Input` and `Name-Output`, and the client's type name changes.
   - A model sharing its class name with one in another module renames both to module-qualified names.
   - A field with a default, in a model a request body uses, is required in the client's type: the client must send it.
5. Follow the change in the client:
   - Add or change the call in `client/src/lib/api/client.ts`, the one module that calls the server. Name the call after the operation id (`readVersion`); openapi-fetch calls by path and method, so only this convention keeps the two together. Give back an `Answer` rather than throwing.
   - Export from there any type a page needs; other code does not import `openapi-fetch` or `generated/`, and lint refuses it.
   - A page gets its data in its load function, through the `fetch` SvelteKit hands it: `createApi({ baseUrl: apiBaseUrl(), fetch })`.
6. When the route names something new in its address, query or body, give the generated tests one that exists: `docs/design/testing.md`, Tests generated from the API's description.
7. Run `make check`; it includes `make contract`. Commit `schema.ts` with the server change, in the same pull request.

## When `make contract` fails

It prints the difference between the committed types and the generated ones; the pre-commit hook runs it too, when a commit stages a file under `src/` or the generated types. Run `make api-client`, check the diff as in step 4, and commit it. If the difference is in a part you did not mean to change, find its cause before committing the result:

- the server's code, docstrings included, or the order its routes are registered in;
- an update of FastAPI or Pydantic, which can change the API description with no change here;
- an update of `openapi-typescript`, which can write different types for the same description.

An update by Renovate fails the contract job on its own pull request; regenerate on its branch, and commit the result there.

## Where things are

- `scripts/export_openapi.py`: writes the API description from the application, with no server running.
- `Makefile`, `api-client` and `contract`: run the export and the generator (`openapi-typescript`), and add the header lines.
- `client/src/lib/config.ts`: the API's base address, `VITE_API_BASE_URL` at build time, or the page's own origin when unset.
- How FastAPI builds the description: `docs/design/reference/fastapi-openapi.md`. How the generator writes the types and how openapi-fetch calls with them: `docs/design/reference/openapi-typescript-client.md`.
- `make serve-api` and `make serve-client`: the server, and the client's dev server, which passes `/api` on to `API_PROXY_TARGET` (default `http://127.0.0.1:8000`, where `make serve-api` listens).
