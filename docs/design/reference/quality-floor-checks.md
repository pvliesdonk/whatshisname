---
type: Reference
title: "Checking the quality floor in a browser: emulated preferences, keyboard focus, animations, axe and the sizes behind the floor"
description: How Playwright emulates colour scheme and reduced motion, when :focus-visible matches, what getAnimations() returns, what axe-core's target-size, color-contrast and scrollable-region-focusable rules check and leave undecided, how m3-svelte draws keyboard focus, and the WCAG and Material sizes the floor's numbers come from.
subject_version: "Playwright 1.66.1 (Chromium 161, WebKit 27.2); axe-core 4.14.1 with @axe-core/playwright 4.14.1; Selectors 4 ED 10 Nov 2026; Web Animations 1 ED 15 Dec 2026 (finish(): ED 23 Dec 2026); CSS Animations 2 ED 18 Dec 2026; CSS Transitions 2 ED 22 Apr 2026; WCAG 2.2 (Rec. 12 Dec 2024); m3-svelte 7.3.0"
valid_for: "Playwright 1.x; axe-core 4.x; m3-svelte 7.x"
generated:
  by: process:researching-references
  at: 2026-12-21T06:50:00+00:00
stale_after: 2027-06-21T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-21T06:53:00+00:00
status: stable
sources:
  - id: pw-page
    title: Playwright, class Page, page.emulateMedia
    resource: https://playwright.dev/docs/api/class-page#page-emulate-media
    accessed: 2026-12-21
  - id: pw-testoptions
    title: Playwright, class TestOptions (colorScheme, reducedMotion)
    resource: https://playwright.dev/docs/api/class-testoptions
    accessed: 2026-12-21
  - id: pw-keyboard
    title: Playwright, class Keyboard
    resource: https://playwright.dev/docs/api/class-keyboard
    accessed: 2026-12-21
  - id: selectors-4
    title: "Selectors Level 4, Editor's Draft 10 November 2026, §9.4 The Focus-Indicated Pseudo-class: :focus-visible"
    resource: https://drafts.csswg.org/selectors-4/#the-focus-visible-pseudo
    accessed: 2026-12-21
  - id: html-focus
    title: WHATWG HTML, focus() (focusing steps and focusVisible)
    resource: https://html.spec.whatwg.org/multipage/interaction.html#dom-focus
    accessed: 2026-12-21
  - id: web-animations
    title: "Web Animations Level 1, Editor's Draft 15 December 2026 (getAnimations, relevant animations, AnimationPlayState)"
    resource: https://drafts.csswg.org/web-animations-1/#relevant-animations-section
    accessed: 2026-12-21
  - id: web-animations-finish
    title: "Web Animations Level 1, Editor's Draft 23 December 2026, § 1.1 Use cases (Testing animations) and § 4.5.13 (Finishing an animation)"
    resource: https://drafts.csswg.org/web-animations-1/#finishing-an-animation-section
    accessed: 2026-12-27
  - id: css-animations-2
    title: "CSS Animations Level 2, Editor's Draft 18 December 2026, the CSSAnimation interface"
    resource: https://drafts.csswg.org/css-animations-2/#cssanimation
    accessed: 2026-12-21
  - id: css-transitions-2
    title: "CSS Transitions Level 2, Editor's Draft 22 April 2026, the CSSTransition interface"
    resource: https://drafts.csswg.org/css-transitions-2/#csstransition
    accessed: 2026-12-21
  - id: axe-target-size
    title: axe-core v4.14.1, lib/rules/target-size.json and lib/checks/mobile/target-size.json
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/rules/target-size.json
    accessed: 2026-12-21
  - id: axe-rule-should-run
    title: axe-core v4.14.1, lib/core/utils/rule-should-run.js
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/core/utils/rule-should-run.js
    accessed: 2026-12-21
  - id: axe-rule-descriptions
    title: axe-core v4.14.1, doc/rule-descriptions.md
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/doc/rule-descriptions.md
    accessed: 2026-12-21
  - id: pw-docker
    title: Playwright 1.66.1, docs/src/docker.md (Remote Connection)
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/docker.md
    accessed: 2026-12-21
  - id: pw-requirements
    title: Playwright 1.66.1, docs/src/intro-js.md (System requirements)
    resource: https://github.com/microsoft/playwright/blob/v1.66.1/docs/src/intro-js.md
    accessed: 2026-12-21
  - id: axe-color-contrast
    title: axe-core v4.14.1, lib/checks/color/color-contrast.json and color-contrast-evaluate.js
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/checks/color/color-contrast.json
    accessed: 2026-12-21
  - id: axe-scrollable-region
    title: axe-core v4.14.1, lib/rules/scrollable-region-focusable.json and scrollable-region-focusable-matches.js, lib/checks/keyboard/focusable-content-evaluate.js and focusable-element-evaluate.js
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/rules/scrollable-region-focusable-matches.js
    accessed: 2026-12-27
  - id: html-aria-textarea
    title: ARIA in HTML, W3C, the textarea element
    resource: https://www.w3.org/TR/html-aria/#el-textarea
    accessed: 2026-12-27
  - id: apg-combobox
    title: ARIA Authoring Practices Guide, W3C, Combobox Pattern (Listbox Popup Keyboard Interaction)
    resource: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
    accessed: 2026-12-27
  - id: wcag22
    title: Web Content Accessibility Guidelines 2.2, W3C Recommendation 12 December 2024
    resource: https://www.w3.org/TR/WCAG22/
    accessed: 2026-12-21
  - id: m3-structure
    title: Material Design 3, Structure (Touch and pointer target sizes)
    resource: https://m3.material.io/foundations/designing/structure
    accessed: 2026-12-21
  - id: mdn-prm
    title: MDN, prefers-reduced-motion
    resource: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion
    accessed: 2026-12-21
  - id: mdn-pcs
    title: MDN, prefers-color-scheme
    resource: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-color-scheme
    accessed: 2026-12-21
  - id: css-color-adjust-1
    title: "CSS Color Adjustment Module Level 1, W3C Candidate Recommendation Snapshot 16 December 2025, §3.1 Properties Affected by Forced Colors Mode"
    resource: https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties
    accessed: 2026-12-26
