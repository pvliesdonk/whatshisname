// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// An admin who makes a campaign, in a browser: the way from the button to the new campaign and back,
// where the focus is, the picker over the sheet, a window that gets wider or narrower under both, a
// double tap, and where the fields stand on a narrow phone with large text. What is said, and what
// is asked of the server: making-campaign.svelte.test.ts in src/routes/[[campaign]]/campaigns/[[shown]]/.
// None of these campaigns reaches the server, which the other tests share.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { campaignNamed, giveEveryUser, makeCampaigns } from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled } from './floor.ts';

const ADDRESS = '#/campaigns';
const OTHERS = [
	campaignNamed('ember-coast', { name: 'Ember Coast' }),
	campaignNamed('karst', { name: 'Winter at Karst', archived: true })
];
const SIZES = [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
];
const makeButton = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.campaign_make() });
const sheet = (page: Page) => page.getByRole('dialog', { name: m.make_campaign_heading() });
const inSheet = (page: Page, name: string) =>
	sheet(page).getByRole('button', { name, exact: true });
const campaignField = (page: Page) =>
	sheet(page).getByRole('textbox', { name: m.make_campaign_name() });
const memberField = (page: Page) =>
	sheet(page).getByRole('textbox', { name: m.member_name(), exact: true });
const chooseButton = (page: Page) => inSheet(page, m.member_choose_user_name());
const picker = (page: Page) =>
	page.getByRole('dialog', { name: m.users_heading({ name: 'Sanne' }) });
const userButton = (page: Page, name: string) =>
	picker(page).getByRole('button', { name: new RegExp(`^${name}`) });
/** What has the focus once a campaign is open: the screen on a phone, its pane beside the list on a tablet. */
const opened = (page: Page, name: string) =>
	page.getByRole('main', { name, exact: true }).or(page.getByRole('region', { name, exact: true }));

/** Opens the sheet and types both names in it. */
async function typeNames(page: Page): Promise<void> {
	await makeButton(page).tap();
	await campaignField(page).fill('Low Tide');
	await memberField(page).fill('Sanne');
}

/** The same, and chooses the first member's user. */
async function typeAll(page: Page): Promise<void> {
	await typeNames(page);
	await chooseButton(page).tap();
	await userButton(page, 'Sanne Vos').tap();
	await expect(picker(page)).toHaveCount(0);
}

/** Taps the scrim at the top of the window, which both sheets leave free. */
const tapScrim = (page: Page) => page.touchscreen.tap(200, 12);

for (const { where, size } of SIZES) {
	test(
		`an admin makes a campaign ${where} by taps, which opens with the focus, and the browser's Back leads to its row in the list`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveEveryUser(page);
			const sent = await makeCampaigns(page, OTHERS);
			await page.goto(`/${ADDRESS}`);
			await makeButton(page).tap();
			await expect(campaignField(page)).toBeFocused();
			await campaignField(page).fill('Low Tide');
			await memberField(page).fill('Sanne');
			const steps = await page.evaluate(() => history.length);

			await chooseButton(page).tap();
			await userButton(page, 'Sanne Vos').tap();
			await expect(picker(page)).toHaveCount(0);
			await expect(inSheet(page, m.member_change_user_name())).toBeFocused();
			await inSheet(page, m.make_campaign_make()).tap();

			await expect(opened(page, 'Low Tide')).toBeFocused();
			await expect(sheet(page)).toHaveCount(0);
			expect(sent).toMatchObject([
				{ name: 'Low Tide', first_member: { name: 'Sanne', user_id: 'user-sanne' } }
			]);
			expect(new URL(page.url()).hash).toBe(`${ADDRESS}/made-campaign`);
			expect(await page.evaluate(() => history.length)).toBe(steps + 1);

			await page.goBack();

			await expect(page.getByRole('link', { name: /^Low Tide/ })).toBeFocused();
			expect(new URL(page.url()).hash).toBe(ADDRESS);
		}
	);

	test(
		`a double tap ${where} on what opens and closes the sheets does no more than one`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			await giveEveryUser(
				page,
				Array.from({ length: 30 }, (_, at) => ({
					id: `user-guest-${String(at)}`,
					name: `Guest ${String(at)}`,
					preferred_username: `guest-${String(at)}`
				}))
			);
			// So many that a row lies under each button of the sheet.
			const sent = await makeCampaigns(
				page,
				Array.from({ length: 30 }, (_, at) => campaignNamed(`Campaign ${String(at)}`))
			);
			await page.goto(`/${ADDRESS}`);
			await typeAll(page);
			await page.keyboard.press('Escape');
			await expect(sheet(page)).toHaveCount(0);

			// What was typed is there again, ready to be made or thrown away.
			await makeButton(page).scrollIntoViewIfNeeded();
			await doubleTap(page, makeButton(page), /^(?!Make a campaign)/);
			await settled(page);
			await expect(campaignField(page)).toHaveValue('Low Tide');
			expect(sent).toEqual([]);

			const change = inSheet(page, m.member_change_user_name());
			await doubleTap(page, change, /^(?!Change)/);
			await expect(picker(page)).toBeVisible();
			const cancel = picker(page).getByRole('button', { name: m.sheet_cancel() });
			await doubleTap(page, cancel, new RegExp(`^${m.make_campaign_make()}$`));
			await expect(picker(page)).toHaveCount(0);
			await expect(change).toBeVisible();
			expect(sent).toEqual([]);

			await doubleTap(page, inSheet(page, m.make_campaign_make()), /^(?!Make$)/);
			await expect(opened(page, 'Low Tide')).toBeVisible();
			await settled(page);
			expect(new URL(page.url()).hash).toBe(`${ADDRESS}/made-campaign`);
			expect(sent).toHaveLength(1);
		}
	);
}

