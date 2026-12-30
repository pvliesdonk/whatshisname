<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import CampaignRoute from '#lib/CampaignRoute.svelte';
	import type { PageProps } from './$types';

	let { data, params }: PageProps = $props();
</script>

<CampaignRoute {data} {params} />
