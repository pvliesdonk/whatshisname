// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The roster of any campaign, which an admin changes from the list of every one, in a browser: a sheet
// while the window gets wider or narrower and while the browser goes to another campaign, where the
// focus is, what was done last at the window's foot, what a sheet covers, and a double tap. What is
// said and what is asked of the server: changing-any-roster.svelte.test.ts in
// src/routes/[[campaign]]/campaigns/[[shown]]/. The sheets themselves: roster.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import {
	campaignNamed,
	giveEveryCampaign,
	giveOthersMembers,
	giveUsers,
	keepOthersMembers,
	returnToPage
} from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled } from './floor.ts';

const EMBER = '#/campaigns/ember-coast';
const sheet = (page: Page, name: string = m.member_add()) => page.getByRole('dialog', { name });
const nameIn = (page: Page, name?: string) =>
	sheet(page, name).getByRole('textbox', { name: m.member_name() });
const buttonNamed = (page: Page, name: string) =>
	page.getByRole('main').getByRole('button', { name, exact: true });
const pane = (page: Page, name = 'Ember Coast') => page.getByRole('region', { name });
const SIZES = [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
];

test.beforeEach(async ({ page }) => {
	await giveEveryCampaign(page, [
		campaignNamed('ember-coast', { name: 'Ember Coast' }),
		campaignNamed('karst', { name: 'Winter at Karst' })
	]);
	await giveUsers(page);
	await keepOthersMembers(page, 'ember-coast', [
		{ name: 'Bram', user_id: 'user-bram' },
		{ name: 'Mei' },
		{ name: 'Ruben', archived: true }
	]);
	await giveOthersMembers(page, 'karst', [{ name: 'Farah' }]);
});

test(
	'a sheet stays as it is, with what is typed and the focus, while the window gets wider and narrower',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 839, height: 800 });
		await page.goto(`/${EMBER}`);
		await buttonNamed(page, m.member_add()).click();
		await nameIn(page).fill('Noor');

		await page.setViewportSize({ width: 840, height: 800 });
		await expect(page.locator('section').filter({ hasText: 'Bram' })).toHaveCount(1);
		await settled(page);
		await expect(nameIn(page)).toBeFocused();
		await expect(nameIn(page)).toHaveValue('Noor');

		await page.setViewportSize({ width: 839, height: 800 });
		await expect(page.locator('section').filter({ hasText: 'Bram' })).toHaveCount(0);
		await settled(page);
		await expect(nameIn(page)).toBeFocused();
		await expect(nameIn(page)).toHaveValue('Noor');

		await sheet(page).getByRole('button', { name: m.sheet_add() }).click();

		await expect(sheet(page)).toHaveCount(0);
		await expect(page.getByText(m.member_added({ name: 'Noor' }))).toBeVisible();
		await expect(buttonNamed(page, m.member_add())).toBeFocused();
	}
);

test(
	'the browser goes back to another campaign from under a sheet, and that campaign has the focus',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto('/#/campaigns/karst');
		await expect(pane(page, 'Winter at Karst')).toBeFocused();
		await page.getByRole('link', { name: 'Ember Coast' }).click();
		await buttonNamed(page, m.member_add()).click();
		await expect(nameIn(page)).toBeFocused();

		await page.goBack();

		await expect(sheet(page)).toHaveCount(0);
		await expect(pane(page, 'Winter at Karst')).toBeFocused();
	}
);

for (const { where, size } of SIZES) {
	test(
		`a member who is archived ${where} is said so at the window's foot, with the focus on Bring back, and no row moves as the line comes`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.goto(`/${EMBER}`);
			const bringBack = buttonNamed(page, m.member_bring_back_name({ name: 'Ruben' }));
			await expect(bringBack).toBeVisible();
			await settled(page);
			const heading = page.getByRole('heading', { name: m.roster() });
			const before = await heading.boundingBox();

			await bringBack.click();

			const done = page.getByText(m.member_in_use({ name: 'Ruben' }));
			await expect(done).toBeInViewport({ ratio: 1 });
			await expect(buttonNamed(page, m.member_edit({ name: 'Ruben' }))).toBeFocused();
			expect(await heading.boundingBox()).toEqual(before);
			const foot = await done.boundingBox();
			expect((foot?.y ?? 0) + (foot?.height ?? 0)).toBeGreaterThan(size.height - 32);

			await buttonNamed(page, m.member_edit({ name: 'Mei' })).click();
			await sheet(page, m.member_edit_heading())
				.getByRole('button', { name: m.member_archive(), exact: true })
				.click();

			await expect(page.getByText(m.member_archived({ name: 'Mei' }))).toBeInViewport({ ratio: 1 });
			await expect(done).toHaveCount(0);
			await expect(buttonNamed(page, m.member_bring_back_name({ name: 'Mei' }))).toBeFocused();
		}
	);

	test(
		`a double tap ${where} on a pencil opens the sheet, and does not close it again`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			await page.goto(`/${EMBER}`);

			await doubleTap(page, buttonNamed(page, m.member_edit({ name: 'Bram' })), /^DIALOG$/);

			await settled(page);
			await expect(nameIn(page, m.member_edit_heading())).toHaveValue('Bram');
		}
	);
}

test(
	'the line at the foot is covered with the rest while a sheet is open',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto(`/${EMBER}`);
		await expect(buttonNamed(page, m.member_add())).toBeVisible();
		await page.route('**/api/admin/campaigns', (route) => route.fulfill({ status: 503 }));
		await returnToPage(page);
		const again = page.getByText(m.campaign_try_again());
		await expect(again).toBeVisible();
		const box = await again.boundingBox();
		if (!box) throw new Error('there is no line at the foot');

		await buttonNamed(page, m.member_add()).click();

		await expect(sheet(page)).toBeVisible();
		const isCovered = await page.evaluate(
			([x, y]) => document.elementFromPoint(x, y)?.closest('dialog') !== null,
			[box.x + box.width / 2, box.y + box.height / 2] as const
		);
		expect(isCovered).toBe(true);
	}
);
