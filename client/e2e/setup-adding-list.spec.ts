// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Adding a list on a campaign's setup in a browser: the focus, a failure with a reload, a name that
// another list has, a double tap, and what lies where in the sheet, also with large text. What the
// screens have after it and what waits for what: src/routes/[[campaign]]/setup/adding-list.svelte.test.ts.
// Every test of a run shares the campaign's lists, so none of these reaches the server.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
	addList,
	addressOf,
	answerList,
	giveLists,
	giveSetup,
	listNamed,
	refuseNameOf,
	refuseToKeep
} from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { accessibilityProblems, settled, smallTargets } from './floor.ts';

const NARROW = { width: 320, height: 640 };
const LISTS = [listNamed('Quests', true), listNamed('Places')];
const main = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const rows = (page: Page) =>
	main(page).getByRole('list', { name: m.campaign_lists(), exact: true }).getByRole('listitem');
const add = (page: Page) => page.getByRole('button', { name: m.list_add(), exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: m.list_add(), exact: true });
const name = (page: Page) => sheet(page).getByRole('textbox', { name: m.list_name() });
const checkbox = (page: Page) => sheet(page).getByRole('switch', { name: m.list_checkbox() });
const inSheet = (page: Page, words: string) =>
	sheet(page).getByRole('button', { name: words, exact: true });

