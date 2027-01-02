<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { LeftOver, NotSaved } from '#lib/waiting.svelte.ts';

	/**
	 * What the page says above the lists of what is typed and not saved: a line for what
	 * comes back where it was typed, and all that was typed about an entity that is gone,
	 * in a campaign the user is not part of any more, or in none that is known, to read, copy
	 * or throw away.
	 */
	let {
		notSaved,
		leftOver,
		onthrowaway
	}: {
		/** What comes back where it was typed. */
		notSaved: readonly NotSaved[];
		/** What was typed and has no place to come back in. */
		leftOver: readonly LeftOver[];
		/** Called when the user throws one of these away. */
		onthrowaway: (left: LeftOver) => void;
	} = $props();
</script>

<!-- Kept while it is empty, so that what it says is announced. -->
<div aria-live="polite">
	{#each notSaved as { id, words } (id)}
		<p class="notice">{words}</p>
	{/each}
	{#each leftOver as left (left.id)}
		<div class="notice">
			<p id="left-over-{left.id}">{left.about}</p>
			<!-- A field, which a keyboard can scroll and copy from. -->
			<textarea readonly rows="3" aria-labelledby="left-over-{left.id}">{left.words}</textarea>
			<Button
				variant="text"
				onclick={() => {
					onthrowaway(left);
				}}
			>
				{m.text_throw_away()}
			</Button>
		</div>
	{/each}
</div>

<style>
	/* As the page's other lines above the lists. */
	.notice {
		overflow-wrap: anywhere;
		margin: 0;
		padding: 1rem;
	}

	.notice p {
		margin: 0;
	}

	.notice textarea {
		box-sizing: border-box;
		width: 100%;
		margin-block: 0.5rem;
		padding: 0.75rem 1rem;
		border: none;
		border-radius: var(--m3-shape-medium);
		resize: none;
		background-color: var(--m3c-surface-container-highest);
		color: var(--m3c-on-surface);
		font: inherit;
	}
</style>
