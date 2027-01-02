// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that corrects a campaign's name and the number of its first session, without the screen:
// what it opens on, what it sends, and what it says of what a campaign's correction can be refused
// for. The words for what someone else changed are in campaign-versions.test.ts. What holds for every
// such sheet is in correct-member.test.ts, what is sent and kept in kept-campaign-corrections.test.ts,
// and the sheet on the screen in src/routes/[[campaign]]/setup/, in correcting-campaign.svelte.test.ts
// and correcting-first-session.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import {
	logInAsJoost,
	nameCampaign,
	renumber,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { CorrectCampaignState } from './correct-campaign.svelte.ts';
import { m } from './paraglide/messages.js';

/** The sheet over the Salt Road's setup in a page loaded now, as its user read it, and what it asked of its page. */
async function sheetOver(notebook: Notebook) {
	const { api, kept, lastDone, page, ...setup } = await rosterPage(
		serving(notebook),
		() => sessionStorage
	);
	const sheet = new CorrectCampaignState(api, kept, lastDone, page);
	/** Opens the sheet, and gives what it holds. */
	const open = () => {
		sheet.open();
		if (!sheet.inSheet) throw new Error('the sheet is not open');
		return sheet.inSheet.typed;
	};
	/** Opens it with this name typed. */
	const type = (name: string) => {
		const typed = open();
		typed.name = name;
		return typed;
	};
	/** Has the page read the campaign once more. */
	const readAgain = async () => {
		await setup.readAgain();
		return sheet.look();
	};
	/** How often the page was asked to close the sheet, and to read. */
	const asked = () => [page.close.mock.calls.length, page.read.mock.calls.length];
	return { asked, lastDone, open, readAgain, sheet, type };
}

const nameIn = ({ campaigns: [campaign] }: Notebook) => campaign?.name;
const keptToo = (why: string) => `${why} ${m.text_kept()}`;

afterEach(() => {
	sessionStorage.clear();
});

describe("the sheet that corrects a campaign's name", { tags: ['small'] }, () => {
	it('opens on the name, saves another and nothing else, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { asked, lastDone, open, sheet } = await sheetOver(notebook);
		lastDone.sayBroughtBack();
		const typed = open();
		expect([typed.name, lastDone.broughtBack]).toEqual(['The Salt Road', undefined]);
		typed.name = 'The Silk Road';

		await sheet.save();

		expect(notebook.campaignCorrections.map(({ of }) => of)).toEqual([{ name: 'The Silk Road' }]);
		expect(asked()).toEqual([1, 1]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('begins from the name as it was read last', async () => {
		const notebook = saltRoad();
		const { open, readAgain, sheet } = await sheetOver(notebook);
		open();
		sheet.leave();
		nameCampaign(notebook, 'The Old Road');
		await readAgain();
		const typed = open();
		expect(typed.name).toBe('The Old Road');
		typed.name = 'The Silk Road';

		await sheet.save();

		expect([nameIn(notebook), sheet.versions]).toEqual(['The Silk Road', undefined]);
	});

	it('goes on with what was typed in an earlier page, for the user who typed it alone', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		(await sheetOver(notebook)).type('The Silk Road');
		logInAsJoost(notebook);
		expect((await sheetOver(notebook)).open().name).toBe('The Salt Road');
		notebook.user = user;

		expect((await sheetOver(notebook)).open().name).toBe('The Silk Road');
	});

	it.each([
		[
			'the same name',
			(notebook: Notebook) => {
				nameCampaign(notebook, 'The Silk Road');
			}
		],
		[
			'another first number',
			(notebook: Notebook) => {
				renumber(notebook, 0);
			}
		]
	])('has nothing to choose once someone else gave the campaign %s', async (_, change) => {
		const notebook = saltRoad();
		const { asked, sheet, type } = await sheetOver(notebook);
		type('The Silk Road');
		change(notebook);
		const number = notebook.campaigns[0]?.first_session_number;

		await sheet.save();

		expect([sheet.versions, sheet.whyNot, asked()[0]]).toEqual([undefined, undefined, 1]);
		expect(notebook.campaigns[0]).toMatchObject({
			name: 'The Silk Road',
			first_session_number: number
		});
	});

	it('says what someone else made of the number too, in both versions and once that choice is closed', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook);
		const typed = type('The Silk Road');
		typed.firstSessionNumber = '0';
		renumber(notebook, 4);

		await sheet.save();

		expect(sheet.versions).toMatchObject({
			heading: m.versions_number_heading(),
			saved: { number: m.campaign_first_number({ number: 4 }) },
			typed: { number: m.campaign_first_number({ number: 0 }) }
		});
		expect(sheet.whyNot).toBeUndefined();
		sheet.stopChoosing();
		const changed = m.campaign_number_changed({ number: 4 });
		expect(sheet.whyNot).toBe(keptToo(`${changed} ${m.correct_choose()}`));
		// A number that cannot be sent leaves nothing to choose.
		typed.firstSessionNumber = '-1';
		expect(sheet.whyNot).toBe(keptToo(changed));
	});

	it('corrects nothing as someone else, and says so until its user is back', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('The Silk Road');
		logInAsJoost(notebook);

		await sheet.save();

		expect(nameIn(notebook)).toBe('The Salt Road');
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_another_user()));
		notebook.user = user;
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
	});

	it('says no more that the campaign was archived once a read finds it in use', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('The Silk Road');
		setArchived(notebook, true);
		await sheet.save();
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		setArchived(notebook, false);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
	});

	it('is refused in an archived campaign, and says why', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook);
		type('The Silk Road');
		setArchived(notebook, true);

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		expect(nameIn(notebook)).toBe('The Salt Road');
	});
});
