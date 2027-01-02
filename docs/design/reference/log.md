# Reference research log

## 2027-01-02

- For #929: added to [holding a modal dialog open](closing-a-dialog.md) how something that is no dialog gets Esc and Android's Back with `CloseWatcher`, from the HTML standard and MDN's compatibility data, and observed in headless Chromium 161 and WebKit 27.2. No Android phone was tried. Its other claims were not read again, so its `verified` date stays.
- For #928: [the typeface a phone shows a web page in](phone-typefaces.md) says that the browser tests now run in Noto Sans. No claim about the subject was read again, so its `verified` date stays.
- For #925: added [the typeface a phone shows a web page in](phone-typefaces.md), from the source of Chromium 161, Skia and AOSP, the font lists in eleven published firmware builds, Apple's pages, the workflow files of ten open-source projects, and measurements in Chromium, in Playwright's WebKit, on a Galaxy S25, in Safari on a simulated iPhone and, once, of Apple's SF Pro. No real iPhone was at hand. [The look](../look.md) points to it. [Looking at home on iPhone, Android and tablets](cross-platform-look.md) points to it where it left open which typeface a maker chooses; its other claims were not read again, so its `verified` date stays.
- For #857, #867 and #876: added to [Playwright browser tests](playwright-browser-tests.md) that the page can hear a trial click, where Playwright scrolls a control to as it tries again, and that WebKit moves an animated element between two measurements in one script, from playwright-core 1.66.1's package and observed in Playwright's WebKit. Chromium was not tried. Its other claims were not read again, so its `verified` date stays.
- For #488: [who may do what in comparable applications](membership-in-comparable-apps.md) says that the admin who makes a campaign chooses the user of its first member. [Authelia 4.39](authelia.md) and [the data folder in a container](container-data-folder.md) no longer name a part of the README that is gone. No claim about a subject was read again, so the `verified` dates stay.
- For #9: [a menu opened from a button](popover-menu.md) says that the top bar's menu holds links too, [what a browser app sees when its login ends](browser-login-failure-modes.md) that All campaigns uses `onShownAgain`, and [models of who may do what](access-control-guidance.md) and [who may do what in comparable applications](membership-in-comparable-apps.md) that the model they were written for is built. No claim about a subject was read again, so the `verified` dates stay.

## 2026-12-31

- For #734: added to [looking at home on iPhone, Android and tablets](cross-platform-look.md) what m3-svelte's `Switch` measures and how it turns, from the source of m3-svelte 7.3.0; it was not run. Its other claims were not read again, so its `verified` date stays.
- For #734: added [when a list without markers is no list to VoiceOver](lists-without-markers.md), from WebKit's source at 02a2c8eb, ARIA in HTML and MDN. No screen reader was tried.
- For #860: added to [client component tests](client-component-tests.md) that jsdom has no `ResizeObserver` and no `scrollIntoView`, observed with jsdom 31.3.0. Its other claims were not read again, so its `verified` date stays.
- For #734: added to [looking at home on iPhone, Android and tablets](cross-platform-look.md) where m3-svelte's `VariableTabs` puts a tab after the fifth and its indicator, which had been read and not run, that a tap scrolls the row of tabs back to its start, and what a fixed and a sticky position of its radio buttons do to that, observed with m3-svelte 7.3.0 in Chromium 161 and Playwright's WebKit. Its other claims were not read again, so its `verified` date stays.
- For #734: added to [Playwright browser tests](playwright-browser-tests.md) that WebKit can send a request that a route still holds as its page closes, observed with Playwright 1.66.1. Its other claims were not read again, so its `verified` date stays.
- For #734: added [which keyboard a phone shows for a field that takes a whole number](numeric-keyboard.md), from the HTML standard, MDN's compatibility data, the source of WebKit, Chromium and Firefox, and Apple's and Android's documentation. No phone was looked at.
- For #733: [who may do what in comparable applications](membership-in-comparable-apps.md) says that a member of the campaign links a user in the app, also as they add a member. No claim about the subject was read again, so its `verified` date stays.

## 2026-12-30

- For #733: added to [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) what stays and what goes between two routes under one layout, and which address leads to which, observed with SvelteKit 3.7.0 in Chromium 161. WebKit was not tried by itself. Its other claims were not read again, so its `verified` date stays. [Testing a static single-page app](sveltekit-static-testing.md), [client component tests](client-component-tests.md) and [the generated API client](openapi-typescript-client.md) name the layout that has the front page's `load` function now, and its test; no claim of theirs about the subject was read again, so their `verified` dates stay.
- For #732: added to [holding a modal dialog open](closing-a-dialog.md) what becomes of the focus when an open dialog is taken out of the page, observed in headless Chromium 161 and WebKit 27.2. Its other claims were not read again, so its `verified` date stays.
- For #732: [how a browser keeps text that is not saved](kept-text.md) names the module that keeps which campaign was open last. No claim about the subject was read again, so its `verified` date stays.
- For #635: added to [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) what SvelteKit shows at an address that no route has and at one whose percent signs do not decode, and that `goto` refuses the first, from the source of SvelteKit 3.7.0 and its page on errors, and observed in Chromium 161 and Playwright's WebKit. Its other claims were not read again, so its `verified` date stays. [Testing a static single-page app](sveltekit-static-testing.md) names the test of the error page.
- For #805: [the sign-off page](github-squash-sign-off.md) says that the check leaves out commits that `main` has already. No claim about the subject was read again, so its `verified` date stays.
- For #732: added to [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) what two optional parameters in a row do, and what `goto` with `replace` does to the focus and to a navigation under way, from the source of SvelteKit 3.7.0 and observed in Chromium 161. WebKit was not tried by itself. Its other claims were not read again, so its `verified` date stays.
- For #732: [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) names the component that shows the front page's campaign now. No claim about the subject was read again, so its `verified` date stays.
- For #731: [models of who may do what](access-control-guidance.md), [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md), [shared checks in FastAPI](fastapi-shared-checks.md) and [who may do what in comparable applications](membership-in-comparable-apps.md) say that an admin reads and changes the roster of any campaign, and renames, archives and brings back any. No claim about the subject was read again, so the `verified` dates stay.
- For #731: [models of who may do what](access-control-guidance.md) and [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md) say that there are routes only an admin may ask. No claim about the subject was read again, so the `verified` dates stay.
- For #730: [who may do what in comparable applications](membership-in-comparable-apps.md) says what of this project's answers is built now: a member links a user, and an admin makes a campaign. No claim about the subject was read again, so its `verified` date stays.
- For #480 and #749: added to [Playwright browser tests](playwright-browser-tests.md) that Chromium drops requests when a network interface gains or loses an IPv6 link-local address, as when a container starts or stops, observed in Chromium 161 in a network namespace. Chromium's source was not read, and the page's other claims were not read again, so its `verified` dates stay.
- For #801: added to [how GitHub stacks pull requests](github-stacks.md) the parameters and results of the asynchronous merge call, from GitHub's OpenAPI description; it was not tried. Added to [the sign-off page](github-squash-sign-off.md) who the author of a squash commit is, observed on #122 and #793. Their other claims were not read again, so their `verified` dates stay.
- For #796: added to [GitHub repository rulesets](github-rulesets.md) what OpenSSF Scorecard and the Best Practices badge say about a branch being up to date before it merges, from Scorecard's check documentation and the badge's criteria files; to [Renovate](renovate.md) how it decides which branches to rebase, from its source; and to [how GitHub stacks pull requests](github-stacks.md) that a stack behind `main` has merged. Their other claims were not read again, so their `verified` dates stay.

## 2026-12-29

- For #641: added to [copying text from a web page on a phone](copying-text.md) how text that nobody sees stays out of a copy, from CSS's `user-select` and WAI-ARIA 1.2, and observed in Chromium 161 and Playwright's WebKit. No screen reader was tried. Its claims on the Clipboard API were not read again.
- For #636: added to [SonarQube Cloud analysis from CI](sonarqube-cloud-ci-analysis.md) how a scan of a branch other than `main` outside a pull request ends, from the logs of three CI runs started by hand and SonarQube Cloud's page on its plans, and that pull requests into such a branch are analysed although that page says otherwise. Its other claims were not read again, so its `verified` date stays.
- For #295: added [what uvicorn's access log writes of a request's address](uvicorn-access-log.md), from the source of uvicorn 0.58.0 and of Python 3.15.3's `logging.config`, Python's documentation, and runs of the server with and without the filter. The WebSocket lines were read and not run. [Models of who may do what](access-control-guidance.md) now says that the access log has the path without the query; its other claims were not read again, so its `verified` date stays.
- For #683: [models of who may do what](access-control-guidance.md), [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md) and [shared checks in FastAPI](fastapi-shared-checks.md) say that there is a check for what only an admin may do. No claim about the subject was read again, so the `verified` dates stay.
- For #683: added to [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md) what a subject may look like and that it identifies nobody without its issuer, from OpenID Connect Core. Its other claims were not read again, so its `verified` date stays.
- For #682: [models of who may do what](access-control-guidance.md), [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md) and [shared checks in FastAPI](fastapi-shared-checks.md) say that a test asks every route as users who are and are not part of the campaign. No claim about the subject was read again, so the `verified` dates stay.
- For #681: [models of who may do what](access-control-guidance.md), [what the standards, Authelia, FastAPI and Python libraries offer](authorization-mechanisms.md) and [shared checks in FastAPI](fastapi-shared-checks.md) say what the project does now that reading takes being part of the campaign, and [one format for errors](http-api-errors.md) that one of the models it was tried with is gone. No claim about the subject was read again, so the `verified` dates stay.

## 2026-12-28

