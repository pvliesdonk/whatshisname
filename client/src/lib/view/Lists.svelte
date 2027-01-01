<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import type { List } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A campaign's lists, one in each row: the name, and under it whether the list has a checkbox
	 * (docs/design/look.md, Campaign setup). At its end is a pencil when it is given onedit.
	 */
	let {
		lists,
		labelledby,
		onedit,
		waits = false
	}: {
		/** The lists to show, in their order. */
		lists: readonly List[];
		/** The id of the heading over them. */
		labelledby: string;
		/** Called with a list whose pencil is chosen; without it there are no pencils. */
		onedit?: ((list: List) => void) | undefined;
		/** Whether the pencils wait for something else, and choosing one does nothing until then. */
		waits?: boolean | undefined;
	} = $props();

	let rows: HTMLUListElement | undefined;

	/** Gives focus to the pencil in a list's row, wherever that is by now, as once the sheet that it opened has closed. Gives whether there is one. */
	export function focusPencilOf(list: string): boolean {
		const row = rows?.children.item(lists.findIndex(({ id }) => id === list));
		// By what it does, and not as the first button of the row.
		const pencil = row?.querySelector<HTMLElement>('button[aria-haspopup="dialog"]');
		if (!pencil) return false;
		pencil.focus();
		return true;
	}
</script>

<!-- The role is written out, since VoiceOver is given no list for one without markers
     (docs/design/reference/lists-without-markers.md). -->
<ul role="list" bind:this={rows} aria-labelledby={labelledby}>
	{#each lists as list (list.id)}
		<li>
			<div class="words">
				<p class="type-body-large">{list.name}</p>
				{#if list.has_checkbox}<p class="type-body-medium checkbox">
						{m.list_with_checkbox()}
					</p>{/if}
			</div>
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
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		min-height: 3.75rem;
		padding: 0.25rem 1rem;
	}

	/* A button has a margin of its own around what shows of it, as Back has in the bar. */
	li:has(:global(button)) {
		padding-inline-end: 0.25rem;
	}

	/* A long name wraps, and a word too long for the window breaks. */
	.words {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
	}

	.checkbox {
		color: var(--m3c-on-surface-variant);
	}
</style>
