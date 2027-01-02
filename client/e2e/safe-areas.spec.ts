// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The page under a phone's status bar, home indicator and notch (#296): it
// covers the whole screen and pads its bars with the safe areas
// (docs/design/reference/web-app-install.md, Safe areas).

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import {
	addressOf,
	answerListCorrection,
	correctList,
	giveArchived,
	giveEntities,
	giveJournal,
	giveLists,
	giveMembers,
	giveSessions,
	giveUsers,
	latestSession,
	listNamed,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

// Why a test runs in Chromium only: it sets the safe areas through Chromium's
// DevTools protocol, which WebKit has not got in Playwright.
const CHROMIUM_ONLY = "sets the safe areas through Chromium's DevTools protocol";

/** The safe areas an iPhone gives a page in portrait: the status bar and the home indicator. */
const PORTRAIT = { top: 47, right: 0, bottom: 34, left: 0 };

/**
 * Gives the page safe areas, as a phone does, and returns the session that set them.
 *
 * Every inset is set, its maximum too: one left out reads as undefined.
 */
async function withSafeAreas(page: Page, insets: typeof PORTRAIT) {
	const devtools = await page.context().newCDPSession(page);
	await devtools.send('Emulation.setSafeAreaInsetsOverride', {
		insets: {
			...insets,
			topMax: insets.top,
			rightMax: insets.right,
			bottomMax: insets.bottom,
			leftMax: insets.left
		}
	});
	return devtools;
}

/** Gives the campaign an entity in its first list, at `#/ferryman`, and answers with that list. */
async function giveFerryman(page: Page) {
	const [list] = (await servedCampaign(page.request)).lists;
	await giveEntities(page, [
		{
			id: 'ferryman',
			list_id: list.id,
			title: 'Find the missing ferryman',
			summary: 'Nobody has crossed the river since he vanished.',
			parent_id: null,
			latest_session_number: null
		}
	]);
	await giveSessions(page, [latestSession(3)]);
	return list;
}

/** The bottom padding of the panel's bar, the one around its field. */
async function barPaddingBottom(page: Page): Promise<string> {
	return page
		.getByRole('textbox', { name: m.bar_label() })
		.evaluate((field) => getComputedStyle(field.closest('.bar') ?? field).paddingBottom);
}

test('the page asks to cover the whole screen', { tag: '@large' }, async ({ page }) => {
	await page.goto('/');

	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
		'content',
		/(^|, )viewport-fit=cover(,|$)/
	);
});

test(
	'the page asks for a keyboard that shrinks the page itself in Chromium only',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

		const asks = /(^|, )interactive-widget=resizes-content(,|$)/;
		const viewport = page.locator('meta[name="viewport"]');
		if (browserName === 'chromium') await expect(viewport).toHaveAttribute('content', asks);
		else await expect(viewport).not.toHaveAttribute('content', asks);
	}
);

test(
	'the top bar and its menu sit below the status bar',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		// The page whose bar has a menu: who is logged in, the version, Log out.
		await giveSessions(page, [latestSession(3)]);
		await page.goto('/');
		await withSafeAreas(page, PORTRAIT);

		const title = await page.getByRole('heading', { level: 1 }).boundingBox();
		await page.getByRole('button', { name: m.menu() }).click();
		const menu = await page.locator('[popover]').boundingBox();
		const bar = await page.locator('header').boundingBox();

		expect(title?.y).toBeGreaterThanOrEqual(PORTRAIT.top);
		expect(bar?.height).toBeCloseTo(64 + PORTRAIT.top, 0);
		expect(menu?.y).toBeCloseTo((bar?.y ?? 0) + (bar?.height ?? 0), 0);
	}
);

