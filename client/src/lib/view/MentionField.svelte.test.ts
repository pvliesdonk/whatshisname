// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { newMention, withMade } from '#lib/new-mentions.ts';
import MentionField from './MentionField.svelte';

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'Old Mill' };
const toMill = `@[e:${MILL.id}]`;

/** A field for `stored`, whose caller keeps what it gets as an unsaved text does. */
function fieldFor(stored: string) {
	// An object for each text, so that the same text again is told to the field too.
	let text = $state.raw({ stored });
	let entities = $state.raw([MILL]);
	const { unmount } = render(MentionField, {
		label: 'Entry',
		get value() {
			return text.stored;
		},
		set value(changed) {
			text = { stored: changed };
		},
		get entities() {
			return entities;
		}
	});
	const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Entry' });
	return {
		field,
		unmount,
		stored: () => text.stored,
		give: (changed: string) => {
			text = { stored: changed };
			flushSync();
		},
		rename: (title: string) => {
			entities = [{ ...MILL, title }];
			flushSync();
		},
		type: async (shown: string, caret = shown.length) => {
			field.value = shown;
			field.setSelectionRange(caret, caret);
			await fireEvent.input(field);
		}
	};
}

describe('a field with mentions', { tags: ['medium'] }, () => {
	it('shows a mention by its title, and leaves a text that nobody touched as it is stored', () => {
		const { field, stored } = fieldFor(`At\r\n${toMill}`);

		expect(field.value).toBe('At\n@Old Mill');
		expect(stored()).toBe(`At\r\n${toMill}`);
	});

	it('gives the text as it is to be stored at each input', async () => {
		const { type, stored } = fieldFor(`At ${toMill}`);

		await type('Look at @Old Mill', 5);
		expect(stored()).toBe(`Look at ${toMill}`);

		await type('Look at @Old Mil');
		expect(stored()).toBe('Look at @Old Mil');
	});

	it('leaves a mention typed as it is stored in the field as it was typed', async () => {
		const { field, type, stored } = fieldFor('');

		await type(toMill);

		expect([field.value, stored()]).toEqual([toMill, toMill]);
	});

	it('changes no title under the hands of the user, also when the same text is given again', async () => {
		const { field, give, rename, type, stored, unmount } = fieldFor(`At ${toMill}`);
		rename('New Mill');
		give(`At ${toMill}`);
		expect(field.value).toBe('At @Old Mill');

		await type('At @Old Mill.');
		give(stored());
		expect(field.value).toBe('At @Old Mill.');

		unmount();
		render(MentionField, {
			label: 'Entry',
			value: stored(),
			entities: [{ ...MILL, title: 'New Mill' }]
		});
		expect(screen.getByRole('textbox')).toHaveProperty('value', 'At @New Mill.');
	});

	it('leaves the caret where it is once a save made an entity that the text mentions', async () => {
		const dam = newMention('places', 'The Dam');
		const { field, give, stored, type } = fieldFor(`At ${dam}, dark.`);
		await type('Look at @The Dam, dark.', 5);

		const made = new Map([[dam, 'dam-1']]);
		give(withMade(stored(), made));

		expect(stored()).toBe(`Look at ${withMade(dam, made)}, dark.`);
		expect(field.value).toBe('Look at @The Dam, dark.');
		expect([field.selectionStart, field.selectionEnd]).toEqual([5, 5]);
	});

	it('shows another text that its caller gives, with the titles of that moment', async () => {
		const { field, give, rename, type } = fieldFor('At noon');
		await type('At ten');
		rename('New Mill');

		give(`Near ${toMill}`);

		expect(field.value).toBe('Near @New Mill');
	});
});
