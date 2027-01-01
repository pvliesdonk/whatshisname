<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AllCampaignsPage from '#lib/AllCampaignsPage.svelte';
	import CampaignRoute from '#lib/CampaignRoute.svelte';
	import { isStepForward, type Arrival } from '#lib/arrival.ts';
	import { campaignScreens } from '#lib/campaign-screens.ts';
	import { login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// Every campaign of the notebook at #/campaigns, and one of them at #/campaigns/<its id>, for an
	// admin: one route, so that the list stays read from one to the next. For anyone else, while nobody is
	// known, and with a campaign before it in the address, the campaign's page has the place, as at
	// any address that names nothing, so that nothing says that there is a screen here.
	let { data, params }: PageProps = $props();

	const { api, reader, kept } = campaignScreens();

	/** The admin to show it to, as the campaigns were last read. */
	const admin = $derived.by(() => {
		if (params.campaign !== undefined || login.loggedOut) return undefined;
		return reader.user?.is_admin ? reader.user : undefined;
	});
	/** The address as the campaign's page takes it. */
	const place = $derived(
		params.campaign === undefined
			? { campaign: 'campaigns', entity: params.shown }
			: { campaign: params.campaign, entity: 'campaigns' }
	);

	/** Whether the entry before the list's in the history is the place in the notebook that the user came from, and whether that before one campaign's is the list. */
	let isNotebookBehind = $state(false);
	let isListBehind = $state(false);
	let screen: { focusRowOf: (campaign: string) => void } | undefined = $state();
	/** What this route had in the address before, for a user who comes from here. */
	function hereBefore(from: Arrival['from']): { shown?: string | undefined } | undefined {
		return from?.route.id === page.route.id ? (from.params ?? {}) : undefined;
	}
	afterNavigate((navigation) => {
		const isForward = isStepForward(navigation);
		const here = hereBefore(navigation.from);
		if (params.shown !== undefined) {
			isListBehind = isForward && here !== undefined && !here.shown;
			return;
		}
		if (here?.shown) screen?.focusRowOf(here.shown);
		// The list goes on knowing what is behind it while one of its campaigns has its place, which
		// Back leads from. A step forward from there is one from an id that no campaign has.
		if (!here || (here.shown && isForward)) isNotebookBehind = isForward;
	});

	/** Back in the history when the notebook is behind, and else to the front page in this entry's place, so that Back stays in the notebook. */
	function back(): void {
		if (isNotebookBehind) history.back();
		else void goto(resolve('/[[campaign]]/[[entity]]', {}), { replace: true });
	}

	/** The same from one campaign to the list. */
	function backToList(): void {
		if (isListBehind) history.back();
		else void goto(resolve('/[[campaign]]/campaigns/[[shown]]', {}), { replace: true });
	}
</script>

{#snippet nothing()}
	<CampaignRoute {data} params={place} />
{/snippet}

{#if admin}
	<!-- One of its own for each user, by their id, since each read gives another object. -->
	{#key admin.id}
		<AllCampaignsPage
			bind:this={screen}
			{api}
			{reader}
			{kept}
			user={admin.id}
			shown={params.shown}
			onback={back}
			onbacktolist={backToList}
			{nothing}
		/>
	{/key}
{:else}
	{@render nothing()}
{/if}
