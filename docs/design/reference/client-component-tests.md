---
type: Reference
title: Vitest, Testing Library and Svelte 5 component tests
description: Where a client behaviour is tested and at which size, testing runes and .svelte.ts modules, components in jsdom against a real browser, Testing Library's guiding principle and query priority, and doubles for fetch, the generated API client, timers and the clock, and property tests with fast-check, as Svelte 5, Vitest 5, Testing Library, jsdom 31 and fast-check 5 document them and as this repository's guard enforces them.
subject_version: "Svelte 5.63.0; Vitest 5.1.2; @testing-library/svelte 5.4.2 with @testing-library/dom 10.4.2 (docs at db5ce1e, 21 Dec 2026); jsdom 31.3.0; openapi-fetch 0.17.0; fast-check 5.0.1; Software Engineering at Google (2020) ch. 11"
valid_for: "Svelte 5.x; Vitest 5.x; @testing-library/svelte 5.x; jsdom 31.x; fast-check 5.x"
generated:
  by: process:researching-references
  at: 2026-12-22T17:15:00+01:00
stale_after: 2027-06-22T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-22T17:25:16+01:00
  - by: process:researching-references
    at: 2026-12-22T17:50:55+01:00
status: stable
sources:
  - id: svelte-testing
    title: "Svelte docs, Testing (documentation/docs/07-misc/02-testing.md at svelte@5.63.0)"
    resource: https://github.com/sveltejs/svelte/blob/svelte%405.63.0/documentation/docs/07-misc/02-testing.md
    accessed: 2026-12-22
  - id: swe-ch11
    title: "Software Engineering at Google, ch. 11 Testing Overview (Adam Bender)"
    resource: https://abseil.io/resources/swe-book/html/ch11.html
    accessed: 2026-12-22
  - id: vitest-environment
    title: "Vitest 5.1.2, Test Environment (docs/guide/environment.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/environment.md
    accessed: 2026-12-22
  - id: vitest-browser-why
    title: "Vitest 5.1.2, Why Browser Mode (docs/guide/browser/why.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/browser/why.md
    accessed: 2026-12-22
  - id: vitest-component
    title: "Vitest 5.1.2, Component Testing (docs/guide/browser/component-testing.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/browser/component-testing.md
    accessed: 2026-12-22
  - id: vitest-timers
    title: "Vitest 5.1.2, Mocking: Timers (docs/guide/mocking/timers.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/timers.md
    accessed: 2026-12-22
  - id: vitest-dates
    title: "Vitest 5.1.2, Mocking: Dates (docs/guide/mocking/dates.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/dates.md
    accessed: 2026-12-22
  - id: vitest-requests
    title: "Vitest 5.1.2, Mocking: Requests (docs/guide/mocking/requests.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/requests.md
    accessed: 2026-12-22
  - id: vitest-globals
    title: "Vitest 5.1.2, Mocking: Globals (docs/guide/mocking/globals.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/globals.md
    accessed: 2026-12-22
  - id: vitest-modules
    title: "Vitest 5.1.2, Mocking: Modules (docs/guide/mocking/modules.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/mocking/modules.md
    accessed: 2026-12-22
  - id: vitest-tags
    title: "Vitest 5.1.2, Test Tags (docs/guide/test-tags.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/test-tags.md
    accessed: 2026-12-22
  - id: jsdom-readme
    title: "jsdom 31.3.0, README (Pretending to be a visual browser; Unimplemented parts of the web platform)"
    resource: https://github.com/jsdom/jsdom/blob/v31.3.0/README.md
    accessed: 2026-12-22
  - id: tl-principles
    title: "Testing Library, Guiding Principles"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/guiding-principles.mdx
    accessed: 2026-12-22
  - id: tl-queries
    title: "Testing Library, About Queries (Priority; Using Queries)"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/queries/about.mdx
    accessed: 2026-12-22
  - id: stl-intro
    title: "Svelte Testing Library, Intro"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/svelte-testing-library/intro.mdx
    accessed: 2026-12-22
  - id: stl-setup
    title: "Svelte Testing Library, Setup"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/svelte-testing-library/setup.mdx
    accessed: 2026-12-22
  - id: stl-faq
    title: "Svelte Testing Library, FAQ"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/svelte-testing-library/faq.mdx
    accessed: 2026-12-22
  - id: user-event-intro
    title: "Testing Library, user-event Introduction (Differences from fireEvent)"
    resource: https://github.com/testing-library/testing-library-docs/blob/db5ce1e4dabd4c5bd65d51b7fa7e87e5dd05c52c/docs/user-event/intro.mdx
    accessed: 2026-12-22
  - id: openapi-fetch-testing
    title: "openapi-fetch 0.17.0, Testing (docs/openapi-fetch/testing.md)"
    resource: https://github.com/openapi-ts/openapi-typescript/blob/openapi-fetch%400.17.0/docs/openapi-fetch/testing.md
    accessed: 2026-12-22
  - id: fast-check-changelog
    title: "fast-check 5.0.1, CHANGELOG"
    resource: https://github.com/dubzzz/fast-check/blob/v5.0.1/packages/fast-check/CHANGELOG.md
    accessed: 2026-12-26
  - id: fast-check-report
    title: "fast-check 5.0.0, Read test reports (website/docs/get-started/quick-start/read-test-reports.md)"
    resource: https://github.com/dubzzz/fast-check/blob/v5.0.0/website/docs/get-started/quick-start/read-test-reports.md
    accessed: 2026-12-26
