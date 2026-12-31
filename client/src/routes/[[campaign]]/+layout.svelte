<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { CampaignReader, readIdsOf } from '#lib/campaign.svelte.ts';
	import { setCampaignScreens } from '#lib/campaign-screens.ts';
	import { createApi } from '#lib/api/client.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { LastCampaign } from '#lib/last-campaign.ts';
	import { endLogin, login } from '#lib/login.svelte.ts';
	import type { LayoutProps } from './$types';

	// What the screens of a campaign share: which one is open, and what is typed and not saved.
	// SvelteKit keeps a layout while the pages in it come and go
	// (docs/design/reference/sveltekit-hash-navigation.md, Two routes under one layout).
	let { params, children }: LayoutProps = $props();

	const api = createApi({ baseUrl: apiBaseUrl(), onLoginEnded: endLogin });
	/** What each user typed and has not saved, in each campaign, also in an earlier page. */
	const kept = new KeptCampaigns(
		() => localStorage,
		(campaign) => readIdsOf(api, campaign)
	);
	onMount(() => kept.followTabs(window));

	// Read here and not in the load function, so that the page can read it again
	// while it goes on showing what it has.
	// With this api, which has no onCampaignGone: a read that is refused so would start the
	// next one, without end.
	const reader = new CampaignReader(api, () => params, new LastCampaign(() => localStorage));
	onMount(() => {
		if (!login.ended) void reader.read();
	});

	// An address that leads to another campaign, or to none since all are archived, takes the open
	// one off the page at once, together with the address, and not once the other was read: until
	// then it would stand at an address that is not its own. Also when a read finds only later that
	// the user is part of that one.
	$effect.pre(() => {
		if (!reader.leadsElsewhere(params)) return;
		untrack(() => {
			reader.goTo(params);
			if (!login.ended) void reader.read();
		});
	});

	// The address of a campaign that the user left gives way to the front page's, without a step in the
	// history: right after they left, and when Back leads to one of its addresses later. Until then,
	// and if it fails, the page shows at it what it does at that one (CampaignRoute.svelte).
	const isAtLeft = $derived(reader.hasLeft(params.campaign));
	$effect(() => {
		if (!isAtLeft) return;
		goto(resolve('/[[campaign]]/[[entity]]', {}), { replace: true, reset: false }).catch(
			() => undefined
		);
	});

	setCampaignScreens({ api, reader, kept });
</script>

{@render children()}
