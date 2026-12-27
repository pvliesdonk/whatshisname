---
type: Reference
title: "The on-screen keyboard and a popup that must stay in view on a phone"
description: What a phone's on-screen keyboard does to the viewports, position fixed and viewport units in iOS Safari, Chrome and Firefox for Android; interactive-widget, the VirtualKeyboard and Visual Viewport APIs; focus, autofocus and when iOS raises the keyboard; m3-svelte 7.3.0's BottomSheet; and what headless Chromium can stand in for a keyboard in tests; and the height Chrome for Android reports above the keyboard, and its autofill strip.
subject_version: "CSS Viewport 1 ED 29 Aug 2026; CSS Values 4 ED 18 Dec 2026; CSSOM View 1 ED 26 Oct 2026; VirtualKeyboard API ED (last changed 5 May 2022); WHATWG HTML (living, 21 Dec 2026); MDN browser-compat-data main (21 Dec 2026); Safari and iOS 27.3; Chrome for Android 159; Firefox for Android 162; WebKit main at fad0ccd10c58; Chromium main at 20067b3b3d67, and at 2844840e7c61 with the tag 159.0.8154.112 for what Chrome for Android reports above the keyboard; Chromium headless shell 161.0.8219.4 with Playwright 1.66.1; m3-svelte 7.3.0"
valid_for: "iOS Safari 18 to 27, Chrome for Android 108 and later, Firefox for Android 132 and later; m3-svelte 7.x"
generated:
  by: process:researching-references
  at: 2026-12-21T09:40:00+00:00