---

# Vitest, Testing Library and Svelte 5 component tests

What the client's Vitest tests rest on: where Svelte's own documentation puts a behaviour (a plain module, a module with runes, a component), what a component test in jsdom shows and what only a browser shows, Testing Library's guiding principle and the order in which it asks for queries, the doubles the sources recommend for the network, the generated API client, timers and the clock, and what size such a test is: by Google's definition, by this repository's guard (`client/tests/support/small-guard.ts`) and by the foundation design. The general practice of sizes, levels and doubles is in the ported pages [test sizes, scopes and levels](test-sizes-and-levels.md) and [unit test design, test doubles and flaky tests](unit-test-design-and-doubles.md); this page adds only what they leave out about this client. Browser tests are in [Playwright browser tests](playwright-browser-tests.md), routes, layouts and the built page in [testing a SvelteKit single-page app](sveltekit-static-testing.md).

## Scope

- Covers: unit tests of `.ts` and `.svelte.ts` modules, runes in tests, component tests with `@testing-library/svelte` in jsdom, what jsdom 31 implements and leaves out, Vitest's browser mode as the alternative its documentation recommends, Testing Library's queries and `fireEvent` against `user-event`, doubles for `fetch`, the generated client, globals, modules, timers and the date, property tests with fast-check, Vitest's tags, and the size of a jsdom test.
- Does not cover: Playwright (its own page), SvelteKit's routes and load functions beyond rendering a route's component (its own page), the API contract between the generated client and the server (the FastAPI, Authlib and contract half of #165), Storybook.
- Depended on by: `client/vite.config.ts` (the `test` block), `client/tests/support/small-guard.ts`, `client/tests/support/size-runner.ts`, and the client's `*.test.ts` and `*.svelte.test.ts` files; the `writing-tests` skill.

## Claims

### Where Svelte puts a behaviour

- Svelte's documentation leaves the framework open ("Svelte is unopinionated about which testing framework you use") and recommends Vitest for a project built with Vite, SvelteKit included. [source: svelte-testing] § intro; Unit and component tests with Vitest
- Logic in `.js` or `.ts` files, `.svelte.ts` modules with runes included, is tested by calling it, without a component: its example reads a `$state` through a getter, changes it, and reads it again. [source: svelte-testing] § Unit and component tests with Vitest
- Runes can be used in a test file itself "as long as the filename includes `.svelte`" (`multiplier.svelte.test.js`), since Vitest processes test files as it processes source files. [source: svelte-testing] § Using runes inside your test files
- Code under test that uses effects needs the test wrapped in `$effect.root`, and `flushSync()` to run pending effects at once: "effects normally run after a microtask". The root's cleanup is called at the end. [source: svelte-testing] § Using runes inside your test files
- Before a component test: "think about whether you actually need to test the component, or if it's more about the logic _inside_ the component. If so, consider extracting out that logic to test it in isolation, without the overhead of a component." [source: svelte-testing] § Component testing
- A component test renders a component "in a browser (real or simulated)" without "spinning up your whole app". Svelte's low-level way, `mount`, `flushSync` and `unmount` against `document.body`, is called "low level and somewhat brittle, as the precise structure of your component may change frequently"; it suggests `@testing-library/svelte` instead. [source: svelte-testing] § Component testing
- For two-way bindings, context or snippet props, Svelte advises "a wrapper component for your specific test". [source: svelte-testing] § Component testing This repository builds snippet props with `createRawSnippet` in the test instead, for example the menu of `client/src/lib/view/TopBar.svelte.test.ts`. [observed: that file, 22 December 2026]
- End-to-end tests "are totally unaware of Svelte as a framework, so you mainly interact with the DOM and write assertions". [source: svelte-testing] § End-to-end tests with Playwright
- Vitest's component guide asks a component test to cover "the contract" (props in, events and renders out), interactions, error, loading and empty states, and to avoid "internals" (state variables, private methods, CSS classes). [source: vitest-component] § What Makes a Good Component Test

### What size a jsdom component test is

Three readings, kept apart; none is reconciled with another here.

- **The definition.** Small tests "must run in a single process", in many languages on a single thread, "aren't allowed to sleep, perform I/O operations, or make any other blocking calls" (footnote marker elided), and may use a filesystem only "if they use a hermetic, in-memory implementation". Medium tests "can span multiple processes, use threads, and can make blocking calls, including network calls, to localhost". [source: swe-ch11] § Small tests, Medium tests, footnote 5 A jsdom test runs jsdom inside the test's own Node process (Vitest's `jsdom` environment "emulates browser environment by providing Browser API") [source: vitest-environment], so the definition allows it to be small as long as nothing in it sleeps or blocks.
- The book's one example of a narrow test that is medium is a UI component that needs a real browser: "testing a UI component like a date picker often requires running an entire browser, even to validate a single code path". [source: swe-ch11] § Test Scope A component test in Vitest's browser mode starts a browser through a provider [source: vitest-browser-why] § Longer Initialization, so it is at least medium by the same definition.
- **The guard.** This repository's small-test guard refused a jsdom component test tagged `small` that rendered `TopBar` and then clicked its button, and one that focused it; one that only rendered it passed. The guard refused each as "waited on a real timer", though the test itself waits on none. [observed: throwaway tests tagged `small`, one per action, run with the project's Vitest configuration from the scratchpad, Vitest 5.1.2, 22 December 2026] Two libraries set that timer:
  - Svelte 5.63.0's handler for delegated events (`handle_event_propagation` in `svelte/src/internal/client/dom/elements/events.js`) schedules a `setTimeout` on an event such as `click`, to drop its reference to the last event. [observed: that file, and the click test's stack trace, 22 December 2026]
  - jsdom 31.3.0's `RenderingScheduler` sets one in its private `#schedule`. Its `requestFrame` reaches that, from `_requestFocusFixup` when the DOM or styles change while an element of the document has focus, and from `requestAnimationFrame`; its `requestStyleUpdate` reaches it when media queries observe the style cache or the document has child frames. [observed: `client/node_modules/jsdom/lib/jsdom/living/nodes/Document-impl.js`, `_clearStyleCache`, `browser/Window.js` and `browser/RenderingScheduler.js`; the focus test's stack trace, 22 December 2026]
