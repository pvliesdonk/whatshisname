<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import type { Answer, User, VersionInfo } from '#lib/api/client.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The user's own part of the top bar's menu, under the links to the campaign's
	 * screens (CampaignLinks.svelte): who is logged in, the server's version, and
	 * Log out. It closes the menu as it logs out, so its
	 * caller hears what went wrong and says it outside the menu
	 * (docs/design/look.md, Top bar).
	 */
	let {
		me,
		version,
		loginEnded,
		menuId,
		logOut,
		onloggedout,
		onproblem
	}: {
		/** Who is logged in, once the server answers. */
		me: Promise<Answer<User>>;
		/** The server's name and version, once it answers. */
		version: Promise<Answer<VersionInfo>>;
		/** Whether the login has ended since `me` was asked. */
		loginEnded: boolean;
		/** The id of the menu this is in, which Log out closes. */
		menuId: string;
		/** Asks the server to log the user out. */
		logOut: () => Promise<Answer<null>>;
		/** Called once the server has logged the user out. */
		onloggedout: () => void;
		/** Called with what went wrong with logging out, and with nothing when a new try starts. */
		onproblem: (problem: string | undefined) => void;
	} = $props();

	// Under a developer's fixed name the server has no
	// logout, and answers 404; an ended login is said by the layout, as everywhere.
	async function onLogOut() {
		// A new try says nothing about the last one's failure.
		onproblem(undefined);
		const answer = await logOut();
		if (answer.ok) onloggedout();
		else if (answer.reason === 'status' && answer.status === 404)
			onproblem(m.log_out_not_possible());
		else if (answer.reason === 'status' && answer.status === 503)
			onproblem(m.log_out_still_logged_in());
		// Any other failure leaves open whether the login session has ended.
		else if (answer.reason !== 'login-ended') onproblem(m.log_out_failed());
	}
</script>

<!-- Announced when it fills in while the menu is open, without a second
     status beside the version's; a closed menu is out of the
     accessibility tree (docs/design/reference/popover-menu.md). -->
<p class="line type-body-medium" aria-live="polite">
	{#await me then answer}
		<!-- The name is what the server said as the page loaded: once a later call finds
		     the login ended, nobody is named any more. -->
		{#if loginEnded}
			<!-- The layout says the login has ended. -->
		{:else if answer.ok}
			{m.me_logged_in(answer.value)}
		{:else if answer.reason !== 'login-ended'}
			{m.me_unknown()}
		{/if}
	{/await}
</p>
<p class="line type-body-medium" role="status">
	{#await version}
		{m.server_asking()}
	{:then answer}
		{#if answer.ok}
			{m.server_version(answer.value)}
		{:else}
			{whyFailed(answer)}
		{/if}
	{/await}
</p>
{#await me then answer}
	{#if answer.ok && !loginEnded}
		<!-- Closes the menu as it logs out, so what follows shows on the page;
		     the div keeps the button at the start, as a menu's items are. -->
		<div class="action">
			<Button variant="text" onclick={onLogOut} popovertarget={menuId} popovertargetaction="hide">
				{m.log_out()}
			</Button>
		</div>
	{/if}
{/await}

<style>
	.action {
		padding-inline: 0.25rem;
	}

	/* The menu's text lines, set in from its edge as its buttons' labels are. */
	.line {
		margin: 0;
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
