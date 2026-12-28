---
type: Reference
title: "In what order a press moves the focus and clicks"
description: When a field loses the focus to a press by a mouse or a finger, relative to the click, what a click hits when the page moves in between, when a browser does not say that a press ended, and how to know a click that has no press.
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
  - id: chromium-simulated-click
    title: "Chromium's source at 161.0.8219.4: EventDispatcher::DispatchSimulatedClick (event_dispatcher.cc), called by AXObject::OnNativeClickAction (ax_object.cc) through HTMLElement::AccessKeyAction (html_element.cc)"
    resource: https://github.com/chromium/chromium/blob/161.0.8219.4/third_party/blink/renderer/core/dom/events/event_dispatcher.cc
    accessed: 2026-12-27
  - id: webkit-simulated-click
    title: "WebKit's source at the tags WebKit-7620.1.10 and WebKit-7626.1.8: simulateClick (SimulatedClick.cpp)"
    resource: https://github.com/WebKit/WebKit/blob/WebKit-7626.1.8/Source/WebCore/dom/SimulatedClick.cpp
    accessed: 2026-12-27
  - id: webkit-press-as-mouse
    title: "WebKit's change 322978@main of 7 October 2026: AX: VoiceOver presses dispatch a click event with a detail of 0, and no pointer events"
    resource: https://github.com/WebKit/WebKit/commit/143198e9d6
    accessed: 2026-12-27
  - id: webkit-tap
    title: "WebKit's source at the tags WebKit-7620.1.10 and WebKit-7626.1.8: the end of a tap on an iPhone (WKContentViewInteraction.mm)"
    resource: https://github.com/WebKit/WebKit/blob/WebKit-7626.1.8/Source/WebKit/UIProcess/ios/WKContentViewInteraction.mm
    accessed: 2026-12-27
---

# In what order a press moves the focus and clicks

## Scope

- Covers: a press on a button while a text area has the focus, by a mouse and by a finger, when the end of a press is not told, which presses end without a click, and what tells a click that has no press.
- Does not cover: a pen, double taps, and what a real screen reader does: that was read from the browsers' source only.
- Depended on by: `closeOnLeaving` in `client/src/lib/view/MentionLayer.svelte`, which closes the list for an `@` behind the click that took the focus. `client/e2e/mention-popup.spec.ts` holds it in both engines, by a click and a tap on what stands above the list. And `clicked` in `client/src/lib/view/MentionPopup.svelte`, which chooses a row only when the press began on it, or when no pointer made the click; the same test file holds that by a finger in Chromium. By a mouse, in both engines, it shows that a row that moved there gets no click anyway.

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

### A press that ends without a click

- A press on a list's scrollbar, a click or a drag, gave `pointerdown`, `mousedown`, `pointerup` and `mouseup` on the list, and no `click`. [observed: a list with a scrollbar of 16 px, pressed by Playwright's mouse in Chromium 161 and WebKit 27.2]
- A mouse let go on another element than it was pressed on, or above the page, still gave a `click`, on the nearest element around both. [observed: the same page, in both engines; above the page is a position outside it that Playwright gives, not a real window's edge]
- A drag of a `draggable` element gave `dragstart` and `pointercancel` in Chromium, and in WebKit `dragstart` and then neither `pointercancel` nor `pointerup`. [observed: the same page, in both engines]
- A finger that went on to pan the list gave `pointercancel`. [observed: the same page, touched through the DevTools protocol in Chromium 161]
- A finger held for 1.2 s and let go gave a `click` when touched through the DevTools protocol, and a tap that Chromium made itself gave `pointerup` without a `click`, both headless. [observed: the same page in Chromium 161] What a long press on a real phone gives. [unverified] A log of the same page on a phone would settle it.

### A click that has no press

- A click that no pointing device made, such as one by a key or by voice, has `pointerId` -1, and one that a pointing device made has the `pointerId` of its press. -1 is reserved for the first. [source: pointer-events]
- Enter on a button and `element.click()` gave a `click` with `pointerId` -1 and no press before it; a mouse's and a tap's had 1 or 2. [observed: the same page and one with a button, in both engines]
- WebKit ends a tap on an iPhone with the identifier of the touch, or else that of the mouse, for the events it makes of it, never -1. [source: webkit-tap]
- WebKit up to at least 7626.1.8 gives a press by a screen reader as `mousedown`, `mouseup` and a `click` with `pointerId` -1, without a `pointerdown`. [source: webkit-simulated-click] Since October 2026 it gives the events of a mouse, `pointerdown` on the same element included. [source: webkit-press-as-mouse] Which Safari has that. [unverified] Its release notes would settle it.
- Chromium gives such a press a `pointerdown` on the same element too. [source: chromium-simulated-click]
- So a press that was remembered decides nothing about a click with `pointerId` -1. Held by `client/src/lib/view/MentionPopup.svelte.test.ts`.

## Where this project departs from the subject

Nowhere: it waits for the end of a press, or a key, and then closes the list in a timer of 0 ms ([The look](../look.md), The popup after an @).

## Not covered

- Which element gets the focus of a press. The code goes only by the text area losing it.
