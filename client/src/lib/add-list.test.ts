// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that adds a list, without the screen: what it opens on, what it says of a save that
// failed and where, and what the screen is asked for. What is sent is in new-list.test.ts, and the
// sheet on the setup in src/routes/[[campaign]]/setup/adding-list.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { listNamesIn } from '../../tests/support/adding-lists.ts';
import {
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { refused } from '../../tests/support/storage.ts';
import { AddListState } from './add-list.svelte.ts';
import { m } from './paraglide/messages.js';

/**
 * The sheet over the Salt Road's setup in a page loaded now, as Zoë read it, and what it asked of
 * its page. `reload` gives the same in a page loaded after this one.
 */
async function sheetOver(
	notebook: Notebook,
	server: (request: Request) => Promise<Response> = serving(notebook),
	storage: () => Storage = () => sessionStorage
) {
	const { api, kept, lastDone, page, ...setup } = await rosterPage(server, storage);
	const sheet = new AddListState(api, kept, lastDone, page);
	/** Opens the sheet with this name typed. */
	const type = (name: string) => {
		sheet.open();
		const typed = sheet.inSheet;
		if (!typed) throw new Error('the sheet is not open');
		typed.name = name;
		return typed;
	};
	/** Has the page read the campaign once more. */
	const readAgain = async () => {
		await setup.readAgain();
		return sheet.look();
	};
	const reload = () => sheetOver(notebook, server, storage);
	return { lastDone, page, readAgain, reload, sheet, type };
}

const inUse = ({ lists }: Notebook) =>
	lists.filter(({ archived }) => !archived).map(({ name }) => name);
const keptToo = (why: string) => `${why} ${m.text_kept()}`;
/** A server on which no change arrives. */
const unreachable = (notebook: Notebook) => (request: Request) =>
	request.method === 'GET' ? serving(notebook)(request) : Promise.reject(new TypeError());

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheet that adds a list', { tags: ['small'] }, () => {
	it('adds it, says so, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { lastDone, page, sheet, type } = await sheetOver(notebook);
		type('Ships').hasCheckbox = true;

		await sheet.save();

		expect(inUse(notebook)).toEqual(['Quests', 'Places', 'Ships']);
		expect(notebook.lists.find(({ name }) => name === 'Ships')?.has_checkbox).toBe(true);
		expect(lastDone.ofList).toBe(m.list_added({ name: 'Ships' }));
		expect([page.close, page.read].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
	});

	it('does nothing without a name', async () => {
		const notebook = saltRoad();
		const { page, sheet, type } = await sheetOver(notebook);
		await sheet.save();
		type('  ').hasCheckbox = true;

		await sheet.save();

		expect(listNamesIn(notebook)).toHaveLength(3);
		expect(page.read).not.toHaveBeenCalled();
	});

	it('opens on what was typed, and says no more which list was added before', async () => {
		const { lastDone, sheet, type } = await sheetOver(saltRoad());
		type('Ships');
		await sheet.save();
		type('Boats').hasCheckbox = true;
		sheet.closed();
		expect(sheet.inSheet).toBeUndefined();

		sheet.open();

		expect([sheet.inSheet?.name, sheet.inSheet?.hasCheckbox]).toEqual(['Boats', true]);
		expect(lastDone.ofList).toBeUndefined();
	});

	it('says why it failed until it is sent again, and reads nothing for that', async () => {
		const notebook = saltRoad();
		const { page, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Ships');
		expect(sheet.whyNot).toBeUndefined();

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
		const again = sheet.save();
		expect(sheet.whyNot).toBeUndefined();
		// Chosen twice.
		await sheet.save();
		await again;
		expect(page.read).toHaveBeenCalledOnce();
		expect(inUse(notebook)).toEqual(['Quests', 'Places', 'Ships']);
	});

	it('says by the name that was sent which list was added, also when someone renamed it since', async () => {
		const notebook = saltRoad();
		const { lastDone, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Ships');
		await sheet.save();
		notebook.lists = notebook.lists.map((each) =>
			each.name === 'Ships' ? { ...each, name: 'Boats' } : each
		);

		await sheet.save();

		expect(lastDone.ofList).toBe(m.list_added({ name: 'Ships' }));
	});

	it('says at the name which list has it, until another is typed, and has the campaign read', async () => {
		const { page, sheet, type } = await sheetOver(saltRoad());
		const typed = type('quests');

		await sheet.save();

		expect(sheet.nameTaken).toBe(m.not_saved_list_name({ name: 'Quests' }));
		expect(sheet.whyNot).toBeUndefined();
		expect(typed.name).toBe('quests');
		expect(page.read).toHaveBeenCalledOnce();
		expect(page.close).not.toHaveBeenCalled();
		const again = sheet.save();
		expect(sheet.nameTaken).toBeUndefined();
		await again;
		expect(sheet.nameTaken).toBeDefined();
		typed.name = 'quests ahead';
		expect(sheet.nameTaken).toBeUndefined();
	});

	it('names the list that an earlier try added, also in a later page, and has the campaign read', async () => {
		const notebook = saltRoad();
		const { page, reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Ships');
		await sheet.save();
		typed.name = 'Boats';

		await sheet.save();

		const why = keptToo(m.not_saved_list_before({ name: 'Ships' }));
		expect(sheet.whyNot).toBe(why);
		expect(page.read).toHaveBeenCalledOnce();
		const later = await reload();
		later.sheet.open();
		expect(later.sheet.whyNot).toBe(why);
	});

	it('says that the list is there already when only its checkbox changed since, also in a later page and once that is refused', async () => {
		const notebook = saltRoad();
		const { reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Ships');
		await sheet.save();
		typed.hasCheckbox = true;

		await sheet.save();

		const why = m.not_saved_list_same({ name: 'Ships' });
		expect(sheet.whyNot).toBe(keptToo(why));
		const later = await reload();
		later.sheet.open();
		expect(later.sheet.whyNot).toBe(keptToo(why));
		await later.sheet.save();
		expect(later.sheet.nameTaken).toBe(why);
		expect(later.sheet.whyNot).toBeUndefined();
		expect(inUse(notebook)).toEqual(['Quests', 'Places', 'Ships']);
	});

	it('names another list that has the name when an earlier try added one by another name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Ships');
		await sheet.save();
		typed.name = 'Places';
		await sheet.save();

		await sheet.save();

		expect(sheet.nameTaken).toBe(m.not_saved_list_name({ name: 'Places' }));
	});

	it('says in a later page of a try only that it was not confirmed, and offers it again', async () => {
		const notebook = saltRoad();
		const { reload, sheet, type } = await sheetOver(notebook, unreachable(notebook));
		type('Ships');
		await sheet.save();

		const later = await reload();
		later.sheet.open();

		expect(later.sheet.inSheet?.retries).toBe(true);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('says that an earlier try arrived in a campaign it may not name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, async (request) =>
			request.method === 'POST' ? savedBefore(null) : serving(notebook)(request)
		);
		type('Ships');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_elsewhere()));
	});

	it('does not say that it is kept where the browser refuses to', async () => {
		const notebook = saltRoad();
		const refusing = { getItem: refused, setItem: refused, removeItem: refused };
		const { sheet, type } = await sheetOver(
			notebook,
			unreachable(notebook),
			() => refusing as unknown as Storage
		);
		type('Ships');

		await sheet.save();

		expect(sheet.whyNot).toBe(m.server_unreachable());
	});

	it('has the campaign read when something that may have arrived is thrown away, and only then', async () => {
		const notebook = saltRoad();
		const { page, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Ships');
		sheet.discard();
		expect(page.read).not.toHaveBeenCalled();
		sheet.closed();
		type('Ships');
		await sheet.save();

		sheet.discard();

		expect(page.read).toHaveBeenCalledOnce();
		sheet.closed();
		sheet.open();
		expect(sheet.inSheet?.name).toBe('');
	});

	it('says no more that the campaign was archived once a read finds it in use', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Ships');
		setArchived(notebook, true);
		await sheet.save();
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		setArchived(notebook, false);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('goes with nothing typed from an archived campaign, and stays with a name, saying why', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		sheet.open();
		expect(await readAgain()).toBe(false);
		setArchived(notebook, true);
		expect(await readAgain()).toBe(true);
		expect(sheet.inSheet).toBeUndefined();

		type('Ships');

		expect(await readAgain()).toBe(false);
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		expect(listNamesIn(notebook)).toHaveLength(3);
	});

	it.each([
		['keeps what is typed', () => sessionStorage],
		[
			'refuses to',
			() => ({ getItem: refused, setItem: refused, removeItem: refused }) as unknown as Storage
		]
	])(
		'counts as saving until the answer, also once it closed and after the name was emptied, in a browser that %s',
		async (_, storage) => {
			const notebook = saltRoad();
			const held = Promise.withResolvers<undefined>();
			const { sheet, type } = await sheetOver(
				notebook,
				async (request) => {
					if (request.method === 'POST') await held.promise;
					return serving(notebook)(request);
				},
				storage
			);
			const typed = type('Ships');
			typed.name = '';
			typed.name = 'Boats';
			expect(sheet.saving).toBe(false);

			const saved = sheet.save();
			sheet.closed();

			expect(sheet.saving).toBe(true);
			held.resolve(undefined);
			await saved;
			expect(sheet.saving).toBe(false);
			expect(inUse(notebook)).toEqual(['Quests', 'Places', 'Boats']);
		}
	);
});
