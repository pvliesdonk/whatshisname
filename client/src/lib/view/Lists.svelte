<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { List } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A campaign's lists, one in each row: the name, and under it whether the list has a checkbox
	 * (docs/design/look.md, Campaign setup).
	 */
	let {
		lists,
		labelledby
	}: {
		/** The lists to show, in their order. */
		lists: readonly List[];
		/** The id of the heading over them. */
		labelledby: string;
	} = $props();
</script>

<!-- The role is written out, since VoiceOver is given no list for one without markers
     (docs/design/reference/lists-without-markers.md). -->
<ul role="list" aria-labelledby={labelledby}>
	{#each lists as { id, name, has_checkbox } (id)}
		<li>
			<div class="words">
				<p class="type-body-large">{name}</p>
				{#if has_checkbox}<p class="type-body-medium checkbox">{m.list_with_checkbox()}</p>{/if}
			</div>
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