- The click test passed tagged `small` with `vi.useFakeTimers()` called in `beforeEach`, before `render`: the guard leaves a double that is in place when the call is made, and Svelte's call reached the fake. The focus test passed tagged `small` with fake timers too. [observed: the same throwaway tests with fake timers, 22 December 2026] So the guard refuses as small a jsdom test that fires a delegated event such as `click` or moves focus, unless the test fakes timers first; one that only renders can pass.
- **The foundation design.** Section 7 says: "Components are covered by component tests, which are medium-sized and run in the pull-request selection". [observed: `docs/superpowers/specs/2026-12-13-repo-foundation-design.md`, section 7, Tests] All 13 test files that use jsdom here (`// @vitest-environment jsdom`) tag their tests `medium`. [observed: `grep` over `client/src` and `client/tests`, 22 December 2026]

### What jsdom shows and what only a browser shows

- jsdom "does not have the capability to render visual content"; `pretendToBeVisual` only makes `document.hidden` false, `visibilityState` "visible" and `requestAnimationFrame` exist, and "jsdom still does not do any layout or rendering". [source: jsdom-readme] § Pretending to be a visual browser
- Two features are outside jsdom's scope: navigation ("the ability to change the global object ... when clicking a link or assigning `location.href`") and layout ("where elements will be visually laid out as a result of CSS, which impacts methods like `getBoundingClientRects()` or properties like `offsetTop`"). jsdom returns zeros for many layout properties. [source: jsdom-readme] § Unimplemented parts of the web platform
- Each jsdom window has a virtual screen of 1024 × 768 CSS pixels, which media queries and viewport units use. [source: jsdom-readme] § Unimplemented parts of the web platform
- In this repository's Vitest setup, jsdom 31.3.0 gave a rendered button a bounding box of zeros, and has no `Element.animate`, no `document.getAnimations`, no `HTMLDialogElement.showModal` and no `showPopover`; `requestAnimationFrame` and `matchMedia` exist. `matchMedia` answered `(min-width: 840px)` true, and `(prefers-color-scheme: dark)` and `(prefers-reduced-motion: reduce)` false. A button focused from script matched `:focus-visible`. [observed: a throwaway test logging each, Vitest 5.1.2, 22 December 2026] So a jsdom test shows none of the quality floor's measures (size, ring, motion), whose browser behaviour is in [checking the quality floor in a browser](quality-floor-checks.md).
- jsdom 31.3.0 has no `ResizeObserver` and no `Element.scrollIntoView` either. [observed: `typeof` in a jsdom window, 31 December 2026] A test that shows the main screen puts `FakeResizeObserver` from `client/tests/support/resize.ts` in place.
- This repository's component tests stub what jsdom lacks: `Element.prototype.animate` in `client/src/lib/view/MainScreen.svelte.test.ts` and, for the main page's tests, `client/tests/support/page.ts`, and `matchMedia` there and in `client/src/lib/view/MainAndPanel.svelte.test.ts`. A small test in Node, `client/src/lib/view/still.test.ts`, stubs `matchMedia` too, and builds a stand-in element with `getAnimations` of its own. [observed: `grep`, 28 December 2026]
- Vitest says simulated environments "only simulate a browser environment and not an actual browser", so "false positives or negatives in test results may occur", and recommends its browser mode "to achieve the highest level of confidence". [source: vitest-browser-why] § The Simulation Caveat
- Its component guide calls browser mode "the recommended approach for component testing" and lists what a DOM simulation may miss: "CSS layout and styling problems", "Real browser API behavior", "Accurate event handling and propagation", "Proper focus management and accessibility features". [source: vitest-component] § Why Browser Mode?
- Browser mode is "not a drop-in replacement" for a standalone end-to-end runner, and it costs "longer initialization times". [source: vitest-browser-why] § Drawbacks This repository does not install it: `client/package-lock.json` has no `node_modules/@vitest/browser` entry, only Vitest's optional peer dependency on it. [observed: the lockfile, 22 December 2026]
- `svelteTesting()` adds an automatic clean-up to `setupFiles` and the `browser` resolve condition, so that Svelte's browser build is used. [source: stl-setup] § Vitest, note Without it, tests in Node get Svelte's server exports, "which declare all lifecycle events as no-ops", so `onMount` is not called. [source: stl-faq] § Why isn't onMount called This repository adds the plugin in `client/vite.config.ts`. [observed: that file]
- The Svelte Testing Library FAQ says jsdom's `requestAnimationFrame` "can be unreliable in Vitest" for transition events, and suggests happy-dom or a replaced `requestAnimationFrame`. [source: stl-faq] § Why aren't transition events running?

