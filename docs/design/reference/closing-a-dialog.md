---
type: Reference
title: "Holding a modal dialog open while something is saved, and leaving something that is no dialog"
description: What closes a dialog shown with showModal() and what a page can stop, in Chromium and WebKit; how something that is no dialog gets Esc and Android's Back; where focus goes when it closes; and what ends a request nobody answers.
subject_version: "HTML, Fetch and DOM living standards, read 2026-12-25; MDN browser-compat-data for dialog, read 2026-12-25, and for CloseWatcher, read 2027-01-02; Chromium headless 161.0.8219.4 and WebKit 27.2 with Playwright 1.66.1"
valid_for: "Close requests as the HTML standard has them; read again when `closedby` has another behaviour for Android's Back, or a browser changes what `cancel` can stop"
generated:
  by: process:researching-references
  at: 2026-12-25T00:32:00+01:00
verified:
  - by: process:researching-references
    at: 2026-12-25T01:02:24+01:00
stale_after: 2027-06-25T00:00:00+00:00
status: stable
sources:
  - id: html-interaction
    title: "HTML, 6.4 Tracking user activation and 6.10 Close requests and close watchers"
    resource: https://html.spec.whatwg.org/multipage/interaction.html#close-requests-and-close-watchers
    accessed: 2026-12-25
  - id: html-dialog
    title: "HTML, The dialog element"
    resource: https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element
    accessed: 2026-12-25
  - id: fetch-spec
    title: "Fetch standard"
    resource: https://fetch.spec.whatwg.org/
    accessed: 2026-12-25
  - id: dom-spec
    title: "DOM standard, 3.2 Interface AbortSignal"
    resource: https://dom.spec.whatwg.org/#interface-AbortSignal
    accessed: 2026-12-25
  - id: compat-dialog
    title: "MDN browser-compat-data, html/elements/dialog.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/html/elements/dialog.json
    accessed: 2026-12-25
  - id: compat-closewatcher
    title: "MDN browser-compat-data, api/CloseWatcher.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/CloseWatcher.json
    accessed: 2027-01-02
---

# Holding a modal dialog open while something is saved, and leaving something that is no dialog

## Scope

- Covers: what the user can close a modal dialog with, which of it a page can stop, where focus goes as it closes, how something else on a page gets the same close requests, and a `fetch` that is never answered.
- Does not cover: a popover ([its own page](popover-menu.md)), a dialog opened with `show()`, a dialog as a form's result.
- Depended on by: `client/src/lib/view/Sheet.svelte` (`held`, and what it does as it leaves the page) and `addEntity` and `startSession` in `client/src/lib/api/client.ts` ([The look](../look.md), The sheet and The session sheet); `client/src/lib/view/close-request.ts` (there, The panel, One pencil for the page).

## Claims

### What closes it

- Esc and Android's Back are close requests: the user asks to close what is shown, in the way of their device. A dialog shown with `showModal()` closes at one, unless its `closedby` says otherwise. [source: html-interaction] (6.10.1) [source: html-dialog]
- **Esc comes as a key first.** Where Esc is the close request, the browser fires `keydown`, and when the page prevents its default "nothing further happens". [source: html-interaction] (6.10.1)
- **Back comes as no event**: the browser goes straight to closing. [source: html-interaction] (6.10.1)
- **By the standard the `cancel` event can be stopped once.** Before the dialog closes it fires `cancel`, which a page can prevent only while the window has history-action activation. Stopping it uses that up, and only something the user does in the page gives it again. So of two close requests in a row the second closes the dialog, whatever the page does. [source: html-interaction] (6.10.2)
- The browser may also pass over the page's say when it is stopped again and again. [source: html-interaction] (6.10.1)
- Four times Esc in a row, in Chromium and WebKit alike: with `cancel` prevented the dialog stayed open twice, once more than the standard has it, and closed at the third, whose `cancel` could not be prevented; with the `keydown` prevented it stayed open each time, with or without `cancel` prevented; with neither it closed at the first. [observed: a page of one dialog, headless Chromium 161 and WebKit 27.2, 2026-12-25] The notebook's own sheet holds against four in both: `client/e2e/page.spec.ts`, "the sheet stays open against Esc and a tap beside it while it saves, and closes once saved".
- `closedby="none"`, set while the dialog is open, keeps it open at every Esc. [observed: the same page] Chrome has it from 134, Firefox from 141, Safari from 27.3. [source: compat-dialog] But with no dialog that takes the close request, the browser may take Back for what it otherwise is, a step back in the history. [source: html-interaction] (6.10.1) That would leave the page.
- On a phone, one Back during a save is stopped by preventing `cancel`, and a second in a row closes the dialog. [unverified] It follows from the standard; the owner's Android phone would show it.

