---
type: Reference
title: "What a text area reports while its text is changed"
description: The order of input and composition events, what a text area's value and selection hold at each input event, and where Chromium and WebKit differ from the specifications and from each other.
subject_version: "UI Events, editor's draft of 21 February 2026; Input Events Level 2, editor's draft at 46af622 (20 November 2026); HTML standard read 2026-12-26; Chromium's source at 136bf8e and WebKit's at 1fac082, main; Chromium headless 161.0.8219.4 and WebKit 27.2 with Playwright 1.66.1"
valid_for: "Text areas in Chromium and WebKit; read again when a browser changes what it reports of a composition or a drag, or when a field relies on `beforeinput`"
generated:
  by: process:researching-references
  at: 2026-12-26T19:10:00+01:00
stale_after: 2027-06-26T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-26T19:25:00+01:00
status: stable
sources:
  - id: ui-events
    title: "UI Events, W3C editor's draft: 3.6 Composition Events, 3.6.6 Input Events During Composition, 3.6.7.3 compositionend"
    resource: https://w3c.github.io/uievents/
    accessed: 2026-12-26
  - id: input-events
    title: "Input Events Level 2, W3C editor's draft: the table of inputType, getTargetRanges(), input, Input Event Order During Composition"
    resource: https://w3c.github.io/input-events/
    accessed: 2026-12-26
  - id: html-textarea
    title: "HTML standard, The textarea element: raw value, API value"
    resource: https://html.spec.whatwg.org/multipage/form-elements.html#the-textarea-element
    accessed: 2026-12-26
  - id: html-selection
    title: "HTML standard, APIs for the text control selections"
    resource: https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#textFieldSelection
    accessed: 2026-12-26
  - id: chromium-ime
    title: "Chromium source, input_method_controller.cc (SetComposition, SetCompositionFromExistingText, InsertTextDuringCompositionWithEvents)"
    resource: https://github.com/chromium/chromium/blob/136bf8ed5d8d5b311d0ca0d6fa5e05bb71f112d9/third_party/blink/renderer/core/editing/ime/input_method_controller.cc
    accessed: 2026-12-26
  - id: webkit-editor
    title: "WebKit source, Editor.cpp (setComposition, appliedEditing, compositionRange)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebCore/editing/Editor.cpp
    accessed: 2026-12-26
  - id: webkit-page
    title: "WebKit source, WebPage.cpp (didChangeSelection)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebKit/WebProcess/WebPage/WebPage.cpp
    accessed: 2026-12-26
  - id: webkit-command
    title: "WebKit source, EditCommand.cpp (inputTypeNameForEditingAction)"
    resource: https://github.com/WebKit/WebKit/blob/5ce5bb9354f89853915a6e5ed5667a556edf8e86/Source/WebCore/editing/EditCommand.cpp
    accessed: 2026-12-26
  - id: webkit-ios
    title: "WebKit source, WebPageIOS.mm (applyAutocorrectionInternal)"
    resource: https://github.com/WebKit/WebKit/blob/215232a7559d924b515c1b350ff028458c35293a/Source/WebKit/WebProcess/WebPage/ios/WebPageIOS.mm
    accessed: 2026-12-26
---

# What a text area reports while its text is changed

## Scope