- For #665: added to [how GitHub stacks pull requests](github-stacks.md) which base `gh stack link` and `gh stack init` give a stack, from the source of `link` at the commit the page names and the CLI reference. Its other claims were not read again, so its `verified` date stays.
- For #665: added [GitHub and git behaviour behind integration branches](github-integration-branches.md), from GitHub's documentation and git's, with two observations taken from markdown-vault-mcp's page on the subject; and to [GitHub repository rulesets](github-rulesets.md) the allowed merge methods and `do_not_enforce_on_create`, from the REST API's page. The other claims of the rulesets page were not read again, so its `verified` date stays. [GitHub squash merges and the sign-off line](github-squash-sign-off.md) says which commits reach `main` without a squash, and [how GitHub stacks pull requests](github-stacks.md) that `main` no longer allows squash merges only.
- For #586: [client component tests](client-component-tests.md), [popover menu](popover-menu.md) and [testing a static single-page app](sveltekit-static-testing.md) name the files that the main page's tests are in now, and the popover menu's page also the component that the Log out button is in now. Where jsdom's gaps are stubbed was found again with `grep`; no other claim was read again, so the `verified` dates stay.
- For #423: added to [checking the quality floor in a browser](quality-floor-checks.md) what `finish()` does and when it throws, from the draft of Web Animations, and that the ring after it is the ring after waiting, observed in Chromium 161 and WebKit 27.2; and to [Playwright browser tests](playwright-browser-tests.md) the time of the suite before and after the focus check used it. Their other claims were not read again, so their `verified` dates stay.

## 2026-12-27

- For #594: added to [swiping between lists](swipe-between-lists.md) what a new scroll does to a smooth scroll under way, from CSSOM View and observed in Chromium 161 and WebKit 27.2. Its other claims were not read again, so its `verified` date stays.
- For #643: added to [in what order a press moves the focus and clicks](press-focus-and-click.md) which presses end without a click and how to know a click that has no press, from Pointer Events and the source of Chromium and WebKit, and observed in Chromium 161 and WebKit 27.2. No screen reader and no real phone was tried. Its other claims were not read again.
- For #642: added to [colouring words in a text area with a layer under it](text-over-a-layer.md) that WebKit has `box-decoration-break` by its prefixed name only, from CSS Fragmentation Level 3, WebKit's source and MDN's compatibility data, and what it does to a background that wraps, observed in Chromium 161 and WebKit 27.2. Its other claims were not read again, so its `verified` date stays.
- For #502: [moving between a screen and an entity's panel](sveltekit-hash-navigation.md), [client component tests](client-component-tests.md) and [testing a static single-page app](sveltekit-static-testing.md) no longer name the page of the sample campaign, which is gone, but for what was observed on it. The page on component tests now also says that `MainAndPanel.svelte.test.ts` and `still.test.ts` stub `matchMedia`, found with `grep` on 27 December; no other claim changed.
- For #517: added to [colouring words in a text area with a layer under it](text-over-a-layer.md) that forced colours can put a ground behind the letters of a text area, from CSS Color Adjustment Level 1 and observed in Chromium 161. Its other claims were not read again, so its `verified` date stays.
- For #517: added [in what order a press moves the focus and clicks](press-focus-and-click.md), from the draft of Pointer Events and the community group's Touch Events, and observed in Chromium 161 and WebKit 27.2. What a real phone and a browser's own menu do stays unverified.
- For #517: added to [checking the quality floor in a browser](quality-floor-checks.md) what axe says of a list that scrolls, when it leaves that undecided, and where Tab then goes, from axe-core's source at 4.14.1, ARIA in HTML and the ARIA Authoring Practices Guide, and observed in Chromium 161 and WebKit 27.2. Its other claims were not read again, so its `verified` date stays.
- For #328: added [models of who may do what](access-control-guidance.md), from NIST's role and attribute models, the Zanzibar paper, OWASP's ASVS 5.0.0, Top 10:2025, API Security Top 10 2023, cheat sheets and testing guide, SP 800-53 and RFC 9110. An agent that had not written it read every claim against its source again and corrected six paraphrases. The published INCITS 359 was not read, only its 2003 draft.
- For #328: added [what the standards, Authelia, FastAPI and Python libraries offer for deciding who may do what](authorization-mechanisms.md), from OpenID Connect Core, six RFCs, the documentation and source of Authelia v4.39.28, the source of FastAPI 0.168.4 and Starlette 1.11.2, PyPI and SQLite's documentation, and runs of PyCasbin, cedarpy, fastapi-authz, Starlette's `requires` and SQLite's authorizer. An agent that had not written it checked every claim and repeated every run, and corrected three. Authelia was read and not run.
- For #328: added [who may do what in comparable applications for small groups](membership-in-comparable-apps.md), from the documentation and source of Kanka, Foundry VTT, LegendKeeper, Vikunja, Mealie, Outline, BookStack, Immich, Forgejo, Nextcloud and Paperless-ngx. It says what their pages state, not what the products do. An agent that had not written it read every claim against its source again, corrected five of the ten counts and six paraphrases, and narrowed the claim that no page says how soon a removed member loses access. World Anvil and Obsidian Portal could not be read.

## 2026-12-26

- For #517: added to [what a text area reports while its text is changed](text-input-events.md) what `execCommand('insertText')` does to its text, its undo and an unfinished composition, observed in Chromium 161 and, but for the composition, WebKit 27.2. What an iPhone does in the middle of a composition was read from WebKit's source only and stays unverified. The page's other claims were not read again, so its `verified` date stays.
- For #517: added to [colouring words in a text area with a layer under it](text-over-a-layer.md) what keeps the layer with a text area that scrolls by itself, and that letters drawn by `content` lie in the same place, observed in Chromium 161 and WebKit 27.2. Its sources were not read again.
- For #517: added [colouring words in a text area with a layer under it](text-over-a-layer.md), from the HTML standard, CSS Color Adjustment Level 1 and WebKit's source, and runs in Chromium 161 and WebKit 27.2. What `-webkit-nbsp-mode` does was settled from the source; how the two lie on a real iPhone stays unverified.
- For #517: added [what a text area reports while its text is changed](text-input-events.md), from the drafts of UI Events and Input Events, the HTML standard and the source of Chromium and WebKit, and runs in Chromium 161 and WebKit 27.2. A composition in WebKit was read from its source only; what a phone's keyboard does stays unverified.
- For #517: added to [client component tests](client-component-tests.md) how fast-check runs a property in Vitest, from its changelog, documentation and source at 5.0.1 and observed. Its other claims were not re-read, so its `verified` dates stay.
- For #517: [checking the quality floor in a browser](quality-floor-checks.md) names `MentionedText.svelte` as what rests on forced colours, since that now draws a mention. No claim changed.
- For #517: added to [checking the quality floor in a browser](quality-floor-checks.md) what forced colours do to a shadow, a background and an outline, from CSS Color Adjustment Level 1 and observed in Chromium 161 and WebKit 27.2, and which exception the floor now takes from its 44 px. Its other claims were not re-read, so its `verified` date stays.
- For #517: added to [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) that a link to the present address replaces its history entry and that `afterNavigate` reports it as a `link`, from the client source of SvelteKit and observed in Chromium and WebKit. Its other claims were not re-read, so its `verified` date stays.
- For #565: added to [Playwright browser tests](playwright-browser-tests.md) how `--shard` divides a suite with and without `fullyParallel`, from Playwright's documentation and observed on this repository's tests. Its other claims were not re-read, so its `verified` date stays.
- For #513: added to [the popover menu](popover-menu.md) where an open popover can be placed, which browsers have CSS anchor positioning, that a click's listeners run before the button opens the popover, and what `showModal()` does to an open popover and to focus, from the drafts of CSS Positioned Layout, the DOM and HTML standards and MDN's compatibility data, and observed in Chromium and WebKit. Its other claims were not re-read, so its `verified` date stays.

## 2026-12-25

- For #508: added to [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) which history entries a browser's Back button skips when a script added one before the user touched the page, from Chromium's documentation and WebKit's source. What a real phone does stays unverified. Its other claims were not re-read, so its `verified` date stays.
- For #508: added [how a browser keeps text that is not saved](kept-text.md), from the HTML, Storage and IndexedDB standards, the source of Chromium, WebKit and SvelteKit 3.7.0, WebKit's and Chrome's documentation and MDN's compatibility data, and runs in Chromium 161 and 153 and WebKit 27.2. WebKit's documentation says that Safari deletes such data after 7 days of use without a visit; its source has 30 since Safari 18. What a real phone does stays unverified.
- For #507: [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) names the test that now holds that `onNavigate` runs for a link to the present address: a row of the list, since a match in the sheet is no link any more. Observed again in Chromium and WebKit. Its other claims were not re-read, so its `verified` date stays.
- For #507: [checking the quality floor in a browser](quality-floor-checks.md) says that axe also leaves text undecided that is scrolled out of the box it is in, observed in Chromium 161 and WebKit 27.2, and that the check measures it. Its other claims were not looked at again, so its `verified` date stays.
- For #507: [the on-screen keyboard](on-screen-keyboard.md) says that on the owner's Android phone the strip of page below the sheet (#548) is gone with `interactive-widget=resizes-content`, seen on that phone. Which bar of Chrome's made it stays unverified. Its other claims were not re-read, so its `verified` date stays.
- For #548: added to [the on-screen keyboard](on-screen-keyboard.md) how Chrome for Android computes the height above the keyboard and why it can be wrong from version 149, that a script can change the viewport `<meta>`, and when Chrome shows its autofill strip, from Chromium's source on main and at 159.0.8154.112 and its issue 565837684. Why one phone showed a strip of page below the sheet stays unverified. Its other claims were not re-read, so its `verified` date stays.
- For #504: added to [tests generated from an OpenAPI description](api-description-tests.md) what Pydantic takes for a date, observed on Pydantic 2.14 and through Schemathesis. Its other claims were not re-read, so its `verified` dates stay.
- For #503: [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) says when `onNavigate` and a function it returns run and when SvelteKit takes focus away, from the types and the client source of SvelteKit 3.5.3, and that `onNavigate` also runs for a link to the present address, observed in Chromium and WebKit. Its other claims were not re-read, so its `verified` date stays.
- For #503: added [holding a modal dialog open while something is saved](closing-a-dialog.md), from the HTML, Fetch and DOM standards and MDN's compatibility data, and runs in Chromium 161 and WebKit 27.2. What Android's Back does on a real phone stays unverified.
- For #503: [checking the quality floor in a browser](quality-floor-checks.md) says that axe gives no answer while Playwright's clock is paused, observed in Chromium 161 and WebKit 27.2, and how the checks see what shows for a time only. Its other claims were not looked at again.