test(
	"an entity's panel over the main screen keeps clear of the status bar and of a notch, and ＋ of the notch once",
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		const list = await giveFerryman(page);
		await page.goto('/#/ferryman');
		await withSafeAreas(page, PORTRAIT);
		const back = page.getByRole('button', { name: m.panel_back({ list: list.name }) });

		// The panel itself starts below the status bar, so what scrolls in it never passes under it.
		await expect
			.poll(async () => (await page.getByRole('article').boundingBox())?.y)
			.toBeCloseTo(PORTRAIT.top, 0);
		expect((await back.boundingBox())?.y).toBeGreaterThanOrEqual(PORTRAIT.top);

		// On its side, narrower than the list beside the panel: a notch at either edge.
		await page.setViewportSize({ width: 812, height: 375 });
		await withSafeAreas(page, { top: 0, right: 50, bottom: 21, left: 50 });
		const more = await page.getByRole('button', { name: m.panel_more() }).boundingBox();

		expect((await back.boundingBox())?.x).toBeGreaterThanOrEqual(50);
		expect((more?.x ?? 0) + (more?.width ?? 0)).toBeLessThanOrEqual(812 - 50);

		// ＋ keeps 1rem from the notch's edge, the inset counted once.
		await page.goto('/');
		const add = page.getByRole('button', { name: m.add_entity() });
		await expect
			.poll(async () => {
				const box = await add.boundingBox();
				return (box?.x ?? 0) + (box?.width ?? 0);
			})
			.toBeCloseTo(812 - 50 - 16, 0);
	}
);

test(
	'beside the list, the panel takes no room for the status bar, which the top bar takes',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await page.setViewportSize({ width: 1024, height: 1366 });
		await giveFerryman(page);
		await page.goto('/#/ferryman');
		const panel = page.getByRole('article');
		const edit = page.getByRole('button', { name: m.panel_edit() });
		const editFromTop = async () =>
			((await edit.boundingBox())?.y ?? 0) - ((await panel.boundingBox())?.y ?? 0);
		const without = await editFromTop();

		// A tablet's status bar.
		await withSafeAreas(page, { top: 24, right: 0, bottom: 20, left: 0 });

		await expect.poll(editFromTop).toBeCloseTo(without, 0);
	}
);

test(
	'the last entry to choose keeps clear of the home indicator, without the bar that is there otherwise',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		const { id: list_id } = await giveFerryman(page);
		const journal = Array.from({ length: 30 }, (_, at) => entry(at + 1, 'Gone by morning.'));
		const ferryman = { id: 'ferryman', list_id, title: 'Find the missing ferryman', summary: '' };
		await giveJournal(page, { ...ferryman, parent_id: null, latest_session_number: 30 }, journal);
		await page.goto('/#/ferryman');
		await withSafeAreas(page, PORTRAIT);
		const panel = page.getByRole('article');
		await panel.getByRole('button', { name: m.panel_edit() }).click();
		const last = panel.getByRole('button', { name: m.entry_correct_session({ number: 30 }) });
		await expect(last).toBeVisible();

		await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});

		const end = async () => {
			const box = await last.boundingBox();
			return (box?.y ?? Infinity) + (box?.height ?? 0);
		};
		await expect
			.poll(end)
			.toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) - PORTRAIT.bottom);
	}
);

test(
	"the panel's bar and the sheet keep clear of the home indicator, and take no room for it on the keyboard",
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await giveFerryman(page);
		await page.goto('/#/ferryman');
		const devtools = await withSafeAreas(page, PORTRAIT);

		// 0.125rem of its own under the line of its state, and the home indicator's 34 px.
		await expect.poll(() => barPaddingBottom(page)).toBe('36px');

		// Page scale 2 halves the visual viewport, as a phone's keyboard does
		// (docs/design/reference/on-screen-keyboard.md): the bar sits on it, and
		// the keyboard covers the home indicator.
		await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
		await page.waitForFunction(() => window.visualViewport?.scale === 2);
		await expect.poll(() => barPaddingBottom(page)).toBe('2px');

		await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
		await page.goto('/');
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		const sheetPaddingBottom = () =>
			sheet.evaluate(
				(dialog) => getComputedStyle(dialog.firstElementChild ?? dialog).paddingBottom
			);
		// 1.5rem of its own, and the home indicator's 34 px.
		await expect.poll(sheetPaddingBottom).toBe('58px');

		await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
		await page.waitForFunction(() => window.visualViewport?.scale === 2);
		await expect.poll(sheetPaddingBottom).toBe('24px');
	}
);

