<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts" module>
	import type { List } from '#lib/api/client.ts';
	import type { SaidOfArchivedList, SaidOfList } from '#lib/last-done.svelte.ts';

	/** What the rows need to know and do to move a list. */
	export interface ListMoves {
		/** The id of the list that is being moved, if one is. */
		readonly saving: string | undefined;
		/** Whether the buttons that move a list do nothing for now. */
		readonly waits: boolean;
		/** What is said of the last move. */
		readonly said: SaidOfList | undefined;
		/** Called with a list and one place up or down. */
		readonly onmove: (list: List, by: -1 | 1) => void;
		/** Called as a finger or the mouse lets go of a button that does nothing now. */
		readonly onwaitingtap: () => void;
	}

	/** What the rows need to know and do to bring an archived list back. */
	export interface ListReturns {
		/** The id of the list that is being brought back, or archived, if one is. */
		readonly saving: string | undefined;
		/** Whether the buttons that bring a list back do nothing for now. */
		readonly waits: boolean;
		/** What is said of the last try. */
		readonly said: SaidOfArchivedList | undefined;
		/** Called with a list to bring back. */
		readonly onbringback: (list: List) => void;
	}
</script>

<script lang="ts">
	import iconDown from '@ktibow/iconset-material-symbols/arrow-downward';
	import iconUp from '@ktibow/iconset-material-symbols/arrow-upward';
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import { tick } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A campaign's lists, one in each row: the name, and under it whether the list has a checkbox, and
	 * what became of its last move (docs/design/look.md, Campaign setup). At its end are two buttons
	 * that move it when it is given moves, and a pencil when it is given onedit. An archived list has
	 * its name in another colour, without the checkbox, Bring back when it is given returns, and
	 * under its name why it was not brought back.
	 */
	let {
		lists,
		labelledby,
		onedit,
		waits = false,
		moves,
		returns
	}: {
		/** The lists to show, in their order. */
		lists: readonly List[];
		/** The id of the heading over them. */
		labelledby: string;
		/** Called with a list whose pencil is chosen; without it there are no pencils. */
		onedit?: ((list: List) => void) | undefined;
		/** Whether the pencils wait for something else, and choosing one does nothing until then. */
		waits?: boolean | undefined;
		/** What moves a list; without it there are no buttons for that. */
		moves?: ListMoves | undefined;
		/** What brings a list back, for archived ones; without it there are no buttons for that. */
		returns?: ListReturns | undefined;
	} = $props();

	let rows: HTMLUListElement | undefined;
	const rowOf = (list: string) =>
		[...(rows?.children ?? [])].find((row) => row.getAttribute('data-list') === list);

	/** Gives focus to the pencil in a list's row, wherever that is by now, as once the sheet that it opened has closed. Gives whether there is one. */
	export function focusPencilOf(list: string): boolean {
		// By what it does, and not as the first button of the row.
		const pencil = rowOf(list)?.querySelector<HTMLElement>('button[aria-haspopup="dialog"]');
		if (!pencil) return false;
		pencil.focus();
		return true;
	}

	const placesOf = (all: readonly List[]) => all.map(({ id }) => id).join('\n');

	/** Has the row with the focus, as that of a list just moved, stay in sight as the rows are put in another order, unless the user had scrolled it away. */
	async function keepInSight(): Promise<void> {
		const row = [...(rows?.children ?? [])].find((each) => each.contains(document.activeElement));
		if (!row) return;
		const { top, bottom } = row.getBoundingClientRect();
		if (bottom < 0 || top > window.innerHeight) return;
		await tick();
		row.scrollIntoView({ block: 'nearest' });
	}
	let shown: string | undefined;
	$effect.pre(() => {
		const places = placesOf(lists);
		if (shown !== undefined && shown !== places) void keepInSight();
		shown = places;
	});

	/** What stands under a list's name, if anything. */
	function under({ id, has_checkbox, archived }: List): string {
		if ((moves ?? returns)?.saving === id) return m.sheet_saving();
		if (archived) return '';
		const place = moves?.said?.list === id ? moves.said.place : undefined;
		return [has_checkbox ? m.list_with_checkbox() : undefined, place].filter(Boolean).join(' · ');
	}

	/** Why a list was not moved or not brought back, or what else happened to it. */
	function whyNot({ id }: List): string | undefined {
		if (returns?.said?.list === id && !returns.said.isDone) return returns.said.words;
		const said = moves?.said;
		return said?.list === id && said.place === undefined ? said.words : undefined;
	}
