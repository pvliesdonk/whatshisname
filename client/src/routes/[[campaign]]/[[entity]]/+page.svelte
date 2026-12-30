<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import AccountMenu from '#lib/view/AccountMenu.svelte';
	import CampaignPage from '#lib/CampaignPage.svelte';
	import NotInRoster from '#lib/view/NotInRoster.svelte';
	import { CampaignReader, readIdsOf } from '#lib/campaign.svelte.ts';
	import { createApi, logOut, type User } from '#lib/api/client.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { LastCampaign } from '#lib/last-campaign.ts';
	import { endLogin, endLoginByLoggingOut, login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// What stands outside a campaign: which one is open, the login, what a user reads who is
	// part of none, and what is typed and not saved. The rest is CampaignPage's.
	let { data, params }: PageProps = $props();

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

	/** What went wrong with logging out, said on the page once the menu has closed. */
	let logOutProblem: string | undefined = $state();
</script>

<!-- A page of its own for each campaign, and for the list of archived ones, so that no sheet, text or line of one is there over another. -->
{#key reader.open}
	<CampaignPage {params} {reader} campaign={reader.open} {kept} {logOutProblem}>
		{#snippet menu(menuId: string)}
			<AccountMenu
				me={data.me}
				version={data.version}
				loginEnded={login.ended}
				{menuId}
				logOut={() => logOut(api)}
				onloggedout={endLoginByLoggingOut}
				onproblem={(problem: string | undefined) => (logOutProblem = problem)}
			/>
		{/snippet}
		{#snippet outside(user: User)}
			<NotInRoster subject={user.subject} />
		{/snippet}
	</CampaignPage>
{/key}
