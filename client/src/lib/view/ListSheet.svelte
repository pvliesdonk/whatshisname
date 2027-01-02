<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button, TextField } from 'm3-svelte';
	import { tick } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { ArchiveInSheet } from '#lib/setup-lists.svelte.ts';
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
	 * With archive it has Archive too, at the left of its foot, and a question that takes the place of
	 * all this first, as before a member is unlinked (MemberSheet.svelte): Cancel leads back to the
	 * name, and so does a try that failed, of which the sheet then says why. Of the last list in use
	 * it says that before.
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
		archive,
		onarchive,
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
		/** Archiving the list that the sheet is of; without it the sheet has nothing of it. */
		archive?: ArchiveInSheet | undefined;
		/** Called when the question is answered with Archive, after which the caller closes the sheet once it is done. */
		onarchive?: () => void;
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
	const archiveId = `${checkboxId}-archive`;

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	let start: HTMLElement | undefined = $state();

	/** Gives the name focus, as when what lay over the sheet went by itself. */
	export function takeFocus(): void {
		start?.parentElement?.querySelector('input')?.focus();
	}

	let taken: HTMLElement | undefined = $state();
	let toggle: HTMLElement | undefined = $state();
	let foot: { keepFieldInSight: () => void } | undefined = $state();

	/**
	 * Scrolls the name or the switch back into sight, whichever has the focus. With large text
	 * WebKit's own scrolling leaves part of what gets the focus out of it.
	 */
	function keepInSight(): void {
		if (toggle && document.activeElement === toggle) toggle.scrollIntoView({ block: 'nearest' });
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

	const hasArchive = $derived(archive !== undefined);
	const canAsk = $derived(archive !== undefined && !archive.isLast);
	/** Whether the question was put and not answered yet. It goes once the list cannot be archived any more. */
	let isAsked = $derived<boolean | undefined>(canAsk ? false : undefined);
	/** The question while it shows: until it is answered, and then while the list is being archived. */
	const question = $derived(isAsked || archive?.saving ? archive?.question : undefined);

	// When Archive goes with the focus on it, as once a read finds the list archived.
	$effect(() =>
		hasArchive
			? () => {
					void tick().then(() => {
						if (document.activeElement === document.body) takeFocus();
					});
				}
			: undefined
	);

	function ask(): void {
		if (!archive?.waits) isAsked = true;
	}

	function confirm(): void {
		if (archive?.waits) return;
		isAsked = false;
		onarchive?.();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
		keepInSight();
	}

	function cancel(): void {
		oncancel();
		close();
	}
</script>

{#snippet archiveButton()}
	<!-- Not disabled, which would take its focus as the list becomes the last one or is being saved. -->
	<Button
		variant="text"
		aria-disabled={archive?.waits}
		aria-describedby={archive?.whyNot || archive?.isLast ? archiveId : undefined}
		onclick={ask}
	>
		<span class={{ waits: archive?.waits }}>{m.list_archive()}</span>
	</Button>
{/snippet}

<Sheet
	bind:this={sheet}
	heading={question?.heading ?? heading}
	held={unsaved.saving || archive?.saving === true}
	{onclose}
>
	{#if question}
		<p class="question type-body-large" id={archiveId}>{question.about}</p>
		<div class="actions">
			<!-- Kept while it is empty, so that what it says is announced. -->
			<p class="saving type-body-medium" role="status">
				{#if archive?.saving}{m.sheet_saving()}{/if}
			</p>
			<!-- Has focus, so that a key held down archives nothing. What is on its way to the server
			     cannot be called back. -->
			<Button
				variant="text"
				disabled={archive?.saving}
				aria-describedby={archiveId}
				{@attach focus}
				onclick={() => {
					isAsked = false;
				}}
			>
				{m.sheet_cancel()}
			</Button>
			<!-- Not disabled while it saves, which would take its focus. -->
			<Button variant="filled" aria-disabled={archive?.waits} onclick={confirm}>
				{m.list_archive()}
			</Button>
		</div>
	{:else}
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
		{#if archive?.whyNot}
			<p class="why type-body-medium" id={archiveId} role="alert" {@attach scrollIntoSight}>
				{archive.whyNot}
			</p>
		{:else if archive?.isLast}
			<p class="last type-body-medium" id={archiveId}>{m.list_last_in_use()}</p>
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
			action={unsaved.retries ? m.sheet_retry() : action}
			{ready}
			oncancel={cancel}
			start={archive ? archiveButton : undefined}
			{onsave}
		/>
	{/if}
</Sheet>

<style>
	/* As in the sheet that adds an entity. */
	.not-kept p,
	.why {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.not-kept:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* A long name breaks. */
	.question {
		margin: 0;
		overflow-wrap: anywhere;
		color: var(--m3c-on-surface-variant);
	}

	/* From the trailing side, as drawn. Where the two do not fit on one line, Archive is the last. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	.saving {
		flex: 1;
	}

	.saving,
	.last {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	.waits {
		opacity: 0.38;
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
