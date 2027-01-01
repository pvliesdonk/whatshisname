// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet in which an admin corrects the name of any campaign, without the screen: what it does with
// a number that was typed beside the name on Campaign setup, which it does not show. What it does as
// that one does is in correct-campaign.test.ts, and the sheet on its screen in
// src/routes/[[campaign]]/campaigns/[[shown]]/renaming-any-campaign.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { CorrectAnyNameState } from './correct-any-name.svelte.ts';
import { m } from './paraglide/messages.js';

/** The sheet, open, in a page of the Salt Road loaded now. */
async function openSheet() {
	const notebook = saltRoad();
	const { api, kept, lastDone, page, readAgain } = await rosterPage(
		serving(notebook),
		() => sessionStorage
	);
	const sheet = new CorrectAnyNameState(api, kept, lastDone, page);
	sheet.open();
	if (!sheet.inSheet) throw new Error('the sheet is not open');
	return { notebook, readAgain, sheet, typed: sheet.inSheet.typed };
}

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheet that corrects the name of any campaign', { tags: ['small'] }, () => {
	it('saves nothing while another number is typed, says so, and saves the name once that is taken back', async () => {
		const { notebook, sheet, typed } = await openSheet();
		typed.name = 'The Silk Road';
		typed.firstSessionNumber = '5';

		await sheet.save();

		expect(notebook.campaignCorrections).toEqual([]);
		expect(sheet.whyNot).toBe(m.one_campaign_number_typed());

		typed.firstSessionNumber = '1';
		expect(sheet.whyNot).toBeUndefined();
		await sheet.save();

		expect(notebook.campaignCorrections.map(({ of }) => of)).toEqual([{ name: 'The Silk Road' }]);
	});

	it('throws the number away with the name', async () => {
		const { sheet, typed } = await openSheet();
		typed.name = 'The Silk Road';
		typed.firstSessionNumber = 'five';

		sheet.discard();

		expect([typed.isBlank, sheet.whyNot]).toEqual([true, undefined]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('says first that the campaign is archived, in which neither can be saved', async () => {
		const { notebook, readAgain, sheet, typed } = await openSheet();
		typed.firstSessionNumber = '5';
		setArchived(notebook, true);
		await readAgain();

		expect(sheet.whyNot).toContain(m.not_saved_archived());
	});
});
