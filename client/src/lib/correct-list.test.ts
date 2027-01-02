// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that corrects a list's name and whether it has a checkbox, without the screen: what it
// opens on, what it sends, what it says of what a list's correction can be refused for, and what
// becomes of it once its list was archived. What holds for every such sheet is in
// correct-member.test.ts, what is sent and kept in kept-list-corrections.test.ts, and the sheet on
// the screen in src/routes/[[campaign]]/setup/correcting-list.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import {
	changeList,
	logInAsJoost,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { changedSince, noSuchList } from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { CorrectListState } from './correct-list.svelte.ts';
import { m } from './paraglide/messages.js';

/** The sheet over the Salt Road's setup in a page loaded now, as its user read it, and what it asked of its page and the server. */
async function sheetOver(notebook: Notebook, server = serving(notebook)) {
	const sent: unknown[] = [];
	const { api, kept, lastDone, page, ...setup } = await rosterPage(
		async (request) => {
			if (request.method === 'PATCH') sent.push(await request.clone().json());
			return server(request);
		},
		() => sessionStorage
	);
	const sheet = new CorrectListState(api, kept, lastDone, page);
	/** Opens the sheet on the list with this id, and gives what it holds. */
	const open = (id = 'quests') => {
		const list = page.content.lists.data.find((each) => each.id === id);
		if (!list) throw new Error(`the setup has no list ${id}`);
		sheet.open(list);
		if (!sheet.inSheet) throw new Error('the sheet is not open');
		return sheet.inSheet.typed;
	};
	/** Opens it with this name typed. */
	const type = (name: string, id?: string) => {
		const typed = open(id);
		typed.name = name;
		return typed;
	};
	/** Has the page read the campaign once more. Gives whether the sheet went. */
	const readAgain = async () => {
		await setup.readAgain();
		return sheet.look();
	};
	/** How often the page was asked to close the sheet, and to read. */
	const asked = () => [page.close.mock.calls.length, page.read.mock.calls.length];
	return { asked, lastDone, open, readAgain, sent, sheet, type };
}

