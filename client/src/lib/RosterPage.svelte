<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import CampaignScreen from '#lib/CampaignScreen.svelte';
	import RosterMembers from '#lib/RosterMembers.svelte';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { login } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's roster: its members and what changes them (RosterMembers.svelte), under the line
	 * that says who they are (docs/design/look.md, The roster). An archived campaign's has the line
	 * that says so, and nothing that changes them. All of it scrolls as one.
	 */
	let { reader, campaign: given, content, kept, onback }: ScreenProps = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const reads = untrack(() => new ScreenReads(reader, own));
	onDestroy(() => {
		reads.end();
	});

	/**
	 * Lets go of the campaign, of which the user is no part any more, and reads what is there for them
	 * instead. This screen goes with the campaign, so it does not wait for that as `readAgain` does.
	 */
	async function leaveCampaign(): Promise<void> {
		if (own.id !== undefined) reader.leave(own.id);
		if (!login.ended) await reader.read();
	}

	/** Takes note that the user asks to leave the campaign, before the server is asked. */
	function startLeaving(): void {
		reader.startLeaving(content.campaign.id);
	}

	/** Says that a member was added, archived or brought back, or that the campaign is in use again. */
	const lastDone = new LastDone(() => content);
	/** What the roster has in common with the campaign's other screens, which can take the focus. */
	let frame: { takeFocus: () => void; isFocusFree: () => boolean } | undefined = $state();
	/** The members, which give the screen their rows once they are there. */
	let members:
		{ rowsForScreen: () => Snippet; isCovering: () => boolean; lookAgain: () => void } | undefined =
		$state();
	const rows = $derived(members?.rowsForScreen());
</script>

<CampaignScreen
	bind:this={frame}
	title={m.roster()}
	{reader}
	{content}
	{kept}
	{onback}
	{reads}
	{lastDone}
	isCovered={members?.isCovering() ?? false}
	onread={() => members?.lookAgain()}
>
	<p class="type-body-medium">{m.roster_about()}</p>
	{@render rows?.()}
</CampaignScreen>

<RosterMembers
	bind:this={members}
	{content}
	{kept}
	{reads}
	{lastDone}
	{frame}
	{startLeaving}
	{leaveCampaign}
/>

<style>
	p {
		margin: 0;
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
