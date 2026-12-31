// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

/**
 * How long words wait after the live region they come into, in milliseconds. A screen reader says
 * what changes in a region it knows, and not what a new one holds.
 */
const TIME_TO_KNOW = 100;

/**
 * Tells whether the component that calls this has been on the page for long enough for a screen
 * reader to say what comes into a live region of its. To be called as the component is made.
 */
export function onceThere(): () => boolean {
	let isThere = $state(false);
	$effect(() => {
		const known = setTimeout(() => {
			isThere = true;
		}, TIME_TO_KNOW);
		return () => {
			clearTimeout(known);
		};
	});
	return () => isThere;
}
