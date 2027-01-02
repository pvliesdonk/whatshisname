---
type: Reference
title: Playwright browser tests, and how many combinations to run
description: What a browser test is for once lower levels exist, Playwright's own practice on locators, web-first assertions, isolation, waiting, retries and sharding, what automated accessibility checks with axe find and miss, published practice on combinatorial and pairwise selection, and this repository's browser tests measured per file, project and check, with which check depends on the colour scheme, reduced motion and the engine.
subject_version: "Playwright 1.66.1 (Chromium and WebKit as it builds them); @axe-core/playwright and axe-core 4.14.1; NIST SP 800-142 (October 2010); GOV.UK accessibility tool audit (2017 post; results page updated 13 April 2018); Deque's coverage study (10 March 2021); W3C WAI, Selecting Web Accessibility Evaluation Tools"
valid_for: "Playwright 1.x; axe-core 4.x"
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
  - id: pw-best-practices
    title: "Playwright 1.66.1, Best Practices (docs/src/best-practices-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/best-practices-js.md
    accessed: 2026-12-22
  - id: pw-locators
    title: "Playwright 1.66.1, Locators (docs/src/locators.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/locators.md
    accessed: 2026-12-22
  - id: pw-assertions
    title: "Playwright 1.66.1, Assertions (docs/src/test-assertions-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/test-assertions-js.md
    accessed: 2026-12-22
  - id: pw-actionability
    title: "Playwright 1.66.1, Auto-waiting (docs/src/actionability.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/actionability.md
    accessed: 2026-12-22
  - id: pw-page-api
    title: "Playwright 1.66.1, class Page, page.waitForTimeout (docs/src/api/class-page.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/api/class-page.md
    accessed: 2026-12-22
  - id: pw-clock
    title: "Playwright 1.66.1, Clock (docs/src/clock.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/clock.md
    accessed: 2026-12-22
  - id: pw-parallel
    title: "Playwright 1.66.1, Parallelism (docs/src/test-parallel-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/test-parallel-js.md
    accessed: 2026-12-22
  - id: pw-sharding
    title: "Playwright 1.66.1, Sharding (docs/src/test-sharding-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/test-sharding-js.md
    accessed: 2026-12-26
  - id: pw-retries
    title: "Playwright 1.66.1, Retries (docs/src/test-retries-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/test-retries-js.md
    accessed: 2026-12-22
  - id: pw-a11y
    title: "Playwright 1.66.1, Accessibility testing (docs/src/accessibility-testing-js.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/accessibility-testing-js.md
    accessed: 2026-12-22
  - id: pw-emulation
    title: "Playwright 1.66.1, Emulation (docs/src/emulation.md)"
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/emulation.md
    accessed: 2026-12-22
  - id: svelte-testing
    title: "Svelte docs, Testing (documentation/docs/07-misc/02-testing.md at svelte@5.63.0)"
    resource: https://github.com/sveltejs/svelte/blob/svelte%405.63.0/documentation/docs/07-misc/02-testing.md
    accessed: 2026-12-22
  - id: vitest-browser-why
    title: "Vitest 5.1.2, Why Browser Mode (docs/guide/browser/why.md)"
    resource: https://github.com/vitest-dev/vitest/blob/v5.1.2/docs/guide/browser/why.md
    accessed: 2026-12-22
  - id: axe-readme
    title: "axe-core v4.14.1, README"
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/README.md
    accessed: 2026-12-22
  - id: deque-2021
    title: "Deque Study Shows Its Automated Testing Identifies 57 Percent of Digital Accessibility Issues (Deque Systems, 10 March 2021)"
    resource: https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues/
    accessed: 2026-12-22
  - id: govuk-2017
    title: "What we found when we tested tools on the world's least-accessible webpage (GDS accessibility blog, 24 February 2017)"
    resource: https://accessibility.blog.gov.uk/2017/02/24/what-we-found-when-we-tested-tools-on-the-worlds-least-accessible-webpage/
    accessed: 2026-12-22
  - id: govuk-audit
    title: "Accessibility tools audit results, Overview (GDS accessibility team; last updated 13 April 2018)"
    resource: https://alphagov.github.io/accessibility-tool-audit/
    accessed: 2026-12-22
  - id: wai-selecting
    title: "W3C WAI, Selecting Web Accessibility Evaluation Tools"
    resource: https://www.w3.org/WAI/test-evaluate/tools/selecting/
    accessed: 2026-12-22
  - id: nist-800-142
    title: "Practical Combinatorial Testing, NIST Special Publication 800-142 (D. Richard Kuhn, Raghu N. Kacker, Yu Lei, October 2010)"
    resource: https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-142.pdf
    accessed: 2026-12-22