### Testing Library: what a test looks for

- The guiding principle: "The more your tests resemble the way your software is used, the more confidence they can give you." A utility that renders components "should deal with DOM nodes rather than component instances". [source: tl-principles]
- Svelte Testing Library applies it to Svelte: tests "work with actual DOM nodes" rather than "instances of rendered Svelte components". [source: stl-intro] § This Solution
- Query priority: first queries "accessible to everyone" (`getByRole`, "your top preference for just about everything", then `getByLabelText`, `getByPlaceholderText`, `getByText`, `getByDisplayValue`), then semantic queries (`getByAltText`, `getByTitle`), last `getByTestId`, "only recommended for cases where you can't match by role or text". If `getByRole` cannot find something, "it's possible your UI is inaccessible". [source: tl-queries] § Priority
- Querying `document.body` through `screen` is recommended. [source: tl-queries] § Using Queries
- `fireEvent` "dispatches _DOM events_", one per call; `user-event` "simulates full _interactions_", firing the events a browser would, with visibility and interactability checks ("wouldn't let a user click a hidden element"). `fireEvent` stays for interactions `user-event` does not implement, at the price of the test relying on "your assumptions about the concrete aspects of the interaction". [source: user-event-intro] § Differences from fireEvent
- Svelte's example uses `user-event`, and `toHaveTextContent`, a matcher of `@testing-library/jest-dom` that the example does not import; Svelte Testing Library calls jest-dom "Optional, but highly recommended". [source: svelte-testing] § Component testing [source: stl-setup] § Vitest This repository has neither package and uses `fireEvent` and plain `expect`, for example in `TopBar.svelte.test.ts`. [observed: `client/package.json` and that file, 22 December 2026]

