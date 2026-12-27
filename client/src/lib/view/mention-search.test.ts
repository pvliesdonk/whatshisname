// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../../tests/support/campaign.ts';
import { createApi } from '#lib/api/client.ts';
import { TitleMatches, TYPING_PAUSE } from '#lib/title-matches.svelte.ts';
import { MentionSearch, queryAt, type KnownCampaign } from './mention-search.svelte.ts';
import { typedText } from './typed-mentions.ts';

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'Old Mill' };
const toMill = `@[e:${MILL.id}]`;

/** A field with this stored text, its caret where the `|` is, or its letters between two of them selected. */
function fieldWith(marked: string) {
	const [before = '', selected = '', after] = typedText(marked, [MILL]).shown.split('|');
	const selectionStart = before.length;
	return {
		text: typedText(marked.replaceAll('|', ''), [MILL]),
		selected: {
			selectionStart,
			selectionEnd: after === undefined ? selectionStart : selectionStart + selected.length
		}
	};
}

describe('what is typed after an @', { tags: ['small'] }, () => {
	const typedIn = (marked: string) => {
		const { text, selected } = fieldWith(marked);
		return queryAt(text, selected);
	};

	it.each([
		['at the start of the text', '@|', 0, ''],
		['after a blank, up to the caret', 'Ask @old mi|ll', 4, 'old mi'],
		['after a line break', 'Ask\n@old|', 4, 'old'],
		['after an opening bracket', 'Ask (@old|', 5, 'old'],
		['after an opening quotation mark', 'Ask “@old|', 5, 'old'],
		['after a straight quotation mark', 'Ask "@old|', 5, 'old'],
		['with blanks, an apostrophe and a hyphen', "@miller's half-elf |", 0, "miller's half-elf "],
		['with an e-mail address in it', '@old a@b|', 0, 'old a@b'],
		['the nearest of two', '@old @mi|', 5, 'mi'],
		['behind a mention', `${toMill} @old|`, 10, 'old'],
		['before a mention', `@old|${toMill}`, 0, 'old']
	])('is found %s', (_, marked, at, typed) => {
		expect(typedIn(marked)).toEqual({ at, typed });
	});

	it.each([
		['without an @', 'old|'],
		['of an e-mail address', 'joost@example|'],
		['before the @', 'Ask |@old'],
		['after a line break', '@old\n|'],
		...Array.from('.,;:!?)]}"”“»', (sign) => [`after a ${sign}`, `@old${sign} mill|`]),
		['when a blank comes right after the @', '@ the mill|'],
		['while letters are selected', '@ol|d mi|ll'],
		['in a mention', `Ask ${toMill.replace('@', '@|')}`],
		['right behind a mention', `Ask ${toMill}|`],
		['further behind a mention', `Ask ${toMill} said|`],
		['past a mention', `@old ${toMill} said|`]
	])('is nothing %s', (_, marked) => {
		expect(typedIn(marked)).toBeUndefined();
	});
});

/** A search on the campaign, the texts the server was asked for, and a field to type in. */
function searching(answer = serving(saltRoad())) {
	const asked: (string | null)[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: (request) => {
			asked.push(new URL(request.url).searchParams.get('typed'));
			return answer(request);
		}
	});
	const { lists, entities } = saltRoad();
	const known: { now: KnownCampaign | undefined } = {
		now: { campaign: 'salt-road', lists: lists.filter(({ archived }) => !archived), entities }
	};
	const search = new MentionSearch(new TitleMatches(api), () => known.now);
	return {
		search,
		asked,
		known,
		titles: () => search.entities.map(({ title }) => title),
		type: (marked: string) => {
			const { text, selected } = fieldWith(marked);
			search.typed(text, selected);
		},
		move: (marked: string) => {
			const { text, selected } = fieldWith(marked);
			search.moved(text, selected);
		},
		pause: () => vi.advanceTimersByTimeAsync(TYPING_PAUSE)
	};
}

