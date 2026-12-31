// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's setup in a browser: the way there and back with the focus, its addresses, where all
// of it stands, and correcting the name with the focus and a reload. What it says:
// src/routes/[[campaign]]/setup/setup.svelte.test.ts and correcting-campaign.svelte.test.ts. What
// becomes of a typed text and of a save on such a way, and the focus after Bring back: roster.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import {
	addressOf,
	answerCampaignCorrection,
	correctCampaign,
	giveArchived,
	giveMembers,
	giveSetup,
	refuseAsChanged,
	returnToPage
} from './campaign.ts';

const setupScreen = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const pencil = (page: Page) => page.getByRole('button', { name: m.campaign_edit(), exact: true });
const nameSheet = (page: Page) =>
	page.getByRole('dialog', { name: m.campaign_edit_heading(), exact: true });
const editedName = (page: Page) =>
	nameSheet(page).getByRole('textbox', { name: m.campaign_name() });
const inNameSheet = (page: Page, name: string) =>
	nameSheet(page).getByRole('button', { name, exact: true });
/** Opens Ember Coast's setup, and in its sheet types this name. */
async function typeName(page: Page, name: string): Promise<void> {
	await giveSetup(page, { name: 'Ember Coast' });
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await pencil(page).tap();
	await editedName(page).fill(name);
}
const goBack = (page: Page) =>
	page.getByRole('button', { name: m.screen_back(), exact: true }).click();
const hashOf = (page: Page) => new URL(page.url()).hash;
const stepsOf = (page: Page) => page.evaluate(() => history.length);

test(
	'the menu leads to Campaign setup, and its Back and the browser lead there and back, with the focus on what shows',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSetup(page, { name: 'Ember Coast' });
		const lists = await addressOf(page);
		const heading = page.getByRole('heading', { level: 1 });
		await page.goto(`/${lists}`);
		await expect(heading).toHaveText('Ember Coast');
		await page.getByRole('button', { name: m.menu() }).click();
		await page.getByRole('link', { name: m.campaign_setup() }).click();
		await expect(setupScreen(page)).toBeFocused();
		expect(hashOf(page)).toBe(`${lists}/setup`);
		await expect(page).toHaveTitle('Campaign setup · Whatshisname');
		const steps = await stepsOf(page);

		await goBack(page);

		await expect(heading).toHaveText('Ember Coast');
		await expect(page.getByRole('main')).toBeFocused();
		expect(hashOf(page)).toBe(lists);
		await page.goForward();
		await expect(setupScreen(page)).toBeFocused();
		await page.goBack();
		await expect(heading).toHaveText('Ember Coast');
		expect(await stepsOf(page)).toBe(steps);
	}
);

test(
	"Back on a setup whose address was typed on the roster shows the campaign's page in its place, also after a reload",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await giveSetup(page);
		const lists = await addressOf(page);
		for (const reloads of [false, true]) {
			await page.goto('about:blank');
			await page.goto(`/${lists}/roster`);
			await expect(page.getByRole('main', { name: m.roster() })).toBeVisible();
			await page.goto(`/${lists}/setup`);
			await expect(setupScreen(page)).toBeFocused();
			if (reloads) await page.reload();
			await expect(setupScreen(page)).toBeFocused();
			const steps = await stepsOf(page);

			await goBack(page);

			await expect(setupScreen(page)).toHaveCount(0);
			expect(hashOf(page)).toBe(lists);
			expect(await stepsOf(page)).toBe(steps);
			await page.goBack();
			await expect(page.getByRole('main', { name: m.roster() })).toBeVisible();
		}
	}
);

test(
	'an address that has setup for a campaign, or names none, says that nothing is there',
	{ tag: '@large' },
	async ({ page }) => {
		for (const address of ['#/setup', '#/setup/setup', '#/setup/roster']) {
			await page.goto('about:blank');
			await page.goto(`/${address}`);

			await expect(page.getByText(m.address_not_there())).toBeVisible();
			await expect(setupScreen(page)).toHaveCount(0);
			expect(hashOf(page)).toBe(address);
		}
	}
);

