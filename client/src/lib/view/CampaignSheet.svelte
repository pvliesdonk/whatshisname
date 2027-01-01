<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextField } from 'm3-svelte';
	import type { UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
	import type { NumbersLine } from '#lib/campaign-numbers.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { onceRested } from './after-typing.svelte.ts';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';

	/**
	 * The sheet that corrects a campaign's name and the number of its first session, as the canvas
	 * draws "Name and first session". Under the number stands what it makes of the sessions' numbers,
	 * at each key for who sees it and once the typing rests for a screen reader. Without that line it
	 * has the name alone, as for someone who is not given the number. It opens with the name focused,
	 * and calls onclose when it closes: by Cancel, Esc, a tap on the scrim, or its caller once what is
	 * typed is saved. While that is under way the sheet says so and stays open; when it fails it says
	 * why, and Save becomes Retry where trying again is the same request. When the browser refuses to
	 * keep what is typed, it says so above the fields, for as long as it does.
	 */
	let {
		unsaved,
		numbers,
		notSaved,
		onsave,
		oncancel,
		onclose
	}: {
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: UnsavedCampaignCorrection;
		/** What stands under the number; `undefined` leaves the number out. */
		numbers: NumbersLine | undefined;
		/** Why it is not saved, in the user's words, if there is a reason. */
		notSaved: string | undefined;
		/** Called to save what is typed, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	/** Whether a save would send a number that the sheet does not show, as one typed on Campaign setup: Save waits then. */
	const hidesNumber = $derived(numbers === undefined && unsaved.correctsNumber);
	const numbersId = $props.id();
	const rested = onceRested(() => numbers?.said);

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

<Sheet
	bind:this={sheet}
	heading={numbers ? m.campaign_edit_heading() : m.campaign_name()}
	held={unsaved.saving}
	{onclose}
>
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite" bind:this={start}>
		{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	<!-- What is being saved cannot be changed meanwhile: what changes before it was sent has
	     nothing sent, and nothing would say so. -->
	<TextField
		label={m.campaign_name()}
		bind:value={unsaved.name}
		readonly={unsaved.saving}
		autofocus
	/>
	{#if numbers}
		<div class="number">
			<!-- The digits alone on a phone's keyboard, and what is typed stays as it is
			     (docs/design/reference/numeric-keyboard.md). With large text WebKit's own scrolling
			     leaves a field that gets focus behind the foot. -->
			<TextField
				label={m.campaign_number()}
				bind:value={unsaved.firstSessionNumber}
				readonly={unsaved.saving}
				inputmode="numeric"
				autocomplete="off"
				aria-describedby={numbersId}
				onfocus={() => foot?.keepFieldInSight()}
			/>
			<div class="line type-body-medium">
				<p aria-hidden="true">{numbers.said}</p>
				{#each numbers.room as line (line)}<span data-words={line}></span>{/each}
			</div>
			<p class="unseen" id={numbersId} aria-live="polite">{rested()}</p>
		</div>
	{/if}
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
		ready={unsaved.isComplete && !hidesNumber}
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

	.number {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
	}

	/* The field scrolls into sight with room for a line under it, and with large text on a narrow
	   phone clear of a foot whose buttons stand on two rows. */
	.number :global(.m3-container > input) {
		scroll-margin-block-end: 4rem;
	}

	/* The label takes a second line where it does not fit on one, over which m3-svelte would lay
	   what is typed. */
	@container (max-width: 13.5rem) {
		.number > :global(.m3-container:has(> input)) {
			height: 4.5rem;
		}

		.number > :global(.m3-container > input) {
			padding-block-start: 2.5rem;
		}
	}

	/* As high as the longest line there can be, so that the fields stay where they are while one types. */
	.line {
		display: grid;
		padding: 0.375rem 1rem 0;
		color: var(--m3c-on-surface-variant);
	}

	.line > * {
		grid-area: 1 / 1;
	}

	.line > span::before {
		content: attr(data-words);
		visibility: hidden;
	}

	p {
		margin: 0;
	}

	/* On the page for a screen reader, without a place in the sheet. */
	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
