// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Making an entity from a mention, by the save of the text that has it.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	correctText,
	losingFirstAnswer,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../../tests/support/dialog.ts';
import { standInForInsertText } from '../../../../tests/support/insert-text.ts';
import {
	answered,
	chooseToChange,
	loadAt,
	renderAt,
	renderWith,
	setUp,
	tearDown,
	withJournal
} from '../../../../tests/support/page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('making an entity from a mention on the page', { tags: ['medium'] }, () => {
	let takeAway: (() => void)[];
	beforeEach(() => {
		setUp();
		takeAway = [standInForDialogs(), standInForInsertText()];
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
	});
	afterEach(() => {
		cleanup();
		for (const undo of takeAway) undo();
		vi.useRealTimers();
		tearDown();
	});

	const press = async (name: string) =>
		fireEvent.click(await screen.findByRole('button', { name }));
	const textField = (name: string) => screen.findByRole<HTMLTextAreaElement>('textbox', { name });
	/** Types a text in a field that has the focus, with the caret behind it. */
	async function type(name: string, text: string): Promise<HTMLTextAreaElement> {
		const field = await textField(name);
		field.focus();
		field.value = text;
		field.setSelectionRange(text.length, text.length);
		await fireEvent.input(field);
		return field;
	}
	const makeIn = async (list: string, title = 'The Dam') =>
		fireEvent.click(
			await screen.findByRole('option', { name: m.mention_create_in({ title, list }) })
		);
	/** Opens the sheet that adds an entity, with a title. */
	async function openSheet(title: string): Promise<void> {
		renderWith(answered);
		await press(m.add_entity());
		const field = await screen.findByRole('textbox', { name: m.sheet_title() });
		await fireEvent.input(field, { target: { value: title } });
	}
	async function openCorrection(): Promise<void> {
		renderAt('inn');
		await chooseToChange(m.entry_correct_session({ number: 2 }));
	}

	/**
	 * Each place with a field for an entry's text: how to come to it, its name, the button that saves
	 * it, and whose entry it is for. The sheet with both versions is there for a correction.
	 */
	const FIELDS = {
		'the bar': {
			open: () => renderAt('inn'),
			field: m.bar_label(),
			save: m.bar_send(),
			about: 'The Bitter Cup'
		},
		'a first entry': {
			open: () => openSheet('The Old Mill'),
			field: m.sheet_first_entry(),
			save: m.sheet_add(),
			about: 'The Old Mill'
		},
		'the text for an entity that matches': {
			open: async () => {
				await openSheet('cup');
				const sheet = within(screen.getByRole('dialog'));
				await fireEvent.click(await sheet.findByRole('button', { name: /Cup/ }));
			},
			field: m.bar_label(),
			save: m.sheet_add(),
			about: 'The Bitter Cup'
		},
		'a correction': {
			open: openCorrection,
			field: m.correct_entry_text(),
			save: m.correct_save(),
			about: 'The Bitter Cup'
		},
		'the sheet with both versions': {
			open: async (notebook: Notebook) => {
				await openCorrection();
				await type(m.correct_entry_text(), 'He left.');
				correctText(notebook, 'entry-2', 'Sold.');
				await press(m.correct_save());
			},
			field: m.both_yours(),
			save: m.versions_save(),
			about: 'The Bitter Cup'
		}
	};

	it.each(Object.entries(FIELDS))(
		'puts it in the list that was chosen by the save of %s, whose text links to it',
		async (_, { open, field, save, about }) => {
			const notebook = withJournal();
			vi.stubGlobal('fetch', serving(notebook));
			await open(notebook);
			const area = await type(field, 'At @The Dam');

			await makeIn('Places');
			expect(area.value).toBe('At @The Dam ');
			expect(notebook.entities.some(({ title }) => title === 'The Dam')).toBe(false);
			await press(save);

			// The page shows it once it has read the campaign again.
			const places = await screen.findByRole('list', { name: 'Places', hidden: true });
			await within(places).findByRole('link', { name: /^The Dam/, hidden: true });
			const made = notebook.entities.filter(({ title }) => title === 'The Dam');
			expect(made).toMatchObject([{ list_id: 'places', summary: '' }]);
			const written = notebook.entities.find(({ title }) => title === about);
			const entry = notebook.journals[String(written?.id)]?.at(-1);
			expect(entry?.text).toContain(`At @[e:${String(made[0]?.id)}]`);
			loadAt(written?.id);
			const panel = within(await screen.findByRole('article', { name: about }));
			const mention = await panel.findByRole('link', { name: 'The Dam' });
			expect(mention.getAttribute('href')).toContain(made[0]?.id);
		}
	);

	// journal.test.ts and kept-texts.test.ts check what is sent and kept; these, that it holds for a
	// mention put in by the popup.
	it('is there with its name and list in a page loaded again before it was saved, and is made then', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');

		loadAt('inn');

		await vi.waitFor(async () => {
			expect((await textField(m.bar_label())).value).toBe('At @The Dam ');
		});
		await press(m.bar_send());
		await vi.waitFor(() => {
			expect(notebook.entities[0]).toMatchObject({ title: 'The Dam', list_id: 'places' });
		});
	});

	it('is made once when the answer was lost and the same text is sent again', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', losingFirstAnswer(notebook));
		renderAt('inn');
		const area = await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');
		await press(m.bar_send());
		await screen.findByRole('alert');

		await press(m.sheet_retry());

		await vi.waitFor(() => {
			expect(area.value).toBe('');
		});
		expect(notebook.entities.filter(({ title }) => title === 'The Dam')).toHaveLength(1);
	});

	it('is made once when the answer was lost and more was typed since', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', losingFirstAnswer(notebook));
		renderAt('inn');
		const area = await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');
		await press(m.bar_send());
		await screen.findByRole('alert');
		await type(m.bar_label(), 'At @The Dam and on.');
		await press(m.bar_send());

		await press(m.both_add_text());

		await vi.waitFor(() => {
			expect(area.value).toBe('');
		});
		const made = notebook.entities.filter(({ title }) => title === 'The Dam');
		expect(made).toHaveLength(1);
		const mention = `@[e:${String(made[0]?.id)}]`;
		expect(notebook.journals['inn']?.at(-1)?.text).toContain(
			`At ${mention} \n\nAt ${mention} and on.`
		);
	});
});
