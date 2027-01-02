<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onMount, untrack } from 'svelte';
	import type { Api } from '#lib/api/client.ts';
	import type { CampaignReader } from '#lib/campaign.svelte.ts';
	import { EveryCampaign } from '#lib/every-campaign.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { login, onShownAgain } from '#lib/login.svelte.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';
	import AllCampaigns from '#lib/view/AllCampaigns.svelte';
	import { takeFocusAsLinesGo } from '#lib/view/as-lines-go.svelte.ts';
	import ScreenFrame from '#lib/view/ScreenFrame.svelte';

	/**
	 * Every campaign of the notebook, for an admin, part of them or not (docs/design/look.md, All
	 * campaigns). It reads them as it opens and as the page is shown again, and nothing of what a
	 * group wrote. Its route shows it to an admin alone.
	 */
	let {
		api,
		reader,
		kept,
		user,
		onback
	}: {
		/** The server. The same one for as long as the screen is there. */
		api: Api;
		/** Reads the user's own campaigns, and who they are. The same one for as long as the screen is there. */
		reader: CampaignReader;
		/** What the user typed and has not saved, on the other screens. */
		kept: KeptCampaigns;
		/** The admin's id. The same one for as long as the screen is there. */
		user: string;
		/** Called when Back is chosen. */
		onback: () => void;
	} = $props();

	/** Read who the user is, by which this screen stays or goes: not once the login has ended, when that could only fail. */
	function readUser(): void {
		if (!login.ended) void reader.read();
	}
	// A refusal has the user read again and never this list, or each would start the next one.
	const every = new EveryCampaign(
		untrack(() => api),
		readUser
	);
	/** Read every campaign, with the same exception. */
	function read(): void {
		if (!login.ended) void every.read();
	}
	onMount(read);
	onMount(() =>
		onShownAgain(document, () => {
			kept.showAgain(user);
			readUser();
			read();
		})
	);

	/** Why the last read failed; nothing once the login ended, which the layout says. */
	const failure = $derived(login.ended ? undefined : every.failure);
	/** What to say of that, or of the read under way: of one that goes well nothing, once there are campaigns. */
	const said = $derived.by(() => {
		if (every.reading && (failure !== undefined || !every.campaigns))
			return m.all_campaigns_reading();
		if (!failure) return undefined;
		const why = failure.reason === 'not-an-admin' ? undefined : whyFailed(failure);
		const what = every.campaigns ? m.all_campaigns_behind() : m.all_campaigns_not_read();
		return [what, why].filter(Boolean).join(' ');
	});

	let frame: { takeFocus: () => void } | undefined = $state();
	// Try again goes once a read went well, and its focus with it.
	takeFocusAsLinesGo(
		() => [failure !== undefined],
		() => frame?.takeFocus()
	);
</script>

<ScreenFrame bind:this={frame} title={m.all_campaigns()} {onback} isCovered={false}>
	<!-- Kept while it is empty, so that what it says is announced. -->
	<div aria-live="polite">
		{#if said}<p>{said}</p>{/if}
	</div>
	{#if failure}
		<!-- Not disabled while it reads: that would take its focus, and choosing it
		     again starts over when the answer does not come. -->
		<div class="again">
			<Button variant={every.campaigns ? 'text' : 'filled'} onclick={read}>
				{m.campaign_try_again()}
			</Button>
		</div>
	{/if}
	{#if every.campaigns}<AllCampaigns campaigns={every.campaigns.data} />{/if}
</ScreenFrame>

<style>
	p {
		margin: 0;
		padding: 1rem;
	}

	.again {
		padding: 0 1rem 1rem;
	}
</style>
