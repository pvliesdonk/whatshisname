<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { PageProps } from '../../src/routes/[[campaign]]/[[entity]]/$types';
	import Layout from '../../src/routes/[[campaign]]/+layout.svelte';
	import Page from '../../src/routes/[[campaign]]/[[entity]]/+page.svelte';

	/** The main page in the layout of its route, with one set of props for both, as SvelteKit gives them. */
	let {
		data,
		params,
		isAway = false
	}: PageProps & {
		/** Whether the address is that of another screen under that layout, which takes the page's place. */
		isAway?: boolean;
	} = $props();
</script>

<Layout {data} {params}>
	<!-- eslint-disable-next-line no-restricted-syntax -- stands for another screen, and no user reads it -->
	{#if isAway}<p>Another screen</p>{:else}<Page {data} {params} />{/if}
</Layout>
