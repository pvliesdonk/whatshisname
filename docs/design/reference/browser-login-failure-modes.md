---
type: Reference
title: What a browser app sees when its login ends, on fetch, EventSource, WebSocket and the home screen
description: How fetch, EventSource and WebSocket report a refused or redirected request, how a long-lived connection is authenticated, how home-screen web apps on iOS and Android keep cookies and open an off-site login, and what a client outside a browser can log in with.
subject_version: "WHATWG Fetch, HTML and WebSockets living standards as of 2026-12-18; RFC 6455; RFC 8628; iOS 17.2 to 26; Android Chrome"
valid_for: "Browser behaviour as of 2026-12; re-check after a major iOS release"
generated:
  by: process:researching-references
  at: 2026-12-18T23:00:00+00:00
stale_after: 2027-06-18T00:00:00+00:00
verified:
  - by: process:researching-references
    at: 2026-12-18T23:20:00+00:00
  - by: process:researching-references
    at: 2026-12-19T14:00:00+00:00
status: stable
sources:
  - id: fetch
    title: WHATWG Fetch Standard (living standard)
    resource: https://fetch.spec.whatwg.org/
    accessed: 2026-12-18
  - id: html-visibility
    title: WHATWG HTML Living Standard (last updated 18 December 2026), 6.2 Page visibility
    resource: https://html.spec.whatwg.org/multipage/interaction.html#page-visibility
    accessed: 2026-12-19
  - id: html-bfcache
    title: WHATWG HTML Living Standard (last updated 21 December 2026), 7.4.6.2 "reactivate a document", and in document-lifecycle.html 7.5.9 "unload a document"
    resource: https://html.spec.whatwg.org/multipage/browsing-the-web.html
    accessed: 2026-12-24
  - id: webkit-visibility
    title: "WebKit source at 9cab4b8, Source/WebCore: history/CachedPage.cpp (firePageShowEvent), loader/FrameLoader.cpp, dom/Document.cpp (setVisibilityHiddenDueToDismissal)"
    resource: https://github.com/WebKit/WebKit/blob/9cab4b8e84a0e38928e996b98cd5423445b28e00/Source/WebCore/history/CachedPage.cpp
    accessed: 2026-12-24
  - id: bcd-visibilitychange
    title: MDN browser-compat-data, api/Document.json (visibilitychange_event)
    resource: https://github.com/mdn/browser-compat-data/blob/main/api/Document.json
    accessed: 2026-12-24
  - id: html-sse
    title: WHATWG HTML Standard, Server-sent events
    resource: https://html.spec.whatwg.org/multipage/server-sent-events.html
    accessed: 2026-12-18
  - id: ws-whatwg
    title: WHATWG WebSockets Standard
    resource: https://websockets.spec.whatwg.org/
    accessed: 2026-12-18
  - id: rfc6455
    title: RFC 6455, The WebSocket Protocol
    resource: https://www.rfc-editor.org/rfc/rfc6455
    accessed: 2026-12-18
  - id: rfc8628
    title: RFC 8628, OAuth 2.0 Device Authorization Grant
    resource: https://www.rfc-editor.org/rfc/rfc8628
    accessed: 2026-12-18
  - id: webkit-tp
    title: WebKit, Tracking Prevention in WebKit, "Home Screen Web Application Domain Exempt From ITP"
    resource: https://webkit.org/tracking-prevention/
    accessed: 2026-12-18
  - id: wwdc23-webapps
    title: Apple WWDC23, "What's new in web apps" (session 10120)
    resource: https://developer.apple.com/videos/play/wwdc2023/10120/
    accessed: 2026-12-18
  - id: webkit-17-2
    title: WebKit, "WebKit Features in Safari 17.2" (11 December 2023), Web Apps
    resource: https://webkit.org/blog/14787/webkit-features-in-safari-17-2/
    accessed: 2026-12-18
  - id: webkit-26
    title: WebKit, "WebKit Features in Safari 26.0" (15 September 2025), Every site can be a web app on iOS and iPadOS
    resource: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
    accessed: 2026-12-18
  - id: manifest
    title: W3C Web Application Manifest (Editor's Draft), Navigation scope
    resource: https://w3c.github.io/manifest/#navigation-scope
    accessed: 2026-12-18
  - id: webapk
    title: web.dev, "WebAPKs on Android"
    resource: https://web.dev/articles/webapks
    accessed: 2026-12-18
---

# What a browser app sees when its login ends, on fetch, EventSource, WebSocket and the home screen

What a page's script can and cannot learn when a request it makes is refused
or redirected to a login on another origin, how each kind of long-lived
connection carries its credentials, how phone home-screen web apps keep
cookies, and what a program outside a browser can log in with. Which status
a given login service answers with is not here: Authelia's is in
[Authelia 4.39](authelia.md), Traefik's part in
[Traefik's ForwardAuth middleware](traefik-forward-auth.md). Where tokens may
be kept and how a backend-for-frontend defends its cookie is in
[current best practice](browser-app-oauth-practice.md).

## Scope

- Covers: `fetch()` and a cross-origin redirect, a same-origin 401, `redirect: "manual"`; `EventSource` and `WebSocket` failure reporting and credentials; whether a long-lived connection is re-authenticated; iOS and Android home-screen web apps; the device authorization grant.
- Does not cover: a specific login service's answers, proxy timeouts and buffering on a streamed response, service workers.
- Depended on by: `client/src/lib/login.svelte.ts` (`onShownAgain`), which the layout, the front page, the roster, Campaign setup and All campaigns use; research issue #267 and its options analysis (`docs/superpowers/specs/2026-12-18-web-api-auth-options.md`), the refinement of Capture at the table (#3) and Live between devices (#5), the home-screen check of #246.

## Claims

### What fetch() sees

- `fetch()` sends `Accept: */*` when the caller sets none. [source: fetch] (#fetching)
- A same-origin request that is redirected to another origin is from then on handled as a CORS request; a login page that sends no `Access-Control-Allow-Origin` makes the result a network error. [source: fetch] (#main-fetch, #http-fetch)
- A network error rejects the `fetch()` promise with a `TypeError`, the same outcome a lost connection gives, so the script cannot tell an expired login behind a cross-origin redirect from an unreachable server. [source: fetch] (#dom-global-fetch: "If response is a network error, then reject p with a TypeError")
- With `redirect: "manual"`, a redirect resolves with an opaque-redirect filtered response: type `opaqueredirect`, status 0, empty header list, so `Location` is not readable; it differs from a network error only in resolving instead of rejecting. [source: fetch] (#concept-filtered-response-opaque-redirect)
- With `redirect: "error"`, any redirect is a network error. [source: fetch] (#concept-request-redirect-mode)
- A same-origin 401 is an ordinary `basic` response whose headers hide only `Set-Cookie` and `Set-Cookie2`, so the script reads its status, body and headers. [source: fetch] (#concept-filtered-response-basic, #forbidden-response-header-name)
- On a redirect to another origin the browser removes the `Authorization` header from the request it follows with. [source: fetch] (#http-redirect-fetch: "the moment another origin is seen after the initial request, the `Authorization` header is removed")
- A same-origin `fetch()` sends `Origin` on every method other than `GET` and `HEAD`. [source: fetch] (#append-a-request-origin-header)
- Only `Accept`, `Accept-Language`, `Content-Language`, `Content-Type` with three form values, and `Range` are CORS-safelisted; any other header, `X-Requested-With` and `Authorization` included, and `Content-Type: application/json`, make a cross-origin request need a preflight. [source: fetch] (#cors-safelisted-request-header)

### Noticing that a page is shown again

- A document's visibility state is `hidden` or `visible`; when the user agent finds that the system visibility state changed (a minimised window, a tab in the background, a task switcher over the page), it updates each document's state and fires `visibilitychange` at the document, only when the state actually changes (§6.2). [source: html-visibility] Asserted by `checks each time the document is shown again, and not when it is hidden` (`client/src/lib/login.test.ts`).
- The section names no mobile case; whether a phone's browser, or a home-screen app, fires it when brought back to the foreground is up to the user agent. [unverified]: #284 tries it on a phone.
- A page restored from the back/forward cache fires both events, in this order: its visibility state is updated to `visible`, which fires `visibilitychange`, and then `pageshow` fires with `persisted` true. On leaving, `pagehide` fires and the state is updated to `hidden`, so there is a change to come back from. [source: html-bfcache] ("reactivate", "unload a document")
- Chromium does so: `pagehide`, `visibilitychange` (hidden), `freeze`, `resume`, `visibilitychange` (visible), `pageshow` (persisted). [observed: a throwaway page left and gone back to, Chromium 153.0.8010.12 and 159.0.8154.112 driven by Playwright without its `--disable-back-forward-cache`, 2026-12-24]
- WebKit does too: a restore sets the document visible and fires `visibilitychange` right before `pageshow`. [source: webkit-visibility] Safari fires the event on leaving a page from 14.1 on; before that it did not. [source: bcd-visibilitychange] Not seen in a run: neither Playwright's WebKit 27.2 nor its Chromium headless shell 161 restored the page from the cache; both loaded it afresh.
- So `visibilitychange` alone covers every return, and a listener for `pageshow` as well would act twice on one. The client listens for the first only (`onShownAgain`, `client/src/lib/login.svelte.ts`).
- A window that stays in view beside another, as in a tablet's split view, is never hidden, so using it again fires no `visibilitychange`. [unverified] Inferred from §6.2, which names a minimised window, a tab in the background and an obscured page; not tried on a tablet.

### What EventSource sees

- `EventSource`'s options are one member, `withCredentials`; a script cannot set a request header on it, `Authorization` included. Same-origin requests carry cookies. [source: html-sse] (#eventsourceinit)
- It follows redirects. [source: html-sse] (#dom-eventsource)
- A network error makes it reestablish the connection; a response whose status is not 200, or whose `Content-Type` is not `text/event-stream`, fails the connection, sets `readyState` to `CLOSED`, and "it does not attempt to reconnect". [source: html-sse] (#fail-the-connection, #reestablish-the-connection)
- Both outcomes reach the page as a plain `error` event; the status is not exposed. [source: html-sse] (#fail-the-connection)
- When the server ends a stream's body without a network error, `EventSource` reconnects, each reconnect being a new HTTP request. [source: html-sse] (processEventSourceEndOfBody)
- Chromium sends `Accept: text/event-stream` and `Sec-Fetch-Site: same-origin` on an `EventSource`, and `Accept: */*` on a bare `fetch()`; after a 401 it made no second request. [observed: by an earlier pass on 18 December 2026, Playwright's Chromium 160.0.8195.19 against a local Python server answering 401; not re-run] Firefox and WebKit: [unverified], their builds were not available; a run of the same script under them would settle it.
- So a login service that answers a stream's request with 401 stops the stream for good, while one that answers with a cross-origin redirect gives a network error and the stream retries silently. [source: html-sse] [source: fetch]

### What WebSocket sees

- The `WebSocket` constructor takes a URL and subprotocols only; a script cannot set `Authorization` or any other header. The opening handshake carries cookies for the URL. [source: ws-whatwg] (#dom-websocket-websocket; #concept-websocket-establish, credentials mode "include")
- The handshake request uses redirect mode `error`, and any status other than 101 fails the connection. [source: ws-whatwg] (#concept-websocket-establish, steps 2 and 11.1)
- A failed handshake reaches the page as a `close` event with code 1006 and nothing that tells a refusal from a lost network. [source: ws-whatwg] (#feedback-from-the-protocol: user agents "must not convey any failure information to scripts" that would tell the cases apart) [source: rfc6455] (§7.4.1)
- RFC 6455 leaves client authentication to the HTTP handshake, by cookies, HTTP authentication or TLS. [source: rfc6455] (§10.5)
- The handshake is an HTTP Upgrade request; once it succeeds, data moves as WebSocket frames. [source: rfc6455] (§1.2, §1.3, §5.1) That nothing then re-checks a login, so an application wanting a later check must make it itself (for example in a message), is an inference from that shape, not a sentence in the RFC. [unverified]

### Long-lived connections behind a per-request login check

- A proxy that asks a login service once per HTTP request checks an SSE response or an upgraded WebSocket once, when it opens; when the login ends, the connection stays open until the server or the network closes it. [unverified] Inferred from the two protocols above, each being one HTTP request, and from Traefik's ForwardAuth page describing a per-request check; no source states it. Holding a stream open past a logout on a deployment would settle it.

### Home-screen web apps

- iOS home-screen web apps have "separate cookies and storage from the browser"; Apple's example (a Mac web app in the Dock) says a later login in the browser does not reach a web app already added. [source: wwdc23-webapps] (transcript) The website data of home-screen web apps "is kept isolated from Safari". [source: webkit-tp]
- Since iOS and iPadOS 17.2, adding a site to the home screen copies Safari's cookies to the new web app once, "including the information about login state", which "will only work if the authentication state is stored within cookies". [source: webkit-17-2] (Web Apps, login cookies)
- The web app's own first-party domain is exempt from ITP's seven-day cap on script-writable storage. [source: webkit-tp] (Home Screen Web Application Domain Exempt From ITP)
- In an iOS home-screen web app, a navigation outside the app's scope opens in Safari View Controller; Apple advises `window.open` for OAuth flows, which "will always open in the web app regardless of scope". [source: wwdc23-webapps] (transcript)
- Since iOS 26, every site added to the home screen opens as a web app by default, with or without a manifest. [source: webkit-26]
- The manifest specification no longer lets a browser block a navigation outside the app's scope, because that broke third-party login; the browser SHOULD show the URL or origin prominently instead. [source: manifest] (navigation scope)
- On Android, an installed web app runs in Chrome's profile and shares its cookies with Chrome. [source: webapk]
- Whether a cookie set inside the in-app browser on iOS (a login portal opened there after the app's login expired) reaches the web app's own cookie store: no primary source found. [unverified] An iPhone with the app on its home screen, after its login expires, would settle it (#246).

### Clients outside a browser

- The OAuth 2.0 device authorization grant lets a program without a usable browser get a user's authorization through a browser on another device: the program shows a code, the user enters it at the provider, the program polls the token endpoint. [source: rfc8628] (Abstract, §1, §3)
- RFC 8628 warns that the flow can be started on a device in an attacker's possession and the code relayed to a victim (remote phishing). [source: rfc8628] (§5.4)
- A long-lived secret issued by the application itself (a personal access token) is no OAuth standard; it is a bearer credential the application checks, and RFC 6750's rules on sending bearer credentials apply to it as to any. [unverified] No specification defines personal access tokens; this is the shape vendors use. Where Authelia offers device flow and header strategies for programs, see [Authelia 4.39](authelia.md).

## Where this project departs from the subject

Not decided here; see the options analysis for #267.

## Not covered

- Traefik's timeouts and buffering on a long streamed response.
- `EventSource`'s `Accept` header in Firefox and Safari (above).
- Service workers, which could see a redirect a page cannot; not read.