## 2026-12-24

- For #515: added [copying text from a web page on a phone](copying-text.md), from the drafts of the Clipboard API and of CSS's `user-select`, WebKit's blog and MDN, and runs in Chromium 161 and Playwright's WebKit. What Chrome on a real phone does stays unverified.
- For #502: [what a browser app sees when its login ends](browser-login-failure-modes.md) now says that a page restored from the back/forward cache fires `visibilitychange` before `pageshow`, from the HTML standard's text and WebKit's source and observed in Chromium 153 and 159; it had left this unverified. The page now names the code that rests on it. [Swiping between lists](swipe-between-lists.md) names the test in which both engines keep the chosen list in view when another goes. Their other claims were not re-read, so their `verified` dates stay.
- For #502: [moving between a screen and an entity's panel](sveltekit-hash-navigation.md) says that an optional parameter at the root leaves a named route its address, and that opening a panel does not run the page's `load` again, both observed on the notebook's own page, which now rests on it too. Its other claims were not re-read, so its `verified` date stays. [The generated API client](openapi-typescript-client.md), [the popover menu](popover-menu.md), [client component tests](client-component-tests.md) and [static testing](sveltekit-static-testing.md) name the page's files at their new place. [The platforms' look](cross-platform-look.md) and [the on-screen keyboard](on-screen-keyboard.md) say where the tablet layout is now and what a phone's panel covers.
- For #22: added to [tests generated from an OpenAPI description](api-description-tests.md) what building them showed on Schemathesis 4.36.5, still the version the page was written for: `ASGIClient` and the lifespan, dictionaries of known values, that a `default` answer hides an undeclared status, why shuffled runs differed, three more false positives, and that no network is used, from its documentation and source and observed. The page now names the test that rests on it, and [how FastAPI builds the OpenAPI document](fastapi-openapi.md) points to it. The claims on linters, oasdiff, stateful tests and the alternatives were not re-read, so the page's `verified` dates stay.
- For #451: [shared checks in FastAPI](fastapi-shared-checks.md) names the check for a member, which rests on it, and [one format for errors](http-api-errors.md) says what openapi-typescript makes of two problems at one status without a `discriminator`, observed on 7.13.0. Their other claims were not re-read, so their `verified` dates stay.
- For #451: added to [SQLite's constraints](sqlite-constraints.md) how a deferred composite key of a table to itself meets a move of a parent and its child, and to [changing an SQLite schema](sqlite-schema-migrations.md) how `op.add_column` writes and names a CHECK, both observed on SQLite 3.55.0. [Recognising a request that is sent again](recognising-a-repeated-request.md) names the code that rests on it. Their other claims were not re-read, so their `verified` dates stay.
- For #450: added to [Authelia 4.39](authelia.md) what the export of user identifiers holds, from the source of 4.39.28, and to [a container's data folder](container-data-folder.md) when a container sees that a single bound file was replaced, observed on Docker 29.9.3. Their other claims were not re-read, so Authelia's `verified` dates stay.
- For #449: added to [shared checks in FastAPI](fastapi-shared-checks.md) how a query parameter that no route declares can be refused, and what a request's route object lacks, observed on FastAPI 0.168.4. Its other claims were not re-read. [HTTP API design guidelines](http-api-design-guides.md) and [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) name the first routes that read the database; no claim changed.
- For #448: [copying, restoring and checking an SQLite database](sqlite-backup-and-blobs.md) says which errors a damaged database gives a backup, and when the next connection tidies up what a killed process left, both observed on SQLite 3.55.0; it names the restore as resting on it. Its other claims were not re-read, so its `verified` date stays.
- For #448: added to [a container's data folder](container-data-folder.md) what a lock on the folder (`flock`) does between containers, from its man page and runs on Docker 29.9.3. Its other claims were not re-read.
- For #279: [testing a FastAPI application in-process](fastapi-in-process-tests.md), [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) and [the authentication building blocks](python-web-auth-libraries.md) name the tests and the class that now have the login sessions. No claim about the outside changed.

## 2026-12-23

- For #279: added to [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) what the text of a SQLAlchemy error says of the parameters, and what `hide_parameters` leaves out, from SQLAlchemy 2.1.10's source and observed; and how to set `busy_timeout` before a `BEGIN IMMEDIATE`, observed. Its other claims were not re-read, so its `verified` dates stay.
- For #447: added [which SQLite commits survive a power loss in WAL mode](sqlite-commit-durability.md), from sqlite.org, the source of SQLite 3.55.0 and runs under `strace`. A `FULL` commit does make the earlier `NORMAL` ones durable, which decision 0011 had left unverified. No power was cut.
- For #446: added to [testing a FastAPI application in-process](fastapi-in-process-tests.md) that an async route can call `run_in_threadpool` itself, held by two tests of the login. That page and [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) now name the login as resting on them. Their other claims were not re-read, so their `verified` dates stay.
- For #446: added to [how SQLite types values](sqlite-values.md) that a CHECK of a moment has to compare with `IS`, since `=` lets through what `strftime` answers NULL to, and to [SQLite's constraints](sqlite-constraints.md) that a key to a missing table refuses every insert, both observed on SQLite 3.55.0. Added to [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) what SQLAlchemy's `before_cursor_execute` sees, from its docstring and observed. The first two pages, and [commit order and sequence numbers](database-commit-order.md), now name the code that rests on them. Their other claims were not re-read, so their `verified` dates stay.
- For #445: added to [copying, restoring and checking an SQLite database](sqlite-backup-and-blobs.md) in which header bytes a finished backup differs from its database, and to [building and checking a container image in CI](container-image-ci.md) when a container that is slow to start turns unhealthy, both observed. [Changing an SQLite schema](sqlite-schema-migrations.md) now says that the notebook runs its revisions in one database transaction. Their other claims were not re-read, so their `verified` dates stay.
- For #445: added to [changing an SQLite schema](sqlite-schema-migrations.md) that `transactional_ddl=True` makes several revisions one database transaction on the notebook's own engine, observed. Its other claims were not re-read, so its `verified` dates stay.
- For #444: added to [copying, restoring and checking an SQLite database](sqlite-backup-and-blobs.md) what the copy of a WAL-mode database says of itself and when it opens, what `quick_check` of it costs, what a read-only connection leaves behind, how `Connection.backup` meets a lock, and what a kill leaves, all observed on SQLite 3.55.0. The page now names the code that rests on it. Its other claims were not re-read, so its `verified` date stays.
- For #443: added to [building and checking a container image in CI](container-image-ci.md) that uvicorn raises the signal that stopped it again, so that only the lifespan's shutdown is sure to run, read in uvicorn 0.57.0's source and observed. [Testing a FastAPI application in-process](fastapi-in-process-tests.md) now says when this repository's application has a lifespan. Their other claims were not re-read.
- For #443: added to [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) what SQLite answers when it cannot use WAL, and that WAL does not work over a network file system. [A container's data folder](container-data-folder.md) now names the code that rests on it. Their other claims were not re-read, so their `verified` dates stay.
- For #443: added to [changing an SQLite schema](sqlite-schema-migrations.md) what Alembic's comparison of a database with the declared tables does not see on SQLite (STRICT, a primary key and the text of a CHECK among it), and when an unnamed CHECK is refused. Its other claims were not re-read, so its `verified` dates stay.
- For #443: added to [changing an SQLite schema](sqlite-schema-migrations.md) what a new file holds after its first revision fails, and that Alembic applies revisions without an ini file or a template; the page now names the code that rests on it. Its other claims were not re-read, so its `verified` dates stay.
- For #443: added to [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) what `PRAGMA query_only` refuses, how a SQLite without foreign keys answers the pragma, that SQLAlchemy closes a connection whose `connect` listener raises, and that under `autocommit=True` `commit()` leaves a `BEGIN IMMEDIATE` of one's own open; the page now names the code that rests on it, as do [SQLite's constraints](sqlite-constraints.md) and [changing an SQLite schema](sqlite-schema-migrations.md). Their other claims were not re-read, so their `verified` dates stay.
- For #441: added to [the API client's generated types and openapi-fetch](openapi-typescript-client.md) that `onResponse` is awaited and shares the answer's body with the call, and that an error's `Content-Type` plays no part in parsing it, from openapi-fetch 0.17.0's source and a run of the client's tests. The page's other claims were not re-read, so its `verified` dates stay.
- For #441: [shared checks in FastAPI](fastapi-shared-checks.md) and [one format for errors](http-api-errors.md) now say what this repository does since the login's refusals are problems and two tests walk the routes. Corrections about this repository, not new research: the pages' other claims were not re-read, so their `verified` dates stay.
- For #441: added to [a SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md) that a dependency of `frontend()`'s router can refuse a path, and for which methods it runs, and to [one format for errors](http-api-errors.md) that Pydantic's message can quote the input. Both pages, and [how FastAPI builds the OpenAPI document](fastapi-openapi.md), now say what this repository does. Their other claims were not re-read, so their `verified` dates stay.
- For #440: added to [the SQLite a Python 3.15 server gets in its container image](sqlite-in-the-image.md) how uv 0.14.0 upgrades an installed Python, what `only-managed` and manual downloads do, that uv checks a downloaded Python's hash, and which Python a CI run got, observed in place of an inference; and to [building, checking and publishing the image](container-image-ci.md) the shape of an image on uv's managed Python and where its certificate authorities come from. The pages' other claims were not re-read, so their `verified` dates stay.
- For #455: re-read the Authlib claims of [the authentication building blocks](python-web-auth-libraries.md) against Authlib 1.10.0's source, documentation and changelog; the page's other sections, and what it says of Authlib's own tests, were not re-read. Findings: Authlib now checks the discovery document's issuer, the ID token's audience and the userinfo's subject itself; a failed check raises an `OAuthError` of its own where a joserfc error came through before; the client id and secret are sent URL-encoded; up to five logins in progress are kept in the cookie; and it ships its own type hints. Corrected two claims: a callback carrying an `error` does not clear the stored login, and in 1.9.12 the Starlette client did remove older logins in progress when a new one started.
- For #392: added [a container's data folder](container-data-folder.md), on what a server can learn from it about a forgotten volume, from Docker's documentation, four applications and runs on Docker 29.9.3.
- For #391: added to [access tokens for programs](program-access-tokens.md) what a running Authelia 4.39.26 publishes about itself, which agrees with what the source of 4.39.28 says, and which claims identify a person (OpenID Connect Core §5.7). The correction of [Authelia 4.39](authelia.md) on 22 December covered two claims and was no check of the whole page, so its `verified` dates stay as they were. Dated what [one check for many routes](fastapi-shared-checks.md) says about this repository's own test.

