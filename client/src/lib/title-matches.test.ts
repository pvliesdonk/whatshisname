// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../tests/support/campaign.ts';
import { createApi } from './api/client.ts';
import { LONGEST_TYPED, TitleMatches, TYPING_PAUSE } from './title-matches.svelte.ts';

/** What `answer` gives a request, and the texts the server was asked for. */
function matchesFrom(answer: (request: Request) => Promise<Response>) {
	const asked: (string | null)[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: (request) => {
			asked.push(new URL(request.url).searchParams.get('typed'));
			return answer(request);
		}
	});
	const matches = new TitleMatches(api);
	return { matches, asked, titles: () => matches.entities.map(({ title }) => title) };
}

describe('the titles that match what is typed', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('are asked for once typing pauses, of the text typed by then', async () => {
		const { matches, asked, titles } = matchesFrom(serving(saltRoad()));

		matches.ask('salt-road', 'fer');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE - 1);
		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE - 1);
		expect(asked).toEqual([]);

		await vi.advanceTimersByTimeAsync(1);
		expect(asked).toEqual(['ferry']);
		expect(titles()).toEqual(['Find the ferryman']);
	});

	it.each([
		['a blank text', '  '],
		['a text longer than the server takes', 'a'.repeat(LONGEST_TYPED + 1)]
	])('are none at once for %s, which is not asked for', async (_, typed) => {
		const { matches, asked, titles } = matchesFrom(serving(saltRoad()));
		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);

		matches.ask('salt-road', typed);

		expect(titles()).toEqual([]);
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(asked).toEqual(['ferry']);
	});

	it.each([
		['letters', 'a'],
		['characters that take two units of a string each', '😀']
	])('are asked for up to the longest text the server takes, in %s', async (_, character) => {
		const { matches, asked } = matchesFrom(serving(saltRoad()));

		matches.ask('salt-road', character.repeat(LONGEST_TYPED));
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);

		expect(asked).toHaveLength(1);
	});

	it('stay until the answer to a newer text is there', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		const { matches, titles } = matchesFrom(async (request) => {
			if (request.url.includes('cup')) await answer.promise;
			return server(request);
		});
		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);

		matches.ask('salt-road', 'cup');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(titles()).toEqual(['Find the ferryman']);

		answer.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);
		expect(titles()).toEqual(['The Bitter Cup']);
	});

	it.each([
		['a newer one', 'cup', ['The Bitter Cup']],
		['an emptied one', '', []]
	])('are not those of an earlier text whose answer comes after %s', async (_, typed, expected) => {
		const late = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		const { matches, titles } = matchesFrom(async (request) => {
			if (request.url.includes('ferry')) await late.promise;
			return server(request);
		});
		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		matches.ask('salt-road', typed);
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);

		late.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);

		expect(titles()).toEqual(expected);
	});

	it('are none when the server gives no usable answer, and are asked for again after it', async () => {
		const server = serving(saltRoad());
		const { matches, titles } = matchesFrom((request) =>
			request.url.includes('cup')
				? Promise.reject(new TypeError('connection lost'))
				: server(request)
		);
		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);

		matches.ask('salt-road', 'cup');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(titles()).toEqual([]);

		matches.ask('salt-road', 'ferry');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(titles()).toEqual(['Find the ferryman']);
	});

	it('say which text the server found nothing for, and not after a request that failed', async () => {
		const server = serving(saltRoad());
		const { matches } = matchesFrom((request) =>
			request.url.includes('cup')
				? Promise.reject(new TypeError('connection lost'))
				: server(request)
		);
		for (const typed of ['cup', 'ferry']) {
			matches.ask('salt-road', typed);
			await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
			expect(matches.unmatched).toBeUndefined();
		}

		matches.ask('salt-road', 'xyz');
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(matches.unmatched).toBe('xyz');

		matches.stop();
		expect(matches.unmatched).toBeUndefined();
	});

	it('say whether the server answers, from its first answer until it is stopped or a request fails', async () => {
		const server = serving(saltRoad());
		const { matches } = matchesFrom((request) =>
			request.url.includes('cup')
				? Promise.reject(new TypeError('connection lost'))
				: server(request)
		);
		for (const [typed, before, after] of [
			['ferry', false, true],
			['xyz', true, true],
			['cup', true, false],
			['bitter', false, true]
		] as const) {
			matches.ask('salt-road', typed);
			expect(matches.answered).toBe(before);
			await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
			expect(matches.answered).toBe(after);
		}

		matches.show([]);
		expect(matches.answered).toBe(true);
		matches.stop();
		expect(matches.answered).toBe(false);
	});

	it('are what is given to show, until the answer to what is asked next', async () => {
		const { matches, asked, titles } = matchesFrom(serving(saltRoad()));
		matches.ask('salt-road', 'cup');

		matches.show(saltRoad().entities.slice(1, 2));
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(asked).toEqual([]);
		matches.ask('salt-road', 'ferry');
		expect(titles()).toEqual(['The well sings']);

		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(titles()).toEqual(['Find the ferryman']);
	});
});
