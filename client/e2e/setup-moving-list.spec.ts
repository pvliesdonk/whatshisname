// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Moving a list on a campaign's setup in a browser: the focus, also at the end of the order and where
// a read puts the row elsewhere, a second tap on what came under the finger, that nothing else
// moves, a row that leaves the window, and where the buttons stand with large text. What the
// screens have after it, what is announced and what waits for what:
// src/routes/[[campaign]]/setup/moving-list.svelte.test.ts.
// Every test of a run shares the campaign's lists, so none of these reaches the server.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import {
	addList,
	addressOf,
	answerList,
	answerListCorrection,
	correctList,
	giveLists,
	giveSetup,
	leaveListCorrectionUnanswered,
	listNamed,
	returnToPage
} from './campaign.ts';
import { accessibilityProblems, settled, smallTargets } from './floor.ts';

type Lists = Parameters<typeof giveLists>[1];

const [QUESTS, PLACES, LOOT] = [listNamed('Quests', true), listNamed('Places'), listNamed('Loot')];
const LISTS = [QUESTS, PLACES, LOOT];
const PHONE = { where: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%' };
const NARROW = {
	where: 'on a narrow phone with large text',
	size: { width: 320, height: 900 },
	fontSize: '200%'
};
const TABLET = { where: 'on a tablet', size: { width: 1280, height: 800 }, fontSize: '100%' };

const main = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const rows = (page: Page) =>
	main(page).getByRole('list', { name: m.campaign_lists(), exact: true }).getByRole('listitem');
const rowOf = (page: Page, name: string) => rows(page).filter({ hasText: name });
const up = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_move_up({ name }), exact: true });
const down = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_move_down({ name }), exact: true });
const pencilOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_edit({ name }), exact: true });
const showsLists = (page: Page, ...names: string[]) =>
	expect(rows(page).locator('p:first-child')).toHaveText(names);

/** Opens the setup of a campaign with these lists, each move of one answered as the server would, or by `answer`. Gives what was sent. */
async function openSetup(
	page: Page,
	{ lists = LISTS, answer }: { lists?: Lists; answer?: (route: Route) => unknown } = {}
): Promise<unknown[]> {
	const sent: unknown[] = [];
	let now = lists;
	await answerListCorrection(page, async (route) => {
		const id = new URL(route.request().url()).pathname.split('/').at(-1);
		sent.push({ id, ...(route.request().postDataJSON() as object) });
		if (answer) await answer(route);
		else now = await correctList(page, route, now);
	});
	await giveSetup(page, { name: 'Ember Coast' });
	await giveLists(page, lists);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(rows(page)).toHaveCount(lists.length);
	return sent;
}

const withFont = (page: Page, size: string) =>
	page.addStyleTag({ content: `:root { font-size: ${size}; }` });

const middleOf = async (target: Locator): Promise<[number, number]> => {
	const box = await target.boundingBox();
	if (!box) throw new Error('there is nothing to tap');
	return [box.x + box.width / 2, box.y + box.height / 2];
};

/** The button at a place on the screen, if one is there: its name, and whether it says that it does nothing. */
const buttonAt = (page: Page, [x, y]: [number, number]) =>
	page.evaluate(
		([across, along]) => {
			const button = document.elementFromPoint(across, along)?.closest('button');
			return button ? { name: button.ariaLabel, waits: button.ariaDisabled === 'true' } : undefined;
		},
		[x, y] as const
	);

for (const { where, size } of [PHONE, TABLET])
	test(
		`a list is moved ${where} by taps, with the focus on the button, and the tabs follow`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await openSetup(page);
			// By taps, which give a button no focus in every browser.
			await down(page, 'Quests').tap();

			await showsLists(page, 'Places', 'Quests', 'Loot');
			await expect(down(page, 'Quests')).toBeFocused();
			await expect(
				rowOf(page, 'Quests').getByText(m.list_place({ place: 2, count: 3 }))
			).toBeVisible();
			await expect(down(page, 'Quests')).toBeEnabled();
			await down(page, 'Quests').tap();
			await showsLists(page, 'Places', 'Loot', 'Quests');
			await expect(down(page, 'Quests')).toBeFocused();
			await expect(down(page, 'Quests')).toBeDisabled();
			expect(sent).toMatchObject([
				{ id: 'Quests', place: 2 },
				{ id: 'Quests', place: 3 }
			]);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();
			const tabs = page.getByRole('radio');
			await expect(tabs).toHaveCount(3);
			for (const [at, name] of ['Places', 'Loot', 'Quests'].entries())
				await expect(tabs.nth(at)).toHaveAccessibleName(name);
		}
	);

