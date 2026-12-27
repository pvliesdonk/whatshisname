---
type: Reference
title: "Swiping between lists: CSS scroll snap, scroll and scrollend events, scrollTo, inert panels, focusable scrollers and touch gestures in tests"
description: How a horizontally scrolling, snap-paged container behaves in Chromium and WebKit (scroll-snap-type, scroll-snap-stop, re-snapping), how a page learns which panel a swipe settled on (scroll, scrollend, scrollsnapchange), how scrollTo defers to scroll-behavior, what inert does to panels out of view, what axe-core's scrollable-region-focusable rule checks, and how a test drives a touch swipe in Chromium.
subject_version: "CSS Scroll Snap 1 ED 2 Dec 2026; CSS Scroll Snap 2 ED 9 Nov 2026; CSSOM View 1 ED 26 Oct and 15 Dec 2026; CSS Overflow 3 ED 14 Dec 2026; Media Queries 5 WD 14 Dec 2026; WHATWG HTML (living, 21 Dec 2026); MDN browser-compat-data and web-features main (21 Dec 2026); Safari 26.2; Chromium headless shell 161.0.8219.4 with Playwright 1.66.1, and WebKit 27.2 where a claim names it; axe-core 4.14.1"
valid_for: "CSS Scroll Snap 1/2, CSSOM View, HTML inert; Chromium and WebKit current lines"
generated:
  by: process:researching-references
  at: 2026-12-21T08:58:00+00:00
stale_after: 2027-06-21T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-21T09:04:00+00:00
status: stable
sources:
  - id: snap1
    title: "CSS Scroll Snap Module Level 1, Editor's Draft 2 December 2026 (§4.1 scroll-snap-type, §4.1.3 re-snapping, §5.3 scroll-snap-stop, §6.1 types of scrolling)"
    resource: https://drafts.csswg.org/css-scroll-snap-1/
    accessed: 2026-12-21
  - id: snap2
    title: "CSS Scroll Snap Module Level 2, Editor's Draft 9 November 2026 (§5 scrollsnapchange and scrollsnapchanging)"
    resource: https://drafts.csswg.org/css-scroll-snap-2/#scrollsnapchange-and-scrollsnapchanging
    accessed: 2026-12-21
  - id: cssom-view
    title: "CSSOM View Module Level 1, Editor's Draft 26 October 2026 (§2 scrolling area, §3.1 Scrolling, §6 scrollLeft and scrollTo, §13.2 scroll events)"
    resource: https://drafts.csswg.org/cssom-view/
    accessed: 2026-12-21
  - id: cssom-view-december
    title: "CSSOM View Module Level 1, Editor's Draft 15 December 2026 (perform a scroll, scroll an element)"
    resource: https://drafts.csswg.org/cssom-view/
    accessed: 2026-12-27
  - id: overflow3
    title: "CSS Overflow Module Level 3, Editor's Draft 14 December 2026, §4.1 scroll-behavior"
    resource: https://drafts.csswg.org/css-overflow-3/#smooth-scrolling
    accessed: 2026-12-21
  - id: mq5
    title: "Media Queries Level 5, W3C Working Draft 14 December 2026, §12.1 prefers-reduced-motion"
    resource: https://drafts.csswg.org/mediaqueries-5/#prefers-reduced-motion
    accessed: 2026-12-21
  - id: html-inert
    title: WHATWG HTML, §6.3 Inert subtrees and §6.3.2 The inert attribute
    resource: https://html.spec.whatwg.org/multipage/interaction.html#inert-subtrees
    accessed: 2026-12-21
  - id: bcd-element
    title: MDN browser-compat-data, api/Element.json (scrollend_event, scrollsnapchange_event, scrollsnapchanging_event, scrollTo)
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/Element.json
    accessed: 2026-12-21
  - id: bcd-css
    title: MDN browser-compat-data, css/properties/scroll-snap-type.json, scroll-snap-align.json, scroll-snap-stop.json, scroll-behavior.json
    resource: https://github.com/mdn/browser-compat-data/tree/main/css/properties
    accessed: 2026-12-21
  - id: bcd-inert
    title: MDN browser-compat-data, html/global_attributes.json (inert, inert.ignores_find_in_page)
    resource: https://github.com/mdn/browser-compat-data/blob/main/html/global_attributes.json
    accessed: 2026-12-21
  - id: web-features
    title: web-features, features/scrollend.yml.dist, scroll-snap.yml.dist, scroll-snap-events.yml.dist, inert.yml.dist (Baseline status)
    resource: https://github.com/web-platform-dx/web-features/tree/main/features
    accessed: 2026-12-21
  - id: webkit-26-2
    title: "WebKit Features for Safari 26.2 (WebKit blog, 12 December 2025), Scrollend"
    resource: https://webkit.org/blog/17640/webkit-features-for-safari-26-2/
    accessed: 2026-12-21
  - id: chromestatus-kfs
    title: Chrome Platform Status, Keyboard-focusable scroll containers (feature 5231964663578624)
    resource: https://chromestatus.com/feature/5231964663578624
    accessed: 2026-12-21
  - id: webkit-190870
    title: "WebKit bug 190870, Make scrollable element focusable"
    resource: https://bugs.webkit.org/show_bug.cgi?id=190870
    accessed: 2026-12-21
  - id: axe-srf
    title: axe-core v4.14.1, lib/rules/scrollable-region-focusable.json and -matches.js, lib/checks/keyboard/focusable-content-evaluate.js and focusable-element-evaluate.js, lib/core/utils/get-scroll.js
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/rules/scrollable-region-focusable.json
    accessed: 2026-12-21
  - id: axe-rule
    title: axe-core v4.14.1, lib/core/base/rule.js (excludeHidden and isVisibleToScreenReaders)
    resource: https://github.com/dequelabs/axe-core/blob/v4.14.1/lib/core/base/rule.js
    accessed: 2026-12-21
  - id: cdp-input
    title: Chrome DevTools Protocol, Input domain (synthesizeScrollGesture, dispatchTouchEvent, TouchPoint), browser_protocol.json at master
    resource: https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json
    accessed: 2026-12-21
  - id: pw-touchscreen
    title: Playwright, class Touchscreen
    resource: https://playwright.dev/docs/api/class-touchscreen
    accessed: 2026-12-21
  - id: pw-cdpsession
    title: Playwright, class CDPSession
    resource: https://playwright.dev/docs/api/class-cdpsession
    accessed: 2026-12-21
