<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { offerHere, type MentionOffer } from './mention-offer.svelte.ts';
	import { queryAt, type MentionQuery } from './mention-search.svelte.ts';
	import { replaceLetters } from './replace-letters.ts';
	import {
		afterInput,
		storedText,
		typedText,
		withMention,
		type FieldInLayer,
		type Mentionable,
		type TypedText
	} from './typed-mentions.ts';

	/**
	 * What makes a text area show each mention as its entity's title in a tint
	 * (docs/design/look.md, A field with mentions), with a dashed line where the entity is still
	 * to be made. Its caller gives and gets the text as it is stored, and gets it at each input
	 * only: a text that nobody touched stays as it was given, to the letter.
	 *
	 * The tint is a layer under the field, with the same letters in the same place, unseen. So
	 * the two have the same padding, `--mentions-padding`, and the same corners,
	 * `--mentions-shape`; without them those of m3-svelte's field.
	 */
	let {
		value = $bindable(),
		entities,
		scrolls = false,
		onoffer,
		field
	}: {
		/** The text as it is stored. */
		value: string;
		/** The entities whose titles are known. A title that changes while the text stays the same does not change the field. */
		entities: readonly Pick<Entity, 'id' | 'title'>[];
		/** Whether the field has a height of its own, in which it scrolls; without it, it is as high as its text. */
		scrolls?: boolean;
		/** Called as the field comes in with what it offers for an @, for its caller to show; without it, or where the page has set no source, it offers nothing. */
		onoffer?: ((offer: MentionOffer) => void) | undefined;
		/** The text area. */
		field: Snippet<[shown: FieldInLayer]>;
	} = $props();

	let area: HTMLTextAreaElement | undefined;
	let layer: HTMLElement | undefined;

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

	/** The text that a choice is putting in the field: its letters alone do not say what is a mention. */
	let choosing: TypedText | undefined;

	function change(shown: string): void {
		const after =
			choosing?.shown === shown
				? choosing
				: afterInput(typed, shown, area?.selectionEnd ?? shown.length);
		if (after !== typed) take(after);
		if (area) offer?.typed(typed, area);
	}

	function take(after: TypedText): void {
		made = { stored: storedText(after), typed: after };
		value = made.stored;
	}

	const offer = untrack(() => onoffer) && offerHere(choose);
	if (offer) untrack(() => onoffer)?.(offer);

	function choose(entity: Mentionable, query: MentionQuery): void {
		if (!area || area.readOnly || !isThere(query)) return;
		const { after, replacement } = withMention(typed, entity, query);
		choosing = after;
		replaceLetters(area, replacement);
		choosing = undefined;
		// Without an input, as when the letters were the title already and the browser changed none.
		if (made?.typed !== after) take(after);
	}

	/** Whether the letters of a query stand in the text still, and are no mention. */
	function isThere(query: MentionQuery): boolean {
		const behind = query.at + 1 + query.typed.length;
		const now = queryAt(typed, { selectionStart: behind, selectionEnd: behind });
		return now?.at === query.at && now.typed === query.typed;
	}

	let gone = false;
	onDestroy(() => {
		gone = true;
		offer?.stop();
	});

	/** Tells the offer that the caret may have moved, unless what the field holds is still to be read. */
	function moved(text: TypedText): void {
		if (area?.value === text.shown) offer?.moved(text, area);
	}
	// Also when the text was changed from outside.
	$effect(() => {
		const text = typed;
		untrack(() => {
			moved(text);
		});
	});

	/**
	 * Closes the list once the field loses the focus, but behind the click that took it: closing
	 * moves what stands above the list, and the click would miss it. A mouse takes the focus as
	 * it is pressed, a finger as it is let go, just before its click
	 * (docs/design/reference/press-focus-and-click.md).
	 */
	function closeOnLeaving(
		element: HTMLTextAreaElement,
		offered: MentionOffer,
		signal: AbortSignal
	): void {
		let pressed = false;
		let left = false;
		const close = () => {
			if (!left || pressed) return;
			left = false;
			setTimeout(() => {
				offered.stop();
			});
		};
		// A browser need not say that a press ended, as when it opens a menu: a key says so too.
		for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'keydown'])
			document.addEventListener(
				type,
				() => {
					pressed = type === 'pointerdown';
					close();
				},
				{ capture: true, signal }
			);
		element.addEventListener(
			'blur',
			({ relatedTarget: to }) => {
				// A screen reader can give a row focus before it presses it.
				left = !(to instanceof Element && to.closest(`#${offered.id}`));
				close();
			},
			{ signal }
		);
	}

	/** Gives the offer the keys and the caret of the field, for as long as it has focus or the list does. */
	function listen(element: HTMLTextAreaElement, { signal }: AbortController): void {
		if (!offer) return;
		element.addEventListener(
			'keydown',
			(event) => {
				offer.pressed(event);
			},
			{ signal }
		);
		closeOnLeaving(element, offer, signal);
		document.addEventListener(
			'selectionchange',
			() => {
				if (document.activeElement === element) moved(typed);
			},
			{ signal }
		);
	}

	/** Has the layer follow the field, wherever a finger, the caret or the page scrolls that to. */
	function follow(element: HTMLTextAreaElement): () => void {
		area = element;
		const listening = new AbortController();
		listen(element, listening);
		const scroll = () => {
			if (layer) layer.scrollTop = element.scrollTop;
		};
		element.addEventListener('scroll', scroll, { passive: true });
		return () => {
			element.removeEventListener('scroll', scroll);
			listening.abort();
		};
	}

	const shown: FieldInLayer = {
		get value() {
			return shown.typed.shown;
		},
		set value(changed) {
			change(changed);
		},
		get typed() {
			// Read once more after an input, also one that took the field off the page.
			return gone && made ? made.typed : typed;
		},
		choose,
		offer,
		attach: follow
	};

	/** What is typed for a mention, where it stands in the text. */
	const asked = $derived.by(() => {
		const query = offer?.query;
		return query && isThere(query)
			? [{ start: query.at, end: query.at + 1 + query.typed.length, kind: 'asked' as const }]
			: [];
	});

	/** What the layer holds: the text, cut at its mentions and at what is typed for one. */
	const pieces = $derived.by(() => {
		const { shown, mentions } = typed;
		let from = 0;
		const parts = [
			...mentions.map(({ start, end, isMade }) => ({
				start,
				end,
				kind: isMade ? ('made' as const) : ('unsaved' as const)
			})),
			...asked
		];
		parts.sort((one, other) => one.start - other.start);
		const cut = parts.flatMap(({ start, end, kind }) => {
			const before = { text: shown.slice(from, start), kind: undefined };
			from = end;
			return [before, { text: shown.slice(start, end), kind }];
		});
		// A field has a line after a line break at its end, and other elements only once a
		// character stands on it.
		const rest = shown.slice(from) + (shown.endsWith('\n') ? '\u200b' : '');
		return [...cut, { text: rest, kind: undefined }];
	});
