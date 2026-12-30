// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that adds a member, without the screen: what it opens on, what it says of a save that
// failed, and what the screen is asked for. What is sent is in new-member.test.ts, and the sheet on
// the roster in src/routes/[[campaign]]/roster/adding-member.svelte.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { refused } from '../../tests/support/storage.ts';
import { AddMemberState } from './add-member.svelte.ts';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';

/**
 * The sheet over the Salt Road's roster in a page loaded now, as Zoë read it, and what it asked of
 * its page. `reload` gives the same in a page loaded after this one.
 */
async function sheetOver(
	notebook: Notebook,
	server: (request: Request) => Promise<Response> = serving(notebook),
	storage: () => Storage = () => sessionStorage
) {
	const { api, reader } = await readCampaign(server);
	const { content } = reader.open;
	if (!content) throw new Error('the campaign was not read');
	const page = { content, read: vi.fn<() => void>(), close: vi.fn<() => void>() };
	const lastDone = new LastDone(() => page.content);
	const kept = new KeptCampaigns(storage, () => Promise.resolve(undefined));
	const sheet = new AddMemberState(api, kept, lastDone, page);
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
		await reader.read();
		if (reader.open.content) page.content = reader.open.content;
		return sheet.look();
	};
	const reload = () => sheetOver(notebook, server, storage);
	return { lastDone, page, readAgain, reload, sheet, type };
}

const names = ({ members }: Notebook) => members.map(({ name }) => name);
const keptToo = (why: string) => `${why} ${m.text_kept()}`;

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheet that adds a member', { tags: ['small'] }, () => {
	it('adds them, says so by the name the server has, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { lastDone, page, sheet, type } = await sheetOver(notebook);
		type('Noor');

		await sheet.save();

		expect(names(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		expect(lastDone.memberAdded).toBe(m.member_added({ name: 'Noor' }));
		expect([page.close, page.read].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
	});

	it('opens on what was typed, and says no more who was added before', async () => {
		const { lastDone, sheet, type } = await sheetOver(saltRoad());
		type('Noor');
		await sheet.save();
		type('Nour');
		sheet.closed();
		expect(sheet.inSheet).toBeUndefined();

		sheet.open();

		expect(sheet.inSheet?.name).toBe('Nour');
		expect(lastDone.memberAdded).toBeUndefined();
	});

	it('says why it failed until it is sent again, and reads nothing for that', async () => {
		const { page, sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		type('Noor');
		expect(sheet.whyNot).toBeUndefined();

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
		const again = sheet.save();
		expect(sheet.whyNot).toBeUndefined();
		// Chosen twice.
		await sheet.save();
		expect(page.read).not.toHaveBeenCalled();
		await again;
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('names the member that an earlier try added, also in a later page, and has the campaign read', async () => {
		const notebook = saltRoad();
		const { page, reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Noor');
		await sheet.save();
		typed.name = 'Nour';

		await sheet.save();

		const why = keptToo(m.not_saved_member_before({ name: 'Noor' }));
		expect(sheet.whyNot).toBe(why);
		expect(page.read).toHaveBeenCalledOnce();
		const later = await reload();
		later.sheet.open();
		expect(later.sheet.whyNot).toBe(why);
	});

	it('says in a later page of a try after that one only that it was not confirmed', async () => {
		const notebook = saltRoad();
		const server = losingFirstAnswer(notebook);
		let isDown = false;
		const { reload, sheet, type } = await sheetOver(notebook, (request) =>
			isDown && request.method === 'POST' ? Promise.reject(new TypeError()) : server(request)
		);
		const typed = type('Noor');
		await sheet.save();
		typed.name = 'Nour';
		await sheet.save();
		isDown = true;
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));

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
		type('Noor');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_elsewhere()));
	});

	it('says nothing of a name that was emptied after a failed try', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		const typed = type('Noor');
		await sheet.save();

		typed.name = ' ';

		expect(sheet.whyNot).toBeUndefined();
	});

	it('does not say that a name is kept in a browser that refuses', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()), refused);
		type('Noor');

		await sheet.save();

		expect(sheet.whyNot).toBe(m.server_unreachable());
	});

	it('adds nobody as someone else, and says so until its user is back', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Noor');
		logInAsJoost(notebook);

		await sheet.save();

		expect(names(notebook)).toEqual(['Joost', 'Zoë']);
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_another_user()));
		notebook.user = user;
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it.each([
		['before it was sent', 0],
		['after a try that may have arrived', 1]
	])('leaves nothing of what is thrown away %s, and reads %i times for it', async (_, reads) => {
		const { page, sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		type('Noor');
		if (reads > 0) await sheet.save();

		sheet.discard();

		expect(sheet.inSheet?.isBlank).toBe(true);
		expect(sessionStorage).toHaveLength(0);
		expect(page.read).toHaveBeenCalledTimes(reads);
	});

	it('goes with nothing typed in it, and stays with a name, once the campaign is archived', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		const typed = type('');
		expect(await readAgain()).toBe(false);
		expect(sheet.inSheet).toBe(typed);
		typed.name = 'Noor';
		setArchived(notebook, true);

		expect(await readAgain()).toBe(false);

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		expect(names(notebook)).toEqual(['Joost', 'Zoë']);
		typed.name = '';
		expect(sheet.inSheet).toBe(typed);
		expect(await readAgain()).toBe(true);
		expect(sheet.inSheet).toBeUndefined();
	});
});
