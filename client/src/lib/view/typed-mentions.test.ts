// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { asSent, newMention, withMade } from '#lib/new-mentions.ts';
import {
	afterInput,
	mentionLabel,
	storedText,
	typedText,
	withMention,
	type Mentionable,
	type TypedText
} from './typed-mentions.ts';

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'Old Mill' };
const FERRY = { id: '019b2a00-0000-7000-8000-0000000000ef', title: 'The ferry' };
/** Its title has what could be taken for the end of a mention, its start, or two characters for one. */
const ODD = { id: '019b2a00-0000-7000-8000-000000000123', title: ' @[e:😀]\r\n@Old Mill ' };
const ENTITIES = [MILL, FERRY, ODD];
/** A token typed by hand, with a sign that newMention() encodes and one it encodes in capitals. */
const ODDLY_WRITTEN = '@[new:places](The%20Dam%21%2f)';

const tokenOf = ({ id }: { id: string }) => `@[e:${id}]`;
const toMill = tokenOf(MILL);
const toFerry = tokenOf(FERRY);

/** The letters of each mention, which say more in a failure than its offsets. */
const lettersOf = ({ shown, mentions }: TypedText) =>
	mentions.map(({ start, end }) => shown.slice(start, end));

describe('a stored text in a field', { tags: ['small'] }, () => {
	it('shows each mention by its title, and knows which characters it is', () => {
		expect(typedText(`At ${toMill}${toFerry}, *there*`, ENTITIES)).toEqual({
			shown: 'At @Old Mill@The ferry, *there*',
			mentions: [
				{ token: toMill, start: 3, end: 12, isMade: true },
				{ token: toFerry, start: 12, end: 22, isMade: true }
			]
		});
	});

	it('shows an entity that was not read in general words, and keeps what it stands for', () => {
		const typed = typedText(`At ${toMill}`, []);

		expect(typed.shown).toBe('At @an entity');
		expect(storedText(typed)).toBe(`At ${toMill}`);
	});

	it.each([
		['The Dam', '@The Dam'],
		['The (old) [Dam]: 100% @[e:x]', '@The (old) [Dam]: 100% @[e:x]'],
		['Übung 水門 😀 שער', '@Übung 水門 😀 שער'],
		[' The\r\nDam\u2028by\u00a0night ', '@The Dam by night']
	])('shows an entity still to be made by the title %j, and keeps its token', (title, label) => {
		const token = newMention('places', title);

		const typed = typedText(`At ${token}!`, ENTITIES);

		expect(typed).toEqual({
			shown: `At ${label}!`,
			mentions: [{ token, start: 3, end: 3 + label.length, isMade: false }]
		});
		expect(storedText(typed)).toBe(`At ${token}!`);
	});

	it('keeps a token letter for letter that newMention() would write in another way', () => {
		const text = `At ${ODDLY_WRITTEN}`;

		const typed = typedText(text, ENTITIES);

		expect(typed.shown).toBe('At @The Dam!/');
		expect(storedText(typed)).toBe(text);
	});

	it('keeps apart two entities of one title that are to be made in different lists', () => {
		const [place, quest] = [newMention('places', 'The Dam'), newMention('quests', 'The Dam')];
		const typed = typedText(`${place} ${quest}`, ENTITIES);
		expect(typed.shown).toBe('@The Dam @The Dam');

		expect(storedText(replaced(typed, 0, 9, ''))).toBe(quest);
		expect(storedText(replaced(typed, 8, 17, ''))).toBe(place);
	});

	it('knows an entity that was made since from one that is still to be made', () => {
		const dam = newMention('places', 'The Dam');
		const made = withMade(dam, new Map([[dam, 'dam-1']]));

		expect(typedText(made, ENTITIES)).toEqual({
			shown: '@The Dam',
			mentions: [{ token: made, start: 0, end: 8, isMade: true }]
		});
	});

	it('has the line breaks a field has, so that the characters counted are the same', () => {
		expect(typedText(`One\r\ntwo\rthree\n${toMill}`, ENTITIES)).toEqual({
			shown: 'One\ntwo\nthree\n@Old Mill',
			mentions: [{ token: toMill, start: 14, end: 23, isMade: true }]
		});
	});
});

describe('a mention in a field', { tags: ['small'] }, () => {
	it('is one line, whatever blanks its title has', () => {
		expect(mentionLabel(' Old\r\n\tMill ')).toBe('@Old Mill');
	});
});