## 2026-12-22

- For #429: added to [refusing colours and typefaces in Svelte components](stylelint-separation.md) why `client/package.json` overrides postcss-html's `domutils`, and when the override can go. The page's other claims were not re-read.
- For #391: added eight pages for the design of the API: [HTTP API design guidelines](http-api-design-guides.md), [published change feeds](published-change-feeds.md), [refusing a write when the resource changed](http-conditional-requests.md), [recognising a request that is sent again](recognising-a-repeated-request.md), [one format for errors](http-api-errors.md), [access tokens for programs](program-access-tokens.md), [shared checks in FastAPI](fastapi-shared-checks.md) and [tests generated from the API description](api-description-tests.md). Each was refuted a second time by an agent that had not written it, which corrected all but the change feeds. Findings: Chromium resends a POST by itself when a reused connection breaks before an answer; FastAPI's default 422 repeats what was sent, secrets included; Authelia's introspection does not compare a token's audience with the caller; adding paging later is called a breaking change by Google and Microsoft; a check's identifier parameter without `Path()` becomes a query parameter the caller controls on a route whose path does not name it. Authelia's behaviour was read in its source, not observed.
- For #391: corrected [Authelia 4.39](authelia.md) from the source read for [access tokens for programs](program-access-tokens.md): a public client cannot authenticate at the introspection endpoint with `none`, which the documentation gives as its default, and the source reads as issuing a refresh token in the device flow, which the documentation denies. The page's other claims were not re-read. [How FastAPI builds the OpenAPI document](fastapi-openapi.md) now points to the new pages for security schemes and declared errors.
- For #407: [Playwright browser tests, and how many combinations to run](playwright-browser-tests.md) now leaves which combinations the suite adopts to #423, which the audit of the tests filed, in place of the audit itself. A correction about this repository, not new research: the page's claims are unchanged.
- For #407: [Claude Code plugins a repository declares](claude-code-project-plugins.md) no longer says this repository declares the `pvliesdonk` marketplace; `.claude/settings.json` dropped it with the `test-practice` plugin. A correction about this repository, not new research: the page's claims about Claude Code and the marketplace are unchanged.
- For #165 (server half; #407 builds the skill on it): added [testing a FastAPI application in-process](fastapi-in-process-tests.md), and a testing section to [the authentication building blocks](python-web-auth-libraries.md), [how FastAPI builds the OpenAPI document](fastapi-openapi.md) and [the API client's generated types](openapi-typescript-client.md), whose other sections were not re-read: the refute pass, and the `verified` entry of 22 December 2026 on each of those three pages, cover only the new testing sections. From FastAPI 0.168.3's testing, async-tests, dependency-override, settings and WebSocket pages, Starlette 1.11.2's lifespan and test client pages and source, httpx2 2.18.1's transport docs and source, anyio 4.16.0's source, Authlib 1.9.12's docs and Starlette client tests, PyPI for respx, pytest-httpx, httpx2-pytest and pytest-httpx2, openapi-fetch 0.17.0's testing page, Pact's introduction and fit pages, PactFlow's schema-testing article and bi-directional page, and Robinson's consumer-driven contracts article, with runs in a scratch directory under this repository's size guard. Findings: `TestClient` starts a thread (anyio's blocking portal), so the guard refuses it in a small test, while `ASGITransport` passes; so does FastAPI's thread pool, so a small API test fails on a `def` route, a `def` dependency or override, or `app.frontend()`'s files; `ASGITransport` runs no lifespan and buffers a stream to its end; a `Secure` cookie comes back only on an `https` base URL; the fake login service has no tests of its own and no suite against a real one, while the fake clock shares one with `time.monotonic`; `make contract` with FastAPI's response validation is the provider-side check Pact describes as "provider contract testing", and nothing checks the client's hand-written answers against `schema.ts`, since `Response.json` takes `any`.
- For #165 (client half; #407 builds the skill on it): added [Vitest, Testing Library and Svelte 5 component tests](client-component-tests.md), [Playwright browser tests, and how many combinations to run](playwright-browser-tests.md) and [testing a SvelteKit 3 single-page app built with the static adapter and the hash router](sveltekit-static-testing.md), from Svelte 5.63.0's, SvelteKit 3.5.3's, Vitest 5.1.2's, Playwright 1.66.1's and jsdom 31.3.0's documentation at their tags, Testing Library's at db5ce1e, the Svelte CLI's at 88899ec, openapi-fetch 0.17.0's testing page, axe-core's README, Deque's 2021 study, GOV.UK's 2017 tool audit and its 2018 results page, W3C WAI and NIST SP 800-142, with runs at 2158cff. Findings: Svelte 5.63.0's delegated event handler and jsdom 31.3.0's frame scheduler (on a DOM change while an element has focus) set real timers, so the small-test guard refuses a jsdom component test tagged `small` that clicks or focuses, unless it fakes timers first, while one that only renders passed; SvelteKit documents no testing of its own; in the browser tests the quality floor held 80.9% of the summed test time, and its focus check 78% of the scheme tests' timed steps, 95% of that spent waiting for animations in `settled`; the colour scheme changes only colours, so of the floor's checks only axe's contrast and the focus check's colour comparison depend on it, while every check but field text and movement has an observed engine difference.
- For #407: ported seven pages from markdown-vault-mcp's
  `docs/design/reference/` at 6489ba4f7deca3a6dacca03d741fddcf7eb67942,
  researched there on 2026-12-09 and 2026-12-10:
  [test sizes, scopes and levels](test-sizes-and-levels.md),
  [unit test design, test doubles and flaky tests](unit-test-design-and-doubles.md),
  [pytest test-suite design](pytest-test-design.md),
  [Python property-based, coverage and mutation testing](python-property-and-coverage-testing.md),
  [OpenSSF Best Practices badge criteria on tests, CI and warnings](openssf-best-practices-testing.md),
  [CI pipeline design practice](ci-pipeline-design.md) and
  [GitHub Actions CI mechanics](github-actions-ci-mechanics.md). Their claims
  were not re-researched; each page's dates and sources are its own, and
  its `generated`, `verified` and `stale_after` fields are the source's,
  not verified again here. Where they depart from the source: what depends
  on each page here, this repository's test policy, criteria map and badge
  check on the OpenSSF page, and the test-practice plugin's wording for the
  integration-branches page this repository does not have.
