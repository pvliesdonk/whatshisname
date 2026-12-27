// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Keeps the line with an @ in sight while its field offers entities for it
// (docs/design/look.md, The popup after an @).

import type { MentionOffer } from './mention-offer.svelte.ts';

/**
 * Has `show` bring the line in sight, called as a component starts: as the list comes and
 * changes, as more is typed, which can go on another line, and as a phone's keyboard comes or
 * the phone is turned, which gives the list and the field another height.
 *
 * @param offer - What the field offers, once it is there.
 * @param show - Brings the line in sight.
 * @param done - Takes back what that needed, once nothing is offered.
 */
export function whileOffered(
	offer: () => MentionOffer | undefined,
	show: () => void,
	done?: () => void
): void {
	// By how many there are, so that another read of the same ones scrolls nothing.
	const count = $derived(offer()?.entities.length ?? 0);
	$effect(() => {
		if (count === 0 || !offer()?.query) return undefined;
		show();
		window.visualViewport?.addEventListener('resize', show);
		return () => {
			window.visualViewport?.removeEventListener('resize', show);
			done?.();
		};
	});
}

/**
 * Keeps the line in sight in a sheet, clear of the foot with the list and the buttons.
 *
 * @param offer - What the field in the sheet offers, once it is there.
 * @param foot - The part that stays at the foot of the sheet while the rest scrolls.
 */
export function keepClearOfFoot(
	offer: () => MentionOffer | undefined,
	foot: () => HTMLElement | undefined
): void {
	const sheet = () => foot()?.closest('dialog');
	const show = () => {
		const within = sheet();
		if (!within) return;
		within.style.scrollPaddingBottom = `${String(foot()?.offsetHeight)}px`;
		within.querySelector('[data-asked]')?.scrollIntoView({ block: 'nearest' });
	};
	const done = () => {
		const within = sheet();
		if (within) within.style.scrollPaddingBottom = '';
	};
	whileOffered(offer, show, done);
}
