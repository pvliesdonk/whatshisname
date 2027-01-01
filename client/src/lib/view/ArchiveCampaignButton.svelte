<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * What archives a campaign, at the end of a screen: under a line across, what that means and the
	 * button, as the canvas draws it in `Setup` and `AdminCampaign`. The button asks first, by
	 * ArchiveCampaignSheet.svelte, which its caller has.
	 */
	let {
		saving,
		whyNot,
		isCovered,
		onask
	}: {
		/** Whether the campaign is being archived, or something saved that this waits for: the button is then disabled to a screen reader, and keeps its focus. */
		saving: boolean;
		/** Why the last try to archive it failed, in the user's words, if it did. */
		whyNot: string | undefined;
		/** Whether a sheet lies over the screen, which then says itself what becomes of a save. */
		isCovered: boolean;
		/** Called when the button is chosen, also while it waits. */
		onask: () => void;
	} = $props();

	const aboutId = $props.id();
	let archive: HTMLElement | undefined = $state();

	/** Gives focus to the button, also where a tap on it gave it none. */
	export function focusButton(): void {
		archive?.querySelector('button')?.focus();
	}
</script>

<div class="archive" bind:this={archive}>
	<p class="type-body-medium" id={aboutId}>{m.campaign_archive_line()}</p>
	<Button
		variant="outlined"
		aria-haspopup="dialog"
		aria-describedby={aboutId}
		aria-disabled={saving}
		onclick={onask}
	>
		{m.campaign_archive()}
	</Button>
	<!-- What a sheet says while it is open: a phone's Back can close one during a save. Kept while
	     it is empty, so that what it says is announced. -->
	<div class="said type-body-medium" aria-live="polite">
		{#if !isCovered}
			{#if saving}
				<p>{m.sheet_saving()}</p>
			{:else if whyNot}
				<p>{whyNot}</p>
			{/if}
		{/if}
	</div>
</div>

<style>
	p {
		margin: 0;
	}

	/* A line across, and under it what belongs to the button. */
	.archive {
		margin: 1rem 1rem 0;
		padding-block-start: 1rem;
		border-block-start: 1px solid var(--m3c-outline-variant);
		color: var(--m3c-on-surface-variant);
	}

	.archive > p {
		margin-block-end: 0.75rem;
	}

	.said > p {
		margin-block-start: 0.5rem;
	}
</style>
