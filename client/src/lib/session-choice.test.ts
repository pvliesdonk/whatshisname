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

/** Where an answer was kept until 30 December 2026, when it named no campaign. */
const KEY_OF_BEFORE = 'whatshisname.session-answer';
/** What Zoë's page knows of another campaign, which asks too. */
const lowTide: Partial<Known> = {
	campaign: 'low-tide',
	latest: { ...session(7, '2026-12-24T15:30:00Z'), id: 'low-tide-7' },
	next: 8
};

/** Has the phone keep an answer for session 2 or the next one as it did before, for `hours` more. */
function keepAsBefore(number: number, hours = 20): void {
	const until = Date.now() + hours * HOUR;
	const answer = { user: 'user-zoe', latest: 'session-2', number, until };
	sessionStorage.setItem(KEY_OF_BEFORE, JSON.stringify(answer));
}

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

	it('keeps ids, a number and a moment', () => {
		loaded().answer(2);

		expect(sessionStorage).toHaveLength(1);
		expect(keptAnswer()).toEqual([
			'whatshisname.salt-road.session-answer',
			{
				user: 'user-zoe',
				latest: 'session-2',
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

	it('asks again after an answer that is neither of the two sessions', () => {
		loaded().answer(2);
		const [key, answer] = keptAnswer();
		sessionStorage.setItem(key, JSON.stringify({ ...answer, number: 7 }));
		const page = loaded();

		expect(page.number).toBeUndefined();
		page.refresh();
		expect(sessionStorage).toHaveLength(0);
	});

	it('holds only for the latest session while the next one is not known', () => {
		const unknown = { next: undefined };
		loaded().answer(2);
		expect(loaded(unknown).number).toBe(2);
		const [key, answer] = keptAnswer();
		sessionStorage.setItem(key, JSON.stringify({ ...answer, number: 7 }));

		expect(loaded(unknown).number).toBeUndefined();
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

	describe('with an answer from before, which names no campaign', () => {
		it('counts it where it names the latest session, and leaves it in another campaign', () => {
			keepAsBefore(3);

			const other = loaded(lowTide);
			expect(other.number).toBeUndefined();
			other.refresh();
			other.answer(7);
			const page = loaded();

			expect(page.number).toBe(3);
			page.refresh();
			expect(page.number).toBe(3);
		});

		it('removes it anywhere once its moment has come', () => {
			keepAsBefore(3, 1);
			vi.setSystemTime(ANSWERED.getTime() + HOUR);

			loaded(lowTide).refresh();

			expect(sessionStorage).toHaveLength(0);
		});

		it.each([
			['the one of before', 20, 3],
			['the one that names its campaign', 18, 2]
		])('goes by the one that was given last: %s', (_, hours, number) => {
			vi.setSystemTime(ANSWERED.getTime() - HOUR);
			loaded().answer(2);
			vi.setSystemTime(ANSWERED);
			keepAsBefore(3, hours);
			const page = loaded();

			expect(page.number).toBe(number);
			page.refresh();
			expect(page.number).toBe(number);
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
