// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a list from its sheet on a campaign's setup in a browser: by taps, with the focus after
// it, a double tap on either Archive, and what is in sight on a narrow phone with large text. The
// question, what is typed, what is said and what the screens have after it:
// src/routes/[[campaign]]/setup/archiving-list.svelte.test.ts.
// Every test of a run shares the campaign's lists, so none of these reaches the server.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import {
	addressOf,
	answerListCorrection,
	correctList,
	giveLists,
	giveSetup,
	listNamed
} from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { settled, smallTargets } from './floor.ts';

const LISTS = [listNamed('Quests', true), listNamed('Places')];
const NARROW = { width: 320, height: 640 };
const main = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const rowsUnder = (page: Page, name: string) =>
	main(page).getByRole('list', { name, exact: true }).getByRole('listitem');
const pencilOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_edit({ name }), exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: m.list_edit_heading() });
const question = (page: Page) =>
	page.getByRole('dialog', { name: m.list_archive_question({ name: 'Places' }) });
const buttonIn = (dialog: Locator, name: string) =>
	dialog.getByRole('button', { name, exact: true });

/** Opens the setup of a campaign with these lists, each try to archive one answered by `answer`, or as the server would. Gives what was sent. */
async function openSetup(
	page: Page,
	answer: (route: Route) => unknown = (route) => correctList(page, route, LISTS),
	lists = LISTS
): Promise<unknown[]> {
	const sent: unknown[] = [];
	await answerListCorrection(page, (route) => {
		sent.push(route.request().postDataJSON());
		return answer(route);
	});
	await giveSetup(page, { name: 'Ember Coast' });
	await giveLists(page, lists);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(rowsUnder(page, m.campaign_lists())).toHaveCount(lists.length);
	return sent;
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a list is archived ${where} by taps, with the focus on Cancel and then on the setup, and its tab goes`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await openSetup(page);
			// By taps, which give a button no focus in every browser.
			await pencilOf(page, 'Places').tap();
			await buttonIn(sheet(page), m.list_archive()).tap();
			await expect(buttonIn(question(page), m.sheet_cancel())).toBeFocused();

			await buttonIn(question(page), m.list_archive()).tap();

			await expect(rowsUnder(page, m.campaign_lists())).toHaveCount(1);
			await expect(rowsUnder(page, m.campaign_lists_archived())).toHaveCount(1);
			await expect(page.getByRole('dialog')).toHaveCount(0);
			await expect(main(page)).toBeFocused();
			const done = main(page).getByText(m.list_archived_done({ name: 'Places' }));
			await expect(done).toBeInViewport({ ratio: 1 });
			expect(sent).toMatchObject([{ archived: true }]);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();
			await expect(page.getByRole('radio')).toHaveCount(1);
			await expect(page.getByRole('radio')).toHaveAccessibleName('Quests');
		}
	);

for (const { where, size, fontSize } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%' },
	{ where: 'on a narrow phone with large text', size: NARROW, fontSize: '200%' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, fontSize: '100%' }
])
	test(
		`a double tap ${where} on Archive in the sheet only asks, and one on Archive in the question archives once`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const held = Promise.withResolvers<undefined>();
			const sent = await openSetup(page, async (route) => {
				await held.promise;
				await correctList(page, route, LISTS);
			});
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			await pencilOf(page, 'Places').tap();
			await settled(page);

			// The place under the finger is free in the question, in which Archive stands elsewhere.
			const other = new RegExp(`^(?!${m.list_archive()}$)`);
			await doubleTap(page, buttonIn(sheet(page), m.list_archive()), other);

			await settled(page);
			await expect(question(page)).toBeVisible();
			expect(sent).toEqual([]);
			const archive = buttonIn(question(page), m.list_archive());
			// Where the buttons wrap, "Saving…" moves them away from under the finger.
			await doubleTap(page, archive, new RegExp(`^(?!${m.sheet_cancel()}$)`));
			await expect(question(page).getByText(m.sheet_saving())).toBeVisible();
			held.resolve(undefined);
			await expect(rowsUnder(page, m.campaign_lists())).toHaveCount(1);
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(sent).toHaveLength(1);
		}
	);

test(
	'on a narrow phone with large text the question shows whatever has the focus, and the sheet the name once it failed',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openSetup(page, (route) => route.abort('connectionreset'));
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		await pencilOf(page, 'Places').tap();
		await sheet(page).getByRole('textbox').fill('Harbours');
		await buttonIn(sheet(page), m.list_archive()).tap();
		await settled(page);
		const cancel = buttonIn(question(page), m.sheet_cancel());
		await expect(cancel).toBeFocused();
		await expect(cancel).toBeInViewport({ ratio: 1 });
		await page.keyboard.press('Tab');
		const archive = buttonIn(question(page), m.list_archive());
		await expect(archive).toBeFocused();
		await expect(archive).toBeInViewport({ ratio: 1 });
		const wider = () =>
			page.getByRole('dialog').evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
		expect(await wider()).toBe(0);
		expect(await smallTargets(page)).toEqual([]);

		await page.keyboard.press('Enter');

		const why = sheet(page).getByRole('alert');
		await expect(why).toHaveText(m.server_unreachable());
		const name = sheet(page).getByRole('textbox');
		await expect(name).toBeFocused();
		await expect(name).toHaveValue('Harbours');
		await expect(name).toBeInViewport({ ratio: 1 });
		await settled(page);
		expect(await wider()).toBe(0);
		expect(await smallTargets(page)).toEqual([]);
	}
);

test(
	'on a narrow phone the sheet shows why the list could not be archived, and the name with the focus',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openSetup(page, (route) => route.abort('connectionreset'));
		await pencilOf(page, 'Places').tap();
		await buttonIn(sheet(page), m.list_archive()).tap();

		await buttonIn(question(page), m.list_archive()).tap();

		await expect(sheet(page).getByRole('textbox')).toBeFocused();
		await expect(sheet(page).getByRole('textbox')).toBeInViewport({ ratio: 1 });
		const why = sheet(page).getByText(m.server_unreachable());
		await expect(why).toBeInViewport({ ratio: 1 });
		// The foot stays in sight over what scrolls under it.
		const archive = await buttonIn(sheet(page), m.list_archive()).boundingBox();
		await expect
			.poll(async () => {
				const box = await why.boundingBox();
				return box && archive && box.y + box.height <= archive.y;
			})
			.toBe(true);
	}
);

test(
	'the last list in use has Archive dimmed with the reason in sight, and a tap on it asks nothing',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 915 });
		const sent = await openSetup(page, undefined, [listNamed('Places')]);
		await pencilOf(page, 'Places').tap();
		const archive = buttonIn(sheet(page), m.list_archive());
		await expect(sheet(page).getByText(m.list_last_in_use())).toBeInViewport({ ratio: 1 });
		await expect(archive.locator('span', { hasText: m.list_archive() }).last()).toHaveCSS(
			'opacity',
			'0.38'
		);

		// Forced, since Playwright waits for a button that is not available.
		await archive.tap({ force: true });

		await settled(page);
		await expect(sheet(page)).toBeVisible();
		await expect(question(page)).toHaveCount(0);
		expect(sent).toEqual([]);
	}
);
