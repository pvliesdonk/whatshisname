---
type: Reference
title: "In what order a press moves the focus and clicks"
description: When a field loses the focus to a press by a mouse or a finger, relative to the click, what a click hits when the page moves in between, and when a browser does not say that a press ended.
subject_version: "Pointer Events, W3C editor's draft, and Touch Events, community group report, both read 2026-12-27; Chromium headless 161.0.8219.4 and WebKit 27.2 with Playwright 1.66.1"
valid_for: "Chromium and WebKit; read again when Pointer Events defines another order for its compatibility mouse events, or when a browser is seen to differ"
generated:
  by: process:researching-references
  at: 2026-12-27T03:20:00+01:00
stale_after: 2027-06-27T00:00:00+00:00
status: stable
sources:
  - id: pointer-events
    title: "Pointer Events, W3C editor's draft: Pointer Event types, Suppressing a pointer event stream, Compatibility mapping with mouse events"
    resource: https://w3c.github.io/pointerevents/
    accessed: 2026-12-27
  - id: touch-events
    title: "Touch Events, report of the Touch Events Community Group, not a W3C standard: Interaction with Mouse Events and click"
    resource: https://w3c.github.io/touch-events/
    accessed: 2026-12-27
---

# In what order a press moves the focus and clicks

## Scope

- Covers: a press on a button while a text area has the focus, by a mouse and by a finger, and when the end of a press is not told.
- Does not cover: a pen, double taps, dragging, and a press by a screen reader, which can click without a pointer.
- Depended on by: `closeOnLeaving` in `client/src/lib/view/MentionLayer.svelte`, which closes the list for an `@` behind the click that took the focus. `client/e2e/mention-popup.spec.ts` holds it in both engines, by a click and a tap on what stands above the list. And `clicked` in `client/src/lib/view/MentionPopup.svelte`, which chooses a row only when the press began on it; the same test file holds that by a finger in Chromium. By a mouse, in both engines, it shows that a row that moved there gets no click anyway.

## Claims

### The order

- By a mouse the field loses the focus at the press, long before the click: `pointerdown`, `mousedown`, `blur`, and, once the button is let go, `pointerup`, `mouseup`, `click`. A timer of 0 ms set in the `blur` ran before the `pointerup`, with 80 ms between the press and its end. [observed: a page with a text area and a button that logs the events, clicked by Playwright in Chromium 161 and WebKit 27.2]
- By a finger the browser makes the mouse's events up after the finger is let go: "If the user agent interprets a sequence of touch events as a tap gesture, then it should dispatch mousemove, mousedown, mouseup, and click events (in that order) at the location of the touchend event". [source: touch-events]
- So by a finger the field loses the focus after `pointerup`, just before the click: `pointerdown`, `pointerup`, `touchend`, `mousedown`, `blur`, `mouseup`, `click`. Timers of 0 ms set in the `pointerup` and in the `blur` both ran after the `click`. [observed: the same page, tapped by Playwright in both engines]
- A timer set in the `blur` alone is therefore behind the click of a finger, not of a mouse, and one set in the `pointerup` is behind both here. [observed: the same page]
- That a real phone keeps the timers behind the click. [unverified] Playwright's tap is made by the browser, not by a finger. A log of the same page on a phone would settle it.

### A page that moves in between

- When the button moves away in the `blur`, a mouse's `pointerup` and `mouseup` go to what is under the pointer then, and the button gets no `click`: the document got it. [observed: the same page, with the button moved 300 px in the `blur`, in both engines]
- A `click` goes to "the nearest common inclusive ancestor of the corresponding pointerdown and pointerup targets", so what slid under the pointer gets none of its own either. [source: pointer-events]
- Of a tap: "If the contents of the document have changed during processing of the touch events, then the user agent may dispatch the mouse events to a different target than the touch events." [source: touch-events]
- Chromium does so: when another button came under a finger between its `touchstart` and its `touchend`, that other button got the `click`. [observed: the page's list for an `@`, touched through the DevTools protocol, whose rows an answer moved in between, in Chromium 161] In WebKit it was not tried, since Playwright cannot hold a finger down there. [unverified]

### A press whose end is not told

- A press need not end in a `pointerup`. A browser must suppress the events of a pointer it is unlikely to hear more of, among others when it "has opened a modal dialog or menu", when the pointer goes on to pan or zoom the page, and when a drag begins. It then fires `pointercancel`, `pointerout` and `pointerleave`. [source: pointer-events]
- By a right click in a text area both engines gave a `pointerup` after the `contextmenu`, headless, where no menu opens. [observed: the same page, right-clicked by Playwright]
- That every browser fires one of the two once its own menu is open. [unverified] A right click in Chrome and Safari on a desktop, with the same log, would settle it. The code does not rely on it: a key ends the press too.

## Where this project departs from the subject

Nowhere: it waits for the end of a press, or a key, and then closes the list in a timer of 0 ms ([The look](../look.md), The popup after an @).

## Not covered

- Which element gets the focus of a press. The code goes only by the text area losing it.