- For #412: added to [checking the quality floor in a browser](quality-floor-checks.md) what installing WebKit's system packages on a GitHub runner costs, from this repository's CI runs, and the size of Playwright's image. CI now runs WebKit in that image.
- For #256: added [how GitHub stacks pull requests](github-stacks.md), from the `gh-stack` extension's documentation and source at 80b6d6e and this repository's own stacks. Chained bases are not a stack until they are linked; an unlinked chain merges each pull request into the branch below. The REST calls to list, read, create and extend a stack work from a cloud agent session, where GraphQL, which the extension needs, is refused.
- For #390: re-measured small writes during a one-step backup and `VACUUM INTO` (`synchronous` FULL and NORMAL) and reads by id in [when pictures in an SQLite database become slow](sqlite-pictures-at-scale.md) on SQLite 3.55.0 beside 3.46.1, at 500 and 1,000 pictures. The builds behave alike; NORMAL keeps writes under 0.14 s during a backup but not during `VACUUM INTO` (waits of 3 to 7 s). Added sqlite.org's account of what NORMAL gives up in WAL mode.
- For #390 (the image moves to uv's managed Python): re-ran every observation of [rules between and inside tables in SQLite](sqlite-constraints.md) on SQLite 3.55.0 (Python 3.15.3 in `ghcr.io/astral-sh/uv:0.13.17-trixie-slim`); each marker now names 3.46.1 and 3.55.0. Differences: an expression in `RAISE()`, `ADD/DROP CONSTRAINT ... CHECK` and `ALTER COLUMN ... NOT NULL` work on 3.55.0 and are syntax errors on 3.46.1; `ADD CONSTRAINT` for UNIQUE and FOREIGN KEY is a syntax error on both; unlike 3.53.1, 3.55.0 adds a CHECK that an existing row makes NULL. Everything else is unchanged.
- For #390: re-observed [how strictly SQLite types values](sqlite-values.md) on SQLite 3.55.0 (uv's Python 3.15.3 in `ghcr.io/astral-sh/uv:0.13.17-trixie-slim`) beside 3.46.1. Three results differ: STRICT tables type-check generated columns on 3.55.0; input below the millisecond at the end of a second clamps to .999 instead of rolling over; the `end of` and negative `weekday` modifiers work. The rest is the same on both.
- For #390: re-ran the observations of [text search that ignores case and accents](sqlite-text-search.md) on SQLite 3.55.0 beside 3.46.1. Differences: SQLite is built into uv's Python without the session extension or pre-update hook; `contentless_unindexed`, `locale` and `fts5_insttoken` exist only in 3.55.0; `secure-delete` on a contentless-delete table is an error in 3.55.0; the `integrity-check` message is worded differently. Matching, tokenizing and ranking are unchanged.
- For #390: re-ran every observation of [changing an SQLite schema over time](sqlite-schema-migrations.md) on SQLite 3.55.0 (Python 3.15.3 in `ghcr.io/astral-sh/uv:0.13.17-trixie-slim`). Only `ALTER COLUMN ... NOT NULL` and `ADD CONSTRAINT ... CHECK` differ from 3.46.1, working on 3.55.0; foreign keys during rebuilds, the AUTOINCREMENT loss, transaction handling and every tool's behaviour are unchanged.
- For #390 (the storage settings): extended [changing an SQLite schema over time](sqlite-schema-migrations.md) with one end-to-end run on SQLite 3.55.0, SQLAlchemy 2.1.10 and Alembic 1.20.1. A begin hook sending `BEGIN IMMEDIATE` over `isolation_level=None` gives one database transaction per revision; a migration engine with foreign keys off at connect, and a `foreign_key_check` gate in `on_version_apply`, rolled back a failing or orphaning revision completely; a batch rebuild kept STRICT, named constraints, the composite foreign key and an INTEGER PRIMARY KEY's next number, but dropped AUTOINCREMENT and its `sqlite_sequence` row.
- For #390: re-ran every observation of [how a FastAPI server in Python talks to SQLite](python-sqlite-access.md) on Python 3.15.3 with SQLite 3.55.0; every result matched SQLite 3.46.1, and the markers now name both releases.
- For #390: re-ran every observation of [copying, restoring and checking an SQLite database](sqlite-backup-and-blobs.md) on SQLite 3.55.0 beside 3.46.1; the behaviour is the same on both. New: `secure_delete` is off by default in uv's build, so a deleted BLOB stays in a backup-API copy until a `VACUUM`; the same writer commits about half as fast there at `synchronous=FULL` (cause not isolated); version notes for the WAL-reset fix, the 3.51.0 lock defences and `sqlite3_rsync`, whose program is in neither image.
- For #390 (semantic search, at the owner's request): added [semantic search
  with embeddings beside SQLite](semantic-search-embeddings.md), from
  markdown-vault-mcp's source and docs, sqlite-vec, Ollama 0.40.25's docs,
  the Qwen3-Embedding, EmbeddingGemma 1 and 2 and harrier cards, and the MTEB
  leaderboard's Dutch and multilingual retrieval scores, with runs in the
  image, in a throwaway Ollama container, and of markdown-vault-mcp with an
  endpoint that goes down, comes back and is swapped. Findings: vectors are
  derived and rebuilt on a change of model; brute force in numpy suffices at
  the notebook's scale; for "the session with the goblin" only EmbeddingGemma
  300m with its prompts ranked a bugbear text first, and a query instruction
  did not fix Qwen3-Embedding 0.6B; with its endpoint down, markdown-vault-mcp's
  keyword search answers but its default search raises, and its model
  identity leaves out the endpoint's address.
- For #390 (pictures): added [when pictures in an SQLite database become
  slow](sqlite-pictures-at-scale.md), from sqlite.org's Appropriate Uses,
  file format (overflow pages), temporary files, ATTACH, limits and
  page_size, with the BLOB pages moved from [copying, restoring and checking
  an SQLite database](sqlite-backup-and-blobs.md), which was retitled.
  Measured 10 to 5,000 phone pictures in the image pinned by digest against
  the same pictures as files. Findings: reads by id stay flat as the
  database grows; backup, `VACUUM INTO`, `integrity_check` and a folder
  copy grow linearly, past 10 s at about 450 to 950 pictures and past 60 s
  at about 2,600 to 6,300 on SATA SSDs; during any large copy, commits with
  `synchronous=FULL` stalled for seconds, and with `NORMAL` they did not.
- For #390 (which SQLite): added [the SQLite a Python 3.15 server gets in
  its container image](sqlite-in-the-image.md), from sqlite.org, Debian's
  archive and security tracker, docker-library/python, python-build-standalone,
  uv, PyPI, Alpine and Renovate's datasource docs, with each route observed
  in a throwaway image. Findings: Debian's trixie stays on 3.46.1 with no
  backport; uv's managed Python bundles 3.55.0 from uv 0.13.15 and loads
  extensions; the SQLite a managed Python carries follows the uv version.

## 2026-12-21

- For #390 (storing the whole domain model): added six pages, each
  observed in the server's image, `python:3.15-slim`, whose `sqlite3`
  links Debian's SQLite 3.46.1 (Python 3.15.1 under the locally cached tag,
  3.15.3 under the Dockerfile's digest; SQLite 3.46.1 under both), with the
  development host's Python 3.15.2 and SQLite 3.53.1 for contrast:
  - [rules between and inside tables](sqlite-constraints.md): composite
    foreign keys that carry a campaign id refused every cross-campaign write
    tried; a view over a table of versions takes writes through INSTEAD OF
    triggers but can be neither indexed nor a foreign key's parent;
    `INSERT OR REPLACE` and a rebuild's `DROP TABLE` delete CASCADE
    children;
  - [how strictly values are typed](sqlite-values.md): three behaviours
    differ between 3.46.1 and 3.53.1 (STRICT generated columns, input below
    the millisecond at the end of a second, `localtime` without a time
    zone); a UUIDv7 as a 16-byte BLOB sorts in creation order;
  - [text search that ignores case and accents](sqlite-text-search.md): only
    FTS5 ignores accents without an extension, ICU is not in the image, and
    no SQLite mechanism maps one letter to two (ß, æ, ĳ);
  - [changing the schema](sqlite-schema-migrations.md): a whole migration
    can be one database transaction, but Alembic's SQLite defaults leave a
    failed revision half applied, and a 12-step rebuild loses
    AUTOINCREMENT's high-water mark;
  - [how the server talks to SQLite](python-sqlite-access.md): under
    Python's `autocommit=False`, `PRAGMA foreign_keys=ON` does nothing and
    raises nothing, and `BEGIN IMMEDIATE` cannot be used;
  - [copying and restoring the database](sqlite-backup-and-blobs.md): a
    restarted step-wise backup holds the moment of its last restart; a
    restore with the old `-wal` beside the file mixes two databases and
    passes `integrity_check`; nothing inside the file marks a restored copy.
- For #390: settled the [unverified] claim in [keeping every earlier
  version of a row](keeping-earlier-versions.md) that a view of current
  rows over a table of versions takes writes, from the observation in
  [sqlite-constraints.md](sqlite-constraints.md); and qualified two claims of
  [commit order](database-commit-order.md) on backups and AUTOINCREMENT
  with what the new pages observed.
- For #296 (installing on a phone): added [installing a web app on a
  phone](web-app-install.md), from web.dev's install criteria, Chrome's
  post on them, the HTML standard, the manifest's Editor's Draft, Chromium's
  manifest and icon fetchers, WebKit's touch-icon links and the DevTools
  protocol. Finding: Chromium fetches the manifest without cookies unless
  the link says `use-credentials`, and its icons with them. Added Apple's
  guide to Web Clip icons for the iPhone's icon and its size, and a
  section on safe areas from CSS Environment Variables, CSS Round Display,
  Chrome's edge-to-edge guide and WebKit's post on iPhone X; what the
  bottom inset reads with the keyboard up stays unverified. After
  Claude's review of #386, added how Chrome on Android sends the icons
  for a WebAPK (Chromium's WebAPK proto builder, icon hashers and
  SimpleURLLoader): the launcher icon's bytes, from the bitmap it holds;
  its own fetch omits the cookie, and behind the login gets nothing.
- For #336 (WebKit locally): added how Playwright's WebKit runs on a Linux
  it does not support, from Playwright 1.66.1's Docker and system
  requirements pages and a run on Arch Linux. Corrected the same day:
  `SIGTERM` did not end the container after the whole suite, so the run
  removes it by name.
- For #336 (the floor in WebKit): extended [checking the quality floor in a
  browser](quality-floor-checks.md) with what Playwright's WebKit 27.2
  does differently, observed with probe specs: sizes in 64ths of a pixel,
  no box shadow on a button the platform draws, `:focus-visible` on the
  control a dialog focuses after a click, and the contrast axe leaves
  undecided under a sticky bar or a state layer, in both engines.
- For #339 (rows open the panel): extended [moving between a screen and
  an entity's panel](sveltekit-hash-navigation.md) with how SvelteKit
  3.5.3 resets focus after a navigation (only from `<body>`, before
  `afterNavigate`), read in its client source, and the panel's Back going
  back in the history after a row opened it.
- For #339 (the panel): added [moving between a screen and an entity's
  panel in SvelteKit's hash router](sveltekit-hash-navigation.md), from
  SvelteKit 3.5.3's types and its docs on optional parameters and shallow
  routing, and two throwaway Playwright probes in Chromium. Findings: one
  page at two addresses stays mounted across a link and the back button;
  `afterNavigate` reports `enter` on the first load; `goto`'s `replace`
  (formerly `replaceState`) leaves the history's length as it was; an
  address set on `location.hash` from script reloads the document.