test(
	'the line at the foot of a panel in an archived campaign keeps clear of the home indicator',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await giveFerryman(page);
		await giveArchived(page);
		await page.goto(`/${await addressOf(page, 'ferryman')}`);
		await withSafeAreas(page, PORTRAIT);
		// The words, their column, and the line across the panel.
		const line = page.getByRole('article').getByText(m.campaign_archived()).locator('../..');
		const height = page.viewportSize()?.height ?? 0;

		await expect
			.poll(async () => {
				const box = await line.boundingBox();
				return (box?.y ?? 0) + (box?.height ?? 0);
			})
			.toBeCloseTo(height - PORTRAIT.bottom, 0);
	}
);

test(
	'the roster scrolls below the status bar, and its end and its sheets keep clear of the home indicator',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await giveMembers(
			page,
			Array.from({ length: 20 }, (_, at) => ({ name: `Guest ${String(at)}` }))
		);
		await giveUsers(
			page,
			Array.from({ length: 20 }, (_, at) => ({
				id: `user-guest-${String(at)}`,
				name: `Guest ${String(at)}`,
				preferred_username: null
			}))
		);
		await page.goto(`/${await addressOf(page, 'roster')}`);
		const main = page.getByRole('main', { name: m.roster() });
		await expect(main).toBeVisible();
		await withSafeAreas(page, PORTRAIT);

		await expect.poll(async () => (await main.boundingBox())?.y).toBeCloseTo(PORTRAIT.top, 0);
		await main.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});
		const last = await page.getByRole('listitem').last().boundingBox();
		const height = page.viewportSize()?.height ?? 0;
		expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThanOrEqual(height - PORTRAIT.bottom);

		for (const name of [m.member_add(), m.member_edit({ name: 'Joost' })]) {
			await page.getByRole('button', { name }).click();
			const cancel = page.getByRole('button', { name: m.sheet_cancel() });
			await expect
				.poll(async () => {
					const box = await cancel.boundingBox();
					return (box?.y ?? height) + (box?.height ?? 0);
				})
				.toBeLessThanOrEqual(height - PORTRAIT.bottom);
			await cancel.click();
		}

		await page.getByRole('button', { name: m.member_edit({ name: 'Sanne' }) }).click();
		await page.getByRole('button', { name: m.member_choose_user_name() }).click();
		const picker = page.getByRole('dialog', { name: m.users_heading({ name: 'Sanne' }) });
		await expect(picker.getByText('Sanne Vos')).toBeVisible();
		await expect
			.poll(async () => {
				const box = await picker.getByRole('button', { name: m.sheet_cancel() }).boundingBox();
				return (box?.y ?? height) + (box?.height ?? 0);
			})
			.toBeLessThanOrEqual(height - PORTRAIT.bottom);
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');

		await page.getByRole('button', { name: m.member_edit({ name: 'Anna' }) }).click();
		await page.getByRole('button', { name: m.member_archive() }).click();
		const question = page.getByRole('dialog', { name: m.member_archive_yourself() });
		const archive = question.getByRole('button', { name: m.member_archive() });
		await expect
			.poll(async () => {
				const box = await archive.boundingBox();
				return (box?.y ?? height) + (box?.height ?? 0);
			})
			.toBeLessThanOrEqual(height - PORTRAIT.bottom);
	}
);

