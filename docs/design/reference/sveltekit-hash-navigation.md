---
type: Reference
title: "Moving between a screen and an entity's panel in SvelteKit's hash router"
description: What SvelteKit 3.5's hash router does when one page serves several addresses through optional parameters, one or two in a row, what stays when a link leads from one route to another under one layout, what it does with an address that no route has, how goto replaces a history entry, what afterNavigate reports on the first load, how shallow routing compares, and what an address changed from script does.
subject_version: "SvelteKit 3.5.3 (types/index.d.ts and the docs it links, read in client/node_modules and through the Svelte MCP server); Chromium headless shell 161 with Playwright 1.66.1. Two optional parameters in a row, two routes under one layout, goto's reset, and an address that no route has: SvelteKit 3.7.0, in the same Chromium, the last in Playwright's WebKit too"
valid_for: "SvelteKit 3.x with router.type 'hash'"
generated:
  by: process:researching-references
  at: 2026-12-21T11:10:00+00:00
stale_after: 2027-06-21T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-21T11:12:00+00:00
status: stable
sources:
  - id: chromium-intervention
    title: "Chromium, docs/history_manipulation_intervention.md, on main"
    resource: https://chromium.googlesource.com/chromium/src/+/main/docs/history_manipulation_intervention.md
    accessed: 2026-12-25
  - id: webkit-list
    title: "WebKit, Source/WebKit/UIProcess/WebBackForwardList.cpp, at d8e21fca1191"
    resource: https://github.com/WebKit/WebKit/blob/d8e21fca1191/Source/WebKit/UIProcess/WebBackForwardList.cpp
    accessed: 2026-12-25
  - id: kit-advanced-routing
    title: "SvelteKit docs, Advanced routing: Optional parameters"
    resource: https://svelte.dev/docs/kit/advanced-routing#Optional-parameters
    accessed: 2026-12-21
  - id: kit-shallow
    title: "SvelteKit docs, Page state & shallow routing"
    resource: https://svelte.dev/docs/kit/shallow-routing
    accessed: 2026-12-21
  - id: kit-client
    title: "SvelteKit 3.5.3, src/runtime/client/client.js (finish_navigation) and focus.js (reset_focus), read in client/node_modules"
    resource: https://github.com/sveltejs/kit/tree/main/packages/kit/src/runtime/client
    accessed: 2026-12-21
  - id: kit-routing
    title: "SvelteKit 3.7.0, src/utils/routing.js (parse_route_id, exec, resolve_route), read in client/node_modules"
    resource: https://github.com/sveltejs/kit/blob/main/packages/kit/src/utils/routing.js
    accessed: 2026-12-30
  - id: kit-client-3-7
    title: "SvelteKit 3.7.0, src/runtime/client/client.js (navigate, goto, the popstate listener) and focus.js (blur_active_element), read in client/node_modules"
    resource: https://github.com/sveltejs/kit/tree/main/packages/kit/src/runtime/client
    accessed: 2026-12-30
  - id: kit-parse
    title: "SvelteKit 3.7.0, src/runtime/client/parse.js (parse_routes), read in client/node_modules"
    resource: https://github.com/sveltejs/kit/blob/main/packages/kit/src/runtime/client/parse.js
    accessed: 2026-12-30
  - id: kit-errors
    title: "SvelteKit docs, Errors, read through the Svelte MCP server"
    resource: https://svelte.dev/docs/kit/errors
    accessed: 2026-12-30
  - id: kit-types
    title: "SvelteKit 3.5.3, types/index.d.ts: GotoOptions and NavigationType (read in client/node_modules)"
    resource: https://github.com/sveltejs/kit/blob/main/packages/kit/types/index.d.ts
    accessed: 2026-12-21
---

# Moving between a screen and an entity's panel in SvelteKit's hash router

## Scope