const listIn = ({ lists }: Notebook, id = 'quests') => lists.find((each) => each.id === id);
/** Someone else archives a list, or brings it back. */
function putAway(notebook: Notebook, archived = true, id = 'quests'): void {
	notebook.lists = notebook.lists.map((each) => (each.id === id ? { ...each, archived } : each));
}
const isArchived = m.not_saved_list_archived({ heading: m.campaign_lists_archived() });
const keptToo = (why: string) => `${why} ${m.text_kept()}`;

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheet that corrects a list', { tags: ['small'] }, () => {
	it('opens on the list, saves only what changed, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { asked, lastDone, open, sent, sheet } = await sheetOver(notebook);
		lastDone.sayListAdded('Ships');
		const typed = open();
		expect([typed.name, typed.hasCheckbox, lastDone.ofList]).toEqual(['Quests', true, undefined]);
		typed.hasCheckbox = false;

		await sheet.save();

		expect(sent).toEqual([{ based_on: expect.any(String) as string, has_checkbox: false }]);
		expect(listIn(notebook)).toMatchObject({ name: 'Quests', has_checkbox: false });
		expect(asked()).toEqual([1, 1]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('only closes with nothing corrected', async () => {
		const { asked, open, sent, sheet } = await sheetOver(saltRoad());
		open();

		await sheet.save();

		expect([asked(), sent]).toEqual([[1, 0], []]);
	});

	it('cannot save a name of blanks, the checkbox neither', async () => {
		const { asked, sent, sheet, type } = await sheetOver(saltRoad());
		const typed = type(' ');
		typed.hasCheckbox = false;

		await sheet.save();

		expect([sheet.isReady, sheet.whyNot, asked(), sent]).toEqual([false, undefined, [0, 0], []]);
	});

	it('has what was typed for that list alone, for the user who typed it alone, in a later page too', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		const { open, sheet, type } = await sheetOver(notebook);
		type('Errands');
		sheet.leave();
		expect(open('places').name).toBe('Places');
		logInAsJoost(notebook);
		expect((await sheetOver(notebook)).open().name).toBe('Quests');
		notebook.user = user;

		const later = await sheetOver(notebook);

		expect([later.open('places').name, later.open().name]).toEqual(['Places', 'Errands']);
	});

	it('says that a list is being saved until that has ended, also once the sheet has closed', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		const { sheet, type } = await sheetOver(notebook, async (request) => {
			if (request.method === 'PATCH') await held.promise;
			return server(request);
		});
		type('Errands');
		expect(sheet.saving).toBe(false);

		const saved = sheet.save();
		sheet.leave();

		expect(sheet.saving).toBe(true);
		held.resolve(undefined);
		await saved;
		expect(sheet.saving).toBe(false);
	});

	it('says at the name which list has it, has the campaign read at once, and saves another', async () => {
		const notebook = saltRoad();
		const { asked, sheet, type } = await sheetOver(notebook);
		const typed = type('places');

		await sheet.save();

		expect(sheet.nameTaken).toBe(m.not_saved_list_name({ name: 'Places' }));
		expect([sheet.whyNot, asked()]).toEqual([undefined, [0, 1]]);
		typed.name = 'Errands';
		expect(sheet.nameTaken).toBeUndefined();
		await sheet.save();
		expect(listIn(notebook)?.name).toBe('Errands');
	});

	it('reads once after a taken name when the sheet closed during the save', async () => {
		const { asked, sheet, type } = await sheetOver(saltRoad());
		type('places');

		const saved = sheet.save();
		sheet.leave();
		await saved;

		expect(asked()).toEqual([0, 1]);
	});

	it.each([
		['a list that the server does not have', noSuchList, m.not_saved_list_gone()],
		[
			'an archived campaign',
			(notebook: Notebook) => {
				setArchived(notebook, true);
				return undefined;
			},
			m.not_saved_archived()
		]
	])('says so of %s, and keeps what is typed', async (_, refuse, why) => {
		const notebook = saltRoad();
		const server = serving(notebook);
		const { sheet, type } = await sheetOver(notebook, async (request) =>
			request.method === 'PATCH' ? (refuse(notebook) ?? server(request)) : server(request)
		);
		type('Errands');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(why));
		expect(sheet.inSheet?.typed.name).toBe('Errands');
	});
});

describe('a list that someone else changed meanwhile', { tags: ['small'] }, () => {
	it('has both versions of the name, and says that the checkbox goes along', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook);
		type('Errands').hasCheckbox = false;
		changeList(notebook, 'quests', { name: 'Tasks' });

		await sheet.save();

		expect(sheet.versions).toMatchObject({
			heading: m.versions_name_heading(),
			about: `${m.versions_about()} ${m.versions_checkbox_besides()}`,
			saved: { title: 'Tasks' },
			typed: { title: 'Errands' }
		});
		await sheet.goOnWith('theirs');
		expect(listIn(notebook)).toMatchObject({ name: 'Tasks', has_checkbox: false });
	});

	it('says nothing of a checkbox that was not touched', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook);
		type('Errands');
		changeList(notebook, 'quests', { name: 'Tasks' });

		await sheet.save();

		expect(sheet.versions?.about).toBe(m.versions_about());
	});

	it('can have a name that is taken after the choice, which is then said at the name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook);
		type('Places');
		changeList(notebook, 'quests', { name: 'Tasks' });
		await sheet.save();

		await sheet.goOnWith('mine');

		expect([sheet.versions, sheet.whyNot]).toEqual([undefined, undefined]);
		expect(sheet.nameTaken).toBe(m.not_saved_list_name({ name: 'Places' }));
		expect(listIn(notebook)?.name).toBe('Tasks');
	});

	it('has nothing to choose about a checkbox that kept changing, and says so until the next save', async () => {
		const notebook = saltRoad();
		const server = serving(notebook);
		// Two others turn it, one before each of the two tries that a save makes.
		const turned = [false, true];
		const { open, sheet } = await sheetOver(notebook, async (request) => {
			const now = request.method === 'PATCH' ? turned.shift() : undefined;
			return now === undefined
				? server(request)
				: changedSince(`turned-to-${String(now)}`, { has_checkbox: now });
		});
		open().hasCheckbox = false;

		await sheet.save();

		expect(sheet.versions).toBeUndefined();
		expect(sheet.whyNot).toBe(keptToo(m.list_checkbox_changed()));
	});
});

