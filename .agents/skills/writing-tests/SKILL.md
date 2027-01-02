---
name: writing-tests
description: >-
  Use before writing, changing or deleting a test, fixture or conftest under tests/ or client/, with pytest, Vitest, Svelte components or Playwright: the level at which to test a behaviour, when a browser test is justified, what a small test may use and which shared fake replaces each kind of I/O, test doubles, time, parametrize and property tests, regression tests for bug fixes, test isolation, which tests run on a pull request, the commands, and what the coverage gate is for. Applies alongside any test-first workflow: that workflow decides when you write a test, this skill decides its shape.
---

# Writing tests

Write the smallest test that checks one behaviour: at the lowest level that
can observe it, in one process and one thread, with shared fakes in place of
I/O. The decisions behind these rules are in `docs/design/testing.md`; the
external practice is in
`docs/design/reference/test-sizes-and-levels.md` and
`docs/design/reference/unit-test-design-and-doubles.md`, and for this
repository's stack in `fastapi-in-process-tests.md`,
`client-component-tests.md`, `sveltekit-static-testing.md` and
`playwright-browser-tests.md` beside them.

## 1. Choose the level

- Test each condition of a behaviour once, at the lowest level that can
  observe it: normally the module, class or function that owns the
  behaviour.
- Before adding a test, search `tests/` and `client/` for one that already
  asserts the same condition at a lower level. If one exists, do not add a
  higher-level copy.
- Test a unit through the interface it offers its callers, including units in
  modules whose names start with `_`. Never assert on another unit's private
  attributes, and never patch the unit's own private helpers.
- A test through a facade or composition root (the object that wires the
  units together) checks wiring: one test per wiring path, not one per
  condition.
- An API test (an application from `create_app`, through the `client`
  fixture of `tests/api/conftest.py`) or a CLI test (the `whatshisname`
  command) checks only what exists at that layer: the route or command is
  registered and reachable, its argument validation, the shape of its
  response or output, and how each outcome maps to a status or an error.

In the client:

- Test logic in `.ts` and `.svelte.ts` modules by calling it, without a
  component. Before writing a component test, ask whether the logic belongs
  in a module and test it there (`client-component-tests.md`, Where Svelte
  puts a behaviour).
- A component test renders the component in jsdom with
  `@testing-library/svelte` and checks its contract: what it renders for its
  props, how it answers an interaction, and its error, loading and empty
  states, not its state variables or CSS classes (same section). Find
  elements by role first (`getByRole`) and by test id last (Testing Library:
  what a test looks for). `user-event` and jest-dom are not installed, so the
  tests fire events with `fireEvent` and assert with plain `expect`; no
  design document records why (Where this project departs from the subject).
- Test a route's `+page.svelte` or `+layout.svelte` by rendering it with
  `data` and `params` as props, a page of a campaign in its layout
  (`client/tests/support/PageInLayout.svelte`), and a universal `load` function by calling
  it with a `fetch` of the test's own (`sveltekit-static-testing.md`,
  Routes, layouts and load functions outside the router).
- Write a browser test (Playwright, `client/e2e/`) only for what jsdom cannot
  show: layout and sizes, focus rings, motion, moving between routes and
  focus after a navigation, the built page served under a path prefix, the
  manifest and icons, and the quality floor (`sveltekit-static-testing.md`,
  Which kind of test shows what; `client-component-tests.md`, What jsdom
  shows and what only a browser shows). Check what the page shows, not
  implementation details, and find elements by role
  (`playwright-browser-tests.md`, What a browser test is for; Locators,
  assertions and waiting).