- For #338 (the sheet): extended [the quality floor's checks](quality-floor-checks.md)
  from m3-svelte 7.3.0's `TextField` and probe specs on the sheet in
  Chromium with axe-core 4.14.1. Findings: axe leaves a filled text field's
  text and label undecided (`bgOverlap`, under the field's state layer)
  and an empty one's (`emptyValue`); `showModal()` makes the page
  behind inert without an `inert` attribute; m3-svelte's text field shows
  no focus ring; and the sheet's buttons measure a hair under 44 px while
  it rises.

- For #338 (the sheet): added [the on-screen keyboard and a popup that must
  stay in view on a phone](on-screen-keyboard.md), owed by the capture flow
  spec's §11, from CSS Viewport 1, CSS Values 4, CSSOM View, the
  VirtualKeyboard API draft and the HTML standard's dialog and focus
  sections; MDN's browser-compat-data and two of its pull requests; the
  Chrome 108 post and Chrome Platform Status; Apple's Safari 27.3 and 26.2
  release notes; WebKit's `interactive-widget` commits, its iOS focus code
  at main and open Bugzilla reports; Firefox's Bugzilla and pref list;
  Chromium's frame widget; the WICG visual-viewport explainer; the
  DevTools protocol; and m3-svelte 7.3.0's
  `BottomSheet`. Two scratch Playwright scripts observed the rest in
  Chromium 161 at Pixel 7 size, with a replica of the sheet. Findings that
  bear on the plan: at every browser's default the keyboard shrinks only
  the visual viewport, so a sheet fixed to the bottom sits behind it and
  `dvh` does not shrink; `interactive-widget` reaches iOS only in Safari
  27.3, a week old, with open `resizes-content` bugs; `BottomSheet`'s
  inline `max-height` of 480 px replaces the dialog's viewport cap, so a
  shorter viewport pushes Name off the top, and a drag that starts on any
  field shrinks it; whether iOS raises the keyboard for `autofocus` in a
  dialog opened from a tap stays unverified (#336); and the only headless
  stand-ins are a smaller window (`resizes-content`), page scale 2 (a
  smaller visual viewport), and a stubbed `visualViewport`.

- For #337 (swiping between lists): added [swiping between
  lists](swipe-between-lists.md), from CSS Scroll Snap 1 and 2, CSSOM View,
  CSS Overflow 3, Media Queries 5 and the HTML standard's inert subtrees,
  MDN's browser-compat-data and web-features' Baseline data, the WebKit
  blog for Safari 26.2, Chrome Platform Status, WebKit bug 190870,
  axe-core 4.14.1 at its tag, the DevTools protocol and Playwright's API
  pages. A scratch Playwright script observed the rest in Chromium 161
  at Pixel 7 size. Findings that bear on the plan: `scrollend` reaches
  Safari only in 26.2; a swipe starting over an inert panel still scrolls
  the container, but an in-view panel left inert cannot be scrolled
  vertically; a tapped tab's smooth scroll reports the lists in between;
  axe fails the container and the panel in view when that panel holds
  nothing tabbable, which `tabindex="0"` on each panel clears; and `Input.synthesizeScrollGesture` with touch input
  scrolls nothing in the headless shell, so tests swipe with
  `Input.dispatchTouchEvent`.

- For #337 (the lists as tabs): extended [checking the quality floor in a
  browser](quality-floor-checks.md) with what the floor met in m3-svelte's
  `VariableTabs`: a tab is a transparent radio button behind its label,
  which the target and focus checks now read through, and a field check that
  had counted radio buttons; and the ripple, animated by SMIL, which
  `getAnimations()` does not return and axe takes for an overlap. Marked the
  indicator's run under reduced motion in [looking at home on iPhone,
  Android and tablets](cross-platform-look.md) as observed, with Svelte's
  delegation of `oninput`. All observed in Chromium on the sample's page.

- For #335 (the look's separation): added [refusing colours and typefaces in
  Svelte components](stylelint-separation.md), from stylelint 18.2.0's rule
  pages, source and user guide at the tag, postcss-html 2.0.1 at its tag, and
  eslint-plugin-svelte 3.24.1's rule docs and source. A sub-agent swept the
  sources and ran stylelint in a clean directory; the claims the
  configuration depends on were re-found in the saved files (the named-colour
  list without `transparent`, exact matching in `property-disallowed-list`,
  postcss-html reading only `style` attributes, the exit codes). The clean
  run found a `<style lang="scss">` block skipped without `postcss-scss`,
  which the client only has by way of `svelte-eslint-parser`, so
  `svelte/block-lang` now requires plain CSS.

- For #335 (the quality floor's browser checks): added [checking the quality
  floor in a browser](quality-floor-checks.md), from Playwright's API pages,
  Selectors 4, the HTML standard's `focus()`, Web Animations 1, CSS
  Animations 2 and CSS Transitions 2, axe-core 4.14.1 at its tag, WCAG 2.2,
  Material's structure page and MDN. A sub-agent swept the sources; the
  quotes the checks depend on were re-found in the saved pages (axe's 24 px
  `minSize` and its disabled-by-default WCAG 2.2 rules still run by tag, the
  keyboard heuristic for `:focus-visible`, a finished animation kept in
  effect still being relevant, 2.4.13's 2 px perimeter). One finding changed
  the theme: m3-svelte draws keyboard focus as an animation's end state, so
  the reduced-motion rule now zeroes durations instead of removing
  animations, which had left a focused control with no ring.

## 2026-12-20

- For #334 (the top bar's menu): added [a menu opened from a button](popover-menu.md),
  from the WHATWG HTML standard (popover, user interaction, interactive
  elements, rendering), HTML-AAM, WAI-ARIA, CSS Containment, MDN's
  browser-compat-data, Safari's 17 and 18.3 release notes and WebKit's
  post, and jsdom 31.3.0 at its tag. A sub-agent swept the sources; the
  quotes the build depends on were re-found in the fetched pages (the
  `[popover]` UA rule, focus on hiding, the iOS tap-outside fix, the
  compatibility versions). Two findings shaped the change: `<details>` is
  not for menus and closes on neither Escape nor a tap outside, so the menu
  is a popover; and jsdom has no popover, so component tests reach the
  closed menu with `hidden: true`. Also noted in [design systems a Svelte
  5 client can build on](design-systems-for-svelte.md) that m3-svelte's
  `Menu` opens nothing by itself.

- For #333 (the client's look): recorded in [design systems a Svelte 5
  client can build on](design-systems-for-svelte.md) where the client
  departs from m3-svelte's documentation. Its theme script uses Material's
  2021 colour specification, which with the copper seed gives the colours
  the owner approved, where the 2025 one in the documentation's example
  gives others. It also installs no font package. Observed by generating
  both with the fork m3-svelte 7.3.0 installs.

- For #50 (the tab's icon): added [a browser tab's icon](browser-tab-icon.md),
  from the WHATWG HTML standard, Chrome Platform Status, Chromium, Firefox
  and WebKit source at the commits on main that day, Safari 26's release
  notes and WebKit's post on it, MDN and its compatibility data, and
  SvelteKit 3.5.3 as installed, with a build in a scratch copy of the
  client. Two findings shaped the change: the fallback page writes
  `%sveltekit.assets%` as a root path, so the link is `./favicon.svg`; and
  WebKit fetches icons with credentials "omit", so the icon answers without
  a login. A second reading by another agent re-found the quotes and
  narrowed about ten claims; it also found that WebKit's source suggests
  the cookie goes along anyway. Whether Safari on an iPhone shows the tab
  icon, and sends the cookie, stays `[unverified]` until a phone shows it.

- After the repository was renamed to `whatshisname` (#330): added the
  observations of the checks after a rename to
  [renaming a GitHub repository](github-repository-rename.md). Secrets, the
  environment, the ruleset, the old package's link, the Claude app's
  installation and the Scorecard publish all followed the rename;
  `github.repository` held the new name; SonarQube Cloud's binding followed
  without being re-selected. Without a login, single issues at the old
  address first answered 404 while the repository, its lists, files and
  pull requests redirected; a quarter of an hour later they redirected too,
  as the owner pointed out. Renovate's job log was not read.

- For #330 (name the app Whatshisname): added [renaming a GitHub
  repository](github-repository-rename.md), from GitHub's pages on renaming,
  transferring, the REST API, Actions' OpenID Connect tokens and contexts,
  the Container registry and package visibility, linking and deletion, app
  installations; SonarQube Cloud's binding and parameter pages; Renovate's
  hosted-app pages and its source at 55504c7; scorecard-action,
  scorecard-infra and Fulcio sources; and claude-code-action's token
  exchange. GitHub documents a rename in one short page, so what a rename
  keeps (secrets, rulesets, the package's link, the app's installation) is
  `[unverified]`, each with the check after the rename that settles it. A
  second reading by another agent re-found every quote; it narrowed about a
  dozen claims (the 5,000-download rule sends you to Support, the subject
  format still carries names, the Mend "disabled" status is not linked to
  Renovate's error in any source) and added the 2015 general-availability
  post and the REST API's `301` on "Get a repository". Later the same day, SonarQube
  Cloud's `api/navigation/component` showed that this project is bound and
  that its binding names the repository by its old address.

- For research issue #309, after the owner asked that the notebook feel at
  home on a mix of iPhones and Android phones and on tablets: added
  [looking at home on iPhone, Android and tablets](cross-platform-look.md),
  from Apple's Human Interface Guidelines (read through each page's JSON),
  Material 3 (read in a browser), Material 2's cross-platform page,
  Flutter's platform adaptations, the CSS Fonts 4 draft, MDN and its
  compatibility data, Chromium's and WebKit's source, Apple's font licence
  and review guidelines, WebKit's blog, and the m3-svelte, Konsta UI and
  Framework7 packages as published. A second reading by another agent
  re-found each claim; ten were corrected or narrowed (among them the HIG's
  tab limit and text sizes, Material's "consider" for 48 dp, that
  m3-svelte's `VariableTabs` also stops at five tabs, and that its
  `StandardSideSheet` is not exported), and three are now `[unverified]`.
  Nothing was rendered, and nothing on an iPhone's engine.

