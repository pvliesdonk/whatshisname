<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button, TextFieldMultiline } from 'm3-svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import MentionField from './MentionField.svelte';
	import MentionPopup from './MentionPopup.svelte';
	import type { MentionOffer } from './mention-offer.svelte.ts';
	import SessionQuestion from './SessionQuestion.svelte';
	import type { SessionView } from './types.ts';

	/**
	 * What a sheet with a text ends with, whether it adds an entity, writes on one or
	 * corrects one: the field for the text, for an entry the session it goes into or the
	 * question which one (capture flow, section 3), why the last save failed, and Cancel
	 * and the button that saves. That one waits for the answer to the question while there
	 * is a text, and the answer gives the field focus. While it is being saved it
	 * says so, and nothing can be changed.
	 */
	let {
		label,
		text = $bindable(),
		entities,
		saving,
		notSaved,
		session,
		asks,
		onanswer,
		action,
		ready,
		oncancel,
		onsave,
		field
	}: {
		/** What the field is for. */
		label: string;
		/** What is typed in the field. */
		text: string;
		/** The campaign's entities, for a text that can mention them; without them it is a text without mentions. */
		entities?: readonly Entity[] | undefined;
		/** Whether a save is under way. */
		saving: boolean;
		/** Why the last save failed, in the user's words, if it did. */
		notSaved: string | undefined;
		/** The number of the session the text goes into, if that is known. */
		session: number | undefined;
		/** The latest session and the next one's number, when a text asks which it goes into. */
		asks: { latest: SessionView; next: number } | undefined;
		/** Called with the session new entries go into once the question is answered; without it there is no field. */
		onanswer: ((session: number) => void) | undefined;
		/** The words of the button that saves. */
		action: string;
		/** Whether there is something to save, apart from the answer to the question. */
		ready: boolean;
		/** Called when Cancel is chosen. */
		oncancel: () => void;
		/** Called to save. */
		onsave: () => void;
		/** What more the field gets: whether it takes focus as it comes in, and what describes it. */
		field?: { autofocus: true; 'aria-describedby': string };
	} = $props();

	// Whether the question was answered here, so the field takes focus in place of
	// the button that went.
	let answered = $state(false);

	/** Whether saving waits for the answer to the question. */
	const waits = $derived(asks !== undefined && text.trim() !== '');

	// The question once saving waits for it, and why the save failed, can stand under
	// Cancel and the button that saves, or push the field there.
	let question: HTMLElement | undefined = $state();
	let reason: HTMLElement | undefined = $state();
	$effect(() => {
		const comesIn = waits ? question : reason;
		if (!comesIn) return;
		comesIn.scrollIntoView({ block: 'nearest' });
		keepFieldInSight();
	});

	let actions: HTMLElement | undefined;

	/** What the field offers for an @ typed in it, which stands with the buttons at the foot. */
	let offer: MentionOffer | undefined = $state.raw();
	const offered = $derived(offer?.entities.length ?? 0);
	$effect(() => {
		if (saving) offer?.stop();
	});
	// As the list comes and changes, as more is typed, which can go on another line, and as a
	// phone's keyboard comes or the phone is turned, which gives the list another height.
	$effect(() => {
		const sheet = actions?.closest('dialog');
		if (!sheet || offered === 0 || !offer?.query) return undefined;
		const keepInSight = () => {
			sheet.style.scrollPaddingBottom = `${String(actions?.offsetHeight)}px`;
			keepFieldInSight();
		};
		keepInSight();
		window.visualViewport?.addEventListener('resize', keepInSight);
		return () => {
			window.visualViewport?.removeEventListener('resize', keepInSight);
			sheet.style.scrollPaddingBottom = '';
		};
	});

	/**
	 * Scrolls the field in the sheet that someone types in back into sight. Above a
	 * phone's keyboard the sheet scrolls, and what comes into it can push that field out.
	 * While there is something to mention, that is the line with the @, clear of the list.
	 */
	export function keepFieldInSight(): void {
		const focused = document.activeElement;
		const sheet = actions?.closest('dialog');
		if (!focused?.matches('input, textarea') || !sheet?.contains(focused)) return;
		const line = offered > 0 ? sheet.querySelector('[data-asked]') : null;
		(line ?? focused).scrollIntoView({ block: 'nearest' });
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}
</script>

{#if onanswer}
	{#if entities}
		<MentionField
			{label}
			bind:value={text}
			{entities}
			onoffer={(made: MentionOffer) => {
				offer = made;
			}}
			readonly={saving}
			{...field}
			{@attach answered ? focus : undefined}
		/>
	{:else}
		<TextFieldMultiline
			{label}
			bind:value={text}
			readonly={saving}
			{...field}
			{@attach answered ? focus : undefined}
		/>
	{/if}
	{#if asks}
		<div bind:this={question}>
			<SessionQuestion
				latest={asks.latest}
				next={asks.next}
				onanswer={(number: number) => {
					answered = true;
					onanswer(number);
				}}
			/>
		</div>
	{:else if session !== undefined}
		<p class="session type-body-medium">{m.sheet_session({ number: session })}</p>
	{/if}
{/if}
{#if notSaved}
	<!-- A new alert for each failure, so that each is announced. -->
	<p class="not-saved type-body-medium" role="alert" bind:this={reason}>
		<strong>{m.sheet_not_saved()}</strong>
		{notSaved}
	</p>
{/if}
<div class="actions" bind:this={actions}>
	{#if offer}<MentionPopup {offer} />{/if}
	<!-- Kept while it is empty, so that what it says is announced. -->
	<p class="saving type-body-medium" role="status">
		{#if saving}{m.sheet_saving()}{/if}
	</p>
	<!-- What is on its way to the server cannot be called back. -->
	<Button variant="text" disabled={saving} onclick={oncancel}>{m.sheet_cancel()}</Button>
	<!-- Not disabled while it saves, which would take its focus; saving again
	     does nothing then. -->
	<Button variant="filled" disabled={!ready || waits} aria-disabled={saving} onclick={onsave}>
		{action}
	</Button>
</div>

<style>
	.session {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	/* The buttons stay in reach at the foot of the sheet when what is above scrolls, and
	   where the sheet is higher than what it holds. */
	.actions {
		/* No more than the gap above it, so that its ground covers nothing at rest. */
		--head: calc(0.75rem - min(0.25rem, var(--sheet-tight)));
		--foot: max(0.75rem, env(safe-area-inset-bottom) - var(--visible-bottom, 0px));

		position: sticky;
		bottom: 0;
		display: flex;
		flex-grow: 1;
		flex-wrap: wrap;
		align-content: end;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-block: calc(-1 * var(--head)) calc(-1 * var(--foot) - min(0.75rem, var(--sheet-tight)));
		padding-block: var(--head) var(--foot);
		background-color: var(--m3c-surface-container-low);
	}

	/* A long title breaks, in the sheet's heading too. */
	:global(dialog):has(.actions) {
		overflow-wrap: anywhere;
	}

	/* A field is as wide as the sheet, and no wider with large text on a narrow
	   phone: m3-svelte gives it 15rem at least. */
	:global(dialog):has(.actions) :global(.m3-container:has(> :is(input, textarea))) {
		min-width: 0;
	}

	/* A field scrolled into view stops above it. */
	:global(dialog):has(.actions) {
		scroll-padding-bottom: 5rem;
	}

	/* As the canvas draws it: "New entity, not saved". */
	.not-saved {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.saving {
		flex: 1;
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}
</style>