---

# Checking the quality floor in a browser

What the browser, Playwright, axe-core and m3-svelte do underneath the quality-floor checks (`client/e2e/floor.ts`, #335), and where the floor's numbers come from, with how WebKit runs them (#336). It leaves out Safari itself, screen readers, and a static check of the components' stylesheets.

## Scope

- Covers: emulating `prefers-color-scheme` and `prefers-reduced-motion` in Playwright; when `:focus-visible` matches; what `getAnimations()` returns; axe-core's `target-size`, `color-contrast` and `scrollable-region-focusable` rules; how m3-svelte draws keyboard focus; the WCAG 2.2 and Material sizes behind 44 px, 24 px and a 2 px ring.
- Does not cover: WebKit and Firefox; `forced-colors`, but for what it does to a shadow, a background and an outline; text-size settings; what a screen reader announces.
- Depended on by: `client/e2e/floor.ts`, `client/e2e/quality-floor.spec.ts`, `client/e2e/floor-checks.spec.ts`, `client/e2e/mention-popup.spec.ts` and `client/src/lib/view/MentionPopup.svelte` (the list that scrolls), `client/src/lib/theme/theme.css` (its reduced-motion rule), `client/src/lib/view/MentionedText.svelte` (a mention in forced colours), [The look](../look.md), The quality floor.

## Claims

### Emulated preferences

- `page.emulateMedia` takes `colorScheme` as `"light"`, `"dark"` or `null` (`"no-preference"` is deprecated) and `reducedMotion` as `"reduce"`, `"no-preference"` or `null`; `null` "disables" the emulation. [source: pw-page]
- As test options, `colorScheme` defaults to `'light'` and `reducedMotion` to `'no-preference'`, and `null` "resets emulation to system defaults". [source: pw-testoptions] So a browser test that sets neither runs in light, with motion.
- `reduce` "Indicates that a user has enabled the setting on their device for reduced motion"; `light` also covers a user who "has not expressed an active preference". [source: mdn-prm] [source: mdn-pcs]

### Keyboard focus and :focus-visible

- Which focus is indicated is the browser's choice: "User agents can choose their own heuristics for when to indicate focus"; the suggestions are non-normative. [source: selectors-4]
- One of them: "If the user interacts with the page via keyboard or some other non-pointing device, indicate focus." For focus moved by script, indicate it when the previously focused element did. [source: selectors-4]
- HTML's `focus()` indicates focus when `focusVisible` is true, or when it is absent and "in an implementation-defined way the user agent determines it would be best to do so". [source: html-focus]
- Playwright's keyboard methods "fire events as if they were generated from a real keyboard". Its documentation does not say whether they are trusted events. [source: pw-keyboard] In Chromium, a button reached with `keyboard.press('Tab')` matches `:focus-visible`; a later `locator.focus()`, after that keyboard focus, matched too, as the heuristic for script focus predicts. [observed: a probe spec on today's page, Playwright 1.66.1, 2026-12-21] So the focus check reaches each control with Tab, which every heuristic indicates, and does not rely on script focus, which depends on what had focus before.
- Tab passed over a disabled button, a button inside an `inert` subtree, and the second radio button of an unchecked group, stopping at the first. [observed: `client/e2e/floor-checks.spec.ts`, "the focus check expects no stop Tab passes over", Chromium, 2026-12-21] The focus check leaves those out of what it expects Tab to reach.
- WCAG 2.4.7 (AA): "Any keyboard operable user interface has a mode of operation where the keyboard focus indicator is visible." 2.4.13 Focus Appearance (AAA) asks for an indicator at least as large as "a 2 CSS pixel thick perimeter of the unfocused component". [source: wcag22] The check's 2 px ring comes from the latter.

