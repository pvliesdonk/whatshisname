# Testing

This page records the project's decisions about the shape of its tests. The
practice they rest on, read from primary sources, is in
[test sizes and levels](reference/test-sizes-and-levels.md),
[unit test design and test doubles](reference/unit-test-design-and-doubles.md),
[pytest test design](reference/pytest-test-design.md) and
[property-based testing, coverage and mutation testing](reference/python-property-and-coverage-testing.md).
The policy also follows the test, coverage and warnings criteria of the
OpenSSF Best Practices badge, recorded in
[OpenSSF Best Practices criteria on tests](reference/openssf-best-practices-testing.md).
The practice of this repository's stack is in
[testing a FastAPI application in-process](reference/fastapi-in-process-tests.md),
[Vitest, Testing Library and Svelte 5 component tests](reference/client-component-tests.md),
[testing a SvelteKit single-page app](reference/sveltekit-static-testing.md) and
[Playwright browser tests](reference/playwright-browser-tests.md).
The owner's decisions are in the [foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md), section 7, and on
[#406](https://github.com/pvliesdonk/whatshisname/issues/406) and [#407](https://github.com/pvliesdonk/whatshisname/issues/407).

Each new or changed test follows the rules below; the `writing-tests` skill
(`.agents/skills/writing-tests/SKILL.md`) applies them. The existing suite
predates them. [The audit of 22 December 2026](../superpowers/specs/2026-12-22-test-audit.md),
a record of the suite on that day, lists where it broke them; the groups worth
fixing are tracked in [#423](https://github.com/pvliesdonk/whatshisname/issues/423) to [#427](https://github.com/pvliesdonk/whatshisname/issues/427).

## Test sizes

A test's size is defined by the resources it uses, as Google defines it, not
by how much code it covers.

- **Small:** one process and one thread. It may not sleep, start a
  subprocess, open a socket, or touch the disk except through a hermetic
  in-memory stand-in. Whatever does I/O is replaced by a test double. It
  also finishes in under 100 ms: size caps time as well as resources, as
  Google's sizes do, so a pure test that runs longer, such as the long
  lengths of an exhaustive sweep, is medium.
- **Medium:** one machine. It may start subprocesses (the `whatshisname`
  command), threads (FastAPI's thread pool for a `def` route or dependency,
  and Starlette's `TestClient`), localhost servers and real files. A
  test that reads the real clock is medium too: one that bounds a
  computation's elapsed time, because that bound is the only observable of
  the slowdown it guards, says so beside its marker. A component test in
  jsdom is medium ([foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md), section 7).
- **Large:** anything else, including a browser: the Playwright tests in
  `client/e2e/`. The server has no large test.

A test declares its size with the pytest marker `small`, `medium` or `large`,
registered in `pyproject.toml` under pytest's `strict` mode, which includes
strict markers, so `-m small` or
`-m "not large"` selects by size. During the setup and call phases of a test
marked `small`, the plugin `tests/support/size_guard.py`, copied from the
`test-practice` plugin at version 1.0.0, fails the test when
it starts a subprocess, creates or connects an `AF_INET` or `AF_INET6` socket,
starts a `threading.Thread` or calls `time.sleep`. Unix-domain sockets stay
allowed, because asyncio's event loop opens a socket pair. It does not see
disk access, by its own docstring. With `require_size = true`, collection
fails for a test without a size marker.

In the client, a Vitest test declares its size with the tag `small`,
`medium` or `large`, defined in `client/vite.config.ts` with `strictTags`,
so `--tags-filter=small` selects by size and an unknown tag fails;
`client/tests/support/size-runner.ts` fails a run with a test that has no
size or two. While a test tagged `small` runs, its hooks included,
`client/tests/support/small-guard.ts` fails it when it waits on a real
timer, starts a child process or a worker thread, or opens a network
socket, the global `fetch` included. It does not see disk access either;
its header lists what else it misses. A Playwright test is large and
carries `{ tag: '@large' }`; nothing checks that it does ([#108](https://github.com/pvliesdonk/whatshisname/issues/108)).

## The level a behaviour is tested at

- Each condition of a behaviour is tested once, at the lowest level that can
  observe it, normally a small test of the unit that owns it.
- A test through a facade or composition root checks that the units are
  wired together, not the conditions they already check.
- API-level and CLI-level tests check only what exists at that layer: that
  the route or command is registered and reachable, its argument validation,
  the shape of its response or output, and how outcomes map to statuses and
  errors. A rule is tested in its own layer, and the route through the
  application `create_app` builds
  ([testing a FastAPI application in-process](reference/fastapi-in-process-tests.md#at-which-level-a-rule-is-tested)).
- In the client, logic in `.ts` and `.svelte.ts` modules is tested by calling
  it, without a component; a component test checks a component's contract in
  jsdom; a browser test checks only what jsdom cannot show, such as layout,
  focus rings, motion, moving between routes and the built page
  ([component tests](reference/client-component-tests.md#where-svelte-puts-a-behaviour);
  [testing a SvelteKit single-page app](reference/sveltekit-static-testing.md#which-kind-of-test-shows-what)).
- A browser check runs again in another state, colour scheme, motion setting
  or engine only where its result can change with that factor
  ([Playwright browser tests](reference/playwright-browser-tests.md#combinations-published-practice),
  and its table of which check depends on which factor). The quality
  floor's tests keep every combination; whether a dark run may keep fewer
  checks is not decided ([#423](https://github.com/pvliesdonk/whatshisname/issues/423)). Its focus check ends the
  animations of the focus ring instead of waiting for them
  ([reference](reference/quality-floor-checks.md#animations)), which took the whole
  suite from 23.5 to 13.8 minutes on the development machine (28 December 2026).
- Every browser test draws the client in Noto Sans, in both browsers and
  whatever fonts the Linux machine has, so that a layout that passes on one
  machine passes on the next (owner, [#928](https://github.com/pvliesdonk/whatshisname/issues/928)).
  It is wider than Android's Roboto and, on average, than an iPhone's San
  Francisco, whose licence keeps it out of CI on Linux. So a text that fits on
  a line in it normally fits in either; of the six texts measured, San
  Francisco set one up to 1 % wider
  ([reference](reference/phone-typefaces.md#how-wide-each-is)). Line heights,
  other makers' typefaces and a font that the user chose were not compared.
  `client/e2e/fonts.conf` names it, from a development dependency, and
  `client/playwright.config.ts` gives that file to both browsers.
  `client/e2e/look.spec.ts` fails when a browser draws in another. On a Mac
  fontconfig chooses nothing: the tests draw in San Francisco there, and that
  test fails.
- When a higher-level test finds a fault that no lower-level test caught, a
  lower-level test is added for it.

## Interfaces

- Internal units are tested too, including modules with a leading
  underscore. Each unit is tested through the interface it offers its
  callers, never through another unit's internals, and never by patching
  the unit's own private helpers.

## Test doubles

- A collaborator that runs in-process without I/O is used as it is.
- A collaborator that does I/O and has no in-memory form (the clock, the
  login service) is replaced by a shared fake in `tests/fakes/`. In the
  client, what jsdom lacks is replaced by a stand-in in
  `client/tests/support/` (a dialog's `showModal`, the visual viewport), and
  the network by a `fetch` the unit takes: the generated client's
  (`createApi`) and a route's `load`
  ([component tests](reference/client-component-tests.md#doubles-for-the-network-and-the-generated-client)).
  The server's refusals (a request without a login, no such campaign, no
  such list, a repeated `request_id`) are each written once, with the generated
  type, in `client/tests/support/problems.ts`, for the browser tests too.
- The main page's tests, those of `src/lib/CampaignPage.svelte` among them,
  are in files beside the route and render it at an address. Each is named
  after what it checks: `page.svelte.test.ts` has the page as it is read and
  shown, `page-moving.svelte.test.ts` the move to another list. They share their
  set-up and clean-up in `client/tests/support/page.ts`, and what the files on
  one subject share is in a module beside it, such as `page-writing.ts`.
  Those of the roster are beside its own route, in `roster.svelte.test.ts`, in `adding-member.svelte.test.ts` and `correcting-member.svelte.test.ts` for the sheets that add a member and correct one, in `adding-member-with-user.svelte.test.ts` for adding one with their user, in `adding-member-who-waits.svelte.test.ts` for adding one who waits for a username, in `linking-user.svelte.test.ts` for linking a user to one, in `unlinking-user.svelte.test.ts` for unlinking them, the user themselves too, in `waiting-for-username.svelte.test.ts` for a member on the roster who waits for one, in `archiving-member.svelte.test.ts` for archiving one and bringing them back, in `archiving-yourself.svelte.test.ts` for the user's own, and in `sheets-beside.svelte.test.ts` for where all their sheets stand in the page. Those of Campaign setup are beside its route, in `setup.svelte.test.ts`, in `correcting-campaign.svelte.test.ts` for the sheet that corrects the campaign's name, in `correcting-first-session.svelte.test.ts` for the number of its first session in that sheet, in `adding-list.svelte.test.ts` for the sheet that adds a list, in `correcting-list.svelte.test.ts` for the one that corrects a list, in `moving-list.svelte.test.ts` for moving one, in `archiving-list.svelte.test.ts` for archiving one, in `bringing-list-back.svelte.test.ts` for bringing one back, and in `archiving-campaign.svelte.test.ts` for archiving the campaign.
  The small tests of the modules behind the page get the campaign as the page
  has it once it was read from `client/tests/support/read-campaign.ts`.
- Each shared fake passes the same contract suite as the real
  implementations, so it stays faithful. The fake clock shares a test with
  `time.monotonic`; the fake login service has none yet, and Authlib's
  client, which checks each of its answers, is what keeps it honest
  ([authentication building blocks](reference/python-web-auth-libraries.md#testing-the-login-without-a-login-service)).
- The clock is a function of no arguments that returns seconds from any
  fixed point, as `time.monotonic` does. A unit that times out on it takes
  one through a `clock` parameter that defaults to `time.monotonic`. In a
  small test it gets `tests/fakes/clock.py`'s `FakeClock`, which the test
  moves with `advance`, and the test asserts on the outcome instead of on
  elapsed time. The login's guard against a loop (`OidcLogin`) is one.
  A unit that stores moments takes a function that returns a `datetime`
  instead, `wall_clock` by default, and gets `FakeWallClock`, as
  `LoginSessions` does. Asyncio deadlines and thread timers need virtual loop
  time and a scheduler, not a clock.
- API tests call the application through httpx2's `ASGITransport`, not
  Starlette's `TestClient`, which starts a thread
  ([testing a FastAPI application in-process](reference/fastapi-in-process-tests.md#which-client-starts-a-thread-and-what-the-size-guard-makes-of-it)).
  The generated tests (below) use Schemathesis's own client, which starts one
  too, so they are medium.
- In the client, timers and the date are faked with Vitest's fake timers,
  `$app/navigation` is replaced with `vi.mock`, since SvelteKit's router is
  not started in jsdom, and a browser test answers for a server it does not
  control with `page.route`
  ([component tests](reference/client-component-tests.md#timers-and-the-clock);
  [testing a SvelteKit single-page app](reference/sveltekit-static-testing.md#routes-layouts-and-load-functions-outside-the-router);
  [Playwright browser tests](reference/playwright-browser-tests.md#what-a-browser-test-is-for)).
- A stub or an interaction assertion is used only where no fake fits, or
  where the interaction itself is the behaviour under test.
- An asyncio deadline, timeout or sleep runs on a real event loop, and its
  test is medium: no virtual-loop-time package is installed. Keep such waits short and end them on an `Event` or a future where
  the test can.

## Test policy

- Each new or changed behaviour gets a small test that would fail if the
  behaviour broke.
- Each bug fix adds a regression test that fails without the fix, at the
  lowest level that reproduces the bug.
- This policy is part of the contribution instructions in `CONTRIBUTING.md`.
  The OpenSSF badge's silver level requires a written test policy there
  (`test_policy_mandated`, `tests_documented_added`), and regression tests
  for at least half of recent bug fixes (`regression_tests_added50`).
- A test found flaky is not retried: it gets a bug issue (`CONTRIBUTING.md`,
  Tests), and the browser tests run with `retries: 0`, since a retry would
  hide it (`client/playwright.config.ts`). There is no quarantine mark yet
  ([foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md), section 7). Fixing or deleting the test closes its issue.
- Every run is strict: pytest-randomly shuffles test order, with the
  seed in the run's header; every warning is an error; pytest's `strict` mode
  is on; and
  pytest-timeout fails a test, fixtures included, after 300 seconds with
  every thread's stack printed. Vitest runs files and tests in random order
  and prints its seed, fails a test that logs a warning or an error
  (`client/tests/support/no-warnings.ts`) or asserts nothing
  (`requireAssertions`), and fails a test after 300 seconds.
- A pull request runs every test but the browser tests, which are the large
  tests. They run in the `Browser tests (client)` job after merge, on a
  push to `main` and on a manual run, and of pull requests only on
  Renovate's, whose non-major updates merge unread once `CI Success` passes
  ([threat model](threat-model.md), T11). `CI Success` accepts the job as
  skipped on any other pull request; on `main` it requires the job, so a
  break the browser tests find there keeps the image from being published
  (owner, [#406](https://github.com/pvliesdonk/whatshisname/issues/406)). The job
  runs in parts, each on a runner of its own: by browser first, then each
  browser's tests in even parts by Playwright's `--shard`, since one
  runner took longer over all of them than the job's limit of 25 minutes
  (owner, [#565](https://github.com/pvliesdonk/whatshisname/issues/565)). Every
  test still runs once in each browser, and
  `client/tests/browser-test-parts.test.ts` fails when a browser or a part is
  left out of the job. `AGENTS.md` (Hard PR
  Acceptance Gates, 7) says when they run locally before the merge (owner,
  [#774](https://github.com/pvliesdonk/whatshisname/issues/774)). The
  client's coverage run leaves large tests out (`--tags-filter='!large'`).
- Property tests come with the domain rules, as the [foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md) (section 7)
  has it, where a rule holds for any input. The first is in
  `tests/domain/test_matching.py`: a title is found at every moment while it is
  typed. They use Hypothesis with its own settings, and are medium, since
  Hypothesis reads and writes files of its own in `.hypothesis/`, which the
  size guard does not see. The client's use fast-check, which writes no files,
  so they are small; the first is in
  `client/src/lib/view/typed-mentions.test.ts`: whatever is typed, the mentions it
  does not touch stay, and no letters become one. How it runs in Vitest is in
  [client component tests](reference/client-component-tests.md), Property tests
  with fast-check.

## Tests generated from the API's description

`tests/api/test_generated_requests.py` has Schemathesis make up requests for
each operation of the API's description, some that fit it and some that do
not, and holds each answer against it: the status, the shape, the media type,
and whether a request that fits is taken and one that does not is refused.
What it cannot tell is whether a rule is right; the rules keep their own
tests. How the tool behaves, and what it reports wrongly, is in its
[reference](reference/api-description-tests.md).

- **They run in process**, as medium tests on every pull request, with the
  notebook's own login, the page's header and a database in a temporary
  folder. They use no network.
- **A new operation is asked by itself.** One that names something in its
  request needs that something to exist: its identifiers go in
  `tests/support/known_notebook.py`, and in the test's configuration under the
  parameter's name, or for that operation alone in `_PARAMETERS_OF_ITS_OWN`.
- **They ask as Alice, who has a member in the campaign.** She is an admin for
  the operations that are the admin's, which are told by the `not-an-admin`
  their description lists, and for no other.
- **An operation that hardly ever succeeds fails**: at least one answer in
  twenty has to be a 2xx, since a run of nothing but 404s passes every check
  and says nothing. The log has the count of each status.
- **Two runs send the same requests**: the seed and the identifiers are fixed,
  and no failure is kept for the next run.
- **An answer has to be listed by its number.** Every operation also has a
  `default` answer, which takes any status, so a check of the project's own
  looks for the number. Two are not listed: the 405 to a method the operation
  does not have, and FastAPI's 400 to a body whose bytes are not text
  or that has a number of more digits than Python reads
  ([Errors](errors.md)).
- **A check is left out only for the answer that needs it**, with the reason
  beside it: a 410 for an unknown position, in the history, and a 422 for a
  correction of a list with a place, since the description does not know how
  many lists are in use, nor whether that one is. Three kinds of
  request are not sent, since the description cannot say whether they fit:
  `after` together with `cursor`, a title or a name, one to look for or to wait for too, of nothing but characters that
  JavaScript and the server do not agree are spaces, and one key for two of
  `new_entities`.
- **A text is made to mention its `new_entities`** before it is sent, which the
  description asks in words only. Those requests then reach a success.
- **They do not reach everything**: a made-up request never repeats an earlier
  one whole, so the 200 for a repeated save is held by the tests of each route
  alone, such as `tests/api/test_entities.py`.

## Coverage

- Coverage is a floor, not a target. The total floors, 90% of statements and
  80% of branches on each side, each held on its own, and the 90% gate on
  changed lines stop coverage from decreasing; `make coverage` holds them,
  and CI's `Tests and coverage` job of each side runs it. The quality aim is
  that each behaviour is checked by a test, not that each line runs.
- The server's total is measured over its whole suite, because the OpenSSF
  badge's coverage criteria measure the test suites as a whole: 80% statement
  coverage for silver, and 90% statement plus 80% branch coverage for gold.
  The floors are the gold figures, set from the first test ([foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md), section 7).
  The client's total leaves the browser tests out: they do not feed coverage,
  so that large tests do not carry the floor (same section).
- Mutation testing is not adopted yet ([foundation design](../superpowers/specs/2026-12-13-repo-foundation-design.md), section 7).
