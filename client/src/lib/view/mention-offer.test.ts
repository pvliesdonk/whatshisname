// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../../tests/support/campaign.ts';
import { createApi } from '#lib/api/client.ts';
import { TitleMatches, TYPING_PAUSE } from '#lib/title-matches.svelte.ts';
import { MentionOffer, type Key } from './mention-offer.svelte.ts';
import { MentionSearch } from './mention-search.svelte.ts';

/** The offer of a field in which nothing is a mention yet, and what is chosen from it. */
function offering(answer = serving(saltRoad())) {
	const asked: (string | null)[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: (request) => {
			asked.push(new URL(request.url).searchParams.get('typed'));
			return answer(request);
		}
	});
	const { lists, entities } = saltRoad();
	const search = new MentionSearch(new TitleMatches(api), () => ({
		campaign: 'salt-road',
		lists: lists.filter(({ archived }) => !archived),
		entities
	}));
	const chosen: unknown[] = [];
	const offer = new MentionOffer(search, ({ title }, query) => {
		chosen.push({ title, ...query });
	});
	/** A text with its caret where the `|` is. */
	const at = (marked: string) => {
		const caret = marked.indexOf('|');
		return [
			{ shown: marked.replaceAll('|', ''), mentions: [] },
			{ selectionStart: caret, selectionEnd: caret }
		] as const;
	};
	return {
		offer,
		asked,
		chosen,
		titles: () => offer.entities.map(({ title }) => title),
		type: (marked: string) => {
			offer.typed(...at(marked));
		},
		move: (marked: string) => {
			offer.moved(...at(marked));
		},
		/** Presses a key, and says whether the offer kept it from the field. */
		press: (key: string, more: Partial<Key> = {}) => {
			const preventDefault = vi.fn();
			offer.pressed({
				key,
				isComposing: false,
				shiftKey: false,
				ctrlKey: false,
				altKey: false,
				metaKey: false,
				...more,
				preventDefault
			});
			return preventDefault.mock.calls.length > 0;
		},
		pause: () => vi.advanceTimersByTimeAsync(TYPING_PAUSE)
	};
}

const CUP = 'The Bitter Cup';
const FERRYMAN = 'Find the ferryman';

describe('what is offered for an @', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('has nothing selected at first, so that Enter and Tab stay the field’s', () => {
		const { type, press, offer, chosen, titles } = offering();
		type('@|');

		expect(titles()).toEqual([CUP, FERRYMAN]);
		expect(offer.selected).toBeUndefined();
		expect([press('Enter'), press('Tab')]).toEqual([false, false]);
		expect(chosen).toEqual([]);
	});

	it.each([
		[['ArrowDown'], CUP],
		[['ArrowDown', 'ArrowDown'], FERRYMAN],
		[['ArrowDown', 'ArrowDown', 'ArrowDown'], CUP],
		[['ArrowUp'], FERRYMAN],
		[['ArrowDown', 'ArrowUp'], FERRYMAN],
		[['ArrowUp', 'ArrowUp'], CUP]
	])('is gone through by %j, past an end to the other', (keys, title) => {
		const { type, press, offer } = offering();
		type('@|');

		expect(keys.map((key) => press(key))).not.toContain(false);

		expect(offer.selected?.title).toBe(title);
	});

	it.each(['Enter', 'Tab'])(
		'gives the selected one on %s, for what was typed, and closes',
		async (key) => {
			const { type, press, chosen, titles, pause } = offering();
			type('Ask @fer|');
			await pause();
			press('ArrowDown');

			expect(press(key)).toBe(true);

			expect(chosen).toEqual([{ title: FERRYMAN, at: 4, typed: 'fer' }]);
			expect(titles()).toEqual([]);
		}
	);

	it('gives one that is tapped, without selecting it first', () => {
		const { type, offer, chosen } = offering();
		type('@|');

		const [first] = offer.entities;
		if (first) offer.choose(first);

		expect(chosen).toEqual([{ title: CUP, at: 0, typed: '' }]);
	});

	it.each([
		['with Shift', 'ArrowDown', { shiftKey: true }],
		['with Ctrl', 'ArrowDown', { ctrlKey: true }],
		['with Alt', 'ArrowDown', { altKey: true }],
		['with Command', 'ArrowDown', { metaKey: true }],
		['during a composition', 'Escape', { isComposing: true }],
		['that is a letter', 'a', {}]
	])('leaves a key %s to the field', (_, key, more) => {
		const { type, press, offer, titles } = offering();
		type('@|');

		expect(press(key, more)).toBe(false);

		expect(offer.selected).toBeUndefined();
		expect(titles()).toHaveLength(2);
	});

	it('takes no key while there is nothing to offer', () => {
		const { press } = offering();

		expect(['ArrowDown', 'Escape', 'Enter'].map((key) => press(key))).toEqual([
			false,
			false,
			false
		]);
	});

	it('has nothing selected any more once the user types on', async () => {
		const { type, press, offer, pause } = offering();
		type('@f|');
		await pause();
		press('ArrowDown');

		type('@fe|');

		expect(offer.selected).toBeUndefined();
	});

	it('keeps the selected one when the answer comes that has it too, and only then', async () => {
		const { type, press, offer, pause } = offering();
		type('@|');
		type('@f|');
		press('ArrowDown');
		expect(offer.selected?.title).toBe(CUP);
		await pause();
		expect(offer.selected).toBeUndefined();

		type('@fe|');
		press('ArrowDown');
		await pause();
		expect(offer.selected?.title).toBe(FERRYMAN);
	});

	it('stays closed by Esc while that @ is typed on, and asks nothing', async () => {
		const { type, move, press, titles, asked, pause } = offering();
		type('Ask @|');
		expect(press('Escape')).toBe(true);
		expect(titles()).toEqual([]);

		move('Ask @|');
		type('Ask @f|');
		await pause();

		expect(titles()).toEqual([]);
		expect(asked).toEqual([]);
		// It is the sheet's again.
		expect(press('Escape')).toBe(false);
	});

	it.each([
		['another @', 'Ask @f @|', undefined],
		['the same place, once the caret was elsewhere', 'Ask @|', 'Ask| @f']
	])('opens again for %s', (_, marked, elsewhere) => {
		const { type, move, press, titles } = offering();
		type('Ask @|');
		press('Escape');
		type('Ask @f|');

		if (elsewhere) move(elsewhere);
		type(marked);

		expect(titles()).toEqual([CUP, FERRYMAN]);
	});

	it('is empty again once it is stopped', () => {
		const { type, press, offer, titles } = offering();
		type('@|');
		press('ArrowDown');

		offer.stop();

		expect(titles()).toEqual([]);
		expect(offer.selected).toBeUndefined();
	});

	it.each([
		['the caret moved', 'move', 'Ask |@ferry', []],
		['another @ was typed', 'type', 'Ask @ferry @|', [CUP, FERRYMAN]],
		['it was closed', 'Escape', '', []]
	] as const)(
		'is neither opened nor filled by an answer that comes after %s',
		async (_, how, marked, now) => {
			const late = Promise.withResolvers<undefined>();
			const server = serving(saltRoad());
			const { type, move, press, titles, pause } = offering(async (request) => {
				await late.promise;
				return server(request);
			});
			type('Ask @|');
			type('Ask @ferry|');
			await pause();

			if (how === 'Escape') press(how);
			else (how === 'move' ? move : type)(marked);
			late.resolve(undefined);
			await vi.advanceTimersByTimeAsync(0);

			expect(titles()).toEqual(now);
		}
	);
});
