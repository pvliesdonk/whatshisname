<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextFieldMultiline } from 'm3-svelte';
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import type { Entity } from '#lib/api/client.ts';
	import { afterInput, storedText, typedText, type TypedText } from './typed-mentions.ts';

	/**
	 * A field for a text that can mention entities: m3-svelte's own, in which each mention
	 * is its entity's title in a tint (docs/design/look.md, A field with mentions). Its
	 * caller gives and gets the text as it is stored, and gets it at each input only: a text
	 * that nobody touched stays as it was given, to the letter.
	 *
	 * The tint is a layer under the field, with the same letters in the same place, unseen.
	 */
	let {
		label,
		value = $bindable(),
		entities,
		...field
	}: {
		/** What the field is for. */
		label: string;
		/** The text as it is stored. */
		value: string;
		/** The entities whose titles are known. A title that changes while the text stays the same does not change the field. */
		entities: readonly Pick<Entity, 'id' | 'title'>[];
		/** An attachment for the field, as for any element. */
		[attachment: symbol]: Attachment<HTMLTextAreaElement> | false | null | undefined;
	} & Pick<HTMLTextareaAttributes, 'readonly' | 'autofocus' | 'aria-describedby'> = $props();

	let area: HTMLTextAreaElement | undefined;

	/** By itself, so that the same text given again, as by another tab, is no change. */
	const stored = $derived(value);
	/**
	 * What the user last made of the text here, and what that is as it is stored. The stored
	 * form alone does not say which of its letters they typed by hand.
	 */
	let made: { stored: string; typed: TypedText } | undefined = $state.raw();
	const typed = $derived(
		made?.stored === stored
			? made.typed
			: typedText(
					stored,
					untrack(() => entities)
				)
	);

	function change(shown: string): void {
		const after = afterInput(typed, shown, area?.selectionEnd ?? shown.length);
		if (after === typed) return;
		made = { stored: storedText(after), typed: after };
		value = made.stored;
	}

	/** What the layer holds: the text, cut at its mentions. */
	const pieces = $derived.by(() => {
		const { shown, mentions } = typed;
		let from = 0;
		const cut = mentions.flatMap(({ start, end }) => {
			const before = { text: shown.slice(from, start), mention: false };
			from = end;
			return [before, { text: shown.slice(start, end), mention: true }];
		});
		// A field has a line after a line break at its end, and other elements only once a
		// character stands on it.
		const rest = shown.slice(from) + (shown.endsWith('\n') ? '\u200b' : '');
		return [...cut, { text: rest, mention: false }];
	});
</script>

<div class="field">
	<div class="under type-body-large" aria-hidden="true" inert>
		{#each pieces as { text, mention }, at (at)}<span class={{ mention }}>{text}</span>{/each}
	</div>
	<TextFieldMultiline
		{label}
		bind:value={() => typed.shown, change}
		{...field}
		{@attach (element: HTMLTextAreaElement) => {
			area = element;
		}}
	/>
</div>

<style>
	/* The field's ground lies under both, so that the tint shows between it and the letters. */
	.field {
		display: grid;
		border-radius: var(--m3-field-filled-shape) var(--m3-field-filled-shape) 0 0;
		background-color: var(--m3c-surface-container-highest);
	}

	/* As high as what is in it, also when its width changes, which m3-svelte's field does not
	   follow: the layer is, and the field no less. This reaches into m3-svelte's markup and
	   can break when the library changes. */
	.field > :global(.m3-container),
	.under {
		grid-area: 1 / 1;
		min-width: 0;
	}

	.field > :global(.m3-container) {
		min-height: 100%;
	}

	.field :global(textarea) {
		background-color: transparent;
	}

	/* Its lines break where the field's do: the padding is that of m3-svelte's field, the rest
	   what browsers give a text area (docs/design/reference/text-over-a-layer.md). */
	.under {
		box-sizing: border-box;
		min-height: 5.25rem;
		padding: 1.5rem 1rem 0.5rem;
		color: transparent;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		pointer-events: none;
	}

	/* What only an iPhone and an iPad give a text area; no other browser knows this property. */
	@supports (-webkit-touch-callout: none) {
		.under {
			line-break: after-white-space;
			-webkit-nbsp-mode: space;
		}
	}

	/* No padding: it would move the letters after it. */
	.mention {
		border-radius: var(--m3-shape-extra-small);
		background-color: var(--m3c-primary-container);
		box-decoration-break: clone;
	}

	/* They take the tint, and would show the layer's letters: an underline says it then. */
	@media (forced-colors: active) {
		.field {
			background-color: field;
		}

		.under {
			forced-color-adjust: none;
		}

		.mention {
			background-color: transparent;
			text-decoration: underline fieldtext;
		}
	}
</style>