/** Opens the setup of a campaign with two lists, with the lists it adds sent to `answer`. Gives what was sent. */
async function openSetup(
	page: Page,
	answer: (route: Route) => unknown = (route) => addList(page, route, LISTS)
): Promise<unknown[]> {
	const sent: unknown[] = [];
	await answerList(page, (route) => {
		sent.push(route.request().postDataJSON());
		return answer(route);
	});
	await giveSetup(page, { name: 'Ember Coast' });
	await giveLists(page, LISTS);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(add(page)).toBeVisible();
	return sent;
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a list is added ${where} by taps, with the focus on the name and then on the button, and is a tab`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await openSetup(page);
			// By taps, which give a button no focus in every browser.
			await add(page).tap();
			await expect(name(page)).toBeFocused();
			await name(page).fill('Ships');
			await checkbox(page).tap();
			await expect(checkbox(page)).toBeChecked();

			await inSheet(page, m.sheet_add()).tap();

			await expect(sheet(page)).toHaveCount(0);
			await expect(main(page).getByText(m.list_added({ name: 'Ships' }))).toBeInViewport();
			await expect(rows(page)).toHaveCount(3);
			await expect(rows(page).last()).toContainText('Ships');
			await expect(add(page)).toBeFocused();
			expect(sent).toMatchObject([{ name: 'Ships', has_checkbox: true }]);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();
			await expect(page.getByRole('radio', { name: 'Ships' })).toBeAttached();
		}
	);

test(
	'the switch is turned by the keyboard, by a tap on its words and by one on its track',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page);
		await add(page).click();
		await name(page).press('Tab');
		await expect(checkbox(page)).toBeFocused();
		await expect(checkbox(page)).toHaveAccessibleDescription(m.list_checkbox_about());
		await page.keyboard.press('Space');
		await expect(checkbox(page)).toBeChecked();

		await sheet(page).getByText(m.list_checkbox_about()).tap();
		await expect(checkbox(page)).not.toBeChecked();
		const box = await checkbox(page).boundingBox();
		if (!box) throw new Error('the switch has no box');
		await checkbox(page).tap({ position: { x: box.width - 24, y: box.height / 2 } });

		await expect(checkbox(page)).toBeChecked();
	}
);

// The press gives the switch the focus: a sheet that scrolled for that would take the switch away
// before the tap is one. Why the list is not saved stands under it, to scroll to.
test(
	'a tap turns the switch where the foot of the sheet covers part of it',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openSetup(page, (route) => route.abort('connectionreset'));
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		await add(page).tap();
		await name(page).fill('Ships');
		await inSheet(page, m.sheet_add()).tap();
		await expect(sheet(page).getByRole('alert')).toBeAttached();
		await settled(page);
		// The lowest point of the switch that the foot leaves free, with the sheet at its start.
		const low = await checkbox(page).evaluate((toggle) => {
			toggle.closest('dialog')?.scrollTo(0, 0);
			const { left, width, top, bottom } = toggle.getBoundingClientRect();
			const x = left + width / 2;
			let y = Math.min(bottom, window.innerHeight) - 1;
			while (y > top && !toggle.contains(document.elementFromPoint(x, y))) y -= 1;
			return { x, y: y - 2, covered: bottom - y, free: y - top };
		});
		expect(low.covered, 'what the foot covers of it').toBeGreaterThan(44);
		expect(low.free, 'what the foot leaves free of it').toBeGreaterThan(44);

		await page.touchscreen.tap(low.x, low.y);

		await expect(checkbox(page)).toBeChecked();
	}
);

test(
	'a list that was not saved is typed still after a reload, and Retry adds it',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		const sent = await openSetup(page, (route) =>
			++tries === 1 ? route.abort('connectionreset') : addList(page, route, LISTS)
		);
		await add(page).click();
		await name(page).fill('Ships');
		await checkbox(page).click();
		await inSheet(page, m.sheet_add()).click();
		await expect(sheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(add(page)).toBeVisible();
		await expect(sheet(page)).toHaveCount(0);
		await add(page).click();
		await expect(name(page)).toHaveValue('Ships');
		await expect(checkbox(page)).toBeChecked();
		await inSheet(page, m.sheet_retry()).click();

		await expect(rows(page).last()).toContainText('Ships');
		await expect(add(page)).toBeFocused();
		expect(sent).toHaveLength(2);
		expect(sent[1]).toEqual(sent[0]);
	}
);

test(
	'a name that another list has is said under the name, which has the focus, until another is typed',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page, (route) => refuseNameOf(route, listNamed('Quests', true)));
		await add(page).tap();
		await name(page).fill('quests');

		await inSheet(page, m.sheet_add()).tap();

		const why = sheet(page).getByRole('alert');
		await expect(why).toContainText(m.not_saved_list_name({ name: 'Quests' }));
		await expect(name(page)).toBeFocused();
		await expect(name(page)).toHaveValue('quests');
		await expect(name(page)).toHaveAttribute('aria-invalid', 'true');
		const field = await name(page).boundingBox();
		const words = await why.boundingBox();
		const toggle = await checkbox(page).boundingBox();
		if (!field || !words || !toggle)
			throw new Error('the name, the words or the switch has no box');
		expect(words.y).toBe(field.y + field.height);
		expect(words.y + words.height).toBeLessThanOrEqual(toggle.y);
		await page.keyboard.type(' ahead');
		await expect(why).toHaveCount(0);
		await expect(name(page)).toHaveAttribute('aria-invalid', 'false');
	}
);

for (const { where, size, fontSize } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%' },
	{ where: 'on a narrow phone with large text', size: NARROW, fontSize: '200%' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, fontSize: '100%' }
])
	test(
		`a double tap ${where} on the button only opens the sheet, and one on Add adds one list`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const held = Promise.withResolvers<undefined>();
			const sent = await openSetup(page, async (route) => {
				await held.promise;
				await addList(page, route, LISTS);
			});
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });

			await doubleTap(page, add(page), new RegExp(`^(?!${m.list_add()}$)`));
			await expect(sheet(page)).toBeVisible();
			await settled(page);
			await expect(sheet(page)).toBeVisible();
			await expect(checkbox(page)).not.toBeChecked();

			await name(page).fill('Ships');
			await doubleTap(page, inSheet(page, m.sheet_add()), new RegExp(`^${m.sheet_add()}$`));
			await expect(sheet(page).getByText(m.sheet_saving())).toBeVisible();
			held.resolve(undefined);
			await expect(sheet(page)).toHaveCount(0);
			await expect(rows(page)).toHaveCount(3);
			expect(sent).toHaveLength(1);
		}
	);

for (const { how, size, fontSize } of [
	{ how: 'above a phone’s keyboard', size: { width: 411, height: 334 }, fontSize: '100%' },
	{ how: 'on a narrow phone with large text', size: NARROW, fontSize: '200%' }
])
	test(
		`what has the focus in the sheet stands clear of its foot ${how}, also under why a name is taken and that nothing is kept`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await refuseToKeep(page);
			await openSetup(page, (route) => refuseNameOf(route, listNamed('Ships')));
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			await add(page).tap();
			/** Waits until this part has the focus, and all of it is in sight above Cancel. */
			const isClear = async (part: ReturnType<typeof name>) => {
				await expect(part).toBeFocused();
				await settled(page);
				const box = await part.boundingBox();
				const cancel = await inSheet(page, m.sheet_cancel()).boundingBox();
				if (!box || !cancel) throw new Error('what has the focus or Cancel has no box');
				expect(box.y).toBeGreaterThanOrEqual(0);
				expect(box.y + box.height).toBeLessThanOrEqual(cancel.y);
			};
			await isClear(name(page));
			await name(page).pressSequentially('Ships');
			await isClear(name(page));
			await expect(sheet(page).getByText(m.text_not_kept())).toBeAttached();

			await page.keyboard.press('Tab');
			await isClear(checkbox(page));
			await page.keyboard.press('Shift+Tab');
			await isClear(name(page));

			await inSheet(page, m.sheet_add()).tap();
			await expect(sheet(page).getByRole('alert')).toBeAttached();
			await isClear(name(page));
			await page.keyboard.press('Tab');
			await isClear(checkbox(page));
			const wider = await sheet(page).evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
			expect(wider).toBe(0);
			expect(await smallTargets(page), 'touch targets').toEqual([]);
			expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);
		}
	);