test(
	"the end of a campaign's setup, its sheets and the questions before archiving keep clear of the home indicator",
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		// So low that the setup scrolls.
		await page.setViewportSize({ width: 412, height: 300 });
		await page.goto(`/${await addressOf(page, 'setup')}`);
		const [list] = (await servedCampaign(page.request)).lists;
		const archive = page.getByRole('button', { name: m.campaign_archive(), exact: true });
		await expect(archive).toBeVisible();
		await withSafeAreas(page, PORTRAIT);
		const height = page.viewportSize()?.height ?? 0;
		/** Waits until the end of this button is clear of the home indicator. */
		const isClear = (button: Locator) =>
			expect
				.poll(async () => {
					const box = await button.boundingBox();
					return (box?.y ?? height) + (box?.height ?? 0);
				})
				.toBeLessThanOrEqual(height - PORTRAIT.bottom);
		/** Scrolls this to its end, which it has to have out of sight. */
		const scrollDown = async (scroller: Locator) => {
			await settled(page);
			const top = await scroller.evaluate((element) => {
				element.scrollTop = element.scrollHeight;
				return element.scrollTop;
			});
			expect(top).toBeGreaterThan(0);
		};
		await scrollDown(page.getByRole('main', { name: m.campaign_setup() }));
		await isClear(archive);

		await archive.click();
		await scrollDown(page.getByRole('dialog'));
		await isClear(page.getByRole('button', { name: m.campaign_archive_confirm(), exact: true }));
		await page.getByRole('button', { name: m.sheet_cancel() }).click();

		for (const name of [m.campaign_edit(), m.list_edit({ name: list.name }), m.list_add()]) {
			await page.getByRole('button', { name, exact: true }).click();
			await isClear(page.getByRole('button', { name: m.sheet_cancel() }));
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog')).toHaveCount(0);
		}

		await page.getByRole('button', { name: m.list_edit({ name: list.name }) }).click();
		await page.getByRole('button', { name: m.list_archive(), exact: true }).click();
		const question = page.getByRole('dialog', {
			name: m.list_archive_question({ name: list.name })
		});
		await scrollDown(question);
		await isClear(question.getByRole('button', { name: m.list_archive(), exact: true }));
	}
);

test(
	"a list's row that is moved out of the window scrolls clear of the home indicator",
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		const height = 400;
		await page.setViewportSize({ width: 412, height });
		const lists = ['Quests', 'Places', 'People', 'Lore', 'Loot', 'Ships', 'Songs'].map((name) =>
			listNamed(name)
		);
		await answerListCorrection(page, (route) => correctList(page, route, lists));
		await giveLists(page, lists);
		await page.goto(`/${await addressOf(page, 'setup')}`);
		const down = page.getByRole('button', { name: m.list_move_down({ name: 'People' }) });
		await expect(down).toBeVisible();
		await withSafeAreas(page, PORTRAIT);
		await settled(page);
		const row = page.getByRole('listitem').filter({ hasText: 'People' });
		const bottom = () =>
			row.evaluate((element) => Math.round(element.getBoundingClientRect().bottom));
		// The next row ends under the indicator or below the window.
		expect((await bottom()) + 60).toBeGreaterThan(height - PORTRAIT.bottom);

		await down.click();

		await expect(page.getByRole('listitem').nth(3)).toContainText('People');
		await expect.poll(bottom).toBe(height - PORTRAIT.bottom);
	}
);

test(
	'the sheet that fills the screen above a keyboard keeps clear of the status bar',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await page.setViewportSize({ width: 411, height: 334 });
		await giveFerryman(page);
		await page.goto('/');
		await withSafeAreas(page, PORTRAIT);
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await expect.poll(async () => (await sheet.boundingBox())?.y).toBe(0);

		const heading = await sheet.getByRole('heading').boundingBox();
		expect(heading?.y).toBeGreaterThanOrEqual(PORTRAIT.top);
	}
);

test(
	'on a phone on its side, the content keeps clear of a notch at either edge, and the menu of the home indicator',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await page.setViewportSize({ width: 852, height: 393 });
		await page.goto('/');
		await withSafeAreas(page, { top: 0, right: 59, bottom: 21, left: 59 });

		const title = await page.getByRole('heading', { level: 1 }).boundingBox();
		await page.getByRole('button', { name: m.menu() }).click();
		await expect(page.getByRole('link', { name: m.all_campaigns() })).toBeVisible();
		const menu = await page.locator('[popover]').boundingBox();

		expect(title?.x).toBeGreaterThanOrEqual(59);
		expect((menu?.x ?? 0) + (menu?.width ?? 0)).toBeLessThanOrEqual(852 - 59);
		expect((menu?.y ?? 0) + (menu?.height ?? 0)).toBeLessThanOrEqual(393 - 21);
	}
);