describe('the entities an @ can mean', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('are the campaign’s own for a bare @, at most 20, and none in an archived list', async () => {
		const { type, titles, asked, known, pause } = searching();
		type('@|');
		expect(titles()).toEqual(['The Bitter Cup', 'Find the ferryman']);

		const read = saltRoad().entities;
		const many = Array.from({ length: 10 }, () => read).flat();
		if (known.now) known.now = { ...known.now, entities: [...many, ...many] };
		type('Ask @|');
		expect(titles()).toHaveLength(20);
		expect(titles()).not.toContain('The well sings');

		await pause();
		expect(asked).toEqual([]);
	});

	it('are the server’s from one letter on, and those of the bare @ until it answers', async () => {
		const { type, titles, asked, pause } = searching();
		type('@|');

		type('@f|');
		expect(titles()).toEqual(['The Bitter Cup', 'Find the ferryman']);

		await pause();
		expect(asked).toEqual(['f']);
		expect(titles()).toEqual(['Find the ferryman']);
	});

	it('leave out one that matches in an archived list', async () => {
		const { type, titles, asked, pause } = searching();
		type('@well|');

		await pause();

		expect(asked).toEqual(['well']);
		expect(titles()).toEqual([]);
	});

	it.each([
		['is moved away', 'move', 'Ask |@ferry'],
		['is moved within what was typed', 'move', 'Ask @fer|ry'],
		['selects a letter', 'move', 'Ask @ferr|y|'],
		['types a full stop', 'type', 'Ask @ferry.|'],
		['types another @', 'type', 'Ask @ferry @c|']
	] as const)('are not those of an answer that comes after the user %s', async (_, how, marked) => {
		const late = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		const { type, titles, pause, ...rest } = searching(async (request) => {
			if (request.url.includes('ferry')) await late.promise;
			return server(request);
		});
		type('Ask @ferry|');
		await pause();

		(how === 'move' ? rest.move : type)(marked);
		late.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);

		expect(titles()).toEqual([]);
	});

	it('go when another @ is typed, before anything matches that', async () => {
		const { type, titles, pause } = searching();
		type('@ferry|');
		await pause();
		expect(titles()).toEqual(['Find the ferryman']);

		type('@ferry @c|');

		expect(titles()).toEqual([]);
	});

	it('stay while the caret is where the input left it', async () => {
		const { type, move, titles, search, pause } = searching();
		type('@ferry|');
		move('@ferry|');

		await pause();

		expect(search.query).toEqual({ at: 0, typed: 'ferry' });
		expect(titles()).toEqual(['Find the ferryman']);
	});

	it('are not looked for when the caret comes to an @ that was there', async () => {
		const { move, search, asked, pause } = searching();

		move('Ask @ferry|');
		await pause();

		expect(search.query).toBeUndefined();
		expect(asked).toEqual([]);
	});

	it('are not asked for again as a sentence goes on from what nothing matched, until that is changed', async () => {
		const { type, asked, titles, pause } = searching();
		for (const marked of ['@bob|', '@bob |', '@bob s|', '@bob said|', '@bob|']) {
			type(marked);
			await pause();
		}
		expect(asked).toEqual(['bob']);

		type('@bo|');
		await pause();
		expect(asked).toEqual(['bob', 'bo']);

		type('@bi|');
		await pause();
		expect(asked).toEqual(['bob', 'bo', 'bi']);
		expect(titles()).toEqual(['The Bitter Cup']);
	});

	it('are none at once for a text that goes on from one nothing matched, whatever was asked in between', async () => {
		const { type, asked, titles, pause } = searching();
		type('@bitx|');
		await pause();
		type('@bit|');
		await pause();
		expect(titles()).toEqual(['The Bitter Cup']);

		type('@bi|');
		type('@bitxy|');
		expect(titles()).toEqual([]);

		await pause();
		expect(asked).toEqual(['bitx', 'bit']);
	});

	it('are asked for again for another @, also with the same text', async () => {
		const { type, asked, pause } = searching();
		type('@bob|');
		await pause();

		type('@bob @bob|');
		await pause();

		expect(asked).toEqual(['bob', 'bob']);
	});

	it.each([
		['a bracket', '('],
		['an ʻokina, which the server reads as an apostrophe', 'ʻ']
	])('are asked for once a letter follows %s that nothing matched', async (_, sign) => {
		const { type, asked, pause } = searching();
		type(`@${sign}|`);
		await pause();

		type(`@${sign}bitter|`);
		await pause();

		expect(asked).toEqual([sign, `${sign}bitter`]);
	});

	it('are asked for again after a request that failed', async () => {
		const server = serving(saltRoad());
		const { type, titles, pause } = searching((request) =>
			request.url.endsWith('=fer')
				? Promise.reject(new TypeError('connection lost'))
				: server(request)
		);
		type('@fer|');
		await pause();
		expect(titles()).toEqual([]);

		type('@ferr|');
		await pause();

		expect(titles()).toEqual(['Find the ferryman']);
	});

	it('are asked for as a word is composed, of what stands there once typing pauses', async () => {
		const { type, asked, pause } = searching();
		// No letter is taken away between these: each takes the place of the one before.
		type('@k|');
		await pause();
		type('@か|');
		type('@かn|');
		type('@かな|');
		await pause();

		expect(asked).toEqual(['k', 'かな']);
	});

	it('are not asked for again by an input that changes nothing, as one that ends a composition', async () => {
		const { type, asked, titles, pause } = searching();
		type('@ferry|');
		await pause();

		type('@ferry|');
		await pause();

		expect(asked).toEqual(['ferry']);
		expect(titles()).toEqual(['Find the ferryman']);
	});

	it('are none while the page knows no campaign', async () => {
		const { type, titles, asked, known, search, pause } = searching();
		type('@ferry|');
		known.now = undefined;
		type('@ferry m|');
		await pause();

		expect(search.query).toBeUndefined();
		expect(titles()).toEqual([]);
		expect(asked).toEqual([]);
	});
});
