// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

/** How long words have to stay the same, in milliseconds, before a screen reader is given them: longer than between two keys. */
export const TYPING_RESTS = 1000;

/**
 * Follows words that change as someone types, once they have rested for a moment, for a live region:
 * a screen reader then says the last of them, and not each. It begins with what they are at first,
 * which is not announced. To be called as the component is made.
 *
 * @param words - Gives the words as they are now.
 * @returns What gives the words that have rested.
 */
export function onceRested(words: () => string | undefined): () => string | undefined {
	let rested = $state.raw(words());
	$effect(() => {
		const now = words();
		const wait = setTimeout(() => {
			rested = now;
		}, TYPING_RESTS);
		return () => {
			clearTimeout(wait);
		};
	});
	return () => rested;
}
