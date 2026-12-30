<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import '#lib/theme/theme.css';
	import { Button } from 'm3-svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { createApi, readCurrentUser } from '#lib/api/client.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { endLogin, keepPlace, login, onShownAgain, takePlace } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { letKeyboardResizePage } from '#lib/view/visible.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/**
	 * Does something with what the tab keeps; `undefined` from a browser that refuses, by reading
	 * the property already (docs/design/reference/kept-text.md, How a refusal shows). Then the
	 * notebook opens on its front page after logging in again, and everything else works.
	 */
	function inTab<Result>(use: (storage: Storage) => Result): Result | undefined {
		try {
			return use(sessionStorage);
		} catch {
			return undefined;
		}
	}

	onMount(() => {
		letKeyboardResizePage(document, navigator);
	});

	// Ask who is logged in whenever the page is shown again, so that a page
	// left open says its login has ended without waiting for its next call.
	onMount(() => {
		// Back where the page was before logging in again: the login
		// service always returns the browser to the notebook's front page.
		const place = inTab(takePlace);
		if (place !== undefined && place !== location.hash) {
			// goto refuses an address that no route has. Then the notebook stays on its front page.
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- a #/ address the page kept itself; resolve() takes a route id, not an address
			goto(place, { replace: true }).catch(() => undefined);
		}
		const api = createApi({ baseUrl: apiBaseUrl(), onLoginEnded: endLogin });
		return onShownAgain(document, () => {
			if (!login.ended) void readCurrentUser(api);
		});
	});
</script>

<svelte:head>
	<title>{m.app_title()}</title>
</svelte:head>

<div class="window">
	{#if login.ended}
		<div role="alert">
			<p>{login.loggedOut ? m.logged_out() : m.login_ended()}</p>
			<!-- A full page load, not the client's router: the server sends a
			     navigation without a login on to the login service. -->
			<!-- In the capture phase: m3-svelte's link Button takes no onclick. It
			     only keeps the place before the page loads afresh. -->
			<Button
				href="./"
				data-sveltekit-reload
				onclickcapture={() => {
					inTab((storage) => {
						keepPlace(storage, location.hash);
					});
				}}
			>
				{m.login_again()}
			</Button>
		</div>
	{/if}

	{@render children()}
</div>

<style>
	/* The window's height, shared by what is said here and the page, which
	   takes the rest and scrolls inside it. */
	.window {
		display: flex;
		flex-direction: column;
		height: 100dvh;
	}
</style>