describe('a list that is no longer in use', { tags: ['small'] }, () => {
	it('is said to be archived, and where it is, once that is read, sends nothing, and can be saved once it is in use again', async () => {
		const notebook = saltRoad();
		const { asked, readAgain, sent, sheet, type } = await sheetOver(notebook);
		type('Errands');
		putAway(notebook);

		expect(await readAgain()).toBe(false);

		expect([sheet.whyNot, sheet.isReady]).toEqual([keptToo(isArchived), false]);
		await sheet.save();
		expect([sent, asked()]).toEqual([[], [0, 0]]);
		putAway(notebook, false);
		await readAgain();
		expect([sheet.whyNot, sheet.isReady]).toEqual([undefined, true]);
		await sheet.save();
		expect(listIn(notebook)?.name).toBe('Errands');
	});

	it('is not said to be archived when the campaign does not have it at all', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Errands');
		notebook.lists = notebook.lists.filter(({ id }) => id !== 'quests');

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_list_gone()));
	});

	it('leaves Save as it is while a save that was sent before is under way', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		const { readAgain, sent, sheet, type } = await sheetOver(notebook, async (request) => {
			if (request.method !== 'PATCH') return server(request);
			await held.promise;
			throw new TypeError('connection lost');
		});
		type('Errands');
		const saving = sheet.save();
		putAway(notebook);

		await readAgain();

		expect([sheet.isReady, sheet.whyNot]).toEqual([true, undefined]);
		await sheet.save();
		held.resolve(undefined);
		await saving;
		expect(sent).toHaveLength(1);
		expect([sheet.isReady, sheet.whyNot]).toEqual([false, keptToo(isArchived)]);
	});

	it('takes the sheet along when nothing is corrected in it', async () => {
		const notebook = saltRoad();
		const { asked, open, readAgain, sheet } = await sheetOver(notebook);
		open();
		putAway(notebook);

		expect(await readAgain()).toBe(true);

		expect([sheet.inSheet, asked()]).toEqual([undefined, [0, 0]]);
	});

	it('leaves the sheet when another list went', async () => {
		const notebook = saltRoad();
		const { open, readAgain } = await sheetOver(notebook);
		open();
		putAway(notebook, true, 'places');

		expect(await readAgain()).toBe(false);
	});

	it('asks for no other name, which would not help', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Places');
		await sheet.save();
		putAway(notebook);

		await readAgain();

		expect(sheet.nameTaken).toBeUndefined();
		expect(sheet.whyNot).toBe(keptToo(isArchived));
	});

	it('lets the user choose between both versions, and saves neither', async () => {
		const notebook = saltRoad();
		const { readAgain, sent, sheet, type } = await sheetOver(notebook);
		type('Errands').hasCheckbox = false;
		changeList(notebook, 'quests', { name: 'Tasks' });
		await sheet.save();
		putAway(notebook);
		await readAgain();
		expect(sheet.whyNot).toBeUndefined();
		// Nor does it say that the checkbox is saved either way.
		expect(sheet.versions?.about).toBe(m.versions_about());

		await sheet.goOnWith('mine');

		expect(sent).toHaveLength(1);
		expect(sheet.whyNot).toBe(keptToo(isArchived));
		expect(sheet.inSheet?.typed.name).toBe('Errands');
	});

	it('says no more that the campaign was archived once a read finds it in use', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Errands');
		setArchived(notebook, true);
		await sheet.save();
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		setArchived(notebook, false);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
	});

	it('says of an archived campaign that it is, which comes first', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Errands');
		putAway(notebook);
		setArchived(notebook, true);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
	});
});