</script>

<div class="mentions">
	<div class={['under type-body-large', { scrolls }]} aria-hidden="true" inert bind:this={layer}>
		{#each pieces as { text, kind }, at (at)}<span
				class={{ mention: kind === 'made' || kind === 'unsaved', unsaved: kind === 'unsaved' }}
				data-text={text}
				data-asked={kind === 'asked' ? true : undefined}
			></span>{/each}
	</div>
	{@render field(shown)}
</div>

<style>
	/* The field's ground lies under both, so that the tint shows between it and the letters. */
	.mentions {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
		border-radius: var(
			--mentions-shape,
			var(--m3-field-filled-shape) var(--m3-field-filled-shape) 0 0
		);
		background-color: var(--m3c-surface-container-highest);
	}

	/* As high as what is in it, also when its width changes, which m3-svelte's field does not
	   follow: the layer is, and the field no less. */
	.mentions > :global(*) {
		grid-area: 1 / 1;
	}

	/* Over the layer, also over one that is placed, but in forced colours (below). */
	.mentions > :global(textarea) {
		position: relative;
	}

	.mentions :global(textarea) {
		background-color: transparent;
	}

	/* Its lines break where the field's do: the padding is the field's, the rest what browsers
	   give a text area (docs/design/reference/text-over-a-layer.md). */
	.under {
		box-sizing: border-box;
		min-height: 5.25rem;
		padding: var(--mentions-padding, 1.5rem 1rem 0.5rem);
		color: transparent;
		white-space: pre-wrap;
		overflow-wrap: break-word;
		pointer-events: none;
	}

	/* As high as the field, whatever is in it. It gets a scrollbar when the field does, so that
	   one that takes room takes it from both; the field's is the one to see. */
	.scrolls {
		position: absolute;
		inset: 0;
		min-height: 0;
		overflow-y: auto;
		border-radius: inherit;
		scrollbar-color: transparent transparent;
	}

	/* Drawn and not written, so that the text is on the page once: in the field. */
	.under span::before {
		content: attr(data-text);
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
		/* WebKit knows it by the prefixed name only (docs/design/reference/text-over-a-layer.md). */
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}

	/* As where such a text is only read (MentionedText.svelte): its entity is not in the notebook
	   before this text is. */
	.unsaved {
		text-decoration: underline dashed var(--m3c-on-primary-container);
		text-underline-offset: 0.2em;
	}

	/* They take the tint, and would show the layer's letters: an underline says it then. */
	@media (forced-colors: active) {
		.mentions {
			isolation: isolate;
			background-color: field;
		}

		/* Over the field: the browser can draw a ground behind the field's letters, which would
		   hide the line (docs/design/reference/text-over-a-layer.md). Isolated above, so that it
		   is over nothing else. */
		.under {
			z-index: 1;
			forced-color-adjust: none;
		}

		.mention {
			background-color: transparent;
			text-decoration: underline fieldtext;
		}

		.unsaved {
			text-decoration-style: dashed;
		}
	}
</style>
