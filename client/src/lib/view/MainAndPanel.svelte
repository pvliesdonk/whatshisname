<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity, List } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The main screen and an entity's panel, and moving between them: the panel
	 * over the main screen on a phone, and beside it from 840 px, Material's
	 * expanded width (the look's design page, section 9), where a pane says what
	 * to do before an entity is chosen. It fills what the layout leaves of the
	 * window, and names the entity in the document's title.
	 *
	 * The page that shows it has one route for both, with optional parameters
	 * named `campaign` and `entity`, so the main screen stays as it was left while
	 * the panel covers it (docs/design/reference/sveltekit-hash-navigation.md).
	 */
	let {
		lists,
		entities,
		opened,
		home,
		onleft,
		top,
		main,
		panel
	}: {
		/** The lists the main screen shows; none while there is nothing to choose from. */
		lists: readonly List[];
		/** The entities of all those lists together. */
		entities: readonly Entity[];
		/** The id the address gives, if any, which may be of no entity in these lists. */
		opened: string | undefined;
		/** The main screen's address, from resolve(). */
		home: string;
		/** Called on the main screen with the id of the entity whose panel was left, to give its row focus. */
		onleft: (entity: string) => void;
		/** The top bar. */
		top: Snippet;
		/** The page's main element, given the entity whose panel shows, if any. */
		main: Snippet<[shown: Entity | undefined]>;
		/** The panel: its entity and the name of its list, whether it stands beside the list, and what its Back does. */
		panel: Snippet<
			[shown: { entity: Entity; listName: string }, beside: boolean, onback: () => void]
		>;
	} = $props();

	// The entity the address names, with its list, whose name the panel shows.
	// Without both the main screen shows alone, never a blank page.
	const shown = $derived.by(() => {
		const entity = entities.find((each) => each.id === opened);
		const list = lists.find((each) => each.id === entity?.list_id);
		return entity && list ? { entity, listName: list.name } : undefined;
	});

	const wide = new MediaQuery('min-width: 840px');

	// A phone's panel covers the main screen, which keeps its place out of reach.
	const covered = $derived(shown !== undefined && !wide.current);

	// Whether the entry before the panel's in the history is the main screen:
	// a row opened the panel, or the browser's forward brought it back.
	let screenBehind = $state(false);

	afterNavigate((navigation) => {
		const left = placeLeft(navigation);
		if (page.params.entity !== undefined) {
			if (leadsHere(navigation, left?.entity)) return;
			screenBehind = stepForward(navigation) && left !== null && left.entity === undefined;
		} else if (left?.entity !== undefined) onleft(left.entity);
	});

	// Where this page was, if it came from itself: the main screen, or a panel, of this
	// campaign. Those of another are no way back to this one's lists.
	function placeLeft({ from }: Parameters<Parameters<typeof afterNavigate>[0]>[0]) {
		const isSame =
			from?.route.id === page.route.id && from.params?.campaign === page.params.campaign;
		return isSame ? from.params : null;
	}

	// Whether a link led to the panel that was open already, as a mention of its own
	// entity does. That changes nothing in the history.
	function leadsHere(
		navigation: Parameters<Parameters<typeof afterNavigate>[0]>[0],
		left: string | undefined
	): boolean {
		return navigation.type === 'link' && left === page.params.entity;
	}

	// Whether a navigation went one step forward in the history: a link, or the browser's forward.
	function stepForward(navigation: Parameters<Parameters<typeof afterNavigate>[0]>[0]): boolean {
		return navigation.type === 'link' || (navigation.type === 'popstate' && navigation.delta === 1);
	}

	// Back to the main screen: back in the history when the main screen is
	// behind the panel, and otherwise in place of the panel's entry, so Back
	// stays in the app.
	function back(): void {
		if (screenBehind) history.back();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- home is the caller's, which passes an address from resolve()
		else void goto(home, { replace: true });
	}
</script>

<svelte:head>
	<title>
		{shown ? m.entity_page_title({ title: shown.entity.title, app: m.app_title() }) : m.app_title()}
	</title>
</svelte:head>

<div class={{ page: true, wide: wide.current }}>
	<div class={{ screen: true, covered }} inert={covered}>
		<div class="top">{@render top()}</div>
		{@render main(shown?.entity)}
	</div>

	{#if shown}
		<!-- A panel of its own for each entity, so another row starts it afresh,
		     its bar empty, scrolled to its top; the same entity read again
		     changes in place. -->
		{#key shown.entity.id}
			{@render panel(shown, wide.current, back)}
		{/key}
	{:else if wide.current && lists.length > 0}
		<div class="choose">
			<p class="type-body-large">{m.pane_choose()}</p>
		</div>
	{/if}
</div>

<style>
	/* The rest of the window under what the layout says above it, so the panel,
	   which lies over all of this on a phone, never covers that. */
	.page {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	/* From 840 px: the top bar across the window, the list at 412 px, and the
	   panel's pane beside it, or the pane before an entity is chosen. The list's
	   rows go inset and rounded, as the canvas's Tablet frame draws them. */
	.wide {
		--row-inset: 0.75rem;
		--row-corner: 1rem;
		display: grid;
		grid-template-columns: 25.75rem 1fr;
		grid-template-rows: auto 1fr;
		column-gap: 1.5rem;
	}

	.wide .screen {
		display: contents;
	}

	.wide .top {
		grid-column: 1 / -1;
	}

	.choose {
		display: flex;
		align-items: center;
		justify-content: center;
		margin: 0 1.5rem 1.5rem 0;
		padding: 2rem;
		border-radius: 1.5rem;
		background-color: var(--m3c-surface-container-low);
	}

	.choose p {
		max-width: 22.5rem;
		margin: 0;
		text-align: center;
		color: var(--m3c-on-surface-variant);
	}

	/* The screen fills the page, and its lists scroll inside it. */
	.screen {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	/* Under the panel the main screen keeps its place, out of sight and out of reach. */
	.covered {
		visibility: hidden;
	}
</style>
