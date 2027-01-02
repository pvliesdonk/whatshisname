<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import AllCampaignsPage from '#lib/AllCampaignsPage.svelte';
	import CampaignRoute from '#lib/CampaignRoute.svelte';
	import { isStepForward } from '#lib/arrival.ts';
	import { campaignScreens } from '#lib/campaign-screens.ts';
	import { login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// Every campaign of the notebook at #/campaigns, for an admin. For anyone else, while nobody is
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
			? { campaign: 'campaigns' }
			: { campaign: params.campaign, entity: 'campaigns' }
	);

	/** Whether the entry before this one in the history is the place in the notebook that the user came from. */
	let isNotebookBehind = $state(false);
	afterNavigate((navigation) => {
		isNotebookBehind = navigation.from !== null && isStepForward(navigation);
	});

	/** Back in the history when the notebook is behind, and else to the front page in this entry's place, so that Back stays in the notebook. */
	function back(): void {
		if (isNotebookBehind) history.back();
		else void goto(resolve('/[[campaign]]/[[entity]]', {}), { replace: true });
	}
</script>

{#if admin}
	<!-- One of its own for each user, by their id, since each read gives another object. -->
	{#key admin.id}
		<AllCampaignsPage {api} {reader} {kept} user={admin.id} onback={back} />
	{/key}
{:else}
	<CampaignRoute {data} params={place} />
{/if}
