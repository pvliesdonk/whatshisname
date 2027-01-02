<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import ScreenRoute from '#lib/ScreenRoute.svelte';
	import SetupPage from '#lib/SetupPage.svelte';
	import type { PageProps } from './$types';

	// A campaign's setup at #/<its id>/setup.
	let { data, params }: PageProps = $props();
</script>

<ScreenRoute {data} {params} part="setup" screen={SetupPage} />
