---
type: Reference
title: "Looking at home on iPhone, Android and tablets: platform guidance for a web app"
description: What Apple's Human Interface Guidelines and Material 3 say about type, touch targets, switching between peer lists, navigation, dark mode and tablet layouts; how a web page uses the phone's own typeface; what a Home Screen web app gets on iOS; and how m3-svelte, Konsta UI and Framework7 meet a mix of iPhones and Android phones.
subject_version: "Apple HIG as published 20 December 2026, Material 3 as published 20 December 2026, CSS Fonts 4 Editor's Draft, Safari 26, m3-svelte 7.3.0, konsta 5.6.0, framework7-svelte 9.4.0"
valid_for: "iOS and iPadOS 26, Material 3 (Expressive), m3-svelte 7.x, konsta 5.x, framework7 9.x"
generated:
  by: process:researching-references
  at: 2026-12-20T12:25:00+00:00
stale_after: 2027-06-20T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-20T12:55:00+00:00
status: stable
sources:
  - id: hig-typography
    title: Apple Human Interface Guidelines, Typography
    resource: https://developer.apple.com/design/human-interface-guidelines/typography
    accessed: 2026-12-20
  - id: hig-accessibility
    title: Apple Human Interface Guidelines, Accessibility
    resource: https://developer.apple.com/design/human-interface-guidelines/accessibility
    accessed: 2026-12-20
  - id: hig-buttons
    title: Apple Human Interface Guidelines, Buttons
    resource: https://developer.apple.com/design/human-interface-guidelines/buttons
    accessed: 2026-12-20
  - id: hig-tab-bars
    title: Apple Human Interface Guidelines, Tab bars
    resource: https://developer.apple.com/design/human-interface-guidelines/tab-bars
    accessed: 2026-12-20
  - id: hig-segmented
    title: Apple Human Interface Guidelines, Segmented controls
    resource: https://developer.apple.com/design/human-interface-guidelines/segmented-controls
    accessed: 2026-12-20
  - id: hig-tab-views
    title: Apple Human Interface Guidelines, Tab views
    resource: https://developer.apple.com/design/human-interface-guidelines/tab-views
    accessed: 2026-12-20
  - id: hig-page-controls
    title: Apple Human Interface Guidelines, Page controls
    resource: https://developer.apple.com/design/human-interface-guidelines/page-controls
    accessed: 2026-12-20
  - id: hig-toolbars
    title: Apple Human Interface Guidelines, Toolbars
    resource: https://developer.apple.com/design/human-interface-guidelines/toolbars
    accessed: 2026-12-20
  - id: hig-layout
    title: Apple Human Interface Guidelines, Layout
    resource: https://developer.apple.com/design/human-interface-guidelines/layout
    accessed: 2026-12-20
  - id: hig-split-views
    title: Apple Human Interface Guidelines, Split views
    resource: https://developer.apple.com/design/human-interface-guidelines/split-views
    accessed: 2026-12-20
  - id: hig-sidebars
    title: Apple Human Interface Guidelines, Sidebars
    resource: https://developer.apple.com/design/human-interface-guidelines/sidebars
    accessed: 2026-12-20
  - id: hig-dark
    title: Apple Human Interface Guidelines, Dark Mode
    resource: https://developer.apple.com/design/human-interface-guidelines/dark-mode
    accessed: 2026-12-20
  - id: m3-breakpoints
    title: Material Design 3, Breakpoints
    resource: https://m3.material.io/foundations/layout/breakpoints/overview
    accessed: 2026-12-20
  - id: m3-list-detail
    title: Material Design 3, Canonical layout examples, List-detail
    resource: https://m3.material.io/foundations/layout/canonical-examples/list-detail
    accessed: 2026-12-20
  - id: android-canonical
    title: Android Developers, Canonical layouts
    resource: https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts
    accessed: 2026-12-20
  - id: m3-drawer
    title: Material Design 3, Navigation drawer, overview
    resource: https://m3.material.io/components/navigation-drawer/overview
    accessed: 2026-12-20
  - id: m3-tabs
    title: Material Design 3, Tabs, guidelines
    resource: https://m3.material.io/components/tabs/guidelines
    accessed: 2026-12-20
  - id: m3-tabs-specs
    title: Material Design 3, Tabs, specs
    resource: https://m3.material.io/components/tabs/specs
    accessed: 2026-12-20
  - id: m3-fonts
    title: Material Design 3, Typography, fonts
    resource: https://m3.material.io/styles/typography/fonts
    accessed: 2026-12-20
  - id: m3-type-scale
    title: Material Design 3, Typography, type scale tokens
    resource: https://m3.material.io/styles/typography/type-scale-tokens
    accessed: 2026-12-20
  - id: m3-structure
    title: Material Design 3, Accessibility, designing structure (touch and pointer target sizes)
    resource: https://m3.material.io/foundations/designing/structure
    accessed: 2026-12-20
  - id: m3-develop
    title: Material Design 3, Develop
    resource: https://m3.material.io/develop
    accessed: 2026-12-20
  - id: m3-motion
    title: Material Design 3, Motion, transition patterns
    resource: https://m3.material.io/styles/motion/transitions/transition-patterns
    accessed: 2026-12-20
  - id: m2-cross-platform
    title: Material Design 2, Cross-platform adaptation
    resource: https://m2.material.io/design/platform-guidance/cross-platform-adaptation.html
    accessed: 2026-12-20
  - id: flutter-adaptations
    title: Flutter documentation, Automatic platform adaptations (Flutter 3.50)
    resource: https://docs.flutter.dev/ui/adaptive-responsive/platform-adaptations
    accessed: 2026-12-20
  - id: css-fonts-4
    title: CSS Fonts Module Level 4, Editor's Draft, generic font families
    resource: https://drafts.csswg.org/css-fonts-4/
    accessed: 2026-12-20
  - id: mdn-generic-family
    title: MDN, generic-family (system-ui)
    resource: https://github.com/mdn/content/blob/main/files/en-us/web/css/reference/values/generic-family/index.md
    accessed: 2026-12-20
  - id: bcd-font-family
    title: MDN browser-compat-data, css/properties/font-family.json
    resource: https://github.com/mdn/browser-compat-data/blob/main/css/properties/font-family.json
    accessed: 2026-12-20
  - id: chromium-android-font
    title: Chromium source, font_cache_android.cc, DefaultFontFamily()
    resource: https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/platform/fonts/android/font_cache_android.cc
    accessed: 2026-12-20
  - id: webkit-system-font
    title: WebKit blog, Using the System Font in Web Content (2015)
    resource: https://webkit.org/blog/3709/using-the-system-font-in-web-content/
    accessed: 2026-12-20
  - id: webkit-keywords
    title: WebKit source, CSSValueKeywords.in
    resource: https://github.com/WebKit/WebKit/blob/main/Source/WebCore/css/CSSValueKeywords.in
    accessed: 2026-12-20
  - id: apple-sf-licence
    title: Apple, Fonts for Apple platforms, licence agreement for the San Francisco font
    resource: https://developer.apple.com/fonts/
    accessed: 2026-12-20
  - id: app-review
    title: Apple, App Store Review Guidelines, 2.5.6
    resource: https://developer.apple.com/app-store/review/guidelines/
    accessed: 2026-12-20
  - id: apple-alt-engines
    title: Apple, Using alternative browser engines in the European Union
    resource: https://developer.apple.com/support/alternative-browser-engines/
    accessed: 2026-12-20
  - id: webkit-safari-26
    title: WebKit blog, WebKit features in Safari 26.0
    resource: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
    accessed: 2026-12-20
  - id: webkit-iphone-x
    title: WebKit blog, Designing Websites for iPhone X
    resource: https://webkit.org/blog/7929/designing-websites-for-iphone-x/
    accessed: 2026-12-20
  - id: webdev-app-design
    title: web.dev, Learn PWA, App design
    resource: https://web.dev/learn/pwa/app-design
    accessed: 2026-12-20
  - id: html-meta
    title: HTML Living Standard, 4.2.5 The meta element
    resource: https://html.spec.whatwg.org/multipage/semantics.html
    accessed: 2026-12-20
  - id: safari-15-notes
    title: Safari 15 release notes
    resource: https://developer.apple.com/documentation/safari-release-notes/safari-15-release-notes
    accessed: 2026-12-20
  - id: bcd-theme-color
    title: MDN browser-compat-data, html.elements.meta.name.theme-color
    resource: https://github.com/mdn/browser-compat-data/blob/main/html/elements/meta.json
    accessed: 2026-12-20
  - id: m3s-pkg
    title: m3-svelte 7.3.0 as published (package/nav/Tabs.svelte, VariableTabs.svelte, NavCMLX.svelte, etc/styles.css, llms/components)
    resource: https://registry.npmjs.org/m3-svelte/-/m3-svelte-7.3.0.tgz
    accessed: 2026-12-20
  - id: konsta-docs
    title: Konsta UI for Svelte, documentation (installation, KonstaProvider, theme variants, fonts)
    resource: https://konstaui.com/svelte/installation
    accessed: 2026-12-20
  - id: konsta-pkg
    title: konsta 5.6.0 as published
    resource: https://registry.npmjs.org/konsta/-/konsta-5.6.0.tgz
    accessed: 2026-12-20
  - id: f7-docs
    title: Framework7 documentation, App parameters, Color themes, Svelte installation
    resource: https://framework7.io/docs/app
    accessed: 2026-12-20
  - id: f7-pkg
    title: framework7 9.4.0 and framework7-svelte 9.4.0 as published
    resource: https://registry.npmjs.org/framework7/-/framework7-9.4.0.tgz
    accessed: 2026-12-20
