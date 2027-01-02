<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The line that says that the campaign is archived, with Bring back in it, as the canvas draws
	 * it: under the top bar, or the bar of another screen of the campaign, and at the foot
	 * of a panel that covers the top bar. Under its words it says that the campaign is being
	 * brought back, or why that failed. Its caller has it in a live region, which announces
	 * that too, and whose corners it takes.
	 */
	let {
		saving,
		whyNot,
		onbringback
	}: {
		/** Whether the campaign is being brought back. */
		saving: boolean;
		/** Why the last try to bring it back failed, in the user's words, if it did. */
		whyNot?: string | undefined;
		/** Called when Bring back is chosen, also while a try is under way; without it there is none. */
		onbringback: (() => void) | undefined;
	} = $props();
</script>

<div class="line">
	<div class="type-body-medium">
		<p>{m.campaign_archived()}</p>
		{#if saving}
			<p>{m.sheet_saving()}</p>
		{:else if whyNot}
			<p>{whyNot}</p>
		{/if}
	</div>
	<!-- Not disabled while it saves, which would take its focus; choosing it again does nothing then. -->
	{#if onbringback}
		<Button variant="text" aria-disabled={saving} onclick={onbringback}>
			{m.campaign_bring_back()}
		</Button>
	{/if}
</div>

<style>
	.line {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		box-sizing: border-box;
		min-height: 3.75rem;
		padding: 0.5rem 0.25rem 0.5rem 1rem;
		border-radius: inherit;
		background-color: var(--m3c-surface-container);
		color: var(--m3c-on-surface);
		/* The button stays on one line; the text beside it wraps. */
		white-space: nowrap;
	}

	.line > div {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		white-space: normal;
	}

	p {
		margin: 0;
	}
</style>