stale_after: 2027-06-21T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-21T09:45:00+00:00
status: stable
sources:
  - id: css-viewport
    title: "CSS Viewport Module Level 1, ED 29 August 2026, §3.4 interactive-widget"
    resource: https://drafts.csswg.org/css-viewport/#interactive-widget-section
    accessed: 2026-12-21
  - id: values4
    title: "CSS Values and Units Level 4, ED 18 December 2026, §6.1.2 viewport-percentage lengths"
    resource: https://drafts.csswg.org/css-values-4/#viewport-relative-lengths
    accessed: 2026-12-21
  - id: cssom-view
    title: "CSSOM View Module Level 1, Editor's Draft 26 October 2026 (viewport scrolling and its keyboard example, scroll a target into view, VisualViewport, §13 events)"
    resource: https://drafts.csswg.org/cssom-view/
    accessed: 2026-12-21
  - id: virtual-keyboard
    title: "VirtualKeyboard API, Editor's Draft (Web Editing WG, last commit 5 May 2022)"
    resource: https://w3c.github.io/virtual-keyboard/
    accessed: 2026-12-21
  - id: html-dialog
    title: "WHATWG HTML, §4.11.4 The dialog element"
    resource: https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element
    accessed: 2026-12-21
  - id: html-focus
    title: "WHATWG HTML, §6.6 Focus"
    resource: https://html.spec.whatwg.org/multipage/interaction.html#focus
    accessed: 2026-12-21
  - id: html-rendering
    title: "WHATWG HTML, §15.3 rendering of dialog"
    resource: https://html.spec.whatwg.org/multipage/rendering.html
    accessed: 2026-12-21
  - id: bcd-iw
    title: "MDN browser-compat-data, interactive-widget.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/html/elements/meta/name/viewport/interactive-widget.json
    accessed: 2026-12-21
  - id: bcd-prs
    title: "MDN browser-compat-data pull requests #29064 (iOS unsupported, February 2026) and #31050 (Safari 27.3 beta collector run on macOS, November 2026)"
    resource: https://github.com/mdn/browser-compat-data/pull/31050
    accessed: 2026-12-21
  - id: bcd-units
    title: "MDN browser-compat-data, css/types/length.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/css/types/length.json
    accessed: 2026-12-21
  - id: bcd-vv
    title: "MDN browser-compat-data, api/VisualViewport.json"
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/VisualViewport.json
    accessed: 2026-12-21
  - id: bcd-vk
    title: "MDN browser-compat-data, api/VirtualKeyboard.json, css/types/env.json, html/global_attributes.json (virtualkeyboardpolicy)"
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/VirtualKeyboard.json
    accessed: 2026-12-21
  - id: bcd-focus
    title: "MDN browser-compat-data, api/HTMLElement.json (focus, preventScroll) and html/global_attributes.json (autofocus)"
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/HTMLElement.json
    accessed: 2026-12-21
  - id: bcd-browsers
    title: "MDN browser-compat-data, browsers/*.json release dates"
    resource: https://github.com/mdn/browser-compat-data/tree/main/browsers
    accessed: 2026-12-21
  - id: chrome-108
    title: "Chrome for Developers, Prepare for viewport resize behavior changes coming to Chrome on Android"
    resource: https://developer.chrome.com/blog/viewport-resize-behavior
    accessed: 2026-12-21
  - id: chromestatus-osk
    title: "Chrome Platform Status, Android OSK resizes visual viewport by default"
    resource: https://chromestatus.com/feature/6145225857171456
    accessed: 2026-12-21
  - id: chromestatus-vk
    title: "Chrome Platform Status, VirtualKeyboard API"
    resource: https://chromestatus.com/feature/5680057076940800
    accessed: 2026-12-21
  - id: wicg-vv
    title: "WICG visual-viewport explainer and examples/fixed-to-keyboard-no-zoom.html at 03de23841f"
    resource: https://github.com/WICG/visual-viewport/blob/03de23841f/examples/fixed-to-keyboard-no-zoom.html
    accessed: 2026-12-21
  - id: chromium-widget
    title: "Chromium web_frame_widget_impl.cc at 20067b3b3d67"
    resource: https://github.com/chromium/chromium/blob/20067b3b3d67/third_party/blink/renderer/core/frame/web_frame_widget_impl.cc
    accessed: 2026-12-21
  - id: chromium-insets
    title: "Chromium, ApplicationViewportInsetTracker.java, ViewportInsets.java, CompositorViewHolder.java and VirtualKeyboardState.java, at the tag 159.0.8154.112 and on main at 2844840e7c61"
    resource: https://github.com/chromium/chromium/tree/159.0.8154.112/ui/android/java/src/org/chromium/ui/base
    accessed: 2026-12-25
  - id: chromium-565837684
    title: "Chromium issue 565837684, Visual viewport set inconsistently above keyboard when input is focussed and browser chrome collapses, with changes 8495588, 8792855, 8887926 and 8896453 and issues 450752874 and 570137779"
    resource: https://crbug.com/565837684
    accessed: 2026-12-25
  - id: chromium-viewport-meta
    title: "Chromium main at 2844840e7c61, html_meta_element.cc, viewport_data.cc, page_impl.cc, visual_viewport.cc and web_view_impl.cc"
    resource: https://github.com/chromium/chromium/tree/2844840e7c61b031a3715daf251f9682acec2226/third_party/blink/renderer/core
    accessed: 2026-12-25
  - id: chromium-accessory
    title: "Chromium main at 2844840e7c61, manual_filling_controller_impl.cc, password_autofill_agent.cc and the keyboard accessory's dimens.xml"
    resource: https://github.com/chromium/chromium/blob/2844840e7c61b031a3715daf251f9682acec2226/chrome/browser/keyboard_accessory/android/manual_filling_controller_impl.cc
    accessed: 2026-12-25
  - id: safari-27-3
    title: "Apple, Safari 27.3 Release Notes"
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes
    accessed: 2026-12-21
  - id: safari-26-2
    title: "Apple, Safari 26.2 Release Notes"
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes
    accessed: 2026-12-21
  - id: webkit-iw
    title: "WebKit commits for interactive-widget: ea3e2c0755 (default), 793fd9fdac (resizes-content), 44ecc0e346 (319118@main, enabled), a2ccf3506f (lvh and svh), 6c506f07f2 (Gemini quirk)"
    resource: https://github.com/WebKit/WebKit/commit/44ecc0e346
    accessed: 2026-12-21
  - id: webkit-focus
    title: "WebKit at fad0ccd10c58: UIProcess/ios/WKContentViewInteraction.mm (_elementDidFocus), WebProcess/WebPage/WebPage.cpp and ios/WebPageIOS.mm (m_userIsInteracting)"
    resource: https://github.com/WebKit/WebKit/blob/fad0ccd10c58/Source/WebKit/UIProcess/ios/WKContentViewInteraction.mm
    accessed: 2026-12-21
  - id: webkit-bugs
    title: "WebKit Bugzilla, open bugs from quicksearches for interactive-widget and visualViewport keyboard"
    resource: https://bugs.webkit.org/buglist.cgi?quicksearch=visualViewport%20keyboard
    accessed: 2026-12-21
  - id: ff-bugs
    title: "Mozilla Bugzilla 1831649, 1884807, 1916002, 1920755, 1915508, 1915509, 1976158; StaticPrefList.yaml on main"
    resource: https://bugzilla.mozilla.org/show_bug.cgi?id=1916002
    accessed: 2026-12-21
  - id: ff-133
    title: "MDN, Firefox 133 for developers"
    resource: https://github.com/mdn/content/blob/main/files/en-us/mozilla/firefox/releases/133/index.md
    accessed: 2026-12-21
  - id: cdp
    title: "Chrome DevTools Protocol, Emulation domain, browser_protocol.json"
    resource: https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json
    accessed: 2026-12-21
  - id: m3-bottomsheet
    title: "m3-svelte 7.3.0, package/containers/BottomSheet.svelte"
    resource: https://registry.npmjs.org/m3-svelte/-/m3-svelte-7.3.0.tgz
    accessed: 2026-12-21
