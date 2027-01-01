<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { PageProps } from '../../src/routes/[[campaign]]/[[entity]]/$types';
	import Layout from '../../src/routes/[[campaign]]/+layout.svelte';
	import Page from '../../src/routes/[[campaign]]/[[entity]]/+page.svelte';
	import RosterPage from '../../src/routes/[[campaign]]/roster/+page.svelte';
	import SetupPage from '../../src/routes/[[campaign]]/setup/+page.svelte';

	/** The main page in the layout of its route, or the page of the roster or of Campaign setup in its place, with one set of props for all, as SvelteKit gives them. */
	let {
		data,
		params,
		isAway = false,
		isOnRoster = false,
		isOnSetup = false
	}: PageProps & {
		/** Whether the address is that of another screen under that layout, which takes the page's place. */
		isAway?: boolean;
		/** Whether the address is that of the campaign's roster. */
		isOnRoster?: boolean;
		/** Whether the address is that of the campaign's setup. */
		isOnSetup?: boolean;
	} = $props();
</script>

<Layout {data} {params}>
	<!-- eslint-disable-next-line no-restricted-syntax -- stands for another screen, and no user reads it -->
	{#if isAway}<p>Another screen</p>
	{:else if isOnRoster}<RosterPage {data} {params} />
	{:else if isOnSetup}<SetupPage {data} {params} />
	{:else}<Page {data} {params} />{/if}
</Layout>
