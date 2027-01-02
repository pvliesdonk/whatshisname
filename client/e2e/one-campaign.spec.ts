// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// One campaign of the notebook, for an admin, in a browser: the way there from its row and back, with
// the focus, where all of it stands on a phone, with long names and large text too, and beside the list
// on a tablet, a window that crosses between the two, and that no row moves as the line comes that a
// read failed. What it says, to whom it shows and what it asks the server:
// one-campaign.svelte.test.ts and, beside the list, campaign-beside-list.svelte.test.ts, both in
// src/routes/[[campaign]]/campaigns/[[shown]]/.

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

test(
	'its roster stands on a phone under its name, as wide as the window, and no row moves as the line comes that it could not be read again',
	{ tag: '@large' },
	async ({ page }) => {
		const size = { width: 412, height: 915 };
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
		for (const { x, width } of before.slice(1))
			expect({ x, width }).toEqual({ x: 0, width: size.width });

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

for (const { where, width } of [
	{ where: 'on a phone', width: 412 },
	{ where: 'on a tablet', width: 1280 }
])
	test(
		`Back keeps the focus ${where} while the roster is read for the first time, and once it was`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			const held = Promise.withResolvers<undefined>();
			await page.route(MEMBERS_READ, async (route) => {
				await held.promise;
				await route.fallback();
			});
			await page.goto(`/${EMBER}`);
			await expect(page.getByText(m.one_campaign_reading())).toBeVisible();
			const back = page.getByRole('main').getByRole('button').first();
			await back.focus();

			held.resolve(undefined);

			await expect(page.getByRole('listitem').getByText('Bram')).toBeVisible();
			await expect(back).toBeFocused();
		}
	);

const MEMBERS_READ = '**/api/campaigns/ember-coast/members';
const inPane = (page: Page, name = 'Ember Coast') => page.getByRole('region', { name });

test.describe('from 840 px wide', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test(
		'a row puts its campaign beside the list, with the focus, the browser goes back through them, and Back in the bar leads out of the list',
		{ tag: '@large' },
		async ({ page }) => {
			await giveOthersMembers(page, 'Campaign 20', [{ name: 'Farah' }]);
			const { name } = await servedCampaign(page.request);
			const lists = await addressOf(page);
			await page.goto(`/${lists}`);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
			await page.getByRole('button', { name: m.menu() }).click();
			await page.locator('[popover]').getByRole('link', { name: m.all_campaigns() }).click();
			await expect(page.getByText(m.all_campaigns_choose())).toBeVisible();
			const row = rowOf(page, 'Ember Coast');

			await row.click();

			await expect(inPane(page)).toBeFocused();
			await expect(row).toHaveAttribute('aria-current', 'page');
			await expect(row).toBeInViewport({ ratio: 1 });
			await expect(page).toHaveTitle('Ember Coast · Whatshisname');
			// Again, which is no step and leaves the focus with the campaign.
			const steps = await stepsOf(page);
			await row.click();
			await expect(inPane(page)).toBeFocused();
			expect(await stepsOf(page)).toBe(steps);
			await rowOf(page, 'Campaign 20').click();
			await expect(inPane(page, 'Campaign 20')).toBeFocused();
			await page.goBack();
			await expect(inPane(page)).toBeFocused();
			await page.goBack();
			await expect(row).toBeFocused();
			await page.goForward();
			await expect(inPane(page)).toBeFocused();

			await allCampaigns(page).getByRole('button', { name: m.screen_back(), exact: true }).click();

			await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
			expect(hashOf(page)).toBe(lists);
		}
	);

	test(
		'the list stands 412 px wide and the campaign 24 px beside it, each scrolls on its own, and no row of either moves as the line comes that a read failed',
		{ tag: '@large' },
		async ({ page }) => {
			await giveOthersMembers(
				page,
				'ember-coast',
				Array.from({ length: 20 }, (_, at) => ({ name: `Member ${String(at + 1)}` }))
			);
			await page.goto(`/${EMBER}`);
			await expect(inPane(page).getByRole('listitem')).toHaveCount(20);
			await settled(page);
			expect(await inPane(page).boundingBox()).toEqual({ x: 436, y: 64, width: 820, height: 712 });
			const first = await rowOf(page, 'Campaign 1').first().boundingBox();
			expect(first).toEqual({ x: 12, y: 72, width: 388, height: 64 });
			// Each scrolled by itself, under a bar that stays.
			await rowOf(page, 'Ember Coast').scrollIntoViewIfNeeded();
			await inPane(page).getByText('Member 15').scrollIntoViewIfNeeded();
			const boxesOf = () =>
				allCampaigns(page)
					.locator('header, h2, h3, li')
					.evaluateAll((all) =>
						all.map((each) => each.getBoundingClientRect().toJSON() as DOMRect)
					);
			const before = await boxesOf();
			expect(before[0]).toMatchObject({ x: 0, y: 0, width: 1280, height: 64 });
			await page.route(MEMBERS_READ, (route) => route.fulfill({ status: 503 }));

			await returnToPage(page);

			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeInViewport({
				ratio: 1
			});
			expect(await boxesOf()).toEqual(before);
		}
	);

	test(
		'the list stays where it was scrolled to when another campaign is chosen in it',
		{ tag: '@large' },
		async ({ page }) => {
			await giveOthersMembers(page, 'Campaign 20', [{ name: 'Farah' }]);
			await page.goto(`/${EMBER}`);
			await expect(inPane(page).getByRole('listitem')).toHaveCount(3);
			const row = rowOf(page, 'Campaign 20');
			await row.scrollIntoViewIfNeeded();
			const before = await row.boundingBox();
			await expect(rowOf(page, 'Campaign 1').first()).not.toBeInViewport();

			await row.click();

			await expect(inPane(page, 'Campaign 20').getByRole('listitem')).toHaveCount(1);
			expect(await row.boundingBox()).toEqual(before);
		}
	);

	test(
		'narrowed below 840 px the campaign takes the place of the list, and widened it stands beside it, without another read',
		{ tag: '@large' },
		async ({ page }) => {
			const asked: string[] = [];
			page.on('request', (request) => asked.push(new URL(request.url()).pathname));
			await page.goto(`/${ADDRESS}`);
			await rowOf(page, 'Ember Coast').click();
			await expect(inPane(page).getByRole('listitem')).toHaveCount(3);
			const before = asked.length;

			await page.setViewportSize({ width: 839, height: 800 });
			await expect(ember(page)).toBeFocused();
			await expect(ember(page).getByRole('listitem')).toHaveCount(3);
			await expect(allCampaigns(page)).toHaveCount(0);

			await page.setViewportSize({ width: 840, height: 800 });
			await expect(inPane(page)).toBeFocused();
			await expect(rowOf(page, 'Ember Coast')).toHaveAttribute('aria-current', 'page');
			await expect(ember(page)).toHaveCount(0);

			await page.setViewportSize({ width: 600, height: 800 });
			await backToList(page);
			await expect(rowOf(page, 'Ember Coast')).toBeFocused();
			expect(asked.slice(before)).toEqual([]);
		}
	);

	test(
		'long names wrap in the list and in the pane, and neither scrolls sideways',
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 840, height: 600 });
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			await giveEveryCampaign(page, [campaignNamed('ember-coast', { name, archived: true })]);
			await giveOthersMembers(page, 'ember-coast', [{ name }, { name, archived: true }]);
			await page.goto(`/${EMBER}`);
			await expect(inPane(page, name).getByRole('listitem')).toHaveCount(2);

			const wider = await allCampaigns(page).evaluate((main) =>
				[main, ...main.querySelectorAll('*')]
					.filter((each) => getComputedStyle(each).overflowY !== 'visible')
					.map((each) => each.scrollWidth - each.clientWidth)
			);

			expect(wider.length).toBeGreaterThanOrEqual(3);
			expect(wider.every((by) => by === 0)).toBe(true);
		}
	);
});
