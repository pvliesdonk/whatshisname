// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Whether this page's login has ended, as its calls to the server found out,
// when to ask again, and the place the page keeps while it logs in again. Kept apart from the API client, which stays free of
// Svelte and browser-only APIs. How each case looks to the page:
// docs/design/login.md, "Telling the client".

/**
 * Read by the outer layout, which says so once the login has ended, and by the
 * page, which then names nobody. `loggedOut` tells a login someone ended
 * themselves from one that ended on its own.
 */
export const login = $state({ ended: false, loggedOut: false });

/** Note that the server answered a call by saying nobody is logged in. */
export function endLogin(): void {
	login.ended = true;
}

/** Note that someone logged out: their login has ended, by their own choice. */
export function endLoginByLoggingOut(): void {
	login.ended = true;
	login.loggedOut = true;
}

/**
 * Call `check` each time the document is shown again: a tab switched back
 * to, a phone's browser brought back to the foreground, or a page the browser
 * restores from its back/forward cache, which fires this event as well as
 * `pageshow`, so one return is one call
 * (docs/design/reference/browser-login-failure-modes.md). Nothing is asked
 * while the page is out of view, and there is no timer.
 *
 * @returns A function that stops listening.
 */
export function onShownAgain(document: Document, check: () => void): () => void {
	const listener = () => {
		if (document.visibilityState === 'visible') check();
	};
	document.addEventListener('visibilitychange', listener);
	return () => {
		document.removeEventListener('visibilitychange', listener);
	};
}

/** Where the tab keeps the page's place while it is away logging in again. */
const PLACE_KEY = 'whatshisname.place-before-login';

/**
 * Keep the page's place in the tab before it leaves to log in again: its
 * `#/...` address only, so the server is never given an address to return
 * to. Anything else forgets an older place.
 */
export function keepPlace(storage: Storage, hash: string): void {
	if (hash.startsWith('#/')) storage.setItem(PLACE_KEY, hash);
	else storage.removeItem(PLACE_KEY);
}

/**
 * The place kept before the last login, given once and then forgotten.
 * Only an address inside the client's router (`#/...`) is given back.
 */
export function takePlace(storage: Storage): string | undefined {
	const place = storage.getItem(PLACE_KEY);
	storage.removeItem(PLACE_KEY);
	return place?.startsWith('#/') ? place : undefined;
}
