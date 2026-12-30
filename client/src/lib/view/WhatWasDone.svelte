<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * What the page says above the lists of what the user did last: an entity or a
	 * text that was added, what became of a move, and that the campaign is in use again
	 * once they brought it back. In the place of the first it
	 * says what waits for ＋ while there is none.
	 */
	let {
		done,
		openPanel,
		leftInSheet
	}: {
		/** What was done last. */
		done: LastDone;
		/** The id of the entity whose panel is open, if any, which says itself what became of a move of it. */
		openPanel?: string | undefined;
		/** What to say of what waits for ＋, if anything does. */
		leftInSheet?: string | undefined;
	} = $props();
</script>

<!-- Kept while it is empty, so that what it says is announced. That an entity was added
     stays when the campaign cannot be read again after it, so nobody takes it for lost. -->
<div aria-live="polite">
	{#if done.added && done.addedTo !== undefined}
		<p class="notice">
			{m.entity_added({ title: done.added.entity.title, list: done.addedTo })}
			{#if done.added.entryRemoved}
				{m.entity_added_entry_removed()}
			{:else if done.added.session}
				{done.added.wasThere
					? m.entity_added_entry_was_there({ number: done.added.session.number })
					: m.entity_added_entry({ number: done.added.session.number })}
			{/if}
		</p>
	{:else if done.wroteOn}
		<p class="notice">
			{done.wroteOn.wasThere
				? m.text_added_was_there({ title: done.wroteOn.title, number: done.wroteOn.session })
				: m.text_added({ title: done.wroteOn.title, number: done.wroteOn.session })}
		</p>
	{:else if leftInSheet}
		<p class="notice">{leftInSheet}</p>
	{/if}
</div>
<!-- That the campaign is in use again; and of a move whose sheet went while it was under way, as Back closes it. Of an entity
     whose panel is open, that says it. Kept while it is empty, as above. -->
<div aria-live="polite">
	{#if done.saysMoveBeside(openPanel)}
		<p class="notice">{done.moved}</p>
	{:else if done.broughtBack}
		<p class="notice">{done.broughtBack}</p>
	{/if}
</div>

<style>
	/* As the page's other lines above the lists. */
	.notice {
		overflow-wrap: anywhere;
		margin: 0;
		padding: 1rem;
	}
</style>
