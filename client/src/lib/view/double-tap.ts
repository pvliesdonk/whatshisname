// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The second tap of a double tap, which lands on whatever the first one brought under the finger.

/** How long after a tap another one can be of the same double tap, in milliseconds: the slowest double click that systems take for one by default. */
export const LONGEST_PAUSE = 500;

/** How far apart the two can be, in CSS pixels: about as wide as what a finger covers. */
const FARTHEST = 48;

/** Whether this is a pointer's click: a key or a program that presses a button gives a count of 0. */
const isTap = (event: MouseEvent | KeyboardEvent): event is MouseEvent =>
	'clientX' in event && event.detail > 0;

/** Whether the second of two taps comes soon after the first, at the same place. */
function isSecond(first: MouseEvent, second: MouseEvent): boolean {
	const apart = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
	return second.timeStamp - first.timeStamp <= LONGEST_PAUSE && apart <= FARTHEST;
}

/**
 * Has a double tap do what one tap does. For a screen on which a tap can bring something else that
 * can be tapped under the finger, where it cannot stand clear of that (#640).
 *
 * @returns What stops the click of a second tap, for the capture phase on the window, before it
 *     reaches anything. It is to get each key that goes down too: with one in between, two taps
 *     are no double tap.
 */
export function stopSecondTaps(): (event: MouseEvent | KeyboardEvent) => void {
	let last: MouseEvent | undefined;
	return (event) => {
		if (!isTap(event)) {
			last = undefined;
			return;
		}
		if (last && isSecond(last, event)) {
			event.stopPropagation();
			event.preventDefault();
		}
		last = event;
	};
}
