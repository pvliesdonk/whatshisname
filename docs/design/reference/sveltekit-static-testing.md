---
type: Reference
title: Testing a SvelteKit 3 single-page app built with the static adapter and the hash router
description: What SvelteKit 3.5 documents about testing, how a route's component, layout and load function are tested outside the router, what $app/navigation and $app/state do in jsdom, and what needs the built page in a browser (fallback page, base path, service worker, manifest) rather than a component test.
subject_version: "@sveltejs/kit 3.5.3 (docs and source at tag @sveltejs/kit@3.5.3); @sveltejs/adapter-static 4.0.1; Svelte CLI docs at 88899ec (21 Dec 2026); Svelte 5.63.0; jsdom 31.3.0; Vitest 5.1.2"
valid_for: "SvelteKit 3.x with adapter-static 4.x"
generated:
  by: process:researching-references
  at: 2026-12-22T17:15:00+01:00
stale_after: 2027-06-22T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-22T17:25:16+01:00
status: stable
sources:
  - id: kit-project-structure
    title: "SvelteKit 3.5.3 docs, Project structure (documentation/docs/10-getting-started/30-project-structure.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/10-getting-started/30-project-structure.md
    accessed: 2026-12-22
  - id: kit-integrations
    title: "SvelteKit 3.5.3 docs, Integrations (documentation/docs/60-appendix/20-integrations.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/60-appendix/20-integrations.md
    accessed: 2026-12-22
  - id: kit-server-only
    title: "SvelteKit 3.5.3 docs, Server-only modules (documentation/docs/30-advanced/50-server-only-modules.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/30-advanced/50-server-only-modules.md
    accessed: 2026-12-22
  - id: kit-performance
    title: "SvelteKit 3.5.3 docs, Performance (documentation/docs/40-best-practices/05-performance.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/40-best-practices/05-performance.md
    accessed: 2026-12-22
  - id: kit-routing
    title: "SvelteKit 3.5.3 docs, Routing (documentation/docs/20-core-concepts/10-routing.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/20-core-concepts/10-routing.md
    accessed: 2026-12-22
  - id: kit-load
    title: "SvelteKit 3.5.3 docs, Loading data, Making fetch requests (documentation/docs/20-core-concepts/20-load.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/20-core-concepts/20-load.md
    accessed: 2026-12-22
  - id: kit-building
    title: "SvelteKit 3.5.3 docs, Building your app (documentation/docs/25-build-and-deploy/10-building-your-app.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/25-build-and-deploy/10-building-your-app.md
    accessed: 2026-12-22
  - id: kit-adapter-static
    title: "SvelteKit 3.5.3 docs, Static site generation (documentation/docs/25-build-and-deploy/50-adapter-static.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/25-build-and-deploy/50-adapter-static.md
    accessed: 2026-12-22
  - id: kit-spa
    title: "SvelteKit 3.5.3 docs, Single-page apps (documentation/docs/25-build-and-deploy/55-single-page-apps.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/25-build-and-deploy/55-single-page-apps.md
    accessed: 2026-12-22
  - id: kit-service-workers
    title: "SvelteKit 3.5.3 docs, Service workers (documentation/docs/30-advanced/40-service-workers.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/30-advanced/40-service-workers.md
    accessed: 2026-12-22
  - id: kit-types
    title: "SvelteKit 3.5.3, packages/kit/types/index.d.ts (KitConfig router.type)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/packages/kit/types/index.d.ts
    accessed: 2026-12-22
  - id: kit-state-source
    title: "SvelteKit 3.5.3, packages/kit/src/runtime/app/state/client.svelte.js (the page object before the router starts)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/packages/kit/src/runtime/app/state/client.svelte.js
    accessed: 2026-12-22
  - id: kit-packaging
    title: "SvelteKit 3.5.3 docs, Packaging (documentation/docs/30-advanced/70-packaging.md)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/kit%403.5.3/documentation/docs/30-advanced/70-packaging.md
    accessed: 2026-12-22
  - id: adapter-static-source
    title: "@sveltejs/adapter-static 4.0.1, packages/adapter-static/index.js (adapt)"
    resource: https://github.com/sveltejs/kit/blob/%40sveltejs/adapter-static%404.0.1/packages/adapter-static/index.js
    accessed: 2026-12-22
  - id: cli-vitest
    title: "Svelte CLI docs, Vitest add-on (documentation/docs/30-add-ons/55-vitest.md at 88899ec)"
    resource: https://github.com/sveltejs/cli/blob/88899ecb7f31b97f3bac08c218a2c1892629f836/documentation/docs/30-add-ons/55-vitest.md
    accessed: 2026-12-22
  - id: cli-playwright
    title: "Svelte CLI docs, Playwright add-on (documentation/docs/30-add-ons/30-playwright.md at 88899ec)"
    resource: https://github.com/sveltejs/cli/blob/88899ecb7f31b97f3bac08c218a2c1892629f836/documentation/docs/30-add-ons/30-playwright.md
    accessed: 2026-12-22
  - id: svelte-testing
    title: "Svelte docs, Testing (documentation/docs/07-misc/02-testing.md at svelte@5.63.0)"
    resource: https://github.com/sveltejs/svelte/blob/svelte%405.63.0/documentation/docs/07-misc/02-testing.md
    accessed: 2026-12-22
  - id: jsdom-readme
    title: "jsdom 31.3.0, README (Unimplemented parts of the web platform)"
    resource: https://github.com/jsdom/jsdom/blob/v31.3.0/README.md
    accessed: 2026-12-22
