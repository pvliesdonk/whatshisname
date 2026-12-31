// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// How a navigation came to the place where the page is now.

import type { afterNavigate } from '$app/navigation';

/** What SvelteKit tells of a navigation that has ended. */
export type Arrival = Parameters<Parameters<typeof afterNavigate>[0]>[0];

/**
 * Whether a navigation went one step forward in the history, by a link or the browser's Forward, so
 * that the place it came from is the entry behind this one.
 */
export function isStepForward(navigation: Arrival): boolean {
	return navigation.type === 'link' || (navigation.type === 'popstate' && navigation.delta === 1);
}
