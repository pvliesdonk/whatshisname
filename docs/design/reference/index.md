---
okf_version: "0.3"
---

# External behaviour references

Each page here records how something outside this repository behaves, with
its sources and the date it is due for review. `make references` checks the
frontmatter of every page and of this bundle.

- [Authenticating a browser application's calls to its own API: current best practice](browser-app-oauth-practice.md):
  RFC 10017's backend-for-frontend, token-mediating backend and browser
  client, RFC 9700, the OAuth 2.1 draft, OWASP on sessions, CSRF and token
  storage, cookie prefixes and what a parent-domain cookie does to
  SameSite. Read it before choosing how the client logs in or adding writes.
- [Authelia 4.39: its forward-auth answers, session cookie and OpenID Connect provider](authelia.md):
  which status an unauthenticated request gets, the session cookie and its
  inactivity timer, and the provider's flows, clients, tokens and `sub`.
  Read it before changing the login, the deployment example, or adding OIDC.
- [Authentication building blocks for a FastAPI server](python-web-auth-libraries.md):
  what `fastapi.security` does and does not check, Starlette's
  `SessionMiddleware`, Authlib, PyJWT, joserfc, fastapi-users and others,
  with versions, and how the login is tested without a login service.
  Read it before adding a login mode to the server or changing its tests.
- [Login libraries for a SvelteKit client](sveltekit-auth-libraries.md):
  better-auth, Auth.js, Lucia and oidc-client-ts, and which of them need a
  JavaScript server at runtime. Read it before adding login code to `client/`.
- [Installing a web app on a phone](web-app-install.md): Chrome's install
  criteria, how the manifest and its icons are fetched and with which
  cookies, how `start_url` and `scope` resolve, the maskable safe zone, an
  iPhone's touch icon, and DevTools commands to check it. Read it before
  changing the manifest, its icons or their links.
- [What a browser app sees when its login ends](browser-login-failure-modes.md):
  `fetch`, `EventSource` and `WebSocket` on a refusal or a redirect,
  long-lived connections, home-screen web apps, and the device grant; and
  which events say that a page is shown again. Read it before changing how
  the client reports an expired login, when it reads again, or adding live
  updates.
- [Resuming a server-sent event stream, and FastAPI's built-in support for it](server-sent-events-resume.md):
  the `id` field and `Last-Event-ID`, what a reload keeps, how a server says
  "stop" or "start over", keep-alive comments, and FastAPI's
  `EventSourceResponse`. Read it before building the live-update stream.
- [Commit order and sequence numbers in SQLite, with PostgreSQL for contrast](database-commit-order.md):
  SQLite's single writer and snapshot reads, AUTOINCREMENT across rollbacks
  and restores, `data_version`, Python's `sqlite3` transactions, and
  PostgreSQL sequences and NOTIFY. Read it before numbering the history's changes or
  choosing the database.
- [Recording changes and sending them live, in published patterns and sync engines](change-history-and-live-update-patterns.md):
  event sourcing, the transactional outbox, audit logging, Replicache, Rails
  broadcasts, Electric and django-simple-history. Read it before designing
  how a write is recorded or how a device catches up.
- [Keeping every earlier version of a row: temporal tables, history tables and version logs](keeping-earlier-versions.md):
  valid time and transaction time, the named layouts and what each stores
  twice, what SQLite, Python's `sqlite3` and PostgreSQL ship, how Envers,
  django-reversion, Continuum, Datomic and PaperTrail group one
  transaction's versions, schema change with history, and reading changes
  in commit order. Read it before designing how domain data is stored.
- [claude-code-action's subprocess isolation, its commits, and Claude Code's sandbox](claude-code-action.md):
  when the action installs bubblewrap and socat, what the env scrub does,
  and how a command fails when the sandbox cannot start. The workflows use
  neither, by decision 0004; read it before bringing either back. Also
  which author and trailers Claude's commits carry: a `Co-authored-by`
  line, and no sign-off unless Claude is told to add one.
- [Claude Code plugins a repository declares](claude-code-project-plugins.md):
  `enabledPlugins` and `extraKnownMarketplaces` in `.claude/settings.json`,
  what a fresh clone and a cloud session do with them, and the binary a
  code intelligence plugin needs. Read it before changing
  `.claude/settings.json`.
- [Serving an ASGI application under a path prefix a proxy strips](asgi-root-path.md):
  the ASGI `root_path`, uvicorn's setting for it, and how Starlette's
  routing, FastAPI's docs page and `servers`, and middleware read the path
  under it. Read it before changing `serve.py` or any middleware that
  reads the request's path.
- [How FastAPI builds the OpenAPI document](fastapi-openapi.md): operation
  ids, response and component schemas, the 422 response, how stable the
  document is between runs, what an upgrade can change in it, and what
  `make contract` and FastAPI's response validation check. Read it before
  changing a route or the API export (`changing-the-api` skill).
- [The API client's generated types and openapi-fetch](openapi-typescript-client.md):
  what openapi-typescript writes into `schema.ts`, and how openapi-fetch
  calls the server and reports errors, what the types check in the
  client's tests, and what published practice calls a contract test between
  the server and the client. Read it before changing `client/src/lib/api/`,
  its tests or the contract targets.
- [OpenSSF Best Practices badge criteria](openssf-best-practices-criteria.md):
  every criterion at passing, silver and gold, quoted from the criteria
  pages, and how a level is achieved. Read it before writing or changing
  the [criteria map](../../contribute/openssf-criteria-map.md).
- [Pull request size and review effectiveness](pull-request-size.md): what
  review studies, practice guides and coding-agent benchmarks say about
  the size of a change, and the evidence for the limits in the
  `shipping-prs` skill, "Size the change before coding". Read it
  before changing those limits.
- [Starlette's authentication middleware](starlette-authentication.md):
  what `AuthenticationMiddleware` does with a backend's answer, an
  anonymous request and each scope type, and how headers and the client
  address read. Read it before changing `src/whatshisname/api/login.py`.
- [Authelia as the login behind Traefik's ForwardAuth](authelia-forward-auth.md):
  Authelia's endpoint for Traefik, the `Remote-*` headers it answers with,
  that it judges a request by its full address with any prefix, and how
  its access-control rules match, first rule first. Read it before
  changing the README's Traefik and Authelia example.
- [Traefik's ForwardAuth middleware and the headers it passes on](traefik-forward-auth.md):
  that a header listed in `authResponseHeaders` is removed from the
  client's request and set only from the login service. Read it before
  changing the proxy's side of the deployment example or which header the
  login trusts.
- [uvicorn's proxy headers and the client address an application sees](uvicorn-proxy-headers.md):
  how `X-Forwarded-For` overwrites `scope["client"]` by default, from
  loopback, and how the `whatshisname` command turns that off. Read it
  before changing how the server starts or which address the login trusts.
- [What uvicorn's access log writes of a request's address](uvicorn-access-log.md):
  that the address has its query, on which logger, that uvicorn's WebSocket
  lines use another one, and that a filter on the logger outlives uvicorn's
  own set-up. Read it before changing what the server logs, or adding a
  WebSocket.
- [A container's data folder](container-data-folder.md):
  what a program sees there with and without a volume, when Docker and
  compose create or refuse a missing source folder, how four self-hosted
  applications recognise a forgotten volume, and what a lock on the folder
  does between containers.
- [Building, checking and publishing the server's container image](container-image-ci.md):
  Docker Hub pulls and the shared credential on GitHub-hosted runners,
  Docker's documented build-and-test pattern in GitHub Actions, other
  registries for the base images, uv's, uvicorn's and FastAPI's container
  guidance, and publishing to ghcr.io and updating a compose deployment.
  Read it before changing `Dockerfile`, `compose.yaml`, the image targets
  of `Makefile`, or adding an image job to CI.
- [A SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md):
  the build's fallback page and its name, which requests get it, how each
  file may be cached, why the build works only at the root of its origin,
  and how FastAPI's `app.frontend()` serves it. Read it before changing how
  `src/whatshisname/api/app.py` serves the client, `client_files.py`, or the
  client's adapter settings.
- [SonarQube Cloud analysis from CI](sonarqube-cloud-ci-analysis.md): the
  coverage formats for Python and TypeScript, pull-request analysis, and how
  a failed quality gate fails the job. Read it before changing the `sonar`
  job in `.github/workflows/ci.yml` or `sonar-project.properties`.
- [A browser tab's icon: SVG support, how a browser picks and fetches it, and SvelteKit's static files](browser-tab-icon.md):
  which browsers show an SVG icon, how a browser chooses among icon links
  and when it asks for `/favicon.ico`, whether the icon request carries the
  login's cookie, and why the link in the fallback page must be relative.
  Read it before changing the icon, its link, or the paths open without a
  login.
- [Renaming a GitHub repository, and what it does to ghcr.io, SonarQube Cloud, Renovate, Scorecard and the Claude app](github-repository-rename.md):
  what GitHub redirects and keeps, why the image's name follows the
  repository's, what becomes of the old package, and what each service
  attached to the repository needs afterwards, with the checks after a
  rename. Read it before renaming the repository or changing how the image
  is named.
- [Renovate's auto-merge, release age, custom managers and commit author](renovate.md):
  how an update merges itself through GitHub, how long a release is held,
  how a regex manager finds a version, and who authors the hosted app's
  commits. Read it before changing `renovate.json5`.
- [REUSE, the specification and the tool that check each file's copyright and licence](reuse.md):
  which files must carry licensing information, how `REUSE.toml` and
  comment headers give it, what `reuse lint` checks and what it does not,
  and how it fits this repository's languages, files without comments and
  generated files. Read it before changing `REUSE.toml`, `LICENSES/`, or
  the header convention in `AGENTS.md`.
- [GitHub repository rulesets, as the protection files use them](github-rulesets.md):
  what each bypass mode lets an actor do, and how to read the bypass the
  calling account holds. Read it before changing `.github/rulesets/` or
  `scripts/check_protection.py`.
- [GitHub and git behaviour behind integration branches](github-integration-branches.md):
  what a closing keyword does on a base other than `main`, what deleting a
  branch does to its pull requests, and how a merge commit is traced to its
  pull request. Read it before changing
  `docs/contribute/integration-branches.md` or
  `scripts/check_merge_method.py`.
- [GitHub squash merges and the sign-off line](github-squash-sign-off.md):
  why the sign-off check reads a pull request's own commits: a squash
  commit on `main` carries their sign-offs. Read it before
  changing the squash message setting or the check.
- [GitHub Actions deployment environments, as the protection workflow uses them](github-environments.md):
  which jobs read an environment's secrets, and how a deployment branch
  policy keeps the admin token on `main`. Read it before changing how
  `protection.yml` gets `RELEASE_TOKEN`.
- [Claude Design after the standalone site closed](claude-design.md):
  where a design is started since claude.ai/design closed on 14 December
  2026, how a design system gets in from a chat or from `/design-sync`
  (documented for React only), what comes out, and which Claude Code
  sessions can publish one. Read it before planning design work that
  Claude Design is to do.
- [Design systems a Svelte 5 client can build on](design-systems-for-svelte.md):
  Material 3 (Material Web, m3-svelte, Material Color Utilities), Bits UI,
  Ark UI, shadcn-svelte, Skeleton, daisyUI, Carbon, Web Awesome, Open Props
  and Radix Colors: status, theming, how each follows the device's light or
  dark setting, and default control sizes. Read it before choosing or
  changing what the client's look is built on.
- [A menu opened from a button: the popover attribute against details and summary](popover-menu.md):
  light dismiss, Escape, top layer, focus and `aria-expanded` for
  `popover="auto"`, browser support, what a popover can be placed by, what a
  closed one hides from assistive technology, and jsdom. Read it before
  changing the top bar's menu or the one under More, or adding another
  popover.
- [Holding a modal dialog open while something is saved, and leaving something that is no dialog](closing-a-dialog.md):
  what Esc, Android's Back and `closedby` do to a `showModal()` dialog, how
  often a page can stop them, how something that is no dialog gets them with
  `CloseWatcher`, where focus goes, and that nothing ends a request without an
  answer. Read it before changing `Sheet.svelte`, `close-request.ts` or a call
  that saves.
- [Copying text from a web page on a phone](copying-text.md): when
  `navigator.clipboard.writeText` is there and how it refuses, what headless
  Chromium and WebKit allow a test, selecting a whole text with one tap, and
  keeping text that is there for a screen reader only out of a copy. Read it
  before changing a button that copies, or adding text that nobody sees.
- [How a browser keeps text that is not saved](kept-text.md): which storage
  outlives a reload, a closed tab, a login on another site and the end of
  the browser; when a write is on the disk; the last events of a page on a
  phone; what deletes the text, how a refusal shows, and who else can read
  it. Read it before keeping anything in `localStorage`, `sessionStorage`
  or IndexedDB.
- [What a text area reports while its text is changed](text-input-events.md):
  what its value and caret are at each `input`, for typing, pasting, undoing,
  dragging and composing, line breaks and emoji, what letters that a script puts
  in do to the undo and to a composition, and where Chromium and WebKit differ.
  Read it before reading an edit from a field, or writing to one while the user
  types.
- [When a list without markers is no list to VoiceOver](lists-without-markers.md):
  what WebKit makes of a `ul` with `list-style: none`, and the role that
  keeps it a list. Read it before drawing a list without markers.
- [In what order a press moves the focus and clicks](press-focus-and-click.md):
  when a field loses the focus to a mouse and to a finger, what a click hits
  when the page moves in between, when a browser does not say that a press
  ended, and how to know a click that has no press. Read it before moving or
  removing something as a field loses the focus, or before letting a press
  decide about a click.
- [Colouring words in a text area with a layer under it](text-over-a-layer.md):
  what makes both break their lines in the same places in Chromium and
  WebKit, what only an iPhone gives a text area, the height, a text area that
  scrolls by itself, round corners on each line of a tint, and forced colours.
  Read it before changing the field that shows a mention in a tint, or its
  layer.
- [Refusing colours and typefaces in Svelte components](stylelint-separation.md):
  stylelint 18's colour and property rules, postcss-html on `.svelte` files
  (style blocks and attributes, not directives; a scss block read only when
  `postcss-scss` resolves), and eslint-plugin-svelte's `no-inline-styles`
  and `block-lang`. Read it before changing `client/stylelint.config.js`.
- [Checking the quality floor in a browser](quality-floor-checks.md):
  emulated colour scheme and reduced motion, when `:focus-visible` matches,
  what `getAnimations()` returns and `finish()` does, axe-core's `target-size`, `color-contrast`
  and `scrollable-region-focusable` (a list that scrolls), how m3-svelte draws
  keyboard focus, and the WCAG and Material sizes behind the floor. Read it before changing `client/e2e/floor.ts`
  or the theme's reduced-motion rule.
- [Looking at home on iPhone, Android and tablets](cross-platform-look.md):
  what Apple's guidelines and Material 3 ask of type, touch targets,
  switching between lists, back, dark mode and tablet layouts; the phone's
  own typeface on the web; Home Screen web apps on iOS; and m3-svelte's
  tabs, Konsta UI and Framework7 against those. Read it before choosing a
  layout, a typeface or a navigation pattern for the client.
- [The typeface a phone shows a web page in, and the one a browser test gets](phone-typefaces.md):
  what `system-ui` is on stock Android, on Galaxy and other phones and on an
  iPhone, what Chromium on GitHub's runner and WebKit in Playwright's image
  draw with instead, how wide each is beside Roboto, the licences, how
  fontconfig gives both browsers one typeface, and how other projects test for
  Apple's devices. Read it before changing the
  fonts the browser tests run in, or the layout because a text wraps in CI.
- [Swiping between lists](swipe-between-lists.md): CSS scroll snap
  (`mandatory`, `scroll-snap-stop`, re-snapping), `scroll`, `scrollend`
  (Safari 26.2) and the Chromium-only snap events, `scrollTo()` under
  reduced motion, `inert` panels and where a touch on them lands,
  keyboard-focusable scrollers and axe-core's `scrollable-region-focusable`,
  and driving a touch swipe from Playwright over CDP. Read it before
  changing how the main screen pages between lists.
- [The on-screen keyboard and a popup that must stay in view on a phone](on-screen-keyboard.md):
  what the keyboard does to the layout and visual viewports, `position:
  fixed` and `vh`/`svh`/`lvh`/`dvh` in iOS Safari, Chrome for Android
  (before and after 108) and Firefox for Android; `interactive-widget`
  (iOS only from Safari 27.3), the Chromium-only VirtualKeyboard API and the
  Visual Viewport API; focus, `autofocus` and `showModal()`, and when iOS
  raises the keyboard; how m3-svelte's `BottomSheet` sits and drags; and what
  headless Chromium can stand in for a keyboard; the height Chrome for
  Android reports above the keyboard, and its autofill strip. Read it before
  building or changing the sheet ＋ opens, or the viewport meta in
  `client/src/app.html`.
- [Which keyboard a phone shows for a field that takes a whole number](numeric-keyboard.md):
  what `inputmode="numeric"` has iOS Safari, Chrome for Android and Firefox for
  Android ask the phone for, against `type="number"`, and why that one loses
  what is typed. Read it before adding a field for a number.
- [Moving between a screen and an entity's panel in SvelteKit's hash
  router](sveltekit-hash-navigation.md): one page at several addresses through
  one or two optional parameters, what an address that no route has shows,
  what stays mounted across a link and the back button, also between two routes
  under one layout, `goto`'s `replace`, what `afterNavigate` reports on the first
  load, which entries the browser's Back skips, shallow routing weighed, and
  the reload an address changed from script causes. Read it before changing how the panel opens or closes.
- [Rules between and inside tables in SQLite: foreign keys, UNIQUE, CHECK, triggers](sqlite-constraints.md):
  turning foreign keys on (and how Python's `autocommit=False` leaves them
  off), composite keys carrying a campaign id, actions and deferral, UNIQUE
  and NULL, partial unique indexes, CHECK, triggers with `RAISE()`, writes
  through a view with INSTEAD OF triggers, table rebuilds, and what
  `sqlite3` raises for each violation, observed on SQLite 3.46.1 (Debian's,
  in `python:3.15-slim`) and 3.55.0 (uv's managed Python). Read it before
  designing a table or writing a migration.
- [How strictly SQLite types values, and how it stores identifiers and moments](sqlite-values.md):
  type affinity, STRICT tables and CHECK beside them, the INTEGER PRIMARY
  KEY alias and what VACUUM does to an unaliased rowid, a 16-byte
  identifier as BLOB or TEXT, the three ways to store a moment with
  `subsec` and time zones, Python's deprecated default datetime adapters,
  and `uuid.uuid7()` against RFC 9562, each with the SQLite release it
  holds for. Read it before choosing column types, identifiers or how
  moments are stored.
- [Which SQLite commits survive a power loss in WAL mode](sqlite-commit-durability.md):
  what `synchronous` NORMAL and FULL sync and when, why a FULL commit makes
  every earlier NORMAL one durable, on another connection and across a
  checkpoint too, and what a damaged log keeps; from SQLite 3.55.0's source,
  `strace` and logs damaged on purpose. Read it before relying on a commit
  being on the disk, or changing `synchronous`.
- [Text search in SQLite that ignores case and accents](sqlite-text-search.md):
  LIKE, NOCASE and `lower()` (ASCII only), the ICU extension (not in the
  image), FTS5's unicode61 and trigram tokenizers with `remove_diacritics`,
  prefix and initial-token queries, external-content tables kept in step by
  triggers, bm25, raw input as a query, and an application-side casefold
  and NFKD column for contrast. Read it before building the mention lookup
  or search, or adding a column or index that matches text.
- [Changing an SQLite schema over time, and the Python migration tools](sqlite-schema-migrations.md):
  what ALTER TABLE does on SQLite 3.46.1, 3.53.1 and 3.55.0, the 12-step rebuild and
  what foreign keys, views and AUTOINCREMENT do during it, DDL and
  `user_version` inside one database transaction, Python's `sqlite3` with
  DDL, and how Alembic's batch mode, yoyo-migrations, numbered SQL files and
  sqlite-utils run and test a migration over several tables. Read it before
  writing the first migration or choosing a migration tool.
- [How a FastAPI server in Python talks to SQLite: sqlite3, SQLAlchemy, SQLModel, aiosqlite](python-sqlite-access.md):
  `sqlite3`'s threads, `check_same_thread`, `autocommit` and the legacy
  mode, and its busy timeout; SQLAlchemy 2.1's database transactions,
  `BEGIN IMMEDIATE` through event hooks, pools and per-connection pragmas;
  how `SQLITE_BUSY` surfaces; aiosqlite, SQLModel, and FastAPI's SQL
  tutorial and threadpool. Read it before writing the server's database
  layer or its write path.
- [Copying, restoring and checking an SQLite database while the server runs, with BLOB limits](sqlite-backup-and-blobs.md):
  the online backup API and `Connection.backup` (restarts, and which
  moment a copy holds), `VACUUM INTO`, why a file copy or a leftover
  `-wal` silently mixes two databases, checkpoints, the CLI's `.backup`,
  `sqlite3_rsync` and Litestream, AUTOINCREMENT after a restore, what does
  and does not mark a restored file, BLOB limits and incremental I/O, and
  what one copy covers. Read it before building backups or restores.
- [When pictures in an SQLite database become slow: measurements against files beside it](sqlite-pictures-at-scale.md):
  sqlite.org on large databases, overflow pages, page size and attached
  databases; 10 to 5,000 phone pictures measured against the same pictures
  as files: where backup, `VACUUM INTO`, `integrity_check`, `VACUUM` and a
  folder copy pass 1, 10 and 60 seconds, reads by id, small writes stalling
  during any large copy, and small columns beside a BLOB. Read it before
  deciding where pictures are stored or how backups run.
- [The SQLite a Python 3.15 server gets in its container image](sqlite-in-the-image.md):
  the current SQLite release and how often releases come; for each route
  into a Python 3.15 image (Debian's package in `python:3.15-slim`, uv's
  managed Python, building SQLite in the image, wheels that bundle SQLite,
  Alpine), the version, compile options and loadable-extension behaviour it
  gives, and what Renovate can see of it. Read it before changing how the
  image gets Python or SQLite, or loading an SQLite extension.
- [Semantic search with embeddings beside SQLite](semantic-search-embeddings.md):
  how markdown-vault-mcp pairs FTS5 with vectors and what it does when its
  embedding endpoint is absent, down or swapped (missing vectors, identity
  mismatch, re-embedding); sqlite-vec against float32 BLOBs scored in numpy;
  Ollama's and OpenAI-compatible embedding APIs; multilingual models ordered
  by MTEB Dutch retrieval, with Ollama tags; what a remote API receives;
  reciprocal rank fusion; and which models, with or without a query
  instruction, find a bugbear for "the session with the goblin". Read it
  before adding semantic search or choosing an embedding model.
- [How GitHub stacks pull requests](github-stacks.md): what makes a chain a
  stack and what happens to one that was never linked, the REST calls that
  list, create and extend stacks, what the `gh-stack` commands do, and how a
  stack merges and is rebased. Read it before opening, rebasing or merging
  a stack.
- [Test sizes, scopes and levels](test-sizes-and-levels.md): Google's test
  sizes (what a test may use) and scopes (how much code it exercises),
  Bazel's size-to-timeout mapping, the test pyramid and its rivals (trophy,
  honeycomb) with their suggested mixes, the level at which to test a
  behaviour, larger and contract tests, and where the sources disagree.
  Read it before choosing at which size and level a behaviour is tested.
- [Unit test design, test doubles and flaky tests](unit-test-design-and-doubles.md):
  what a unit test is (solitary and sociable), Kent Beck's test properties
  and programmer-test principles, testing behaviour through public APIs,
  the test double taxonomy and when to prefer real implementations, and
  flaky tests. Read it before writing a unit test or a test double.
- [pytest test-suite design](pytest-test-design.md): layout and import
  modes, fixtures and scopes, parametrize, markers, skip and xfail,
  isolation and order independence, pytest-xdist and pytest-randomly,
  timeouts, warnings and the built-in fixtures, as pytest 9 documents them.
  Read it before changing the server's tests, fixtures or pytest settings.
- [Python property-based, coverage and mutation testing](python-property-and-coverage-testing.md):
  what Hypothesis is for, its settings and CI profile, stateful testing,
  what branch and patch coverage do and do not measure, coverage at Google,
  and mutation testing as a measure of test quality. Read it before
  changing the coverage floors or adding Hypothesis.
- [OpenSSF Best Practices badge criteria on tests, CI and warnings](openssf-best-practices-testing.md):
  what the badge's passing, silver and gold levels require of automated
  tests, the test policy, CI, coverage, warnings and dynamic analysis,
  quoted from the badge project's criteria files with their details; the
  text of every criterion is in
  [OpenSSF Best Practices badge criteria](openssf-best-practices-criteria.md).
  Read it before changing the test policy in `CONTRIBUTING.md`, Tests.
- [CI pipeline design practice](ci-pipeline-design.md): the commit stage
  and later stages, feedback-time evidence, presubmit and postsubmit at
  Google, test selection and its safety nets, version matrices and support
  policies, flaky tests in CI, and observed pipelines of well-known Python
  projects. Read it before changing which tests CI runs before and after
  merge.
- [GitHub Actions CI mechanics](github-actions-ci-mechanics.md): events,
  path filters and skipped jobs against required checks, concurrency,
  runner sizes and job limits, caching, timeouts, reusable workflows,
  artifacts, schedules and merge-queue availability, as documented on
  2026-12-09. Read it before changing `.github/workflows/`.
- [Vitest, Testing Library and Svelte 5 component tests](client-component-tests.md):
  where Svelte puts a behaviour (module, runes, component), what a jsdom
  test shows and what only a browser shows, Testing Library's query
  priority and `fireEvent` against `user-event`, doubles for `fetch`, the
  generated client, timers and the date, property tests with fast-check, and
  what size a jsdom test is by Google's definition, by this repository's
  guard and by the foundation design. Read it before writing or changing a
  client unit or component test.
- [Playwright browser tests, and how many combinations to run](playwright-browser-tests.md):
  what a browser test is for beside lower levels, Playwright's practice on
  locators, waiting, isolation, retries and sharding, what axe finds and misses,
  NIST's combinatorial and pairwise findings, and this repository's browser
  tests measured per file and check, with which check depends on the
  scheme, reduced motion and the engine, and why Chromium drops requests when a
  container starts or stops. Read it before adding a browser
  test, a state to the quality floor, or a project.
- [Testing a SvelteKit 3 single-page app built with the static adapter and the hash router](sveltekit-static-testing.md):
  what SvelteKit documents about testing, testing routes, layouts and
  `load` outside the router, `$app/navigation` and `$app/state` in jsdom,
  and what needs the built page. Read it before testing a route or a
  behaviour of the build.
- [Testing a FastAPI application in-process](fastapi-in-process-tests.md):
  Starlette's `TestClient` against httpx2's `ASGITransport`, which of them
  and which routes start a thread and so fail the small-test guard, the
  lifespan, app exceptions, streamed bodies, cookies, and
  `dependency_overrides` against `create_app`'s arguments. Read it before
  writing or changing a test under `tests/api/`.
- [HTTP API design guidelines](http-api-design-guides.md): what Google,
  Zalando, Microsoft, the RFCs, GitHub and Stripe say about resources, ids,
  names, paging, partial change, actions, atomic creation and compatibility,
  and how Pydantic tells absent from null. Read it before shaping a route or a
  request or response.
- [Published change feeds](published-change-feeds.md): how Drive, Calendar,
  Graph, CouchDB and Kubernetes list changes since a token, and what they
  answer when it is too old. Read it before designing a list of changes.
- [Refusing a write when the resource changed since it was
  read](http-conditional-requests.md): HTTP's entity tags, `If-Match`, 412,
  428 and 409, what a refusal may carry, version tokens in a body, one token
  per resource or finer, what a reverse proxy does to an `ETag`, and what
  FastAPI and the generated client make of it. Read it before designing or
  changing a route that updates something.
- [Recognising a request that is sent
  again](recognising-a-repeated-request.md): which browsers and proxies resend
  a write by themselves, the IETF `Idempotency-Key` draft, what Stripe,
  Google, Azure, AWS and PayPal store, compare and answer, identifiers made by
  the client, natural keys, the key and the write in one SQLite database
  transaction, and the Python packages. Read it before designing how a write
  is retried.
- [One format for HTTP API errors, and what FastAPI answers without
  one](http-api-errors.md): RFC 9457 problem details, every error body FastAPI
  0.168.3 sends by default and which handlers replace, the secrets a default
  422 repeats, declaring `application/problem+json` in OpenAPI, what
  openapi-fetch types from it, error codes against texts at Zalando, Google
  and Microsoft, and the Python packages. Read it before changing how the API
  answers an error.
- [Access tokens for programs, with Authelia as the login
  service](program-access-tokens.md): grants, whose subject a token carries,
  introspection, audience, refusals, MCP's expectations, and CSRF with bearer
  tokens. Read it before letting anything but the browser's page call the API.
- [Shared checks in FastAPI](fastapi-shared-checks.md): cookie-or-bearer in
  the description, dependencies against middleware, walking every route in a
  test, and checks on a path parameter. Read it before adding a login or
  permission check to routes.
- [Tests generated from an OpenAPI description, and checks on the
  description itself](api-description-tests.md): what Schemathesis finds and
  misreports in process, its seeds and stateful tests, Spectral, Redocly CLI
  and vacuum against a pytest walk, and oasdiff. Read it before adding
  generated API tests or a check of an API convention.
- [Models of who may do what, and holding a web API to one](access-control-guidance.md):
  the role, attribute and relation-tuple models, which one OWASP prefers,
  ASVS 5.0.0 chapter V8, tenants in one application, 403 or 404, the first
  administrator, a permission that changes, and the authorization matrix as
  test input. Read it before changing who may read or change something, or
  the check that holds the routes to it.
- [What the standards, Authelia, FastAPI and Python libraries offer for
  deciding who may do what](authorization-mechanisms.md): that OpenID Connect
  defines no claim for groups or roles, how fresh Authelia's `groups` are and
  what a client's authorization policy can do, FastAPI's `Security` and
  Starlette's `requires`, which Python libraries run in one process beside
  SQLite, and what SQLite cannot check. Read it before taking a permission
  from the login service or adding a library for it.
- [Who may do what in comparable applications for small groups](membership-in-comparable-apps.md):
  what the documentation of Kanka, Foundry VTT and nine other applications
  says about the first administrator, joining a space, the roles in one, what
  an outsider sees and who sees the list of users. Read it before designing
  how a user gets a member, or who may make a campaign.