---

# Testing a SvelteKit 3 single-page app built with the static adapter and the hash router

What testing the client's SvelteKit layer rests on: what SvelteKit's documentation says about tests (little: it points to the Svelte CLI's add-ons and to Vitest and Playwright, and Svelte's own testing page is the nearest guidance), how a route's component, its layout and its `load` function are tested without SvelteKit's router, what `$app/navigation` and `$app/state` do in a jsdom test, and what only the built page shows in a browser. How the build, its fallback page, its base path and its cache headers work is in [a SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md), and how the hash router moves between a screen and an entity's panel in [moving between a screen and an entity's panel](sveltekit-hash-navigation.md); this page adds which kind of test shows each. Component tests in general are in [Vitest, Testing Library and Svelte 5 component tests](client-component-tests.md).

## Scope

- Covers: SvelteKit's own testing guidance, testing `+page.svelte`, `+layout.svelte` and universal `load` functions, `$app/navigation` and `$app/state` outside a started app, and which behaviours of a static, hash-routed build need the built page.
- Does not cover: server `load` functions, form actions, `+server` routes and server-side rendering, which the hash router rules out; prerendering, which it disables; a service worker, which the client does not have.
- Depended on by: `client/src/routes/` and its tests (`[[campaign]]/layout.test.ts`, `[[campaign]]/[[entity]]/page*.svelte.test.ts`, `layout.svelte.test.ts`, `error.svelte.test.ts`), `client/e2e/page.spec.ts` and `client/e2e/install.spec.ts`, `client/playwright.config.ts`; the `writing-tests` skill.

## Claims

### What SvelteKit documents about testing

- SvelteKit 3.5.3's documentation has no page on testing. Its mentions are: Vitest's unit tests "will live in the `src` directory with a `.test.js` extension" and Playwright's tests in `tests/` [source: kit-project-structure] § src, tests; `vitest` and `playwright` as add-ons of `npx sv add` [source: kit-integrations]; illegal server-only imports are not detected under test, "as determined by `process.env.TEST === 'true'`", because Vitest does not tell server-only code from public code [source: kit-server-only]; performance is to be measured in preview after a build, since "your site running locally in `dev` mode will exhibit different behaviour than your production app" [source: kit-performance]; and a package's components may take "the current URL or a navigation action as a prop rather than relying directly on `$app/state`, `$app/navigation`, etc.", which "will also make it easier to set up tools for testing, UI demos and so on". [source: kit-packaging] [observed: `grep -rli 'vitest|playwright|unit test|testing'` over `documentation/` of the `@sveltejs/kit@3.5.3` tarball, 22 December 2026, which found only these, a mention of unit tests in a package's `.npmignore`, and two adapter pages' sections on testing a Cloudflare build locally]
- The Svelte CLI's Vitest add-on offers `unit` and `component` test types and a "client/server-aware testing setup"; its Playwright add-on adds a configuration, scripts and "an example e2e test". [source: cli-vitest] [source: cli-playwright]
- No SvelteKit page links to Svelte's testing page; it is the nearest guidance all the same: unit tests, runes, component tests in jsdom with Testing Library, and Playwright against `npm run build && npm run preview`. [source: svelte-testing] Its claims are in the component-test page.

### Routes, layouts and load functions outside the router