- Covers: what `value` and `selectionEnd` of a `<textarea>` hold when `input` fires, for typing, deleting, pasting, undoing, dragging and composing (an input method, or the word a phone's keyboard underlines), and what letters that a script puts in do to its text, its undo and a composition.
- Does not cover: `contenteditable`, `EditContext`, key events, and cancelling an edit in `beforeinput`.
- Depended on by: `client/src/lib/view/typed-mentions.ts`, which reads an edit from the text before and after an `input` and the caret, and `client/src/lib/view/replace-letters.ts`, which puts letters in a field as the user would.

"Observed" below means a page with one text area and a listener that logs each event, driven by Playwright on 26 December 2026. Chromium's compositions were made with the DevTools protocol's `Input.imeSetComposition` and `Input.insertText`. Playwright has no such call for WebKit, so what is said of a composition there comes from its source.

## Claims

### What an input event finds

- `input` comes right after the browser changed the text for the user, and by the draft not when nothing changed; Chromium departs from that once (During a composition, below). [source: input-events] (input) Both engines fire it for typing, Backspace, Delete, Enter, deleting a word, pasting, undoing and redoing, and for `execCommand('insertText')`. [observed: each once in Chromium and WebKit] A script that calls `setRangeText` causes none. [observed: both engines]
- What the event says of the edit does not tell where it was: for a text area `getTargetRanges()` is an empty array, and `data` is null for every kind of deletion and for undo and redo. [source: input-events] (the tables of `data` and of `getTargetRanges()`)
- After typing, deleting and pasting the caret stands behind what was put in, or where letters were taken away. After an undo or a redo in Chromium and WebKit too, or the selection ends there. [observed: both engines, also with the caret moved away before the undo] So what follows the caret was there before the edit, except in the cases below. That the field reads an edit so is held by `client/src/lib/view/typed-mentions.test.ts`, "an edit".
- One edit can fire several events that all find the final text: `execCommand('insertText')` with line breaks in it fired five in Chromium and three in WebKit. [observed: with `x\r\ny\rz`]
- Swapping two letters is `insertTranspose` in Chromium and `insertText` in WebKit. [observed: `execCommand('transpose')`] So the same edit does not have the same `inputType` everywhere.

### Characters and line breaks

- `selectionStart` and `selectionEnd` count code units, in a text area those of its API value. [source: html-selection] An emoji counts for two, and typing or deleting one is one event. [observed: both engines]
- The API value has its line breaks normalized, and `value` gives it. [source: html-textarea] A `value` set to `a\r\nb\rc` reads as `a\nb\nc`, and `\r\n` and `\r` that are pasted read as `\n`. [observed: both engines, pasting from the clipboard with Ctrl+V] Held by the same test, "has the line breaks a field has, so that the characters counted are the same".
- WebKit does not keep to that after `execCommand('insertText')`: with `x\r\ny\rz` in it, `value` had the `\r` as well, and `selectionEnd` counted them. [observed: WebKit 27.2; Chromium read `\n` only]

### During a composition

- The events come as `compositionstart`, one or more `compositionupdate`, `compositionend`. [source: ui-events] (3.6) Each update has its `input` after the text changed. [source: input-events] (Input Event Order During Composition) No `input` belongs to `compositionend`, since it changes nothing. [source: ui-events] (3.6.6)
- So `value` holds the unfinished text at each `input`, and the last `input` has the finished text. Chromium does this, and fires one more `input` with the same text when the composition is committed as it stands. [observed: a composition of k, か, かn and かな] A cancelled composition has an `input` with the text without it. [observed: Chromium]
- The selection during a composition is where the input method puts it, which can be inside the unfinished text: composing かな between a and b with the selection on its first letter, `selectionEnd` was 2 of the text aかなb. [observed: Chromium] WebKit too sets the selection the input method asks for. [source: webkit-editor] (`setComposition`) So what follows the caret can be new. Held by the same test, "is found when the caret is before the end of what was typed".
- A composition can start on a word that is there already, as when a phone's keyboard takes up the word before the caret. In Chromium that alone changes no text and fires no `input`. [source: chromium-ime] (`SetCompositionFromExistingText`) A letter more changed the text in one step, from Mill to Mills, and the same word committed again changed nothing. [observed: with `replacementStart` and `replacementEnd` over the word]
- WebKit takes the text away and puts it in again, as two edits, in two cases: when a composition starts over text that is there and the input method selects a part of what it composes, and when a composition is confirmed. [source: webkit-editor] (`setComposition`) Each edit fires its own `input`, `deleteByComposition` and `deleteCompositionText` for the deletions. [source: webkit-editor] (`appliedEditing`) [source: webkit-command] So the first of them finds a text without the word, also when the word comes back unchanged. [unverified] Read from the source, not seen: an input method on an iPhone would show it.
- Autocorrection on an iPhone selects the word and inserts the correction in its place, and does nothing when the two are the same. [source: webkit-ios]
- A script that sets `value` during a composition to a text that differs ends the composition: the next update started a new one, and what was composed before stayed. Setting the text that was there did no harm. [observed: Chromium]

### Dragging within the field

- Dragging a word to another place in the same text area fires `deleteByDrag` and then `insertFromDrop`. In Chromium the first finds the text without the word, the second the final text with the word selected. [observed: a word dragged with the mouse, Chromium 161]
- In WebKit both find the final text, with the caret at the start of the field. [observed: WebKit 27.2] So the text changed in two places since the last event, and the caret says nothing of either.
- Undoing the drag is one event for both changes, in both engines. [observed: Ctrl+Z after that drag]

### Letters put in by a script

What `setSelectionRange` over some letters and then `document.execCommand('insertText')` do to a text area that has focus.

- The new letters take the place of the selected ones, the caret stands behind them, and one `input` of the type `insertText` finds that text. WebKit fires `beforeinput` before it, Chromium does not. [observed: both engines, for letters without a line break]
- One undo brings back the letters that were replaced, with those selected, and one redo the new ones. [observed: both engines] After `setRangeText` and after setting `value` an undo changed nothing. [observed: Chromium]
- What is typed right behind the new letters is undone together with them. Once the caret was set elsewhere and back, an undo takes only what was typed after. [observed: both engines] Held by `client/e2e/replace-letters.spec.ts`.
- A field that is read-only stays as it was, and the call returns false. [observed: both engines] In a field without focus Chromium puts the letters in, since setting the selection gave it focus, and WebKit does not. [observed: both engines]
- In the middle of a composition Chromium replaces the unfinished letters as any other: with "mil" of "@mil" being composed, "@Old Mill" took their place with no letter lost or doubled, and one undo brought "@mil" back. That ends the composition without a `compositionend`: the next update starts a new one behind the new letters. [observed: Chromium, also with a word that was there taken up again, and with the caret inside the composed letters] Held by `client/e2e/replace-letters.spec.ts`. A keyboard that goes on with the old word puts it behind the new letters. [observed: Chromium, told to compose "mill" after it]
- In WebKit it depends on the system. When a script moves the selection during a composition, WebKit gives the composition up and tells the input method, leaving its letters, but only on a Mac. [source: webkit-page] (`didChangeSelection`, within `HAVE(TOUCH_BAR)`, which `PlatformHave.h` sets for a Mac alone) Elsewhere, so on an iPhone, nothing read here gives it up, and it is kept as a place in the text, from which letter to which. [source: webkit-editor] (`compositionRange`) So an iPhone's input method that goes on composing could change letters of what was put in. [unverified] Playwright cannot compose in WebKit; choosing an entity with a Japanese keyboard on an iPhone, and typing on, would show it.

### What only a phone can show

- Which of these a phone's keyboard does for a word next to the caret: composing it again, or deleting and inserting it. [unverified] Typing after, in and before a mention on an iPhone and on an Android phone, with autocorrection on, would show it.
- Whether an Android phone's keyboard forgets the word it was composing once a script has replaced it, as Chromium does. [unverified]
- Whether dragging a selection within a field on an iPhone is reported as Playwright's WebKit does. [unverified]

## Where this project departs from the subject

Nowhere. The field reads the whole text at each `input` and never relies on `inputType` or `data`, so an event more or less, or in another order, makes no difference to it. What it cannot tell apart is letters that one event takes away and the next brings back: when they were a mention's, that mention ends.

## Not covered

- Firefox: neither tried nor read.
- Dictation, handwriting and Apple's Writing Tools.
