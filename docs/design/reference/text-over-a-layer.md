---
type: Reference
title: "Colouring words in a text area with a layer under it"
description: What makes an element with the same text break its lines where a text area does, in Chromium and WebKit and by WebKit's source on an iPhone, what keeps the two together when the text area scrolls, what rounds a tint on each of its lines, and what forced colours do to it.
subject_version: "HTML standard read 2026-12-26; CSS Color Adjustment Level 1, 16 December 2025; WebKit's source at 1fac082, main; m3-svelte 7.3.0; Chromium headless 161.0.8219.4 and WebKit 27.2 with Playwright 1.66.1; forced colours looked at again 2026-12-27; a tint that wraps: CSS Fragmentation Level 3 and MDN's compatibility data read 2026-12-27"
valid_for: "A text area that grows with its text or scrolls by itself; read again when m3-svelte or a browser changes the padding or the line breaking of a text area"
generated:
  by: process:researching-references
  at: 2026-12-26T19:45:00+01:00
stale_after: 2027-06-26T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-26T19:55:00+01:00
status: stable
sources:
  - id: html-rendering
    title: "HTML standard, 15.5.1 Introduction to form controls: the style sheet expected of a text area"
    resource: https://html.spec.whatwg.org/multipage/rendering.html#form-controls
    accessed: 2026-12-26
  - id: css-color-adjust-1
    title: "CSS Color Adjustment Module Level 1, 3 Forced Color Palettes, 3.1 Properties Affected by Forced Colors Mode, 3.2 the forced-color-adjust property"
    resource: https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties
    accessed: 2026-12-27
  - id: webkit-html-css
    title: "WebKit source, html.css, the style sheet it gives a text area"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebCore/css/html.css#L716-L738
    accessed: 2026-12-26
  - id: webkit-properties
    title: "WebKit source, CSSProperties.json (-webkit-nbsp-mode, line-break, -webkit-touch-callout)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebCore/css/CSSProperties.json
    accessed: 2026-12-26
  - id: webkit-text-util
    title: "WebKit source, TextUtil.cpp (findNextBreakablePosition)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebCore/layout/formattingContexts/inline/text/TextUtil.cpp#L462-L489
    accessed: 2026-12-26
  - id: webkit-line-builder
    title: "WebKit source, InlineLineBuilder.cpp (trailing white space)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WebCore/layout/formattingContexts/inline/InlineLineBuilder.cpp#L684-L694
    accessed: 2026-12-26
  - id: webkit-platform
    title: "WebKit source, PlatformEnableCocoa.h (what is there for iOS only)"
    resource: https://github.com/WebKit/WebKit/blob/1fac082f767e8d022669039bfafd3c7036673f3a/Source/WTF/wtf/PlatformEnableCocoa.h#L1135-L1137
    accessed: 2026-12-26
  - id: css-break-3
    title: "CSS Fragmentation Module Level 3, Fragmented Borders and Backgrounds: the box-decoration-break property"
    resource: https://www.w3.org/TR/css-break-3/#break-decoration
    accessed: 2026-12-27
  - id: mdn-bcd
    title: "MDN browser-compat-data, box-decoration-break.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/css/properties/box-decoration-break.json
    accessed: 2026-12-27
  - id: m3-svelte
    title: "m3-svelte, TextFieldMultiline.svelte as installed (its padding, its ground and how it sets its height)"
    resource: https://www.npmjs.com/package/m3-svelte
    accessed: 2026-12-26
---

# Colouring words in a text area with a layer under it

## Scope

- Covers: an element under a transparent `<textarea>`, with the same text in unseen letters, whose words can have a background: where its lines break, how high it is, a text area that scrolls by itself, a background that runs over more than one line, and forced colours.
- Does not cover: Firefox; the CSS Custom Highlight API, which was not looked at.
- Depended on by: `client/src/lib/view/MentionLayer.svelte`, `MentionField.svelte` and `EntryBar.svelte` beside it, `MentionedText.svelte` there for a background over more than one line only, [The look](../look.md), A field with mentions.

"Observed" below means `client/e2e/mention-field.spec.ts`, or a change to the field that made it fail: it draws the letters of the field and those of the layer apart, each in black on the same page, and compares the two pictures point by point, on 26 December 2026.

## Claims

### Where the lines break

- A text area has `white-space: pre-wrap`. [source: html-rendering] WebKit adds `word-wrap: break-word`, the old name of `overflow-wrap`. [source: webkit-html-css]
- A text area does not inherit the page's `letter-spacing`, `word-spacing`, `line-height`, `text-indent`, `text-transform` or `text-align`: the browser's style sheet sets each back. [source: html-rendering] The layer does inherit them, so one of these set on the page, and not by the type style that both have, would part the two.
- With those two properties, the same font, the same width and m3-svelte's padding of 1.5rem, 1rem and 0.5rem, the letters are in the same place: in WebKit no point of the pictures differed, in Chromium fewer than 1 in 100 of the points that are letters. [observed: at 340, 402 or 412, and 800 px wide, with long words, double and no-break spaces, emoji, two mentions beside each other, and a wider font] One px more of padding parted more points than are letters. [observed: both engines]
- A line break at the end of the text gives a text area one more line, and the layer none. With a zero-width space after it the layer has that line too. [observed: both engines; without it the two were apart once the sheet was scrolled to its end]
- A background with padding would move the letters after it, so the tint has none.

### A background over more than one line