### How m3-svelte draws keyboard focus

- m3-svelte sets `outline: none` on `:focus-visible` and applies `--m3-focused-outward`, an animation, `focus-outward 0.6s ... forwards`, from `box-shadow: 0 0 0 0px var(--m3c-secondary)` to `0 0 0 3px`. ListItem, MenuItem, Select and SelectOutlined use the inward variant, an inset shadow. [observed: package, m3-svelte 7.3.0, `etc/styles.css`]
- Its checkbox, radio, switch and slider draw focus on a sibling of the focused input (`input:focus-visible + .layer-container`, `input:focus-visible ~ .handle`), and its state layer (`.m3-layer::after`) rises to 12 % opacity on focus. [observed: package, m3-svelte 7.3.0, `etc/layer.css` and `forms/*.svelte`]
- So the ring exists only as an animation's end state. Under `animation: none` a focused button showed `box-shadow: none` and only the 12 % state layer; with durations of `0s` instead, it showed `rgb(119, 87, 74) 0px 0px 0px 3px`. [observed: a probe spec, the Menu button under `reducedMotion: 'reduce'`, Chromium, 2026-12-21] Held by `client/e2e/quality-floor.spec.ts`, the "keeps still under reduced motion" tests, which failed with the old rule.

### Forced colours

- Under `forced-colors: active`, "box-shadow and text-shadow compute to none", and a background colour is "forced to the color opposite the color property's system color value", keeping its alpha. An outline stays: its colour alone is forced. [source: css-color-adjust-1] So m3-svelte's ring, a shadow, is gone there, and so is what a tint said.
- With Playwright's `emulateMedia({ forcedColors: 'active' })`, Chromium 161 does so: of a link with a shadow, a red background and an outline, the shadow computed to `none`, the background to white, and the outline kept its width and style in another colour. WebKit 27.2 matches the media query and forces nothing: all three stayed as styled. [observed: a probe spec, 2026-12-26] So a test in WebKit sees what a page's own `@media (forced-colors: active)` rules do, and not what the mode takes away.
- A mention in an entry's text therefore has an outline for its focus and an underline in forced colours (`client/src/lib/view/MentionedText.svelte`). Held by `client/e2e/page.spec.ts`, "a mention shows as a link, and its focus, also in forced colours".

### Animations