test(
	'the buttons of a row have the focus in the order that they stand in, and keep it at the end of the order and through a read',
	{ tag: '@large' },
	async ({ page }) => {
		const sent = await openSetup(page);
		await up(page, 'Places').focus();
		for (const next of [down(page, 'Places'), pencilOf(page, 'Places'), up(page, 'Loot')]) {
			await page.keyboard.press('Tab');
			await expect(next).toBeFocused();
		}
		await up(page, 'Places').focus();

		await page.keyboard.press('Enter');

		await showsLists(page, 'Places', 'Quests', 'Loot');
		await expect(up(page, 'Places')).toBeFocused();
		await expect(up(page, 'Places')).toBeDisabled();
		await expect(down(page, 'Places')).toBeEnabled();
		// At the end it does nothing.
		await page.keyboard.press('Enter');
		for (const order of [
			[LOOT, PLACES, QUESTS],
			[PLACES, QUESTS, LOOT],
			[QUESTS, LOOT, PLACES]
		]) {
			await giveLists(page, order);
			await returnToPage(page);
			await showsLists(page, ...order.map(({ name }) => name));
			await expect(up(page, 'Places')).toBeFocused();
		}
		expect(sent).toHaveLength(1);
	}
);

for (const { where, size, fontSize } of [PHONE, NARROW, TABLET])
	test(
		`a double tap ${where} moves one list one place, and no button that looks usable then ignores a tap`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const sent = await openSetup(page);
			await withFont(page, fontSize);
			await settled(page);
			const spot = await middleOf(down(page, 'Quests'));
			const tap = () => page.touchscreen.tap(...spot);
			// However slow the machine is, no time passes for the page between the taps.
			await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
			await tap();
			await showsLists(page, 'Places', 'Quests', 'Loot');
			await expect(down(page, 'Quests')).toBeFocused();
			const spotNow = await middleOf(down(page, 'Places'));

			// What came under the finger is another list's button, which shows that it waits.
			await page.touchscreen.tap(...spotNow);
			expect(await buttonAt(page, spotNow)).toEqual({
				name: m.list_move_down({ name: 'Places' }),
				waits: true
			});
			await page.clock.runFor(400);
			await page.touchscreen.tap(...spotNow);
			await page.clock.runFor(400);
			expect(await buttonAt(page, spotNow)).toMatchObject({ waits: true });
			await showsLists(page, 'Places', 'Quests', 'Loot');
			expect(sent).toHaveLength(1);

			await page.clock.runFor(200);
			expect(await buttonAt(page, spotNow)).toMatchObject({ waits: false });
			await page.touchscreen.tap(...spotNow);
			await showsLists(page, 'Quests', 'Places', 'Loot');
			expect(sent).toMatchObject([
				{ id: 'Quests', place: 2 },
				{ id: 'Places', place: 2 }
			]);
		}
	);

