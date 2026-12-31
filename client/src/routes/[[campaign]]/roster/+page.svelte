<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import RosterPage from '#lib/RosterPage.svelte';
	import ScreenRoute from '#lib/ScreenRoute.svelte';
	import type { PageProps } from './$types';

	// A campaign's roster at #/<its id>/roster.
	let { data, params }: PageProps = $props();
</script>

<ScreenRoute {data} {params} part="roster" screen={RosterPage} />
