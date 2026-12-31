<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CampaignRoute from '#lib/CampaignRoute.svelte';
	import RosterPage from '#lib/RosterPage.svelte';
	import { campaignScreens } from '#lib/campaign-screens.ts';
	import { login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// A campaign's roster at #/<its id>/roster. It shows only what was read of the campaign that the
	// address names. In every other case, as while that is read, or when the user is not part of it,
	// the campaign's page has the place, as at the address of an entity that is not there, or, once
	// the user archived or unlinked themselves in it, as at the front page's address.
	let { data, params }: PageProps = $props();

	const { reader, kept } = campaignScreens();

	/** The campaign, once it was read, if it is the one that the address names. */
	const content = $derived.by(() => {
		const read = login.loggedOut ? undefined : reader.open.content;
		return read?.campaign.id === params.campaign ? read : undefined;
	});
	/** The address as that page takes it: without a campaign its first part is what names nothing. */
	const place = $derived(
		params.campaign === undefined
			? { campaign: 'roster' }
			: { campaign: params.campaign, entity: 'roster' }
	);

	/** Whether the entry before this one in the history is the page of this campaign, its lists or a panel. */
	let isPageBehind = $state(false);

	afterNavigate((navigation) => {
		isPageBehind = isStepForward(navigation) && isThisPage(navigation.from);
		// What others changed since shows, as when an entity's panel opens. Not when the notebook
		// opens here, or in another campaign: the layout reads that.
		const { from } = navigation;
		const isFromElsewhere = from !== null && from.route.id !== page.route.id;
		if (isFromElsewhere && !reader.reading && !login.ended) void reader.read();
	});

	type Arrival = Parameters<Parameters<typeof afterNavigate>[0]>[0];

	/** Whether a navigation went one step forward in the history: a link, or the browser's forward. */
	const isStepForward = (navigation: Arrival) =>
		navigation.type === 'link' || (navigation.type === 'popstate' && navigation.delta === 1);

	/** Whether a place in the notebook is the page of this campaign. */
	const isThisPage = (place: Arrival['from']) =>
		place?.route.id === '/[[campaign]]/[[entity]]' && place.params?.campaign === params.campaign;

	/** To the campaign's page: back in the history when that is behind, and else in this entry's place, so that Back stays in the notebook. */
	function back(): void {
		if (isPageBehind) history.back();
		else
			void goto(resolve('/[[campaign]]/[[entity]]', { campaign: params.campaign }), {
				replace: true
			});
	}
</script>

{#if content}
	<!-- A screen of its own for each campaign and user, so that nothing it says is about another. -->
	{#key reader.open}
		{#key content.user.id}
			<RosterPage {reader} campaign={reader.open} {content} {kept} onback={back} />
		{/key}
	{/key}
{:else}
	<CampaignRoute {data} params={place} />
{/if}
