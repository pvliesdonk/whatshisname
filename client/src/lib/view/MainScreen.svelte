<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script module lang="ts">
	/**
	 * How long the row of an entity just added is highlighted, in milliseconds.
	 * Its list may first scroll into view, which the browser times: 0.2 to 0.9
	 * seconds where it was measured, in Chromium and WebKit. The user looks up
	 * from the sheet at the bottom of the window. That leaves about two seconds
	 * to see it; it is gone before it could pass for a choice.
	 */
	export const HIGHLIGHT_TIME = 3000;
</script>

<script lang="ts">
	import iconAdd from '@ktibow/iconset-material-symbols/add';
	import { FAB, VariableTabs } from 'm3-svelte';
	import { untrack } from 'svelte';
	import type { Entity, List } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import EntityList from './EntityList.svelte';
	import { stillUnderReducedMotion } from './still.ts';
	import { PanelScroll, nearestPanel } from './swipe.ts';
	import { keepTabInSight, showChosenTab } from './tab-in-sight.ts';

	/**
	 * The main screen: the campaign's lists as tabs, and under them the lists
	 * side by side, one in view, so a swipe sideways brings the next. A list's
	 * rows are the entities in it, in the order they are given. Choosing a tab
	 * scrolls to its list; a swipe chooses the tab of the list it brings. It
	 * opens on the first list, and fills the height it is given. ＋ in its
	 * bottom trailing corner asks to add an entity, if the caller can. Each row
	 * links to its entity's panel, if the caller has one; the row of the entity
	 * in view is marked, and its list comes into view. So does the list of an
	 * entity just added, at its top and with the new row highlighted for a
	 * moment, unless the user has gone on with something else here.
	 */
	let {
		lists,
		entities,
		href,
		current,
		added,
		onadd
	}: {
		/**
		 * The lists to show, in the campaign's order. Every list given gets a tab,
		 * so the caller leaves out the archived ones, which the API gives too.
		 */
		lists: readonly List[];
		/** The campaign's entities, of all lists together, in the order the API gives them. */
		entities: readonly Entity[];
		/** The address of an entity's panel, given the entity's id; without it no row is a link. */
		href?: (entity: string) => string;
		/** The id of the entity whose panel is in view, if any. */
		current?: string | undefined;
		/**
		 * The id of the entity the user just added, which may not be among
		 * `entities` yet; none once they go on.
		 */
		added?: string | undefined;
		/**
		 * Called when ＋ is chosen, to add an entity, with the id of the list in
		 * view; without it there is no ＋.
		 */
		onadd?: (list: string) => void;
	} = $props();

	/** A list's rows: the entities in it. A filter keeps the order; nothing here sorts. */
	function entitiesIn(list: List): Entity[] {
		return entities.filter((entity) => entity.list_id === list.id);
	}

	// The list of the entity in view, if it is one of those shown. It comes into
	// view when that entity changes, so its marked row shows and can take focus.
	// If the entity moves to another list, that one follows only when the list it
	// left is in view, or was archived and had no tab: a list chosen since stays.
	const currentList = $derived.by(() => {
		const entity = entities.find((each) => each.id === current);
		return lists.find((list) => list.id === entity?.list_id)?.id;
	});

	// The entity in view's list, or else the first, until a tab or a swipe
	// chooses another, and the first if the chosen list is gone. Chosen
	// from the start, so the row opens on it before any effect runs.
	let chosen: string | undefined = $state(untrack(() => currentList));
	let selected = $derived(lists.find((list) => list.id === chosen) ?? lists[0]);

	/** Which tab is the chosen list's, counted from 1, as CSS counts a grid's columns. */
	const chosenTab = $derived(lists.findIndex((list) => list.id === selected?.id) + 1);

	let row: HTMLElement | undefined;
	const panelScroll = new PanelScroll();

	const order = $derived(lists.map((list) => list.id).join(' '));
	$effect(() => {
		if (order) untrack(settle);
	});

	let tabs: HTMLElement | undefined = $state();

	// The chosen tab stays in sight. Where the tabs stand can change with the lists: then, and as
	// the screen opens, at once, since the line under the tab is there at once too. A read that
	// changes none of them leaves the tabs where the user scrolled them.
	const placed = $derived(JSON.stringify(lists.map(({ id, name }) => [id, name])));
	$effect(() => {
		if (tabs && placed) showChosenTab(tabs, 'instant');
	});
	const chosenId = $derived(selected?.id);
	$effect(() => {
		if (tabs && chosenId) showChosenTab(tabs);
	});

	/** The entity last seen in view, and its list then. */
	let seen: { entity: string | undefined; list: string | undefined } | undefined;
	$effect(() => {
		const now = { entity: current, list: currentList };
		untrack(() => {
			const before = seen;
			seen = now;
			if (now.entity !== before?.entity) wentOn = true;
			if (now.list === undefined) return;
			const isOther = now.entity !== before?.entity || before?.list === undefined;
			if (isOther || chosen === before.list) chooseTab(now.list);
		});
	});

	// The entity just added, once its row is there: the read that brings it can
	// come late or fail. Reads after that one change nothing here.
	const arrived = $derived(
		entities.some(({ id, list_id }) => id === added && lists.some((list) => list.id === list_id))
			? added
			: undefined
	);
	/** The entity last highlighted, once that has ended: it is not shown a second time. */
	let faded: string | undefined = $state();
	const highlighted = $derived(arrived === faded ? undefined : arrived);

	$effect(() => {
		if (highlighted === undefined) return;
		const entity = highlighted;
		untrack(() => {
			showAtTop(entity);
		});
		const timer = setTimeout(() => {
			faded = entity;
		}, HIGHLIGHT_TIME);
		return () => {
			clearTimeout(timer);
			faded = entity;
		};
	});

	/**
	 * Whether the user has done something on this screen since ＋ was last
	 * chosen: then nothing is brought into view over what they do.
	 */
	let wentOn = false;

	// What a person does here, on the way down, so before ＋'s own onclick. The
	// sheet is not part of this screen.
	function noticeUser(element: HTMLElement): () => void {
		const noticed = () => {
			wentOn = true;
		};
		const signs = ['pointerdown', 'click', 'wheel', 'keydown'];
		for (const sign of signs)
			element.addEventListener(sign, noticed, { capture: true, passive: true });
		return () => {
			for (const sign of signs) element.removeEventListener(sign, noticed, { capture: true });
		};
	}

	/** Brings an entity's list into view, scrolled to its top, where a new row is. */
	function showAtTop(entity: string): void {
		const list = entities.find((each) => each.id === entity)?.list_id;
		if (wentOn || list === undefined) return;
		chooseTab(list);
		row?.children[lists.findIndex((each) => each.id === list)]?.scrollTo({ top: 0 });
	}

	// Other lists, or the same in another order: the chosen one, or the first if
	// that is gone, is in view at once, whatever the row was scrolled to.
	function settle(): void {
		if (!selected) return;
		chosen = selected.id;
		panelScroll.release();
		const panel = lists.findIndex((list) => list.id === chosen);
		if (row && row.scrollLeft !== panel * row.clientWidth)
			row.scrollTo({ left: panel * row.clientWidth, behavior: 'instant' });
	}

	/**
	 * Gives keyboard focus to an entity's row, as when its panel closes. A row
	 * in a list out of view takes none.
	 *
	 * @param entity - The id of the entity whose row takes focus.
	 */
	export function focusRow(entity: string): void {
		row?.querySelector<HTMLElement>(`a[data-entity="${CSS.escape(entity)}"]`)?.focus();
	}

	function shownPanel(): number {
		return row ? nearestPanel(row.scrollLeft, row.clientWidth, lists.length) : 0;
	}

	// A tab: scroll to its list, smoothly unless the device asks for reduced
	// motion (the row's scroll-behavior, which the theme sets to auto then). Also
	// to the list the row is nearest: an earlier tab's scroll can be taking it to
	// another, and this one takes its place. A row at rest there does not move.
	function chooseTab(id: string): void {
		chosen = id;
		const panel = lists.findIndex((list) => list.id === id);
		if (!row) return;
		panelScroll.request(panel, shownPanel());
		row.scrollTo({ left: panel * row.clientWidth });
	}

	// A swipe, or a tab's scroll arriving: choose the list in view. A finger
	// or a wheel on the row takes over from a scroll a tab started.
	function followRow(element: HTMLElement): () => void {
		row = element;
		// Opening on a list other than the first: there at once, with no scroll to watch.
		// Read once, untracked: the attachment must not re-run when the list in view changes.
		const opening = untrack(() => lists.findIndex((list) => list.id === selected?.id));
		if (opening > 0) element.scrollTo({ left: opening * element.clientWidth, behavior: 'instant' });
		const scrolled = () => {
			const panel = panelScroll.scrolled(shownPanel());
			if (panel !== undefined) chosen = lists[panel]?.id;
		};
		const released = () => {
			panelScroll.release();
		};
		element.addEventListener('scroll', scrolled, { passive: true });
		element.addEventListener('pointerdown', released, { passive: true });
		element.addEventListener('wheel', released, { passive: true });
		return () => {
			element.removeEventListener('scroll', scrolled);
			element.removeEventListener('pointerdown', released);
			element.removeEventListener('wheel', released);
		};
	}
