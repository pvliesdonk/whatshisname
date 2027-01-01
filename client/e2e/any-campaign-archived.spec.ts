// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign that an admin opened from the list of every one and archives or brings back, in a browser:
// where the button and the line with Bring back stand on a phone and beside the list, where the focus is
// after each, a double tap, the question while the window gets wider or narrower, and what is dimmed
// while the campaign is being archived. What is sent and what follows it:
// archiving-any-campaign.svelte.test.ts and bringing-any-campaign-back.svelte.test.ts in
// src/routes/[[campaign]]/campaigns/[[shown]]/. The question itself: setup.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { campaignNamed, giveOthersMembers, keepEveryCampaign } from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled } from './floor.ts';

const bringBack = (page: Page) =>
	page.getByRole('button', { name: m.campaign_bring_back(), exact: true });
const pencil = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.member_edit({ name: 'Bram' }) });
const pencilOfName = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.one_campaign_edit_name() });
const archive = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: m.campaign_archive(), exact: true });
const question = (page: Page) =>
	page.getByRole('dialog', { name: m.campaign_archive_question({ name: 'Ember Coast' }) });
const inQuestion = (page: Page, name: string) =>
	question(page).getByRole('button', { name, exact: true });
/** What the line that says that it is archived stands in, with the button. */
const line = (page: Page) => page.locator('[aria-live]').filter({ has: bringBack(page) });
const PHONE = { width: 412, height: 915 };
const WIDE = { width: 1280, height: 800 };
const SIZES = [
	// 16 px in from the window, and from the pane's rows.
	{ where: 'on a phone', size: PHONE, role: 'main', inset: 16 },
	{ where: 'on a tablet', size: WIDE, role: 'region', inset: 32 }
] as const;

/** Opens Ember Coast, archived unless told otherwise, and gives what this page sends of it. */
async function open(page: Page, archived = true) {
	const sent = await keepEveryCampaign(page, [
		campaignNamed('ember-coast', { name: 'Ember Coast', archived })
	]);
	await giveOthersMembers(page, 'ember-coast', [
		{ name: 'Bram', user_id: 'user-bram' },
		{ name: 'Koen', archived: true }
	]);
	await page.goto('/#/campaigns/ember-coast');
	await expect(archived ? bringBack(page) : archive(page)).toBeVisible();
	await settled(page);
	return sent;
}

/** Has the changes that this page sends of a campaign wait until what it gives is resolved. */
async function holdCorrections(page: Page) {
	const held = Promise.withResolvers<undefined>();
	await page.route('**/api/campaigns/*', async (route) => {
		await held.promise;
		await route.fallback();
	});
	return held;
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

for (const { where, size, role, inset } of SIZES) {
	test(
		`the button ${where} stands under the archived members, asks first, and gives the focus back, or to the campaign once that is archived`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await open(page, false);
			const shown = page.getByRole(role, { name: 'Ember Coast' });
			const around = await shown.boundingBox();
			const last = await page.getByRole('main').getByRole('listitem').last().boundingBox();
			const words = await shown.getByText(m.campaign_archive_line()).boundingBox();
			const button = await archive(page).boundingBox();
			if (!around || !last || !words || !button) throw new Error('something has no box');
			expect(words.x).toBe(around.x + inset);
			// 16 px, the line across, and 16 px.
			expect(words.y).toBe(last.y + last.height + 33);
			expect(button.x).toBe(words.x);
			expect(button.height).toBe(44);
			expect(button.y).toBe(words.y + words.height + 12);

			// By taps, which give a button no focus in every browser.
			await archive(page).tap();
			await expect(inQuestion(page, m.sheet_cancel())).toBeFocused();
			await inQuestion(page, m.sheet_cancel()).tap();
			await expect(question(page)).toHaveCount(0);
			await expect(archive(page)).toBeFocused();
			expect(sent).toEqual([]);
			await archive(page).tap();
			await inQuestion(page, m.campaign_archive_confirm()).tap();

			await expect(bringBack(page)).toBeVisible();
			await expect(question(page)).toHaveCount(0);
			await expect(archive(page)).toHaveCount(0);
			await expect(shown).toBeFocused();
			expect(sent).toEqual([{ archived: true }]);
		}
	);

	test(
		`a double tap ${where} on the button only asks, and one on Archive archives once`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const sent = await open(page, false);
			const held = await holdCorrections(page);

			await doubleTap(page, archive(page), new RegExp(`^(?!${m.campaign_archive()}$)`));
			await settled(page);
			await expect(question(page)).toBeVisible();
			const confirm = inQuestion(page, m.campaign_archive_confirm());
			await doubleTap(page, confirm, new RegExp(`^${m.campaign_archive_confirm()}$`));
			await expect(question(page).getByText(m.sheet_saving())).toBeVisible();
			held.resolve(undefined);

			await expect(bringBack(page)).toBeVisible();
			await settled(page);
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(sent).toEqual([{ archived: true }]);
		}
	);
}

test(
	'the question stays while the window gets wider and narrower, and the button that is there by then has the focus after Cancel',
	{ tag: '@large' },
	async ({ page }) => {
		const pane = page.locator('section').filter({ hasText: 'Bram' });
		await page.setViewportSize({ width: 839, height: 800 });
		await open(page, false);
		for (const { width, panes } of [
			{ width: 840, panes: 1 },
			{ width: 839, panes: 0 }
		]) {
			await archive(page).click();
			await expect(inQuestion(page, m.sheet_cancel())).toBeFocused();

			await page.setViewportSize({ width, height: 800 });

			await expect(pane).toHaveCount(panes);
			await settled(page);
			await expect(inQuestion(page, m.sheet_cancel())).toBeFocused();
			await inQuestion(page, m.sheet_cancel()).click();
			await expect(question(page)).toHaveCount(0);
			await expect(archive(page)).toBeFocused();
		}
	}
);

test(
	'the pencils and Bring back of a member are dimmed while the campaign is being archived and the question was closed',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(PHONE);
		await open(page, false);
		const held = await holdCorrections(page);
		const koens = page.getByRole('button', { name: m.member_bring_back_name({ name: 'Koen' }) });
		const shown = [
			pencilOfName(page).locator('svg'),
			pencil(page).locator('svg'),
			koens.getByText(m.member_bring_back())
		];
		for (const each of shown) await expect(each).toHaveCSS('opacity', '1');
		await archive(page).tap();
		await inQuestion(page, m.campaign_archive_confirm()).tap();
		await expect(question(page).getByText(m.sheet_saving())).toBeVisible();

		// As a second Back in a row does on a phone.
		await question(page).evaluate((dialog: HTMLDialogElement) => {
			dialog.close();
		});

		await expect(question(page)).toHaveCount(0);
		for (const each of shown) await expect(each).toHaveCSS('opacity', '0.38');
		await expect(page.getByRole('main').getByText(m.sheet_saving())).toBeVisible();
		held.resolve(undefined);
		await expect(bringBack(page)).toBeVisible();
	}
);
