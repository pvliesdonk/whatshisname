// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Letters that the page puts in a field can be undone, which only a browser keeps
// (docs/design/reference/text-input-events.md, Letters put in by a script).

import { expect, test, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { replaceLetters } from '#lib/view/replace-letters.ts';
import {
	giveEntities,
	giveJournal,
	giveSessions,
	latestSession,
	servedCampaign
} from './campaign.ts';

/** The bar's field in an entity's panel, with this text, and the caret after so many of its letters. */
async function fieldWith(page: Page, text: string, caret: number) {
	const [list] = (await servedCampaign(page.request)).lists;
	const mill = {
		id: 'mill',
		list_id: list.id,
		title: 'The Old Mill',
		summary: '',
		parent_id: null,
		latest_session_number: 3
	};
	await giveEntities(page, [mill]);
	await giveSessions(page, [latestSession(3)]);
	await giveJournal(page, mill, []);
	await page.goto('/#/mill');
	const field = page.getByRole('textbox', { name: m.bar_label() });
	await field.fill(text);
	await field.evaluate((area: HTMLTextAreaElement, at) => {
		area.setSelectionRange(at, at);
	}, caret);
	return field;
}

test(
	'letters put in place of typed ones are undone in one step, back to what was typed',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await fieldWith(page, 'Ask  now', 4);
		await field.pressSequentially('@fe');

		await field.evaluate(replaceLetters, { start: 4, end: 8, text: '@The ferry ' });

		await expect(field).toHaveValue('Ask @The ferry now');
		await field.pressSequentially('just');
		await expect(field).toHaveValue('Ask @The ferry justnow');
		await field.press('ControlOrMeta+z');
		await expect(field).toHaveValue('Ask @The ferry now');
		await field.press('ControlOrMeta+z');
		await expect(field).toHaveValue('Ask @fe now');
	}
);

test(
	'letters put in while a word is composed take its place, with none lost or doubled',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit: Playwright composes by the DevTools protocol, which that has not got.
		test.skip(browserName !== 'chromium', 'only Chromium can be told to compose');
		const field = await fieldWith(page, 'Ask  now', 4);
		await field.pressSequentially('@');
		const devtools = await page.context().newCDPSession(page);
		for (const text of ['f', 'fe'])
			await devtools.send('Input.imeSetComposition', {
				text,
				selectionStart: text.length,
				selectionEnd: text.length
			});
		await expect(field).toHaveValue('Ask @fe now');

		await field.evaluate(replaceLetters, { start: 4, end: 8, text: '@The ferry ' });
		await devtools.send('Input.imeSetComposition', {
			text: 'j',
			selectionStart: 1,
			selectionEnd: 1
		});
		await devtools.send('Input.insertText', { text: 'just ' });

		await expect(field).toHaveValue('Ask @The ferry just now');
	}
);
