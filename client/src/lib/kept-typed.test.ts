// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What holds for all that is typed as one. How each kind is kept is in kept-texts.test.ts and in
// the tests of the other kinds; where a user typed last, in kept-sheets.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { FakeWindow } from '../../tests/support/storage.ts';
import { KeptTyped } from './kept-typed.ts';

const user = 'user-zoe';
const inn = { user, entity: 'inn', title: 'The Bitter Cup' };
const position = 'position-1';

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = () => new KeptTyped(() => sessionStorage);

/** Something of each kind, as a field that shows its text. */
const fields = {
	texts: (page: KeptTyped) => {
		const text = page.texts.of(inn);
		return { read: () => text.text, type: (words: string) => (text.text = words) };
	},
	sheets: (page: KeptTyped) => {
		const sheet = page.sheets.ofUser(user);
		return { read: () => sheet.entry, type: (words: string) => (sheet.entry = words) };
	},
	entities: (page: KeptTyped) => {
		const correction = page.entities.of(inn);
		correction.begin({ position, title: inn.title, summary: '' });
		return {
			read: () => correction.summary,
			type: (words: string) => (correction.summary = words)
		};
	},
	entries: (page: KeptTyped) => {
		const correction = page.entries.of({ ...inn, entry: 'entry-2', session: 2 });
		correction.begin({ position, text: 'Open.' });
		return { read: () => correction.text, type: (words: string) => (correction.text = words) };
	},
	members: (page: KeptTyped) => {
		const member = page.members.ofUser(user);
		return { read: () => member.name, type: (words: string) => (member.name = words) };
	},
	memberNames: (page: KeptTyped) => {
		const correction = page.memberNames.of({ user, member: 'joost', title: 'Joost' });
		correction.begin({ position, name: 'Joost' });
		return { read: () => correction.name, type: (words: string) => (correction.name = words) };
	},
	setup: (page: KeptTyped) => {
		const correction = page.setup.of({ user, title: 'The Salt Road' });
		correction.begin({ position, name: 'The Salt Road', first_session_number: '1' });
		return { read: () => correction.name, type: (words: string) => (correction.name = words) };
	},
	lists: (page: KeptTyped) => {
		const list = page.lists.ofUser(user);
		return { read: () => list.name, type: (words: string) => (list.name = words) };
	},
	listCorrections: (page: KeptTyped) => {
		const correction = page.listCorrections.of({ user, list: 'quests', title: 'Quests' });
		correction.begin({ position, name: 'Quests', has_checkbox: 'true' });
		return { read: () => correction.name, type: (words: string) => (correction.name = words) };
	}
};

afterEach(() => {
	sessionStorage.clear();
});

describe('all that is typed and not saved', { tags: ['small'] }, () => {
	it.each(Object.keys(fields) as (keyof typeof fields)[])(
		'follows what another tab types, until it is told to stop: %s',
		(kind) => {
			const window = new FakeWindow();
			const page = loaded();
			const stop = page.followTabs(window as unknown as Window);
			const here = fields[kind](page);
			here.type('Dark');
			/** Another tab types on, in a page of its own. */
			const typeThere = (words: string) => {
				fields[kind](loaded()).type(words);
				const key = sessionStorage.key(0);
				window.tell(key, key && sessionStorage.getItem(key));
			};
			typeThere('Dark by nine.');
			expect(here.read()).toBe('Dark by nine.');

			stop();

			typeThere('Dark by ten.');
			expect(here.read()).toBe('Dark by nine.');
		}
	);

	it('changes no field that someone types in as the campaign is read, but does as the page is shown again', () => {
		const window = new FakeWindow();
		window.focused = true;
		const page = loaded();
		page.followTabs(window as unknown as Window);
		const here = fields.texts(page);
		here.type('Dark');
		fields.texts(loaded()).type('Dark by nine.');

		page.refresh(user);

		expect(here.read()).toBe('Dark');
		page.showAgain(user);
		expect(here.read()).toBe('Dark by nine.');
	});
});
