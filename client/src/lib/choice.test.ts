// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ChoiceState } from './choice.svelte.ts';
import { UnsavedText } from './journal.svelte.ts';

/** A text as it is typed, with something to choose about it once an earlier try did arrive. */
const typed = (arrived = false) =>
	new UnsavedText(undefined, { text: 'Dark by ten.', requestId: 'request-1', arrived, typedAt: 0 });

/** A save of this text that is under way until `end` is called. */
function savingOf(text: UnsavedText) {
	const answer = Promise.withResolvers<string>();
	const save = async () => {
		text.saving = true;
		const saved = await answer.promise;
		text.saving = false;
		return saved;
	};
	return { save, end: answer.resolve };
}

describe('when the sheet with both versions opens', { tags: ['small'] }, () => {
	it('is as the user asks to choose, until they close it', () => {
		const choice = new ChoiceState();
		const text = typed(true);

		choice.open(text);

		expect(choice.about).toBe(text);
		choice.stop();
		expect(choice.about).toBeUndefined();
	});

	it('is where the notebook goes on, if there is something to choose about what is typed there', () => {
		const choice = new ChoiceState();
		const text = typed(true);
		choice.openIfAny(typed());
		expect(choice.about).toBeUndefined();

		choice.openIfAny(text);

		expect(choice.about).toBe(text);
		choice.openIfAny(typed());
		choice.openIfAny(undefined);
		expect(choice.about).toBe(text);
	});

	it('is as a save ends in a choice', async () => {
		const choice = new ChoiceState();
		const text = typed(true);
		const { save, end } = savingOf(text);

		const saving = choice.openAfter(text, save);

		expect(text.choice).toBeUndefined();
		expect(choice.about).toBe(text);
		end('saved');
		await saving;
		expect(choice.about).toBe(text);
	});

	it('is not for anything later once a save ends without a choice, which gives what is saved', async () => {
		const choice = new ChoiceState();
		const text = typed();

		const saved = await choice.openAfter(text, () => Promise.resolve('saved'));

		expect(saved).toBe('saved');
		expect(choice.about).toBeUndefined();
	});

	it('is still as that save ends, after a second tap that saved nothing', async () => {
		const choice = new ChoiceState();
		const text = typed(true);
		const { save, end } = savingOf(text);
		const saving = choice.openAfter(text, save);

		await choice.openAfter(text, () => Promise.resolve(undefined));

		end('saved');
		await saving;
		expect(choice.about).toBe(text);
	});

	it('is about something else once the user asked for that while a save was under way', async () => {
		const choice = new ChoiceState();
		const text = typed();
		const other = typed(true);
		const { save, end } = savingOf(text);
		const saving = choice.openAfter(text, save);
		choice.open(other);

		end('saved');
		await saving;

		expect(choice.about).toBe(other);
	});

	it('is still as a save ends when the sheet was closed for that save', async () => {
		const choice = new ChoiceState();
		const text = typed(true);
		const { save, end } = savingOf(text);
		const saving = choice.openAfter(text, save);

		choice.stop();

		end('saved');
		await saving;
		expect(choice.about).toBe(text);
	});

	it('is not as a save ends once the user went elsewhere meanwhile', async () => {
		const choice = new ChoiceState();
		const text = typed(true);
		const { save, end } = savingOf(text);
		const saving = choice.openAfter(text, save);

		choice.drop();

		expect(choice.about).toBeUndefined();
		end('saved');
		await saving;
		expect(choice.about).toBeUndefined();
	});
});
