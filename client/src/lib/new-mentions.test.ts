// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { entry } from '../../tests/support/campaign.ts';
import type { Entity } from './api/client.ts';
import {
	asSent,
	isNewMentionOf,
	madeAmong,
	madeBy,
	makesEntities,
	newMention,
	madeIn,
	unlinkedIn,
	withMade
} from './new-mentions.ts';

const mill = newMention('places', 'Old Mill');
const quest = newMention('quests', 'Old Mill');

const entity = (id: string, title: string, list_id = 'places'): Entity => ({
	id,
	title,
	list_id,
	summary: '',
	parent_id: null,
	latest_session_number: null
});
/** An entry with these words, which mention these entities. */
const saying = (text: string, ...titles: [id: string, title: string][]) => ({
	...entry(3, text),
	mentioned_entities: titles.map(([id, title]) => ({ id, title }))
});

describe('a text with entities to make', { tags: ['small'] }, () => {
	it('is sent with each of them once, mentioned by a key wherever it was', () => {
		expect(asSent(`At ${mill}: ${quest}, ${mill}.`)).toEqual({
			text: 'At @[new:1]: @[new:2], @[new:1].',
			new_entities: [
				{ key: '1', list_id: 'places', title: 'Old Mill' },
				{ key: '2', list_id: 'quests', title: 'Old Mill' }
			]
		});
	});

	it('is sent without new entities, not with none, when it has no such mention', () => {
		expect(asSent('At @[e:mill].')).toEqual({ text: 'At @[e:mill].' });
	});

	it('takes no key that is typed in it by hand', () => {
		expect(asSent(`@[new:1] ${mill}`)).toMatchObject({
			text: '@[new:1] @[new:2]',
			new_entities: [{ key: '2' }]
		});
	});

	it('mentions one that is made by its id, and makes nothing', () => {
		const text = withMade(`At ${mill}.`, new Map([[mill, 'mill-1']]));

		expect(makesEntities(text)).toBe(false);
		expect(asSent(text)).toEqual({ text: 'At @[e:mill-1].' });
	});

	it.each([
		['is cut off in a character', '@[new:places](Caf%C3)'],
		['has a sign that stands for nothing', '@[new:places](50%)'],
		['is cut off at its end', '@[new:places](Old%20Mill'],
		['has no title', '@[new:places]()'],
		['has a blank title', '@[new:places](%20)'],
		['has no list', '@[new:](Mill)']
	])('is plain text where a token %s', (_, text) => {
		expect(asSent(text)).toEqual({ text });
		expect(withMade(text, new Map([[mill, 'mill-1']]))).toBe(text);
	});
});

describe('a token', { tags: ['small'] }, () => {
	it.each([
		['other capitals', 'Old Mill', 'oLD mILL'],
		['a letter whose capitals are two', 'Straße', 'STRASSE'],
		['the one capital of that letter', 'Straße', 'STRAẞE'],
		['a dotless i, which has the capital of an i', 'kız', 'kiz'],
		['an accent that is a character of its own', 'Éowyn', 'e\u0301OWYN'],
		['a name cut off in a character', 'Mill \ud800', 'mill \ud800']
	])('stands for a name chosen again with %s', (_, title, again) => {
		expect(isNewMentionOf(newMention('places', title), 'places', again)).toBe(true);
	});

	it.each([
		['another list', mill, 'quests', 'Old Mill'],
		['a longer name', mill, 'places', 'Old Mills'],
		['a name without its accent', newMention('places', 'Éowyn'), 'places', 'Eowyn'],
		['an entity that was there', '@[e:places]', 'places', 'Old Mill']
	])('does not stand for %s', (_, token, list, title) => {
		expect(isNewMentionOf(token, list, title)).toBe(false);
	});

	it('stands for the name also once its entity is made', () => {
		const made = withMade(mill, new Map([[mill, 'mill-1']]));

		expect(isNewMentionOf(made, 'places', 'old mill')).toBe(true);
	});
});

describe('any title', { tags: ['small'] }, () => {
	const unit = fc.oneof(
		fc.constantFrom(...Array.from('()[]:%@"\'“”« \u00a0\t\n\\/&+😀שع\u202e\0\ud800')),
		fc.string({ unit: 'binary', minLength: 1, maxLength: 1 })
	);
	const title = fc.string({ unit, minLength: 1, maxLength: 12 }).filter((it) => it.trim() !== '');
	const around = fc.string({ unit: fc.constantFrom('@', '[', 'new:1', ']', '(', ')', 'a', '\n') });

	it('comes to the server as it is, with the text around it, and no token does', async () => {
		await fc.assert(
			fc.property(title, around, around, (each, before, behind) => {
				const { text, new_entities } = asSent(before + newMention('places', each) + behind);

				const [made, ...more] = new_entities ?? [];
				expect([made?.title, made?.list_id, more]).toEqual([each.toWellFormed(), 'places', []]);
				expect(text).toBe(`${before}@[new:${made?.key ?? ''}]${behind}`);
			})
		);
	});

	it('is known again in the entry it was saved in', async () => {
		await fc.assert(
			fc.property(title, around, (each, before) => {
				const token = newMention('places', each);
				const saved = saying(`${before}@[e:x].`, ['x', each.toWellFormed()]);

				expect(madeBy(`${before}${token}.`, [saved])).toEqual(new Map([[token, 'x']]));
			})
		);
	});
});

