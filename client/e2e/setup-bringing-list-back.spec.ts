// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Bringing an archived list back on a campaign's setup in a browser: by taps, with the focus after
// it, that no row moves before the list is in its new place, a double tap, and where the button
// stands with large text. What the screens have after it, what is announced and what waits for what:
// src/routes/[[campaign]]/setup/bringing-list-back.svelte.test.ts.
// Every test of a run shares the campaign's lists, so none of these reaches the server.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
	addressOf,
	answerListCorrection,
	correctList,
	giveLists,
	giveSetup,
	listNamed
} from './campaign.ts';
import { noSuchList } from '../tests/support/problems.ts';
import { settled, smallTargets } from './floor.ts';

const archivedList = (name: string) => ({ ...listNamed(name), archived: true });
const LISTS = [
	listNamed('Quests', true),
	listNamed('Places'),
	...['Rumours', 'Songs', 'Debts'].map(archivedList)
];

const main = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const rowsUnder = (page: Page, name: string) =>
	main(page).getByRole('list', { name, exact: true }).getByRole('listitem');
const inUse = (page: Page) => rowsUnder(page, m.campaign_lists());
const archived = (page: Page) => rowsUnder(page, m.campaign_lists_archived());
const buttonOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_bring_back_name({ name }), exact: true });
const pencilOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_edit({ name }), exact: true });
const done = (name: string) => m.list_brought_back({ name });

/** Opens the setup of a campaign with these lists, each try to bring one back answered by `answer`, or as the server would. Gives what was sent. */
async function openSetup(page: Page, answer?: (route: Route) => unknown): Promise<unknown[]> {
	const sent: unknown[] = [];
	let now: Parameters<typeof giveLists>[1] = LISTS;
	await answerListCorrection(page, async (route) => {
		const id = new URL(route.request().url()).pathname.split('/').at(-1);
		sent.push({ id, ...(route.request().postDataJSON() as object) });
		if (answer) await answer(route);
		else now = await correctList(page, route, now);
	});
	await giveSetup(page, { name: 'Ember Coast' });
	await giveLists(page, LISTS);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(archived(page)).toHaveCount(3);
	return sent;
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`archived lists are brought back ${where} by taps, one after the other, with the focus on the pencil, and the tabs follow`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await openSetup(page);
			// By taps, which give a button no focus in every browser.
			await buttonOf(page, 'Songs').tap();

			await expect(inUse(page).locator('p:first-child')).toHaveText(['Quests', 'Places', 'Songs']);
			await expect(pencilOf(page, 'Songs')).toBeFocused();
			// All of it is seen: what is there for a screen reader alone is cut off.
			await expect(main(page).getByText(done('Songs'))).toBeInViewport({ ratio: 1 });
			// Not the one before it, which comes where that was tapped: a tap so soon is dropped there.
			await buttonOf(page, 'Debts').tap();
			await expect(archived(page)).toHaveCount(1);
			await expect(pencilOf(page, 'Debts')).toBeFocused();
			await expect(main(page).getByText(done('Songs'))).toHaveCount(0);
			expect(sent).toMatchObject([
				{ id: 'Songs', archived: false },
				{ id: 'Debts', archived: false }
			]);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();
			const tabs = page.getByRole('radio');
			await expect(tabs).toHaveCount(4);
			for (const [at, name] of ['Quests', 'Places', 'Songs', 'Debts'].entries())
				await expect(tabs.nth(at)).toHaveAccessibleName(name);
		}
	);

test(
	'a double tap brings one list back, and no row moves until the campaign was read after it',
	{ tag: '@large' },
	async ({ page }) => {
		await page.clock.install();
		const sent = await openSetup(page);
		const mayRead = Promise.withResolvers<undefined>();
		let isHeld = false;
		// A read shows once all of it is there, so it waits for the sessions too.
		await page.route('**/api/campaigns/*/sessions*', async (route) => {
			if (isHeld) await mayRead.promise;
			await route.fallback();
		});
		await settled(page);
		const boxes = () =>
			Promise.all(['Rumours', 'Songs', 'Debts'].map((name) => buttonOf(page, name).boundingBox()));
		const before = await boxes();
		const box = before[1];
		if (!box) throw new Error('there is nothing to tap');
		const spot = [box.x + box.width / 2, box.y + box.height / 2] as const;
		isHeld = true;
		// However slow the machine is, no time passes for the page between the taps.
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

		await page.touchscreen.tap(...spot);
		await expect(main(page).getByText(done('Songs'))).toBeVisible();

		expect(await boxes()).toEqual(before);
		mayRead.resolve(undefined);
		await expect(inUse(page)).toHaveCount(3);
		await page.touchscreen.tap(...spot);
		await settled(page);
		expect(sent).toHaveLength(1);
		await expect(archived(page)).toHaveCount(2);
	}
);

test(
	'the button stands under the name on a narrow phone with large text, also once it failed',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await openSetup(page, (route) => route.abort('connectionrefused'));
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		await buttonOf(page, 'Songs').tap();
		const row = archived(page).filter({ hasText: 'Songs' });
		const why = row.getByText(m.server_unreachable());
		await expect(why).toBeVisible();
		await settled(page);

		const [words, button] = [await why.boundingBox(), await buttonOf(page, 'Songs').boundingBox()];

		if (!words || !button) throw new Error('the words or the button has no box');
		expect(button.y).toBeGreaterThanOrEqual(words.y + words.height);
		expect(button.x + button.width).toBe(312);
		expect(await smallTargets(page)).toEqual([]);
		// The same words under the rows are for a screen reader alone.
		const told = main(page).locator('[aria-live]').getByText(m.server_unreachable());
		await told.scrollIntoViewIfNeeded();
		await expect(told).not.toBeInViewport({ ratio: 0.5 });
		const wider = await main(page).evaluate((screen) => screen.scrollWidth - screen.clientWidth);
		expect(wider).toBe(0);
	}
);

test(
	'why a list was not brought back is seen under the rows once it has none',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page, async (route) => {
			await giveLists(
				page,
				LISTS.filter(({ name }) => name !== 'Songs')
			);
			const refusal = noSuchList();
			await route.fulfill({
				status: refusal.status,
				contentType: 'application/problem+json',
				json: (await refusal.json()) as unknown
			});
		});

		await buttonOf(page, 'Songs').tap();

		await expect(archived(page)).toHaveCount(2);
		const why = main(page).getByText(m.list_gone({ name: 'Songs' }));
		await expect(why).toBeInViewport({ ratio: 1 });
	}
);
