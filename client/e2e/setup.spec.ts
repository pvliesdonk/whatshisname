// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's setup in a browser: the way there and back with the focus, its addresses, and where
// all of it stands. What it says: src/routes/[[campaign]]/setup/setup.svelte.test.ts. What
// becomes of a typed text and of a save on such a way, and the focus after Bring back: roster.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { addressOf, giveMembers, giveSetup } from './campaign.ts';

const setupScreen = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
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
		`the name and the first session stand in their column ${where}, 60 px high, right under the bar`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveSetup(page, { name: 'Ember Coast' });
			await page.goto(`/${await addressOf(page, 'setup')}`);

			const row = await page.getByText('Ember Coast').locator('..').boundingBox();
			const bar = await setupScreen(page).locator('header').boundingBox();

			if (!row || !bar) throw new Error('the bar or the row has no box');
			expect(row).toEqual({ ...column, y: bar.y + bar.height, height: 60 });
			expect([bar.width, bar.height]).toEqual([size.width, 64]);
		}
	);

test(
	'a long name breaks on a narrow phone with large text, and all of an archived campaign’s setup can be reached',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);
		await giveSetup(page, { name, archived: true });
		await page.goto(`/${await addressOf(page, 'setup')}`);
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });

		await page.getByText(m.campaign_first_session({ number: 1 })).scrollIntoViewIfNeeded();

		await expect(page.getByText(m.campaign_first_session({ number: 1 }))).toBeInViewport({
			ratio: 1
		});
		expect(await setupScreen(page).evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
	}
);
