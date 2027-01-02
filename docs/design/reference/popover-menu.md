---
type: Reference
title: "A menu opened from a button: the HTML popover attribute against details and summary"
description: How popover="auto" and popovertarget behave (light dismiss, Escape, top layer, focus, aria-expanded), which browsers have them, how details and summary compare, where a popover can be placed, what a hidden popover does to the content and live regions inside it, and what jsdom implements.
subject_version: "WHATWG HTML Living Standard and HTML-AAM editor's draft as of 2026-12-20; browser-compat-data main; Safari 17 to 26.2 release notes; jsdom 31.3.0"
valid_for: "HTML Living Standard (popover); jsdom 31.x"
generated:
  by: process:researching-references
  at: 2026-12-20T21:30:00+00:00
stale_after: 2027-06-20T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-20T21:32:00+00:00
status: stable
sources:
  - id: html-popover
    title: WHATWG HTML, The popover attribute (§6.12)
    resource: https://html.spec.whatwg.org/multipage/popover.html
    accessed: 2026-12-20
  - id: html-interaction
    title: WHATWG HTML, User interaction (close requests and close watchers; focus navigation scope owner)
    resource: https://html.spec.whatwg.org/multipage/interaction.html
    accessed: 2026-12-20
  - id: html-interactive
    title: WHATWG HTML, Interactive elements (the details and summary elements; light dismiss activities)
    resource: https://html.spec.whatwg.org/multipage/interactive-elements.html
    accessed: 2026-12-20
  - id: html-rendering
    title: WHATWG HTML, Rendering (§15.3 hidden elements; §15.5.5 the details and summary elements)
    resource: https://html.spec.whatwg.org/multipage/rendering.html
    accessed: 2026-12-20
  - id: html-aam
    title: HTML Accessibility API Mappings 1.0, Editor's Draft 29 July 2026 (§3.5.124 summary, §3.6.101 open, §3.6.109 popovertarget)
    resource: https://w3c.github.io/html-aam/
    accessed: 2026-12-20
  - id: aria
    title: WAI-ARIA 1.3, Editor's Draft 16 December 2026, §7.1 Excluding elements from the accessibility tree
    resource: https://w3c.github.io/aria/
    accessed: 2026-12-20
  - id: css-contain
    title: "CSS Containment Module Level 2 (content-visibility: hidden; §4.6 accessibility)"
    resource: https://drafts.csswg.org/css-contain-2/
    accessed: 2026-12-20
  - id: bcd
    title: MDN browser-compat-data, html.global_attributes.popover and html.elements.button.popovertarget
    resource: https://github.com/mdn/browser-compat-data
    accessed: 2026-12-20
  - id: mdn-popover
    title: MDN, Using the Popover API
    resource: https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using
    accessed: 2026-12-20
  - id: safari-17
    title: Safari 17 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-17-release-notes
    accessed: 2026-12-20
  - id: webkit-17
    title: WebKit Features in Safari 17.0
    resource: https://webkit.org/blog/14445/webkit-features-in-safari-17-0/
    accessed: 2026-12-20
  - id: safari-18-3
    title: Safari 18.3 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-18_3-release-notes
    accessed: 2026-12-20
  - id: safari-17-1
    title: Safari 17.1 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-17_1-release-notes
    accessed: 2026-12-20
  - id: safari-17-2
    title: Safari 17.2 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes
    accessed: 2026-12-20
  - id: safari-18-2
    title: Safari 18.2 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-18_2-release-notes
    accessed: 2026-12-20
  - id: safari-18-4
    title: Safari 18.4 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes
    accessed: 2026-12-20
  - id: css-position-4
    title: "CSS Positioned Layout Module Level 4, Editor's Draft (§3 Top Layer; §3.1 Top Layer Styling)"
    resource: https://drafts.csswg.org/css-position-4/
    accessed: 2026-12-26
  - id: dom
    title: WHATWG DOM, Dispatching events (activation behavior)
    resource: https://dom.spec.whatwg.org/
    accessed: 2026-12-26
  - id: html-dialog
    title: WHATWG HTML, The dialog element (show a modal dialog)
    resource: https://html.spec.whatwg.org/multipage/interactive-elements.html
    accessed: 2026-12-26
  - id: bcd-anchor
    title: MDN browser-compat-data, css.properties.anchor-name and css.properties.position-anchor
    resource: https://github.com/mdn/browser-compat-data
    accessed: 2026-12-26
  - id: jsdom
    title: jsdom 31.3.0 at its tag (HTMLElement.webidl, test/web-platform-tests/to-run.yaml, browser/default-stylesheet.css)
    resource: https://github.com/jsdom/jsdom/tree/v31.3.0
    accessed: 2026-12-20
