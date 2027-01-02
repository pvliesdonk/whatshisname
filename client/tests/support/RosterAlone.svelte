<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import RosterMembers from '../../src/lib/RosterMembers.svelte';
	import type { Api } from '../../src/lib/api/client.ts';
	import type { CampaignReader } from '../../src/lib/campaign.svelte.ts';
	import type { KeptCampaigns } from '../../src/lib/kept-campaigns.svelte.ts';
	import { LastDone } from '../../src/lib/last-done.svelte.ts';

	/** The members of the open campaign with their sheets, on a screen with nothing else, which shows a progress bar while it is told that anything of them is being saved. */
	let {
		api,
		reader,
		kept,
		waits
	}: {
		/** The server, for what is changed. */
		api: Api;
		/** Has read the campaign. */
		reader: CampaignReader;
		/** What is typed. */
		kept: KeptCampaigns;
		/** Whether the members are told to wait. */
		waits: boolean;
	} = $props();

	const content = $derived(reader.open.content);
	const lastDone = new LastDone(() => content);
	const readAgain = () => reader.read();
	const reads = {
		api: untrack(() => api),
		isGone: false,
		read: () => void readAgain(),
		readAgain,
		seeThrough: (change: Promise<void>) => change
	};
	const nothing = () => undefined;
	const frame = { takeFocus: nothing, isFocusFree: () => false };

	let members: { rowsForScreen: () => Snippet; isSaving: () => boolean } | undefined = $state();
	const rows = $derived(members?.rowsForScreen());
	const isSaving = $derived(members?.isSaving() ?? false);
</script>

{@render rows?.()}
{#if isSaving}<progress></progress>{/if}
{#if content}
	<RosterMembers
		bind:this={members}
		{content}
		{kept}
		{reads}
		{lastDone}
		{frame}
		startLeaving={nothing}
		leaveCampaign={(goOn: () => Promise<void>) => goOn()}
		{waits}
	/>
{/if}
