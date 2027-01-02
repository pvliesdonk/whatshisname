// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '#lib/api/client.ts';
import { SessionChoice, type Known } from './session-choice.svelte.ts';

const HOUR = 60 * 60 * 1000;
/** The moment the user answers, a week after session 2. */
const ANSWERED = new Date('2026-12-30T20:00:00Z');

function session(number: number, asks_from: string): Session {
	return { id: `session-${String(number)}`, number, date: '2026-12-23', title: null, asks_from };
}
const second = session(2, '2026-12-24T15:30:00Z');

/** What a page of Zoë's knows now, a week after session 2, but for what a test changes. */
function known(changes: Partial<Known> = {}): Known {
	return {
		campaign: 'salt-road',
		user: 'user-zoe',
		latest: second,
		next: 3,
		now: new Date(),
		...changes
	};
}

// Node's own in-memory sessionStorage, the browser's interface; the page gives localStorage.
const storage = () => sessionStorage;

/** What a page loaded now makes of what the phone keeps. */
const loaded = (changes: Partial<Known> = {}, from = storage) =>
	new SessionChoice(() => known(changes), from);

/** Where an answer was kept until 30 December 2026, with a number and no choice. */
const KEY_OF_BEFORE = 'whatshisname.session-answer';
/** What Zoë's page knows of another campaign, which asks too. */
const lowTide: Partial<Known> = {
	campaign: 'low-tide',
	latest: { ...session(7, '2026-12-24T15:30:00Z'), id: 'low-tide-7' },
	next: 8
};

/** What is kept once the answer was given: one value, which a test can change. */
function keptAnswer(): [key: string, answer: Record<string, unknown>] {
	const key = sessionStorage.key(0) ?? '';
	return [key, JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, unknown>];
}

