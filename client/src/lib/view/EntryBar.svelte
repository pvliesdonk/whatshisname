<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconSend from '@ktibow/iconset-material-symbols/send';
	import { Button, Icon } from 'm3-svelte';
	import { UnsavedText } from '#lib/journal.svelte.ts';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import MentionLayer from './MentionLayer.svelte';
	import MentionPopup from './MentionPopup.svelte';
	import type { MentionOffer } from './mention-offer.svelte.ts';
	import { whileOffered } from './mention-sight.svelte.ts';
	import SessionQuestion from './SessionQuestion.svelte';
	import type { FieldInLayer } from './typed-mentions.ts';
	import type { SessionView } from './types.ts';
	import { followVisualViewport } from './visible.ts';

	/**
	 * The bar at the foot of an entity's panel that adds to tonight's entry
	 * (capture flow, section 2): a field that names the session the entry is in,
	 * and send, which waits for text. A while after the latest session started,
	 * the question whether it is still that session stands above the field
	 * (capture flow, section 3); send waits for the answer, and the answer gives
	 * the field focus. It keeps to the visual viewport, so a phone's on-screen
	 * keyboard does not cover it (docs/design/reference/on-screen-keyboard.md).
	 *
	 * Sending gives the field focus, so that the keyboard stays, and leaves the
	 * text to its caller. While it is being saved the user can type on. The line
	 * under the field says that it saves, and which session it went into; what
	 * went wrong stands above the field, which then still has the text, and there too
	 * that the browser refuses to keep the text, for as long as it does. The entities that
	 * an @ can mean stand right above the field.
	 */
	let {
		text = new UnsavedText(),
		entities = [],
		notSaved,
		session,
		asks,
		onanswer,
		onsave
	}: {
		/** What is typed, which the caller saves and keeps; without it, it goes with the bar. */
		text?: UnsavedText | undefined;
		/** The campaign's entities, for the titles of those that the text mentions. */
		entities?: readonly Entity[] | undefined;
		/** Why the last save failed, in the user's words, if it did. */
		notSaved?: string | undefined;
		/** The number of the session tonight's entry is in, if that is known: without it send waits. */
		session: number | undefined;
		/** The latest session and the next one's number, when the bar asks which. */
		asks: { latest: SessionView; next: number } | undefined;
		/** Called with the session new entries go into once the question is answered. */
		onanswer: (session: number) => void;
		/** Called to save what is typed; without it send clears the field. */
		onsave?: (() => void) | undefined;
	} = $props();

	let area: HTMLTextAreaElement | undefined;
	// Whether the question was answered here, so the field takes focus in place
	// of the button that went: the field's attachment re-runs when this flips,
	// and focuses it then.
	let answered = $state(false);

	/** What the field offers for an @ typed in it. */
	let offer: MentionOffer | undefined = $state.raw();
	whileOffered(() => offer, showLine);

	/** Brings the line with the @ in sight in the field, and the field in the bar, without moving the journal behind. */
	function showLine(): void {
		const line = area?.closest('.mentions')?.querySelector('[data-asked]');
		const layer = line?.parentElement;
		const end = line && [...line.getClientRects()].at(-1);
		if (!area || !layer || !end) return;
		// Counted in the layer, which follows the field's scrolling a moment later.
		const bottom = end.bottom - layer.getBoundingClientRect().top + layer.scrollTop;
		const top = bottom - end.height;
		area.scrollTop = Math.min(top, Math.max(area.scrollTop, bottom - area.clientHeight));
		const bar = area.closest('.bar');
		if (bar) bar.scrollTop = bar.scrollHeight;
	}

	function send(): void {
		offer?.stop();
		area?.focus();
		if (onsave) onsave();
		else text.text = '';
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	// Above the keyboard: the bar's bottom follows the visual viewport's.
	function aboveKeyboard(bar: HTMLElement): () => void {
		return followVisualViewport(bar, window);
	}
</script>

<div class={{ bar: true, offers: offer && offer.size > 0 }} {@attach aboveKeyboard}>
	<!-- Kept while it is empty, so that a question that comes while the panel is open is announced. -->
	<div class="question" aria-live="polite">
		{#if asks}
			<SessionQuestion
				latest={asks.latest}
				next={asks.next}
				onanswer={(number: number) => {
					answered = true;
					onanswer(number);
				}}
			/>
		{/if}
	</div>
	{#if notSaved}
		<!-- A new alert for each failure, so that each is announced. -->
		<p class="not-saved type-body-medium" role="alert">
			<strong>{m.sheet_not_saved()}</strong>
			{notSaved}
			{#if text.kept}{m.text_kept()}{/if}
		</p>
	{/if}
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite">
		{#if text.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	{#if offer}<MentionPopup {offer} />{/if}
	<MentionLayer
		bind:value={text.text}
		{entities}
		scrolls
		onoffer={(made: MentionOffer) => {
			offer = made;
		}}
	>
		{#snippet field(shown: FieldInLayer)}
			<textarea
				bind:this={area}
				rows="1"
				aria-label={m.bar_label()}
				placeholder={session === undefined
					? m.bar_placeholder_asking()
					: m.bar_placeholder({ number: session })}
				bind:value={shown.value}
				{...shown.offer?.attributes}
				oninput={() => {
					text.added = undefined;
				}}
				{@attach shown.attach}
				{@attach answered ? focus : undefined}></textarea>
		{/snippet}
	</MentionLayer>
	<!-- Not disabled while it saves; sending again does nothing then. -->
	<Button
		variant="filled"
		iconType="full"
		aria-label={text.retries && !text.saving ? m.sheet_retry() : m.bar_send()}
		disabled={text.text.trim() === '' || (session === undefined && !text.repeats)}
		aria-disabled={text.saving}
		onclick={send}
	>
		<Icon icon={iconSend} />
	</Button>
	<!-- Kept while it is empty, so that what it says is announced. -->
	<p class="state type-label-medium" role="status">
		{#if text.saving}
			{m.sheet_saving()}
		{:else if text.added?.wasThere}
			{m.bar_added_was_there({ number: text.added.session })}
		{:else if text.added}
			{m.bar_added({ number: text.added.session })}
		{/if}
	</p>
</div>

<style>
	/* The panel's last part, held to the foot of the part of the window on
	   screen while the journal scrolls under it, clear of the phone's home bar;
	   on the on-screen keyboard, which covers the home bar, it takes no room
	   for it.
	   In the panel's flow, so the journal ends above it however tall it grows,
	   and never higher than the panel or what is on screen, within which it
	   then scrolls;
	   what scrolls by itself would shrink in that flow to make room.
	   The question, what went wrong and that the text is not kept span the bar
	   above the field and send, and the line of its state below them, in what
	   would be its padding. */
	.bar {
		--mentions-padding: 1rem 1.25rem;
		--mentions-shape: var(--m3-shape-extra-large);

		position: sticky;
		inset-block-end: var(--visible-bottom, 0);
		flex-shrink: 0;
		margin-block-start: auto;
		display: grid;
		grid-template-columns: 1fr auto;
		/* A row gives no height away: a field drawn in less would lie under the question. */
		grid-auto-rows: max-content;
		align-items: end;
		column-gap: 0.5rem;
		box-sizing: border-box;
		max-height: min(100%, var(--visible-height, 100dvh));
		overflow-y: auto;
		padding: 0.75rem var(--panel-inset, 1rem)
			calc(0.125rem + max(0px, env(safe-area-inset-bottom) - var(--visible-bottom, 0px)));
		/* The panel's pane gives its own colour and inset beside the list. */
		background-color: var(--bar-background, var(--m3c-surface-container));
	}

	.question,
	.not-saved,
	.not-kept,
	.state {
		grid-column: 1 / -1;
	}

	.question:not(:empty),
	.not-saved,
	.not-kept p {
		margin-block-end: 0.75rem;
	}

	/* With the list of entities for an @, which gives way where the rest leaves it less, down to
	   one row under the line that counts them. Each part then has its own row, one that is not there an empty one. */
	.offers {
		--popup-room: var(--visible-height, 100dvh);

		grid-template-rows: repeat(3, max-content) minmax(4.875rem, 1fr);

		> .question {
			grid-row: 1;
		}

		> .not-saved {
			grid-row: 2;
		}

		> .not-kept {
			grid-row: 3;
		}

		> :global(.popup) {
			grid-area: 4 / 1 / auto / -1;
			align-self: stretch;
			margin-block-end: 0.5rem;
		}

		> :global(:is(.mentions, button)) {
			grid-row: 5;
		}

		> .state {
			grid-row: 6;
		}

		/* Closer together: in a wide font they take a line more, which the list cannot give
		   way for where little is on screen (#625). */
		> .not-saved,
		> .not-kept p {
			margin-block-end: 0.25rem;
			padding-block: 0.5rem;
		}
	}

	/* As the sheet that adds an entity says it. */
	.not-saved,
	.not-kept p {
		margin-block-start: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
		color: var(--m3c-on-surface);
	}

	.state {
		min-height: 1rem;
		margin: 0.125rem 0 0;
		padding-inline: 1.25rem;
		color: var(--m3c-on-surface-variant);
	}

	/* A pill as tall as one line and its padding, growing with what is typed up
	   to five lines, where browsers size a field to its content, and with little
	   on screen, as above a keyboard, to three tenths of that: it leaves the
	   journal some room. */
	textarea {
		min-width: 0;
		box-sizing: border-box;
		min-height: 3.5rem;
		max-height: clamp(
			3.5rem,
			0.3 * var(--visible-height, 100dvh) - var(--less-field, 0rem),
			9.5rem
		);
		padding: var(--mentions-padding);
		border: none;
		border-radius: var(--mentions-shape);
		resize: none;
		field-sizing: content;
		color: var(--m3c-on-surface);
		/* The theme's body type (body-large), in place of a field's own. */
		font: inherit;
	}

	/* Under both warnings it is a line lower where little is on screen: in a wide font they
	   take that line more (#580). */
	.not-saved ~ .not-kept:not(:empty) ~ :global(.mentions) {
		--less-field: 1.5rem;
	}

	/* Send centred on a one-line field, and at its foot as it grows. */
	.bar > :global(button) {
		margin-block-end: 0.25rem;
	}

	textarea::placeholder {
		color: var(--m3c-on-surface-variant);
		opacity: 1;
	}

	/* Keyboard focus as a ring inside the field, as on the lists. */
	textarea:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}
</style>