for (const { where, size, column } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, column: { x: 0, width: 412 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, column: { x: 320, width: 640 } }
])
	test(
		`the name and the first session stand in their column ${where}, 60 px high, right under the bar, with the pencil at the end`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveSetup(page, { name: 'Ember Coast' });
			await page.goto(`/${await addressOf(page, 'setup')}`);

			const row = await page.getByText('Ember Coast').locator('../..').boundingBox();
			const bar = await setupScreen(page).locator('header').boundingBox();
			const edit = await pencil(page).boundingBox();

			if (!row || !bar || !edit) throw new Error('the bar, the row or the pencil has no box');
			expect(row).toEqual({ ...column, y: bar.y + bar.height, height: 60 });
			expect([bar.width, bar.height]).toEqual([size.width, 64]);
			const end = column.x + column.width - 4;
			expect(edit).toEqual({ x: end - 44, y: row.y + 8, width: 44, height: 44 });
		}
	);

test(
	'the pencil corrects the name, and has the focus after it, and Back leads to the new name',
	{ tag: '@large' },
	async ({ page }) => {
		await answerCampaignCorrection(page, (route) => correctCampaign(page, route));
		await giveSetup(page, { name: 'Ember Coast' });
		await page.goto(`/${await addressOf(page, 'setup')}`);
		// By a tap, which gives a button no focus in every browser.
		await pencil(page).tap();
		await expect(editedName(page)).toBeFocused();
		await expect(editedName(page)).toHaveValue('Ember Coast');
		await editedName(page).fill('Ember Shore');
		await inNameSheet(page, m.correct_save()).tap();

		await expect(nameSheet(page)).toHaveCount(0);
		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
		await goBack(page);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ember Shore');
	}
);

test(
	'a name that was not saved is typed still after a reload, and Retry saves it',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await answerCampaignCorrection(page, (route) =>
			++tries === 1 ? route.abort('connectionreset') : correctCampaign(page, route)
		);
		await typeName(page, 'Ember Shore');
		await inNameSheet(page, m.correct_save()).click();
		await expect(nameSheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(setupScreen(page)).toBeVisible();
		await expect(nameSheet(page)).toHaveCount(0);
		await pencil(page).click();
		await expect(editedName(page)).toHaveValue('Ember Shore');
		await inNameSheet(page, m.sheet_retry()).click();

		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
		expect(tries).toBe(2);
	}
);

test(
	'a name that someone else changed shows in both versions over the sheet, with the focus on the pencil after the choice',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await answerCampaignCorrection(page, (route) =>
			++tries === 1 ? refuseAsChanged(route, { name: 'Ember Isles' }) : correctCampaign(page, route)
		);
		await typeName(page, 'Ember Shore');
		await inNameSheet(page, m.correct_save()).click();
		const both = page.getByRole('dialog', { name: m.versions_name_heading() });
		await expect(both.getByRole('group', { name: m.versions_now() })).toContainText('Ember Isles');
		await expect(both.getByRole('group', { name: m.both_yours() })).toContainText('Ember Shore');

		await both.getByRole('button', { name: m.versions_save() }).tap();

		await expect(both).toHaveCount(0);
		await expect(nameSheet(page)).toHaveCount(0);
		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
	}
);

test(
	'a campaign that is archived while its name is corrected leaves it to read, and the focus then goes to the setup',
	{ tag: '@large' },
	async ({ page }) => {
		await typeName(page, 'Ember Shore');
		await giveArchived(page);

		await returnToPage(page);

		await expect(nameSheet(page).getByRole('alert')).toContainText(m.not_saved_archived());
		await expect(editedName(page)).toHaveValue('Ember Shore');
		await page.keyboard.press('Escape');
		await expect(nameSheet(page)).toHaveCount(0);
		await expect(pencil(page)).toHaveCount(0);
		await expect(setupScreen(page)).toBeFocused();
	}
);

for (const archived of [false, true])
	test(
		`a long name breaks on a narrow phone with large text, and all of ${archived ? 'an archived' : 'a'} campaign’s setup can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);
			await giveSetup(page, { name, archived });
			await page.goto(`/${await addressOf(page, 'setup')}`);
			await page.addStyleTag({ content: ':root { font-size: 200%; }' });

			const number = page.getByText(m.campaign_first_session({ number: 1 }));
			await number.scrollIntoViewIfNeeded();

			await expect(number).toBeInViewport({ ratio: 1 });
			await expect(pencil(page)).toHaveCount(archived ? 0 : 1);
			if (!archived) {
				await pencil(page).scrollIntoViewIfNeeded();
				await expect(pencil(page)).toBeInViewport({ ratio: 1 });
			}
			const wider = await setupScreen(page).evaluate((main) => main.scrollWidth - main.clientWidth);
			expect(wider).toBe(0);
		}
	);
