<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import CampaignScreen from '#lib/CampaignScreen.svelte';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's setup: its name and the number of its first session, as last read
	 * (docs/design/look.md, Campaign setup). It changes neither yet.
	 */
	let { reader, campaign: given, content, kept, onback }: ScreenProps = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const reads = untrack(() => new ScreenReads(reader, own));
	onDestroy(() => {
		reads.end();
	});
	/** Says that the campaign is in use again. */
	const lastDone = new LastDone(() => content);

	/** What to say of the first session: which number it has, or will have while there is none. */
	const firstSession = $derived.by(() => {
		const number = content.campaign.first_session_number;
		return content.latestSession
			? m.campaign_first_session({ number })
			: m.campaign_first_session_to_come({ number });
	});
</script>

<CampaignScreen
	title={m.campaign_setup()}
	isNamedInBar={false}
	{reader}
	campaign={own}
	{content}
	{kept}
	{onback}
	{reads}
	{lastDone}
	isCovered={false}
	onread={() => undefined}
>
	<div class="row">
		<p class="type-body-large">{content.campaign.name}</p>
		<p class="type-body-medium number">{firstSession}</p>
	</div>
</CampaignScreen>

<style>
	/* A long name wraps, and a word too long for the window breaks. */
	.row {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 3.75rem;
		padding: 0.25rem 1rem;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
	}

	.number {
		color: var(--m3c-on-surface-variant);
	}
</style>