/** What a field reports after its characters from `start` to `end` were replaced by `typed`. */
function replaced(before: TypedText, start: number, end: number, typed: string): TypedText {
	const { shown } = before;
	return afterInput(before, shown.slice(0, start) + typed + shown.slice(end), start + typed.length);
}

describe('an edit', { tags: ['small'] }, () => {
	// 0         1         2
	// 0123456789012345678901
	// l@Old Mill@The ferryy
	const text = typedText(`l${toMill}${toFerry}y`, ENTITIES);
	const both = ['@Old Mill', '@The ferry'];

	it.each([
		['before a mention, of the letter that is there', 0, 0, 'l', both],
		['right before a mention', 1, 1, '@', both],
		['between two mentions that touch', 10, 10, 'l', both],
		['right after a mention, of its last letter', 20, 20, 'y', both],
		['that takes away the same letter beside a mention', 20, 21, '', both],
		['that takes away the last letter of a mention', 19, 20, '', ['@Old Mill']],
		['inside a mention, of the letter that is there', 9, 9, 'l', ['@The ferry']],
		['that replaces letters of both mentions', 5, 14, 'x', []],
		['that replaces a mention and leaves the next', 0, 10, 'The mill', ['@The ferry']],
		['that empties the field', 0, 21, '', []]
	])('%s, leaves the mentions it did not touch', (_, start, end, typed, left) => {
		expect(lettersOf(replaced(text, start, end, typed))).toEqual(left);
	});

	it('leaves an entity that is still to be made to be made, until its name changes', () => {
		const dam = newMention('places', 'The Dam');
		const before = replaced(typedText(`At ${dam}.`, ENTITIES), 0, 2, 'Behind');
		expect(storedText(before)).toBe(`Behind ${dam}.`);

		expect(storedText(replaced(before, 12, 15, 'Mill'))).toBe('Behind @The Mill.');
	});

	it('that brings back the letters of a mention does not make them one', () => {
		const without = replaced(text, 9, 10, '');

		expect(lettersOf(replaced(without, 9, 9, 'l'))).toEqual(['@The ferry']);
	});

	it('that changes nothing leaves every mention, wherever the caret is', () => {
		expect(afterInput(text, text.shown, 5)).toEqual(text);
	});

	it.each([
		// A composition can put the caret inside what it has written so far, and
		// an undo can put it elsewhere (docs/design/reference/text-input-events.md).
		['before the end of what was typed', 'l@Old Millかな@The ferryy', 11],
		['far from what was typed', 'l@Old Mill, @The ferryy', 0],
		['past the end of the text', 'l@Old Mill, @The ferryy', 99]
	])('is found when the caret is %s', (_, shown, caret) => {
		expect(lettersOf(afterInput(text, shown, caret))).toEqual(both);
	});
});

/** Chooses an entity for the last `@` before the `|`, and the letters between them. */
function chosenFor(marked: string, entity: Mentionable, entities = ENTITIES) {
	const before = typedText(marked.replaceAll('|', ''), entities);
	const [upTo = ''] = typedText(marked, entities).shown.split('|');
	const at = upTo.lastIndexOf('@');
	const { after, replacement } = withMention(before, entity, { at, typed: upTo.slice(at + 1) });
	const { start, end, text } = replacement;
	// What the field is told to do gives the letters that the text is said to have.
	expect(before.shown.slice(0, start) + text + before.shown.slice(end)).toBe(after.shown);
	return { stored: storedText(after), after, caret: start + text.length };
}

