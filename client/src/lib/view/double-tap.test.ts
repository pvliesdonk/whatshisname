// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which clicks count as the second tap of a double tap. That one reaches nothing on the roster, in
// a browser: client/e2e/roster.spec.ts.

import { describe, expect, it } from 'vitest';
import { stopSecondTaps } from './double-tap.ts';

/** A click, as far as is looked at, and whether it was stopped. */
function click({ at = 0, x = 100, y = 100, detail = 1 }) {
	const stopped = { propagation: false, default: false };
	const event = {
		timeStamp: at,
		clientX: x,
		clientY: y,
		detail,
		stopPropagation: () => (stopped.propagation = true),
		preventDefault: () => (stopped.default = true)
	};
	return { event: event as unknown as MouseEvent, stopped };
}

/** Which of these clicks, one after the other, are stopped. */
function whichStop(...clicks: Parameters<typeof click>[0][]): boolean[] {
	const stop = stopSecondTaps();
	return clicks.map((each) => {
		const { event, stopped } = click(each);
		stop(event);
		expect(stopped.default).toBe(stopped.propagation);
		return stopped.propagation;
	});
}

describe('a second tap', { tags: ['small'] }, () => {
	it.each([
		{ what: 'soon, at the same place', second: { at: 300 }, stops: true },
		{ what: 'soon, a little beside it', second: { at: 300, x: 120, y: 85 }, stops: true },
		{ what: 'soon, where something else is', second: { at: 300, x: 180 }, stops: false },
		{ what: 'later', second: { at: 501 }, stops: false }
	])('$what: stopped is $stops', ({ second, stops }) => {
		expect(whichStop({}, second)).toEqual([false, stops]);
	});

	it('is stopped again when a third follows it', () => {
		expect(whichStop({}, { at: 300 }, { at: 600 })).toEqual([false, true, true]);
	});

	it('is one of its own when a key was pressed in between', () => {
		const stop = stopSecondTaps();
		stop(click({}).event);
		stop({ timeStamp: 100, detail: 0 } as KeyboardEvent);
		const { event, stopped } = click({ at: 200 });

		stop(event);

		expect(stopped.propagation).toBe(false);
	});

	it('is no tap when a key pressed the button', () => {
		expect(whichStop({}, { at: 100, detail: 0 }, { at: 200, detail: 0 })).toEqual([
			false,
			false,
			false
		]);
	});
});