### Doubles for the network and the generated client

- Vitest recommends Mock Service Worker for network requests, intercepting them "without changing any of your application code", with `onUnhandledRequest: 'error'` in its example. [source: vitest-requests] § intro; Configuration
- openapi-fetch's testing page shows a spy passed as the client's `fetch` option to check the requests it sends, and recommends Mock Service Worker for responses ("highly recommended"). [source: openapi-fetch-testing] § Mocking Requests, Mocking Responses
- Vitest cannot mock a call between two functions of the same module, and does not plan to: "making the application testable is not the responsibility of the test runner, but of the application architecture"; it suggests splitting the module or dependency injection. [source: vitest-modules] § Mocking Modules Pitfalls
- This repository injects the double: `createApi({ baseUrl, fetch })` takes a `fetch` that answers `Response` objects and keeps the requests (`client/src/lib/api/client.test.ts`), and a route's `load` gets one in its event (`client/src/routes/[[campaign]]/layout.test.ts`). Both files are tagged `small` and pass the guard, which refuses the global `fetch` but not an injected function. [observed: those files and `small-guard.ts`, `#guardSockets`, 22 December 2026] Mock Service Worker is not installed. [observed: `client/package.json`]
- `vi.stubGlobal` puts a value on `globalThis`; Vitest does not reset it unless `unstubGlobals` is on or `vi.unstubAllGlobals()` is called. [source: vitest-globals] This repository calls `vi.unstubAllGlobals()` in `afterEach`, for example in `client/src/routes/layout.svelte.test.ts`. [observed: that file]

### Timers and the clock

- Fake timers replace `setTimeout` and `setInterval`, so a test advances time (`vi.runAllTimers`, `vi.advanceTimersByTime`, `vi.advanceTimersToNextTimer`) instead of waiting. [source: vitest-timers] § Example
- `vi.waitFor`, `vi.waitUntil` and `expect.poll` advance fake timers by their interval while they wait. [source: vitest-timers] § Automatic Advancing
- The date is faked with `vi.useFakeTimers()` and `vi.setSystemTime()` (`@sinonjs/fake-timers`), and restored with `vi.useRealTimers()`. [source: vitest-dates]
- The guard refuses a real `setTimeout`, `setInterval`, `scheduler.wait`, `Atomics.wait` and `Atomics.waitAsync` in a small test, leaves fake timers in place when they are installed first, and does not see a wait inside Vitest itself (`vi.waitFor`, `expect.poll`), which keeps its own reference to the real timers. [observed: `client/tests/support/small-guard.ts`, its header and `#guardTimers`, 22 December 2026] jsdom's own scheduler is one such real timer (What size, above).

