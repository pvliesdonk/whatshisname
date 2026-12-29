---
type: Reference
title: "Copying text from a web page on a phone"
description: When navigator.clipboard.writeText works and how it refuses in Chromium and WebKit, what a headless test browser allows, how one tap selects a whole text, and how text that nobody sees stays out of a copy.
subject_version: "Clipboard API and events, editor's draft read 2026-12-24; CSS Basic User Interface Module Level 4, editor's draft read 2026-12-29; WAI-ARIA 1.2; Chromium headless 161.0.8219.4 and WebKit with Playwright 1.66.1"
valid_for: "The asynchronous Clipboard API as Chromium and WebKit have it; read again when a browser changes who may write to the clipboard, or what `user-select` does to a copy"
generated:
  by: process:researching-references
  at: 2026-12-24T22:38:00+00:00
stale_after: 2027-06-24T00:00:00+00:00
status: stable
sources:
  - id: clipboard-spec
    title: "Clipboard API and events, W3C editor's draft: 7.1 Navigator Interface, 7.3.4 writeText(data), 9.2.1 check clipboard write permission"
    resource: https://w3c.github.io/clipboard-apis/
    accessed: 2026-12-24
  - id: webkit-clipboard
    title: "WebKit blog, Async Clipboard API"
    resource: https://webkit.org/blog/10855/async-clipboard-api/
    accessed: 2026-12-24
  - id: mdn-clipboard
    title: "MDN, Clipboard API: Security considerations"
    resource: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API
    accessed: 2026-12-24
  - id: css-ui
    title: "CSS Basic User Interface Module Level 4, editor's draft: user-select"
    resource: https://drafts.csswg.org/css-ui-4/#content-selection
    accessed: 2026-12-29
  - id: aria
    title: "WAI-ARIA 1.2, W3C Recommendation: 5.2.8.6 Roles which cannot be named"
    resource: https://www.w3.org/TR/wai-aria-1.2/#namefromprohibited
    accessed: 2026-12-29
---

# Copying text from a web page on a phone

## Scope

- Covers: writing plain text to the clipboard from a button, the ways that fails, what the browser tests' engines allow, selecting a whole text with one tap, and keeping text that is there for a screen reader only out of a copy.
- Does not cover: reading the clipboard, copying anything but text, the older `document.execCommand('copy')`.
- Depended on by: what a user reads who is part of no campaign, `client/src/lib/view/NotInRoster.svelte` ([The look](../look.md), Part of no campaign), the words behind a mention of an entity that is still to be made, `client/src/lib/view/MentionedText.svelte` (the same page, An entity that is still to be made), and the browser tests' `client/e2e/clipboard.ts`.

## Claims

### Writing text

- `navigator.clipboard` exists in a secure context only; its interface and the attribute are both marked `[SecureContext]`. [source: clipboard-spec] (7.1) WebKit says the same: it "is not present for http:// websites". [source: webkit-clipboard] On a page at an `http://` address with a name of its own, Chromium had no `navigator.clipboard`; at `http://127.0.0.1` it had one. [observed: a page of one button, headless Chromium 161, 2026-12-24]
- So calling it there throws a `TypeError` before there is any promise, which a `try` around an awaited call catches as well as a refusal. Held by `client/src/lib/view/NotInRoster.svelte.test.ts`, "says that copying did not work when there is no clipboard, as without https".
- `writeText()` gives a promise, which is rejected with a `NotAllowedError` when the browser does not allow the write. [source: clipboard-spec] (7.3.4)
- WebKit allows a write only during a user's gesture, such as in a `click` handler, and rejects at once outside one. [source: webkit-clipboard] The draft asks for transient activation, or for a permission. [source: clipboard-spec] (9.2.1) So the call is the handler's first, with no other wait before it.
- The permission `clipboard-write` is Chromium's: Firefox and Safari do not have it and do not plan to. [source: mdn-clipboard]

### In the browser tests

- Headless Chromium rejected a write from a real click with `NotAllowedError`, "Write permission denied.", the permission being `prompt`, and took it once the context was granted `clipboard-write`. [observed: the same page, with and without Playwright's `grantPermissions`, 2026-12-24]
- Playwright's WebKit took it from a click with nothing granted. [observed: `client/e2e/page.spec.ts`, "one tap selects the whole identifier, and Copy copies it", 2026-12-24]
- Chrome on a phone copies from a tap without asking. [unverified] A tap on Copy on the owner's phone would show it; the page says so when it is refused, and the text can still be selected.

### Selecting all of a text

- With `user-select: all`, a selection that would contain part of an element contains all of it. [source: css-ui] One click on such a text selected the whole of it in Chromium and in WebKit, with `-webkit-user-select: all` written beside it. [observed: the same test] A finger's long press on a real phone was not tried.

### Leaving text out of a copy

- An element with the role `generic`, as a plain `<span>` has, or `paragraph` cannot be given a name, so no `aria-label`. [source: aria] (5.2.8.6) What a screen reader is to say more than is seen has to be text on the page, and a selection across it contains it.
- Text that is on the page and not seen (an absolutely positioned box of 1 px, clipped) comes along in a copy of the text around it, in Chromium and in WebKit. [observed: `client/e2e/page.spec.ts`, "a copy of a text has nothing of the words that say that an entity is still to be made", run without the two `user-select` lines, headless Chromium 161 and Playwright's WebKit, 2026-12-29]
- With `user-select: none` on it, and `-webkit-user-select: none` written beside it, it does not, in both. [observed: the same test, 2026-12-29] The draft promises that much of the selection only: it "makes no normative requirement about the behavior of the clipboard", and encourages browsers to copy what looks selected. [source: css-ui]
- It stays in the accessibility tree, as text of its own between the text on either side. [observed: Playwright's `ariaSnapshot()` in both, and Chromium's own tree over the DevTools protocol, 2026-12-29] What a screen reader makes of it was not tried.

## Where this project departs from the subject

Nowhere.

## Not covered

What a phone shows by itself after a copy (Android's own notice), and whether a clipboard shared between a user's devices passes the text on.