### Something that is no dialog

These were read on 2 January 2027, in the standard as it was then.

- A page can have a close request for something it drew itself with `new CloseWatcher()`, whose `close` event says that the user asked. [source: html-interaction] (6.10.3) The user's Esc and Android's Back go to what was opened last, a dialog, a popover or a `CloseWatcher`, and Back leads back in the history only when there is none of these. [source: html-interaction] (6.10.1, 6.10.2)
- **One that is made without the user doing something first can share a close request.** The first always has one of its own; a next one made without a tap or a key since is closed together with the one before it. [source: html-interaction] (6.10.2) So it is made right after the tap that opens what it is for.
- `destroy()` ends it without a `close` event. [source: html-interaction] (6.10.3) Without it, the next Back would do nothing that the user sees.
- Chrome has it from 126, Firefox from 149, Safari from 27.3. [source: compat-closewatcher] Headless Chromium 161 has it, and so has Playwright's WebKit, although that calls itself 27.2. [observed: `typeof CloseWatcher` on the notebook's page, 2027-01-02]
- Esc ends what the panel asks through it in headless Chromium 161 and Playwright's WebKit. Held in both by `client/e2e/page.spec.ts`, "Escape and the cross go back from choosing what to change to reading, with focus on Edit". No browser at hand lacks it, so what such a browser gets, Esc by its key, is held in jsdom alone, by `client/src/lib/view/close-request.test.ts`.
- Android's Back on a phone ends it too. [unverified] It follows from the standard; an Android phone would show it.

### Focus

- A modal dialog closed by a close request or by `close()` gives focus to the element that had it when it opened. [source: html-dialog] Held in both engines by `client/e2e/page.spec.ts`, "an entity added from the sheet is in the notebook, and focus is back on ＋".
- **A modal dialog that is taken out of the page while it is open** gives focus to nothing: `document.activeElement` is then the body. In WebKit a `focus()` right after that did nothing on an element that came into the page while the dialog was still there, as another campaign's page does when it takes the place of the first; once `getComputedStyle` or a measurement had made the browser work out the styles, it did. An element that was in the page before took it at once in both engines, and so did the new one in Chromium. [observed: the notebook's page, headless Chromium 161 and WebKit 27.2, 2026-12-30] A small page of a dialog and a new element did not show it, so what else it takes is not known. Held in both engines by `client/e2e/page.spec.ts`, "the campaign's name opens the choice, with focus on the open one, which gives way to the one that is chosen".

### A request without an answer

- The Fetch standard sets no time after which a request without an answer fails. [source: fetch-spec] What a browser does by itself is its own choice, and was not measured.
- `AbortSignal.timeout(ms)` gives a signal that aborts after that time with a `TimeoutError`. [source: dom-spec] (3.2) Both engines have it at `http://127.0.0.1`. [observed: the same page] The notebook's call that adds an entity takes one, and answers `unreachable` when it aborts. Held, with a clock of its own, by `client/src/lib/api/client.test.ts`, "gives up on a server that never answers".
- `crypto.randomUUID`, which makes the `request_id`, was missing in Chromium on a page at an `http://` address with a name of its own, and there at `http://127.0.0.1`. [observed: an empty page at both addresses, headless Chromium 161, 2026-12-25] The notebook is served over https, which its login's cookies need ([Login](../login.md)).
- A request given up may have arrived: giving up says nothing of what the server did. So trying again needs a request the server recognises ([recognising a request that is sent again](recognising-a-repeated-request.md)).

## Where this project departs from the subject

Nowhere. The sheet prevents Esc's `keydown` and `cancel` while it is held, and does not use `closedby`, because of Back. As it leaves the page it measures it, so that what comes in its place can take focus.

## Not covered

A screen reader's gesture to dismiss, which the standard counts among the close requests, was not tried.
