<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';
	import { Button } from 'm3-svelte';
	import type { Campaign } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';

	/**
	 * The sheet that the campaign's name in the top bar opens, as the canvas draws it: the
	 * campaigns in use, the archived ones apart under a heading of their own, each group newest
	 * first, and Close. Each is a link to its campaign's address. The open one is marked, and a
	 * tap on it only closes the sheet. It calls onclose when it closes: by Close, that tap,
	 * Esc or a tap on the scrim.
	 */
	let {
		campaigns,
		current,
		href,
		onclose
	}: {
		/** Every campaign to choose from, archived ones too, in the server's order: as they were made. */
		campaigns: readonly Campaign[];
		/** The id of the open one. */
		current: string;
		/** The address of a campaign, given its id. */
		href: (campaign: string) => string;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const sheetId = $props.id();
	const archivedId = `${sheetId}-archived`;
	const newestFirst = $derived([...campaigns].reverse());
	const inUse = $derived(newestFirst.filter(({ archived }) => !archived));
	const archived = $derived(newestFirst.filter((each) => each.archived));

	let sheet: { close: () => void } | undefined;
	let openOne: HTMLAnchorElement | undefined;

	/** Gives focus to the open campaign, as once a read took the one that had it from the sheet. */
	export function takeFocus(): void {
		openOne?.focus();
	}

	/** Has the sheet open with focus here: on the campaign that is open already. */
	function startHere(row: HTMLAnchorElement): void {
		openOne = row;
		row.autofocus = true;
	}

	/** Stays where the user is, unless they ask for a tab or a window of its own. */
	function stay(event: MouseEvent): void {
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		sheet?.close();
	}
</script>

{#snippet rows(group: readonly Campaign[], labelledby?: string)}
	<ul aria-labelledby={labelledby}>
		{#each group as { id, name } (id)}
			{const isOpen = $derived(id === current)}
			<li>
				<!-- eslint-disable svelte/no-navigation-without-resolve -- href is the caller's, which passes an address from resolve() -->
				<a
					class={['m3-layer', { current: isOpen }]}
					href={href(id)}
					aria-current={isOpen ? 'true' : undefined}
					{@attach isOpen ? startHere : undefined}
					onclick={isOpen ? stay : undefined}
				>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<span class="name">{name}</span>
					{#if isOpen}<span class="type-body-medium">{m.campaigns_open_now()}</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Sheet bind:this={sheet} heading={m.campaigns_heading()} {onclose}>
	{#if inUse.length > 0}{@render rows(inUse)}{/if}
	{#if archived.length > 0}
		<section>
			<h3 id={archivedId} class="type-label-large">{m.campaigns_archived()}</h3>
			{@render rows(archived, archivedId)}
		</section>
	{/if}
	<div class="actions">
		<Button variant="text" onclick={() => sheet?.close()}>{m.campaigns_close()}</Button>
	</div>
</Sheet>

<style>
	/* The rows look as those of MoveEntitySheet.svelte, which are buttons. */
	ul {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The words for the open one stand beside its name, or under it when both do not fit, as
	   with large text on a narrow phone. */
	li a {
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		column-gap: 0.75rem;
		min-height: 3.5rem;
		padding: 0.375rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-high);
		color: var(--m3c-on-surface);
		text-decoration: none;
	}

	li .current {
		background-color: var(--m3c-secondary-container);
		color: var(--m3c-on-secondary-container);
	}

	li a:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	h3 {
		margin: 0;
		padding-block: 0.25rem 0.5rem;
		color: var(--m3c-on-surface-variant);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