- `document.getAnimations()` "Returns the set of relevant animations for a subtree for the document", and "Calling this method triggers a style change event". [source: web-animations]
- "An animation is relevant if: Its associated effect is current or in effect, and Its replace state is not removed." [source: web-animations] So a finished animation that `fill-mode: forwards` keeps in effect is still returned, with `playState` `"finished"`; the four states are `idle`, `running`, `paused` and `finished`. [source: web-animations] The motion check therefore counts only `running` ones; an animation with a pending play task already reads as `running`, one with a pending pause task as `paused`, and `pending` is true for either. [source: web-animations] Waiting for `finished` resolves only when an animation ends: one that repeats for ever, a paused one, and one with a pause pending never do, so `settled` in `client/e2e/floor.ts` waits only for animations playing towards an end, and the focus check ends only those (below). [observed: `client/e2e/floor-checks.spec.ts`, the tests "does not wait for an animation that never ends" and "does not wait for a paused animation", which timed out while the check waited on them, Chromium, 2026-12-21]
- `finish()` takes an animation to the end of its direction at once. It throws an `InvalidStateError` when the playback rate is zero, or when it is above zero and the end is infinity. [source: web-animations-finish] The draft gives it as the way to test a page without waiting for its animations, followed by "Wait one frame so that event handlers have a chance to run". [source: web-animations-finish] So the focus check ends the page's animations after each Tab (`endAnimations` in `client/e2e/floor.ts`), waits a frame, and ends what the page then started, ten times at most, since an animation that a page starts again at every end never stops. Held by `client/e2e/floor-checks.spec.ts`, the tests on a ring that grows for ten minutes, on one that is gone once it has been shown, and on an animation that starts again, each of which fails in Chromium 161 and in WebKit 27.2 without its part of this.
- The ring after that is the one that is there after waiting. In every test of `client/e2e/quality-floor.spec.ts`, 528 in each engine, run once with each way from a fresh page, each control that Tab reached had the same outline, box shadow and `:focus-visible` either way: 3,783 stops of Tab in Chromium, where the styles, place and size of the control were the same too, and all those in WebKit that both runs had. [observed: a copy of `floor.ts` that recorded each stop, Chromium 161 and WebKit 27.2, 27 and 28 December 2026] The two runs in WebKit differed in three things that differ between two runs with waiting as well: whether the pointer tints the field that lies under it, how far a text area with more text than it shows is scrolled, and whether the first Tab stops at a dialog that lies under another. In nine of its tests one run also had an entity on the page that another test had added to the database they share.
- What ending leaves out is time: the page no longer stands still for about half a second after each Tab, so what a timer or a late answer changes after a Tab, such as a ring taken away or a focus moved on, is not seen. Waiting for the animations saw it only when it came before the last of them ended.
- CSS animations and transitions are `Animation` objects (`CSSAnimation`, `CSSTransition`) that `getAnimations()` returns, alongside animations started by script. [source: css-animations-2] [source: css-transitions-2] Held by `client/e2e/floor-checks.spec.ts`, "the motion check names a transition and an animation started by script".

### axe-core