---

# Playwright browser tests, and how many combinations to run

What the client's Playwright tests (`client/e2e/`) rest on: what a browser test is for once unit and component tests exist, Playwright's own practice, what automated accessibility checks find and miss, what published practice says about choosing combinations of settings, and this repository's suite measured, with the question #406 and #407 ask: how many combinations of state, colour scheme, reduced motion and engine are worth running. How Playwright emulates the preferences, how axe's rules decide, and how WebKit differs from Chromium on this page's checks are in [checking the quality floor in a browser](quality-floor-checks.md), and not repeated here. When the browser tests run in CI is in [CI pipeline design practice](ci-pipeline-design.md).

## Scope

- Covers: the purpose of a browser test beside lower levels, locators, web-first assertions and auto-waiting, fixed waits and the clock, isolation and parallelism, retries, sharding, projects per engine, axe's coverage, combinatorial and pairwise selection, the time this repository's browser tests take, per file, project and check, and what a change of the machine's network does to Chromium.
- Does not cover: how the quality floor's checks decide (the quality-floor page), Firefox, visual comparison of screenshots, merging the reports of shards, CI's runner and the time CI takes.
- Depended on by: `client/playwright.config.ts`, `make test-browser-isolated`, the job `test-browser` in `.github/workflows/ci.yml`, `client/e2e/` (`quality-floor.spec.ts` above all), #406, the `writing-tests` skill, and the test audit that #407 builds.

## Claims

### What a browser test is for

- An end-to-end test lets you "test your full application through the eyes of the user", and its tests "are totally unaware of Svelte as a framework". [source: svelte-testing] § End-to-end tests with Playwright
- Playwright's philosophy: test "user-visible behavior", not "implementation details such as things which users will not typically use, see, or even know about such as the name of a function, whether something is an array, or the CSS class of some element". [source: pw-best-practices] § Test user-visible behavior
- "Only test what you control": a third-party server is replaced with Playwright's network API (`page.route` and `route.fulfill`). [source: pw-best-practices] § Avoid testing third-party dependencies This repository fulfils `/api/me` and `/api/logout` that way to reach the notices of an ended login and of logging out (`client/e2e/quality-floor.spec.ts`). [observed: that file, 22 December 2026]
- Vitest's browser mode, a component test in a real browser, "does not completely replace standalone end-to-end test runners". [source: vitest-browser-why] § Not a Drop-In Replacement Why larger tests exist at all (fidelity, configuration, emergent behaviour) and why they stay few is in [test sizes, scopes and levels](test-sizes-and-levels.md), Larger tests.

### Locators, assertions and waiting