describe('SessionChoice', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: ANSWERED, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('gives the latest session until it asks, and then asks about that one and the next', () => {
		const before = loaded({ now: new Date('2026-12-24T15:29:59Z') });
		const from = loaded({ now: new Date('2026-12-24T15:30:00Z') });

		expect([before.number, before.asks]).toEqual([2, undefined]);
		expect([from.number, from.asks]).toEqual([undefined, { latest: second, next: 3 }]);
	});

	it('gives the first session without asking, and nothing while no next one is known', () => {
		expect(loaded({ latest: undefined, next: 1 }).number).toBe(1);
		expect(loaded({ latest: undefined, next: 1 }).asks).toBeUndefined();
		expect(loaded({ next: undefined }).asks).toBeUndefined();
	});

	it.each([2, 3])('gives session %i once answered, also to a page loaded later', (number) => {
		const page = loaded();

		page.answer(number);

		expect([page.number, page.asks]).toEqual([number, undefined]);
		expect(loaded().number).toBe(number);
	});

	it.each([
		['the latest', 5, 4, 5, 4],
		['the latest', 5, 6, 7, 6],
		['the latest', 5, 15, 16, 15],
		['the next', 6, 6, 7, 7],
		['the next', 6, 4, 5, 5],
		['the next', 6, 15, 16, 16]
	])(
		'follows %s session, answered as session %i, once the latest is %i and the next %i',
		(_, answered, number, next, goesInto) => {
			const fifth = { ...second, number: 5 };
			const page = { ...known({ latest: fifth, next: 6 }) };
			const open = new SessionChoice(() => page, storage);
			open.answer(answered);

			const renumbered = { latest: { ...fifth, number }, next };
			Object.assign(page, renumbered);
			open.refresh();
			const afresh = loaded(renumbered);

			expect([open.number, open.asks]).toEqual([goesInto, undefined]);
			expect([afresh.number, afresh.asks]).toEqual([goesInto, undefined]);
		}
	);

	it('keeps ids, the choice, its number and a moment', () => {
		loaded().answer(2);

		expect(sessionStorage).toHaveLength(1);
		expect(keptAnswer()).toEqual([
			'whatshisname.salt-road.session-answer',
			{
				user: 'user-zoe',
				latest: 'session-2',
				choice: 'this',
				number: 2,
				until: ANSWERED.getTime() + 20 * HOUR
			}
		]);
	});

	it('takes no answer before the campaign is read', () => {
		loaded({ campaign: undefined, user: undefined, latest: undefined, next: undefined }).answer(2);

		expect(sessionStorage).toHaveLength(0);
	});

	it('holds for 20 hours from the answer, also over a page loaded meanwhile, and is then removed', () => {
		const page = loaded();
		page.answer(2);

		vi.setSystemTime(ANSWERED.getTime() + 20 * HOUR - 1);
		const later = loaded();
		later.refresh();
		expect([page.number, later.number]).toEqual([2, 2]);

		vi.setSystemTime(ANSWERED.getTime() + 20 * HOUR);
		expect([page.number, later.number]).toEqual([undefined, undefined]);
		expect(loaded().number).toBeUndefined();
		expect(sessionStorage).toHaveLength(0);
	});

	it.each<[string, Partial<Known>]>([
		['another user', { user: 'user-joost' }],
		['a newer latest session', { latest: session(3, '2026-12-25T00:00:00Z'), next: 4 }],
		['a campaign without a session any more', { latest: undefined, next: undefined }]
	])('does not hold for %s, and is removed once the campaign is read', (_, changes) => {
		const page = { ...known() };
		const open = new SessionChoice(() => page, storage);
		open.answer(2);

		Object.assign(page, changes);
		const afresh = loaded(changes);

		expect([open.number, afresh.number]).toEqual([undefined, undefined]);
		expect(sessionStorage).toHaveLength(1);
		afresh.refresh();
		expect(sessionStorage).toHaveLength(0);
	});

	it('takes over what another tab answered once the campaign is read', () => {
		const here = loaded();
		expect(here.number).toBeUndefined();
		loaded().answer(3);
		expect(here.number).toBeUndefined();

		here.refresh();

		expect(here.number).toBe(3);
	});

	it.each<[string, Record<string, unknown>]>([
		['no user', { user: undefined }],
		['a latest session that is no id', { latest: 2 }],
		['no choice, as it was kept before', { choice: undefined }],
		['a choice that is neither of the two', { choice: 'latest' }],
		['a number that is none', { number: '2' }],
		['a moment that is none', { until: null }],
		['a moment longer away than an answer holds', { until: ANSWERED.getTime() + 20 * HOUR + 1 }]
	])('asks again, and removes what is kept, with %s', (_, changes) => {
		loaded().answer(2);
		const [key, answer] = keptAnswer();
		sessionStorage.setItem(key, JSON.stringify({ ...answer, ...changes }));

		expect(loaded().number).toBeUndefined();
		expect(sessionStorage).toHaveLength(0);
	});

	it.each(['{"user":', 'null', '2'])('asks again, and removes what is kept: %s', (text) => {
		loaded().answer(2);
		sessionStorage.setItem(keptAnswer()[0], text);

		expect(loaded().number).toBeUndefined();
		expect(sessionStorage).toHaveLength(0);
	});

	it('takes no answer that is neither of the two sessions', () => {
		const page = loaded();

		page.answer(7);

		expect([page.number, sessionStorage.length]).toEqual([undefined, 0]);
	});

	// As when another user started one while the campaign was read, until the next read.
	it('keeps an answer to start the next session while that one is not known, and holds again after', () => {
		const page = { ...known() };
		const open = new SessionChoice(() => page, storage);
		open.answer(3);

		Object.assign(page, { next: undefined });
		open.refresh();

		expect(open.number).toBeUndefined();
		expect(loaded().number).toBe(3);
	});

	it('keeps an answer for each campaign, and removes none of another', () => {
		loaded().answer(3);
		const other = loaded(lowTide);
		expect(other.asks).toEqual({ latest: lowTide.latest, next: 8 });

		other.answer(7);
		loaded({ ...lowTide, latest: undefined, next: 1 }).refresh();

		expect(loaded().number).toBe(3);
		expect(loaded(lowTide).number).toBeUndefined();
	});

	it('has the answer as soon as the campaign is known, before it is refreshed', () => {
		loaded().answer(3);
		const page: Known = { ...known(), campaign: undefined, latest: undefined, next: undefined };
		const open = new SessionChoice(() => page, storage);
		expect(open.number).toBeUndefined();

		Object.assign(page, known());

		expect([open.number, open.asks]).toEqual([3, undefined]);
	});

	it('asks once more over an answer from before, and removes it once a campaign is read', () => {
		const until = Date.now() + 20 * HOUR;
		const before = JSON.stringify({ user: 'user-zoe', latest: 'session-2', number: 3, until });
		sessionStorage.setItem(KEY_OF_BEFORE, before);
		const page = loaded();

		expect(page.asks).toEqual({ latest: second, next: 3 });
		page.refresh();

		expect(sessionStorage).toHaveLength(0);
	});

	describe('once the sessions have other numbers', () => {
		/** The same session 2, a page that answered with a number, and its sessions by a later read. */
		function answered(number: number) {
			const page = { ...known() };
			const open = new SessionChoice(() => page, storage);
			open.answer(number);
			const moveBy = (by: number) => {
				Object.assign(page, renumbered(by));
			};
			return { open, page, moveBy };
		}
		const renumbered = (by: number) => ({ latest: { ...second, number: 2 + by }, next: 3 + by });

		it.each([
			[2, -1, { choice: 'this', before: 2, number: 1 }],
			[3, 1, { choice: 'next', before: 3, number: 4 }]
		])('tells who chose session %i the new number after a shift of %i', (number, by, told) => {
			const { open, moveBy } = answered(number);
			expect(open.renumbered).toBeUndefined();

			moveBy(by);

			expect(open.renumbered).toEqual(told);
			expect(loaded(renumbered(by)).renumbered).toEqual(told);
		});

		it('says nothing once the number is again what the user chose, or while it is not known', () => {
			const { open, page, moveBy } = answered(3);
			moveBy(1);
			moveBy(0);
			expect(open.renumbered).toBeUndefined();

			Object.assign(page, { latest: { ...second, number: 4 }, next: undefined });

			expect([open.renumbered, open.number]).toEqual([undefined, undefined]);
		});

		it('says nothing to who gave no answer, nor once another session is the latest', () => {
			expect(loaded(renumbered(1)).renumbered).toBeUndefined();
			const { open, page } = answered(3);

			Object.assign(page, { latest: session(4, '2026-12-25T00:00:00Z'), next: 5 });

			expect([open.renumbered, open.number]).toEqual([undefined, undefined]);
			expect(open.asks).toEqual({ latest: page.latest, next: 5 });
		});

		it('says it no more once the user knows it, on a page loaded later too, and ends no later', () => {
			const { open, page, moveBy } = answered(2);
			moveBy(1);
			vi.setSystemTime(ANSWERED.getTime() + HOUR);

			open.settleNumber();

			const afresh = loaded(renumbered(1));
			expect([open.number, open.renumbered]).toEqual([3, undefined]);
			expect([afresh.number, afresh.renumbered]).toEqual([3, undefined]);
			vi.setSystemTime(ANSWERED.getTime() + 20 * HOUR);
			Object.assign(page, { now: new Date() });
			expect([open.number, afresh.number]).toEqual([undefined, undefined]);
		});

		it('leaves what another tab answered since', () => {
			const { open, moveBy } = answered(2);
			moveBy(1);
			vi.setSystemTime(ANSWERED.getTime() + HOUR);
			loaded(renumbered(1)).answer(4);

			open.settleNumber();

			expect(open.renumbered).toBeUndefined();
			expect(loaded(renumbered(1)).number).toBe(4);
		});
	});

	it('asks a page loaded later again when the browser refuses storage, and nothing else fails', () => {
		const refused = () => {
			throw new DOMException('refused', 'SecurityError');
		};
		const page = loaded({}, refused);

		page.answer(2);
		page.refresh();

		expect(page.number).toBe(2);
		expect(loaded({}, refused).number).toBeUndefined();
	});
});
