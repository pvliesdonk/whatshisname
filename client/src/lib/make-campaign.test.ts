// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet in which an admin makes a campaign, without the screen: what it opens on, what it says
// of a save that failed, and what the screen is asked for. What is sent is in new-campaign.test.ts,
// what the browser keeps in kept-campaigns-to-make.test.ts, and the first member's user in
// user-to-add.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SANNE } from '../../tests/support/adding-members.ts';
import {
	logInAsJoost,
	losingFirstAnswer,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { adminsNotebook, askingToMake, madeIn } from '../../tests/support/making-campaigns.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { refused } from '../../tests/support/storage.ts';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { MakeCampaignState } from './make-campaign.svelte.ts';
import { m } from './paraglide/messages.js';

/** The sheet of Zoë, an admin, in a page loaded now, and what it asked of its page and its server. */
function sheetOn(
	notebook: Notebook,
	server: (request: Request) => Promise<Response> = serving(notebook),
	storage: () => Storage = () => sessionStorage
) {
	const asked: string[] = [];
	const { api, sent } = askingToMake((request) => {
		asked.push(`${request.method} ${new URL(request.url).pathname}`);
		return server(request);
	});
	const kept = new KeptCampaigns(storage, () => Promise.resolve(undefined));
	const page = { user: 'user-zoe', read: vi.fn<() => void>(), close: vi.fn<() => void>() };
	const sheet = new MakeCampaignState(api, kept, page);
	/** Opens the sheet with Sanne and her user as the first member of a campaign with this name. */
	const type = (name: string) => {
		sheet.open();
		const typed = sheet.inSheet;
		if (!typed) throw new Error('the sheet is not open');
		typed.name = name;
		typed.firstMember.name = 'Sanne';
		typed.firstMember.user = SANNE;
		return typed;
	};
	return { asked, page, sent, sheet, type };
}

const keptToo = (why: string) => `${why} ${m.text_kept()}`;
/** How often the page was asked to close the sheet, and to read. */
const timesAsked = ({ close, read }: ReturnType<typeof sheetOn>['page']) =>
	[close, read].map(({ mock }) => mock.calls.length);
/** A server whose next answer to a campaign to make is this one. */
const answering =
	(notebook: Notebook, answer: () => Response | Promise<Response>) =>
	(request: Request): Promise<Response> =>
		request.method === 'POST' ? Promise.resolve(answer()) : serving(notebook)(request);

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	sessionStorage.clear();
});

