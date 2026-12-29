// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../../tests/support/campaign.ts';
import { createApi } from '#lib/api/client.ts';
import { TitleMatches, TYPING_PAUSE } from '#lib/title-matches.svelte.ts';
import { MentionOffer, type Key } from './mention-offer.svelte.ts';
import { MentionSearch } from './mention-search.svelte.ts';

/** The offer of a field in which nothing is a mention yet, and what is chosen from it. */
function offering(answer = serving(saltRoad()), { lists, entities } = saltRoad()) {
	const asked: (string | null)[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: (request) => {
			asked.push(new URL(request.url).searchParams.get('typed'));
			return answer(request);
		}
	});
	const inUse = lists.filter(({ archived }) => !archived);
	const search = new MentionSearch(new TitleMatches(api), () => ({
		campaign: 'salt-road',
		lists: inUse,
		entities
	}));
	const chosen: unknown[] = [];
	const offer = new MentionOffer(
		search,
		() => inUse,
		(mentioned, query) => {
			const { title } = mentioned;
			chosen.push({ title, ...('list' in mentioned && { list: mentioned.list }), ...query });
		}
	);
	/** The title of the entity that is selected, or the name of the list. */
	const selected = () => {
		const option = offer.selected;
		return option && ('title' in option ? option.title : option.name);
	};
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
		selected,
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
		const { type, press, selected } = offering();
		type('@|');

		expect(keys.map((key) => press(key))).not.toContain(false);

		expect(selected()).toBe(title);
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

	it.each([
		['an entity', 'ArrowDown', FERRYMAN],
		['a list', 'ArrowUp', 'Places']
	])('has %s selected no more once the user types on', async (_, key, name) => {
		const { type, press, offer, selected, pause } = offering();
		type('@f|');
		await pause();
		press(key);
		expect(selected()).toBe(name);

		type('@fe|');

		expect(selected()).toBeUndefined();
		expect(offer.attributes['aria-activedescendant']).toBeUndefined();
		expect(press('Enter')).toBe(false);
	});

	it('keeps the selected one when the answer comes that has it too, and only then', async () => {
		const { type, press, selected, pause } = offering();
		type('@|');
		type('@f|');
		press('ArrowDown');
		expect(selected()).toBe(CUP);
		await pause();
		expect(selected()).toBeUndefined();

		type('@fe|');
		press('ArrowDown');
		await pause();
		expect(selected()).toBe(FERRYMAN);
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

	it('counts what there is to choose from, entities, lists to make one in, or both', async () => {
		const { type, offer, pause } = offering();
		const names = () => offer.lists.map(({ name }) => name);
		expect([offer.size, names()]).toEqual([0, []]);

		type('@|');
		expect([offer.size, names()]).toEqual([2, []]);

		type('@fer|');
		await pause();
		expect([offer.size, names()]).toEqual([3, ['Quests', 'Places']]);

		type('@ferx|');
		await pause();
		expect([offer.size, names()]).toEqual([2, ['Quests', 'Places']]);

		offer.stop();
		expect([offer.size, names()]).toEqual([0, []]);
	});

	it('offers to make nothing in a campaign without a list in use', async () => {
		const { type, offer, pause } = offering(undefined, { ...saltRoad(), lists: [] });

		type('@ferx|');
		await pause();

		expect([offer.size, offer.lists]).toEqual([0, []]);
	});

	it.each([
		[['ArrowDown', 'ArrowDown'], 'Quests'],
		[['ArrowDown', 'ArrowDown', 'ArrowDown'], 'Places'],
		[['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'], FERRYMAN],
		[['ArrowUp'], 'Places'],
		[['ArrowUp', 'ArrowUp', 'ArrowUp'], FERRYMAN]
	])('is gone through by %j from the entities into the lists, and round', async (keys, name) => {
		const { type, press, selected, pause } = offering();
		type('@fer|');
		await pause();
		expect(selected()).toBeUndefined();

		for (const key of keys) press(key);

		expect(selected()).toBe(name);
	});

	it.each(['Enter', 'Tab'])(
		'gives on %s what is typed now, for the list that is selected, and closes',
		async (key) => {
			const { type, press, offer, chosen, pause } = offering();
			type('Ask @the  da|');
			await pause();
			type('Ask @the  dam |');
			press('ArrowUp');

			expect(press(key)).toBe(true);

			expect(chosen).toEqual([{ title: 'the dam', list: 'places', at: 4, typed: 'the  dam ' }]);
			expect(offer.size).toBe(0);
		}
	);

	it('breaks the line on Enter after more words, though an arrow key went into the lists before them', async () => {
		const { type, press, selected, chosen, pause } = offering();
		type('Met @them|');
		await pause();
		press('ArrowUp');
		expect(selected()).toBe('Places');

		type('Met @them and left|');
		await pause();

		expect(selected()).toBeUndefined();
		expect(press('Enter')).toBe(false);
		expect(chosen).toEqual([]);
	});

	it('has no list any more from the seventh word on, and Enter breaks the line again', async () => {
		const { type, press, offer, chosen, pause } = offering();
		type('Met @them on the road to town|');
		await pause();
		press('ArrowUp');
		const [held] = offer.lists;

		type('Met @them on the road to town a|');

		expect([offer.size, offer.lists]).toEqual([0, []]);
		expect(press('Enter')).toBe(false);
		// As by a tap that began before the list went.
		if (held) offer.choose(held);
		expect(chosen).toEqual([]);
	});

	it('still offers an entity whose title has more words, and the arrows go to that alone', async () => {
		const title = 'The mill on the road to Old Town';
		const read = saltRoad();
		const entities = read.entities.map((each) => (each.title === CUP ? { ...each, title } : each));
		const { type, press, offer, titles, selected, chosen, pause } = offering(
			serving({ ...read, entities }),
			{ ...read, entities }
		);
		type('@the mill on the road to|');
		await pause();
		expect([titles(), offer.lists.length]).toEqual([[title], 2]);
		press('ArrowUp');
		expect(selected()).toBe('Places');

		type('@the mill on the road to old|');
		await pause();

		expect([titles(), offer.lists.length, offer.size]).toEqual([[title], 0, 1]);
		expect(selected()).toBeUndefined();
		expect(press('Enter')).toBe(false);
		press('ArrowUp');
		press('Enter');
		expect(chosen).toEqual([{ title, at: 0, typed: 'the mill on the road to old' }]);
	});

	it.each([
		['brings an entity', '@ferx|', '@fer|', [FERRYMAN]],
		['takes the entity away', '@fer|', '@ferx|', []]
	])('keeps a list selected when an answer comes that %s', async (_, before, now, matching) => {
		const { type, press, selected, titles, pause } = offering();
		type(before);
		await pause();
		type(now);
		press('ArrowUp');
		press('ArrowUp');
		expect(selected()).toBe('Quests');

		await pause();

		expect([titles(), selected()]).toEqual([matching, 'Quests']);
	});
});
