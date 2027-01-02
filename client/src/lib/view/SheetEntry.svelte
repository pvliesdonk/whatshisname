<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button, TextFieldMultiline } from 'm3-svelte';
	import type { Snippet } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { Renumbered } from '#lib/session-choice.svelte.ts';
	import MentionField from './MentionField.svelte';
	import MentionPopup from './MentionPopup.svelte';
	import type { MentionOffer } from './mention-offer.svelte.ts';
	import { keepClearOfFoot } from './mention-sight.svelte.ts';
	import { onceThere } from './once-there.svelte.ts';
	import SessionQuestion from './SessionQuestion.svelte';
	import type { SessionView } from './types.ts';

	/**
	 * What a sheet with a text ends with, whether it adds an entity, writes on one or
	 * corrects one: the field for the text, for an entry the session it goes into or the
	 * question which one (capture flow, section 3), why the last save failed, and Cancel
	 * and the button that saves. Without onanswer it has no field, as for the sheets
	 * that add a member or a list, or correct one or a campaign's name and first number, and the one
	 * that makes a campaign, which have no text. The button waits for the answer to the question while there is a text, and the answer
	 * gives the field focus. While it is being saved it says so, and nothing can be changed.
	 */
	let {
		label,
		text = $bindable(),
		entities,
		saving,
		notSaved,
		session,
		renumbered,
		asks,
		onanswer,
		action,
		ready,
		oncancel,
		onsave,
		field,
		start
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
		/** The session new entries go into by the user's answer, once it has another number than they know it by. */
		renumbered?: Renumbered | undefined;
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
		/** What stands at the other end of the foot than Cancel and the button that saves. */
		start?: Snippet | undefined;
	} = $props();

	// Once the question was answered here the field takes focus in place of the button
	// that went. A new function for each answer: the field's attachment re-runs only then,
	// and the question can come again.
	let focusAnswered: ((element: HTMLElement) => void) | undefined = $state.raw();

	const isThere = onceThere();
	/** Which session the text goes into, in words. */
	const goesInto = $derived.by(() => {
		if (session === undefined) return undefined;
		// A text that is sent again can go into another session than the one the user chose since.
		if (!isThere() || renumbered?.number !== session) return m.sheet_session({ number: session });
		return renumbered.choice === 'this'
			? m.sheet_session_was({ number: session, before: renumbered.before })
			: m.sheet_session_next({ number: session });
	});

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
	const offered = $derived(offer?.size ?? 0);
	$effect(() => {
		if (saving) offer?.stop();
	});
	keepClearOfFoot(
		() => offer,
		() => actions
	);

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
			{@attach focusAnswered}
		/>
	{:else}
		<TextFieldMultiline
			{label}
			bind:value={text}
			readonly={saving}
			{...field}
			{@attach focusAnswered}
		/>
	{/if}
	{#if asks}
		<div bind:this={question}>
			<SessionQuestion
				latest={asks.latest}
				next={asks.next}
				onanswer={(number: number) => {
					focusAnswered = (element) => {
						element.focus();
					};
					onanswer(number);
				}}
			/>
		</div>
	{:else if goesInto !== undefined}
		<p class="session type-body-medium" aria-live="polite">{goesInto}</p>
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
	{@render start?.()}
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
		/* A name or username in it is spelled as it was typed. */
		white-space: pre-wrap;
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