test(
	'a double tap moves one list, also where the line over it goes as it is tapped',
	{ tag: '@large' },
	async ({ page }) => {
		await page.clock.install();
		const SHIPS = listNamed('Ships');
		await answerList(page, (route) => addList(page, route, LISTS));
		let now: Lists = [...LISTS, SHIPS];
		const sent = await openSetup(page, {
			answer: async (route) => {
				now = await correctList(page, route, now);
			}
		});
		await page.getByRole('button', { name: m.list_add(), exact: true }).click();
		await page.getByRole('textbox', { name: m.list_name() }).fill('Ships');
		await page.getByRole('button', { name: m.sheet_add(), exact: true }).click();
		const added = page.getByText(m.list_added({ name: 'Ships' }));
		await expect(added).toBeVisible();
		await expect(rows(page)).toHaveCount(4);
		await expect(down(page, 'Places')).toBeEnabled();
		await settled(page);
		const spot = await middleOf(down(page, 'Places'));
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

		await page.touchscreen.tap(...spot);
		await showsLists(page, 'Quests', 'Loot', 'Places', 'Ships');
		await expect(added).toHaveCount(0);
		await page.touchscreen.tap(...spot);
		await page.clock.resume();

		await expect(down(page, 'Places')).toBeEnabled();
		await showsLists(page, 'Quests', 'Loot', 'Places', 'Ships');
		expect(sent).toHaveLength(1);
	}
);

const LONG = { ...listNamed('Lore & rumours of the North', true), id: 'Lore' };
const SHORT = { ...listNamed('Lore & rumours'), id: 'Lore' };