describe('an entity chosen for an @', { tags: ['small'] }, () => {
	it.each([
		['at the end, with a space after it', 'Ask @the fe|', `Ask ${toFerry} `, 15],
		['in the middle, with the space that is there', 'Ask @fe| now', `Ask ${toFerry} now`, 15],
		['before other letters, with a space between', 'Ask @fe|now', `Ask ${toFerry} now`, 15],
		['before an opening bracket, with a space between', '@fe|(now)', `${toFerry} (now)`, 11],
		['before a hyphen, with a space between', '@fe|-now', `${toFerry} -now`, 11],
		['for a bare @', '@|', `${toFerry} `, 11],
		['behind a mention', `${toMill} @fe|`, `${toMill} ${toFerry} `, 21],
		['right before a mention', `@fe|${toMill}!`, `${toFerry} ${toMill}!`, 11],
		['between two', `${toMill} @fe| ${toMill}`, `${toMill} ${toFerry} ${toMill}`, 21]
	])('is stored as its token %s', (_, marked, stored, caret) => {
		expect(chosenFor(marked, FERRY)).toMatchObject({ stored, caret });
	});

	it.each([
		// Those that end what is typed after an @ (mention-search.svelte.ts).
		...Array.from('.,;:!?)]}"”“»', (mark) => [`a ${mark}`, mark]),
		['an ellipsis of one sign', '…'],
		['an apostrophe, as in a genitive', "'s"],
		['a curly apostrophe', '’s'],
		['a line break', '\n'],
		['a no-break space, as before a mark in French', '\u00a0!'],
		['a tab', '\t']
	])('has no space between it and %s, and the caret in front of that', (_, behind) => {
		expect(chosenFor(`Ask @fe|${behind} now`, FERRY)).toMatchObject({
			stored: `Ask ${toFerry}${behind} now`,
			caret: 14
		});
	});

	it('stays as the user types on before the comma behind it, and ends once undo takes it', () => {
		const { after, caret } = chosenFor('Ask @fe|, now', FERRY);

		expect(storedText(replaced(after, caret, caret, ' too'))).toBe(`Ask ${toFerry} too, now`);
		expect(replaced(after, 4, caret, '@fe')).toEqual({ shown: 'Ask @fe, now', mentions: [] });
	});

	it('is a mention of its title alone, and leaves the letters of the others', () => {
		const { after } = chosenFor(`${toMill} @fe| ${toMill}`, FERRY);

		expect(lettersOf(after)).toEqual(['@Old Mill', '@The ferry', '@Old Mill']);
		expect(after.mentions[1]).toMatchObject({ token: toFerry, isMade: true });
	});
});

describe('an entity still to be made, put in for an @', { tags: ['small'] }, () => {
	const DAM = { list: 'places', title: 'The Dam' };
	const toDam = newMention(DAM.list, DAM.title);

	it('takes the place of what was typed, with no space before a comma, and leaves the others', () => {
		const { after, caret, stored } = chosenFor(`${toMill} @da|, ${toFerry}`, DAM);

		expect(after).toEqual({
			shown: '@Old Mill @The Dam, @The ferry',
			mentions: [
				{ token: toMill, start: 0, end: 9, isMade: true },
				{ token: toDam, start: 10, end: 18, isMade: false },
				{ token: toFerry, start: 20, end: 30, isMade: true }
			]
		});
		expect(caret).toBe(18);
		expect(stored).toBe(`${toMill} ${toDam}, ${toFerry}`);
	});

	it('stays as the user types on behind it, and ends once its letters change or undo takes it', () => {
		const { after } = chosenFor('At @da|', DAM);
		expect(storedText(replaced(after, 12, 12, 'by night'))).toBe(`At ${toDam} by night`);
		expect(storedText(replaced(after, 10, 11, ''))).toBe('At @The Da ');

		const undone = replaced(after, 3, 12, '@da');
		expect(undone).toEqual({ shown: 'At @da', mentions: [] });
	});

	it('is the one that the text mentions already, in its spelling, whatever the capitals', () => {
		const { after } = chosenFor(`At ${toDam}. @the|`, { list: 'places', title: 'the dam' });

		expect(after.shown).toBe('At @The Dam. @The Dam ');
		expect(asSent(storedText(after))).toEqual({
			text: 'At @[new:1]. @[new:1] ',
			new_entities: [{ key: '1', list_id: 'places', title: 'The Dam' }]
		});
	});

	it('is another one in another list, in the spelling given', () => {
		const { after } = chosenFor(`At ${toDam}. @the|`, { list: 'quests', title: 'the dam' });

		expect(after.shown).toBe('At @The Dam. @the dam ');
		expect(asSent(storedText(after)).new_entities).toEqual([
			{ key: '1', list_id: 'places', title: 'The Dam' },
			{ key: '2', list_id: 'quests', title: 'the dam' }
		]);
	});

	it('is the entity that an earlier try made of the name, by the title that shows for it', () => {
		const made = withMade(toDam, new Map([[toDam, 'dam-1']]));
		const renamed = [...ENTITIES, { id: 'dam-1', title: 'The Great Dam' }];

		const { after } = chosenFor(`At ${made}. @the|`, { list: 'places', title: 'the dam' }, renamed);

		expect(after.shown).toBe('At @The Great Dam. @The Great Dam ');
		expect(after.mentions.map(({ isMade }) => isMade)).toEqual([true, true]);
		expect(asSent(storedText(after))).toEqual({ text: 'At @[e:dam-1]. @[e:dam-1] ' });
	});
});

