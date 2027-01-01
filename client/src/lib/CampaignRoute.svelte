<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import AccountMenu from '#lib/view/AccountMenu.svelte';
	import CampaignPage from '#lib/CampaignPage.svelte';
	import MenuLinks from '#lib/view/MenuLinks.svelte';
	import NotInRoster from '#lib/view/NotInRoster.svelte';
	import { resolve } from '$app/paths';
	import type { Address } from '#lib/address.ts';
	import { campaignScreens, type AskedAtOpening } from '#lib/campaign-screens.ts';
	import { logOut, type User } from '#lib/api/client.ts';
	import { endLoginByLoggingOut, login } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Shows a campaign's page in a route of its layout (src/routes/[[campaign]]/+layout.svelte):
	 * in the page's own, and in that of another screen while there is nothing for that one to show.
	 * It adds what stands outside a campaign: the links and the login in the menu, and what a user
	 * reads who is part of none, both with the way to every campaign for an admin. The layout has
	 * which campaign is open and what is typed and not saved. The rest is CampaignPage's.
	 */
	let {
		data,
		params
	}: {
		/** What the layout asked the server as the notebook opened. */
		data: AskedAtOpening;
		/** What the address names. */
		params: Address;
	} = $props();

	const { api, reader, kept } = campaignScreens();

	/** The address of a campaign that the user left leads where the front page's does, which the layout puts in its place. */
	const address = $derived<Address>(reader.hasLeft(params.campaign) ? {} : params);

	/** What was read already, for another screen, as this one took its place; none when the notebook opens here. */
	const cameBackTo = untrack(() => (reader.open.wasRead ? reader.open : undefined));
	/** The campaign whose content shows, for the links to its other screens. */
	const shown = $derived(login.loggedOut ? undefined : reader.open.content?.campaign.id);

	/** The address of every campaign of the notebook, for an admin as the campaigns were last read; none for anyone else, whom nothing tells that there is such a screen. */
	const allCampaigns = $derived(
		!login.loggedOut && reader.user?.is_admin
			? resolve('/[[campaign]]/campaigns/[[shown]]', {})
			: undefined
	);

	/** What went wrong with logging out, said on the page once the menu has closed. */
	let logOutProblem: string | undefined = $state();
</script>

<!-- A page of its own for each campaign, and for the list of archived ones, so that no sheet, text or line of one is there over another. -->
{#key reader.open}
	<CampaignPage
		params={address}
		{reader}
		campaign={reader.open}
		comesBack={reader.open === cameBackTo}
		{kept}
		{logOutProblem}
	>
		{#snippet menu(menuId: string)}
			{#if shown !== undefined}
				<MenuLinks
					links={[
						{ name: m.roster(), address: resolve('/[[campaign]]/roster', { campaign: shown }) },
						{
							name: m.campaign_setup(),
							address: resolve('/[[campaign]]/setup', { campaign: shown })
						}
					]}
				/>
			{/if}
			{#if allCampaigns !== undefined}
				<MenuLinks links={[{ name: m.all_campaigns(), address: allCampaigns }]} />
			{/if}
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
			<NotInRoster {user} {allCampaigns} />
		{/snippet}
	</CampaignPage>
{/key}