test(
	'Esc and a tap on the scrim close the picker alone, and then the sheet, each with the focus on what opened it',
	{ tag: '@large' },
	async ({ page }) => {
		await giveEveryUser(page);
		await makeCampaigns(page, OTHERS);
		await page.goto(`/${ADDRESS}`);
		await typeNames(page);
		for (const close of [() => page.keyboard.press('Escape'), () => tapScrim(page)]) {
			await chooseButton(page).tap();
			await expect(picker(page).getByRole('textbox')).toBeFocused();

			await close();

			await expect(picker(page)).toHaveCount(0);
			await expect(sheet(page)).toBeVisible();
			await expect(chooseButton(page)).toBeFocused();
		}
		// Not a tap on the scrim right after one there, which is a double tap.
		for (const close of [() => page.keyboard.press('Escape'), () => tapScrim(page)]) {
			await close();

			await expect(sheet(page)).toHaveCount(0);
			await expect(makeButton(page)).toBeFocused();
			await makeButton(page).tap();
			await expect(campaignField(page)).toHaveValue('Low Tide');
			await expect(memberField(page)).toHaveValue('Sanne');
		}
	}
);

test(
	'the sheet and the picker stay as they are, with the focus, while the window gets wider and narrower',
	{ tag: '@large' },
	async ({ page }) => {
		const [narrow, wide] = [
			{ width: 839, height: 800 },
			{ width: 840, height: 800 }
		];
		const isWide = page.getByText(m.all_campaigns_choose());
		/** Crosses 840 px there and back, and each time looks whether this has the focus and what was typed in it. */
		async function cross(field: Locator, typed: string): Promise<void> {
			for (const [size, count] of [
				[wide, 1],
				[narrow, 0]
			] as const) {
				await page.setViewportSize(size);
				await expect(isWide).toHaveCount(count);
				await settled(page);
				await expect(field).toBeFocused();
				await expect(field).toHaveValue(typed);
			}
		}
		await page.setViewportSize(narrow);
		await giveEveryUser(page);
		await makeCampaigns(page, OTHERS);
		await page.goto(`/${ADDRESS}`);
		await typeNames(page);
		await cross(memberField(page), 'Sanne');
		await chooseButton(page).tap();
		const search = picker(page).getByRole('textbox');
		await search.fill('noor');
		await cross(search, 'noor');

		await page.setViewportSize(wide);
		await expect(isWide).toHaveCount(1);
		await page.keyboard.press('Escape');
		await expect(chooseButton(page)).toBeFocused();
		await page.keyboard.press('Escape');

		await expect(makeButton(page)).toBeFocused();
	}
);

test(
	'the first campaign opens from the empty notebook, with the focus on it',
	{ tag: '@large' },
	async ({ page }) => {
		await giveEveryUser(page);
		await makeCampaigns(page, []);
		await page.goto(`/${ADDRESS}`);
		await expect(page.getByText(m.all_campaigns_none())).toBeVisible();
		await typeAll(page);

		await inSheet(page, m.make_campaign_make()).tap();

		await expect(opened(page, 'Low Tide')).toBeFocused();
	}
);

test(
	'a narrow phone with large text keeps each field of the sheet clear of its label and of its foot, and no wider than the window',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await giveEveryUser(page);
		await makeCampaigns(page, OTHERS);
		await page.goto(`/${ADDRESS}`);
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		await makeButton(page).tap();
		await campaignField(page).fill('Low Tide');
		await settled(page);

		const label = await sheet(page)
			.locator('label', { hasText: m.make_campaign_name() })
			.boundingBox();
		const typedAt = await campaignField(page).evaluate(
			(field) => field.getBoundingClientRect().y + parseFloat(getComputedStyle(field).paddingTop)
		);
		if (!label) throw new Error('the field has no label');
		expect(label.y + label.height).toBeLessThanOrEqual(typedAt + 1);

		for (const field of [memberField(page), campaignField(page)]) {
			await field.focus();
			await settled(page);
			const [box, foot] = [
				await field.boundingBox(),
				await inSheet(page, m.sheet_cancel()).boundingBox()
			];
			if (!box || !foot) throw new Error('the field or Cancel has no box');
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.y + box.height).toBeLessThanOrEqual(foot.y);
		}
		expect(await sheet(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
		await memberField(page).fill('Sanne');
		await chooseButton(page).tap();
		await expect(picker(page)).toBeVisible();
		await settled(page);
		expect(await picker(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
	}
);