### Property tests with fast-check

- Since version 5 every property is asynchronous, also one whose function is not, and the package has no default export. [source: fast-check-changelog] So a test imports it with `import * as fc` and awaits `fc.assert`. Without the `await`, a property that failed left its test marked as passed in Vitest 5.1.2, and failed the run as an unhandled rejection; ESLint's `no-floating-promises` reports the missing `await`. [observed: `client/src/lib/view/typed-mentions.test.ts` against a module broken on purpose, 26 December 2026]
- A property runs 100 times, each run of the tests with a new seed of fast-check's own, not Vitest's. [observed: `readNumRuns` and `readSeed` in the source of 5.0.1]
- A failure is made as small as it can be, and reported with that counterexample, its `seed` and its `path`; given to `fc.assert`, those two repeat it. [source: fast-check-report]
- The guard on small tests has nothing against it. [observed: the same test, tagged `small`]

### Tags

- Vitest's tags (since 4.1.0) are defined in the configuration; a test using an undefined tag fails the run unless `strictTags` is off, and `--tags-filter` takes expressions such as `db && !flaky`. A tag can carry options such as `timeout` and `retry`. [source: vitest-tags] § Why tags, Defining Tags
- This repository defines `small`, `medium` and `large` with `strictTags: true`; `client/tests/support/size-runner.ts` fails a run with a test that has no size or two, since Vitest passes a test without any tag. [observed: `client/vite.config.ts` and `size-runner.ts`, 22 December 2026]

### What the client's Vitest suite costs

- `vitest run` ran 377 tests in 36 files in 11.2 s of wall time. The 13 jsdom files held 123 tests and 4.3 s of summed file time; the slowest file, `tests/support/wiring.test.ts`, whose 11 tests start Vitest on fixtures in processes of their own, took 10.6 s. [observed: `npx vitest run --reporter=json` in `client/` at 2158cff, on the development machine, 22 December 2026; the run started 17:13:57, after the browser runs below had ended]

## Disagreements between sources

- **jsdom or a browser for components.** Svelte's documentation and Svelte Testing Library set component tests up in jsdom; Svelte's page also offers component tests through Storybook, "run with Vitest's browser mode". Vitest's component guide recommends its browser mode and lists what a simulation misses; its "Why Browser Mode" page says browser mode does not replace an end-to-end runner and starts more slowly. [source: svelte-testing] [source: stl-setup] [source: vitest-component] [source: vitest-browser-why]
- **Testing the component or its logic.** Svelte asks first whether the logic should leave the component and be tested without it. Vitest's component guide treats the component's contract (props, events, renders) as the thing to test. [source: svelte-testing] [source: vitest-component]
- **Mocking modules or injecting.** Vitest's component guide shows `vi.mock` of a child component, and for API requests recommends Mock Service Worker; its mocking page says testability is the architecture's job and points to dependency injection. [source: vitest-component] § Isolation Strategy [source: vitest-modules]

## Where this project departs from the subject

- Component tests run in jsdom, not in Vitest's browser mode, and are medium (foundation design, section 7). What jsdom cannot show (layout, focus rings, motion, real events) is left to the browser tests ([checking the quality floor in a browser](quality-floor-checks.md)).
- `fireEvent` rather than `user-event`, and plain `expect` rather than jest-dom's matchers: neither package is installed. No design document records why.
- Doubles for the network are injected `fetch` functions, not Mock Service Worker.

## Not covered

- Vitest's browser mode was not tried here: how long its start takes on this machine, and whether its component tests could stand in for some browser tests, are open.
- happy-dom was not compared with jsdom.
- Whether other versions of jsdom or Svelte also set a real `setTimeout` on an event or a focus was not checked; the guard's refusals are observed for jsdom 31.3.0 with Svelte 5.63.0 only.
- Mock Service Worker was not evaluated.
- Vitest's `aria-snapshots` and visual regression pages in browser mode were not read.