- `target-size` checks WCAG 2.5.8 with `"minSize": 24`, tagged `wcag22aa`, and is `"enabled": false`; the rule descriptions say the WCAG 2.2 rules "are disabled by default, until WCAG 2.2 is more widely adopted and required". [source: axe-target-size] [source: axe-rule-descriptions]
- A rule disabled by default still runs when the run selects it by tag: `rule-should-run.js` checks `rule.enabled` only when no tag is included. [source: axe-rule-should-run] With `withTags([... 'wcag22aa'])`, `target-size` appears among the results. [observed: a probe spec on today's page, @axe-core/playwright 4.14.1, 2026-12-21]
- `color-contrast` expects 4.5:1 for normal text and 3:1 for large text. It leaves a node undecided ("incomplete") when it cannot work out the background: a background image or gradient, an overlapping or partly hidden element, alpha transparency, a pseudo-element covering more than a quarter of the element, text outside the viewport, complex text shadows. [source: axe-color-contrast] An undecided node is neither a pass nor a violation, which is why the check fails on undecided contrast too.
- In the dark scheme axe decides every pair on today's page with its open menu (7 nodes pass, none undecided): it reads the computed colours, which `light-dark()` has already resolved. [observed: a probe spec, Chromium, 2026-12-21]
- `scrollable-region-focusable` (WCAG 2.1.1) looks at an element that scrolls with something out of its sight, but for the popup of a `combobox`. It passes one that Tab reaches or that has something in it Tab reaches, leaves it undecided when what is in it has only a negative `tabindex`, since "Elements with a tabindex can be given focus by script, which cannot be determined automatically", and otherwise names it. [source: axe-scrollable-region]
- A `<textarea>` may have no role but `textbox` [source: html-aria-textarea], so a list that belongs to one gets no such exemption. The practices for a listbox popup keep "DOM focus" on the field and move within the list by `aria-activedescendant`. [source: apg-combobox]
- For a `listbox` that scrolls, in both engines: without any `tabindex` axe names it; with `tabindex="-1"` on its options it is undecided, and in Chromium Tab then stops at the list itself; with `tabindex="-1"` on the list too it is undecided, and Tab goes past it to the next control; with `tabindex="0"` on the list it passes, and Tab stops there. [observed: a probe spec on a plain page, Chromium 161 and WebKit 27.2, axe-core 4.14.1, 2026-12-27]

### The sizes behind the floor

- WCAG 2.5.8 Target Size (Minimum), AA: "at least 24 by 24 CSS pixels", with exceptions for spacing, an equivalent control, inline targets ("in a sentence or its size is otherwise constrained by the line-height of non-target text"), user-agent controls and essential ones. 2.5.5 Target Size (Enhanced), AAA: "at least 44 by 44 CSS pixels", with the same kinds of exception. [source: wcag22] The floor's 44 px is 2.5.5's; which of its exceptions the floor takes: Where this project departs, below.
- Material: "For most platforms, consider making touch targets at least 48 x 48dp", and "Consider making pointer targets minimums 44 x 44dp". [source: m3-structure]
- WCAG 1.4.3 asks for 4.5:1 (3:1 for large text) and 1.4.11 for 3:1 for user-interface components against adjacent colours; 2.3.3 (AAA) asks that "Motion animation triggered by interaction can be disabled". [source: wcag22]
- The 16 px floor for fields is the size below which Safari on iOS zooms in on a field when it is focused. [unverified] Known from developer reports, not from Apple's documentation; verify in WebKit with #336.

### Running WebKit

- Playwright 1.66.1 supports Debian 12 and 13 and Ubuntu 22.04, 24.04 and 26.04 among Linux systems. [source: pw-requirements] On Arch Linux `playwright install webkit` downloads the Ubuntu 24.04 build and refuses to finish, naming the missing `libicu74` and `libxml2` (Arch has ICU 78 and libxml2 2.15); the build also lacks `libjxl.so.0.8` and `libbacktrace.so.0`. [observed: `ldd` on the downloaded MiniBrowser, 2026-12-21]
- Playwright documents running its server in its Docker image, for "unsupported Linux distributions", with the tests on the host connecting to it: `run-server`, and `connectOptions` or `PW_TEST_CONNECT_WS_ENDPOINT` in the tests. The server's Playwright version must match the tests'. [source: pw-docker]
- The server has no authentication: any client that can reach its port controls its browsers. Playwright advises publishing the port only to trusted clients and, against other local users, serving it at an unguessable path with `--path`. [source: pw-docker]
- The image `mcr.microsoft.com/playwright:v1.66.1-noble` holds the browsers in `/ms-playwright` and Node 26, but not the `playwright` package; Playwright's own example fetches that with `npx -y`. [observed: `docker run` listing `/usr/local/lib/node_modules` and `/ms-playwright`, 2026-12-21] This project mounts the client's locked `node_modules` read-only instead and runs its `playwright/cli.js run-server` on 127.0.0.1 with the host's network, under a path made for the run (`client/playwright.config.ts`, `WEBKIT_IN_DOCKER=1`). CI does so too.
- On a GitHub `ubuntu-26.04` runner, `playwright install --with-deps --only-shell chromium webkit` installed 187 packages, 140 MB, from `azure.archive.ubuntu.com`: in 6 s in one run (24.8 MB/s) and in 17 minutes in another (138 kB/s) half an hour earlier. [observed: runs 51057289093 and 51050696585, 2026-12-22] The image comes from Microsoft's registry instead, 997 MB compressed for `v1.66.1-noble`. [observed: its manifest, 2026-12-22]
- Ended with `SIGKILL`, Playwright's default for a web server, `docker run` left the container running. `SIGTERM` (`gracefulShutdown`) ended it after a short run, but not after the whole suite: the server had not ended within the 10 seconds, Playwright then killed `docker run`, and the container kept the port, which failed the next run. Sent to the container itself (`docker kill --signal TERM`), the same signal ended it within a second. [observed: `docker ps` and `DEBUG=pw:webserver` after runs, 2026-12-21] So the run names its container and removes it with `docker rm --force` in a global teardown (`client/e2e/webkit-teardown.ts`), which Playwright runs before it stops its web servers [observed: Playwright 1.66.1's `lib/runner/index.js`, `createGlobalSetupTasks`, 2026-12-21]; after the whole suite, no container was left.

