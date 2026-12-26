// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The list of entities that a sheet's field offers for an @: that it is in sight and in reach
// of the keyboard, a finger and a screen reader. axe leaves undecided whether a keyboard reaches
// what its box has scrolled out of sight; the tests here answer that
// (docs/design/reference/quality-floor-checks.md, axe-core).

import { expect, test, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { entry } from '../tests/support/campaign.ts';
import {
	giveEntities,
	giveJournal,
	giveMatches,
	giveSessions,
	latestSession,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

/** A phone's window, above a keyboard too (#548), on its side, and a tablet's. */
const WINDOWS = [
	{ width: 411, height: 800 },
	{ width: 411, height: 334 },
	{ width: 800, height: 360 },
	{ width: 1280, height: 800 }
];

/** As many as are offered at most. */
const TITLES = Array.from({ length: 20 }, (_, at) => `The hooded stranger ${String(at + 1)}`);
const LAST = '@The hooded stranger 20';

/** Has the campaign hold the twenty, the first with this text in its journal, and any title match them. */
async function giveTwenty(page: Page, text = 'Gone by morning.'): Promise<void> {
	const [list] = (await servedCampaign(page.request)).lists;
	const entities = TITLES.map((title, at) => ({
		id: `stranger-${String(at + 1)}`,
		list_id: list.id,
		title,
		summary: '',
		latest_session_number: at === 0 ? null : at
	}));
	await giveEntities(page, entities);
	await giveMatches(page, entities);
	await giveSessions(page, [latestSession(3)]);
	if (entities[0]) await giveJournal(page, entities[0], [entry(3, text)]);
}

async function openNew(page: Page, text: string): Promise<Locator> {
	await giveTwenty(page);
	await page.goto('/');
	await page.getByRole('button', { name: m.add_entity() }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The hooded str');
	await expect(sheet.getByRole('listitem')).toHaveCount(TITLES.length);
	const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
	await field.fill(text);
	return field;
}

/** Opens each sheet that has a field for an entry's text, with this text in it. */
const SHEETS = {
	'the sheet that adds an entity': openNew,
	'the sheet that writes on an entity': async (page: Page, text: string) => {
		await openNew(page, '');
		await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click();
		const field = page.getByRole('dialog').getByRole('textbox', { name: m.bar_label() });
		await field.fill(text);
		return field;
	},
	'the sheet that corrects an entry': async (page: Page, text: string) => {
		await giveTwenty(page, text);
		await page.goto('/#/stranger-1');
		await page.getByRole('button', { name: m.entry_correct_session({ number: 3 }) }).click();
		return page.getByRole('dialog').getByRole('textbox', { name: m.correct_entry_text() });
	}
};

/** What the list offers, apart from the choices of a sheet's own field for the list. */
const optionsOf = (page: Page) => page.getByRole('listbox').getByRole('option');

/** Opens a sheet's field on this text, and types an @ at its end. */
async function typeAt(page: Page, where: keyof typeof SHEETS, text = 'Ask '): Promise<Locator> {
	const field = await SHEETS[where](page, text);
	await field.press('ControlOrMeta+End');
	await field.pressSequentially('@');
	await expect(optionsOf(page)).toHaveCount(TITLES.length);
	await settled(page);
	return field;
}

/** Whether an entity's row is whole in sight: within its list and the window, above Cancel, with nothing over it. */
async function isInSight(row: Locator): Promise<boolean> {
	const cancel = await row.page().getByRole('button', { name: m.sheet_cancel() }).boundingBox();
	if (!cancel) throw new Error('no Cancel');
	return row.evaluate((node, above) => {
		const list = node.closest('[role=listbox]');
		if (!list) throw new Error('not in the list');
		// Within the list's border.
		const from = list.getBoundingClientRect().top + list.clientTop;
		const to = Math.min(from + list.clientHeight, above, innerHeight);
		const { top, bottom, left, right } = node.getBoundingClientRect();
		const isSeen = (y: number) => node.contains(document.elementFromPoint((left + right) / 2, y));
		// To the hundredth of a pixel, and not on the row's last one, where Chromium can find the
		// next row at a phone's pixel ratio.
		const isWhole = top >= from - 0.01 && bottom <= to + 0.01;
		return isWhole && isSeen(top + 2) && isSeen(bottom - 2);
	}, cancel.y);
}

/** Whether the line with the @ is in sight in the sheet, clear of the list. */
function isLineInSight(page: Page): Promise<boolean> {
	return page.getByRole('dialog').evaluate((sheet) => {
		const line = sheet.querySelector('[data-asked]')?.getBoundingClientRect();
		const said = sheet.querySelector('[role=listbox]')?.previousElementSibling;
		if (!line || !said) throw new Error('nothing is offered');
		return (
			line.top >= sheet.getBoundingClientRect().top &&
			line.bottom <= said.getBoundingClientRect().top
		);
	});
}

const LONG = 'He paid in old coins that nobody knew.\n'.repeat(12);

for (const { width, height } of WINDOWS)
	for (const where of Object.keys(SHEETS) as (keyof typeof SHEETS)[])
		test(
			`the arrows bring each entity into sight above the buttons, with the line of the @, in ${where} at ${String(width)} × ${String(height)}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.setViewportSize({ width, height });
				const field = await typeAt(page, where, LONG);
				await expect.poll(() => isLineInSight(page)).toBe(true);

				await field.press('ArrowUp');

				const selected = optionsOf(page).and(page.getByRole('option', { selected: true }));
				await expect(selected).toContainText(LAST);
				await expect.poll(() => isInSight(selected)).toBe(true);
				expect(await isLineInSight(page)).toBe(true);
				for (const title of [...TITLES, TITLES[0]]) {
					await field.press('ArrowDown');
					await expect(selected).toHaveCount(1);
					await expect(selected.getByText(`@${String(title)}`, { exact: true })).toBeVisible();
					expect(await isInSight(selected), title).toBe(true);
				}
				await expect(field).toBeFocused();
				expect(await isLineInSight(page)).toBe(true);
			}
		);

for (const where of Object.keys(SHEETS) as (keyof typeof SHEETS)[]) {
	test(
		`the line of the @ stays in sight when the window changes with the list open, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 411, height: 800 });
			await typeAt(page, where, LONG);

			for (const height of [334, 800, 420]) {
				await page.setViewportSize({ width: 411, height });
				await expect.poll(() => page.evaluate(() => innerHeight)).toBe(height);
				await expect.poll(() => isLineInSight(page), String(height)).toBe(true);
			}
		}
	);

	test(
		`Tab goes from the field past the list to the next control and back, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);

			await page.keyboard.press('Tab');
			await expect(page.getByRole('button', { name: m.sheet_cancel() })).toBeFocused();
			await expect(page.getByRole('listbox')).toHaveCount(0);

			await page.keyboard.press('Shift+Tab');
			await expect(field).toBeFocused();
		}
	);

	test(
		`Esc closes the list and then the sheet, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);

			await field.press('Escape');
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(field).toBeFocused();

			await field.press('Escape');
			await expect(page.getByRole('dialog')).toHaveCount(0);
		}
	);

	test(
		`a tap on an entity mentions it and leaves the field its focus, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);
			await field.evaluate((area) => {
				area.addEventListener('blur', () => {
					area.setAttribute('data-left', '');
				});
			});

			await optionsOf(page).nth(1).tap();

			await expect(field).toHaveValue('Ask @The hooded stranger 2 ');
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(field).toBeFocused();
			await expect(field).not.toHaveAttribute('data-left');
		}
	);
}

test(
	'the field gets the focus of a row that another answer takes away, and the list stays',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeAt(page, 'the sheet that corrects an entry');
		const answer = Promise.withResolvers<undefined>();
		const [list] = (await servedCampaign(page.request)).lists;
		await giveMatches(page, [
			{
				id: 'stranger-1',
				list_id: list.id,
				title: 'The hooded stranger 1',
				summary: '',
				latest_session_number: null
			}
		]);
		await page.route('**/api/campaigns/*/title_matches?*', async (route) => {
			await answer.promise;
			await route.fallback();
		});
		await field.pressSequentially('t');
		await optionsOf(page).last().focus();
		answer.resolve(undefined);

		await expect(optionsOf(page)).toHaveCount(1);
		await expect(field).toBeFocused();
	}
);

test(
	'a screen reader finds each entity by its name, in order, with the selected one, and can press it',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeAt(page, 'the sheet that corrects an entry');
		await field.press('ArrowDown');
		await field.press('ArrowDown');

		const list = page.getByRole('listbox', { name: m.mention_offer(), exact: true });
		const rows = (await list.ariaSnapshot()).split('\n').filter((row) => /^\s+- option/.test(row));
		expect(rows).toHaveLength(TITLES.length);
		for (const [at, title] of TITLES.entries()) expect(rows[at]).toContain(`"@${title} `);
		expect(rows.map((row) => row.includes('[selected]')).indexOf(true)).toBe(1);
		expect(rows.filter((row) => row.includes('[selected]'))).toHaveLength(1);
		const places = await optionsOf(page).evaluateAll((all) =>
			all.map((row) => `${String(row.ariaPosInSet)} of ${String(row.ariaSetSize)}`)
		);
		expect(places).toEqual(TITLES.map((_, at) => `${String(at + 1)} of ${String(TITLES.length)}`));
		const second = await optionsOf(page).nth(1).getAttribute('id');
		await expect(field).toHaveAttribute('aria-activedescendant', String(second));

		// As one does that gives a row focus and then presses it, without a pointer.
		const last = optionsOf(page).last();
		await last.focus();
		await last.dispatchEvent('click');

		await expect(field).toHaveValue(`Ask ${LAST} `);
		await expect(field).toBeFocused();
	}
);