describe('what a text made', { tags: ['small'] }, () => {
	it('is read from the entry it was added to, among what others wrote', () => {
		const journal = [
			saying('Quiet.'),
			saying('Dark.\n\nAt @[e:a]: @[e:b], @[e:a].\n\nShut.', ['a', 'Old Mill'], ['b', 'Old Mill'])
		];

		expect(madeBy(`At ${mill}: ${quest}, ${mill}.`, journal)).toEqual(
			new Map([
				[mill, 'a'],
				[quest, 'b']
			])
		);
	});

	it.each([
		['an entity of another title is mentioned', saying('At @[e:a].', ['a', 'New Mill'])],
		['its words are changed', saying('Near @[e:a].', ['a', 'Old Mill'])],
		['more was typed right behind it', saying('At @[e:a]. Dark.', ['a', 'Old Mill'])],
		['a plain word stands for the mention', saying('At Old Mill.')]
	])('is not known where %s', (_, found) => {
		expect(madeBy(`At ${mill}.`, [found])).toBeUndefined();
	});

	it('is not known of one mention that is two entities there', () => {
		const found = saying('@[e:a] @[e:b]', ['a', 'Old Mill'], ['b', 'Old Mill']);

		expect(madeBy(`${mill} ${mill}`, [found])).toBeUndefined();
	});

	it('has one that was made before by its id', () => {
		const made = withMade(`At ${mill}.`, new Map([[mill, 'a']]));

		expect(madeBy(made, [saying('At @[e:a].', ['a', 'Old Mill'])])).toEqual(new Map());
		expect(madeBy(made, [saying('At @[e:b].', ['b', 'Old Mill'])])).toBeUndefined();
	});

	it('is left open where the same words are about two entities of the title', () => {
		const twice = saying('At @[e:a].\n\nAt @[e:b].', ['a', 'Old Mill'], ['b', 'Old Mill']);

		expect(madeBy(`At ${mill}.`, [twice])).toEqual(new Map([[mill, undefined]]));
	});

	it('is the entity of its title in its list, where no journal has the text', () => {
		const entities = [
			entity('a', 'Old Mill'),
			entity('b', 'Old Mill', 'quests'),
			entity('c', 'Old Mill', 'quests'),
			entity('d', 'Old mill', 'people')
		];
		const lost = newMention('people', 'Old Mill');

		expect(madeAmong([`${mill} ${quest}`, lost], entities)).toEqual(
			new Map([
				[mill, 'a'],
				[quest, undefined]
			])
		);
	});
});

describe('a text of which entities are made', { tags: ['small'] }, () => {
	const text = `At ${mill}, ${quest}, ${mill}.`;

	it('has the id of each that is known, and the others as they were', () => {
		const now = withMade(text, new Map([[mill, 'a']]));

		expect(asSent(now)).toEqual({
			text: 'At @[e:a], @[new:1], @[e:a].',
			new_entities: [{ key: '1', list_id: 'quests', title: 'Old Mill' }]
		});
		expect(unlinkedIn(text, new Map([[mill, 'a']]))).toEqual([]);
	});

	it('has the id also of one that was typed again in other capitals since', () => {
		const again = newMention('places', 'old mill');

		const made = new Map([[mill, 'a']]);

		expect(asSent(withMade(`At ${again}.`, made))).toEqual({ text: 'At @[e:a].' });
		// The very same text, so that the page does not take them for two.
		expect(withMade(again, made)).toBe(withMade(mill, made));
		expect(withMade(`At ${again}.`, madeIn(mill))).toBe('At @old mill.');
		expect(unlinkedIn(again, madeIn(mill))).toEqual(['old mill']);
		expect(withMade(newMention('quests', 'old mill'), madeIn(mill))).toBe(
			newMention('quests', 'old mill')
		);
	});

	it('has the id of the one in the same capitals, where a text made two', () => {
		const other = newMention('places', 'old mill');
		const made = new Map([
			[mill, 'a'],
			[other, 'b']
		]);

		expect(asSent(withMade(`${other} ${mill}`, made))).toEqual({ text: '@[e:b] @[e:a]' });
	});

	it('has the plain letters of one that nothing tells from another, and names it once', () => {
		expect(withMade(text, madeIn(text))).toBe('At @Old Mill, @Old Mill, @Old Mill.');
		expect(unlinkedIn(text, madeIn(text))).toEqual(['Old Mill']);
	});
});
