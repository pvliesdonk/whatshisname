// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// An archived campaign that an admin opened from the list of every one, in a browser: where the line
// with Bring back stands on a phone and beside the list, where the focus is once it has gone, and a
// double tap. What is sent and what follows it: bringing-any-campaign-back.svelte.test.ts in
// src/routes/[[campaign]]/campaigns/[[shown]]/.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { campaignNamed, giveOthersMembers, keepEveryCampaign } from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled } from './floor.ts';

const bringBack = (page: Page) =>
	page.getByRole('button', { name: m.campaign_bring_back(), exact: true });
const pencil = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.member_edit({ name: 'Bram' }) });
/** What the line that says that it is archived stands in, with the button. */
const line = (page: Page) => page.locator('[aria-live]').filter({ has: bringBack(page) });
const PHONE = { width: 412, height: 915 };
const WIDE = { width: 1280, height: 800 };

/** Opens Ember Coast, archived, and gives what this page sends of it. */
async function open(page: Page) {
	const sent = await keepEveryCampaign(page, [
		campaignNamed('ember-coast', { name: 'Ember Coast', archived: true })
	]);
	await giveOthersMembers(page, 'ember-coast', [{ name: 'Bram', user_id: 'user-bram' }]);
	await page.goto('/#/campaigns/ember-coast');
	await expect(bringBack(page)).toBeVisible();
	await settled(page);
	return sent;
}

test(
	'an archived campaign has the line with Bring back across a phone, under the bar, and once it is back its screen has the focus',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(PHONE);
		const sent = await open(page);
		await expect(pencil(page)).toHaveCount(0);
		expect(await line(page).boundingBox()).toMatchObject({ x: 0, y: 64, width: PHONE.width });

		await bringBack(page).tap();

		await expect(pencil(page)).toBeVisible();
		await expect(bringBack(page)).toHaveCount(0);
		await expect(page.getByText(m.campaign_brought_back())).toBeInViewport({ ratio: 1 });
		await expect(page.getByRole('main', { name: 'Ember Coast' })).toBeFocused();
		expect(sent).toEqual([{ archived: false }]);
	}
);

test(
	'an archived campaign has that line in the pane on a tablet, with round corners and room around it, and once it is back the pane has the focus',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(WIDE);
		await open(page);
		const pane = page.getByRole('region', { name: 'Ember Coast' });
		const [around, within] = [await pane.boundingBox(), await line(page).boundingBox()];
		if (!around || !within) throw new Error('the pane or the line has no box');
		expect(within.x).toBe(around.x + 16);
		expect(within.width).toBe(around.width - 32);
		const corners = await line(page)
			.locator(':scope > *')
			.evaluate((shown) => getComputedStyle(shown).borderRadius);
		expect(corners).toBe('16px');

		await bringBack(page).tap();

		await expect(pencil(page)).toBeVisible();
		await expect(pane).toBeFocused();
	}
);

test(
	'a double tap on Bring back brings the campaign back, and opens nothing that comes under the finger',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(PHONE);
		await page.clock.install();
		const sent = await open(page);

		await doubleTap(page, bringBack(page), new RegExp(`^(?!${m.campaign_bring_back()}$)`));

		await expect(pencil(page)).toBeVisible();
		await settled(page);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(sent).toEqual([{ archived: false }]);
	}
);
