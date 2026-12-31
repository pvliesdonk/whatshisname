<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import type { Failure } from '#lib/api/client.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The line above a campaign's screen that says that the campaign could not be read again, so that
	 * what others wrote lately may be missing, and why, with Try again. While that reads it says so.
	 */
	let {
		isBehind,
		failure,
		onagain
	}: {
		/** Whether the last read to end failed while the screen has something to show. */
		isBehind: boolean;
		/** Why it failed; none while the next read is under way. */
		failure: Failure | undefined;
		/** Called when Try again is chosen, also while a read is under way. */
		onagain: () => void;
	} = $props();
</script>

<!-- Kept while it is empty, so that what it says is announced, without interrupting. -->
<div aria-live="polite">
	{#if isBehind}
		<div class="behind">
			<p class="type-body-medium">
				{#if failure}
					{m.campaign_behind()} {whyFailed(failure)}
				{:else}
					{m.campaign_reading()}
				{/if}
			</p>
			<!-- Not disabled while it reads: that would take its focus, and choosing it
			     again starts over when the answer does not come. -->
			<Button variant="text" onclick={onagain}>{m.campaign_try_again()}</Button>
		</div>
	{/if}
</div>

<style>
	/* The window's first line while it shows, so it keeps clear of the status bar itself. */
	.behind {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: calc(0.25rem + env(safe-area-inset-top)) 0.25rem 0.25rem 1rem;
		background-color: var(--m3c-surface-container);
		/* Try again stays on one line; the text beside it wraps. */
		white-space: nowrap;
	}

	p {
		margin: 0;
		white-space: normal;
	}
</style>
