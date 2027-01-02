// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { newMention, withMade } from '#lib/new-mentions.ts';
import { entry } from '../../../tests/support/campaign.ts';
import { entryView, paragraphs, partsAmong } from './entry.ts';

const mention = { mention: { id: 'brackwater', title: 'Brackwater' } };

describe("an entry of the API's", { tags: ['small'] }, () => {
	it('is shown with its session, its writers in their order and its text as typed', () => {
		expect(entryView(entry(3, 'One line\n  and *the next*.', ['Zoë', 'Joost']))).toEqual({
			session: 3,
			writtenBy: ['Zoë', 'Joost'],
			parts: [{ text: 'One line\n  and *the next*.' }]
		});
	});

	it('names each writer without a member as such, so that nobody is left out', () => {
		expect(entryView(entry(3, 'Gone.', [null, 'Joost', null])).writtenBy).toEqual([
			m.entry_writer_without_member(),
			'Joost',
			m.entry_writer_without_member()
		]);
	});

	it('names a user once who wrote it as two members of one name', () => {
		const written_by = [
			{ user_id: 'anna', name: 'Anna' },
			{ user_id: 'joost', name: 'Joost' },
			{ user_id: 'anna', name: 'Anna' },
			{ user_id: 'anna', name: 'Annie' }
		];

		expect(entryView({ ...entry(3, 'Gone.'), written_by }).writtenBy).toEqual([
			'Anna',
			'Joost',
			'Annie'
		]);
	});

	it('names two users of one name both', () => {
		expect(entryView(entry(3, 'Gone.', ['Anna', 'Anna'])).writtenBy).toEqual(['Anna', 'Anna']);
	});

	it('is shown without the blanks at the ends of its text, which would be empty lines', () => {
		expect(entryView(entry(3, '\n \nGone.\n')).parts).toEqual([{ text: 'Gone.' }]);
	});
});

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'The <b>Old</b> Mill' };
const FERRY = { id: '019b2a00-0000-7000-8000-0000000000ef', title: 'The ferry' };
const mill = { mention: MILL };
const ferry = { mention: FERRY };
const toMill = `@[e:${MILL.id}]`;
const toFerry = `@[e:${FERRY.id}]`;

describe("the mentions in an entry's text", { tags: ['small'] }, () => {
	/** The parts of a text that mentions the mill and the ferry, as far as the server says so. */
	const partsOf = (text: string) =>
		entryView({ ...entry(3, text), mentioned_entities: [MILL, FERRY] }).parts;

	it.each([
		[
			'with the text around them as typed',
			`  Two  spaces\n\t${toMill} <i>and</i>\n\n ${toFerry}, *there*. `,
			[
				{ text: 'Two  spaces\n\t' },
				mill,
				{ text: ' <i>and</i>\n\n ' },
				ferry,
				{ text: ', *there*.' }
			]
		],
		['with nothing around them', `${toMill}${toFerry}`, [mill, ferry]],
		[
			'each time the same entity is mentioned',
			`${toMill} or ${toMill}`,
			[mill, { text: ' or ' }, mill]
		],
		[
			'after what looks like the start of one',
			`@[e:${toMill}]`,
			[{ text: '@[e:' }, mill, { text: ']' }]
		]
	])('are parts of their own, %s', (_, text, parts) => {
		expect(partsOf(text)).toEqual(parts);
	});

	it.each([
		['of an entity that the server does not name', '@[e:019b2a00-0000-7000-8000-000000000000]'],
		['of an entity that was still to be made', '@[new:the-mill]'],
		['of one with all there is to know of it', newMention('places', 'The Dam')],
		['with its identifier in capitals', toMill.toUpperCase().replace('@[E:', '@[e:')],
		['that is not closed', `@[e:${MILL.id}`]
	])('are not what looks like one %s, which stays as text beside them', (_, unknown) => {
		expect(partsOf(`Ask ${unknown} at ${toMill}`)).toEqual([{ text: `Ask ${unknown} at ` }, mill]);
	});
});

describe('the mentions in a text that comes without titles', { tags: ['small'] }, () => {
	it('have the titles of the entities that were read, with the text around them as it stands', () => {
		expect(partsAmong(` <i>Ask</i>\n\nat ${toMill} \n`, [FERRY, MILL])).toEqual([
			{ text: ' <i>Ask</i>\n\nat ' },
			mill,
			{ text: ' \n' }
		]);
	});

	it('name an entity that was not read in general words', () => {
		expect(partsAmong(`${toFerry} near ${toMill}`, [MILL])).toEqual([
			{ mention: { id: FERRY.id, title: m.mention_not_read() } },
			{ text: ' near ' },
			mill
		]);
	});

	it.each([
		['the identifier of nothing', '@[e:the-mill]'],
		['an identifier in capitals', toMill.toUpperCase().replace('@[E:', '@[e:')],
		['an entity that was still to be made', '@[new:the-mill]']
	])('are not what looks like one with %s, which stays as text', (_, text) => {
		expect(partsAmong(text, [MILL])).toEqual([{ text }]);
	});

	it('are also of an entity that is still to be made, with its title and what stands for it', () => {
		const dam = newMention('places', 'The (new) Dam');

		expect(partsAmong(`From ${dam}${toMill}\nto ${dam}.`, [MILL])).toEqual([
			{ text: 'From ' },
			{ newMention: { token: dam, title: 'The (new) Dam', isMade: false } },
			mill,
			{ text: '\nto ' },
			{ newMention: { token: dam, title: 'The (new) Dam', isMade: false } },
			{ text: '.' }
		]);
	});

	it.each([
		['its present title', [MILL], MILL.title],
		['the title it was given, until it is read', [FERRY], 'The Dam']
	])('have for one that was made since %s', (_, entities, title) => {
		const dam = newMention('places', 'The Dam');
		const token = withMade(dam, new Map([[dam, MILL.id]]));

		expect(partsAmong(token, entities)).toEqual([{ newMention: { token, title, isMade: true } }]);
	});
});

describe("an entry's paragraphs", { tags: ['small'] }, () => {
	it('keeps text and mentions without a blank line in one paragraph', () => {
		expect(paragraphs([{ text: 'Tied up at ' }, mention, { text: ', oars gone.' }])).toEqual([
			[{ text: 'Tied up at ' }, mention, { text: ', oars gone.' }]
		]);
	});

	it('starts a paragraph at each blank line, inside a text part too', () => {
		expect(
			paragraphs([{ text: 'First.\n\nSecond, near ' }, mention, { text: '.\n\nThird.' }])
		).toEqual([
			[{ text: 'First.' }],
			[{ text: 'Second, near ' }, mention, { text: '.' }],
			[{ text: 'Third.' }]
		]);
	});

	it('keeps a mention of an entity that is still to be made in the paragraph it was written in', () => {
		const dam = { newMention: { token: '@[new:places](Dam)', title: 'Dam', isMade: false } };

		expect(paragraphs([{ text: 'First.\n\nAt ' }, dam, { text: '.' }])).toEqual([
			[{ text: 'First.' }],
			[{ text: 'At ' }, dam, { text: '.' }]
		]);
	});

	it('keeps a single line break inside its paragraph', () => {
		expect(paragraphs([{ text: 'One line\nand the next' }])).toEqual([
			[{ text: 'One line\nand the next' }]
		]);
	});

	it('leaves out a paragraph a blank line leaves empty', () => {
		expect(paragraphs([{ text: '\n\nAfter.\n\n\n\n' }, mention])).toEqual([
			[{ text: 'After.' }],
			[mention]
		]);
	});
});
