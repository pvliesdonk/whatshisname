---
type: Reference
title: How a browser keeps text that is not saved
description: "Which browser storage keeps text over a reload, a closed tab, a login on another site and the end of the browser; when a write is on the disk in Chromium and WebKit; which events a phone's browser fires before it goes; what deletes the text, how a refusal shows, and who else can read it."
subject_version: "WHATWG HTML and Storage (living, 21 Dec 2026); Chromium main at be712a57fe7f; WebKit main at d8e21fca1191 and its branches up to Safari 27.3; SvelteKit 3.7.0; observed in Chromium headless shell 161.0.8219.4, Chromium 153.0.8010.12 and Playwright 1.66.1's WebKit 27.2"
valid_for: "Safari on iOS 18 to 27.3, Chrome 161 on Android and desktop, SvelteKit 3.x; a moving target, last checked 25 December 2026"
generated:
  by: process:researching-references
  at: 2026-12-25T18:30:00+00:00
stale_after: 2027-06-25T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-25T18:42:00+00:00
status: stable
sources:
  - id: html-storage
    title: "WHATWG HTML, §12 Web storage"
    resource: https://html.spec.whatwg.org/multipage/webstorage.html
    accessed: 2026-12-25
  - id: html-lifecycle
    title: "WHATWG HTML, Unloading documents"
    resource: https://html.spec.whatwg.org/multipage/document-lifecycle.html
    accessed: 2026-12-25
  - id: html-browsing
    title: "WHATWG HTML, persisted user state restoration"
    resource: https://html.spec.whatwg.org/multipage/browsing-the-web.html
    accessed: 2026-12-25
  - id: storage
    title: "WHATWG Storage Standard"
    resource: https://storage.spec.whatwg.org/
    accessed: 2026-12-25
  - id: idb
    title: "W3C Indexed Database API 3.0, Editor's Draft"
    resource: https://w3c.github.io/IndexedDB/
    accessed: 2026-12-25
  - id: idb-relaxed
    title: "Chrome for Developers, IndexedDB durability mode now defaults to relaxed"
    resource: https://developer.chrome.com/blog/indexeddb-durability-mode-now-defaults-to-relaxed
    accessed: 2026-12-25
  - id: lifecycle
    title: "Chrome for Developers, Page Lifecycle API"
    resource: https://developer.chrome.com/docs/web-platform/page-lifecycle-api
    accessed: 2026-12-25
  - id: webapk
    title: "web.dev, WebAPKs on Android, Managing storage and app state"
    resource: https://web.dev/articles/webapks
    accessed: 2026-12-25
  - id: persist
    title: "web.dev, Persistent storage"
    resource: https://web.dev/articles/persistent-storage
    accessed: 2026-12-25
  - id: mdn-quota
    title: "MDN, Storage quotas and eviction criteria"
    resource: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
    accessed: 2026-12-25
  - id: mdn-local
    title: "MDN, Window localStorage property"
    resource: https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
    accessed: 2026-12-25
  - id: bcd
    title: "MDN browser-compat-data at 7944de4fe6be: api/Window.json, api/Document.json, browsers/safari_ios.json"
    resource: https://github.com/mdn/browser-compat-data/tree/7944de4fe6bee415fe9a593b2dc58428181bc292
    accessed: 2026-12-25
  - id: cr-local
    title: "Chromium, components/services/storage/dom_storage: local_storage_impl.cc, storage_area_impl.cc, dom_storage_constants.h, the LevelDB files"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/components/services/storage/dom_storage
    accessed: 2026-12-25
  - id: cr-blink
    title: "Chromium, third_party/blink/renderer/modules/storage: cached_storage_area.cc, storage_area_map.cc, storage_area.cc, dom_window_storage.cc"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/third_party/blink/renderer/modules/storage
    accessed: 2026-12-25
  - id: cr-android
    title: "Chromium, chrome/android: ChromeActivity.java, ChromeActivitySessionTracker.java; and the flush they call, profile_manager_utils.cc and storage_partition_impl.cc"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/chrome/android/java/src/org/chromium/chrome/browser
    accessed: 2026-12-25
  - id: cr-profile
    title: "Chromium, chrome/browser: profiles/profile_impl.cc, storage/persistent_storage_permission_context.cc"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/chrome/browser
    accessed: 2026-12-25
  - id: cr-quota
    title: "Chromium, components/services/storage/public/cpp/quota_client_type.h"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/components/services/storage/public/cpp
    accessed: 2026-12-25
  - id: cr-forms
    title: "Chromium, html_form_control_element_with_state.cc"
    resource: https://github.com/chromium/chromium/tree/be712a57fe7f58942b2ee6beff641fe0d490f92a/third_party/blink/renderer/core/html/forms
    accessed: 2026-12-25
  - id: wk-storage
    title: "WebKit, NetworkProcess/storage: SQLiteStorageArea.cpp, LocalStorageManager.cpp, SessionStorageManager.cpp, NetworkStorageManager.cpp"
    resource: https://github.com/WebKit/WebKit/tree/d8e21fca1191590f19ad135448892b63e175a221/Source/WebKit/NetworkProcess/storage
    accessed: 2026-12-25
  - id: wk-page
    title: "WebKit, WebProcess/WebStorage/StorageAreaMap.cpp and WebCore/page/LocalDOMWindow.cpp"
    resource: https://github.com/WebKit/WebKit/tree/d8e21fca1191590f19ad135448892b63e175a221/Source/WebKit/WebProcess/WebStorage
    accessed: 2026-12-25
  - id: wk-itp
    title: "WebKit, NetworkProcess/Classifier/ResourceLoadStatisticsStore.cpp, on main and on the branches safari-7617 to safari-7626.1.17.18"
    resource: https://github.com/WebKit/WebKit/tree/d8e21fca1191590f19ad135448892b63e175a221/Source/WebKit/NetworkProcess/Classifier
    accessed: 2026-12-25
  - id: wk-30
    title: "WebKit commit 274398@main (9 February 2024), bug 265598"
    resource: https://github.com/WebKit/WebKit/commit/45061230013728ec9c4900b01b12af26dc592b4b
    accessed: 2026-12-25
  - id: wk-relax
    title: "WebKit commit 329670@main (10 December 2026), bug 293793"
    resource: https://github.com/WebKit/WebKit/commit/e5f335313225d01d505a223272d2cd326833b0ff
    accessed: 2026-12-25
  - id: wk-tp
    title: "WebKit, Tracking Prevention in WebKit"
    resource: https://webkit.org/tracking-prevention/
    accessed: 2026-12-25
  - id: wk-2020
    title: "WebKit blog, Full Third-Party Cookie Blocking and More (24 March 2020)"
    resource: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
    accessed: 2026-12-25
  - id: wk-policy
    title: "WebKit blog, Updates to Storage Policy (10 August 2023)"
    resource: https://webkit.org/blog/14403/updates-to-storage-policy/
    accessed: 2026-12-25
  - id: kit-docs
    title: "SvelteKit documentation, Snapshots"
    resource: https://svelte.dev/docs/kit/snapshots
    accessed: 2026-12-25
  - id: kit-src
    title: "SvelteKit 3.7.0 as installed, src/runtime/client/client.js and snapshots.js"
    resource: https://github.com/sveltejs/kit/tree/@sveltejs/kit@3.7.0/packages/kit/src/runtime/client
    accessed: 2026-12-25