</script>

{#if selected}
	<div class={{ 'main-screen': true, 'with-add': onadd !== undefined }} {@attach noticeUser}>
		<!-- VariableTabs moves its indicator by script, which the theme's
		     reduced-motion rule does not reach. -->
		<!-- eslint-disable svelte/no-inline-styles -- a number, no look: the tab the line below goes under -->
		<div
			class="tabs"
			style:--chosen-tab={chosenTab}
			bind:this={tabs}
			{@attach stillUnderReducedMotion}
			{@attach keepTabInSight}
		>
			<!-- eslint-enable svelte/no-inline-styles -->
			<VariableTabs
				bind:tab={() => selected.id, chooseTab}
				items={lists.map((list) => ({ name: list.name, value: list.id }))}
			/>
		</div>
		<div class="row" {@attach followRow}>
			{#each lists as list (list.id)}
				<!-- A list out of view takes no focus and is out of the accessibility
				     tree. The list in view takes keyboard focus, so a keyboard can
				     scroll it, as a tab panel does in the ARIA tabs pattern; without it
				     the row is a scrollable region no key reaches (axe's
				     scrollable-region-focusable). -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<section class="panel" inert={list.id !== selected.id} tabindex="0">
					<EntityList {list} entities={entitiesIn(list)} {href} {current} added={highlighted} />
				</section>
			{/each}
		</div>
		{#if onadd}
			<div class="add">
				<FAB
					color="primary-container"
					icon={iconAdd}
					aria-label={m.add_entity()}
					onclick={() => {
						wentOn = false;
						onadd(selected.id);
					}}
				/>
			</div>
		{/if}
	</div>
{/if}

<style>
	.main-screen {
		--add-clearance: 0rem;
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	/* ＋'s height (Material's FAB, 3.5rem) and its margin, twice: below it and above the last row. */
	.with-add {
		--add-clearance: 3.5rem + 2rem;
	}

	/* The line under the chosen tab. m3-svelte gives it a column of its tabs' grid
	   for the first five tabs only; for a later one it falls behind the last tab.
	   Here it gets the chosen tab's column, whichever that is. It stands in a row of
	   its own, drawn up over the foot of the tabs by its own height, so that the row
	   takes no room: in the tabs' row it would take the place of a tab after the
	   fifth, which has no column of its own either and would move on by one. This
	   reaches into m3-svelte's markup (its classes m3-container and bar, the bar's
	   height and the grid) and can break when the library changes;
	   e2e/tabs.spec.ts fails then. */
	.tabs :global(.m3-container > .bar) {
		grid-area: 2 / var(--chosen-tab);
		margin-block-start: -0.1875rem;
	}

	/* The tabs glide to the one that is brought into sight (tab-in-sight.ts), except under
	   reduced motion, when the theme makes scrolling jump. */
	.tabs :global(.m3-container) {
		scroll-behavior: smooth;
	}

	/* A tab's radio button, which is transparent, stands at the start of the tabs for every list,
	   and focus, which a tap gives it too, would scroll the tabs back to there. A fixed one is no
	   part of what scrolls, so focus moves nothing: tab-in-sight.ts brings the tab into sight. A
	   sticky one did not do: WebKit then ended the tabs' own glide. This reaches into m3-svelte's
	   markup too; e2e/tabs.spec.ts fails when the library changes it. */
	.tabs :global(.m3-container > input) {
		position: fixed;
	}

	/* The lists side by side, one in view; a swipe snaps to the next. */
	.row {
		display: flex;
		flex: 1;
		min-height: 0;
		overflow-x: auto;
		overflow-y: hidden;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scroll-behavior: smooth;
		scrollbar-width: none;
	}

	/* Each list as wide as the row, scrolling down on its own; a fling stops at
	   the next. Its last row scrolls clear of ＋. */
	.panel {
		flex: 0 0 100%;
		padding-block-end: calc(var(--add-clearance) + env(safe-area-inset-bottom));
		box-sizing: border-box;
		overflow-y: auto;
		scroll-snap-align: start;
		scroll-snap-stop: always;
	}

	/* ＋ at the bottom trailing corner, clear of the phone's home bar and rounded
	   corners; the body's padding keeps it clear of a notch at the side. */
	.add {
		position: absolute;
		inset-block-end: calc(1rem + env(safe-area-inset-bottom));
		inset-inline-end: 1rem;
	}

	/* Keyboard focus as a ring inside the list's edge: m3-svelte's outward
	   ring would fall outside the row, which clips it. */
	.panel:focus-visible {
		animation: none;
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}
</style>
