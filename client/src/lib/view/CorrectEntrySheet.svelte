<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import type { Entity } from '#lib/api/client.ts';
	import type { UnsavedEntryCorrection } from '#lib/entry-correction.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';

	/**
	 * The sheet that Correct at an entry opens, as the canvas draws "Correct an entry": who
	 * wrote the entry, that saving replaces the whole text, a field with that text, Cancel and
	 * Save. It opens with the field focused, and is otherwise as the sheet that corrects an
	 * entity (EditEntitySheet.svelte).
	 *
	 * Saving without text removes the entry, so Save then asks once, in the same sheet, as the
	 * start of a session does (SessionSheet.svelte). When the removal fails the sheet is back
	 * at the field, which says why, and saving again asks nothing more while it stays open and
	 * the field stays empty.
	 *
	 * Remove stands clear of where Save stood, so that a double tap on Save removes nothing.
	 */
	let {
		unsaved,
		session,
		writtenBy,
		entities,
		notSaved,
		onsave,
		oncancel,
		onclose
	}: {
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: UnsavedEntryCorrection;
		/** The number of the entry's session. */
		session: number;
		/** The names of those who wrote the entry; none while they are not known. */
		writtenBy: readonly string[];
		/** The campaign's entities, whose titles the text shows for a mention. */
		entities: readonly Entity[];
		/** Why the last save failed, in the user's words, if it did. */
		notSaved?: string | undefined;
		/** Called to save what is typed, or to remove the entry once the user said so, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const aboutId = $props.id();
	const names = $derived(new Intl.ListFormat(getLocale()).format(writtenBy));
	/**
	 * How far the user is with removing the entry. It starts over when there is text again, also
	 * by another tab, and when the sheet opens.
	 */
	let removal = $derived<'not-asked' | 'asked' | 'under-way' | 'confirmed' | undefined>(
		unsaved.text.trim() === '' ? 'not-asked' : undefined
	);
	/** Whether the question shows: until it is answered, and then while the entry is being removed. */
	const asks = $derived(removal === 'asked' || (removal === 'under-way' && unsaved.saving));

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	let start: HTMLElement | undefined = $state();

	/** Gives the field focus, as when what lay over the sheet went by itself. */
	export function takeFocus(): void {
		start?.parentElement?.querySelector('textarea')?.focus();
	}

	/** Has a next try to remove the entry ask nothing, as the user said so where both versions were. */
	export function confirmRemoval(): void {
		if (removal) removal = 'confirmed';
	}

	let fields: { keepFieldInSight: () => void } | undefined = $state();
	// That nothing is kept pushes the field down that someone types in.
	$effect(() => {
		if (unsaved.kept === false) fields?.keepFieldInSight();
	});

	/**
	 * Saves what is typed, once the user has said that an entry without text is to go. With
	 * someone else's text to choose from, the choice asks that.
	 */
	function save(): void {
		if (removal === 'not-asked' && !unsaved.choice) {
			removal = 'asked';
			return;
		}
		// After a try that failed, which the field and not the question then waits for.
		if (removal === 'under-way') removal = 'confirmed';
		onsave();
	}

	function remove(): void {
		if (unsaved.saving) return;
		removal = 'under-way';
		onsave();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	function cancel(): void {
		oncancel();
		close();
	}
</script>

<Sheet
	bind:this={sheet}
	heading={asks ? m.remove_entry_question() : m.entry_correct_session({ number: session })}
	held={unsaved.saving}
	{onclose}
>
	{#if asks}
		<p class="about type-body-large" id={aboutId}>{m.remove_entry_about({ number: session })}</p>
		<div class="actions">
			<!-- Not disabled while it saves, which would take its focus. -->
			<Button variant="filled" aria-disabled={unsaved.saving} onclick={remove}>
				{m.remove_entry()}
			</Button>
			<!-- Has focus, so that a key held down removes nothing. What is on its way to the
			     server cannot be called back. -->
			<Button
				variant="text"
				disabled={unsaved.saving}
				aria-describedby={aboutId}
				{@attach focus}
				onclick={() => {
					removal = 'not-asked';
				}}
			>
				{m.sheet_cancel()}
			</Button>
			<!-- Kept while it is empty, so that what it says is announced. -->
			<p class="saving type-body-medium" role="status">
				{#if unsaved.saving}{m.sheet_saving()}{/if}
			</p>
		</div>
	{:else}
		<p class="about type-body-medium" id={aboutId} bind:this={start}>
			{#if names}{m.correct_entry_by({ names })}{/if}
			{m.correct_entry_whole()}
		</p>
		<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
		<div class="said type-body-medium" aria-live="polite">
			{#if unsaved.kept === false && removal === undefined}<p>{m.text_not_kept()}</p>{/if}
		</div>
		<!-- An entry stays in its session, so nothing is asked, nor answered. -->
		<SheetEntry
			bind:this={fields}
			label={m.correct_entry_text()}
			bind:text={unsaved.text}
			{entities}
			field={{ autofocus: true, 'aria-describedby': aboutId }}
			saving={unsaved.saving}
			{notSaved}
			session={undefined}
			asks={undefined}
			onanswer={() => undefined}
			action={unsaved.retries ? m.sheet_retry() : m.correct_save()}
			ready
			oncancel={cancel}
			onsave={save}
		/>
	{/if}
</Sheet>

<style>
	.about {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	/* From the leading side, so that Remove is clear of where Save stood (#640). On one line
	   nothing stands there, and a second tap leaves the question to be read. Remove comes
	   first: where the two do not fit on one line, Cancel is the one on Save's. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	/* Cancel, scrolled into view as it takes focus, keeps the sheet's foot below it. Flush
	   with the window's edge it would bring Remove down to where Save stood. */
	:global(dialog):has(.actions) {
		scroll-padding-bottom: 1.5rem;
	}

	.saving {
		flex: 1;
		margin: 0;
		text-align: end;
		color: var(--m3c-on-surface-variant);
	}

	/* As in the sheet that adds an entity. */
	.said {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.said p {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.said:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}
</style>
