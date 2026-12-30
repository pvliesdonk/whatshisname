<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import AccountMenu from '#lib/view/AccountMenu.svelte';
	import CampaignPage from '#lib/CampaignPage.svelte';
	import NotInRoster from '#lib/view/NotInRoster.svelte';
	import { campaignScreens } from '#lib/campaign-screens.ts';
	import { logOut, type User } from '#lib/api/client.ts';
	import { endLoginByLoggingOut, login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// What stands outside a campaign and is this page's own: the login in its menu, and what a user
	// reads who is part of none. The layout has which campaign is open and what is typed and not
	// saved. The rest is CampaignPage's.
	let { data, params }: PageProps = $props();

	const { api, reader, kept } = campaignScreens();

	/** What was read already, for another screen, as this one took its place; none when the notebook opens here. */
	const cameBackTo = untrack(() => (reader.open.wasRead ? reader.open : undefined));

	/** What went wrong with logging out, said on the page once the menu has closed. */
	let logOutProblem: string | undefined = $state();
</script>

<!-- A page of its own for each campaign, and for the list of archived ones, so that no sheet, text or line of one is there over another. -->
{#key reader.open}
	<CampaignPage
		{params}
		{reader}
		campaign={reader.open}
		comesBack={reader.open === cameBackTo}
		{kept}
		{logOutProblem}
	>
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
			<NotInRoster {user} />
		{/snippet}
	</CampaignPage>
{/key}
