<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CampaignRoute from '#lib/CampaignRoute.svelte';
	import { isStepForward, type Arrival } from '#lib/arrival.ts';
	import { campaignScreens, type AskedAtOpening, type ScreenProps } from '#lib/campaign-screens.ts';
	import { login } from '#lib/login.svelte.ts';

	/**
	 * The route of a campaign's screen beside its page, at #/<the campaign's id>/<the screen's part>.
	 * It shows only what was read of the campaign that the address names. In every other case, as
	 * while that is read, or when the user is not part of it, the campaign's page has the place, as at
	 * the address of an entity that is not there, or, once the user archived or unlinked themselves in
	 * it, as at the front page's address.
	 */
	let {
		data,
		params,
		part,
		screen: Screen
	}: {
		/** What the layout asked the server as the notebook opened. */
		data: AskedAtOpening;
		/** What the address names before the screen's part. */
		params: { readonly campaign?: string | undefined };
		/** What the address has for the screen, after the campaign. */
		part: string;
		/** The screen. */
		screen: Component<ScreenProps>;
	} = $props();

	const { reader, kept } = campaignScreens();

	/** The campaign, once it was read, if it is the one that the address names. */
	const content = $derived.by(() => {
		const read = login.loggedOut ? undefined : reader.open.content;
		return read?.campaign.id === params.campaign ? read : undefined;
	});
	/** The address as the campaign's page takes it: without a campaign its first part is what names nothing. */
	const place = $derived(
		params.campaign === undefined ? { campaign: part } : { campaign: params.campaign, entity: part }
	);

	/** Whether the entry before this one in the history is the page of this campaign, its lists or a panel. */
	let isPageBehind = $state(false);

	afterNavigate((navigation) => {
		const { from } = navigation;
		isPageBehind = isStepForward(navigation) && isThisPage(from);
		// What others changed since shows, as when an entity's panel opens. Not when the notebook
		// opens here, or in another campaign: the layout reads that.
		const isFromElsewhere = from !== null && from.route.id !== page.route.id;
		if (isFromElsewhere && !reader.reading && !login.ended) void reader.read();
	});

	/** Whether a place in the notebook is the page of this campaign. */
	const isThisPage = (from: Arrival['from']) =>
		from?.route.id === '/[[campaign]]/[[entity]]' && from.params?.campaign === params.campaign;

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
			<Screen {reader} campaign={reader.open} {content} {kept} onback={back} />
		{/key}
	{/key}
{:else}
	<CampaignRoute {data} params={place} />
{/if}
