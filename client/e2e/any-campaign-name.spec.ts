// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The name of any campaign, which an admin corrects from the list of every one, in a browser: where the
// pencil stands on a phone and beside the list, with a long name too, the sheet while the window gets
// wider or narrower, where the focus is after it, and a double tap. What is sent and what has the new
// name: renaming-any-campaign.svelte.test.ts in src/routes/[[campaign]]/campaigns/[[shown]]/. The sheet
// itself: setup.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { campaignNamed, giveOthersMembers, keepEveryCampaign } from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled } from './floor.ts';

const EMBER = '/#/campaigns/ember-coast';
const pencil = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.one_campaign_edit_name() });
const sheet = (page: Page) => page.getByRole('dialog', { name: m.campaign_name() });
const nameIn = (page: Page) => sheet(page).getByRole('textbox', { name: m.campaign_name() });
const save = (page: Page) => sheet(page).getByRole('button', { name: m.correct_save() });
const phones = (page: Page, name: string) => page.getByRole('main', { name });
const pane = (page: Page, name: string) => page.getByRole('region', { name });
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 412, height: 915 };
const SIZES = [
	{ where: 'on a phone', size: PHONE, shown: phones },
	{ where: 'on a tablet', size: WIDE, shown: pane }
];

async function open(page: Page, name = 'Ember Coast'): Promise<void> {
	await keepEveryCampaign(page, [campaignNamed('ember-coast', { name })]);
	await giveOthersMembers(page, 'ember-coast', [{ name: 'Bram', user_id: 'user-bram' }]);
	await page.goto(EMBER);
	await expect(pencil(page)).toBeVisible();
	await settled(page);
}

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) throw new Error('it has no place on the page');
	return box;
}

for (const { where, size, shown } of SIZES) {
	test(
		`the pencil ${where} stands beside the name, above the one of a member, and has the focus after a save`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await open(page);
			const heading = await boxOf(page.getByRole('heading', { name: 'Ember Coast' }));
			const its = await boxOf(pencil(page));
			expect(its.y + its.height / 2).toBeCloseTo(heading.y + heading.height / 2, 0);
			expect(its.x).toBeGreaterThanOrEqual(heading.x + heading.width);
			const members = await boxOf(
				page.getByRole('button', { name: m.member_edit({ name: 'Bram' }) })
			);
			// On a phone the bar goes from edge to edge, and so do the rows.
			expect(its.x).toBeCloseTo(members.x, 0);

			// By a tap, which gives a button no focus in every browser.
			await pencil(page).tap();
			await expect(nameIn(page)).toBeFocused();
			await expect(nameIn(page)).toHaveValue('Ember Coast');
			await nameIn(page).fill('Ember Shore');
			await save(page).tap();

			await expect(sheet(page)).toHaveCount(0);
			await expect(shown(page, 'Ember Shore')).toBeVisible();
			await expect(page).toHaveTitle('Ember Shore · Whatshisname');
			await expect(pencil(page)).toBeFocused();
		}
	);

	test(`a long name ${where} wraps beside the pencil`, { tag: '@large' }, async ({ page }) => {
		await page.setViewportSize(size);
		const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
		await open(page, name);

		const heading = await boxOf(page.getByRole('heading', { name }));
		const its = await boxOf(pencil(page));

		expect(heading.x + heading.width).toBeLessThanOrEqual(its.x);
		expect(its.x + its.width).toBeLessThanOrEqual(size.width);
		expect(heading.height).toBeGreaterThan(its.height);
	});

	test(
		`a double tap ${where} on the pencil opens the sheet, and does not close it again`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			await open(page);

			await doubleTap(page, pencil(page), /^DIALOG$/);

			await settled(page);
			await expect(nameIn(page)).toHaveValue('Ember Coast');
		}
	);
}

test(
	'the sheet stays as it is, with what is typed and the focus, while the window gets wider and narrower, and the pencil that is there by then has the focus after it',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 839, height: 800 });
		await open(page);
		await pencil(page).click();
		await nameIn(page).fill('Ember Shore');

		await page.setViewportSize({ width: 840, height: 800 });
		await expect(page.locator('section').filter({ hasText: 'Bram' })).toHaveCount(1);
		await settled(page);
		await expect(nameIn(page)).toBeFocused();
		await expect(nameIn(page)).toHaveValue('Ember Shore');

		await page.setViewportSize({ width: 839, height: 800 });
		await expect(page.locator('section').filter({ hasText: 'Bram' })).toHaveCount(0);
		await settled(page);
		await expect(nameIn(page)).toBeFocused();
		await expect(nameIn(page)).toHaveValue('Ember Shore');

		await page.setViewportSize({ width: 840, height: 800 });
		await expect(page.locator('section').filter({ hasText: 'Bram' })).toHaveCount(1);
		await save(page).click();

		await expect(sheet(page)).toHaveCount(0);
		await expect(pane(page, 'Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
	}
);
