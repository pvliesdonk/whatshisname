<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextField } from 'm3-svelte';
	import type { UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';

	/**
	 * The sheet that corrects a campaign's name, as the canvas draws "Name and first session", so far
	 * without the number. It opens with the name focused, and calls onclose when it closes: by
	 * Cancel, Esc, a tap on the scrim, or its caller once what is typed is saved. While that is under
	 * way the sheet says so and stays open; when it fails it says why, and Save becomes Retry where
	 * trying again is the same request. When the browser refuses to keep what is typed, it says so
	 * above the field, for as long as it does.
	 */
	let {
		unsaved,
		notSaved,
		onsave,
		oncancel,
		onclose
	}: {
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: UnsavedCampaignCorrection;
		/** Why it is not saved, in the user's words, if there is a reason. */
		notSaved: string | undefined;
		/** Called to save what is typed, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	let start: HTMLElement | undefined;

	/** Gives the name focus, as when what lay over the sheet went by itself. */
	export function takeFocus(): void {
		start?.parentElement?.querySelector('input')?.focus();
	}

	let foot: { keepFieldInSight: () => void } | undefined = $state();
	// That nothing is kept pushes the field down that someone types in.
	$effect(() => {
		if (unsaved.kept === false) foot?.keepFieldInSight();
	});

	function cancel(): void {
		oncancel();
		close();
	}
</script>

<Sheet bind:this={sheet} heading={m.campaign_edit_heading()} held={unsaved.saving} {onclose}>
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite" bind:this={start}>
		{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	<!-- What is being saved cannot be changed meanwhile: a name that changes before it was sent has
	     nothing sent, and nothing would say so. -->
	<TextField
		label={m.campaign_name()}
		bind:value={unsaved.name}
		readonly={unsaved.saving}
		autofocus
	/>
	<!-- The foot alone: without onanswer it has no field. -->
	<SheetEntry
		bind:this={foot}
		label=""
		text=""
		saving={unsaved.saving}
		{notSaved}
		session={undefined}
		asks={undefined}
		onanswer={undefined}
		action={unsaved.retries ? m.sheet_retry() : m.correct_save()}
		ready={unsaved.isComplete}
		oncancel={cancel}
		{onsave}
	/>
</Sheet>

<style>
	/* As in the sheet that adds an entity. */
	.not-kept p {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.not-kept:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}
</style>
