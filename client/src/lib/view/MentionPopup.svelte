<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { mentionSource, type MentionOffer, type MentionOption } from './mention-offer.svelte.ts';
	import { mentionLabel } from './typed-mentions.ts';

	/**
	 * What a field offers for an @ (docs/design/look.md, The popup after an @): how many
	 * entities there are, said to a screen reader too, and a list that scrolls in itself: those
	 * entities, and then the campaign's lists, in each of which what is typed can become a new
	 * one. The field keeps the focus and has the keys; it names this list in its attributes.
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
	const title = $derived(offer.newTitle);
	const selected = $derived(offer.selected && offer.rowId(offer.selected));

	/** The list an entity is in and its latest session, which tell two of one title apart. */
	function about({ list_id, latest_session_number: number }: Entity): string {
		const list = source.known()?.lists.find(({ id }) => id === list_id)?.name;
		const latest = number === null ? undefined : m.row_latest_session({ number });
		return [list, latest].filter(Boolean).join(' · ');
	}

	let list: HTMLElement | undefined = $state();

	// Other entities are shown from the first, the best one. The same ones, as after another
	// read of the campaign, stay where they were scrolled to.
	const ids = $derived([count, ...entities.map(({ id }) => id)].join(' '));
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
	function pressed(event: KeyboardEvent, option: MentionOption): void {
		if (event.shiftKey || !['Enter', 'Tab', ' '].includes(event.key)) {
			offer.pressed(event);
			return;
		}
		event.preventDefault();
		offer.choose(option);
	}

	/**
	 * The id of the row on which the last press began, empty for one that began elsewhere. It can
	 * outlast the press: one on the scrollbar ends without a click, and of a drag WebKit tells no end.
	 */
	let began: string | undefined;

	/**
	 * Chooses a row by a click, but for one whose press began elsewhere: an answer can move the
	 * rows under a finger, and a browser then clicks the row that came there. A click that no
	 * pointer made, as a screen reader can give, has no press, so the last one says nothing of it
	 * (docs/design/reference/press-focus-and-click.md).
	 */
	function clicked(event: MouseEvent, option: MentionOption): void {
		const byNoPointer = event instanceof PointerEvent && event.pointerId === -1;
		if (byNoPointer || began === undefined || began === offer.rowId(option)) offer.choose(option);
	}

	/** Offers nothing more once the focus is elsewhere, but where a browser says so of a row that is taken away. */
	function left({ relatedTarget: to }: FocusEvent): void {
		if (changing) return;
		const stays =
			to instanceof Element && to.closest(`#${offer.id}, [aria-controls="${offer.id}"]`);
		if (!stays) offer.stop();
	}
</script>

<svelte:document
	onpointerdowncapture={({ target, button }) => {
		// Of another button than the first no click comes.
		if (button > 0) return;
		const row = target instanceof Element ? target.closest('[role=option]') : null;
		began = row?.id ?? '';
	}}
	onpointercancel={() => {
		began = undefined;
	}}
	onclick={() => {
		began = undefined;
	}}
/>

{#snippet row(option: MentionOption, place: number, content: Snippet, name?: string)}
	<li
		id={offer.rowId(option)}
		class={name === undefined ? undefined : 'create type-label-large'}
		role="option"
		aria-label={name}
		aria-selected={offer.rowId(option) === selected}
		aria-posinset={place}
		aria-setsize={offer.size}
		tabindex="-1"
		onkeydown={(event) => {
			pressed(event, option);
		}}
		onclick={(event) => {
			clicked(event, option);
		}}
	>
		{@render content()}
	</li>
{/snippet}

<div class={{ popup: true, empty: offer.size === 0 }} bind:this={popup}>
	<!-- Kept while it is empty, so that what it says is announced. -->
	<p class="type-label-medium" aria-live="polite">
		{#if count > 0}
			{m.mention_offer_count({ count })}
		{:else if offer.size > 0}
			{m.mention_offer_none()}
		{/if}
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
				{#snippet content()}
					<span class="mention type-body-large">{mentionLabel(entity.title)}</span>
					<span class="about type-body-medium">{about(entity)}</span>
				{/snippet}
				{@render row(entity, at + 1, content)}
			{/each}
			{#if title !== undefined && offer.lists.length > 0}
				<!-- Each list has it in its name. -->
				<li class="heading type-label-large" aria-hidden="true">
					<span>{m.mention_create({ title })}</span>
				</li>
				{#each offer.lists as list, at (list.id)}
					{#snippet content()}{list.name}{/snippet}
					{@render row(
						list,
						count + at + 1,
						content,
						m.mention_create_in({ title, list: list.name })
					)}
				{/each}
			{/if}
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
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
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
		flex: 1 0 100%;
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

	/* What is made new is set apart from what is there. One line is enough to know the name by,
	   which stands whole in the field, and leaves a long one's lists in sight. */
	.heading {
		min-width: 0;
		min-height: 0;
		padding-block: 0.375rem;
		color: var(--m3c-on-surface-variant);
		pointer-events: none;

		&:not(:first-child) {
			border-block-start: 1px solid var(--m3c-outline-variant);
		}

		> span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	/* A button for each list, as many beside each other as there is room for. */
	.create {
		flex: 0 1 auto;
		min-width: 2.75rem;
		max-width: calc(100% - 1.5rem);
		min-height: 2.75rem;
		margin: 0 0 0.5rem 0.75rem;
		padding-inline: 1rem;
		border: 1px solid var(--m3c-outline);
		border-radius: var(--m3-shape-small);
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