- A route's `+page.svelte` receives what its `load` function returns as the `data` prop, and since 2.24 a `params` prop typed from the route's parameters. [source: kit-routing] § +page.svelte So a test can render a route's component with `data` and `params` given as props, as `client/src/routes/layout.svelte.test.ts` renders `+layout.svelte` with `data`, `params` and `children`. [observed: that file, 22 December 2026] A page that takes a context from its layout is rendered in that layout, as `client/tests/support/PageInLayout.svelte` does. [observed: that file, 30 December 2026]
- With `router.type: 'hash'` the route comes from `location.hash`, "SSR and prerendering are disabled", "you can't use server-side rendering (or indeed any server logic)", and links must start with `#/`; "Beyond that, everything works exactly like a normal SvelteKit app." [source: kit-types] (`KitConfig`, `router.type`) With no server logic, only universal `load` functions (`+page.ts`, `+layout.ts`) remain, and the build refuses other page options in them (sveltekit-spa page, Base path).
- A `load` function's `fetch` "behaves identically to the native `fetch` web API" with additions that apply on the server or during hydration of a server-rendered page: credentialed and relative requests on the server, internal requests without HTTP, responses inlined into the HTML and read back. [source: kit-load] § Making fetch requests With server rendering disabled none of those apply, so a test can call `load` as a function and pass a `fetch` of its own; `client/src/routes/[[campaign]]/layout.test.ts` does that, as a small test. [observed: that file]
- Before SvelteKit's client starts, `page` from `$app/state` holds placeholders: `url` `new URL('a:')`, `params` `{}`, `route` `{ id: null }`, `status` -1, `data` `{}`. [source: kit-state-source] (`internal_page`) In a jsdom test it read `page.url` as `a:` and `params` as `{}`. [observed: a throwaway test importing `$app/state`, with the project's Vitest configuration, 22 December 2026] A component that reads the address or parameters from `page` therefore needs a double for it, or takes them as props, as SvelteKit suggests for a package's components (above). [source: kit-packaging]
- `goto` from `$app/navigation`, not mocked, threw in jsdom ("Cannot read properties of undefined (reading 'hash')"): the router it drives was never started. [observed: the same throwaway test, 22 December 2026] This repository replaces the module with `vi.mock('$app/navigation', ...)` in `layout.svelte.test.ts`. [observed: that file]
- jsdom does not implement navigation: "the ability to change the global object, and all other objects, when clicking a link or assigning `location.href` or similar". [source: jsdom-readme] § Unimplemented parts of the web platform So a jsdom test does not show moving between routes. What the hash router does there (one page instance at two addresses, setting `location.hash` from script reloading the document, focus after a navigation) was observed in Playwright and is in the hash-navigation page.

### What needs the built page

- `vite build` first has Vite build "your server code, your browser code, and your service worker (if you have one)", prerendering where asked, and then the adapter tunes the output. [source: kit-building] § intro If the adapter has no `vite preview` of its own, as adapter-static has none, the preview "will run the app in Node, and so is not a perfect reproduction of your deployed app". [source: kit-building] § Preview your app Vite's preview serves SvelteKit's own output, not the adapter's `build/` (sveltekit-spa page, Base path), which is why `client/playwright.config.ts` also starts the server on `client/build` and a proxy that mounts it under `/tracker`. [observed: that file]
- The fallback page is generated from the page template at build time and "will always contain absolute asset paths (i.e. beginning with `/` rather than `.`) regardless of the value of `paths.relative`". [source: kit-spa] § Usage This repository rewrites them after the build (`client/scripts/relative-fallback.ts`), so only a built page served under a prefix shows that the rewrite works; `client/e2e/page.spec.ts` holds it, "the same build works under a path prefix and asks for nothing outside it". [observed: those files]
- `adapter-static` checks by default (`strict`) that every page was prerendered or a `fallback` is set, "to prevent you from accidentally publishing an app where some parts of it are not accessible". [source: kit-adapter-static] § strict Its code throws "Encountered dynamic routes" when the check fails, and skips the check when a `fallback` is set or `router.type` is `'hash'` [source: adapter-static-source] (`adapt`), so this client's build never runs it.
- A service worker is "bundled for production, but not during development", and browsers look for an updated one on a full-page navigation in its scope, not on a client-side one. [source: kit-service-workers] § Manual registration (note); Updating the service worker So only a built page in a browser shows one. The client has no `src/service-worker` file. [observed: `ls client/src`, 22 December 2026]
- The web app manifest and icons are files of the build (`client/static/`, linked from `client/src/app.html`); `client/e2e/install.spec.ts` reads them through the prefix proxy. [observed: those files] What a browser does with them is in [installing a web app on a phone](web-app-install.md).

### Which kind of test shows what

A summary of the claims above and of the component-test page.

| Behaviour | Unit test (Node) | Component test (jsdom) | Built page in a browser |
|---|---|---|---|
| A universal `load` function, given a `fetch` | Yes | | |
| What a route's component renders for given `data` and `params` | | Yes | |
| Reading `page` or calling `goto` | | Only with a double | Yes |
| Moving between routes, history, focus after a navigation | | No: jsdom has no navigation | Yes |
| Layout, focus rings, motion | | No: jsdom has no layout or animations | Yes |
| The fallback page, relative paths, a path prefix | | | Yes, served as the image serves it |
| Manifest, icons, a service worker | | | Yes |

## Disagreements between sources

None found: SvelteKit's documentation points to the Svelte CLI's add-ons, Vitest and Playwright, and does not contradict Svelte's testing page.

## Where this project departs from the subject

- The fallback page is rewritten to relative paths after the build, which SvelteKit does not do itself; the browser tests check the rewritten build served by the server, not `vite preview` alone (sveltekit-spa page, Where this project departs from the subject).
- `$app/navigation` is mocked in component tests rather than the router being started; no SvelteKit document describes doing either. Its only advice, for a package's components, is to take the URL or a navigation action as a prop.

## Not covered

- Starting SvelteKit's client router inside a jsdom or browser-mode Vitest test, which would test navigation below the browser tests; no SvelteKit document describes it, and it was not tried.
- Testing a service worker, since there is none.
- How `vite preview` differs from the server's own serving of `build/` beyond what the sveltekit-spa page records.
