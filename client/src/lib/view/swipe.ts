// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which list a row of side-by-side panels shows, as a swipe or a tab moves it
// (docs/design/look.md, Main screen; how the browser scrolls and snaps:
// docs/design/reference/swipe-between-lists.md).

/**
 * The panel nearest the row's scroll position, each panel being as wide as the row.
 *
 * Args:
 *     scrollLeft: How far the row is scrolled, in CSS pixels.
 *     width: The row's width, which is each panel's.
 *     count: How many panels the row holds.
 *
 * Returns:
 *     The panel's index, from 0; 0 for a row with no width or no panels.
 */
export function nearestPanel(scrollLeft: number, width: number, count: number): number {
	if (width <= 0 || count <= 0) return 0;
	return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / width)));
}

/**
 * Follows a row of panels that a tab scrolls by script and a finger by swiping.
 * A swipe chooses the panel it passes the middle of; a scroll a tab started
 * chooses nothing until it reaches the tab's panel, so the panels it passes
 * on the way do not choose a tab of their own.
 */
export class PanelScroll {
	#heading: number | undefined;

	/**
	 * Notes that a tab asked for a panel, before the row is scrolled to it. The
	 * row is scrolled also when it shows that panel: an earlier tab's scroll can
	 * be taking it away, and only another scroll turns it back.
	 *
	 * Args:
	 *     panel: The panel the tab asked for.
	 *     shown: The panel the row is nearest now.
	 */
	request(panel: number, shown: number): void {
		this.#heading = panel === shown ? undefined : panel;
	}

	/** Notes that a finger took the row over, so a scroll a tab started no longer holds. */
	release(): void {
		this.#heading = undefined;
	}

	/**
	 * Notes where the row has scrolled to.
	 *
	 * Args:
	 *     shown: The panel the row is nearest now.
	 *
	 * Returns:
	 *     The panel to choose, or undefined while a tab's scroll is on its way.
	 */
	scrolled(shown: number): number | undefined {
		if (this.#heading !== undefined && shown !== this.#heading) return undefined;
		this.#heading = undefined;
		return shown;
	}
}
