# The notebook's look (#309)

Status: agent-authored, 20 December 2026, from the owner's answers in the design discussion that researched it. The owner's words are quoted where they decided something; every other line is the agent's, and a line that is the agent's own call says so. Issue: [#309](https://github.com/pvliesdonk/rpg-tracker/issues/309), milestone [A look of its own](https://github.com/pvliesdonk/rpg-tracker/milestone/14). The owner approved it on 20 December 2026 ("Go ahead"); the choice of design system is decision [0008](../../decisions/0008-material-look.md). Once built, what it describes moves to `docs/design/`.

It replaces the "current direction" in section 9 of the product spec. That direction, and `prototype/index.html`, were an agent's first mock-up and were not an input here: the owner, 20 December 2026: "That is not a decision not a proper design".

## 1. How to read this page

- **Words.** The [ontology](../../design/ontology.md)'s: notebook, campaign, list, entity, journal, entry, session, member. The screens keep the names the [capture flow](2026-12-20-capture-flow.md) gave them: the main screen, the sheet, the panel, the session sheet.
- **Evidence.** Two reference pages hold what the outside world does: [looking at home on iPhone, Android and tablets](../../design/reference/cross-platform-look.md) and [design systems a Svelte 5 client can build on](../../design/reference/design-systems-for-svelte.md). This page cites them and does not repeat them.
- **The samples.** A Claude Design canvas, private to the owner: <https://claude.ai/artifact/6DyRJLtqfHg4S7BriUrD82>. It holds the main screen, the sheet and the panel at 412 × 915 px in light and dark, the tablet layout at 1280 × 800 in both, the panel in the two accents not chosen, and the icon candidates, with the chosen one marked. Its colours are the values in section 6. It is a sample to react to, not a pixel specification: where this page is silent, the build follows m3-svelte's and Material's defaults, and the canvas does not bind it (agent's call; the owner called it "a good start").

## 2. What the owner decided

| Question | The owner's answer |
|---|---|
| What the look should do | "I want a clean look, that integrated well the system. I don't like how some DND apps have a completely skinned look. I don't like heavy graphics or vision unreadable fonts" |
| What opening the app shows | "Probably just the quest list, because they immediately went to know specific information": the first list |
| Which phones | "We use a mix. And I'd like something that feels at home on both, or at least not completely out of place." And tablets |
| The approach | One Material 3 look on every device (section 4): "We go for the first." |
| The lists | "I think i'd like to see the lists as tabs" (comment 5 on #309) |
| Colour | "One accent color with mentioned shown in it" |
| The accent | "I like the copper accent best. The overall design looks fine, this is a good start" |
| The base | m3-svelte: "I urge towards using m3 after all" (comment 3 on #309) |
| The acceptance's "one file" | Not a constraint: "a hard limit on 'one file' has no basis". The point is separation: "we should be able to create a second UI, or just change the widgets/layout without touching on domain logic" (section 10) |
| Later interfaces | "we eventually want a native app and an MCP interface, even though both are not on the roadmap yet" |
| The name | Whatshisname ([#330](https://github.com/pvliesdonk/rpg-tracker/issues/330)) |
| The icon | The hooded stranger, close up (section 12) |

"A good start" approves the direction. The capture screens themselves are designed in Capture at the table ([#3](https://github.com/pvliesdonk/rpg-tracker/issues/3)), which may change their details.

## 3. Goals, non-goals and anti-goals

- **Goal: it belongs on the phone it runs on.** The phone's own typeface, its light or dark setting, its touch sizes, and nothing that fights the platform.
- **Goal: the group's writing is the character.** Titles, summaries and entries carry the notebook; the frame around them stays quiet.
- **Goal: one look to build and check.** Every screen is built and checked against the quality floor once, not once per platform.
- **Non-goal: a platform-native look on each platform.** An iPhone gets the same Material 3 look as an Android phone, set to be "not completely out of place" there.
- **Anti-goal: a skin.** No parchment, textures, decorative or hard-to-read type, illustrations or fantasy chrome. A look that works but reads as a game skin has failed.

## 4. Approaches

Three were put to the owner, after the platforms' own guidance had been read:

1. **One Material 3 look, set to fit in on both** (chosen). m3-svelte, the phone's own typeface, one calm accent and 48 px targets. On an iPhone it reads as a Material app does there: not Apple's look, and not out of place. One look to check.
2. **An iPhone look on iPhones and Material on Android.** Framework7 is the only Svelte library that picks the look by itself, and it brings its own router and app root beside SvelteKit; Konsta UI needs Tailwind and detects neither the device nor its dark setting (reference page, "Libraries that render an iOS look"). Every screen would be checked twice.
3. **A neutral look of the project's own.** A design system from scratch, which the owner ruled out on 20 December ("we don't want to work on a design system from scratch").

The second trades a native feel on iPhones for a second look and a second routing system; the first keeps the owner's lean towards m3-svelte and keeps the work single.

## 5. The base: m3-svelte

- **Version:** m3-svelte 7.x, Material 3 as Svelte 5 components (reference page on design systems). It requires `vite-plugin-functions-mixins` and `build: { cssTarget: "esnext" }` in Vite.
- **Taken as it comes:** components, type scale, shapes, elevation and motion. Type sizes and the spacing inside a component stay Material's.
- **Set by the project's own stylesheet**, each measured in the trial recorded on the design-systems page:
  - `--m3-density` returns its size plus 0.25rem, so buttons are 44 px and text fields 60 px.
  - Chips are raised to 44 px by one rule on the chips' buttons, which reaches into the library's markup and can break on an update.
  - Under `prefers-reduced-motion: reduce`, one rule stops every transition and animation.
- **Two limits found in its source** (reference page on looking at home, "m3-svelte"):
  - `Tabs` and `VariableTabs` draw the selected tab's indicator for the first five tabs only. The campaign starts with five lists (capture flow, section 6); a sixth needs a fix in or around the library.
  - `VariableTabs` moves its indicator by script (Web Animations), which the reduced-motion rule does not reach.
- **Its `StandardSideSheet` is not exported**, so the tablet layout's panes are the project's own markup.

## 6. Colour

- **One accent: copper.** The theme is generated from the seed `#A0522D` by Material Color Utilities 0.4.0, scheme tonal spot, contrast level 0. The neutrals carry a faint warmth from it.
- **No colour per list.** The owner chose one accent. Every mention shows in it, as a tinted link (`primary-container` behind `on-primary-container`). The spec's per-list colours, and its storing of list colours as token keys, are not adopted. If the group later wants them, colours generated from the accent can be added beside it; the owner was told that Material's tool spaces any number of them evenly at one tone.
- **The roles the samples use**, light and dark:

| Property | Light | Dark | Used for |
|---|---|---|---|
| `--m3c-primary` | `#8e4d2f` | `#ffb596` | Selected tab, its indicator, text buttons, Add and send |
| `--m3c-on-primary` | `#ffffff` | `#542106` | Text and icon on primary |
| `--m3c-primary-container` | `#ffdbcd` | `#71361a` | The ＋ button; a mention’s tint |
| `--m3c-on-primary-container` | `#71361a` | `#ffdbcd` | Icon on the ＋ button; a mention’s text |
| `--m3c-secondary-container` | `#ffdbcd` | `#5d4034` | The session button; the just-added row; the selected row on a tablet |
| `--m3c-on-secondary-container` | `#5d4034` | `#ffdbcd` | Text on those |
| `--m3c-surface` | `#fff8f6` | `#1a110e` | The ground |
| `--m3c-surface-container-low` | `#fff1ec` | `#231a16` | The sheet; the entity pane on a tablet |
| `--m3c-surface-container` | `#fceae4` | `#271e1a` | The bar that adds to an entry |
| `--m3c-surface-container-highest` | `#f1dfd8` | `#3d322e` | Text fields; the tab row’s divider |
| `--m3c-on-surface` | `#231a16` | `#f1dfd8` | Text |
| `--m3c-on-surface-variant` | `#53443e` | `#d8c2ba` | Summaries, labels, secondary text, icons |
| `--m3c-outline-variant` | `#d8c2ba` | `#53443e` | Dividers |

- **Contrast:** every text pair drawn on the canvas measures at least 5.8:1 in both themes (WCAG relative luminance, computed from the values above); AA asks 4.5:1.
- **The other two accents** on the canvas, blue `#3D5A98` and teal `#1F7A6D`, were candidates and are not kept.

## 7. Type

- **The phone's own typeface:** `--m3-font: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`. On an iPhone that is San Francisco; on Android it is the phone's default sans-serif, which is the maker's choice (reference page on looking at home, "The system typeface on the web").
- **No font files.** The image ships none, nothing is fetched from another host, and no font licence applies to the image. San Francisco could not be shipped anyway: Apple's licence forbids embedding it.
- **Sizes are Material's type scale.** Typed text is 16 px (Material's body large), which keeps iOS from zooming into a field.
- **Agent's call, open to the owner:** entries are paragraphs, and MDN says `system-ui` "is intended to make UI elements look like native apps, and not for typesetting large paragraphs of text". The samples use it for entries too; if a platform's interface face reads poorly in an entry, entries can take `sans-serif` instead.

## 8. The theme

The look lives in the client's theme: stylesheets, with no count of files.

- **Colours:** every `--m3c-*` property on `:root` as a `light-dark()` pair, generated from the seed by a script kept in the repository, so a new accent is one regenerated stylesheet. The generator is the authority: if m3-svelte's own generator, built on a fork of Material Color Utilities, gives values other than section 6's table, the table is regenerated and the contrast checks run on what ships (agent's call).
- **Type:** `--m3-font` (section 7).
- **Size:** the `--m3-density` function (section 5).
- **Shapes, elevation and motion:** m3-svelte's `--m3-shape-*`, `--m3-elevation-*` and durations, at their defaults.
- **The rules of section 5** that raise chips and stop motion.

Light and dark follow the device's setting through `color-scheme: light dark`; the app offers no setting of its own (Apple: "Avoid offering an app-specific appearance setting"). The page's `theme-color` takes a light and a dark value by `media`.

## 9. Layout

### On a phone

- **Opening the app shows the first list.** A fresh start, from the home screen or a new tab, opens the first list, wherever the app was left: every phone at the table starts in the same place. A reload, a return from logging in, and text not yet saved still bring the user back where they were, as the capture flow (section 5) and the client's return after logging in already do (agent's call; the owner asked for the first list on opening).
- **The top bar:** the campaign's name, the session label as a button that opens the session sheet, and a menu at the trailing edge for what the page shows today: who is logged in, logging out and the server's version (agent's call; the canvas does not draw the menu).
- **The lists are tabs** under the top bar: m3-svelte's `VariableTabs`, scrolling sideways. Material says to avoid more than four tabs at once on a phone and to scroll when they do not fit; five lists scroll. Swiping the list itself to the next tab is the project's own code (the capture flow asks for it).
- **A row:** the title, the summary on one line, and the latest session at the trailing edge.
- **＋** is Material's floating button at the bottom trailing corner. It opens **the sheet** as a modal bottom sheet over the list.
- **The panel** opens full screen: back at the leading edge, edit and more at the trailing edge; the list's name, the title, the summary, then the journal's entries in session order, each with its session and who wrote it (and Correct, until [#929](https://github.com/pvliesdonk/whatshisname/issues/929) had edit ask what to change); the field that adds to tonight's entry stays at the bottom.

### On a tablet

- **From 840 px wide** (Material's expanded width) the list and the panel stand side by side: the list at a fixed 412 px, the panel taking the rest, the selected row highlighted. Below 840 px, one at a time, as on a phone. Both platforms ask for this (reference page, "Apple: iPad and dark mode" and "Material 3: tablets").
- **No navigation rail:** the lists are the only top-level choice, and they stay as tabs over the list pane.

### On an iPhone

One look, with the platform's own back gesture and safe areas respected (`viewport-fit=cover` and `env(safe-area-inset-*)`). Every browser on an iPhone uses Safari's engine (reference page, "The browser engine"), and every trial so far ran in Chromium.

## 10. What the look may change without touching anything else

The owner's point behind the acceptance's "one file" was separation, not a file count: "we should be able to create a second UI, or just change the widgets/layout without touching on domain logic." So the milestone's acceptance ends, from this pull request on:

> …and its look, from colours and type to widgets and screen layout, can be changed, or a second interface built beside it, without touching domain logic or data.

- **What already holds it:** the roadmap's constraints that domain rules stay out of framework code on both sides (checked by `make boundary`) and that visual values come from design tokens, never from literals in components.
- **How it is judged:** by those checks and the one section 11 adds, and in review. The owner, asked whether that suffices or a layer between the server and the screens with a check of its own is wanted: "Review is enough" (20 December 2026). Earlier: "I do not mean to dogmatically adopt MVC as a rule". So this page asks for no new layer. The boundary checks keep the domain module free of the framework, not the framework free of rules: a domain rule written into a component or a route is a defect that review catches.
- **What the later interfaces add:** a native app or an MCP server cannot reuse the web client's TypeScript. A rule every interface needs therefore belongs behind the server's API. Today the client's domain module holds one rule, the purse totals. The roadmap records this as a consequence to check when a rule lands in the client; this page decides nothing about it.

"One file" came from the product spec's section 9 ("All visual values ... live in one design-token file"), written by an agent from the owner's wish to "restyle the interface without worrying about the data model or the domain logic", and entered the acceptance when the roadmap was revisited on 19 December (#312).

## 11. The quality floor, and how each part is checked

| Part of the floor | What the existing browser test does | The check proposed |
|---|---|---|
| Touch targets | axe's `target-size` rule, whose minimum is 24 px | A browser test at phone width that measures every button, tab, chip, row and field: at least 44 px, 48 px where Material sizes it so |
| 16 px inputs | Nothing | A browser test that reads the computed font size of every field |
| Visible keyboard focus | Nothing | A browser test that tabs to each control and checks that it matches `:focus-visible` and shows an outline |
| Reduced motion | Nothing; Playwright's default is no preference | The same pages under `reducedMotion: 'reduce'`, checking that no element keeps a transition or a CSS animation and that no Web Animation runs |
| AA contrast in both themes | axe in the light scheme only | axe under `colorScheme: 'dark'` as well, and a unit test over the generated theme for every pair section 6 names |
| Separation | The boundary checks | A check that no component or route file names a colour or a font family |
| Safari's engine | None; the browser tests run in Chromium | A WebKit project in `client/playwright.config.ts` running the same checks |

The first five rows are from comment 2 on #309; the last two are this page's.

## 12. Name and icon

- **The name: Whatshisname**, for the NPC nobody remembers, which is the question the notebook answers between sessions. It is 12 characters, short enough for a home-screen label. A quick look found no app by that name and the names free on npm and PyPI; it was not a formal trademark search. Renaming the repository, the package, the command, the image and the settings is [#330](https://github.com/pvliesdonk/rpg-tracker/issues/330).
- **The icon: the hooded stranger, close up.** A white hood and cloak on copper, the face in shadow, a question mark where the face would be. The figure fills the square and keeps the face inside the middle 80% that every phone's crop keeps. Its source as drawn on the canvas:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="#8e4d2f"/>
  <g transform="translate(50 57) scale(1.3) translate(-50 -50)">
    <path d="M50 10 C44 14 33 22 30 38 C28 48 28 56 24 64 C20 72 16 80 14 90 L86 90 C84 80 80 72 76 64 C72 56 72 48 70 38 C67 22 56 14 50 10 Z" fill="#ffffff"/>
    <path d="M50 24 C39 25 32 35 32 48 C32 60 40 70 50 76 C60 70 68 60 68 48 C68 35 61 25 50 24 Z" fill="#ffdbcd"/>
    <path d="M50 30 C42 30 37 38 37 48 C37 58 43 66 50 70 C57 66 63 58 63 48 C63 38 58 30 50 30 Z" fill="#71361a"/>
    <text x="50" y="57" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" font-weight="700" fill="#ffdbcd">?</text>
  </g>
</svg>
```

- **Left to #296:** the 192 px and 512 px files and their maskable form, the iPhone's `apple-touch-icon`, the browser tab's icon, and whether the question mark survives at 32 px or the variant with two eyes takes its place. The question mark is text in the drawing; the built icon draws it as a path, so that it does not depend on the typeface of the machine that renders it.

## 13. What this pull request changes elsewhere

- **The roadmap:** the acceptance of A look of its own as in section 10; its unknown on the look marked answered; the native app and the MCP interface recorded as the owner's eventual direction, off the roadmap; the consequence for rules in the client.
- **The milestone's description on GitHub:** the same acceptance.
- **The product spec's section 9:** left as written, as the plan it was. This page replaces its "current direction", and the spec's restyle requirement is read through section 10.

## 14. Left to the builder, or open

- **Theirs, still open:** whether entries keep `system-ui` (section 7).
- **To the refinement of this milestone (#308):** what the shell shows before Capture at the table brings campaigns, lists and entities (the roadmap's unknown "How much of the app shell can be designed before the capture screens are"), what the quality-floor checks run against meanwhile, and the order of the features: the theme and its generator, the shell, the checks, installing (#296), and the rename (#330).
- **To Capture at the table (#3):** the session sheet, the screens' details, and how the sheet sits above the on-screen keyboard, for which the capture flow owes a reference page.
- **Not settled by any source here:** whether iOS's text-size setting reaches the page. `system-ui` does not follow it; WebKit's `font: -apple-system-body` did in 2015 and is still in WebKit's source, unconfirmed in Safari 26. Apple asks every app to follow it.
- **A sixth list:** m3-svelte's tabs stop at five (section 5).