---

# A menu opened from a button: the HTML popover attribute against details and summary

What the browser does for a small menu opened from a button, written for the top bar's menu (`client/src/lib/view/TopBar.svelte`, #334) and used for the one under More in an entity's panel (`client/src/lib/view/EntityPanel.svelte`, #513). It compares the HTML `popover` attribute with `<details>` and `<summary>`, the pattern m3-svelte's `SplitButton` uses. It leaves out ARIA's menu role and its arrow-key pattern, how CSS anchor positioning works, and `<dialog>` but for how it meets a popover.

## Scope

- Covers: `popover="auto"` and `popovertarget`; light dismiss, Escape, top layer, focus and `aria-expanded`; browser support; whether hidden content, live regions included, is in the accessibility tree; what a popover can be placed by; `<details>` and `<summary>` on the same points; jsdom.
- Does not cover: `popover="manual"` and `"hint"` beyond one line; anchor positioning beyond its support; the Invoker Commands API (`command`/`commandfor`).
- Depended on by: `client/src/lib/view/TopBar.svelte`, `client/src/lib/view/EntityPanel.svelte`, `client/src/lib/view/AccountMenu.svelte` (its Log out button closes the menu), [The look](../look.md), Top bar.

## Claims

### popover="auto"

- `auto` "Closes other popovers when opened; has light dismiss and responds to close requests"; `manual` does neither; the empty value is Auto and an invalid value Manual. [source: html-popover]
- Light dismiss: "clicking outside of a popover whose popover attribute is in the Auto or Hint state will close the popover"; it closes on `pointerup` only when `pointerdown` landed in the same place, so a drag that starts inside does not close it. [source: html-popover] HTML calls the light-dismiss activities "when the user clicks or touches anywhere on the page". [source: html-interactive] Held in Chromium by `client/e2e/top-bar.spec.ts`, "a tap outside the menu closes it".
- Showing a popover sets up a close watcher whose action hides it. Close requests include "The Esc key on desktop platforms", "The back button or gesture on certain mobile platforms such as Android" and "iOS VoiceOver's two-finger scrub "z" gesture". [source: html-popover] [source: html-interaction] Held in Chromium by `client/e2e/top-bar.spec.ts`, "Escape closes the menu".
- `showPopover()` "Shows the popover element by adding it to the top layer"; hiding removes it from the top layer and applies `display: none`. [source: html-popover] So a popover is drawn above everything without a `z-index`. The UA stylesheet gives every `[popover]` `position: fixed; inset: 0; width: fit-content; height: fit-content; margin: auto; border: solid; padding: 0.25em; overflow: auto` and the system colours `CanvasText` on `Canvas`, so an unstyled popover sits in the middle of the viewport. The top bar's style replaces those. [source: html-rendering]
- Showing a popover does not move focus, unless the popover or an element in it has `autofocus`. [source: html-popover] Its button is the "focus navigation scope owner" of the open popover, so Tab goes from the button into the popover. [source: html-interaction] Held in Chromium by `client/e2e/top-bar.spec.ts`, Tab from the menu's button reaches Log out.
- When it is hidden by Escape or by its button, focus goes back to the element that had it before, if focus was inside the popover. A light dismiss does not move focus back. [source: html-popover] MDN's "focus returns to the invoker" is a simplification of this. [source: mdn-popover]
- Opening an `auto` popover closes every other `auto` popover that is not its ancestor. [source: html-popover]

### popovertarget

- On a `<button>`, `popovertarget` names the popover by id. `popovertargetaction` is `toggle` (the default for a missing or invalid value), `show` or `hide`. [source: html-popover] The top bar's button toggles the menu, and the menu's Log out button hides it.
- A submit button inside a form opens no popover: "If node has a form owner and node is a submit button, then return null." [source: html-popover] m3-svelte's `Button` is `type="submit"` without an `onclick`, so a popover button in a form needs one or an explicit type.
- The button is exposed with `aria-expanded`, true while the popover shows and false while it is hidden, and with an `aria-details` relation unless the popover is its next sibling. [source: html-aam] Safari 17.0 "Fixed elements with the popovertarget attribute to expose expanded state to assistive technologies". [source: safari-17]
- The spec advises: "Whenever possible ensure the popover element is placed immediately after its triggering element in the DOM." [source: html-popover] The top bar does that.

### Support

- `popover`, `popovertarget`, `popovertargetaction`, `showPopover()` and `:popover-open`: Chrome 114, Firefox 125, Safari 17. Safari on iOS mirrors desktop Safari. [source: bcd]
- Safari 17.0 added the attribute: "auto popovers, which automatically close when you click outside of the popover". [source: safari-17] [source: webkit-17]
- On iOS and iPadOS a touch outside did not close a popover until Safari 18.3: "Fixed touching or clicking outside of the popover not closing it on iOS or iPadOS." [source: safari-18-3] The note gives no range of affected versions. Other fixes: a nested popover in shadow DOM dismissing its ancestor (17.1) [source: safari-17-1]; light dismiss in a complex shadow DOM (17.2) [source: safari-17-2]; "`popovertarget` to work on buttons in a form" and "popover tab navigation" (18.2) [source: safari-18-2]; "tabbing out of a popover causing a hang in certain cases" (18.4) [source: safari-18-4].

### What a hidden popover hides

- The UA stylesheet has `[popover]:not(:popover-open):not(dialog[open]) { display:none; }`. [source: html-rendering] An element WAI-ARIA's host language does not display is excluded from the accessibility tree with its descendants. [source: aria] So a live region or status inside a closed menu is not in the tree, and what it says is reached only by opening the menu.

### Placing a popover

- Elements in the top layer "generate boxes as if they were siblings of the root element". "If its position property computes to fixed, its containing block is the viewport; otherwise, it's the initial containing block", and its static position "for left, right, and top is zero". [source: css-position-4] So no value of `position` or `inset` places an open popover beside its button: it does not see the scrolled box or the positioned element it stands in. A fixed offset does where the button never moves, as in the top bar.
- CSS anchor positioning (`anchor-name`, `position-anchor`) does place it: Chrome 125, Firefox 147, Safari 26, and Safari on iOS as desktop Safari. [source: bcd-anchor] A phone with an earlier Safari would have the menu in the wrong place.
- A click's listeners run before what the button does itself: the activation behavior runs at the end of the dispatch. [source: dom] So an `onclick` on a `popovertarget` button can measure the button, and the popover opens where that puts it. Held in Chromium and WebKit by `client/e2e/page.spec.ts`, "the menu opens under More".
- An open popover stays where it was put when the page scrolls beneath it. That follows from its containing block. [source: css-position-4]

### A dialog opened from a popover

- `showModal()` keeps the element that has focus as the one to give it back to, and then hides the open popovers without moving focus. [source: html-dialog] A control in the popover that opens the dialog has that focus, and is not rendered once the dialog closes, so the page has to give focus to the popover's own button itself. The panel does. Held in Chromium and WebKit by `client/e2e/page.spec.ts`, "an entity moves to another list from the keyboard".

### details and summary

- A closed `<details>` sets its content to `content-visibility: hidden`, which takes the content out of tab order, find-in-page and the accessibility tree. [source: html-rendering] [source: css-contain]
- `<details>` opens and closes only through its summary. Neither Escape nor a click outside closes it: HTML sets up close watchers only for popovers, dialogs and `CloseWatcher`, and light dismiss names only popovers and dialogs. [source: html-interactive] [source: html-interaction] m3-svelte's `SplitButton` adds a window click listener to close its `<details>`. [observed: package, m3-svelte 7.3.0, `buttons/SplitButton.svelte`]
- HTML says "menu widgets are not disclosure widgets, so abusing the details element to implement these patterns is incorrect." [source: html-interactive]
- `summary` has no ARIA role. Its platform mappings are a push button with an expanded state (MSAA, UIA) and a disclosure triangle (macOS). [source: html-aam]

### jsdom

- jsdom 31.3.0 implements no popover: `HTMLElement` has no `popover` or `showPopover`, and its web-platform tests for popovers are skipped as "Popover is not implemented". [source: jsdom] [observed: `new JSDOM('<div popover>')` in `client/`, `typeof el.showPopover` is `undefined`, 20 December 2026]
- Its default stylesheet has the spec's `[popover]` rule. Testing Library's role queries therefore leave out a closed popover's content, and the main page's component tests ask for it with `hidden: true`. [source: jsdom] [observed: the tests now in `client/src/routes/[[campaign]]/[[entity]]/page-account.svelte.test.ts` failed on role queries until they did]

## Where this project departs from the subject

Nowhere. The top bar's menu is a `popover="auto"` opened by a `popovertarget` button ([The look](../look.md), Top bar). Its content is links to other screens, a name, a version and one button, not an ARIA menu with `menuitem`s and arrow keys. The menu under More is the same, with one button in it.

## Not covered

- Safari's own behaviour: the observations here ran in Chromium, and those marked so in Playwright's WebKit too, which is not Safari. That waits for a phone.
- Whether a phone's back gesture closes the menu, which HTML allows but does not require.
- Whether a screen reader announces the menu's live regions once it is open.