describe('the sheet that makes a campaign', { tags: ['small'] }, () => {
	it('makes it, gives it, closes, and has the campaigns read again', async () => {
		const notebook = adminsNotebook();
		const { page, sheet, type } = sheetOn(notebook);
		type('Low Tide');

		const made = await sheet.save();

		expect(madeIn(notebook)).toEqual([['Low Tide', 'Sanne', 'user-sanne']]);
		expect(made).toMatchObject({ id: 'made-campaign-0', name: 'Low Tide' });
		expect(timesAsked(page)).toEqual([1, 1]);
	});

	it('opens on what was typed, until Cancel throws it away', () => {
		const { page, sheet, type } = sheetOn(adminsNotebook());
		type('Low Tide');
		sheet.closed();
		expect(sheet.inSheet).toBeUndefined();

		sheet.open();
		expect(sheet.inSheet?.name).toBe('Low Tide');
		sheet.discard();
		sheet.closed();
		sheet.open();

		expect(sheet.inSheet?.isBlank).toBe(true);
		expect(sheet.isReady).toBe(false);
		expect(page.read).not.toHaveBeenCalled();
	});

	it('sends nothing before everything is there', async () => {
		const { asked, sheet, type } = sheetOn(adminsNotebook());
		type(' ');

		expect(sheet.isReady).toBe(false);
		expect(await sheet.save()).toBeUndefined();

		expect(asked).toEqual([]);
	});

	it('sends nothing while the names of a user whom the browser kept came in only just now', async () => {
		sheetOn(adminsNotebook()).type('Low Tide');
		const { sent, sheet } = sheetOn(adminsNotebook());
		sheet.open();

		await sheet.user.recognise();

		expect([sheet.inSheet?.isReady, sheet.isReady]).toEqual([true, false]);
		await sheet.save();
		expect(sent).toEqual([]);
		vi.runAllTimers();
		expect(sheet.isReady).toBe(true);
	});

	it('says why it failed until it is sent again, which makes no second campaign', async () => {
		const notebook = adminsNotebook();
		const { page, sheet, type } = sheetOn(notebook, losingFirstAnswer(notebook));
		type('Low Tide');
		expect(sheet.whyNot).toBeUndefined();

		expect(await sheet.save()).toBeUndefined();

		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));
		expect(timesAsked(page)).toEqual([0, 0]);
		const again = sheet.save();
		expect(sheet.whyNot).toBeUndefined();
		// Chosen twice.
		expect(await sheet.save()).toBeUndefined();
		expect(timesAsked(page)).toEqual([0, 0]);
		await again;
		expect(timesAsked(page)).toEqual([1, 1]);
		expect(madeIn(notebook)).toHaveLength(1);
	});

	it('does not say that the browser keeps what it refused to keep', async () => {
		const notebook = adminsNotebook();
		const { sheet, type } = sheetOn(notebook, losingFirstAnswer(notebook), refused);
		type('Low Tide');

		await sheet.save();

		expect(sheet.whyNot).toBe(m.server_unreachable());
	});

	it('says that an earlier try did make a campaign, also in a later page, and has the campaigns read', async () => {
		const notebook = adminsNotebook();
		const { page, sheet, type } = sheetOn(notebook, losingFirstAnswer(notebook));
		const typed = type('Low Tide');
		await sheet.save();
		typed.name = 'High Tide';

		await sheet.save();

		// Zoë is not part of it, so the server gives no name.
		const why = keptToo(m.not_saved_campaign_before_unnamed());
		expect(sheet.whyNot).toBe(why);
		expect(timesAsked(page)).toEqual([0, 1]);
		expect(typed.name).toBe('High Tide');
		const later = sheetOn(notebook).sheet;
		later.open();
		expect(later.whyNot).toBe(why);
	});

	it('names the campaign that an earlier try made, when the server does', async () => {
		const notebook = adminsNotebook();
		const [campaign] = notebook.campaigns;
		const { sheet, type } = sheetOn(
			notebook,
			answering(notebook, () => savedBefore(campaign ?? null))
		);
		type('Low Tide');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_campaign_before({ name: 'The Salt Road' })));
	});

	it('says in a later page that the last try was not confirmed, and not to try again while something is missing', async () => {
		const notebook = adminsNotebook();
		const before = sheetOn(notebook, losingFirstAnswer(notebook));
		before.type('Low Tide');
		await before.sheet.save();

		const { sheet } = sheetOn(notebook);
		sheet.open();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed_yet()));
		await sheet.user.recognise();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('says that the user is not there any more, and reads the users again and no campaign', async () => {
		const notebook = adminsNotebook();
		notebook.usersToLink = [];
		const { asked, page, sheet, type } = sheetOn(notebook);
		const typed = type('Low Tide');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_no_user_to_make({ user: 'Sanne Vos' })));
		expect([typed.name, typed.firstMember.name]).toEqual(['Low Tide', 'Sanne']);
		expect(sheet.isReady).toBe(false);
		expect(asked.at(-1)).toBe('GET /api/admin/users');
		expect(page.read).not.toHaveBeenCalled();
	});

	it('says that only an admin may, and has read who the user is', async () => {
		const notebook = adminsNotebook();
		const { page, sheet, type } = sheetOn(notebook);
		const typed = type('Low Tide');
		notebook.user = { ...notebook.user, is_admin: false };

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.only_an_admin()));
		expect(typed.name).toBe('Low Tide');
		expect(timesAsked(page)).toEqual([0, 1]);
	});

	it('says that someone else is logged in, until a read finds the admin again', async () => {
		const notebook = adminsNotebook();
		const admin = notebook.user;
		const { page, sent, sheet, type } = sheetOn(notebook);
		type('Low Tide');
		logInAsJoost(notebook);

		await sheet.save();

		expect(sent).toEqual([]);
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_another_user()));
		expect(page.read).not.toHaveBeenCalled();
		notebook.user = admin;
		sheet.look();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('has the campaigns read when what is thrown away may have arrived', async () => {
		const notebook = adminsNotebook();
		const { page, sheet, type } = sheetOn(notebook, losingFirstAnswer(notebook));
		type('Low Tide');
		await sheet.save();

		sheet.discard();

		expect(sheet.inSheet?.isBlank).toBe(true);
		expect(sheet.whyNot).toBeUndefined();
		expect(timesAsked(page)).toEqual([0, 1]);
	});

	it('has the campaigns read when another tab changed what is typed meanwhile, and sends nothing', async () => {
		const notebook = adminsNotebook();
		const { page, sent, sheet, type } = sheetOn(notebook);
		type('Low Tide');
		sheetOn(notebook).type('High Tide');

		expect(await sheet.save()).toBeUndefined();

		expect(sent).toEqual([]);
		expect(sheet.inSheet?.name).toBe('High Tide');
		expect(timesAsked(page)).toEqual([0, 1]);
	});
});