---

# Swiping between lists

What the browser does under a row of lists laid side by side in a horizontally scrolling, snap-paged container, one list per page-width panel, each panel scrolling vertically on its own: snapping, the events that say where a swipe settled, programmatic scrolling, `inert` on panels out of view, keyboard focus on scrollers, and driving a swipe from a test. It leaves out view transitions, the tabs' own markup (m3-svelte `VariableTabs`) and Firefox beyond support tables.

## Scope

- Covers: `scroll-snap-type`, `scroll-snap-align`, `scroll-snap-stop` and re-snapping; `scroll`, `scrollend`, `scrollsnapchange` and `scrollsnapchanging`; `scrollTo()` and `scroll-behavior` under reduced motion; `inert`; keyboard-focusable scrollers and axe-core's `scrollable-region-focusable`; CDP touch input from Playwright; `scrollLeft` in right-to-left.
- Does not cover: WebKit observed at first hand (every `[observed]` claim ran in Chromium, but for the one on turning a smooth scroll round); screen readers; what an OS-level reduced-motion setting does to a native fling.
- Depended on by: `client/src/lib/view/swipe.ts` and `client/src/lib/view/MainScreen.svelte` (#337), the swipe and the quick changes of list in `client/e2e/screens.spec.ts`; [The look](../look.md), Main screen. The claims the client depends on say which test holds them; a pin names pytest tests only, so they say it in words.

The observations below ran in a scratch Playwright script (`page.setContent`, five panels of 100 % width, `scroll-snap-type: x mandatory`, `scroll-snap-align: start`, panels after the first `inert`, a Pixel 7 context), Chromium headless shell 161.0.8219.4, Playwright 1.66.1, on 2026-12-21; "the probe" below. Two observations of 2026-12-27, under Programmatic scrolling, say themselves what they ran on.

## Claims

### Snapping

- `mandatory`: the container "is required to be snapped to a snap position when there are no active scrolling operations"; `proximity`: it "may snap ... at the discretion of the UA". [source: snap1] So `x mandatory` never rests between two lists.
- `scroll-snap-stop: always`: "The scroll container must not pass over a snap position defined by this element during the execution of a scrolling operation"; it "has no effect on non-relative scrolling operations". A fling and a pan are relative scrolls; `scrollTo()` is an absolute one. [source: snap1] The draft lists `scroll-snap-stop` as at risk. [source: snap1]
- A fast touch drag of 300 px in about 40 ms landed on the next panel with `always` and skipped to the one after with `normal`; a drag of 0.95 of a panel's width in about 16 ms did the same. [observed: the probe, `Input.dispatchTouchEvent` moves] So `always` keeps one swipe to one list. Held by `client/e2e/screens.spec.ts`, "a swipe to the left brings the next list and chooses its tab", which lands on the second list.
- A `scrollTo()` across two panels went straight to its target with `always` set. [observed: the probe] As the spec says, a tapped tab is not stopped at the lists between.
- When content or layout changes, "the UA must re-evaluate the resulting scroll position, and re-snap if required"; a container snapped before "must be re-snapped to those same snap areas" if they still exist. A re-snap to a different box honours `scroll-behavior`; one to the same box is UA-defined. [source: snap1]
- Snapped to the third panel, the container stayed on it when the viewport widened from 412 to 915 px, as on turning a phone (`scrollLeft` 824 became 1830 = 2 × 915, where the nearest snap position would have been 915), and when a panel was inserted before it (`scrollLeft` moved to the same panel, now the fourth). [observed: the probe]
- The client does not rest on that: when its lists change, it scrolls the row to the chosen list itself, or to the first when the chosen one is gone, at once. Held in Chromium and WebKit by `client/e2e/page.spec.ts`, "when the list in view is gone after a read, the first list is in view under its tab".
- Support: `scroll-snap-type` and `scroll-snap-align` Chrome 69, Safari and iOS Safari 11; `scroll-snap-stop` Chrome 75, Safari 15. [source: bcd-css] Scroll snap is Baseline widely available since 2022-07-15. [source: web-features]

### Learning where a swipe settled

- Every scroll of an element, "whether in response to user interaction or by an API", queues a `scroll` event, at most one per element per frame; `scrollend` is queued when the scroll is completed, which for touch panning is not before the pointers are released. [source: cssom-view]
- `scrollend`: Chrome 114, Firefox 109, Safari and iOS Safari 26.2. [source: bcd-element] WebKit announced it in Safari 26.2 (12 December 2025). [source: webkit-26-2] web-features marks it Baseline newly available since 2025-12-12. [source: web-features] An iPhone on iOS before 26.2 has no `scrollend`.
- `scrollsnapchange` fires at the end of a scroll, before `scrollend`, when the snap target changed; `scrollsnapchanging` fires during the scroll when the target it would snap to changes. Both carry `snapTargetInline` and `snapTargetBlock`. [source: snap2] Chrome 129 only; not in Safari or Firefox. [source: bcd-element] [source: web-features]
- In the probe, a swipe to the next panel gave about 50 `scroll` events, one `scrollsnapchanging`, then `scrollsnapchange` (`snapTargetInline` the panel) and `scrollend` in the same frame. Chromium also fired a `scrollsnapchange` for the first panel after the page loaded, with no scroll at all. [observed: the probe]
- So what is portable to Safari today: `scroll` everywhere; `scrollend` from 26.2; snap events nowhere. The settled panel is `Math.round(scrollLeft / clientWidth)` read at `scrollend`, with a `scroll` fallback where `'onscrollend' in window` is false. [unverified] The fallback's timing on iOS before 26.2 needs a WebKit check (#336).

### Programmatic scrolling

- `scrollTo()` performs a smooth scroll when `behavior` is `"smooth"`, or is `"auto"` and the element's computed `scroll-behavior` is `smooth`; otherwise an instant one; `"instant"` is always instant. The smooth scroll's timing is user-agent-defined. [source: cssom-view] `scroll-behavior` now lives in CSS Overflow 3, which adds "User agents may ignore this property". [source: overflow3]
- In the current draft `scrollTo()` returns a promise that resolves when the scroll ends or is interrupted; Chrome 150 ships that, Safari and Firefox do not. [source: cssom-view] [source: bcd-element] The `behavior` option: Chrome 61, Safari 14; `scroll-behavior`: Safari 15.4. [source: bcd-element] [source: bcd-css]
- A smooth `scrollTo()` across two panels fired 28 `scroll` events at intermediate positions (2, 10, 27, 56 ... px), one `scrollend`, and `scrollsnapchange` for the target only. [observed: the probe] So a handler that maps position to the chosen tab sees the lists in between while a tapped tab scrolls. Held by `client/src/lib/view/swipe.test.ts`, "chooses nothing on a tab's way to its panel, and that panel once there".
- Every scroll of a box starts with "Abort any ongoing smooth scroll for box". Scrolling an element to where it already stands does nothing, but only when it "does not have an ongoing smooth scroll". [source: cssom-view-december] So asking for the panel a row is just leaving turns it round.
- A `scrollTo()` to where a smooth scroll came from sent the row back, at every place tried: before it had moved, after one to three frames, and past 1, 10, 30, 45 and 60 % of the way. It never went on to the other panel. Held by `client/e2e/screens.spec.ts`, "the first list is back in view when its tab is chosen again while the row is leaving it". A `scrollTo()` to where a row at rest stands fired neither `scroll` nor `scrollend`. [observed: a row as in the probe, five runs of each, in Chromium 161 and WebKit 27.2 with Playwright 1.66.1, on 2026-12-27]
- After a swipe it can go otherwise: a `scrollTo()` to the panel the swipe left, up to about 150 ms after the finger was let go, brought the row there, and then the row jumped to the panel the swipe was going to. One to a panel further on stayed there. [observed: the client's row, swiped with `Input.dispatchTouchEvent` and a tab tapped or clicked by script, four runs of each, in Chromium 161, on 2026-12-27] That a real finger gives the same. [unverified] A phone would settle it. In WebKit it was not tried: Playwright cannot swipe there.
- With `scroll-behavior: smooth` on the container and `@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto } }`, `scrollTo({left})` under emulated `reduce` set `scrollLeft` before returning, with one `scroll` and one `scrollend`. [observed: the probe] Held by `client/e2e/screens.spec.ts`, "under reduced motion a tab jumps to its list", which reads the list's place at once after the tap.

### Reduced motion and snapping

- None of Scroll Snap 1 and 2, CSSOM View or Overflow 3 mentions reduced motion; Media Queries 5 says only that `reduce` asks for an interface that "removes or replaces the types of motion-based animation" that cause discomfort. [source: snap1] [source: snap2] [source: cssom-view] [source: overflow3] [source: mq5]
- Under emulated `reduce`, a touch swipe gave about the same number of `scroll` events (53 against 52) and settled as quickly as without it. [observed: the probe] Whether an OS-level setting on Android or iOS changes snap or fling animation [unverified]; Playwright emulates only the media feature.

### inert panels

- An inert node: hit-testing "must act as if the 'pointer-events' CSS property were set to 'none'"; text cannot be selected; the user agent "should ignore the node for the purposes of find-in-page"; inert nodes "generally cannot be focused" and are not exposed to accessibility APIs. [source: html-inert] The attribute makes the element and its flat-tree descendants inert. Authors "should not specify elements as inert unless the content they represent are also visually obscured in some way". [source: html-inert]
- The phrase "targeting user interaction events" does not appear in the interaction page's text; the hit-testing sentence above is what decides where a touch lands. [source: html-inert]
- Support: `inert` Chrome 102, Safari 15.5, Baseline widely available since 2025-10-11; ignoring inert text in find-in-page Chrome 124, not Safari (webkit.org/b/269909). [source: bcd-inert] [source: web-features]
- With every panel inert, `elementFromPoint` over a panel returned the scroll container, and a horizontal swipe starting there still scrolled the container to the next panel. [observed: the probe] So an inert neighbour never blocks a swipe.
- A vertical drag over an in-view panel that was still inert did not scroll that panel: the touch reached the container, which does not scroll vertically. [observed: the probe] So the settled panel must lose `inert` when the swipe ends, not later. Held by `client/src/lib/view/MainScreen.svelte.test.ts`, "chooses the tab of the list a swipe brings into view", which reads the panel's `inert` right after the `scroll` event. Moving `inert` from the outgoing to the incoming panel halfway through a touch drag did not disturb it: the drag settled on the incoming panel, which then scrolled vertically. [observed: the probe]
### Keyboard-focusable scrollers and axe

- Chromium makes a scroll container keyboard-focusable when it has no keyboard-focusable children; it ships in Chrome 132, after rollouts begun in 127 and 130 were stopped. [source: chromestatus-kfs] In the probe, with panels of plain text, Tab focused the panel in view, not the container (whose `tabIndex` read `-1`). [observed: the probe]
- WebKit's bug for the same is open (status NEW); a comment on it objects that it would need up-to-date style to decide focusability. [source: webkit-190870] So in Safari a scroller with no focusable content is likely not reachable with Tab. [unverified] Verify with Tab in WebKit (#336).
- axe-core 4.14.1's `scrollable-region-focusable` (serious; WCAG 2.1.1 and 2.1.3) applies to an element whose `overflow-x` or `overflow-y` is `auto` or `scroll` with content more than 13 px past its size and non-empty content outside its box. It passes if the element contains a tabbable element or is itself in the tab order; a descendant with `tabindex` that is not tabbable makes it undecided. [source: axe-srf] Its description says "accessible by keyboard in Safari"; it does not count Chromium's focusable scrollers.
- Rules leave out elements not visible to screen readers, which in the bundled `axe.js` includes inert ones. [source: axe-rule] [observed: `client/node_modules/axe-core/axe.js`, `isVisibleToScreenReadersVirtual` calls `_isInert`]
- In the probe the container always matched (panels out of view are content outside its box) and inert panels never appeared. With buttons in the panel in view, the container and that panel passed. With plain text in view, both failed, even with buttons in the inert panels; with one short line in view, the container failed. `tabindex="0"` on the container passed it and left the overflowing text panel failing; `tabindex="0"` on both passed both. `tabindex="0"` on every panel and none on the container passed the container and the panel in view, with plain text or one short line in view. [observed: the probe, `@axe-core/playwright` 4.14.1 `withRules(['scrollable-region-focusable'])`] Held by `client/e2e/quality-floor.spec.ts`, the campaign's first list, its second and one with no entity in it, which on the sample campaign failed on the row before the panels took `tabindex`.

### Driving a swipe from a test

- `Input.synthesizeScrollGesture` (experimental) takes `x`, `y`, `xDistance` ("positive to scroll left"), `yDistance`, `xOverscroll`, `yOverscroll`, `preventFling` (default true), `speed` (px/s, default 800), `gestureSourceType` (`default`, `touch`, `mouse`), `repeatCount`, `repeatDelayMs`, `interactionMarkerName`. [source: cdp-input]
- With `gestureSourceType: 'touch'` it scrolled nothing, horizontally or vertically, in every run; with `'mouse'` it scrolled to the next panel. [observed: the probe, headless shell 161, Pixel 7 and desktop contexts]
- `Input.dispatchTouchEvent` takes `type` (`touchStart`, `touchMove`, `touchEnd`, `touchCancel`) and `touchPoints` (`x`, `y` and optional radius, force, `id`); `touchEnd` and `touchCancel` carry none. [source: cdp-input] A `touchStart`, 20 `touchMove`s 16 ms apart and a `touchEnd` scrolled and snapped like a finger, with fling when the moves were fast. [observed: the probe] This is the swipe to use in tests; `client/e2e/screens.spec.ts` uses it, after `Input.synthesizeScrollGesture` with touch moved nothing there too.
- Playwright's `Touchscreen` "is limited to emulating tap gestures"; `tap()` throws without `hasTouch`. [source: pw-touchscreen] `page.context().newCDPSession(page)` returns a `CDPSession`, whose `send(method, params)` sends a protocol method. [source: pw-cdpsession] The protocol is Chromium's.

### scrollLeft in right-to-left

- A scrolling area's x-coordinate increases rightwards from its top-left padding edge at the default scroll position, and `scrollLeft` returns the x-coordinate of the scrolling area at the element's left padding edge. [source: cssom-view] So in right-to-left `scrollLeft` starts at 0 and goes negative; one panel along read `-412`. [observed: the probe, `dir="rtl"`]

## Where this project departs from the subject

What the client does, as built ([The look](../look.md), Main screen):

- It reads the list in view from `scroll` events alone, as the panel nearest the row's position, and chooses that list's tab once a swipe passes the middle, not at `scrollend`. So it runs the same on iOS before 26.2, and the incoming list loses `inert` during the swipe, before it can be dragged down.
- A tapped tab's smooth scroll fires `scroll` at the lists in between; the client chooses none of them until the scroll reaches the tab's list (`client/src/lib/view/swipe.ts`).
- Every panel takes `tabindex="0"` and the row none, the combination that cleared axe for a list of plain text, an empty list, and a long list.
- The row scrolls by `scrollLeft` as left-to-right: the client ships English only, in `dir="ltr"` (`client/src/app.html`). Right-to-left would need the sign turned.

## Not covered

- WebKit at first hand (#336), but for turning a smooth scroll round: fling distance with `scroll-snap-stop`, `scrollend` on iOS 26.2, an inert in-view panel under a vertical drag, and the `scroll` fallback on iOS before 26.2.
- Firefox, beyond its support versions.
- What a screen reader announces for panels and tabs, and how VoiceOver's three-finger swipe interacts with snapping.