### In WebKit

Observed with Playwright 1.66.1's WebKit 27.2 (Linux, iPhone 17 emulated), on 21 December 2026; not Safari on an iPhone.

- WebKit lays out in 64ths of a pixel: a button styled 44 px high measured 43.999996185302734 px with `getBoundingClientRect()` at a device scale of 3. [observed: a probe spec, WebKit 27.2] The target check rounds each size to the hundredth of a pixel, so 44 passes and 43.5 still fails. Held by `client/e2e/floor-checks.spec.ts`, "the target check names a control smaller than 44 px".
- A button the platform draws (`appearance: auto`) computes `box-shadow: none` whatever its style says; with `appearance: none` it computes the shadow it was given. [observed: a probe spec, WebKit 27.2; Chromium computes the shadow either way] m3-svelte's controls draw their own, and the focus check finds their rings in WebKit. The check's fixtures with a shadow ring set `appearance: none`.
- After a click opens a modal dialog with `showModal()`, the control the dialog focuses matches `:focus-visible` in WebKit and not in Chromium: the session sheet opens with a ring on Close and its state layer at 12%. [observed: `#/sample`, Session 3 clicked, WebKit 27.2 and Chromium 161] Whether Safari on an iPhone does the same after a tap is not settled here.
- axe found the question above the panel's bar partly hidden ("elmPartiallyObscuring") in WebKit only; its box runs under the answer buttons below it, in both engines. [observed: `elementFromPoint` at its corners, WebKit 27.2 and Chromium 161]

## Where this project departs from the subject

