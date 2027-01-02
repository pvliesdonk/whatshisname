<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Every campaign of the notebook and, beside the list, the one that is open, in a pane, from
	 * 840 px (docs/design/look.md, One campaign). Each scrolls on its own. Before one is chosen the
	 * pane says what to do, as beside a campaign's own lists (MainAndPanel.svelte).
	 */
	let {
		list,
		opened,
		control,
		children
	}: {
		/** The campaigns, to choose from. */
		list: Snippet;
		/** The campaign that is open, if one is, by its id and with its name, which the pane has as its heading. */
		opened: { id: string; name: string } | undefined;
		/** What stands beside its name, if anything. */
		control: Snippet | undefined;
		/** What the pane shows of it, under its name. */
		children: Snippet;
	} = $props();

	const titleId = $props.id();

	let pane: HTMLElement | undefined = $state();
	/** Whether the pane was given its focus, and nobody went to it with a keyboard. */
	let given = $state(false);

	/** Gives focus to the pane. Under a sheet, which has the rest of the page inert, the browser gives it none. */
	function giveFocus(to: HTMLElement): void {
		to.focus({ preventScroll: true });
		given = document.activeElement === to;
	}

	/** Gives focus to the pane, if a campaign is open there and nothing has it. */
	export function takeFocus(): void {
		if (pane && document.activeElement === document.body) giveFocus(pane);
	}

	/** Whether the pane itself has the focus, and no control in it. */
	export function hasFocus(): boolean {
		return pane !== undefined && document.activeElement === pane;
	}
</script>

<div class="both">
	<div class="list">{@render list()}</div>
	{#if opened}
		<!-- A pane of its own for each campaign, which starts at its top and takes the focus, as an
		     entity's panel does. Tab reaches it too, since it may hold no control, and a keyboard could
		     then not scroll it. -->
		{#key opened.id}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<section
				class={{ pane: true, given }}
				aria-labelledby={titleId}
				tabindex="0"
				onblur={() => {
					given = false;
				}}
				bind:this={pane}
				{@attach giveFocus}
			>
				<div class="name">
					<h2 id={titleId} class="type-headline-medium">{opened.name}</h2>
					{@render control?.()}
				</div>
				{@render children()}
			</section>
		{/key}
	{:else}
		<div class="pane choose">
			<p class="type-body-large">{m.all_campaigns_choose()}</p>
		</div>
	{/if}
</div>

<style>
	/* The measures of the list and the panel beside it on a campaign's page. */
	.both {
		display: grid;
		grid-template-columns: 25.75rem minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		column-gap: 1.5rem;
		flex: 1;
		min-height: 0;
	}

	.list {
		overflow-y: auto;
		padding-block-end: calc(1rem + env(safe-area-inset-bottom));
	}

	/* What is in it stands 16 px in, and has 16 px of its own at its start, as on a phone. */
	.pane {
		overflow-y: auto;
		overscroll-behavior: contain;
		margin: 0 1.5rem 1.5rem 0;
		padding: 1rem;
		border-radius: 1.5rem;
		background-color: var(--m3c-surface-container-low);
	}

	/* No ring as it opens, since it is no control; reached with Tab, one inside its edge. */
	.pane:focus {
		outline: none;
		animation: none;
	}

	.pane:focus-visible:not(.given) {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	/* What is beside the name ends where a pencil in a row under it does. */
	.name {
		display: flex;
		align-items: center;
		padding-inline: 1rem 0.25rem;
	}

	h2 {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.choose {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.choose p {
		max-width: 22.5rem;
		margin: 0;
		text-align: center;
		color: var(--m3c-on-surface-variant);
	}
</style>
