<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { mentionSource, type MentionOffer } from './mention-offer.svelte.ts';
	import { mentionLabel } from './typed-mentions.ts';

	/**
	 * The entities that a field offers for an @ (docs/design/look.md, The popup after an @):
	 * how many there are, said to a screen reader too, and a list of them that scrolls in
	 * itself. The field keeps the focus and has the keys; it names this list in its attributes.
	 */
	let {
		offer
	}: {
		/** What the field offers. */
		offer: MentionOffer;
	} = $props();

	const source = mentionSource();
	const entities = $derived(offer.entities);
	const count = $derived(entities.length);

	/** The list an entity is in and its latest session, which tell two of one title apart. */
	function about({ list_id, latest_session_number: number }: Entity): string {
		const list = source.known()?.lists.find(({ id }) => id === list_id)?.name;
		const latest = number === null ? undefined : m.row_latest_session({ number });
		return [list, latest].filter(Boolean).join(' · ');
	}

	let list: HTMLElement | undefined = $state();

	// Other entities are shown from the first, the best one. The same ones, as after another
	// read of the campaign, stay where they were scrolled to.
	const ids = $derived(entities.map(({ id }) => id).join(' '));
	$effect(() => {
		if (list && ids && !untrack(() => offer.selected)) list.scrollTop = 0;
	});

	// By hand: scrollIntoView() would scroll the sheet as well.
	$effect(() => {
		const row = offer.selected && document.getElementById(offer.rowId(offer.selected));
		if (!list || !row) return;
		const box = row.getBoundingClientRect();
		// Within its border, which would lie over the row's edge.
		const top = list.getBoundingClientRect().top + list.clientTop;
		list.scrollTop +=
			Math.min(0, box.top - top) + Math.max(0, box.bottom - (top + list.clientHeight));
	});

	// A screen reader can give a row focus. When that row goes, or moves, the focus would be
	// nowhere: it goes back to the field.
	let popup: HTMLElement | undefined;
	let field: HTMLElement | null = null;
	let changing = false;
	$effect.pre(() => {
		// Read first: the size reads the entities, so this runs again whenever they change, also
		// when there are as many as before.
		if (offer.size === 0 && !list) return;
		if (!list?.contains(document.activeElement)) return;
		changing = true;
		void tick().then(() => {
			changing = false;
			if (popup?.isConnected && document.activeElement === document.body) field?.focus();
		});
	});

	/** Takes a key on a row that has focus: Enter, Tab and Space choose that one, whatever the arrows selected. */
	function pressed(event: KeyboardEvent, entity: Entity): void {
		if (event.shiftKey || !['Enter', 'Tab', ' '].includes(event.key)) {
			offer.pressed(event);
			return;
		}
		event.preventDefault();
		offer.choose(entity);
	}

	/** Offers nothing more once the focus is elsewhere, but where a browser says so of a row that is taken away. */
	function left({ relatedTarget: to }: FocusEvent): void {
		if (changing) return;
		const stays =
			to instanceof Element && to.closest(`#${offer.id}, [aria-controls="${offer.id}"]`);
		if (!stays) offer.stop();
	}
</script>

<div class={{ popup: true, empty: offer.size === 0 }} bind:this={popup}>
	<!-- Kept while it is empty, so that what it says is announced. -->
	<p class="type-label-medium" aria-live="polite">
		{#if count > 0}{m.mention_offer_count({ count })}{/if}
	</p>
	{#if offer.size > 0}
		<!-- Reached with the arrows from the field, so no stop for Tab: a browser makes a box that
		     scrolls one unless it says otherwise. A press would take the field's focus, and a
		     phone's keyboard with it. -->
		<ul
			id={offer.id}
			role="listbox"
			aria-label={m.mention_offer()}
			tabindex="-1"
			bind:this={list}
			onmousedown={(event) => {
				event.preventDefault();
			}}
			onfocusin={() => {
				// Looked up now: it no longer names the list once that is gone.
				field = document.querySelector<HTMLElement>(`[aria-controls="${offer.id}"]`);
			}}
			onfocusout={left}
		>
			{#each entities as entity, at (entity.id)}
				<li
					id={offer.rowId(entity)}
					role="option"
					aria-selected={entity.id === offer.selected?.id}
					aria-posinset={at + 1}
					aria-setsize={offer.size}
					tabindex="-1"
					onkeydown={(event) => {
						pressed(event, entity);
					}}
					onclick={() => {
						offer.choose(entity);
					}}
				>
					<span class="mention type-body-large">{mentionLabel(entity.title)}</span>
					<span class="about type-body-medium">{about(entity)}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.popup {
		flex: 1 0 100%;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	/* Takes no room, nor a gap beside it, while there is nothing to offer. */
	.empty {
		position: absolute;
	}

	p {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	p:has(+ ul) {
		padding: 0 0.25rem 0.25rem;
	}

	/* Three rows and a half at most, and one and a half at least: half a row says that there
	   are more. In between, what the sheet's heading, a line of the field and the buttons
	   leave of its height, or the panel's bar of the window's. In the bar it can get less,
	   down to a row. */
	ul {
		box-sizing: border-box;
		max-height: clamp(4.75rem, var(--popup-room, var(--sheet-room)) - 16rem, 10.75rem);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		border: 1px solid var(--m3c-outline-variant);
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-lowest);
		list-style: none;
	}

	li {
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.5rem;
		min-height: 3rem;
		padding: 0.375rem 0.75rem;
		color: var(--m3c-on-surface);
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	li:hover {
		background-color: var(--m3c-surface-container-high);
	}

	/* A bar beside the colour, which forced colours take. */
	li[aria-selected='true'] {
		background-color: var(--m3c-secondary-container);
		color: var(--m3c-on-secondary-container);
		box-shadow: inset 0.25rem 0 var(--m3c-secondary);
	}

	li:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	/* As it will stand in the text. */
	.mention {
		padding-inline: 0.125rem;
		border-radius: var(--m3-shape-extra-small);
		background-color: var(--m3c-primary-container);
		color: var(--m3c-on-primary-container);
	}

	.about {
		color: var(--m3c-on-surface-variant);
	}

	li[aria-selected='true'] .about {
		color: inherit;
	}

	@media (forced-colors: active) {
		li[aria-selected='true'] {
			outline: 3px solid highlight;
			outline-offset: -3px;
		}
	}
</style>
