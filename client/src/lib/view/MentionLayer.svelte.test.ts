// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen } from '@testing-library/svelte';
import { createRawSnippet, flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { newMention, withMade } from '#lib/new-mentions.ts';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import MentionLayer from './MentionLayer.svelte';
import type { FieldInLayer, Mentionable } from './typed-mentions.ts';

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'Old Mill' };
const FERRY = { id: '019b2a00-0000-7000-8000-0000000000ef', title: 'The ferry' };
/** Its title starts with the letters that are typed here. */
const FERN = { id: '019b2a00-0000-7000-8000-000000000fe0', title: 'fe rn' };
const toMill = `@[e:${MILL.id}]`;
const toFerry = `@[e:${FERRY.id}]`;

/** A text area in a layer, on a stored text that its caller keeps. */
function areaOn(text: string) {
	let stored = $state.raw(text);
	let shown: FieldInLayer | undefined;
	render(MentionLayer, {
		get value() {
			return stored;
		},
		set value(changed) {
			stored = changed;
		},
		entities: [MILL, FERN],
		field: createRawSnippet((given: () => FieldInLayer) => ({
			render: () => '<textarea></textarea>',
			setup: (element) => {
				const area = element as HTMLTextAreaElement;
				const field = given();
				shown = field;
				area.value = field.value;
				// What a text area's `bind:value` does at an input.
				area.addEventListener('input', () => {
					field.value = area.value;
				});
				return field.attach(area) ?? undefined;
			}
		}))
	});
	const area = screen.getByRole<HTMLTextAreaElement>('textbox');
	return {
		area,
		stored: () => stored,
		typed: () => shown?.typed,
		choose: (at: number, typed: string, entity: Mentionable = FERRY) => {
			shown?.choose(entity, { at, typed });
		},
		give: (changed: string) => {
			stored = changed;
			flushSync();
		},
		type: (letters: string, caret: number) => {
			area.value = letters;
			area.setSelectionRange(caret, caret);
			area.dispatchEvent(new InputEvent('input'));
		}
	};
}

describe('a text area in a layer', { tags: ['medium'] }, () => {
	let takeAway: (() => void) | undefined;
	afterEach(() => {
		takeAway?.();
		takeAway = undefined;
	});

	it('is told at each input which of its letters are a mention', () => {
		const { type, typed } = areaOn(`At ${toMill}`);
		expect(typed()?.mentions).toEqual([{ token: toMill, start: 3, end: 12, isMade: true }]);

		type('Look at @Old Mill', 5);
		expect(typed()).toEqual({
			shown: 'Look at @Old Mill',
			mentions: [{ token: toMill, start: 8, end: 17, isMade: true }]
		});

		type('Look at @Old Mil', 16);
		expect(typed()).toEqual({ shown: 'Look at @Old Mil', mentions: [] });
	});

	it.each([
		['puts the letters in', undefined],
		['refuses to', 0],
		['puts in a part of them', 4]
	])('has an entity that is chosen as its token, where the browser %s', (_, letters) => {
		takeAway = standInForInsertText(letters);
		const { area, choose, stored } = areaOn(`${toMill} and @fe now`);

		choose(14, 'fe');

		expect(area.value).toBe('@Old Mill and @The ferry now');
		expect(stored()).toBe(`${toMill} and ${toFerry} now`);
		// Behind the space, where typing goes on.
		expect([area.selectionStart, area.selectionEnd]).toEqual([25, 25]);
		expect(document.activeElement).toBe(area);
	});

	it.each([
		['puts the letters in', undefined],
		['refuses to', 0]
	])(
		'has an entity whose title was typed in full as its token, where the browser %s',
		(_, letters) => {
			takeAway = standInForInsertText(letters);
			const { area, choose, stored } = areaOn('Ask @The ferry now');

			choose(4, 'The ferry');

			expect(area.value).toBe('Ask @The ferry now');
			expect(stored()).toBe(`Ask ${toFerry} now`);
		}
	);

	it('has an entity that is still to be made as the token of its list and title', () => {
		takeAway = standInForInsertText();
		const { area, choose, stored, typed } = areaOn('At @The Dam now');

		choose(3, 'The Dam', { list: 'places', title: 'The Dam' });

		expect(area.value).toBe('At @The Dam now');
		expect(stored()).toBe(`At ${newMention('places', 'The Dam')} now`);
		expect(typed()?.mentions).toMatchObject([{ start: 3, end: 11, isMade: false }]);
	});

	it('is told which of its mentions have their entity since a save, also after what was typed', () => {
		const dam = newMention('places', 'The Dam');
		const made = withMade(dam, new Map([[dam, 'dam-1']]));
		const { give, stored, type, typed } = areaOn(`At ${dam}`);
		type('Look at @The Dam', 5);
		expect(typed()?.mentions).toEqual([{ token: dam, start: 8, end: 16, isMade: false }]);

		give(`Look at ${made}`);

		expect(typed()?.mentions).toEqual([{ token: made, start: 8, end: 16, isMade: true }]);
		type('Look at @The Dam!', 17);
		expect(stored()).toBe(`Look at ${made}!`);
	});

	it('stays a mention as the user types on behind it', () => {
		takeAway = standInForInsertText();
		const { choose, stored, type } = areaOn('Ask @fe');

		choose(4, 'fe');
		type('Ask @The ferry too', 18);

		expect(stored()).toBe(`Ask ${toFerry} too`);
	});

	it.each([
		['the text was changed meanwhile', 'Ask nobody', false],
		['a mention with the same letters came in their place', `Ask @[e:${FERN.id}]`, false],
		['the field can only be read', 'Ask @fe', true]
	])('takes no entity where %s', (_, now, readOnly) => {
		takeAway = standInForInsertText();
		const { area, choose, give, stored } = areaOn('Ask @fe');
		give(now);
		area.readOnly = readOnly;

		choose(4, 'fe');

		expect(stored()).toBe(now);
	});
});