- Locators come with "auto waiting and retry-ability"; Playwright recommends "prioritizing user-facing attributes and explicit contracts" such as `getByRole` over CSS or XPath selectors, which break when the DOM changes. [source: pw-best-practices] § Use locators; Prefer user-facing attributes to XPath or CSS selectors
- Role locators "do not replace accessibility audits and conformance tests, but rather give early feedback about the ARIA guidelines". [source: pw-locators] § Locate by role
- Before a click, Playwright waits until the locator resolves to one element that is visible, stable ("not animating or completed animation"), receives events, is enabled and is not inert. [source: pw-actionability] § Introduction
- Web-first assertions such as `await expect(locator).toBeVisible()` retry until the condition holds; `expect(await locator.isVisible()).toBe(true)` checks once and does not wait. [source: pw-best-practices] § Use web first assertions The default assertion timeout is 5 seconds. [source: pw-assertions] § Introduction
- `page.waitForTimeout` is discouraged: "Never wait for timeout in production. Tests that wait for time are inherently flaky." Locator actions and web assertions wait instead. [source: pw-page-api] § Page.waitForTimeout
- For time-dependent behaviour, `page.clock` overrides `Date`, the timers, `requestAnimationFrame`, `performance` and others; `setFixedTime` is the recommended start, `install` when time must be paused or advanced. [source: pw-clock] § Introduction
- A click or tap with `trial: true` sends its pointer events to the page all the same. Playwright stops them with a listener of its own on the window, in the capture phase, which it adds when it first looks something up in the page. [observed: package, playwright-core 1.66.1, `setupHitTargetInterceptor`] A listener of the page's on the window that was added before that one hears a trial click; one added after it does not. [observed: WebKit in Docker, 2 January 2027, by a probe that clicked Archive in `client/e2e/roster.spec.ts`'s own sheet after a trial click, with the page's scripts held back or not: the click after a trial click was taken for the second of a double tap in 10 of 10 runs with Playwright's listener added last, and in none of 10 with it added first] A trial tap sent no click there. So on a screen that stops second taps (`client/src/lib/view/double-tap.ts`) a test of a double tap waits with `settled` (`client/e2e/floor.ts`) or a trial tap, and not with a trial click (#876).
- When a control is not ready for a click, Playwright tries again and scrolls it to another edge each time: to the end, the centre, then the start. [observed: package, playwright-core 1.66.1, `_retryPointerAction`] So in a sheet that scrolls, where a control ends up depends on how many tries the sheet's rising took: one user stood at 480, 336 or 100 px in 80 runs of one test. [observed: WebKit in Docker, 2 January 2027, by logging where the double tap on noor.el.amrani landed in `client/e2e/roster.spec.ts`, "for a member to add, a double tap on Choose chooses nobody…", before it scrolled] A test that needs it at one place waits with `settled` and scrolls it there itself (#857).
- In WebKit an element that an animation moves can have moved between two calls of `getBoundingClientRect()` in one script, in a sheet on its way up, and by nothing once `settled` had waited. [observed: WebKit in Docker, 2 January 2027, by a probe that read one button of the roster's sheet twice in a row, 4000 times: up to 2.4 px; an earlier probe, in #867, saw 5.8 px] So boxes that are compared are measured after `settled` (#867).

### Isolation, parallelism and retries

- Each test should be "completely isolated from another test", with its own local storage, sessionStorage, cookies and data; a little duplication is acceptable if it keeps tests clear. [source: pw-best-practices] § Make tests as isolated as possible
- Playwright runs tests in worker processes, "each with its own isolated [BrowserContext]", so "cookies, storage and in-memory globals are already isolated"; flakiness comes from state outside a test, such as shared server data, for which it suggests an identifier derived from `testInfo.testId`. Serial mode "is not recommended". [source: pw-parallel] § Avoiding shared state in parallel tests; Serial mode
- Retries are off by default. With retries, a test that fails and then passes is reported "flaky"; after any failure Playwright discards the worker and its browser and starts a new one. [source: pw-retries] § Failures; Retries
- Playwright's best-practice guide records traces on CI "on the first retry of a failed test". [source: pw-best-practices] § Debugging on CI This repository sets `retries: 0` and `trace: 'retain-on-failure'`, with the comment that a retry "would hide a flaky test". [observed: `client/playwright.config.ts`, 22 December 2026] The published case against reruns is in [unit test design, test doubles and flaky tests](unit-test-design-and-doubles.md), Flaky tests.
- A request that a `page.route` handler neither answers nor aborts can still reach the server in WebKit, once the test ends and its page closes. A PATCH of a campaign held so renamed it in the server's database at the second of two such tests in WebKit, and at none of eight in Chromium. [observed: Playwright 1.66.1, WebKit in Docker, 31 December 2026, by reading the campaign after each test] The tests share one database, so the quality floor stops an unanswered change of the campaign's name, and an unanswered archiving, in the page instead (`leaveCampaignCorrectionUnanswered` in `client/e2e/campaign.ts`). Its other unanswered requests are still held by a route. Of those, bringing the campaign back changes nothing, since it is in use there.

### Sharding

- `--shard=x/y` runs one of `y` parts of the suite, each of which can be a CI job of its own. [source: pw-sharding] § Sharding tests between multiple machines
- With `fullyParallel: true` the tests are divided one by one, "ensuring each shard receives an even distribution of tests"; without it whole files are, so files of uneven size make uneven parts. The balance is in the number of tests, and tests skipped statically are not counted. [source: pw-sharding] § Balancing Shards
- Observed on this repository's 1,060 tests (530 in each project): in two parts without `fullyParallel`, a project divides into 488 and 42 tests, since `quality-floor.spec.ts` alone has 375; with it, into 265 and 265. [observed: `npx playwright test --list --project=phone --shard=1/2` and its like, with and without `--fully-parallel`, at b801d3d, 26 December 2026]
- `--project` and `--shard` together divide that project's tests only: the six lists of `phone` and `iphone` in three parts each (177, 177 and 176 tests) hold every test of the whole suite's list, each once. [observed: the same command with `--shard=1/3` to `3/3`, the lists joined, sorted and compared with the whole] `client/tests/browser-test-parts.test.ts` holds that CI names every project and every part.

### Engines and emulated devices

- Playwright advises: "Testing across all browsers ensures your app works for all users", with one project per browser or device. [source: pw-best-practices] § Test across all browsers
- A device from Playwright's registry sets the user agent, screen size, viewport, device scale and whether touch is enabled and the page is mobile; colour scheme, locale and other settings can be emulated beside it. [source: pw-emulation] § Introduction; Devices
- This repository has two projects, `phone` (Pixel 7, Chromium) and `iphone` (iPhone 17, WebKit), and runs every test in both. [observed: `client/playwright.config.ts`; the run below, 149 tests in each project]

### Chromium and the machine's network

Observed on 30 December 2026 with Playwright 1.66.1's headless Chromium 161.0.8219.4 on Linux 7.3: a page fetched from a server on 127.0.0.1 while the interfaces of a network namespace changed, each case twice.

- When an interface that is up gains or loses its IPv6 link-local address, Chromium fails the requests that wait for a connection with `net::ERR_NETWORK_CHANGED`, those to 127.0.0.1 too. Of 12 requests at once, 6 failed; a single request, already being answered, did not. [observed: a veth pair added to a bridge and brought up, as for a container that starts, failed them after 1.3 to 2.0 s; deleting one that was up, as for a container that stops, after 14 to 42 ms]
- Without such an address nothing failed: not when the same pairs, with `addrgenmode none`, were added or deleted, nor when a pair that was down was. [observed: the same script]
- In this repository's tests the request lost was a style sheet, so that controls measured too small, or `/api/me`, so that the page said the server did not answer. [observed: the traces of failed runs at 2ed1de5d, with Docker's interfaces changing in the same minute in the kernel's log; #480, #749]
- `make test-browser-isolated` runs Chromium's tests in a network namespace that has only a loopback interface, which no container changes. WebKit in Docker uses the host's network, so its tests stay in `make test-browser`.

### Automated accessibility checks

- Playwright's disclaimer: "Automated accessibility tests can detect some common accessibility problems such as missing or invalid properties. But many accessibility problems can only be discovered through manual testing." It recommends automated tests together with manual assessments and inclusive testing with people. [source: pw-a11y] § Introduction
- `AxeBuilder.analyze()` scans the page "in its current state", so a test interacts with the page to reach the state before calling it, and its example waits for the revealed element first. [source: pw-a11y] § Configuring axe to scan a specific part of a page
- axe-core's README says: "With axe-core, you can find **on average 57% of WCAG issues automatically**", and that it returns as "incomplete" what it "could not be certain" of, for manual review. [source: axe-readme]
- That figure is Deque's own: anonymised data "from over 2,000 audits ... spanning over 13,000 pages ... covering nearly 300,000 issues", measured by the volume of issues found rather than by the share of WCAG success criteria a tool can test, which Deque says "downplays the effectiveness of automated testing". [source: deque-2021]
- GOV.UK's 2017 audit built a page with 143 barriers in 19 categories and ran 10 tools on it: 42 barriers (29%) were found by none and the tools together found 71%. The best tool by errors and warnings (Tenon) found 37%; counting prompts for a manual check, the best (Asqatasun) found 41%. [source: govuk-2017]
- Its results page, last updated 13 April 2018, lists 142 barriers and 13 tools; axe fully found 29%, and 30% counting potential barriers that need a person to check. [source: govuk-audit] § How did each tool do?
- W3C's WAI: "Tools cannot check all accessibility aspects automatically. Human judgement is required", and they "can not determine accessibility, they can only assist in doing so". [source: wai-selecting] § What Evaluation Tools Can Do and Can Not Do

### Combinations: published practice

- NIST's interaction rule: "Most failures are induced by single factor faults or by the joint combinatorial effect (interaction) of two factors, with progressively fewer failures induced by interactions between three or more factors". [source: nist-800-142] § 2, after Figure 2 Its executive summary puts the empirical bound at "only a few variables interacting (6 or fewer)". [source: nist-800-142] § Executive Summary
- NIST also warns that "pairwise testing may miss 10% to 40% or more of system bugs, and is thus not sufficient for mission-critical software". [source: nist-800-142] § Executive Summary
- Configuration testing was among combinatorial testing's earliest uses: one test suite is run against a covering set of configurations. NIST's example covers every pair of component values (operating system, browser, protocol, processor, database) across 72 possible platforms with 10 tests. [source: nist-800-142] § 2.1.1 Configuration Testing, Table 1
- Of 3,045 denial-of-service vulnerabilities in the National Vulnerability Database, 93% were triggered by one variable and 99% by at most two. [source: nist-800-142] Appendix B, Table 3

### This repository's browser tests, measured

The figures of 22 December 2026 are summed test durations from Playwright's JSON report, not wall time, on the development machine at 2158cff with 8 workers, Chromium on the host and WebKit in Playwright's Docker image (`WEBKIT_IN_DOCKER=1`).

- A whole run (run 1) took 282 s and ran 298 tests (149 in each project): 288 passed, 10 skipped, none flaky; their durations sum to 612.7 s, 273.1 s in `phone` and 339.6 s in `iphone`. [observed: `npx playwright test --reporter=list,json` in `client/`, 22 December 2026, 17:03 to 17:08; Vitest probes for the component-test page ran during its last half-minute]
- By file: `quality-floor.spec.ts` 144 tests and 495.7 s (80.9% of the summed time), `sample.spec.ts` 58 and 49.2 s, `floor-checks.spec.ts` 48 and 31.3 s, `page.spec.ts` 18 and 14.9 s, `top-bar.spec.ts` 8 and 7.1 s, `safe-areas.spec.ts` 12 and 6.9 s, `install.spec.ts` 6 and 5.1 s, `look.spec.ts` 4 and 2.4 s. [observed: the same run] #406 reports 144 of 298 tests and 526 of 615 s of test time (86%) for the file in a CI run with 2 workers (run 51035989672). [observed: #406's description, read 22 December 2026] CI's runs were not re-measured here.
- `quality-floor.spec.ts` runs, for each of 24 states (19 at phone width, 5 at 1280 × 800) and in each engine, three tests: one in light and one in dark, each running four checks (touch targets, field text, axe, keyboard focus), and one under reduced motion running two (keyboard focus and movement). 24 × 3 × 2 = 144; it is not a full factorial of scheme × motion. [observed: `client/e2e/quality-floor.spec.ts`, 22 December 2026] The 96 scheme tests summed 466.7 s, the 48 reduced-motion tests 29.0 s. [observed: the same run]
- A second run (run 2) timed the spec check by check, in a copy that recorded each step. Its 96 scheme tests spent 426.7 s in the timed steps: 333.0 s in the focus check (78% of the 426.7 s), 49.0 s reaching their state (11%), 42.9 s in axe (10%), 1.0 s measuring targets and 0.8 s measuring fields. By engine: focus 163.0 s in Chromium and 170.0 s in WebKit, axe 15.1 s and 27.8 s. [observed: `quality-floor.spec.ts` copied to the scratchpad with timestamps around each check, run with the project's Playwright configuration, 144 passed in 4.3 minutes, 22 December 2026, 17:09 to 17:13, with the machine otherwise idle]
- The focus check reports a control as failing when it is not reached, does not match `:focus-visible`, shows a ring thinner than 2 px, or has the same outline and box shadow, colours included, focused as unfocused (`client/e2e/floor.ts`, `focusWithoutRing`). [observed: that file] It waits for the page's animations to finish (`settled`), then presses Tab until every control it expects has been reached (at most twice the number of controls plus two presses). [observed: that file] Until 28 December 2026 it waited on `settled` after each press too [observed: that file at 56c08ff], and m3-svelte draws its focus ring as a 0.6 s animation (quality-floor page, How m3-svelte draws keyboard focus). Timed inside the check, the waits in `settled` took 318.7 s of the 336.3 s the 96 scheme tests spent in the focus check (95%; `phone`, Chromium, 158.9 of 163.9 s; `iphone`, WebKit, 159.8 of 172.5 s), over 670 calls, 0.48 s each on average. [observed: run 3, a copy of `floor.ts` that timed each `settled` call in `focusWithoutRing`, the scheme tests only, 8 workers, 22 December 2026, at 1b064bc; 96 passed in 4.2 min] `settled` waits for every running animation on the page, so this was the time spent on the ring's animation and whatever else moves after the first blur and after each Tab press, not the ring alone.

On 28 December 2026 the focus check stopped waiting for the animations after each press: it ends them (quality-floor page, Animations). The figures above are from before that. These compare the two on the same machine, at 56c08ff and with that change on top of it:

| | Waiting | Ending |
|---|---|---|
| The whole suite, wall time, Chromium | 580 s (818 tests) | 298 s (822) |
| The whole suite, wall time, WebKit | 832 s (804) | 527 s (808) |
| Summed test time of `quality-floor.spec.ts`, Chromium | 2,445 s of 2,837 s | 1,033 s of 1,428 s |
| The same, WebKit | 3,322 s of 4,067 s | 1,845 s of 2,560 s |
| The focus check alone in that file's tests, summed, Chromium | 1,396 s | 91 s |
| The same, WebKit | 1,580 s | 296 s |

[observed: the first four rows from one run of each suite and engine with Playwright's list reporter, 5 workers, one engine after the other and nothing beside it, WebKit in Docker, 27 and 28 December 2026; the last two from a copy of `floor.ts` that timed `focusWithoutRing`, 6 workers, 528 tests in each engine] The quality floor has 176 states by then, and the four tests more are those that hold the new way.

### Which check depends on which factor

Each cell says whether a check's result can change with the factor, and from what evidence.

| Check (`floor.ts`) | Colour scheme | Reduced motion | Engine |
|---|---|---|---|
| Touch targets (`smallTargets`) | No: the scheme changes only colours (below) | Only while something moves: the sheet measured under 44 px mid-rise, so the states that open it wait for animations to end (`settled`) | Yes: WebKit lays out in 64ths of a pixel |
| Field text (`smallFields`) | No: font sizes do not depend on colour | No | No difference observed |
| axe (`accessibilityProblems`) | Yes, for contrast: the colours differ; its other rules read the DOM and ARIA, which the scheme does not change | m3-svelte's ripple, which it does not draw under reduced motion, can leave a label's contrast undecided; only the states that tap a tab wait for it to go | Yes: an obscured-element finding in WebKit only |
| Keyboard focus (`focusWithoutRing`) | In one comparison only: reaching a control, `:focus-visible` and the ring's width do not depend on colour, but "looks the same focused as unfocused" compares the outline and the shadow, colours included | Yes: the ring is an animation's end state | Yes: `:focus-visible` after `showModal()`, and `box-shadow` on a platform-drawn button, differ |
| Movement (`movingUnderReducedMotion`) | No | It is the factor | Not observed |

- In the client, the colour scheme reaches the page through `light-dark()` in `client/src/lib/theme/colours.css` and its `color-scheme: light dark`, and through `client/src/app.html`, which sets `color-scheme: light dark` before the stylesheet loads and gives the browser's own bar the theme's ground with two `theme-color` values chosen by `media` ([the look](../look.md); [a look that fits each platform](cross-platform-look.md)). Only those two `theme-color` meta elements in `app.html` query `prefers-color-scheme`; no stylesheet, Svelte component or script in `client/src` does, and m3-svelte's package does not either. [observed: `grep` over `client/src` and `client/node_modules/m3-svelte/package`, 22 December 2026] The metas colour the browser's bar, outside the page, which none of the floor's checks reads: they measure the page's elements and run axe on its DOM. They therefore leave the combinations below as they are. Inside the page the scheme changes colours and nothing else, which is what the scheme column rests on.
- Reduced motion reaches the page through `theme.css`'s `@media (prefers-reduced-motion: reduce)` rule, `client/src/lib/view/still.ts` and m3-svelte's `etc/layer.js` (its ripple). [observed: the same `grep`] The ring as an animation's end state, the ripple, the sheet's sizes mid-rise and every engine difference in the table are recorded, with their evidence, in the quality-floor page: How m3-svelte draws keyboard focus, Where this project departs from the subject, and In WebKit.

### What follows for the combinations (a derivation, not a decision)

- Every check in the table has an observed engine difference except field text and movement, so the evidence supports running the checks in both engines; the state is the other factor every check depends on.
- If the scheme changes only colours, a dark test's touch targets and field text repeat the light test's results. Its keyboard focus repeats them too, except for a control whose focused look differs from its unfocused one by colour alone, which the last comparison can pass in one scheme and fail in the other. axe's contrast can differ. A dark test running axe alone would drop 48 focus runs: at run 2's average of 3.47 s per focus check, about 167 s of the 426.7 s its scheme tests spent in the timed steps, before the check stopped waiting (above). It would also drop that colour-only case in dark; every scheme test passed in run 1, so no state fails that comparison in either scheme today. m3-svelte's ring is a box shadow that grows from 0 to 3 px on focus (quality-floor page, How m3-svelte draws keyboard focus), so for its controls the width alone tells the focused look from the unfocused one; a ring of the client's own would not have to.
- A covering set of every pair of factors needs at least as many runs as the largest pair's product. Every pair with state is the largest (24 × 2 = 48), so a pairwise set over state, engine, scheme and reduced motion has at least 48 test runs, against 144 test runs on 22 December 2026 (24 states × 2 engines × 3: light, dark and reduced motion; a reduced-motion run carries two checks, not four). In such a set each state is checked in dark in one engine only, so a failure that needs a state, an engine and the dark scheme together (a three-way interaction) can go unseen; NIST's interaction rule says such failures are fewer than one- and two-way ones, and that pairwise testing alone can miss 10% to 40% of bugs.
- None of these is adopted: every state keeps every check in light and in dark. The owner had the wait shortened first (#423, 27 December 2026), and decides on fewer checks in dark only if that gains too little.

## Disagreements between sources

- **How much axe finds.** Deque, counting issues by volume over 2,000 audits, says 57% on average. GOV.UK counted the barriers on one page built to fail: in its 2017 post 10 tools together found 71%, and its results page of 2018 (142 barriers, 13 tools) has axe fully finding 29% (30% with potential barriers). The two measure different things, with different axe versions. [source: deque-2021] [source: govuk-2017] [source: govuk-audit]

## Where this project departs from the subject

- `retries: 0`, against the guide's retry-based traces: a retry would hide a flaky test (`client/playwright.config.ts`).
- The browser tests run in CI after merge, not on each pull request, except on Renovate's, whose non-major updates merge unread ([#406](https://github.com/pvliesdonk/whatshisname/issues/406); the foundation design, section 7), against Playwright's "Ideally you should run your tests on each commit and pull request". [source: pw-best-practices] § Run tests on CI
- Firefox is not run: the projects are the engines of the phones the notebook is for.

## Not covered

- CI's own timings: runner speed, the WebKit image's start, and whether CI's share for the quality floor still matches #406's 86%.
- NIST's later work on combinatorial coverage measurement, and any study of pairwise selection for browser and accessibility settings in particular.
- Deque's full coverage report (behind a form), and any audit of axe-core 4.14.
- Visual comparison (`toHaveScreenshot`) and ARIA snapshots, which this repository does not use.