- Run a check again in another state, colour scheme, motion setting or engine
  only where its result can change with that factor: most failures come
  from one factor or from two interacting (`playwright-browser-tests.md`,
  Combinations: published practice). That page's table, Which check depends
  on which factor, records the evidence for the quality floor's checks.
  `quality-floor.spec.ts` keeps every combination; whether a dark run may keep
  fewer checks is not decided (#423).

## 2. Make the test small

A small test runs in one process and one thread. It does not sleep, start a
subprocess, open a socket, or touch the disk except through an in-memory
stand-in. Write a small test unless the behaviour under test is itself the
I/O.

- Mark every test you add or change with its size: `@pytest.mark.small`,
  `@pytest.mark.medium` or `@pytest.mark.large`. A test without one fails
  collection (`require_size = true` in `pyproject.toml`). In Vitest the size
  is a tag, `{ tags: ['small'] }` on the `describe` or the test;
  `client/tests/support/size-runner.ts` fails a run with a test that has no
  size or two. A Playwright test is large and carries `{ tag: '@large' }`;
  nothing checks that tag yet (#108).
- A test marked `small` fails when it starts a subprocess, opens a network
  socket, starts a thread or calls `time.sleep` (`tests/support/size_guard.py`).
  The guard does not see disk access, so a small test that opens, lists or
  changes a file outside code and installed packages, `tmp_path` included,
  passes it and is still not small. When it fails, replace the I/O with a
  double, or mark the test `medium` if the I/O is the behaviour.
- In Vitest, a test tagged `small` fails when it waits on a real timer,
  starts a child process or a worker thread, opens a network socket or calls
  the global `fetch` (`client/tests/support/small-guard.ts`); it does not
  see disk access either. A component test in jsdom is `medium` (foundation
  design, section 7): Svelte's delegated events and jsdom's focus handling
  set real timers of their own (`client-component-tests.md`, What size a
  jsdom component test is).
- Pass the unit content, not paths: a unit that parses or transforms text
  takes `str` or `bytes` in its test.
- Replace each kind of I/O with its shared double:

  | I/O | Shared double |
  |-----|---------------|
  | the HTTP server in front of the application | httpx2's `AsyncClient` over `ASGITransport(app=create_app(...))`, the `client` fixture of `tests/api/conftest.py`; not Starlette's `TestClient`, which starts a thread (`fastapi-in-process-tests.md`, Which client starts a thread) |
  | the login service (an OpenID Connect provider) | `tests.fakes.oidc_provider.FakeOidcProvider`, whose `transport` (an `httpx2.MockTransport`) the test passes as the login's `transport`; it has no contract suite yet (`python-web-auth-libraries.md`, Testing the login without a login service) |
  | the login, in a test that is not about it | `tests.support.login.AS_DEVELOPER`, a developer's fixed name; `WITHOUT_A_LOGIN_SESSION` for a refusal, which reaches no login service. Neither records a user unless the application gets a database, the `database` fixture of `tests/conftest.py`, which makes the test medium |
  | the clock or a wait | `tests.fakes.clock.FakeClock`, through the unit's `clock` parameter (a `Callable[[], float]` that defaults to `time.monotonic`, as in `OidcLogin`); it shares one test with `time.monotonic` (`tests/api/test_login_sessions.py`); `tests.fakes.clock.FakeWallClock` for a moment, as in `record_change` and `LoginSessions`; or a `threading.Event` the test sets |
  | the network, for the generated API client | a `fetch` function passed to `createApi({ baseUrl, fetch })` that answers `Response` objects and keeps the requests (`client/src/lib/api/client.test.ts`); a route's `load` gets one in its event (`client/src/routes/[[campaign]]/layout.test.ts`). A server with a campaign is `serving()` from `client/tests/support/campaign.ts`, which also adds the entities it is sent, with their first entries, adds text to a journal, corrects entities and entries, makes the new entities that any of these texts mentions, starts sessions as the server does, adds members by their name, with a user, a username to wait for or neither, adds lists, corrects a list's name and whether it has a checkbox, moves it, archives it and brings it back, corrects a member's name, archives members and brings them back, links a user to a member and unlinks one (and stops giving the campaign once the user has no member in use there), has a member wait for a username and takes that away, corrects a campaign's name and the number of its first session, archives a campaign and brings it back, gives the users to link to a member, makes a campaign with its first member for an admin, gives an admin every user, every campaign and the members of each, lets them change these and the name of each and gives them the users to link there, whether they are part of it or not, and answers the titles that match. A refusal without a login is `notLoggedIn()` from `client/tests/support/problems.ts`, or its `NOT_LOGGED_IN` for `route.fulfill` in a browser test, never a bare 401, and one of what only an admin may ask is `notAnAdmin()`; the refusals of a write are beside it (`noSuchCampaign()`, `noSuchList()`, `savedBefore()`, `sessionMovedOn()`, `changedSince()`, `usernameWaitedFor()`, `listNameTaken()`, `lastListInUse()`, `noSuchPlace()`, `campaignArchived()`). Other answers are not checked against `schema.ts` (`openapi-typescript-client.md`, Testing the client against the description) |
  | timers and the date, in Vitest | fake timers, `vi.useFakeTimers()` and `vi.setSystemTime()`, installed before the code under test runs |
  | a dialog's `showModal()` and `close()`, and `scrollIntoView()`, which jsdom lacks | `standInForDialogs()` from `client/tests/support/dialog.ts` |
  | `navigator.clipboard`, which jsdom lacks | `standInForClipboard()` from `client/tests/support/clipboard.ts`; in a browser test, `allowCopying()` from `client/e2e/clipboard.ts` |
  | `document.execCommand('insertText')`, which jsdom lacks | `standInForInsertText()` from `client/tests/support/insert-text.ts`; only a browser test shows what it leaves to undo |
  | `window.visualViewport`, which jsdom lacks | `FakeVisualViewport` from `client/tests/support/viewport.ts` |
  | `window.matchMedia`, which jsdom lacks | `mediaQueries()` from `client/tests/support/media.ts`, a phone's window without reduced motion unless told otherwise |
  | `window.CloseWatcher`, which jsdom lacks | `FakeCloseWatcher` from `client/tests/support/close-watcher.ts` |
  | `window.ResizeObserver`, which jsdom lacks | `FakeResizeObserver` from `client/tests/support/resize.ts` |
  | what the main page needs of a browser, which jsdom lacks | `setUp()` and `tearDown()` from `client/tests/support/page.ts`; put a test of the page in the file beside it that is named after what it checks, as `page-moving.svelte.test.ts`, or in a new one |
  | the browser's storage | Node's own `sessionStorage` in a small test, jsdom's `localStorage` in a component's; one that refuses or has no room, and what another tab writes, are `refused()`, `full()` and `FakeWindow` from `client/tests/support/storage.ts`; in a browser test, `refuseToKeep()` from `client/e2e/campaign.ts` |
  | `$app/navigation` and `$app/state`, outside a started app | `navigation` and `state` from `client/tests/support/navigation.ts`, which says how a test file puts them in place with `vi.mock`; or a component that reads `page` takes the address or the parameters as props (`sveltekit-static-testing.md`, Routes, layouts and load functions outside the router) |
  | a server a browser test does not control | `page.route` with `route.fulfill` (`playwright-browser-tests.md`, What a browser test is for) |

- When the shared fake does not exist yet, add it to `tests/fakes/` (in the
  client, `client/tests/support/`) and run it through the real
  implementation's contract suite in the same PR. Never define a fake inside
  a single test file.
- An API test through `ASGITransport` stays small only while every route,
  dependency and override the request runs through is an `async def` and it
  serves no file: FastAPI runs a `def` one in a thread pool, and serving the
  client build starts a thread too, which makes the test medium
  (`fastapi-in-process-tests.md`, Which client starts a thread).
- When the unit reaches I/O directly, give it a seam (a constructor argument
  or parameter for the collaborator) and pass the double through it. When the
  seam is more than a local change, write the test at medium size and name
  the missing seam in the PR body.
- A small test finishes in under 100 ms; nothing measures it, since the guards
  check resources and the 300-second timeouts bound hangs, not speed. A
  slower one is doing hidden I/O or work that belongs in a different test; when the work is the point, as in an
  exhaustive sweep, mark the slow cases `medium` and keep the fast ones small.

Write a medium test only when the behaviour is the I/O itself: the
`whatshisname` command in a subprocess, the client build served from disk,
the repository's own files, a localhost server. Tests that need a browser
are large: the Playwright tests in `client/e2e/`; the server has no large
test. CI runs large tests after merge, on `main` and on a manual run, and of
pull requests only on Renovate's; `AGENTS.md`, Hard PR Acceptance Gates, 7,
says when to run them yourself, with `make test-browser`.

## 3. Test doubles

Use the first that fits:

1. The real collaborator, when it runs in-process without I/O.
2. The shared fake from `tests/fakes/` or `client/tests/support/`.
3. A stub that returns canned values, when no fake fits.
4. An interaction assertion (`assert_called_once_with`, `toHaveBeenCalledWith`
   and the like), only when the call itself is the behaviour under test.

Pass doubles in through the unit's constructor or parameters. Use
`monkeypatch.setattr`, or `vi.mock` and `vi.spyOn` in Vitest, on project code
only when no seam exists, and then name the missing seam in the PR body.

## 4. Time

- Never call `time.sleep` in a test. Wait on an `Event`, a future or a
  condition with a timeout.
- In Vitest, never wait on a real timer: install fake timers and advance
  them (`vi.advanceTimersByTime`, `vi.runAllTimers`). In Playwright, never
  call `page.waitForTimeout`: wait through locators and web-first
  assertions (`await expect(locator).toBeVisible()`), and set the time with
  `page.clock` (`client-component-tests.md`, Timers and the clock;
  `playwright-browser-tests.md`, Locators, assertions and waiting).
- Never assert on elapsed wall-clock time. Assert on the observable outcome,
  or inject a clock and assert on what it was asked.
- An asyncio deadline, timeout or sleep runs on the real event loop: mark
  its test `medium`, keep the waits short, and end them on an `Event` or a
  future where you can. There is no virtual loop time.
- The one exception is a regression test for a cost defect, such as a
  quadratic scan, whose only observable is the time it takes. Bound the time
  generously, far from both the defect's cost and the fixed code's, mark the
  test `medium`, and say why in a comment beside the marker.

## 5. Cases: parametrize and property tests

- Give each parametrized case a different branch or class of input to reach.
  Drop a case that repeats another case's branch.
- Parametrize independent axes separately. Stack `parametrize` decorators
  only for axes that interact, and say how they interact in a comment.
- Use a Hypothesis property test when the behaviour holds over a whole input
  space: a round-trip, idempotence, or agreement with a reference
  implementation. `tests/domain/test_matching.py` has the first. Mark it
  `medium`: Hypothesis keeps files of its own in `.hypothesis/`. Keep
  `max_examples` at Hypothesis's default unless the test breaks the speed
  budget. Add each failing input Hypothesis finds, in CI, as an
  `@example(...)` on the test.
- In the client, use fast-check for the same. `client/src/lib/view/typed-mentions.test.ts`
  has the first. Tag it `small`, and `await` every `fc.assert`: without that a
  failed property leaves its test marked as passed. Add each failing input it
  finds, in CI, as a case of its own or in the `examples` of `fc.assert`
  (`client-component-tests.md`, Property tests with fast-check).
- `tests/api/test_generated_requests.py` asks every operation of the API by
  itself. When it fails for too few successes, give the operation something
  that exists, in `tests/support/known_notebook.py` and the test's `_CONFIG`.
  Never leave out a check for every operation: narrow it to the one answer,
  with the reason (`docs/design/testing.md`, Tests generated from the API's
  description).

## 6. Bug fixes

- Every bug fix adds a regression test, at the lowest level that reproduces
  the bug. Run it once against the unfixed code and see it fail.
- When a higher-level test exposes a bug that no lower-level test caught, add
  the lower-level test.

## 7. Isolation

- Leave no state behind: set environment variables with `monkeypatch`, and
  write files under `tmp_path` in medium tests only. Never change module-level
  globals, the working directory or logging configuration without restoring
  them in the fixture's teardown. In Vitest, put a global in place with
  `vi.stubGlobal` and remove it with `vi.unstubAllGlobals()` in `afterEach`
  (`client-component-tests.md`, Doubles for the network and the generated
  client).
- Write every test to pass in any order and on parallel workers. Runs
  shuffle test order: reproduce an order-dependent failure with
  `--randomly-seed=<n>`, the seed printed in the header of a run without
  `-q`. Vitest shuffles files and tests as well (`sequence.shuffle`) and
  prints its seed: reproduce with `--sequence.seed=<n>`. Pass
  `-p no:randomly` only to an inner pytest run whose order the test itself
  asserts.
- Every warning fails a run (`filterwarnings = ["error"]`). Fix the cause of
  a warning; filter one only with a `filterwarnings` mark that names its
  reason. In the client a test fails when it logs a warning or an error,
  Svelte's runtime warnings included (`client/tests/support/no-warnings.ts`);
  a test that expects one replaces the method for itself,
  `vi.spyOn(console, 'warn').mockImplementation(...)`.
- Put a fixture used by more than one test module in a `conftest.py` they
  share (`tests/api/conftest.py`) or in `tests/support/`; in the client, in
  `client/tests/support/`.
- When a test proves flaky, file a bug for it (`CONTRIBUTING.md`, Tests).
  This repository has no quarantine mark (foundation design, section 7).
  Never retry it instead: a retry turns the failure green and hides both the
  flake and the bug it may be (`retries: 0` in `client/playwright.config.ts`).
  Fix the test or delete it to close that issue.

## 8. Coverage

The 90% changed-line gate and the total floors, 90% of statements and 80% of
branches on each side (`make coverage`), are a floor. Meet them with tests
that would fail if the behaviour broke, never with tests that only execute
lines. Browser tests do not count towards them (foundation design,
section 7). When changed lines stay uncovered, say why in the PR body.

## 9. Existing tests

Most of the existing suite predates these rules. Bring every test you add or
change to them. Leave untouched tests alone; when you see an old test that
breaks them, mention it in the pull request instead of rewriting it in
passing.

## 10. Commands

- `make test` runs both sides: `make test-server` (pytest, with coverage)
  and `make test-client` (`vitest run`).
- `make test-browser` runs the Playwright tests in both projects (`phone`,
  Chromium; `iphone`, WebKit); run `make install-browser` once first, and set
  `WEBKIT_IN_DOCKER=1` on a Linux other than Debian or Ubuntu. Never run it
  while `make check` runs: both write `client/.svelte-kit/output`.
  `BROWSER_TEST_ARGS` passes arguments on to Playwright: one project
  (`--project=phone`), one file, or fewer workers (`--workers=4`).
- `make test-browser-isolated` runs Chromium's part of them, on Linux, in a
  network that Docker does not change. Use it when containers may start or stop
  during the run, or when a failed test's trace has
  `net::ERR_NETWORK_CHANGED`.
- `make coverage` holds the floors of section 8; `make check` runs every
  gate but the browser tests.
- One size: `uv run pytest -m small`; in `client/`,
  `npx vitest run --tags-filter=small` (`npm run test:small`).
- One file: `uv run pytest tests/api/test_version.py`; in `client/`,
  `npx vitest run src/lib/api/client.test.ts`.