describe('the stored form of a typed text', { tags: ['small'] }, () => {
	it('is a mention again when its token was typed by hand, as the server reads it', () => {
		const typed = replaced(typedText('', ENTITIES), 0, 0, `See ${toMill}`);

		expect(typed.mentions).toEqual([]);
		expect(typedText(storedText(typed), ENTITIES).shown).toBe('See @Old Mill');
	});
});

/** A letter that a mention, a token or a line can have too, so that edits meet their like. */
const letter = fc.constantFrom('@', '[', 'e', ':', ']', 'O', 'l', 'd', ' ', 'M', 'i', '\n', '😀');
const typing = fc.string({ unit: letter, maxLength: 6 });
const TOKENS = [
	...ENTITIES.map(tokenOf),
	newMention('places', ODD.title),
	newMention('quests', ODD.title),
	ODDLY_WRITTEN
];
const stored = fc
	.array(fc.oneof(typing, fc.constant('\r\n'), fc.constantFrom(...TOKENS)))
	.map((parts) => parts.join(''));
const edits = fc.array(fc.record({ at: fc.nat(), length: fc.nat(12), typed: typing }), {
	maxLength: 5
});

/** An edit that fits a text, as its start, its end and what is typed there. */
function fitted(
	{ shown }: TypedText,
	{ at, length, typed }: { at: number; length: number; typed: string }
): [start: number, end: number, typed: string] {
	const start = at % (shown.length + 1);
	return [start, Math.min(start + length, shown.length), typed];
}

/** The mentions that an edit leaves, worked out from where it was made. */
function untouched({ shown, mentions }: TypedText, start: number, end: number, typed: string) {
	// The letters it starts with that were there already are no change.
	let same = 0;
	while (start + same < end && same < typed.length && shown[start + same] === typed[same]) same++;
	const longer = typed.length - (end - start);
	if (start + same === end && same === typed.length) return mentions;
	return mentions.flatMap((mention) => {
		if (mention.end <= start + same) return [mention];
		if (mention.start < end) return [];
		return [{ ...mention, start: mention.start + longer, end: mention.end + longer }];
	});
}

describe('any text and any edits', { tags: ['small'] }, () => {
	it('leave the mentions they did not touch, and make none', async () => {
		await fc.assert(
			fc.property(stored, edits, (text, changes) => {
				let typed = typedText(text, ENTITIES);
				for (const change of changes) {
					const edit = fitted(typed, change);
					const left = untouched(typed, ...edit);
					typed = replaced(typed, ...edit);
					expect(typed.mentions).toEqual(left);
				}
			})
		);
	});

	it('stay as they are around an entity that is chosen', async () => {
		await fc.assert(
			fc.property(
				stored,
				typing,
				stored,
				fc.constantFrom(
					...ENTITIES.map((entity) => ({ entity, token: tokenOf(entity) })),
					// In a list of its own, so that no other text has it already.
					{ entity: { list: 'odd', title: ODD.title }, token: newMention('odd', ODD.title) }
				),
				(one, query, other, { entity, token }) => {
					const [before, behind] = [typedText(one, ENTITIES), typedText(other, ENTITIES)];
					const at = before.shown.length;
					const shift = at + 1 + query.length;
					const text = {
						shown: `${before.shown}@${query}${behind.shown}`,
						mentions: [
							...before.mentions,
							...behind.mentions.map((mention) => ({
								...mention,
								start: mention.start + shift,
								end: mention.end + shift
							}))
						]
					};

					const { after } = withMention(text, entity, { at, typed: query });

					// Of the letters that a text can start with here, these need no space before them.
					const space = /^[ \n:\]]/.test(behind.shown) ? '' : ' ';
					expect(storedText(after)).toBe(storedText(before) + token + space + storedText(behind));
				}
			)
		);
	});

	it('are the same text and mentions once stored and read again', async () => {
		await fc.assert(
			fc.property(stored, edits, (text, changes) => {
				const typed = changes.reduce(
					(before, change) => replaced(before, ...fitted(before, change)),
					typedText(text, ENTITIES)
				);
				expect(typedText(storedText(typed), ENTITIES)).toEqual(typed);
			})
		);
	});
});
