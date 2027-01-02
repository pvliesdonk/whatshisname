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

	/** How many entries back in the history the place in the notebook is that the user came from, where that is known. */
	let stepsFromNotebook: number | undefined = $state();
	/** Whether the entry before one campaign's is the list. */
	let isListBehind = $state(false);
	let screen:
		| {
				focusRowOf: (campaign: string) => void;
				takeFocus: () => void;
				isNothing: (id: string) => boolean;
		  }
		| undefined = $state();
	/** What this route had in the address before, for a user who comes from the list or one of its campaigns. At an id that no campaign has the notebook's page shows, so who comes from there does not. */
	function hereBefore(from: Arrival['from']): { shown?: string | undefined } | undefined {
		if (from?.route.id !== page.route.id) return undefined;
		const shown = from.params?.shown;
		return shown && screen?.isNothing(shown) ? undefined : { shown };
	}
	/** Whether a link led to the campaign that was open already, as its row beside it does. That is no step in the history. */
	function leadsHere({ from, type }: Arrival): boolean {
		return (
			type === 'link' && params.shown !== undefined && hereBefore(from)?.shown === params.shown
		);
	}
	/** Whether it led to a campaign that was made here: the only one that `goto` leads to from here. */
	const leadsToMade = ({ type }: Arrival) => type === 'goto' && params.shown !== undefined;
	/** How many entries back the notebook is after a navigation, given how many it was before. */
	function stepsAfter(navigation: Arrival, before: number | undefined): number | undefined {
		if (!hereBefore(navigation.from)) return isStepForward(navigation) ? 1 : undefined;
		if (before === undefined) return undefined;
		// What Back puts in an entry's place is no step.
		const steps =
			navigation.type === 'popstate'
				? navigation.delta
				: Number(navigation.type === 'link' || leadsToMade(navigation));
		return before + steps > 0 ? before + steps : undefined;
	}
	afterNavigate((navigation) => {
		if (leadsHere(navigation)) {
			// SvelteKit took the focus from the row.
			screen?.takeFocus();
			return;
		}
		const here = hereBefore(navigation.from);
		stepsFromNotebook = stepsAfter(navigation, stepsFromNotebook);
		if (params.shown !== undefined)
			isListBehind =
				(isStepForward(navigation) || leadsToMade(navigation)) && here !== undefined && !here.shown;
		else if (here?.shown) screen?.focusRowOf(here.shown);
	});

	/** Back in the history to where the user came from, past each campaign that they opened beside the list, and where that is not known to the front page in this entry's place, so that Back stays in the notebook. */
	function back(): void {
		if (stepsFromNotebook === 1) history.back();
		else if (stepsFromNotebook !== undefined) history.go(-stepsFromNotebook);
		else void goto(resolve('/[[campaign]]/[[entity]]', {}), { replace: true });
	}

	/** To a campaign that was made here, one step on from where the user is. */
	function open(campaign: string): void {
		void goto(resolve('/[[campaign]]/campaigns/[[shown]]', { shown: campaign }));
	}

	/** The same as Back from one campaign to the list. */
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
			onopen={open}
			{nothing}
		/>
	{/key}
{:else}
	{@render nothing()}
{/if}
