<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextField } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';

	/**
	 * The sheet with a list's name and whether it has a checkbox, for one to add or to correct, as the
	 * canvas draws "Edit list". It opens with the name focused, and calls onclose when it closes: by
	 * Cancel, Esc, a tap on the scrim, or its caller once what is typed is saved. While that is under
	 * way the sheet says so and stays open; when it fails it says why, and the button that saves
	 * becomes Retry where trying again is the same request. That another list has the name is said
	 * under the name, which takes the focus then. When the browser refuses to keep what is typed, it
	 * says so above the name, for as long as it does.
	 *
	 * The switch is a button of this project's own, as wide as the sheet, and not m3-svelte's
	 * (docs/design/reference/cross-platform-look.md, on its switch).
	 */
	let {
		heading,
		action,
		ready,
		unsaved,
		nameTaken,
		notSaved,
		onsave,
		oncancel,
		onclose
	}: {
		/** The sheet's heading. */
		heading: string;
		/** The words of the button that saves. */
		action: string;
		/** Whether that can be chosen. */
		ready: boolean;
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: {
			name: string;
			hasCheckbox: boolean;
			/** Whether a save is under way. */
			readonly saving: boolean;
			/** Whether the browser keeps it, or refused to. */
			readonly kept: boolean | undefined;
			/** Whether saving it again is the same request. */
			readonly retries: boolean;
		};
		/** Which list has the name already, in the user's words, if that is why it is not saved. */
		nameTaken: string | undefined;
		/** Why else it is not saved, in the user's words, if there is a reason. */
		notSaved: string | undefined;
		/** Called to save what is typed, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const checkboxId = $props.id();
	const aboutId = `${checkboxId}-about`;
	const takenId = `${checkboxId}-taken`;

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

	let taken: HTMLElement | undefined = $state();
	let toggle: HTMLElement | undefined;
	let foot: { keepFieldInSight: () => void } | undefined = $state();

	/**
	 * Scrolls the name or the switch back into sight, whichever has the focus. With large text
	 * WebKit's own scrolling leaves part of what gets the focus out of it.
	 */
	function keepInSight(): void {
		if (document.activeElement === toggle) toggle.scrollIntoView({ block: 'nearest' });
		else foot?.keepFieldInSight();
	}

	// That nothing is kept pushes down what has the focus.
	$effect(() => {
		if (unsaved.kept === false) keepInSight();
	});

	// The name is what to change now, and stands with the words under it.
	$effect(() => {
		if (!taken) return;
		taken.scrollIntoView({ block: 'nearest' });
		takeFocus();
		keepInSight();
	});

	function cancel(): void {
		oncancel();
		close();
	}
</script>

<Sheet bind:this={sheet} {heading} held={unsaved.saving} {onclose}>
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite" bind:this={start}>
		{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	<!-- What is being saved cannot be changed meanwhile, nor can the switch: what changes before it
	     was sent has nothing sent, and nothing would say so. -->
	<div class="name">
		<TextField
			label={m.list_name()}
			bind:value={unsaved.name}
			readonly={unsaved.saving}
			error={nameTaken !== undefined}
			aria-invalid={nameTaken !== undefined}
			aria-describedby={nameTaken === undefined ? undefined : takenId}
			onfocus={keepInSight}
			autofocus
		/>
		{#if nameTaken}
			<p class="taken type-body-medium" id={takenId} role="alert" bind:this={taken}>
				<strong>{m.sheet_not_saved()}</strong>
				{nameTaken}
			</p>
		{/if}
	</div>
	<!-- Not disabled while it saves, which would take its focus. -->
	<button
		type="button"
		class="m3-layer"
		role="switch"
		aria-checked={unsaved.hasCheckbox}
		aria-labelledby={checkboxId}
		aria-describedby={aboutId}
		aria-disabled={unsaved.saving}
		bind:this={toggle}
		onfocus={() => {
			// Not for a tap or a click: it would take the switch away before the press is one.
			if (toggle?.matches(':focus-visible')) keepInSight();
		}}
		onclick={() => {
			if (!unsaved.saving) unsaved.hasCheckbox = !unsaved.hasCheckbox;
		}}
	>
		<span class="words">
			<span class="type-body-large" id={checkboxId}>{m.list_checkbox()}</span>
			<span class="about type-body-medium" id={aboutId}>{m.list_checkbox_about()}</span>
		</span>
		<span class="track"><span class="handle"></span></span>
	</button>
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
		action={unsaved.retries ? m.sheet_retry() : action}
		{ready}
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

	.name {
		display: flex;
		flex-direction: column;
	}

	/* A name in it is spelled as it was typed. */
	.taken {
		margin: 0;
		padding: 0.375rem 1rem 0;
		white-space: pre-wrap;
		color: var(--m3c-error);
	}

	/* They scroll into sight clear of a foot whose buttons stand on two rows, as with large text on
	   a narrow phone. */
	.name :global(.m3-container > input),
	.taken,
	button {
		scroll-margin-block-end: 4rem;
	}

	/* The switch goes under the words where both do not fit. */
	button {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem 0.75rem;
		min-height: 3.5rem;
		padding: 0.375rem 0.5rem 0.375rem 1rem;
		border: 0;
		border-radius: var(--m3-shape-medium);
		background: none;
		color: var(--m3c-on-surface);
		text-align: start;
		cursor: pointer;
	}

	button:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.words {
		display: flex;
		flex: 1 1 8rem;
		flex-direction: column;
		min-width: 0;
	}

	.about {
		color: var(--m3c-on-surface-variant);
	}

	/* Material's switch: 52 by 32, a handle of 16 while it is off and of 24 while it is on. */
	.track {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		width: 3.25rem;
		height: 2rem;
		border: 0.125rem solid var(--m3c-outline);
		border-radius: 1rem;
		background-color: var(--m3c-surface-container-highest);
		transition:
			border-color var(--m3-easing-fast),
			background-color var(--m3-easing-fast);
	}

	/* All border, which forced colours leave in sight where they take a background away. */
	.handle {
		box-sizing: border-box;
		width: 1rem;
		height: 1rem;
		margin-inline-start: 0.375rem;
		border: 0.5rem solid var(--m3c-outline);
		border-radius: 50%;
		transition: all var(--m3-easing-fast);
	}

	[aria-checked='true'] .track {
		border-color: var(--m3c-primary);
		background-color: var(--m3c-primary);
	}

	[aria-checked='true'] .handle {
		width: 1.5rem;
		height: 1.5rem;
		margin-inline-start: 1.25rem;
		border-width: 0.75rem;
		border-color: var(--m3c-on-primary);
	}
</style>
