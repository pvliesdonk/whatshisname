<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import Lists from '#lib/view/Lists.svelte';
	import type { List } from '#lib/api/client.ts';
	import type { CampaignContent } from '#lib/campaign.svelte.ts';
	import type { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { SetupListsState } from '#lib/setup-lists.svelte.ts';

	/**
	 * The lists on Campaign setup, under their heading: those in use, each with two buttons that
	 * move it, and a pencil for the sheet that corrects it, what became of the last move, and a button
	 * for the sheet that adds one. Under those, apart, the archived ones, if there are any, each with
	 * Bring back, and what became of the last try of that, or of archiving one
	 * (docs/design/look.md, Campaign setup). An archived campaign's have no buttons. The sheets are
	 * SetupListSheets.svelte's.
	 */
	let {
		lists,
		content,
		lastDone,
		seeThrough,
		onbringback
	}: {
		/** Opens the sheets, moves a list and brings one back. The same one for as long as the screen is there. */
		lists: SetupListsState;
		/** The campaign as it was last read. */
		content: CampaignContent;
		/** Says what became of the last move, or of the last try to archive a list or bring one back. */
		lastDone: Pick<LastDone, 'ofMovedList' | 'ofArchivedList'>;
		/** Waits for a move that the user asked for, also when the screen goes meanwhile. */
		seeThrough: (change: Promise<void>) => Promise<void>;
		/** Called with an archived list whose Bring back is chosen. */
		onbringback: (list: List) => void;
	} = $props();

	const headingId = $props.id();
	const archivedId = `${headingId}-archived`;
	let rows: { focusPencilOf: (list: string) => boolean } | undefined = $state();
	/** What the button that adds a list stands in, while it is there. */
	let add: HTMLElement | undefined = $state();

	const said = $derived(lastDone.ofMovedList);
	/** What became of archiving a list or bringing one back. While the sheet of a list is open, that says it. */
	const saidBack = $derived(lists.correcting.inSheet ? undefined : lastDone.ofArchivedList);

	/** What of the lists decides where a row stands. Of a move that did not work nothing changes but what is said, which makes a row higher. */
	const layout = $derived(
		JSON.stringify([
			lists.moved,
			said?.words,
			content.lists.data.map(({ id, name, has_checkbox }) => [id, name, has_checkbox])
		])
	);
	let laidOut: string | undefined;
	$effect.pre(() => {
		if (laidOut !== undefined && laidOut !== layout) lists.rest();
		laidOut = layout;
	});

	/** Whether the list that was moved last has a row, which then says what became of that. */
	const hasRow = $derived(content.lists.data.some(({ id }) => id === said?.list));

	/** Whether the row of an archived list says why it was not brought back. */
	const hasArchivedRow = $derived(
		saidBack?.isDone === false && content.archivedLists.some(({ id }) => id === saidBack.list)
	);

	/** Gives focus to the pencil of this list, wherever its row is by now, if it has one. */
	export function focusPencilOf(list: string): void {
		rows?.focusPencilOf(list);
	}

	/** Gives focus to the button that adds a list, if that is there. */
	export function focusAdd(): void {
		add?.querySelector('button')?.focus();
	}
</script>

<!-- For a screen reader, in full. Seen only when no row says it. Kept while it is empty, so that what
     it says is announced. -->
{#snippet told(words: string | undefined, isInRow: boolean)}
	<div class="told">
		<div class={{ 'type-body-medium': true, unseen: isInRow }} aria-live="polite">
			{#if words}<p>{words}</p>{/if}
		</div>
	</div>
{/snippet}

<h2 id={headingId} class="type-title-small">{m.campaign_lists()}</h2>
<Lists
	bind:this={rows}
	lists={content.lists.data}
	labelledby={headingId}
	onedit={content.campaign.archived
		? undefined
		: (list: List) => {
				lists.correct(list);
			}}
	waits={lists.waits}
	moves={content.campaign.archived
		? undefined
		: {
				saving: lists.moved,
				waits: lists.movesWait,
				said,
				onmove: (list: List, by: -1 | 1) => void seeThrough(lists.move(list, by)),
				onwaitingtap: () => {
					lists.rest();
				}
			}}
/>
{@render told(said?.words, hasRow)}
{#if !content.campaign.archived}
	<div class="add" bind:this={add}>
		<Button
			variant="tonal"
			aria-haspopup="dialog"
			aria-disabled={lists.waits}
			onclick={() => {
				lists.add();
			}}
		>
			{m.list_add()}
		</Button>
	</div>
{/if}
{#if content.archivedLists.length > 0}
	<h2 id={archivedId} class="type-title-small">{m.campaign_lists_archived()}</h2>
	<Lists
		lists={content.archivedLists}
		labelledby={archivedId}
		returns={content.campaign.archived
			? undefined
			: { saving: lists.switching, waits: lists.switchesWait, said: saidBack, onbringback }}
	/>
{/if}
<!-- Under the rows, so that no row moves as it comes. -->
{@render told(saidBack?.words, hasArchivedRow)}

<style>
	h2 {
		margin: 0;
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}

	/* What is there for a screen reader alone stands in here, so that it scrolls with the screen and
	   does not make the page around that longer. */
	.told {
		position: relative;
	}

	.told p {
		margin: 0;
		padding: 0.5rem 1rem 0;
		overflow-wrap: anywhere;
	}

	/* On the page for a screen reader, without a place in it. */
	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.add {
		padding: 0.75rem 1rem 0;
	}
</style>
