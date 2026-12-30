<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { PageProps } from '../../src/routes/[[campaign]]/[[entity]]/$types';
	import Layout from '../../src/routes/[[campaign]]/+layout.svelte';
	import Page from '../../src/routes/[[campaign]]/[[entity]]/+page.svelte';

	/** The main page in the layout of its route, with one set of props for both, as SvelteKit gives them. */
	let { data, params }: PageProps = $props();
</script>

<Layout {data} {params}><Page {data} {params} /></Layout>