- The floor holds every control to 44 px each way, without 2.5.5's spacing exception, and with its inline exception for a mention in the text of an entry only, and not to Material's 48 dp ([The look](../look.md), The quality floor).
- The focus check asks for a ring on the focused element itself. A component that draws focus on another element (m3-svelte's checkbox, radio, switch and slider) fails it until the check learns that component.
- It has learnt one: a radio button or checkbox drawn transparent behind its label, as m3-svelte's `Tabs` and `VariableTabs` draw their tabs (`opacity: 0`, `position: absolute`, `pointer-events: none`), is measured and read for its ring on its label (`checkVisibility({ opacityProperty: true })` is false for it, and `labels[0]` is the label). [observed: package, m3-svelte 7.3.0, `nav/VariableTabs.svelte`] The label draws focus only as a change of colour, so the theme gives it m3-svelte's inward ring. Held by `client/e2e/floor-checks.spec.ts`, the two "drawn transparent" tests.
- The field check counts only what is typed into: a radio button, a checkbox, a slider, a picker and an input that is a button are left out, since a 13 px radio button behind a tab's label has no text.
- m3-svelte's ripple, the circle a tap spreads over a control, is an SVG (class `active-ripple`) animated by SMIL `<animate>`, which it removes once faded. [observed: package, m3-svelte 7.3.0, `etc/layer.js`] `document.getAnimations()` returned nothing while it lay across a tapped tab's label, and axe left that label's contrast undecided ("overlapped by another element") until it was gone. [observed: a probe spec, Chromium, 2026-12-21] A state reached by a tap waits for the ripple to go before the checks run. m3-svelte draws no ripple under reduced motion.
- The sheet rises from the bottom edge by a transform. Measured mid-way, Cancel and Add came out at 43.99993896484375 px high, under the 44 px floor; once risen they measure 44 [observed: `make test-browser`, "the sheet that adds an entity meets the quality floor in light", Chromium, 2026-12-21]. Each state that opens the sheet waits for its animations to end (`settled`) before the checks run. Held by `client/e2e/quality-floor.spec.ts`, the two sheet states, which passed 30 of 30 runs repeated so.
- While a modal dialog is open (`:modal`), the focus check expects Tab to reach only the controls inside it: `showModal()` makes the rest of the page inert without an `inert` attribute, so `closest('[inert]')` does not see it. Held by `client/e2e/floor-checks.spec.ts`, "the focus check expects no stop outside an open modal dialog", which named the button behind the dialog before the check learnt it. Of two that are open, only the controls of the one on top are expected, and that is taken to be the later one in the page. Held by "the focus check expects no stop in a modal dialog that lies under another".
- m3-svelte's filled text field draws its label, and a transparent layer for its states (`.layer`), over the input. [observed: package, m3-svelte 7.3.0, `forms/TextField.svelte`] axe leaves the contrast of the field's text and of its label undecided ("bgOverlap"), and an empty field's undecided ("emptyValue"). [observed: a probe spec on the sheet, Chromium, axe-core 4.14.1, 2026-12-21] Lifting the label above the layer let axe decide the label, but not the field's own text. So the check passes an empty field, which has no text, and measures the text of a field or of its label against the field's background colour, when both are opaque, with WCAG 2.2's relative luminance and contrast ratio, failing below 4.5:1; anything else stays undecided and fails. Held by `client/e2e/floor-checks.spec.ts`, the three tests on a field, and by the sheet filled in among the floor's states.
- axe also leaves undecided text that another element lies over where the text is scrolled under it: at an iPhone's height (402 × 681), Correct on the last entry of a panel, under the panel's sticky bar ("bgOverlap"). [observed: a probe spec on `#/sample/find-the-ferryman`, Chromium 161 and WebKit 27.2, axe-core 4.14.1, 2026-12-21] And text a drawn pseudo-element lies over, as m3-svelte's state layer does at 12% on a focused control ("pseudoContent"). [source: axe-color-contrast] And text scrolled out of the sight of the box it is in: the sheet's heading, above its first entry on a screen 334 CSS px high ("elmPartiallyObscured"). [observed: `client/e2e/quality-floor.spec.ts` on that state, Chromium 161 and WebKit 27.2, axe-core 4.14.1, 2026-12-25] So the check measures such text, and text axe finds partly hidden ("elmPartiallyObscuring"), against the backgrounds of the text's element and its ancestors, with the element's drawn pseudo-elements laid over them at their opacity, when every one is a plain rgb() colour and one is opaque, each pseudo-element covers the whole element (absolutely positioned at 0 on every side, as the state layer is), and neither the element nor an ancestor is faded by `opacity`; anything else stays undecided and fails. A pseudo-element with `display: none` is not drawn and not counted. The element lying over the text is not counted, since the page scrolls it away, or the text back. Held by `client/e2e/floor-checks.spec.ts`: the two tests on a state layer, the one on a hidden pseudo-element, the one on a layer over half the text or a faded one, the one on a bar, and the two on text scrolled out of its box, each failing without what it holds.
- m3-svelte's text field takes the focus ring away (`--m3-focus-none`) and shows focus only as a thicker underline and the label's colour [observed: package, m3-svelte 7.3.0, `forms/TextField.svelte`], so the focus check finds no ring on it. The theme gives it m3-svelte's inward ring, as it does the tabs' labels.
- What the page shows for a time only is held for the checks by keeping the page's timers of a second or more from ending (`holdLongTimers` in `client/e2e/floor.ts`), and not by pausing Playwright's clock: with the clock paused (`install`, then `pauseAt`), axe on a page of one heading gave no answer in 20 seconds; with it installed and running, it did at once. [observed: a probe spec, Chromium and WebKit, 2026-12-25]
- The accessibility check fails on what axe names and on undecided contrast, not on another rule left undecided. The list of entities after an `@` (`client/src/lib/view/MentionPopup.svelte`) has `tabindex="-1"` on itself and on its options, so axe leaves `scrollable-region-focusable` undecided there and the check does not say so. It is not passed: `client/e2e/mention-popup.spec.ts` answers what axe leaves open, that the arrows bring each row into sight and that Tab does not stop in the list, in both engines.

## Not covered

- Firefox. WebKit only as Playwright builds it for Linux, never Safari on an iPhone (In WebKit, above).
- Whether the 2 px ring meets 1.4.11's 3:1 against its surroundings: the check measures the ring's width, not its colour.
- The floor's checks under `forced-colors` (Windows high contrast): none runs there. What it does to a ring and a tint is above (Forced colours).