- For research issue #309 (what is the notebook's visual direction?): added
  [Claude Design after the standalone site closed](claude-design.md), from
  the changelog entry of 14 December 2026, two Help Center pages, the
  product page and Claude Code's artifacts page, with one observation of a
  remotely started Claude Code 2.1.353 session. Every quote was re-found in
  its page by a second reading; one claim changed on it (a published page
  can load typefaces from Google Fonts). Five claims stay `[unverified]`,
  among them whether `/design-sync` does anything for Svelte components and
  what a handoff to Claude Code contains. The page is due after three
  months, not six: the product moved this month and its help pages carry no
  date.
- For the same issue: added
  [design systems a Svelte 5 client can build on](design-systems-for-svelte.md),
  from the npm registry, the GitHub API, each project's documentation and
  the packages as published, unpacked and searched but not installed.
  Nothing was rendered in a browser. A second reading by another agent
  re-found every claim in its source or in the package; four claims were
  wrong and were corrected (what `applyTheme` does, daisyUI's count of
  properties, how many properties Svelte Material UI takes without Sass,
  and where m3-svelte names another host), and three that were true but not
  in a cited source are now `[unverified]`. The Material 3 guidelines
  themselves were not read and are owed before a token takes its value from
  them.
- For the same issue, a trial of m3-svelte 7.3.0 in a throwaway project
  added ten observations to that page: its sizes, its focus outline, its
  motion under reduced motion, its two colour schemes and what it fetches.
  It settled the page's open question on reduced motion (the library does
  not honour it in CSS; one rule in the application's stylesheet does).

## 2026-12-19

- For research issue #310 (what is the notebook's domain model?): added
  [keeping every earlier version of a row](keeping-earlier-versions.md),
  from Snodgrass's book, the 1998 consensus glossary, Kulkarni and Michels
  on SQL:2011, Fowler, Darwen's slides, and the documentation of SQLite,
  PostgreSQL 19, SQL Server, MariaDB, Envers, django-reversion, PaperTrail,
  SQLAlchemy-Continuum and Datomic, with one observation of Python's
  `sqlite3` on two versions. Every quote was re-found in the fetched page
  after the first reading. Ten claims stay `[unverified]`, among them what
  the book by Date, Darwen and Lorentzos says (only the slides were read),
  what the SQL standard says on ALTER TABLE, and whether Envers revision
  numbers follow commit order. With decision 0007, two lines of
  [commit order and sequence numbers](database-commit-order.md) that said
  the database was not chosen now say it is SQLite; no claim was
  re-researched.
- For research issue #13 (are change history and the live-update stream one
  mechanism or two?): added [resuming a server-sent event stream](server-sent-events-resume.md),
  from HTML §9.2 and FastAPI 0.168.1's docs and source, with one
  `TestClient` observation; [commit order and sequence numbers](database-commit-order.md),
  from the SQLite and PostgreSQL documentation, with two observations on
  SQLite 3.53.1; and [recording changes and sending them live](change-history-and-live-update-patterns.md),
  from Fowler, microservices.io, Replicache, Rails, Turbo, Electric and
  django-simple-history. Every quote cited as a source was re-found in the
  fetched page after the first reading; Electric's 409 and MDN's connection
  numbers were not, and stay `[unverified]`.
