<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import AccountMenu from '#lib/view/AccountMenu.svelte';
	import CampaignPage from '#lib/CampaignPage.svelte';
	import NotInRoster from '#lib/view/NotInRoster.svelte';
	import { createApi, logOut, type User } from '#lib/api/client.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { KeptTyped } from '#lib/kept-typed.ts';
	import { endLogin, endLoginByLoggingOut, login } from '#lib/login.svelte.ts';
	import type { PageProps } from './$types';

	// What stands outside a campaign: the login, what a user reads who is part of
	// none, and what is typed and not saved. The rest is CampaignPage's.
	let { data, params }: PageProps = $props();

	const api = createApi({ baseUrl: apiBaseUrl(), onLoginEnded: endLogin });
	/** What each user typed and has not saved, also in an earlier page. */
	const kept = new KeptTyped(() => localStorage);
	onMount(() => kept.followTabs(window));

	/** What went wrong with logging out, said on the page once the menu has closed. */
	let logOutProblem: string | undefined = $state();
</script>

<CampaignPage {params} {kept} {logOutProblem}>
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