for (const { where, size, moved } of [
	{ ...PHONE, moved: LONG },
	// A name and a place of one line each, in a wide font too: together they fit in the row's least height.
	{ ...NARROW, where: 'on a narrow phone', moved: SHORT },
	{ ...TABLET, moved: LONG }
])
	test(
		`nothing but the two lists moves ${where} while a list is moved and after it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const held = Promise.withResolvers<undefined>();
			const { name } = moved;
			const lists = [moved, PLACES, LOOT];
			await openSetup(page, {
				lists,
				answer: async (route) => {
					await held.promise;
					await correctList(page, route, lists);
				}
			});
			const places = async () => {
				await settled(page);
				const all = [rows(page).nth(2), page.getByRole('button', { name: m.list_add() })];
				return Promise.all(all.map((each) => each.boundingBox()));
			};
			const before = await places();

			await down(page, name).tap();
			await expect(rowOf(page, name).getByText(m.sheet_saving())).toBeVisible();
			expect(await places()).toEqual(before);
			held.resolve(undefined);

			await showsLists(page, 'Places', name, 'Loot');
			await expect(rowOf(page, name)).toContainText(m.list_place({ place: 2, count: 3 }));
			expect(await places()).toEqual(before);
		}
	);

test(
	'a list that could not be moved says so in its row, keeps the focus, and is moved by the next tap',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await openSetup(page, {
			answer: (route) =>
				++tries === 1 ? route.abort('connectionreset') : correctList(page, route, LISTS)
		});
		await down(page, 'Quests').tap();
		const why = rowOf(page, 'Quests').getByText(m.server_unreachable());
		await expect(why).toBeVisible();
		await expect(down(page, 'Quests')).toBeFocused();
		await expect(down(page, 'Quests')).toBeEnabled();
		await showsLists(page, 'Quests', 'Places', 'Loot');

		await down(page, 'Quests').tap();

		await showsLists(page, 'Places', 'Quests', 'Loot');
		await expect(why).toHaveCount(0);
		expect(tries).toBe(2);
	}
);

test(
	'a list that is moved out of the window is scrolled to, one that stays in it is not, nor one that the user scrolled away from',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 412, height: 400 });
		const names = ['Quests', 'Places', 'People', 'Lore', 'Loot', 'Ships', 'Songs', 'Debts'];
		const lists = names.map((name) => listNamed(name));
		const held = Promise.withResolvers<undefined>();
		let isHeld = false;
		let now: Lists = lists;
		await openSetup(page, {
			lists,
			answer: async (route) => {
				if (isHeld) await held.promise;
				now = await correctList(page, route, now);
			}
		});
		const scrolled = () => main(page).evaluate((element) => element.scrollTop);
		const scrollTo = (top: number) =>
			main(page).evaluate((element, to) => {
				element.scrollTop = to;
			}, top);

		await down(page, 'Places').tap();
		await expect(rows(page).nth(2)).toContainText('Places');
		await expect(down(page, 'Places')).toBeEnabled();
		expect(await scrolled()).toBe(0);

		// Scrolled so that the row of Lore is the last one in the window.
		const last = await rows(page).nth(3).boundingBox();
		if (!last) throw new Error('the row has no box');
		await scrollTo(last.y + last.height - 400);
		const before = await scrolled();
		await down(page, 'Lore').tap();
		await expect(rows(page).nth(4)).toContainText('Lore');
		await expect(rowOf(page, 'Lore')).toBeInViewport({ ratio: 1 });
		expect(await scrolled()).toBe(before + last.height);
		// The screen scrolls, and not the page around it, which what is there for a screen reader alone could make longer.
		const longer = await page.evaluate(() => {
			const { scrollHeight, clientHeight } = document.documentElement;
			return scrollHeight - clientHeight;
		});
		expect(longer).toBe(0);

		await expect(down(page, 'Lore')).toBeEnabled();
		isHeld = true;
		await down(page, 'Lore').tap();
		await expect(rowOf(page, 'Lore').getByText(m.sheet_saving())).toBeVisible();
		await scrollTo(0);
		held.resolve(undefined);
		await expect(rows(page).nth(5)).toContainText('Lore');
		await expect(down(page, 'Lore')).toBeEnabled();
		expect(await scrolled()).toBe(0);
	}
);

test(
	'a row with the focus is scrolled to when a read alone takes it out of the window, and without the focus nothing scrolls',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 412, height: 400 });
		const others = ['Places', 'People', 'Lore', 'Loot', 'Ships', 'Songs', 'Debts'].map((name) =>
			listNamed(name)
		);
		await openSetup(page, { lists: [QUESTS, ...others] });
		const scrolled = () => main(page).evaluate((element) => element.scrollTop);
		await expect(main(page)).toBeFocused();
		await giveLists(page, [...others, QUESTS]);
		await returnToPage(page);
		await expect(rows(page).last()).toContainText('Quests');
		expect(await scrolled()).toBe(0);
		await expect(rowOf(page, 'Quests')).not.toBeInViewport();

		await up(page, 'Places').focus();
		await giveLists(page, [...others.slice(1), QUESTS, PLACES]);
		await returnToPage(page);

		await expect(rows(page).last()).toContainText('Places');
		await expect(up(page, 'Places')).toBeFocused();
		await expect(rowOf(page, 'Places')).toBeInViewport({ ratio: 1 });
	}
);

for (const fontSize of ['100%', '200%'])
	test(
		`the buttons stand ${fontSize === '100%' ? 'beside a name' : 'under it'} on a narrow phone with text at ${fontSize}, and a long name leaves them their room`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(2);
			const lists = [QUESTS, listNamed(long, true), LOOT];
			await leaveListCorrectionUnanswered(page);
			await openSetup(page, { lists, answer: (route) => route.fallback() });
			await withFont(page, fontSize);
			await settled(page);
			for (const { name } of lists) {
				const words = await rowOf(page, name).getByText(name, { exact: true }).boundingBox();
				const buttons = await Promise.all(
					[up, down, pencilOf].map((button) => button(page, name).boundingBox())
				);
				const [first, second, third] = buttons;
				if (!words || !first || !second || !third) throw new Error('something has no box');

				expect(words.width).toBeGreaterThanOrEqual(160);
				if (fontSize === '100%') expect(words.x + words.width).toBeLessThanOrEqual(first.x);
				else expect(words.y + words.height).toBeLessThanOrEqual(first.y);
				expect(new Set(buttons.map((box) => box?.y)).size).toBe(1);
				expect(first.x + first.width).toBeLessThanOrEqual(second.x);
				expect(second.x + second.width).toBeLessThanOrEqual(third.x);
				expect(third.x + third.width).toBe(fontSize === '100%' ? 316 : 312);
			}
			expect(await smallTargets(page), 'touch targets').toEqual([]);
			expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);

			await down(page, long).tap();
			await expect(rowOf(page, long).getByText(m.sheet_saving())).toBeVisible();

			const wider = await main(page).evaluate(
				(element) => element.scrollWidth - element.clientWidth
			);
			expect(wider).toBe(0);
		}
	);