- With `box-decoration-break: clone` each box fragment "is independently wrapped with the border, padding, and margin", and the `border-radius` is applied to each. With `slice`, the initial value, the whole is cut where the line breaks, without a round corner or padding there. [source: css-break-3]
- WebKit has the property as `-webkit-box-decoration-break` only, with the values `clone` and `slice`. [source: webkit-properties] (also in `main` at b9c1028, 2026-12-27) Safari has it so since version 7, for inline elements only, on iOS too; Chrome has the name without a prefix since version 130. [source: mdn-bcd] `CSS.supports('box-decoration-break', 'clone')` is false in WebKit 27.2 and true in Chromium 161; with the prefix it is true in both. [observed: Playwright's browsers, 2026-12-27]
- With the name without a prefix alone, WebKit draws square corners where the line breaks; with both names each line has its own round ones, as in Chromium. [observed: both engines, 2026-12-27] Held by `client/e2e/mention-field.spec.ts`.
- On a background without padding `clone` moves no letter, so the layer still breaks its lines where the field does. With padding it is repeated on each line, which can break the text elsewhere. [observed: both engines, 2026-12-27, the places of the lines with and without it, on a page made for it]
- The client's build leaves both names in the style sheet. [observed: Vite 8.4.6 with Lightning CSS 1.33.0 and `cssTarget: 'esnext'`, 2026-12-27]

### What only an iPhone and an iPad do

- There, and in no other build of WebKit, a text area also has `-webkit-nbsp-mode: space`, `line-break: after-white-space` and 2 px of padding above and below. [source: webkit-html-css] The padding gives way to a page's own, as any style of the browser's does. The style sheets of the branches safari-7615 to safari-7623 have the same rule. [source: webkit-html-css] (read in five of those branches)
- `-webkit-nbsp-mode: space` lets a line break at a no-break space, where it otherwise cannot. [source: webkit-text-util] `line-break: after-white-space` keeps the spaces at the end of a line. [source: webkit-line-builder]
- Both are ordinary inherited properties, that any element can be given. [source: webkit-properties] In Playwright's WebKit, given to the field and to the layer alike, the letters stay in the same place; given to the field alone, they part. [observed: WebKit 27.2]
- `-webkit-touch-callout` exists in WebKit for iOS and iPadOS only [source: webkit-platform], so `@supports (-webkit-touch-callout: none)` holds for the layer what the browser holds for the field there, and nowhere else.
- That the two agree on a real iPhone. [unverified] The source says so for all that was found in it; the owner's phone would show it. If they do not, the field shows a mention as "@[Old Mill]" instead ([#517](https://github.com/pvliesdonk/whatshisname/issues/517)).

### Height

- m3-svelte's field sets its height from the text area's `scrollHeight` when its value changes, and not when its width does. [source: m3-svelte] The layer, an ordinary block, always has the height of its text, so a field as high as the layer never has a part of its text out of sight. [observed: both engines, `scrollHeight` equal to `clientHeight` at each width]
- With the height that its script gives it and `min-height: 100%` of the grid row it shares with the layer, m3-svelte's field stays as high as a long text once a short one takes its place, in WebKit and not in Chromium. With `height: auto`, over the script's, it is stretched to the layer and gets low again. [observed: both engines]

### A text area that scrolls by itself

- A layer with the same height, padding and text has the same `scrollHeight`, so the field's `scrollTop` puts it in the same place. [observed: both engines, at the top, half way and the end, at three widths]
- The caret and a change of the window's size scroll the field too, each with a `scroll` event, on which the layer can follow. The event comes up to some frames after the field has moved. [observed: both engines, after the window went from 800 to 412 px wide]
- Where a scrollbar takes room, the field's lines are that much shorter from the moment it scrolls. A layer with `overflow-y: auto` gets one at the same moment, 15 px as the field's; with `overflow-y: hidden` the letters part. [observed: Chromium with its scrollbars shown, which Playwright hides, so no test holds it]
- How far the layer is behind while a finger scrolls the field on a phone. [unverified]

### The letters of the layer

- Letters drawn by `content: attr(…)` break their lines as written ones do. [observed: both engines] They are not found by a search for the page's text, as Testing Library's `getByText` does it. [observed: with written ones, tests that waited for a text in the journal found the layer's]

### Forced colours

- `color` is among the properties that `forced-colors: active` replaces, a transparent one too, so the letters of the layer would show under those of the field; `forced-color-adjust: none` on the layer leaves it its own colours. [source: css-color-adjust-1] [observed: Chromium, where the letters of the layer are not transparent without it]
- The browser "may also enforce a "backplate" underneath text". [source: css-color-adjust-1] Chromium draws one under the letters of a text area, over a layer that lies beneath it: an underline in that layer was drawn and not seen. With the letters moved out of the way the underline showed, so a test that moves them does not find this. With the layer over the field the line is seen. [observed: Chromium, 2026-12-27, pictures with and without the underline] The specification does not say whether `forced-color-adjust: none` takes the backplate away.
- Playwright's WebKit forces no colours ([checking the quality floor in a browser](quality-floor-checks.md), Forced colours).

### In the tests

- WebKit scrolls to the caret by itself some time after the window changed its size, and after the page gets the focus back. [observed: WebKit 27.2, the sheet at another place in the second of two pictures] So a comparison of two pictures first makes sure that nothing moved between them.

## Where this project departs from the subject

Nowhere.

## Not covered

- Firefox: neither tried nor read.
- Text that runs from right to left.
- The enlarged text of an iPhone's own setting, beyond that both have their sizes in `rem`.