</script>

{#snippet arrow(
	list: List,
	by: -1 | 1,
	canMove: boolean,
	{ waits, onmove, onwaitingtap }: ListMoves
)}
	<!-- Not disabled, which would take its focus as its list reaches the end. -->
	<Button
		variant="text"
		iconType="full"
		aria-label={by < 0
			? m.list_move_up({ name: list.name })
			: m.list_move_down({ name: list.name })}
		aria-disabled={waits || !canMove}
		onpointerup={() => {
			if (waits || !canMove) onwaitingtap();
		}}
		onclick={({ currentTarget }: { currentTarget: HTMLElement }) => {
			// A tap gives a button no focus in every browser.
			currentTarget.focus({ preventScroll: true });
			if (!waits && canMove) onmove(list, by);
		}}
	>
		<Icon icon={by < 0 ? iconUp : iconDown} />
	</Button>
{/snippet}

<!-- The role is written out, since VoiceOver is given no list for one without markers
     (docs/design/reference/lists-without-markers.md). -->
<ul role="list" bind:this={rows} aria-labelledby={labelledby}>
	{#each lists as list, at (list.id)}
		{const line = $derived(under(list))}
		{const why = $derived(whyNot(list))}
		<li data-list={list.id} class={{ archived: list.archived }}>
			<div class="words">
				<p class="type-body-large">{list.name}</p>
				{#if line}<p class="type-body-medium under">{line}</p>{/if}
				{#if why}<p class="type-body-medium">{why}</p>{/if}
			</div>
			{#if moves ?? onedit}
				<div class="buttons">
					{#if moves}
						{@render arrow(list, -1, at > 0, moves)}
						{@render arrow(list, 1, at < lists.length - 1, moves)}
					{/if}
					{#if onedit}
						<!-- Not disabled while it waits, which would take its focus. -->
						<Button
							variant="text"
							iconType="full"
							aria-label={m.list_edit({ name: list.name })}
							aria-haspopup="dialog"
							aria-disabled={waits}
							onclick={() => {
								if (!waits) onedit(list);
							}}
						>
							<Icon icon={iconEdit} />
						</Button>
					{/if}
				</div>
			{:else if returns}
				<div class="buttons">
					<!-- Not disabled while it waits, which would take its focus. -->
					<Button
						variant="text"
						aria-label={m.list_bring_back_name({ name: list.name })}
						aria-disabled={returns.waits}
						onclick={({ currentTarget }: { currentTarget: HTMLElement }) => {
							// A tap gives a button no focus in every browser.
							currentTarget.focus({ preventScroll: true });
							if (!returns.waits) returns.onbringback(list);
						}}
					>
						<span>{m.list_bring_back()}</span>
					</Button>
				</div>
			{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The buttons go under the name, together, where they would leave it less than its own width. */
	li {
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		min-height: 3.75rem;
		padding: 0.25rem 1rem;
		/* As it scrolls into sight, clear of the phone's home bar. */
		scroll-margin-block-end: env(safe-area-inset-bottom);
	}

	/* A button has a margin of its own around what shows of it, as Back has in the bar. */
	li:has(.buttons) {
		padding-inline-end: 0.25rem;
	}

	/* A long name wraps, and a word too long for the window breaks. */
	.words {
		flex: 1 1 10rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.buttons {
		display: flex;
		margin-inline-start: auto;
		/* The words of a button stay on one line; the text beside it wraps. */
		white-space: nowrap;
	}

	/* On the icon or the words alone, so that the ring around a button with the focus stays whole. */
	.buttons :global([aria-disabled='true'] :is(svg, span)) {
		opacity: 0.38;
	}

	p {
		margin: 0;
	}

	.under,
	.archived {
		color: var(--m3c-on-surface-variant);
	}
</style>