---

# How a browser keeps text that is not saved

What a page can rely on when it keeps text a user has typed and the server
does not have yet: where to put it, when to write it, what can still lose
it, and who else can read it. It is about Chrome on Android and Safari on
iOS first.

## Scope

- Covers: `localStorage`, `sessionStorage` and, as far as needed to choose, IndexedDB; the page's last events; private browsing, storage pressure and Safari's own deletion; two tabs; SvelteKit's snapshots and the browser's own restoring of fields.
- Does not cover: what the notebook keeps and says (#508 decides that, and [The look](../look.md) describes it); cookies and the login itself ([what a browser app sees when its login ends](browser-login-failure-modes.md)); text over many megabytes.
- Depended on by: `client/src/lib/kept-texts.svelte.ts`, which keeps what is typed and not saved in a panel, in the sheet that adds an entity and in the one that corrects one, a correction of an entry ([#508](https://github.com/pvliesdonk/whatshisname/issues/508)), the name of a member who is being added, with the user chosen for them or the username that they are to wait for, the correction of a member's name ([#733](https://github.com/pvliesdonk/whatshisname/issues/733)), that of a campaign's name and the number of its first session, the name and checkbox of a list that is being added and the correction of a list's ([#734](https://github.com/pvliesdonk/whatshisname/issues/734)), the campaign that an admin is making, with its first member ([#735](https://github.com/pvliesdonk/whatshisname/issues/735)), `client/src/lib/session-choice.svelte.ts`, which keeps an answer in `localStorage`, `client/src/lib/last-campaign.ts`, which keeps there which campaign was open last, and `client/src/lib/login.svelte.ts` a place in `sessionStorage`, which the layout, `client/src/routes/+layout.svelte`, passes in.

**How it was observed.** Throwaway pages on `http://localhost`, driven by Playwright 1.66.1 on Linux, with a profile on disk unless said otherwise, on 25 December 2026. "Both engines" are Chromium headless shell 161.0.8219.4 and Playwright's own WebKit 27.2. That WebKit is not Safari, and neither ran on a phone. A claim from an engine's source says what the code does at the revision named above, not what a released browser on a phone was seen to do.

## Claims

### Which storage lasts how long

- `localStorage` is one store for the whole origin: it "spans multiple windows, and lasts beyond the current session". `sessionStorage` belongs to one tab and one origin: every application on that origin opened in the tab reads and writes the same one. [source: html-storage] [source: storage]
- `sessionStorage` survives a reload and a visit to another site and back in the same tab, and another tab does not see it. [observed: both engines, a value written, then a reload, another origin and back, and a second tab]
- `sessionStorage` is cleared when its tab is closed, unless the browser can reopen the tab. [source: storage]
- `sessionStorage` does not outlive Chrome on Android: "On Android, Session Storage doesn't support restore. So, we always clear session storage on open." [source: cr-profile] So text kept there is gone when the system ends Chrome in the background and the user comes back.
- WebKit holds `sessionStorage` in memory only, in its network process. [source: wk-storage] So it goes when the system ends Safari. [unverified] Inferred from that; ending Safari on an iPhone and reopening the tab would settle it.
- Whether `sessionStorage` survives when Chrome on Android discards one tab and itself goes on. [unverified] A phone short of memory would settle it.
- `localStorage` survived a normal close of the browser, the last write included. [observed: both engines, closed right after a write and started again on the same profile]
- A crash of one tab loses nothing that `setItem` was given: the page hands each write to another process at once. [source: cr-blink] [source: wk-page] After one, another tab read the last write. [observed: Chromium 161, a tab sent to chrome://crash]
- IndexedDB lasts as long as `localStorage` and holds far more, but every step is asynchronous, so a write begun as the page goes can be lost. [observed: both engines, a write started in each of the last events; leaving for another site, Chromium kept only the one from beforeunload and WebKit none, while localStorage kept every write from pagehide and visibilitychange]
- The Cache API and the origin private file system are asynchronous for a page too, and offer nothing here that the others lack. [unverified] A judgement; neither was tried.

### An installed app and the browser

- On Android an installed web app and Chrome share one store: "Chrome uses the current profile to store any data, and it will not be segregated away", and "any client side storage is accessible". Clearing the site's data in Chrome clears the app's too. [source: webapk]
- On iOS a home-screen app's data is "kept isolated from Safari". [source: wk-tp] So text typed in Safari does not show in the app, nor the other way round. Only cookies are copied, once, at the install ([home-screen apps](browser-login-failure-modes.md)).
- Whether a home-screen app on iOS comes back to the same `localStorage` after a login on another site that opened over it. [unverified] A login inside the app on an iPhone would settle it.

### When a write is on the disk

- `setItem` returns once the page's own copy has changed. The disk comes later, and no event or answer says when. [source: cr-blink] [source: wk-page]
- **Chromium** commits 5 seconds after the first change that waits, and at most 60 times an hour, counted from when the store was opened. [source: cr-local] So a change after a pause is on disk in 5 seconds, and steady typing gets one commit a minute once the commits so far reach the minutes since then.
- Writing every 100 ms into a fresh browser, commits came at 5.3, 60.2 and 120.1 seconds. [observed: Chromium 161, the profile's files searched for the last write during 150 seconds]
- When the browser was killed after 40 seconds of that, all that was written after the commit at 5.3 seconds was gone: 402 writes made, the 51st found. [observed: Chromium 161, SIGKILL]
- Chromium also commits at once when the last page that uses the store goes. [source: cr-local]
- Chrome on Android commits when it leaves the foreground: when its last activity stops, it flushes the stores of every profile, and with a feature flag on already when the activity is paused. [source: cr-android] So the minute is for a crash while the user types, not for switching apps. [unverified] Read in the source; not tried on a phone.
- **WebKit** commits half a second after the first change that waits. [source: wk-storage] Commits came about every 0.5 seconds, and a kill of the browser lost at most that. [observed: WebKit 27.2, SIGKILL after 12 seconds of writing every 100 ms]
- WebKit also commits before the system suspends its network process. [source: wk-storage]
- A loss of power can cost more than a crash of the browser: Chromium does not ask the disk to finish a commit, and WebKit does not ask for a full flush by default. [unverified] Inferred from the default write options and SQLite settings in the two sources.
- A page cannot make `localStorage` commit sooner. IndexedDB can ask for it with `durability: "strict"`; Chrome's default has been `relaxed` since version 121. [source: idb] [source: idb-relaxed]

### When to write

- Of the last events, the change to `hidden` is the one to use: it is "often the last state change that's reliably observable by developers (this is especially true on mobile, as users can close tabs or the browser app itself, and the beforeunload, pagehide, and unload events are not fired in those cases)". [source: lifecycle]
- A discarded tab gets no event at that moment, and no script runs in it. [source: lifecycle] It was hidden before.
- Safari on iOS has no `beforeunload`, and no Safari has `freeze`. `pagehide` is everywhere; `visibilitychange` also fires on leaving a page since Safari 14.1. [source: bcd]
- Whether Safari on iOS sends the change to `hidden` when the user switches to another app or locks the phone. [unverified] No source read here says it for iOS; a page that notes each event would settle it.
- On leaving a page, `pagehide` comes first, then `visibilitychange` to `hidden`. [source: html-lifecycle]
- A synchronous write to `localStorage` in `pagehide` or in `visibilitychange` was kept, on leaving for another site and on closing the tab. [observed: both engines]
- No event comes before a crash, so only a write made earlier helps there. [unverified] It follows from what a crash is; no source says it.
- One write per keystroke is cheap at any length a person types. `setItem` took under 0.1 ms in the middle case and at most 0.2 ms for texts of 200 to 20,000 characters, and at most 0.8 ms for 200,000. [observed: Chromium 161 on a desktop computer] WebKit's clock counts whole milliseconds and gave 0, at most 1. [observed: WebKit 27.2, the same]
- What it costs on a phone. [unverified] A trial with a long entry would settle it.
- Waiting before writing gains little and adds its own delay to the one of the engine, also when a tab crashes. [unverified] Inferred from the claims above.

### What deletes it

- **The user** clears the site's data, or all of it. The page is not told. [unverified] No event for it was found in the sources read here.
- **Private browsing:** Safari uses a new store for each private tab, gone when "the user closes the tab, quits the browser, or reboots their device". [source: wk-tp] Elsewhere it goes with the last private tab. [source: mdn-local]
- In a store that is never written to disk, `setItem` works as always, so a page cannot tell from it that the text will go. [observed: both engines, Playwright contexts without a profile; the next one had nothing]
- **Safari, for lack of a visit, by its documentation:** "deleting all of a website's script-writable storage after seven days of Safari use without user interaction on the site". [source: wk-2020] The current policy page says 7 days too. [source: wk-tp]
- **By its source it is 30 days, not 7,** since a change of February 2024. The 7 are left only for a site reached by a link with tracking parameters from a site Safari counts as a tracker. [source: wk-30] The branches 7617 and 7618 have 7 days for all; 7619, 7623, 7624, 7625 and 7626.1.17.18 have 30. [source: wk-itp] By engine version those are Safari 17.2 to 17.6, and 18, 18.1 and 26.2 to 27.3. [source: bcd] The branches of the versions between, 18.2 to 18.6, 26.0 and 26.1, were not looked at. The message of the change also says that it "doesn't change the current behavior", so the 7 days stay the safe number to plan for.
- What a real iPhone does after 7 and after 30 such days. [unverified] Only time on a phone would show it.
- The days are days on which the browser was used, not days of the calendar, and any tap or key on the site starts the count again. [source: wk-tp] [source: wk-itp]
- A further change, of 10 December 2026, ends this deletion for most sites; it is marked experimental and is not in Safari 27.3's branch. [source: wk-relax] [source: wk-itp]
- The deletion skips the site of a home-screen app. [source: wk-tp]
- **Lack of space, Safari:** the store of the site used longest ago goes first, whole. `localStorage` counts, and a site with an open page or persistent storage can be spared. [source: wk-policy]
- **Lack of space, Chromium:** its eviction covers the file system, IndexedDB, caches, service workers and background fetch; `localStorage` is not in the list. [source: cr-quota] So it is not evicted. [unverified] Inferred from that list. MDN writes that all data of an origin goes together. [source: mdn-quota]
- Chromium removes a `localStorage` that was not used for 400 days. [source: cr-local]
- **`navigator.storage.persist()`** asks nothing of the user in Chrome and Safari and mostly says no. Chrome grants it to installed or much used sites. [source: persist] [source: cr-profile] WebKit grants it only to a site it already spares, such as a home-screen app. [source: wk-policy] [source: wk-storage] Firefox asks the user. [source: persist]
- So `persist()` changes nothing for text in `localStorage`: Chromium does not evict that, and Safari grants it where the text is already safe. [unverified] Inferred from the claims above.

### How a refusal shows

- Reading `window.localStorage` or `window.sessionStorage` can itself throw `SecurityError`, before any method is called: for an opaque origin, or when the browser is set to keep nothing for the site. [source: html-storage]
- With cookies blocked, reading either property threw `SecurityError`, and opening IndexedDB failed with `UnknownError`. [observed: Chromium 153, the content setting for cookies on block]
- `window.localStorage` can also be `null`: in both engines when a setting of the engine has switched it off, in WebKit also for a page that is closing. [source: cr-blink] [source: wk-page] Who can change that setting. [unverified] Not looked up; blocking cookies gave the error, not `null`.
- `setItem` throws `QuotaExceededError` when the store is full, and the old value under that key stays. The limit was 5,242,879 characters under a key of one character, for text in Latin-1. [observed: both engines]
- Chromium counts every character as two bytes against 10 MiB. [source: cr-blink] WebKit's limit is 5 MiB. [source: wk-storage] Text with one character outside Latin-1 may then hold half as much there. [unverified] Inferred from how WebKit stores such text.
- Check the error's `name`: its class is `QuotaExceededError` in Chromium and `DOMException` in WebKit. [observed: both engines]
- **A write that fails later is not reported.** Chromium's `setItem` throws for a refusal and for quota only. [source: cr-blink] WebKit throws nothing either, but puts the page's copy back to what the store holds. [source: wk-page] So reading the key back later can show the loss in WebKit; in Chromium the page goes on seeing its own copy.
- So a page can detect: no access, and no room. It cannot detect: private browsing, a full or failing disk, a commit that has not happened, or a later deletion. [unverified] Inferred from the claims above.

### Two tabs

- The last write to a key wins; authors should "assume that there is no locking mechanism". [source: html-storage] After 200 writes to one key from each of two tabs at once, both read the same last value. [observed: both engines]
- A change fires `storage` in the other tabs of the origin, not in the one that wrote. A tab that is in the back/forward cache gets the event when it is shown again. [source: html-storage]
- Writing the value a key already has fires nothing. [observed: both engines]
- The event came in the other tab in 30 of 30 tries, whether or not that tab had read the store. [observed: both engines, 30 tries in each] In one earlier run, right after a test that filled the store, a tab in WebKit got none of its events, and the cause was not found. [observed: WebKit 27.2, once] So read the key again when the page is shown and before overwriting, and do not rest on the event alone.

### Who else can read it

- The store is keyed by origin: scheme, host and port. It knows nothing of who is logged in, and a logout does not touch it. [source: html-storage] So whoever uses the browser next can read what an earlier user left.
- A path does not separate anything: "There is no feature to restrict the access by pathname", and other applications on the host can "read the data and overwrite it". The standard adds that a path restriction would not help, because scripts on one origin can reach each other's pages. [source: html-storage] So for a notebook under a path prefix, every application on the same host can read, change and delete the text; a host name of its own is what separates them. IndexedDB is no different. [source: idb]
- The limit is per origin, so every application on the host shares it and another one can fill it. [source: mdn-quota]
- Any script on the page's origin can read it, an injected one included. [source: html-storage]
- The text is in the browser's profile in the clear: the observations above found it by searching the files. [observed: both engines] What protects it on a phone is the phone's own lock and encryption. [unverified] Not researched here.

### What the framework and the browser restore themselves

- SvelteKit's `snapshot({ capture, restore })` belongs to one history entry. It comes back on a reload and on going back to that entry, and is kept in `sessionStorage`. [source: kit-docs]
- SvelteKit captures it on a navigation, on `beforeunload` and when the page is hidden. [source: kit-src]
- So it does not replace a store of one's own: it is gone with the tab, with Chrome on Android, and in another tab; it does not come back at a new navigation, such as the one that returns from a login; and after a crash it is as old as the last of those moments. [unverified] Inferred from the claims on it and on `sessionStorage`.
- Used beside a store of one's own, it can put an older text over a newer one. [unverified] Inferred; use one of the two for a field.
- A browser may fill in fields again when a history entry is loaded again, and does so without an `input` or `change` event. [source: html-browsing]
- Neither engine filled in a field after a scripted reload, nor on coming back by a new navigation. On Back, both filled in one that was in the HTML; one that a script added 100 ms after loading stayed empty in both. [observed: both engines, no back/forward cache] So fields that a client-side application renders get nothing from it.
- Chromium does not fill in a field with `autocomplete="off"`. [source: cr-forms]
- A page that comes back from the back/forward cache has its scripts and fields as they were. Its text can then be older than what another tab stored meanwhile. [unverified] The cache did not work in the test browsers.

## Where this project departs from the subject

The limits agreed on [#508](https://github.com/pvliesdonk/whatshisname/issues/508)
say that Safari can delete the text after seven days of use without a visit.
That is Safari's documentation; its source has 30 days since Safari 18
(above, What deletes it). The agreed limit is the more careful of the two
and stands.

## Not covered

- Anything on a real phone. The claims marked unverified say what would settle each.
- Whether and how the text could be encrypted, and the Storage Buckets API, which was not looked at.
- Other browsers: Firefox only for `persist()`, Samsung Internet and browsers inside other apps not at all.
