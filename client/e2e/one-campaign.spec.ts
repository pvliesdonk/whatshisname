// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// One campaign of the notebook, for an admin, in a browser: the way there from its row and back, with
// the focus, where all of it stands on a phone and a tablet, with long names and large text too, and
// that no row moves as the line comes that a read failed. What it says, to whom it shows and what it
// asks the server: src/routes/[[campaign]]/campaigns/[[shown]]/one-campaign.svelte.test.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import {
	addressOf,
	campaignNamed,
	giveEveryCampaign,
	giveOthersMembers,
	returnToPage,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

const ADDRESS = '#/campaigns';
const EMBER = `${ADDRESS}/ember-coast`;
const allCampaigns = (page: Page) => page.getByRole('main', { name: m.all_campaigns() });
const ember = (page: Page) => page.getByRole('main', { name: 'Ember Coast' });
const rowOf = (page: Page, name: string) => allCampaigns(page).getByRole('link', { name });
const backToList = (page: Page) =>
	ember(page).getByRole('button', { name: m.one_campaign_back() }).click();
const hashOf = (page: Page) => new URL(page.url()).hash;
const stepsOf = (page: Page) => page.evaluate(() => history.length);
/** Ember Coast, which comes after so many others that its row starts out of view on a phone. */
const MANY = [
	...Array.from({ length: 20 }, (_, at) => campaignNamed(`Campaign ${String(at + 1)}`)),
	campaignNamed('ember-coast', { name: 'Ember Coast' })
];
const MEMBERS = [
	{ name: 'Bram', user_id: 'user-bram' },
	{ name: 'Mei', waits_for: 'mei.lin' },
	{ name: 'Ruben', archived: true }
];

test.beforeEach(async ({ page }) => {
	await giveEveryCampaign(page, MANY);
	await giveOthersMembers(page, 'ember-coast', MEMBERS);
});

test(
	'a row leads to its campaign, and both ways Back lead to the list, with the focus on that row',
	{ tag: '@large' },
	async ({ page }) => {
		const { name } = await servedCampaign(page.request);
		const lists = await addressOf(page);
		await page.goto(`/${lists}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await page.getByRole('button', { name: m.menu() }).click();
		await page.locator('[popover]').getByRole('link', { name: m.all_campaigns() }).click();
		const row = rowOf(page, 'Ember Coast');
		await row.click();

		await expect(ember(page)).toBeFocused();
		await expect(page).toHaveTitle('Ember Coast · Whatshisname');
		await expect(ember(page).getByRole('listitem')).toHaveCount(3);
		expect(hashOf(page)).toBe(EMBER);
		const steps = await stepsOf(page);

		await backToList(page);

		await expect(row).toBeFocused();
		await expect(row).toBeInViewport({ ratio: 1 });
		await expect(page).toHaveTitle('All campaigns · Whatshisname');
		expect(hashOf(page)).toBe(ADDRESS);

		await page.goForward();
		await expect(ember(page)).toBeFocused();
		await page.goBack();

		await expect(row).toBeFocused();
		expect(await stepsOf(page)).toBe(steps);

		// Back on the list still leads to where the user came from.
		await allCampaigns(page).getByRole('button', { name: m.screen_back(), exact: true }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		expect(hashOf(page)).toBe(lists);
	}
);

test(
	'Back shows the list in its place when the notebook opened at a campaign, with the focus on its row',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto(`/${EMBER}`);
		await expect(ember(page)).toBeFocused();
		const steps = await stepsOf(page);

		await backToList(page);

		await expect(rowOf(page, 'Ember Coast')).toBeFocused();
		expect(hashOf(page)).toBe(ADDRESS);
		expect(await stepsOf(page)).toBe(steps);
	}
);

test(
	'an address with a third part after the word shows what any address of three parts does, for an admin too, and asks for no campaign',
	{ tag: '@large' },
	async ({ page }) => {
		const shownAt = async (address: string) => {
			const asked: string[] = [];
			const keep = (request: { url(): string }) => asked.push(new URL(request.url()).pathname);
			page.on('request', keep);
			await page.goto('about:blank');
			await page.goto(`/${address}`);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await page.waitForLoadState('networkidle');
			page.off('request', keep);
			return {
				text: await page.locator('body').innerText(),
				asked: asked.filter((path) => path.startsWith('/api/')).toSorted()
			};
		};

		const other = await shownAt('#/x/words/ember-coast');
		const one = await shownAt('#/x/campaigns/ember-coast');
		expect(one.text).toBe(other.text);
		expect(
			one.asked.filter((path) => path.startsWith('/api/admin/') || path.includes('/campaigns'))
		).toEqual([]);
	}
);

for (const { where, size, column } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, column: { x: 0, width: 412 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, column: { x: 320, width: 640 } }
])
	test(
		`its roster stands ${where} under its name, in a column of ${String(column.width)} px, and no row moves as the line comes that it could not be read again`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.goto(`/${EMBER}`);
			const rows = ember(page).getByRole('listitem');
			await expect(rows).toHaveCount(3);
			await settled(page);
			const boxesOf = () =>
				ember(page)
					.locator('header, h2, li')
					.evaluateAll((all) =>
						all.map((each) => {
							const { x, y, width, height } = each.getBoundingClientRect();
							return { x, y, width, height };
						})
					);
			const before = await boxesOf();
			expect(before[0]).toEqual({ x: 0, y: 0, width: size.width, height: 64 });
			for (const { x, width } of before.slice(1)) expect({ x, width }).toEqual(column);

			await page.route('**/api/campaigns/ember-coast/members', (route) =>
				route.fulfill({ status: 503 })
			);
			await returnToPage(page);

			const again = page.getByRole('button', { name: m.campaign_try_again() });
			await expect(again).toBeInViewport({ ratio: 1 });
			expect(await boxesOf()).toEqual(before);
			const foot = await again.boundingBox();
			expect((foot?.y ?? 0) + (foot?.height ?? 0)).toBeGreaterThan(size.height - 32);
		}
	);

test(
	'a narrow phone with large text shows a campaign with long names, and that it could not be read again, without scrolling sideways',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
		await giveEveryCampaign(page, [campaignNamed('ember-coast', { name, archived: true })]);
		await giveOthersMembers(page, 'ember-coast', [{ name }, { name, archived: true }]);
		await page.goto(`/${EMBER}`);
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		const last = page.getByRole('listitem').last();
		await expect(last).toBeVisible();
		await page.route('**/api/campaigns/ember-coast/members', (route) =>
			route.fulfill({ status: 503 })
		);
		await returnToPage(page);
		await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeInViewport({
			ratio: 1
		});
		await settled(page);

		const wider = await page.evaluate(() =>
			[document.documentElement, ...document.querySelectorAll('main')].map(
				(each) => each.scrollWidth - each.clientWidth
			)
		);

		expect(wider).toEqual([0, 0]);
		await last.scrollIntoViewIfNeeded();
		await expect(last).toBeInViewport();
	}
);
