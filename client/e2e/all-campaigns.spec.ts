// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Every campaign of the notebook, for an admin, in a browser: which addresses lead to it, the way
// back with the focus, and where all of it stands on a phone and a tablet, with long names and large
// text too. What it says, to whom it shows and what it asks the server:
// src/routes/[[campaign]]/campaigns/every-campaign.svelte.test.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import {
	addressOf,
	campaignNamed,
	giveEveryCampaign,
	giveUser,
	refuseToKeep,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

const ADDRESS = '#/campaigns';
const allCampaigns = (page: Page) => page.getByRole('main', { name: m.all_campaigns() });
const goBack = (page: Page) =>
	allCampaigns(page).getByRole('button', { name: m.screen_back(), exact: true }).click();
const hashOf = (page: Page) => new URL(page.url()).hash;
const stepsOf = (page: Page) => page.evaluate(() => history.length);
/** The admin's campaigns, three in use and one archived, as the canvas draws them. */
const AS_DRAWN = [
	campaignNamed('Ember Coast'),
	campaignNamed('The Salt Road', { members: 4, linked_members: 3 }),
	campaignNamed('The Glass Barrow', { members: 1, linked_members: 0 }),
	campaignNamed('Winter at Karst', { archived: true, members: 6 })
];

test(
	'it shows an admin every campaign, and Back leads to where they were, with the focus on what shows and a typed text still there',
	{ tag: '@large' },
	async ({ page }) => {
		await refuseToKeep(page);
		await giveEveryCampaign(page, AS_DRAWN);
		const { name } = await servedCampaign(page.request);
		const lists = await addressOf(page);
		await page.goto(`/${lists}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		// A changed address loads the notebook anew, so the text is typed after that, and the browser's
		// Forward leads here again.
		await page.goto(`/${ADDRESS}`);
		await expect(allCampaigns(page)).toBeFocused();
		await page.goBack();
		await page.getByRole('button', { name: m.add_entity() }).click();
		const title = page.getByRole('dialog').getByRole('textbox', { name: m.sheet_title() });
		await title.fill('The Ferry');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);

		await page.goForward();

		await expect(allCampaigns(page)).toBeFocused();
		await expect(page).toHaveTitle('All campaigns · Whatshisname');
		await expect(allCampaigns(page).getByRole('listitem')).toHaveCount(4);
		expect(hashOf(page)).toBe(ADDRESS);
		const steps = await stepsOf(page);

		await goBack(page);

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect(page.getByRole('main')).toBeFocused();
		expect(hashOf(page)).toBe(lists);
		await page.getByRole('button', { name: m.add_entity() }).click();
		await expect(title).toHaveValue('The Ferry');
		expect(await stepsOf(page)).toBe(steps);
	}
);

test(
	'Back shows the front page in its place when the notebook opened at it',
	{ tag: '@large' },
	async ({ page }) => {
		await giveEveryCampaign(page, AS_DRAWN);
		const { name } = await servedCampaign(page.request);
		await page.goto(`/${ADDRESS}`);
		await expect(allCampaigns(page)).toBeFocused();
		const steps = await stepsOf(page);

		await goBack(page);

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect.poll(() => hashOf(page)).toBe(await addressOf(page));
		expect(await stepsOf(page)).toBe(steps);
	}
);

test(
	'its address says to someone who is no admin that nothing is there, and after a campaign in the address to an admin too',
	{ tag: '@large' },
	async ({ page }) => {
		const asked: string[] = [];
		page.on('request', (request) => asked.push(new URL(request.url()).pathname));
		const campaign = await addressOf(page);
		for (const [address, said] of [
			[`#/x/campaigns`, m.address_not_there()],
			[`${campaign}/campaigns`, m.entity_not_there()]
		] as const) {
			await page.goto('about:blank');
			await page.goto(`/${address}`);
			await expect(page.getByText(said)).toBeVisible();
			await expect(allCampaigns(page)).toHaveCount(0);
		}
		await giveUser(page, { is_admin: false });
		await page.goto('about:blank');
		await page.goto(`/${ADDRESS}`);

		await expect(page.getByText(m.address_not_there())).toBeVisible();
		await expect(allCampaigns(page)).toHaveCount(0);
		expect(hashOf(page)).toBe(ADDRESS);
		expect(asked.filter((path) => path.endsWith('/api/admin/campaigns'))).toEqual([]);
	}
);

for (const { where, size, inset, top } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, inset: 0, top: undefined },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, inset: 12, top: 8 }
])
	test(
		`the campaigns stand ${where} one under the other at the start, 412 px wide, and the archived ones under their heading`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveEveryCampaign(page, AS_DRAWN);
			await page.goto(`/${ADDRESS}`);
			const rows = allCampaigns(page).getByRole('listitem');
			await expect(rows).toHaveCount(4);
			await settled(page);

			const bar = await allCampaigns(page).locator('header').boundingBox();
			const about = allCampaigns(page).getByText(m.all_campaigns_about());
			const line = await about.boundingBox();
			if (!bar) throw new Error('the bar has no box');
			expect([bar.width, bar.height]).toEqual([size.width, 64]);
			// The line about them is the phone's alone. On a tablet the rows stand 8 px under the bar.
			expect(line === null).toBe(top !== undefined);
			let y = bar.y + bar.height + (top ?? line?.height ?? 0);
			const row = { x: inset, width: 412 - 2 * inset, height: 64 };
			for (const at of [0, 1, 2]) {
				expect(await rows.nth(at).boundingBox()).toEqual({ ...row, y });
				y += row.height;
			}
			const heading = allCampaigns(page).getByRole('heading', { name: m.campaigns_archived() });
			expect(await heading.boundingBox()).toEqual({ x: 0, y, width: 412, height: 44 });
			expect(await rows.nth(3).boundingBox()).toEqual({ ...row, y: y + 44 });
			// The words of a row and of the heading start at one line.
			const starts = await Promise.all(
				[heading, rows.first()].map((each) =>
					each.evaluate(
						(element) =>
							element.getBoundingClientRect().x + parseFloat(getComputedStyle(element).paddingLeft)
					)
				)
			);
			expect(starts).toEqual([16 + inset, 16 + inset]);
		}
	);

for (const { what, campaigns } of [
	{
		what: 'every campaign, one with a long name,',
		campaigns: [
			campaignNamed('Wolfeschlegelsteinhausenbergerdorff'.repeat(3), { linked_members: 0 }),
			...AS_DRAWN
		]
	},
	{ what: 'that the notebook has none', campaigns: [] }
])
	test(
		`a narrow phone with large text shows ${what} without scrolling sideways`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			await giveEveryCampaign(page, campaigns);
			await page.goto(`/${ADDRESS}`);
			await page.addStyleTag({ content: ':root { font-size: 200%; }' });
			const last = campaigns.length
				? allCampaigns(page).getByRole('listitem').last()
				: allCampaigns(page).getByText(m.all_campaigns_none_about());
			await expect(last).toBeVisible();
			await settled(page);

			const wider = await allCampaigns(page).evaluate(
				(main) => main.scrollWidth - main.clientWidth
			);
			expect(wider).toBe(0);
			await last.scrollIntoViewIfNeeded();
			await expect(last).toBeInViewport({ ratio: 1 });
		}
	);