---

# The on-screen keyboard and a popup that must stay in view on a phone

What a phone's on-screen keyboard does to a page, as far as a modal bottom sheet with text fields depends on it, and what a headless test can stand in for a keyboard. It leaves out tablets, hardware keyboards, safe areas and `viewport-fit` (#296).

## Scope

- Covers: the layout and visual viewports under the three resize behaviours; `vh`, `svh`, `lvh`, `dvh`; iOS Safari 18, 26 and 27, Chrome for Android before and after 108, Firefox for Android; `interactive-widget`; the VirtualKeyboard API; `window.visualViewport`; `focus()`, `autofocus` and `showModal()`; m3-svelte 7.3.0's `BottomSheet`; CDP stand-ins in Playwright; how Chrome for Android computes the height above the keyboard, and when it shows its autofill strip.
- Does not cover: iPad (floating and split keyboards, the hardware keyboard's shortcut bar); Home Screen web apps beyond naming their open bugs; safe-area insets and `viewport-fit=cover` (#296); Android WebView and in-app browsers; landscape; screen readers.
- Depended on by: the page's choice of what the keyboard shrinks, `client/src/routes/+layout.svelte` with `client/src/lib/view/visible.ts` (#548); the sheet that ＋ opens on a phone, `client/src/lib/view/NewEntitySheet.svelte` in `client/src/lib/view/Sheet.svelte`, with `client/src/lib/view/visible.ts` (#338); the bar at the foot of an entity's panel, `client/src/lib/view/EntryBar.svelte`, with the same (#339); and the viewport meta in `client/src/app.html`; [The look](../look.md), The sheet and The panel. The capture flow spec, `docs/superpowers/specs/2026-12-20-capture-flow.md` §11, owes this page. The claims the client depends on say which test holds them; a pin names pytest tests only, so they say it in words.

Observations ran on 2026-12-21 in Chromium headless shell 161.0.8219.4 under Playwright 1.66.1, Pixel 7 context (412 × 839 CSS px), page served from `http://localhost/` by `page.route`. "Probe 1" measured viewports, units, events and `navigator.virtualKeyboard` under each CDP stand-in; "probe 2" opened a replica of the `BottomSheet` (its CSS and drag code in plain JavaScript; Name, a list chooser, a 160 px First entry, a session line, Cancel/Add). No real keyboard was shown: every keyboard claim rests on a source or is unverified.

## Claims

### The viewports and the three resize behaviours

- `interactive-widget` sets what UI widgets such as a virtual keyboard do to the viewports: `resizes-visual` "MUST resize the visual viewport but MUST NOT resize the initial viewport"; `resizes-content` resizes the initial viewport and so both; `overlays-content` resizes neither. With no value or an invalid one, `resizes-visual` is the default. [source: css-viewport]
- A viewport is resized by subtracting its intersection with the widget's OS-reported rectangle; when that leaves a non-rectangular area (a floating or split keyboard) the behaviour is user-agent-defined. [source: css-viewport]
- `position: fixed` boxes are laid out against the layout viewport. Where only the visual viewport shrinks, they "remain in place and can be obscured by the OSK"; where both shrink, they "can end up elsewhere in the layout". [source: chrome-108]
- The spec's own example: a page focuses an offscreen text field, the keyboard shrinks the visual viewport, and the user agent "scrolls the layout viewport so that the element is visible within it, then the visual viewport so that the element is visible to the user". [source: cssom-view]
- `resize` goes to the Window when the viewport's size changed, and to `VisualViewport` when its scale, width or height changed; a scrolled visual viewport queues one `scroll` at it per frame. [source: cssom-view] So under `resizes-visual` the keyboard resizes `visualViewport` and not the Window.

### Viewport units

- `vh` is the large viewport; `svh`, `lvh` and `dvh` are the small, large and dynamic ones. The spec adds that user agents "may have some dynamically-shown interfaces that intentionally overlay content" and do not change any viewport unit, "(Typically on-screen keyboards will fit into this category.)" [source: values4]
- `dv*` need not animate while an interface expands or retracts; the user agent may use the fully expanded or retracted size meanwhile. [source: values4]
- Under `resizes-visual`, "showing or hiding the OSK does not affect these units". [source: chrome-108] Where both viewports resize, "The computed values for viewport-relative units shrink". [source: chrome-108] So `100dvh` does not shrink to the space above the keyboard in any browser at its default.
- Under `resizes-content`, WebKit's `lvh` and `svh` follow the resized layout viewport (a2ccf3506f). [source: webkit-iw]
- `svh`, `lvh` and `dvh`: Chrome 108, Firefox 101, Safari and iOS Safari 15.4. [source: bcd-units]

### iOS Safari, which every iOS browser uses

- Safari, Chrome and Edge on iOS resize only the visual viewport (Interop 2022's viewport investigation, as reported in 2022). [source: chrome-108]
- WebKit's `interactive-widget` work sets the default to `resizes-visual`, "which is the current default behavior on iOS", and describes it: "By default, the visual viewport clamps to the top of the keyboard". [source: webkit-iw] So on iOS 18, 26 and 27 a sheet fixed to the bottom of the layout viewport sits behind the keyboard unless the page moves it.
- Safari 27.3 (released 14 December 2026) "Added support for the `interactive-widget` key in the viewport `<meta>` tag, with the values `resizes-visual`, `resizes-content`, and `overlays-content`, to control how the page responds when the on-screen keyboard appears". [source: safari-27-3] [source: bcd-browsers] WebKit enabled it on 13 August 2026 (319118@main, the same radar as the release note). [source: webkit-iw] Safari before 27.3, 27.0 to 27.2 included, ignores the key.
- BCD's Safari 27.3 entry, iOS mirroring macOS, came from a collector run on macOS; a February 2026 change had recorded iOS as unsupported. [source: bcd-iw] [source: bcd-prs] The iOS claim rests on the release note and the iOS WebKit commits.
- WebKit then added a quirk ignoring `interactive-widget` on gemini.google.com, which jittered when scrolling with the keyboard up. [source: webkit-iw] Open Safari 27 bugs on `resizes-content`: "page slides, jumps, and resizes incorrectly when keyboard opens" (332686), "focusing an input near the bottom of a full-height page scrolls the page past the end of its content" (336534). [source: webkit-bugs] Their behaviour is the reporters' account. [unverified] Check on an iPhone with 27.3 (#336). Both reports match this client's shapes, a panel as high as the page with its field at the foot.
- Safari 26.2 fixed "an issue where some websites may sometimes fail to reveal the focused element when the keyboard appears". [source: safari-26-2] So iOS 26.0 and 26.1 may leave a focused field covered.
- Other open WebKit reports: `visualViewport` scroll events "fire only when scrolling finishes" (218465); a keyboard that grows (text to emoji) makes WebKit scroll to the caret before the page can answer, despite `preventScroll` and `overflow: hidden` (332416); with the keyboard up, a pan on content that cannot scroll pans the page (332417); Home Screen web app faults (322900, 336381, 336511). [source: webkit-bugs] [unverified] None was reproduced; each needs an iPhone (#336).

### Chrome for Android

- Until Chrome 107 the keyboard resized both viewports; from Chrome 108 it resizes only the visual viewport, "up to par with that of Chrome on iOS and Safari on iOS". "These changes do not affect WebView." [source: chrome-108] [source: chromestatus-osk]
- `interactive-widget=resizes-content` restores the earlier behaviour; without the key Chrome uses `resizes-visual`. [source: chrome-108] Supported on Chrome for Android from 108, not on desktop Chrome. [source: bcd-iw] Chrome for Android 159 is current. [source: bcd-browsers]
- Blink's routine that brings a focused editable into view does nothing after a `preventScroll` focus; otherwise it scrolls inner scroll containers first, centring if needed, then the viewports. [source: chromium-widget] BCD's entry, no `preventScroll` on Chrome for Android, disagrees; recorded, not reconciled. That Chrome for Android runs it as the keyboard appears [unverified].

- By default Chrome computes the visual viewport's height itself: the height of the web contents less an inset of the keyboard and the strip above it (autofill's, 64 dp high). Under `resizes-content` the web contents get the height that is left, less that strip, and the inset is 0. [source: chromium-insets] [source: chromium-accessory]
- From Chrome 149 the height of the web contents is held, while the keyboard shows and only the visual viewport is to shrink, at what it was before (`VirtualKeyboardTransientInnerHeightFix`, on by default). [source: chromium-insets] [source: chromium-565837684] So the visual viewport is wrong by as much as Chrome's own bars change with the keyboard. Its bug, open on 25 December 2026, is titled "Visual viewport set inconsistently above keyboard when input is focussed and browser chrome collapses"; a fix measured 158 px too short with the toolbar shown and 210 px too tall with it scrolled away, on a Pixel 10 Pro. That fix was turned off again on 2 December 2026, for M160 too, as it left the page's foot some 63 px under the keyboard on an edge-to-edge screen; 159 does not have it. [source: chromium-565837684]
- That this is the strip of page the owner's phone showed between the sheet and the keyboard, 164 device px or about 62 CSS px, with Chrome's autofill strip up, is [unverified]: the size fits, but the screenshots do not tell which of Chrome's bars makes it. The autofill strip is about as high, 64 dp; the source takes it off once. `innerHeight` and `visualViewport.height`, read on that phone with the keyboard up, with and without the key below, would settle it (#548).
- A missed event does not explain it: a change of the visual viewport's size, of its scale or of the browser's bars each queues `resize` at `visualViewport`. [source: chromium-viewport-meta]
- A script that changes the viewport `<meta>` changes the keyboard's mode as well: the description is read again, and Chrome drops the heights it held. [source: chromium-viewport-meta] [source: chromium-insets] With `resizes-content` the page gets the live height, which Chrome only keeps from exceeding what it was before the keyboard came (`VirtualKeyboardResizesContentTransientOvershootFix`), so by the source the error above cannot arise. [source: chromium-insets] On the phone that showed the strip of page (#548), in Chrome for Android with the keyboard and its autofill strip up, the sheet with this key filled the page down to the autofill strip, about 334 CSS px high, with no strip of page under it and its title, list, Cancel and Add in sight. [observed: the owner's phone, 2026-12-25; Chrome's version not noted] Which of Chrome's bars had made the strip that does not tell, nor how the sheet looks there with matches, or the panel's bar.
- Chrome's strip above the keyboard shows by the kind of field and by whether passwords, addresses or cards can be filled in; of `autocomplete` only the mark for passkeys, `webauthn`, is read there, and a field with it is treated as a text field is. It shows for a one-line text field, not for a `<textarea>` or an editable element, and for `type=search` only with suggestions. [source: chromium-accessory] So a title in a text field cannot ask to be without it.

### Firefox for Android

- Firefox for Android resized both viewports in 2022. [source: chrome-108] It implemented `interactive-widget` (bug 1831649, Firefox 131) and made `resizes-visual` the default in Firefox 132 (bugs 1884807 and 1916002; the pref `dom.interactive_widget_default_resizes_visual` is `true` on main); bug 1920755 fixed the key on Android 10 in 133. [source: ff-bugs] MDN's Firefox 133 release notes announce the key and BCD records 133. [source: ff-133] [source: bcd-iw]
- Open: jittery scrolling with the keyboard open under `resizes-visual` (1915508), and a changed key value not applied (1976158). [source: ff-bugs]

### overlaysContent and the VirtualKeyboard API

- Setting `navigator.virtualKeyboard.overlaysContent` to `true` makes the user agent ignore `interactive-widget`; reading it returns only what script set, so it reads `false` under `interactive-widget=overlays-content`. [source: css-viewport]
- The VirtualKeyboard API is an Editor's Draft unchanged since May 2022, `[SecureContext]`: `overlaysContent` "MUST NOT resize" either viewport; `boundingRect` is the keyboard's intersection with the viewport, `geometrychange` its change; `show()` and `hide()` need sticky activation and `virtualkeyboardpolicy="manual"`; `env(keyboard-inset-*)` default to 0px. [source: virtual-keyboard]
- Support: Chrome 94 on desktop and Android; not Firefox, not Safari; marked experimental. [source: bcd-vk] Chrome Platform Status records Firefox and Safari as "No signal". [source: chromestatus-vk] WebKit's bug "Implement the VirtualKeyboard API" (230225) is open since 2021. [source: webkit-bugs]
- In headless Chromium on a secure origin, `navigator.virtualKeyboard` existed, `overlaysContent` took `true`, `boundingRect` was all zeros, and `env(keyboard-inset-height, 7px)` resolved to 0, not the fallback. [observed: probe 1]

### The Visual Viewport API

- `window.visualViewport` with `height`, `offsetTop`, `scale` and its `resize` and `scroll` events: Chrome 61 (events 62), Firefox 91 and Firefox for Android 68, Safari and iOS Safari 13. Its `scrollend` event: Chrome 126, Firefox 150, not Safari. [source: bcd-vv]
- `offsetTop` is the offset of the visual viewport's top edge from the layout viewport's; `height` is the visual viewport's height without a classic scrollbar. [source: cssom-view] The explainer's "Fixed to keyboard (No Zoom)" example keeps a bar above the keyboard by setting its `bottom` to `innerHeight - (offsetTop + height)` on each `visualViewport` `resize` and `scroll`, capped at `innerHeight - height * scale` so zoom alone does not move it. [source: wicg-vv] That `innerHeight` stays the layout viewport's height while the keyboard is up held in Chromium under page scale (below); on iOS, and how closely the bar follows the keyboard's animation [unverified] (218465; #336).
- Zoom changes the same numbers: under `Emulation.setPageScaleFactor` 2, `visualViewport.height` read 419.5 with `scale` 2 and a `resize`, while `innerHeight`, the units and a bottom-fixed box stayed put; `scrollTo(0, 500)` moved `pageTop` to 500 and left `offsetTop` at 0 (the layout viewport scrolls first). [observed: probe 1]

### Focusing a field, autofocus and showModal

- `focus()` runs the focusing steps and, if focus moved and `preventScroll` is false, scrolls the element into view with "auto", "center", "center". [source: html-focus] Scrolling into view walks every scroll container from innermost to the viewport. [source: cssom-view] `preventScroll`: Chrome 64, Safari 15, iOS Safari 15.5; BCD lists Chrome and Firefox for Android without it. [source: bcd-focus]
- With the visual viewport smaller than the layout viewport (page scale 2), `focus()` on the replica's Name panned the visual viewport (`offsetTop` 0 to 251, one `visualViewport` `scroll`); `focus()` on Add, below the sheet's 480 px clip, also scrolled the `overflow: hidden` dialog by 24 px; `focus({preventScroll: true})` moved nothing. [observed: probe 2] An `overflow: hidden` sheet is still scrolled by focus.
- `showModal()` makes the document blocked by the dialog and runs the dialog focusing steps: the dialog itself if it has `autofocus`, else its focus delegate, whose first choice is the first descendant with `autofocus`, else the first sequentially focusable descendant; then the focusing steps, not `focus()`, so the algorithm has no scroll-into-view step. [source: html-dialog] [source: html-focus]
- Opened by a tap on a button whose `click` handler called `showModal()` and started a 400 ms `max-height` animation from 0, the replica had Name focused at once, while Name was still below the viewport. [observed: probe 2]
- Safari 27.3 fixed focus restoration when a dialog closes. [source: safari-27-3]
- `autofocus`: Safari 15.4, iOS Safari 16.4, where "If there's no hardware keyboard connected, then the `autofocus` attribute has no effect (for example, the `focus` event doesn't fire and the element does not match the `:focus` selector)". iOS `focus()`: "If there's no hardware keyboard connected and the user has not yet interacted with the page, then calling `focus()` on an `<input>` element has no effect". [source: bcd-focus]
- In WebKit's UI process, a newly focused element raises the keyboard when the user is interacting; when the keyboard was dismissed in the current presentation update without the user ending editing; or, while the web view is first responder, when focus moves on from an already focused element or a hardware keyboard is attached. Otherwise no keyboard. That is the Auto policy; the app embedding WebKit (Safari, and every iOS browser) may allow or refuse through its input delegate. [source: webkit-focus] What Safari's delegate decides [unverified].
- The web process counts the user as interacting while it dispatches a touch, mouse or key event, while the form accessory's next and previous buttons move focus, and in a few other paths. [source: webkit-focus] By this reading, `focus()` in a `touchend` handler raises the keyboard. Whether `showModal()` with `autofocus` in the `click` handler of a tap on ＋ does [unverified]: the synthetic click a tap produces was not traced to that flag. BCD's notes say an unkeyboarded focus has no effect at all, the source that only the keyboard is withheld; BCD's `focus()` note is also limited to a page the user has not yet touched, and neither note says whether it covers a dialog's focusing steps. Recorded, not reconciled; an iPhone settles it (#336).
- Whether Chrome for Android raises the keyboard for `focus()` from a tap's `click` handler [unverified].

### m3-svelte 7.3.0's BottomSheet

- It renders a `<dialog>` and calls `showModal()` from a Svelte action when mounted; `cancel` (Escape) is prevented and reported as `close("esc")`, a `mousedown` on the dialog itself (the backdrop) as `close("click")`. [source: m3-bottomsheet]
- Its CSS sets `margin-bottom: 0`, `width: 100%`, `max-width: 40rem`, `padding: 0`, `overflow: hidden`, `touch-action: none` and rounded top corners, and an inline `max-height` from its `height` state, 480 px at first. [source: m3-bottomsheet] The user agent gives `dialog:modal` `position: fixed`, `inset-block: 0`, `margin: auto` and `max-height: calc(100% - 6px - 2em)`; the inline `max-height` replaces that cap. [source: html-rendering] So the sheet sits on the bottom of the layout viewport, not of the visual viewport, and nothing caps it to the viewport's height.
- The intro animates `max-height` from 0 to `height` in 400 ms, first lowering `height` to the dialog's `clientHeight` if the content is shorter; the outro takes 300 ms. [source: m3-bottomsheet]
- A `touchstart` anywhere on the content, not only on the handle, starts a drag; the window's `touchmove` takes the finger's travel off `height`, and under 48 px the sheet closes with `close("low")`. Mouse drags start only on the handle; the wheel changes `height` too. [source: m3-bottomsheet] In the replica, a 200 px downward touch drag that started in First entry cut `max-height` from 480 to 280 px. [observed: probe 2]
- Content taller than `max-height` is clipped with no scrollbar: the replica's Add button ended 24 px below the bottom of the screen. [observed: probe 2] With `touch-action: none` on the dialog, a finger cannot scroll it or, presumably, a long First entry inside it. [unverified] Check the textarea on a phone.
- With the layout viewport shrunk as `resizes-content` would, the 480 px sheet's top went to 59 px at 539 px high, to -80 px at 400 (Name's top above the screen) and to -180 px at 300 (Name wholly above); `focus()` on First entry, already visible, changed nothing. [observed: probe 2]

### What a test can stand in for the keyboard

- The DevTools protocol has no keyboard emulation; `Emulation.setVisibleSize` is deprecated and "Not supported on Android". [source: cdp]
- `page.setViewportSize` to 412 × 539 shrank `innerHeight`, `clientHeight`, `visualViewport.height`, `vh`, `svh`, `lvh` and `dvh` together to 539, moved a bottom-fixed box up, and fired the Window's `resize` and then the `visualViewport`'s; `interactive-widget` in the meta made no difference. [observed: probe 1] It stands in for `resizes-content` only.
- `Emulation.setVisibleSize` (alone or after `dontSetVisibleSize`), the `viewport` parameter of `setDeviceMetricsOverride`, and `Input.synthesizePinchGesture` with touch changed nothing the page could read. [observed: probe 1]
- `Emulation.setPageScaleFactor` is the one stand-in that makes the visual viewport smaller than the layout viewport, with real `visualViewport` `resize` and `scroll`, though at scale 2 where a keyboard leaves 1. [observed: probe 1] [observed: probe 2]
- `Object.defineProperty` on `window.visualViewport` for `height` and `offsetTop`, then `visualViewport.dispatchEvent(new Event('resize'))`, reached the listener with the stubbed values (`isTrusted` false); layout and `dvh` were untouched. [observed: probe 1] It tests code that reads the API, not the browser's layout.
- Needs a phone: the sheet above the keyboard on iOS 18, 26, 27 and Android; the keyboard rising on open; `visualViewport` event timing during the keyboard's animation; `interactive-widget` on iOS 27.3; scrolling First entry. [unverified] (#336 for WebKit).

## Where this project departs from the subject

What the client does, as built ([The look](../look.md), The sheet):

- The sheet is the project's own `<dialog>`, opened with `showModal()`, not m3-svelte's `BottomSheet`. With the sheet's fields inside it, the `BottomSheet` stopped at 480 px on a 412 × 915 window and cut off Add below it, put its top 80 px above a 412 × 400 window, shrank to 280 px under a touch drag that started on the first entry, still ran an animation right after opening under reduced motion, and gave the dialog no accessible name. [observed: a throwaway probe spec, `client/e2e`, Chromium headless shell, m3-svelte 7.3.0, 2026-12-21] The project's sheet scrolls what does not fit inside itself, below a top margin of 4.5rem, which it gives up where it has a field and less than 30rem is on screen (#548), and takes no drag.
- `showModal()` focuses the title, which carries `autofocus`. Held by `client/e2e/screens.spec.ts`, "＋ opens the sheet on the list in view with its title focused, and Esc closes it back to ＋". Whether that raises the keyboard on an iPhone, inside the click handler of a tap on ＋, stays unverified (#336).
- The sheet keeps to the visual viewport (`client/src/lib/view/visible.ts`): on opening and on each `visualViewport` `resize` and `scroll`, it sets its height cap from `visualViewport.height` and lifts its bottom edge by `innerHeight - (offsetTop + height)`, the explainer's pattern above. After a `resize` only, a focused field inside it is scrolled into view (`block: "nearest"`); after a `scroll` it is only moved, so a pan away from the field is not undone. Without `visualViewport` it falls back to the whole window. Held by `client/src/lib/view/visible.test.ts`, with a stubbed `visualViewport`, and by `client/e2e/screens.spec.ts`, "with the visual viewport halved, as the on-screen keyboard does, the sheet stays inside it", at page scale 2, which failed before the sheet followed the visual viewport.
- In a browser built on Chromium the page asks for `interactive-widget=resizes-content` as it starts (`letKeyboardResizePage` in `visible.ts`, called by `client/src/routes/+layout.svelte`), so the keyboard shrinks the page and, by the source, Chrome's error above cannot arise. It is a script, told by `navigator.virtualKeyboard`, and not in `app.html`, because Safari 27.3 reads the key too and has the open bugs named above. Without that API, as in a page served over plain HTTP to another device, the keyboard keeps its default there. Following the visual viewport, as the sheet and the bar do, holds in either mode. Held by `client/src/lib/view/visible.test.ts`, and by `client/e2e/safe-areas.spec.ts`, "the page asks for a keyboard that shrinks the page itself in Chromium only".
- The bar at the foot of an entity's panel (`client/src/lib/view/EntryBar.svelte`) follows it the same way: `position: sticky` at the foot of the panel, which covers the page on a phone, its bottom offset lifted by the same amount, so it sits on the keyboard. Its field grows to 0.3 of `visualViewport.height` at most, and the bar to all of it, within which it scrolls. From 840 px the panel is a pane ending 24 px above the window's foot, so the lifted bar sits that much above the keyboard, still inside the visual viewport. Held by `client/src/lib/view/EntryBar.svelte.test.ts`, with a stubbed `visualViewport`, and by `client/e2e/screens.spec.ts`, "with the visual viewport halved, as the on-screen keyboard does, the panel's bar stays inside it", which fails without it, and at 1280 × 800 by "… the pane's bar stays inside it".
- It leaves out the explainer's cap (`innerHeight - height * scale`), which keeps zoom alone from moving a bar. A modal sheet that follows the visual viewport under zoom too stays on screen top to bottom; across, it keeps to the layout viewport's width, as a keyboard takes only height. Without the cap, page scale 2, the one headless stand-in for a smaller visual viewport, drives the placing in the browser test; with it, page scale 2 would move nothing.
- But for the sheet on one Android phone (Chrome for Android, above), what the browser test cannot show stays [unverified] until the owner's phones and Safari's engine (#336): that the bar at the panel's foot sits on an Android phone's keyboard, that the keyboard on an iPhone and an Android phone fires `visualViewport` `resize` as page scale does, how closely the sheet follows the keyboard's animation, and whether `autofocus` raises the keyboard on iOS.
- `client/src/app.html` sets `width=device-width, initial-scale=1` and, since #296, `viewport-fit=cover` (safe areas: [installing a web app on a phone](web-app-install.md)), and no `interactive-widget`: with the script above, the keyboard resizes only the visual viewport in current iOS Safari and Firefox for Android, and both viewports in Chrome for Android and in Firefox for Android before 132.

## Not covered

- iPad, hardware keyboards, floating and split keyboards, landscape.
- Home Screen web apps beyond the open bugs named; safe areas and `viewport-fit=cover` (#296).
- Android WebView, in-app browsers and Samsung Internet beyond BCD's mirror of Chrome.
- WebKit's path from a tap's synthetic click to `m_userIsInteracting`.