A campaign's main screen and an entity's panel are one page at two addresses, `#/<campaign>` and `#/<campaign>/<entity>`, and at two more that give way to them, `#/` and `#/<entity>` (`client/src/routes/[[campaign]]/[[entity]]/+page.svelte`, which shows `client/src/lib/CampaignPage.svelte` at each; what outlasts the page is in the layout above it, `client/src/routes/[[campaign]]/+layout.svelte`, under which the campaign's roster and its setup have routes of their own, `client/src/routes/[[campaign]]/roster/+page.svelte` and `client/src/routes/[[campaign]]/setup/+page.svelte`, as has the screen with every campaign, `client/src/routes/[[campaign]]/campaigns/[[shown]]/+page.svelte`), which `client/src/lib/view/MainAndPanel.svelte` lays out ([The look](../look.md), The panel). This page records what SvelteKit's hash router does with that, as far as the panel depends on it: whether the main screen stays as it was, what a reload and the phone's back gesture do, how Back replaces the panel's place in the history, and what was weighed and not used. How the build serves a hash-routed client is [its own page](sveltekit-spa-served-by-python.md).

## Claims

### One page at two addresses

- A parameter in double brackets is optional: `[[lang]]/home` matches both `home` and `en/home`, and both are one page. [source: kit-advanced-routing] (Optional parameters)
- Under the hash router, a link from `#/probe` to `#/probe/a`, then to `#/probe/b`, and the browser's back twice, kept one instance of the page mounted (`onMount` ran once) and kept its state, while `page.params` followed the address each time. A reload at `#/probe/b` rendered the page with that parameter. [observed: a throwaway route `src/routes/probe/[[x]]/+page.svelte` and a Playwright spec, Chromium at Pixel 7 size, 2026-12-21]
- `afterNavigate` reported `enter` with no `from` for the first load, at `#/probe/a` as at `#/probe`; `link` for a link clicked inside the app; `popstate` for the browser's back. [source: kit-types] (`NavigationType`: `enter` "The app has hydrated/started") [observed: the same probe]
- Setting `location.hash` from script, from `#/sample` to `#/sample/brackwater`, loaded the document again: a value set on `window` before was gone after, and the main screen was back on its first list. A link inside the app does not. [observed: a Playwright spec on the page of a sample campaign, removed since, Chromium, 2026-12-21] So a test reaches the panel by a link or by loading its address, not by assigning the hash.

- An optional parameter at the root, `src/routes/[[entity]]/`, left `#/sample` to the route `sample/[[entity]]`, and opening a row there did not run the page's `load` function again. [observed: `client/e2e/page.spec.ts`, and a spec on the page of a sample campaign at `#/sample`, that page and its spec removed since, Chromium and WebKit, 2026-12-24]

### Two optional parameters in a row

Observed on 30 December 2026 with SvelteKit 3.7.0 in Chromium ("the probe" below): throwaway routes `probe/[[campaign]]/[[entity]]`, `probe/[[campaign]]/roster` and `probe/campaigns`, built and served by Vite's preview.

- `[[campaign]]/[[entity]]` matches no part, one and two. One part is always the first parameter: `#/c` gives `{ campaign: 'c' }`, and `#/c/e` gives both. A parameter that the address lacks is no key of `params`. [source: kit-routing] (`parse_route_id`, `exec`) [observed: the probe] So the router cannot tell `#/<entity>` from `#/<campaign>`: the page has to, and `client/src/lib/address.ts` does, by the campaigns the user is part of.
- `resolve` leaves out an optional parameter it is not given: `{}` gives `#/`, a campaign `#/c`, both `#/c/e`. With the entity alone it gives `#/e`, without an error. [source: kit-routing] (`resolve_route`) [observed: the probe]
- A static part wins over an optional one: `#/c/roster` and `#/campaigns` showed the routes of those names. [observed: the probe]
- A third part matches nothing ([An address that no route has](#an-address-that-no-route-has)). [observed: the probe]
- The page stays the same instance, mounted once, from no part to one and to two, to other values of both, and with the browser's Back and Forward. Its `load` function, which reads no parameter, ran once. A reload gave the same parameters. [observed: the probe]
- In `onNavigate` `location.hash` is the new address already, while the page's `params` are still the old ones. They change after the callbacks have run, both in one update, and an `$effect.pre` that reads them runs once for it, before `afterNavigate`. [source: kit-client-3-7] (`navigate`) [observed: the probe]
- Someone who edits the address in the browser's bar loads the document again. [source: kit-client-3-7] (the `popstate` listener, `location.reload()`) So inside one document an address changes only by a link, `goto`, Back and Forward.

### Two routes under one layout

Observed on 30 December 2026 with SvelteKit 3.7.0 in Chromium, with Vite's development server: throwaway routes `probe/[[campaign]]/[[entity]]`, `probe/[[campaign]]/roster` and `probe/[[campaign]]/throws`, whose page throws, under a layout `probe/[[campaign]]/+layout.svelte` with a `load` function that reads no parameter; and `bare/[[campaign]]/[[entity]]`, whose page has that `load` itself, with no layout of its own.

- **The static part wins with the campaign and without it:** `#/c/roster` and `#/roster` both showed the route `roster`, the second with no parameters. `resolve` gives these addresses, the second when it gets no campaign. `#/roster/c` is the other route, with `roster` for the campaign, and `#/c/roster/x` matched nothing. [observed: the probe]
- **The layout stays, the pages come and go:** from `#/c/e` to `#/c/roster` by a link, back and forward, and on to `#/d/roster`, the layout was mounted once and its `load` ran once. Each step between the two routes took one page away and mounted the other; the step to another campaign on the same route kept that page. [observed: the probe] Held by `client/e2e/roster.spec.ts`, "a text that is typed is there after a look at the roster, in a browser that keeps nothing".
- **The layout's `params`** have the parameters of the route that shows: the entity too at `#/c/e`, and without it at `#/c/roster`. An `$effect.pre` in the layout that reads them ran before the new page was mounted. [observed: the probe]
- **What the layout's `load` returns is in the `data` of each page under it.** [observed: the probe]
- **In the page that comes,** `afterNavigate` runs for the step that led to it, with the route it came from, after its `onMount`; focus given to an element in `onMount` was still there then, after a link as after Back and Forward. `onNavigate` runs in the page that goes and in the layout. [observed: the probe]
- **The layout goes where the error page shows,** as a page without a layout of its own does: at an address that no route has, and when a page under it throws as it renders. After Back from the first, the layout and the page were mounted anew and the `load` ran again, as that of the page without such a layout did; after Back from the page that threw, they were mounted anew with the data there was. [observed: the probe]

### An address that no route has

Observed on 30 December 2026 with SvelteKit 3.7.0 in Chromium and WebKit, on the built client.

- At an address that matches no route SvelteKit shows the root layout with the root `+error.svelte` in it, or with a page of its own, "404" and "Not Found", where the project has none. No route's `load` runs. [source: kit-client-3-7] (`navigate`, `server_fallback`, `load_root_error_page`) [observed: `#/a/b/c`] A slash at the end does not count as a part: `#/a/b/` showed the page of `#/a/b`, and `#/a//` matched nothing. An encoded slash does: the browser's address became `#/a/b/c` for `#/a%2Fb%2Fc`, which matched nothing. [observed: a probe spec]
- The root `+error.svelte` takes the place of a page that failed too: one whose `load` or code could not be loaded, or that threw as it rendered. Its `error` prop has the `status`: 404 for an address without a route, 500 for an exception of any other kind. [source: kit-errors] (Framework errors, Unknown errors, Error boundaries) [source: kit-parse] (`errors: [1, ...]`, which has the root error page guard every route)
- **A route that takes more addresses than it should can give some back:** `[[campaign]]/campaigns/[[shown]]` matches `#/x/campaigns/y`, and its `load`, which throws `error(404)` for that, has the root `+error.svelte` in the root layout show what it shows at `#/a/b/c`. The `load` of the layout in between ran all the same, so the client asked for `/api/me` and `/api/version` there, where at `#/a/b/c` it asked for nothing. `goto` does not reject for it: after logging in again it led back to that page, where the place kept at `#/a/b/c` gave way to the campaign. [observed: the built client with SvelteKit 3.7.0, Chromium and WebKit, 1 January 2027] Held by `client/e2e/one-campaign.spec.ts`, "an address with a third part after the word shows what any address of three parts does, for an admin too, and asks for no campaign".
- `goto` rejects for an address that no route has, and leaves the page as it is. [source: kit-client-3-7] (`resolve_intent`) [observed: the layout's return to the place kept before logging in again] Held by `client/e2e/page.spec.ts`, "an address of three parts says when the login has ended, and logging in again leads to the campaign".
- An address whose percent signs do not decode shows a blank page: SvelteKit throws a `URIError` as it starts, before it shows any layout or error page. It decodes the first address twice, with `decodeURIComponent` and then with `decodeURI`, so `#/%25` and `#/100%25`, which are well formed, go blank as `#/%` and `#/%E0%A4%A` do. [source: kit-client-3-7] (`decode_hash`, `get_url_path`) [observed: a probe spec at these four] No `+error.svelte` can answer that.

### Before a navigation changes the page

- `onNavigate` runs its callbacks right before a client-side navigation changes the page, and never for the first load. [source: kit-types] (`onNavigate`, `OnNavigate`, whose `type` excludes `enter`) So the page can start a read there, and knows of it when it first renders the new address.
- It also runs for a link to the address the page is already at: following a link to an entity whose panel was already open closed the sheet, as the page does in `onNavigate`. [observed: Chromium and WebKit, 2026-12-25] Held by `client/e2e/page.spec.ts`, "the row of the entity whose panel is open beside the list gives the panel focus".
- After those callbacks SvelteKit takes focus from whatever has it, before the page changes, also when the address stays the same. A function that a callback returns runs once the page has changed and focus was reset. [source: kit-client] (`blur_active_element`, `run_on_navigate_callbacks`, `finish_navigation`) Focus given to an open panel in the callback itself was gone after the navigation; given in the returned function it stayed. [observed: the same test, Chromium and WebKit, 2026-12-25]

### Replacing the history entry

- `goto`'s `replace: true` replaces the current history entry instead of adding one; `replaceState` is its deprecated name. Its `reset`, true by default except for a shallow navigation, puts the scroll position back to the top and focus on `<body>` once the navigation completes. [source: kit-types] (`GotoOptions`)
- `goto(url, { replace: true })` left `history.length` as it was, and ran `onNavigate` and `afterNavigate` with the type `goto`. With `reset: false` as well, a field kept the focus it had; without it the focus was on `<body>` afterwards. [source: kit-client-3-7] (`blur_active_element`, which does nothing without `reset`) [observed: the probe of two parameters, above]
- A navigation that starts while another is under way ends that one, whose `goto` resolves all the same. [source: kit-client-3-7] (`navigation_token` in `navigate`) So a step that has to come after a replacement waits for it. Held by `client/e2e/page.spec.ts`, "the front page's address gives way to the campaign's without a step in the history, and Back and Forward follow the addresses" and "the notebook opens on the text typed last, never on the lists first, and Back leads to them".
- Back on a panel opened at its own address left `history.length` as it was and showed the main screen's address. [observed: `client/e2e/screens.spec.ts`] Held by `client/e2e/screens.spec.ts`, "Back on a panel opened at its address shows the main screen, in the panel's place in the history".
- A link to the address the page is already at replaces the current entry rather than add one. [source: kit-client] (the click listener: `replace: options.replace_state ?? !changed`) `afterNavigate` then reports `link`, from the same entity to the same entity, as if a step forward had been made. [observed: Chromium and WebKit, 2026-12-26] So `MainAndPanel.svelte` leaves what it knows of the entry behind the panel as it was, and the page of every campaign how many entries back the notebook is. Held by `client/e2e/page.spec.ts`, "a mention of the entity whose panel is open gives the panel focus, and Back still leads to the lists as they were".

### An entry added without a tap

- Chromium's Back button skips the entries of a document that added one to the history while the user had not touched the page. Any tap or key on the page ends that for all of the document's entries. `history.back()` skips nothing. [source: chromium-intervention] So Back leaves the notebook when it opened by itself on a panel, at an entry of its own after the lists, and nobody touched the page yet; after a tap it leads to the lists.
- WebKit's Back button, on an entry that a script added without the user interacting, goes past the entry the script started from too, unless that is the first one in the tab. [source: webkit-list] (`itemStartingAtIndexSkippingItemsAddedByJSWithoutUserGesture`, `wasCreatedByJSWithoutUserInteraction`) So it too can leave the notebook in place of leading to the lists. Whether a later tap ends that was not read. [unverified]
- Playwright's `goBack` led from such a panel to the lists, without a tap, in Chromium and WebKit. [observed: 2026-12-25] Held by `client/e2e/page.spec.ts`, "the notebook opens on the text typed last, never on the lists first, and Back leads to them". So a test does not show the skipping.

### Focus after a navigation

- Once a navigation has updated the page, SvelteKit resets focus only when it is on `<body>`: to the element with `autofocus` if there is one, and otherwise to `<body>` (or the element the address's fragment names). The `afterNavigate` callbacks run after that. [source: kit-client] (`finish_navigation`, `reset_focus`)
- So an element that takes focus as the page updates keeps it, and a callback in `afterNavigate` can move focus after the reset. A panel that focused itself on mounting kept focus after a link opened it, and a row given focus in `afterNavigate` kept it after the browser's back. [observed: `client/e2e/screens.spec.ts`, Chromium] Held by `client/e2e/page.spec.ts`, "a row opens its entity's panel at an address of its own, which a reload keeps, and Back leads to the lists", and by `client/e2e/screens.spec.ts`, "… on a panel a row opened shows the main screen as it was left, focus on the row".

### Shallow routing, weighed

- `goto(url, { shallow: true, state })` adds a history entry and sets `page.state` without navigating, so a modal closes on the back gesture; the docs recommend it for a modal a user may swipe back from. Without `persistState`, `page.state` is not restored after a reload, and a reload lands on the URL given to `goto`, not on the page shown. [source: kit-shallow]

## Where this project departs from the subject

- The panel is at an address of its own, `#/<campaign>/<entity>`, not in `page.state` with shallow routing. A reload and the return from logging in again keep only the address (the layout keeps `location.hash`), so an entity's identity must be in it; the optional parameters keep the main screen mounted under the panel, which shallow routing was the other way to get. Held by `client/e2e/screens.spec.ts`, "an entity's address shows its panel over the main screen, and a reload keeps it".
- The panel's Back goes back in the history (`history.back()`) when the main screen is the entry behind it: `afterNavigate` reports one step forward from the same route and campaign without an entity, a navigation of type `link`, or of type `popstate` with `delta` 1 (the browser's forward) [source: kit-types] (`AfterNavigate`, `delta`); the main screen is then as it was left, and forward opens the panel again. Otherwise it replaces the panel's entry with the main screen's address (`replace: true`), so Back on a panel the app opened on does not leave the app, as `history.back()` would. After a reload on a panel a row opened, the page cannot tell, and Back replaces: the history then holds the main screen twice. Held by `client/e2e/screens.spec.ts`, "its Back on a panel a row opened shows the main screen as it was left, focus on the row".

## Not covered

Safari's engine (#336); the back gesture on a phone, which a test stands in for with Playwright's `goBack`; the scroll position of the window itself, which the page never scrolls (its lists scroll inside it).
