<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import Lists from '#lib/view/Lists.svelte';
	import type { List } from '#lib/api/client.ts';
	import type { CampaignContent } from '#lib/campaign.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { SetupListsState } from '#lib/setup-lists.svelte.ts';

	/**
	 * The lists on Campaign setup, under their heading: those in use, each with a pencil for the sheet
	 * that corrects it, and a button for the sheet that adds one (docs/design/look.md, Campaign setup).
	 * An archived campaign's have neither. The sheets are SetupListSheets.svelte's.
	 */
	let {
		lists,
		content
	}: {
		/** Opens the sheets. The same one for as long as the screen is there. */
		lists: SetupListsState;
		/** The campaign as it was last read. */
		content: CampaignContent;
	} = $props();

	const headingId = $props.id();
	let rows: { focusPencilOf: (list: string) => boolean } | undefined = $state();
	/** What the button that adds a list stands in, while it is there. */
	let add: HTMLElement | undefined = $state();

	/** Gives focus to the pencil of this list, wherever its row is by now, if it has one. */
	export function focusPencilOf(list: string): void {
		rows?.focusPencilOf(list);
	}

	/** Gives focus to the button that adds a list, if that is there. */
	export function focusAdd(): void {
		add?.querySelector('button')?.focus();
	}
</script>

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
/>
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

<style>
	h2 {
		margin: 0;
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}

	.add {
		padding: 0.75rem 1rem 0;
	}
</style>