---

# Looking at home on iPhone, Android and tablets

The owner asked that the notebook feel at home on a mix of iPhones and
Android phones, and on tablets, or at least not look out of place
([#309](https://github.com/pvliesdonk/rpg-tracker/issues/309)). This page
records what each platform's own guidelines ask, how a web page uses the
phone's typeface, what an installed web app gets on iOS, and how the
Svelte libraries that render a platform's look behave. It judges nothing;
the design page for #309 does.

## Scope

- Covers: type, text sizes, touch targets, switching between peer lists,
  navigation and back, dark mode, tablet layouts, the system typeface on
  the web, the browser engine on iOS, Home Screen web apps and their theme
  colour, and m3-svelte, Konsta UI and Framework7 against those.
- Does not cover: how any of it looks rendered (nothing was rendered for
  this page), motion beyond one line, icons, Android's own Home Screen
  install criteria (#296 owes that page), and the HIG's diagrams.
- Depended on by: the design page that answers #309 under
  `docs/superpowers/specs/`, and the tablet layout from 840 px in
  `client/src/lib/view/MainAndPanel.svelte` with the panel
  without Back beside the list (#341; [The look](../look.md), On a
  tablet).

The HIG was read through the JSON variant of each page
(`https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`);
m3.material.io was read in a browser, since it renders only with script.
Claims marked `[observed: package]` come from a package as published to
npm, unpacked and read without installing or running it.

## Claims

### Apple: type and sizes

- SF Pro is the system font on iOS and iPadOS. [source: hig-typography]
  (Platform considerations, iOS, iPadOS)
- The recommended default text size is 17 pt and the recommended minimum
  11 pt, for custom and system fonts alike. [source: hig-typography]
  (Ensuring legibility)
- An app's layout must adapt to every Dynamic Type size, the accessibility
  sizes included, and text should ideally be able to grow to at least
  200 percent. [source: hig-typography] (Supporting Dynamic Type)
  [source: hig-accessibility] (Vision)
- A control is 44 × 44 pt by default and never smaller than 28 × 28 pt; "a
  button needs a hit region of at least 44x44 pt". [source: hig-accessibility]
  (Mobility) [source: hig-buttons] (Best practices)

### Apple: switching between lists, navigation and back

- A tab bar moves between the top-level sections of an app; on iPhone it
  floats at the bottom of the screen, on iPad it sits near the top and can
  turn into a sidebar. The page gives no general limit on tabs; it asks to
  avoid an overflow "More" tab, and for a bar people customise it suggests
  a default of five or fewer. [source: hig-tab-bars]
- "Consider a segmented control to switch between closely related
  subviews"; for completely separate sections use a tab bar; about five
  segments at most on iPhone. [source: hig-segmented] (Platform
  considerations, iOS, iPadOS; Best practices)
- The HIG has no strip of tabs along the top that swipes between pages:
  tab views are "Not supported in iOS, iPadOS, tvOS, or visionOS", with a
  segmented control suggested instead. [source: hig-tab-views] The page
  control shows the position in a flat, ordered list of pages, and "Page
  controls don't represent hierarchical or nonsequential page
  relationships". [source: hig-page-controls]
- The navigation bar's guidance now lives on the Toolbars page (change log,
  9 June 2025). Back and Close use the standard symbols with no text label;
  a title stays under 15 characters and is not the app's name; on iPhone a
  large title shrinks to a standard one as the content scrolls.
  [source: hig-toolbars]

### Apple: iPad and dark mode

- Layout follows size classes, "not device type or orientation"; a larger
  space may switch a tab bar to a sidebar, but the app's functions must not
  change with the space. [source: hig-layout] (Size classes)
- A split view, list beside detail, belongs to a regular-width
  environment, not to an iPhone in portrait; iPad windows resize, so it
  must work at every width, and the selection stays highlighted in each
  pane that leads to the detail. [source: hig-split-views]
- "Consider using a tab bar first" before a sidebar, and do not hide a
  sidebar by default. [source: hig-sidebars]
- "Avoid offering an app-specific appearance setting": an app follows the
  system's light or dark setting, looks right in both, and uses colours
  that adapt rather than fixed values; contrast is at least 4.5:1, ideally
  7:1 for small text in custom colours. In dark mode, surfaces that come
  forward are lighter. [source: hig-dark]

### Material 3: sizes, type and tabs

- Material 3 says to "consider making touch targets at least 48 x 48dp"
  for most platforms, adds "iOS recommends 44 x 44dp targets", and suggests
  at least 44 × 44 dp for a pointer. [source: m3-structure] (Touch and pointer target sizes)
- Roboto is "the default typeface for Android, and is used in the M3
  typescale"; the type scale's key base size is 14; replacing Roboto is
  endorsed ("Consider replacing Roboto with different typefaces"). When one
  style is restyled, its line height and letter spacing change rather than
  its size ("Avoid changing the type size"); the scale itself may gain or
  lose styles "for different devices".
  [source: m3-fonts] [source: m3-type-scale]
- Material 3 says nothing explicit about using the platform's own typeface.
  [source: m3-fonts] [source: m3-type-scale] Material Web's typography
  documentation shows `--md-ref-typeface-plain: system-ui` as an example.
  [unverified] Read by the research agent in the material-web repository's
  `docs/theming/typography.md`; not re-read for this page.
- Primary tabs sit at the top of the content under the app bar; scrollable
  tabs are for a set that does not fit and are "best used for browsing on
  touch interfaces"; on a compact screen, "Avoid using more than four tabs
  at once". [source: m3-tabs]
- Fixed tabs may be changed by a swipe in the content area, and a screen
  with tabs should not put swipeable items in its content. [source: m3-tabs]
- A tab with a text label is 47 dp high, the divider included.
  [source: m3-tabs-specs] Material Web's tokens say 48 px. [unverified]
  Read by the research agent in material-web's
  `_md-comp-primary-navigation-tab.scss`; not re-read for this page.

### Material 3: tablets

- Material 3 names five widths ("previously window size class"): compact
  under 600 dp, medium 600 to 839, expanded 840 to 1199, large 1200 to
  1599, extra-large from 1600; "These apply to Android and web".
  [source: m3-breakpoints]
- List-detail shows one pane on a compact screen, one (recommended) or two
  on a medium one, and two from expanded up; a back button appears in the
  detail only when one pane shows. [source: m3-list-detail]
  [source: android-canonical]
- The navigation that goes with each width is a navigation bar on compact
  and medium screens and a navigation rail from expanded up, though the
  breakpoints page's own two tables disagree on medium. The navigation
  drawer "is no longer recommended". [source: m3-breakpoints]
  [source: m3-drawer]

### Material 3 and iOS

- Material 3 has no page on adapting an app to iOS. Its develop page
  covers Compose, Android Views, Flutter ("the best Material support for
  multi-platform app development") and the web, and says Android Views and
  the web libraries are in maintenance mode. Its transition-patterns page
  describes iOS's default motion beside Android's for several patterns
  ("iOS uses a parallax effect"). [source: m3-develop] [source: m3-motion]
- Material 2 had one: "it's recommended to adapt to platform-specific
  conventions. In areas where design differences are minimally disruptive,
  adapting to the platform is optional", with title alignment, back and
  overflow icons, switches, alerts, edge-swipe back and San Francisco as
  iOS's default typeface among its examples. [source: m2-cross-platform]
- Flutter's documentation lists what differs between the two platforms:
  back by system button on Android and by edge swipe on iOS, scroll
  physics, icons, text selection, and typography ("Android uses the Roboto
  font. iOS uses the San Francisco font."); for app bars it recommends
  adapting the styling only "so long as it's cohesive with the rest of
  your application".
  [source: flutter-adaptations]

### The system typeface on the web

- `system-ui` renders "with the default user interface font" so that web
  content can "integrate with the look and feel of the native OS".
  [source: css-fonts-4] It works from Chrome 56 on Android and Safari 11 on
  iOS; `-apple-system` is Safari's older alias; `ui-sans-serif` works in
  Safari only. [source: bcd-font-family]
- MDN warns that `system-ui` "is intended to make UI elements look like
  native apps, and not for typesetting large paragraphs of text".
  [source: mdn-generic-family]
- On iOS the system font is San Francisco. [source: webkit-system-font] On
  Android, Chrome's default family is "'sans-serif' if exists, or the first
  entry in fonts.xml" (a comment in `DefaultFontFamily()`).
  [source: chromium-android-font] Which face that is on stock Android and on
  the phones of each maker is in [the typeface a phone shows a web page
  in](phone-typefaces.md): Roboto on nearly all that were read.
- WebKit's `font: -apple-system-body` and its siblings follow the iOS
  text-size setting; they were documented in 2015 and are still in WebKit's
  source for Apple platforms. [source: webkit-system-font]
  [source: webkit-keywords] [unverified] Whether they still follow the
  setting in Safari 26: a test on a phone would settle it.
- Apple's licence for San Francisco allows only mock-ups and forbids
  embedding it in any product or website content. [source: apple-sf-licence]
  A page that names `system-ui` ships no font file; whether the licence
  speaks to that at all, Apple does not say. [unverified]

### The browser engine and Home Screen web apps on iOS

- Every browser on iOS uses WebKit, except under the entitlement Apple
  grants in the EU (iOS 17.4 or iPadOS 18 and later) and in Japan.
  [source: app-review] (2.5.6) [source: apple-alt-engines]
- Since iOS and iPadOS 26, "every website added to the Home Screen opens as
  a web app" by default; a manifest's icons are used when given.
  [source: webkit-safari-26]
- A page that draws under the notch and the home indicator sets
  `viewport-fit=cover` and pads with `env(safe-area-inset-*)`.
  [source: webkit-iphone-x] [source: webdev-app-design]
- `theme-color` is the only meta name whose `media` attribute counts, so
  a light and a dark value can be given; Safari has supported both since
  15. [source: html-meta] [source: safari-15-notes] From Safari 26 the
  colour may be used only by installed web apps; Apple has not said so.
  [source: bcd-theme-color]

### m3-svelte

- Its `Tabs` and `VariableTabs` are a row of labels 3rem (48 px) high
  built on radio inputs (4rem when a tab has an icon); neither moves the
  content, so a swipe between lists is the application's own.
  `VariableTabs` scrolls sideways.
  [observed: package, `package/nav/Tabs.svelte`, `VariableTabs.svelte`]
- `Tabs` draws its indicator only for the first five tabs (its rules stop
  at `nth-of-type(-n + 5)`); a sixth list would have no indicator.
  `VariableTabs` places its labels and indicator by grid column for the
  first five only. [observed: package, `package/nav/Tabs.svelte`,
  `VariableTabs.svelte`] Run with twelve tabs, a tab after the fifth stands
  in its place, right after the one before it, since the grid places it by
  itself; with such a tab chosen, the indicator stands behind the last tab,
  which makes the row 48 px wider. An indicator that is given a column after
  the fifth in the tabs' own grid row moves the tabs from there on aside.
  [observed: the notebook's main screen, m3-svelte 7.3.0, Chromium 161 and
  Playwright's WebKit, 2026-12-31] The application gives the indicator its
  column ([The look](../look.md), Main screen).
- `VariableTabs` does not scroll the chosen tab into sight, and its radio
  inputs all stand at the start of the row, so `focus()` on any of them
  scrolls the row back to its start, which `focus({ preventScroll: true })`
  does not. A tap on a tab that was scrolled to ends with the row at its
  start. [observed: the same runs] With `position: fixed` on the radio inputs,
  neither a tap nor an arrow key scrolls the row, and focus does not scroll
  the page to the row either when that is below the window. With
  `position: sticky` at the start of what shows, focus does scroll the page,
  but in WebKit a smooth scroll of the row that began with the focus did not
  arrive. [observed: `client/e2e/tabs.spec.ts`, run with each rule in turn,
  Chromium 161 and Playwright's WebKit, 2026-12-31] The application uses the first
  ([The look](../look.md), Main screen).
- `VariableTabs` moves its indicator with the Web Animations API from
  script, 350 ms; a stylesheet rule that stops transitions under reduced
  motion does not reach it. [observed: package,
  `package/nav/VariableTabs.svelte`] Run under reduced motion in
  Chromium, the animation was still running right after a tab was chosen;
  finishing it from the application held the floor's motion check.
  [observed: `client/e2e/screens.spec.ts`, the reduced-motion test, which
  failed without `src/lib/view/still.ts`, Chromium, 2026-12-21]
- Its `oninput` on each radio is a Svelte event attribute, which Svelte 5
  delegates to the document's root, so a listener for `input` on an
  ancestor runs before it; the `change` that follows runs after it.
  [observed: the same test, which still failed with the listener on
  `input`, Chromium, 2026-12-21]
- Its font is the custom property `--m3-font`, by default `"Google Sans
  Flex", "Google Sans Flex Variable", Roboto, system-ui`, so the
  application can set it to the system's typeface.
  [observed: package, `package/etc/styles.css`]
- It ships `NavCMLX`, navigation that switches between a bar and a rail by
  width (`variant="auto"`; the rail from 840 px, Material 3's expanded).
  A `StandardSideSheet.svelte` is in the package but not exported, so an
  application cannot import it. [observed: package,
  `llms/components/nav-for-c-m-l-x.md`, `package/index.js`]
- Its `Switch` is a checkbox with `role="switch"` that measures 3.25 by
  2rem (52 by 32 px), and its source says that it must be wrapped in a
  `<label>`: what shows under a pointer, a circle of 3rem, lies over the
  checkbox and takes the tap. [observed: package,
  `package/forms/Switch.svelte`; read, not run]
- It turns by a drag as well. It notes where a pointer goes down on it and,
  at the next `pointerup` anywhere in the window, turns when that is more
  than 16 px aside. It has no handler for `pointercancel`, so a touch that
  becomes a scroll leaves the note, and by the source a later tap elsewhere
  can turn it. [observed: the same file; read, not run]
- It puts its own `onkeydown`, by which Enter and the arrow keys turn it,
  after what its caller passes, so a caller can hold it still only with
  `disabled`, which takes the focus from it. [observed: the same file;
  read, not run] The application has a button with `role="switch"` instead
  ([The look](../look.md), Adding a list).

### Libraries that render an iOS look on iPhones

- Konsta UI (`konsta` 5.6.0, 27 November 2026, MIT, one npm maintainer)
  has an iOS and a Material theme for Svelte 5, needs Tailwind 4, and is
  given its theme by a prop; nothing in it detects the device.
  [source: konsta-docs] [observed: package, `svelte/shared/KonstaProvider.svelte`]
- Konsta's dark theme follows a `.dark` class that nothing in it sets, not
  the device's setting. Its documentation tells a web app to load Roboto
  from Google Fonts for the Material theme. [observed: package,
  `styles/base.css`] [source: konsta-docs]
- Framework7 (`framework7` and `framework7-svelte` 9.4.0, 27 November
  2026, MIT, the same maintainer) needs no Tailwind, supports Svelte 5
  runes, picks iOS from the user agent with `theme: 'auto'`, and follows
  the device's dark setting only with `darkMode: 'auto'`, by a script that
  sets a class. On iPadOS, whose browser sends a Mac user agent, it
  recognises an iPad only by a fixed list of twelve screen sizes, so an
  unlisted iPad gets the Material theme. It brings its own router and app
  root. [source: f7-docs]
  [observed: package, `components/app/app-class.js`]

## Where this project departs from the subject

None yet; the design page for #309 will say what it takes and what it
leaves.

## Not covered

- How any of the three libraries looks or measures rendered on an iPhone:
  every trial so far ran in Chromium, and an iPhone runs WebKit.
- The HIG's iPad guidance for a web app in Safari's split view or Stage
  Manager windows.
- Android's install criteria and icon masks (owed to #296).