- With the proxy login removed (#283): repointed or dropped the pins of
  [Starlette's authentication middleware](starlette-authentication.md),
  [the ASGI root path](asgi-root-path.md) and
  [uvicorn's proxy headers](uvicorn-proxy-headers.md) that named its
  tests, and marked [Traefik's ForwardAuth](traefik-forward-auth.md) and
  [Authelia as the login](authelia-forward-auth.md) as depended on by
  nothing; no claim was re-researched.
- For the defence against forged requests (#281): added to
  [Starlette's authentication middleware](starlette-authentication.md) that
  neither Starlette 1.10.0 nor FastAPI 0.168.1 ships one, and what FastAPI's
  `strict_content_type` covers; added openapi-fetch 0.17.0's `createClient`
  `headers` to the [openapi-fetch page](openapi-typescript-client.md), from
  the installed source; pinned the custom-header and Fetch Metadata claims of
  [current best practice](browser-app-oauth-practice.md) to
  `tests/api/test_forgery.py`.
- For a page whose login has ended (#282): added openapi-fetch 0.17.0's
  `onResponse` middleware to the [openapi-fetch page](openapi-typescript-client.md),
  from its API docs and the installed source, and HTML §6.2's
  `visibilitychange` to [what a browser app sees when its login ends](browser-login-failure-modes.md);
  what a phone does when brought back to the foreground stays `[unverified]`
  until #284.
- For the notebook's own login (#280), extended
  [Python building blocks](python-web-auth-libraries.md) on Authlib 1.9.12's
  Starlette client: its transport seam, the errors `authorize_access_token`
  raises, the claims it checks by default (issuer from discovery, audience
  only through `azp`) and the `types-Authlib` stubs; corrected the claim that
  a new login deletes older state entries (it does not); each claim the code
  depends on is pinned by a test in `tests/api/test_oidc_login.py`.
- Added to [current best practice](browser-app-oauth-practice.md) what
  `Sec-Fetch-Mode` carries (Fetch Metadata WD 2026-09-21, §1.1, §2.2, §3);
  the mode of a script or `fetch()` is left `[unverified]`.
- Added to [Authelia 4.39](authelia.md) how a client secret is stored as a
  digest and generated, from the live documentation site (no version
  stated), marked for re-checking against the tagged docs.

## 2026-12-18

- Added five pages for research issue #267, on how a browser app should
  authenticate calls to its own API:
  [current best practice](browser-app-oauth-practice.md) (RFC 10017, RFC
  9700, draft-ietf-oauth-v2-1-18, RFC 6265bis-22, OWASP);
  [Authelia 4.39](authelia.md) (v4.39.28 docs and source, carrying over an
  earlier pass's `curl` observations of the owner's deployment, not re-run);
  [Python building blocks](python-web-auth-libraries.md) (FastAPI 0.168,
  Starlette 1.10.0, Authlib 1.9.12 and others, with scratch probes);
  [SvelteKit login libraries](sveltekit-auth-libraries.md) (better-auth
  1.7.31, `@auth/sveltekit` 1.11.3, Lucia, oidc-client-ts 3.5.0); and
  [what a browser app sees when its login ends](browser-login-failure-modes.md)
  (WHATWG Fetch, HTML and WebSockets, WebKit, RFC 8628).
- Added [Authelia as the login behind Traefik's ForwardAuth](authelia-forward-auth.md)
  for the deployment example (#245): Authelia v4.39.26's Traefik
  integration, access-control and trusted-header pages, with the bypass
  rule's precedence as seen on the owner's host.
- Added [Serving an ASGI application under a path prefix a proxy strips](asgi-root-path.md)
  for #42: the ASGI spec on `root_path`, uvicorn's `--root-path` since
  0.26.0, Starlette's `get_route_path`, FastAPI's docs page and `servers`,
  observed with the server under uvicorn before and after the fix.
- Observed the README's prefix labels on the owner's Traefik and Authelia
  ([Traefik's ForwardAuth middleware](traefik-forward-auth.md)): the login sees
  the prefixed address, and the strip and the router's match work as written.
- Extended [A SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md)
  for serving under a path prefix (#262): SvelteKit 3.5.3's router types
  and render source on hash routing, and builds observed with it.
  Added unverified claims to [Traefik's ForwardAuth middleware](traefik-forward-auth.md)
  on PathPrefix, StripPrefix order and RedirectRegex, to confirm at deployment.
- Extended [Building, checking and publishing the server's container image](container-image-ci.md)
  for the CI image job (#242): Docker's page on sharing an image between
  jobs, `docker save` and `docker load`, and what `docker compose up
  --no-build --pull never` does with a missing image, observed locally;
  and GitHub's rules on which runs can restore which caches; GitHub's
  `needs` rule and actions/runner#2205, for the publish job (#259).
- Corrected the same page after the first publish: the package, linked to a
  public repository, was public from the start, observed with an anonymous
  pull; GitHub's page says a first package is private.
- Added [Starlette's authentication middleware](starlette-authentication.md)
  and [Traefik's ForwardAuth middleware and the headers it passes on](traefik-forward-auth.md)
  for the login (#241), from Starlette 1.10.0's docs and source and from
  Traefik's ForwardAuth page and v3.8.3 source. The page is silent on a
  client-sent header when the login service sends none; the source removes
  it.
- Added [uvicorn's proxy headers and the client address an application sees](uvicorn-proxy-headers.md)
  for the login (#241), from uvicorn's settings and deployment pages, its
  0.57.0 source, and a scratch ASGI app asked with and without
  `X-Forwarded-For`.
- Added [How FastAPI builds the OpenAPI document](fastapi-openapi.md) and
  [The API client's generated types and openapi-fetch](openapi-typescript-client.md)
  for the review of the `changing-the-api` skill (#166). Sources: FastAPI's
  docs and 0.168.1 source, openapi-typescript 7.13.0 and openapi-fetch
  0.17.0 source and changelogs, and scratch documents run through both.

## 2026-12-17

- Added [GitHub squash merges and the sign-off line](github-squash-sign-off.md)
  for the sign-off check (#213), from GitHub's pages on merges, squashing
  and the sign-off policy, and from squash commits already on `main`.
- Recorded in [GitHub Actions deployment environments](github-environments.md)
  what the first `protection.yml` run after #94 showed: the environment is
  created without a branch policy, and the repository secret still answers.
  `RELEASE_TOKEN` stays a repository secret (#220).
- Added [GitHub Actions deployment environments](github-environments.md)
  for keeping `RELEASE_TOKEN` to `main` (#94), from GitHub's environments
  reference and its REST pages for environments and branch policies.
- Extended [GitHub repository rulesets](github-rulesets.md) with code
  scanning merge protection (#78), from GitHub's REST reference and its page
  of available rules, and observed which tools' alerts are open on `main`.
- Extended [GitHub repository rulesets](github-rulesets.md) with pinning a
  required check to an app (#117) and strict status checks (#129), and
  [Renovate](renovate.md) with `rebaseWhen`, read from Renovate's
  configuration options, for the strict check.
- Added [GitHub repository rulesets, as the protection files use them](github-rulesets.md)
  for the owner's bypass (#93): the bypass modes from GitHub's REST
  reference and its guide to creating rulesets, and the live bypass read
  with `current_user_can_bypass`. The other protection issues of the
  Foundation stack extend it.
- Revised [A SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md):
  the cache rule now reads the answer's `Content-Type`, not the request's
  `Accept`, after the earlier copy of FastAPI's navigation test was found
  to differ from it on a quoted quality. Read RFC 9110 section 15.4.5 and
  RFC 9111 sections 3.2 and 4.3.4 on what a 304 carries and what a cache
  keeps, which is why every 304 now gets `no-cache`. Re-observed with
  `curl`.

## 2026-12-16

- Added [REUSE, the specification and the tool that check each file's copyright and licence](reuse.md)
  for the licence-header check (#26), which the foundation design left at
  "check first: whether the REUSE tool fits both languages and generated
  files". Read the REUSE Specification 3.3, its FAQ, and the reuse-tool
  README and changelog. Observed `reuse lint` 6.3.0 on this repository
  before and after the change, with a header-less probe file and after
  regenerating the client's build and API types.
- Added [Building, checking and publishing the server's container image](container-image-ci.md)
  after the CI image job of #204 failed at Docker Hub's token endpoint with
  the hosted runners' own credential. Five questions researched in parallel
  from Docker's, GitHub's, AWS's, Google's, Renovate's, uv's, uvicorn's and
  FastAPI's docs, BuildKit's source and registry API calls, then a separate
  refute pass that corrected eleven claims. It moved the image build out of
  Foundation's CI gates.
- Extended [claude-code-action](claude-code-action.md) with the action's
  commits: the author it configures, the `Co-authored-by` trailer its prompt
  asks for, and the sign-off it does not ask for. Read from `action.yml`,
  `git-config.ts`, `create-prompt/index.ts` and `git-commit.sh` at the
  pinned commit. No commit by the action exists on this repository yet.
- New: [A SvelteKit single-page build served by a Python server](sveltekit-spa-served-by-python.md),
  for #20, the third first reference page of the foundation design
  (section 9). Read SvelteKit's single-page, adapter-static and
  configuration pages, FastAPI's frontend page, Starlette's static files
  page, RFC 9111 and RFC 8246, and the installed sources of SvelteKit
  3.5.3, FastAPI 0.168.1 and Starlette 1.10.0. Observed the build's
  contents, its hashed names across two builds, a spike of
  `app.frontend()`, the server's answers with `curl`, and Chromium's
  Accept headers and a full page load through the server alone. The refute
  pass replaced two claims first written from expectation (that names
  change between builds, which Accept a script sends) with observations.
- Then revised it when the server moved to FastAPI's `app.frontend()`:
  the first version weighed that helper as it comes against a hand-made
  server, not against the helper with small fixes. Renamed the fallback
  `index.html`, recorded why SvelteKit's warning does not apply while
  nothing is prerendered, and re-observed every answer with `curl`, a
  conditional request and Chromium. Dropped the claims about Starlette's
  `StaticFiles` options, which the project no longer uses directly.
- Then corrected the cache rule after a security review: a navigation to a
  missing chunk's name got the page marked `immutable`. Observed with
  `curl`, fixed by reading the request rather than the path alone, and
  added `Vary: Accept`; the RFC 9111 claim about `Vary` is left
  `[unverified]`.
- New: [Pull request size and review effectiveness](pull-request-size.md),
  for #70, ported from markdown-vault-mcp (1f2cca556), where it was
  researched on 2026-10-17. Departures: this repository's dependents only,
  no count of the sibling's directory, the date rpg-tracker adopted the
  limits, and how the file cap reads for a change across the server and
  the client.
- Then re-ran the refute pass on every claim against its source, so the
  page's verification is this repository's own, and promoted it to
  `stable`. Read the Google, kernel, Chroma, Anthropic, Claude Code,
  SmartBear and LinearB pages, the arXiv HTML of Kudrjavets 2022, SWE-bench
  (v3), Multi-SWE-bench (v1) and SWE-Bench Pro (v2), and the PDFs of Bosu
  2015, the MSR-TR-2016-27 appendix, Sadowski 2018, Rigby and Bird 2013,
  Herzig 2013 and di Biase 2019. Corrected: Google's five ways to split
  (not four), its "often useful" planning advice and "typical response" to
  a very large CL, the file-deletion quote, the kernel's "two or more
  patches" and its series rule; Kudrjavets's figures and which data each
  quote describes; the MacLeod source, which is the report's appendix.
  Claude Code's best-practices page no longer says that performance
  degrades as context fills or that a one-sentence diff needs no plan, so
  that claim now quotes what the page says, and the rule no longer
  credits it with the one-sentence test. Graphite's post returned 404, so
  its figures are now `[unverified]`, beside the Cisco study's; the rule
  relies on neither. Next review: 2027-06-16.

## 2026-12-15

- New: [Claude Code plugins a repository declares](claude-code-project-plugins.md),
  for #192. Read the settings, settings reference, plugin loading,
  organization, discover, Anthropic marketplaces, code intelligence,
  components and cloud environments pages on code.claude.com, and the
  `pyright-lsp` README. Observed the LSP tool's definition lookup with the
  plugin at user level. The refute pass re-read the install, trust and
  cloud claims; a session with only the repository's declaration is left
  to #36. Then, on review: read both declared marketplaces'
  `marketplace.json` at their current commits for the marketplace and
  plugin names, and observed the review workflow's run on the PR with the
  file present.
- Observed: [claude-code-action's subprocess isolation and Claude Code's
  sandbox](claude-code-action.md), for #185: the code-review skill does not
  follow REVIEW.md while the scrub is set, observed locally; why is marked
  unverified. The page's opening now says the workflows use neither the
  scrub nor the sandbox, by decision 0004.
- Extended: [Renovate's auto-merge, release age, custom managers and commit
  author](renovate.md), for #182. Read `enabled` and `pruneStaleBranches`
  on the configuration options page; added the section Disabled updates.
  The refute pass re-read both entries.
- Observed: [Renovate's auto-merge, release age, custom managers and commit
  author](renovate.md), after the hosted app's first run on the merged
  stack (#172, #173, #174). The `matchManagers: ['custom.regex']` claim,
  unverified until then, is now observed on #178, and the auto-merge and
  sign-off claims gained the run's pull requests and commits as evidence.
- New: [claude-code-action's subprocess isolation and Claude Code's sandbox](claude-code-action.md),
  for #176. Read the action's `action.yml` and `docs/security.md` at the
  pinned commit and Claude Code's env-vars and sandbox-setup pages; observed
  the failure in the review runs on #172 and #173. The refute pass re-read
  each sourced claim in the pages' Markdown and the action's source; the
  claim that the scrub alone requires the sandbox is marked unverified,
  because no page says so. Next review: 2027-06-15.
- New: [Renovate's auto-merge, release age, custom managers and commit
  author](renovate.md), for #87 and #146. Read Renovate's configuration
  options (`platformAutomerge`, `minimumReleaseAge`,
  `minimumReleaseAgeBehaviour`, `platformCommit`, `gitAuthor`,
  `enabledManagers`), the automerge and minimum-release-age pages, the regex
  manager, the npm datasource and the GitHub platform page; observed the
  author of the hosted app's commit on #131. The refute pass narrowed two
  claims to what the pages say, and marked one unverified: that
  `matchManagers` matches `custom.regex`. Next review: 2027-06-15.

## 2026-12-13

- New: [SonarQube Cloud analysis from CI](sonarqube-cloud-ci-analysis.md),
  for #24. Read SonarQube Cloud's pages on JavaScript/TypeScript and Python
  coverage, the coverage parameters, GitHub Actions, the parameters not
  settable in the UI, quality gates, pull-request analysis and the
  JavaScript language page; observed the scan in CI on pull request #83,
  with a passing gate, a gate failed on purpose, and a run without the
  token. The refute pass re-read each sourced claim in the pages' Markdown;
  two claims were narrowed to what the pages say, and two that no page or
  run settles are marked unverified. After review, the job fails on a
  missing token unless the pull request comes from a fork; both paths were
  observed, the fork one with the fork test forced (#90). Next review:
  2027-06-13.
- New: [OpenSSF Best Practices badge criteria](openssf-best-practices-criteria.md),
  for #31, carried over from the research for PR #73: the passing, silver
  and gold criteria pages, the all-levels page and the criteria discussion
  on bestpractices.dev, with 67, 55 and 23 criteria. The refute pass fetched
  the three criteria pages again and compared every quoted criterion, 145 of
  145, for equality with its page's text, markings and section heading, and
  read the discussion and all-levels pages again. Seven quotes were wrong
  and are fixed: `updateable_reused_components` (silver) stopped halfway,
  after "; or", and six carried a stray space before a `)`, `,` or `.`
  where a link ended (`tests_documented_added`, `crypto_password_storage`,
  `dco`, `version_tags_signed`, `build_reproducible`, `license_per_file`).
  The counts, the sixteen short names that recur
  across levels, the absence of `{Future}`, and the claims on how the
  criteria work (against the discussion page) held. Next review: 2027-06-13.
- The bundle starts empty, with `index.md` and this log (#31).
