<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { ErrorProps } from './$types';

	// SvelteKit shows this for an address that no route has, and in place of a page that failed
	// (docs/design/reference/sveltekit-hash-navigation.md, An address that no route has).
	let { error }: ErrorProps = $props();
</script>

<main>
	<h1 class="type-title-large">{m.app_title()}</h1>
	<!-- In the words of an address that names nothing. Nothing of the address or the error itself. -->
	<p>{error.status === 404 ? m.address_not_there() : m.page_not_shown()}</p>
	<!-- A full page load, as for logging in again: it starts afresh after a failure, and the
	     server sends someone without a login on to the login service. -->
	<Button href="./" data-sveltekit-reload>{m.open_notebook()}</Button>
</main>

<style>
	/* The window's last line, and its first while the login lasts, so it keeps clear of the home bar and the status bar itself. */
	main {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: calc(1rem + env(safe-area-inset-top)) 1rem calc(1rem + env(safe-area-inset-bottom));
	}

	h1,
	p {
		margin: 0 0 1rem;
	}
</style>
