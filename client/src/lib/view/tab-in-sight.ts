// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Keeps the chosen tab in sight in a row of tabs that scrolls sideways when they do not fit
// (docs/design/look.md, Main screen). It scrolls that row alone, and never the lists or the page,
// which scrollIntoView() on a tab could; keyboard focus alone brings tabs outside the window into it.
// It finds the tabs as m3-svelte's VariableTabs draws them: a radio button for
// each, with its label, side by side in the element that scrolls. e2e/tabs.spec.ts fails when a
// release changes that.

/** A stretch from left to right, in CSS pixels. */
interface Stretch {
	left: number;
	right: number;
}

/**
 * How far a row has to scroll for a tab to be wholly in sight, the shortest way.
 *
 * Args:
 *     tab: Where the tab is in the window.
 *     row: Where the part of the row that is in sight is.
 *
 * Returns:
 *     CSS pixels, below 0 towards the row's start; 0 when the tab is in sight. A tab wider than the
 *     row gets its start in sight. In whole pixels, never too few: a browser may round what it scrolls to.
 */
export function scrollToTab(tab: Stretch, row: Stretch): number {
	const start = tab.left - row.left;
	const end = tab.right - row.right;
	if (start < 0) return Math.floor(start);
	return end > 0 ? Math.floor(Math.min(start, Math.ceil(end))) : 0;
}

/** Scrolls the row that a radio button's tab is in, if there is one, until the tab is in sight. */
function show(radio: HTMLInputElement | null, behavior: ScrollBehavior): void {
	const tab = radio?.labels?.[0];
	const row = tab?.parentElement;
	// A row that is not laid out has no width, and a tab no place in it.
	if (!row || row.clientWidth === 0) return;
	const by = scrollToTab(tab.getBoundingClientRect(), row.getBoundingClientRect());
	// Also by 0: the row can be on its way to the tab chosen before, and only another scroll stops it.
	row.scrollTo({ left: row.scrollLeft + by, behavior });
}

/**
 * Brings the chosen tab into sight.
 *
 * Args:
 *     tabs: The element around the tabs.
 *     behavior: 'instant' to be there at once; else the row's own scroll-behavior decides.
 */
export function showChosenTab(tabs: HTMLElement, behavior: ScrollBehavior = 'auto'): void {
	show(tabs.querySelector<HTMLInputElement>('input:checked'), behavior);
}

/**
 * An attachment for the element around the tabs that brings a tab into sight for what is no change
 * of the choice: a tap on the tab that is chosen already, keyboard focus that comes to one, and the
 * row getting another size, as when a phone is turned or its text gets larger.
 *
 * Args:
 *     tabs: The element around the tabs.
 *
 * Returns:
 *     A function that stops this, which Svelte calls when the element goes.
 */
export function keepTabInSight(tabs: HTMLElement): () => void {
	const tapped = ({ target }: Event) => {
		if (target instanceof HTMLInputElement) show(target, 'auto');
	};
	const focused = ({ target }: Event) => {
		// Focus that no key gave can come back by itself, as when the user returns to the window.
		if (!(target instanceof HTMLInputElement) || !target.matches(':focus-visible')) return;
		// Down the page, as a browser does by itself for a button that is not fixed (MainScreen.svelte).
		tabs.scrollIntoView({ block: 'nearest' });
		show(target, 'auto');
	};
	const resized = new ResizeObserver(() => {
		showChosenTab(tabs, 'instant');
	});
	tabs.addEventListener('click', tapped);
	tabs.addEventListener('focusin', focused);
	resized.observe(tabs);
	return () => {
		tabs.removeEventListener('click', tapped);
		tabs.removeEventListener('focusin', focused);
		resized.disconnect();
	};
}
