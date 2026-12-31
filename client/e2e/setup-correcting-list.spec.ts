// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Correcting a list on a campaign's setup in a browser: the focus, also where a read moves or takes
// the row, a failure with a reload, a name that another list has, both versions of a name, a double
// tap, and the room that a pencil leaves a name with large text. What the screens have after it and
// what waits for what: src/routes/[[campaign]]/setup/correcting-list.svelte.test.ts. The sheet's own
// layout, and its switch: setup-adding-list.spec.ts, which has the same sheet.
// Every test of a run shares the campaign's lists, so none of these reaches the server.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
	addressOf,
	answerListCorrection,
	correctList,
	giveLists,
	giveSetup,
	listNamed,
	refuseAsChanged,
	refuseNameOf,
	returnToPage
} from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { accessibilityProblems, settled, smallTargets } from './floor.ts';

const [QUESTS, PLACES] = [listNamed('Quests', true), listNamed('Places')];
const LISTS = [QUESTS, PLACES];
const main = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const rows = (page: Page) =>
	main(page).getByRole('list', { name: m.campaign_lists() }).getByRole('listitem');
const pencilOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.list_edit({ name }), exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: m.list_edit_heading() });
const name = (page: Page) => sheet(page).getByRole('textbox', { name: m.list_name() });
const checkbox = (page: Page) => sheet(page).getByRole('switch', { name: m.list_checkbox() });
const inSheet = (page: Page, words: string) =>
	sheet(page).getByRole('button', { name: words, exact: true });

/** Opens the setup of a campaign with two lists, with its corrections of them sent to `answer`. Gives what was sent. */
async function openSetup(
	page: Page,
	answer: (route: Route) => unknown = (route) => correctList(page, route, LISTS)
): Promise<unknown[]> {
	const sent: unknown[] = [];
	await answerListCorrection(page, (route) => {
		sent.push(route.request().postDataJSON());
		return answer(route);
	});
	await giveSetup(page, { name: 'Ember Coast' });
	await giveLists(page, LISTS);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(rows(page)).toHaveCount(2);
	return sent;
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a list is corrected ${where} by taps, with the focus on the name and then on its pencil, and its tab follows`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent = await openSetup(page);
			// By taps, which give a button no focus in every browser.
			await pencilOf(page, 'Quests').tap();
			await expect(name(page)).toBeFocused();
			await expect(name(page)).toHaveValue('Quests');
			await expect(checkbox(page)).toBeChecked();
			await name(page).fill('Errands');
			await checkbox(page).tap();

			await inSheet(page, m.correct_save()).tap();

			await expect(sheet(page)).toHaveCount(0);
			await expect(rows(page)).toHaveText(['Errands', 'Places']);
			await expect(pencilOf(page, 'Errands')).toBeFocused();
			expect(sent).toMatchObject([{ name: 'Errands', has_checkbox: false }]);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();
			await expect(page.getByRole('radio', { name: 'Errands' })).toBeAttached();
		}
	);

test(
	'a correction that was not saved is typed still after a reload, for that list alone, and Retry saves it',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		const sent = await openSetup(page, (route) =>
			++tries === 1 ? route.abort('connectionreset') : correctList(page, route, LISTS)
		);
		await pencilOf(page, 'Quests').click();
		await name(page).fill('Errands');
		await checkbox(page).click();
		await inSheet(page, m.correct_save()).click();
		await expect(sheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(rows(page)).toHaveCount(2);
		await expect(sheet(page)).toHaveCount(0);
		await pencilOf(page, 'Places').click();
		await expect(name(page)).toHaveValue('Places');
		await page.keyboard.press('Escape');
		await expect(pencilOf(page, 'Places')).toBeFocused();
		await pencilOf(page, 'Quests').click();
		await expect(name(page)).toHaveValue('Errands');
		await expect(checkbox(page)).not.toBeChecked();
		await inSheet(page, m.sheet_retry()).click();

		await expect(rows(page)).toHaveText(['Errands', 'Places']);
		await expect(pencilOf(page, 'Errands')).toBeFocused();
		expect(sent).toHaveLength(2);
		expect(sent[1]).toEqual(sent[0]);
	}
);

test(
	'a name that another list has is said under the name, which has the focus, until another is typed',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page, (route) => refuseNameOf(route, PLACES));
		await pencilOf(page, 'Quests').tap();
		await name(page).fill('places');

		await inSheet(page, m.correct_save()).tap();

		const why = sheet(page).getByRole('alert');
		await expect(why).toContainText(m.not_saved_list_name({ name: 'Places' }));
		await expect(name(page)).toBeFocused();
		await expect(name(page)).toHaveValue('places');
		await page.keyboard.type(' to go');
		await expect(why).toHaveCount(0);
	}
);

test(
	'a name that someone else changed shows in both versions over the sheet, with the focus on the pencil after the choice',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await openSetup(page, (route) =>
			++tries === 1
				? refuseAsChanged(route, { name: 'Tasks' })
				: correctList(page, route, [{ ...QUESTS, name: 'Tasks' }, PLACES])
		);
		await pencilOf(page, 'Quests').tap();
		await name(page).fill('Errands');
		await inSheet(page, m.correct_save()).tap();
		const both = page.getByRole('dialog', { name: m.versions_name_heading() });
		await expect(both.getByRole('group', { name: m.versions_now() })).toContainText('Tasks');
		await expect(both.getByRole('group', { name: m.both_yours() })).toContainText('Errands');

		await both.getByRole('button', { name: m.versions_save() }).tap();

		await expect(both).toHaveCount(0);
		await expect(sheet(page)).toHaveCount(0);
		await expect(pencilOf(page, 'Errands')).toBeFocused();
	}
);

test(
	'a pencil keeps the focus when a read puts its row elsewhere, and the setup has it once the list is gone',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page);
		for (const [list, order] of [
			[QUESTS, [PLACES, QUESTS]],
			[PLACES, [QUESTS, PLACES]],
			[QUESTS, [listNamed('Loot'), PLACES, QUESTS]]
		] as const) {
			await pencilOf(page, list.name).focus();
			await giveLists(page, order);
			await returnToPage(page);
			await expect(rows(page)).toContainText(order.map((each) => each.name));
			await expect(pencilOf(page, list.name)).toBeFocused();
		}
		await giveLists(page, [PLACES]);

		await returnToPage(page);

		await expect(rows(page)).toHaveCount(1);
		await expect(main(page)).toBeFocused();
	}
);

test(
	'the setup has the focus once the sheet of a list that went meanwhile closes',
	{ tag: '@large' },
	async ({ page }) => {
		await openSetup(page);
		await pencilOf(page, 'Quests').tap();
		await name(page).fill('Errands');
		await giveLists(page, [PLACES]);

		await returnToPage(page);

		await expect(sheet(page).getByRole('alert')).toContainText(m.not_saved_list_gone());
		await page.keyboard.press('Escape');
		await expect(sheet(page)).toHaveCount(0);
		await expect(main(page)).toBeFocused();
	}
);

for (const { where, size, fontSize } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%' },
	{
		where: 'on a narrow phone with large text',
		size: { width: 320, height: 640 },
		fontSize: '200%'
	},
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, fontSize: '100%' }
])
	test(
		`a double tap ${where} on a pencil only opens the sheet, and one on Save saves once`,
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

			// The pencil has no words of its own.
			await doubleTap(page, pencilOf(page, 'Quests'), /./);
			await expect(sheet(page)).toBeVisible();
			await settled(page);
			await expect(sheet(page)).toBeVisible();
			await expect(checkbox(page)).toBeChecked();

			await name(page).fill('Errands');
			await doubleTap(page, inSheet(page, m.correct_save()), new RegExp(`^${m.correct_save()}$`));
			await expect(sheet(page).getByText(m.sheet_saving())).toBeVisible();
			held.resolve(undefined);
			await expect(sheet(page)).toHaveCount(0);
			await expect(pencilOf(page, 'Errands')).toBeFocused();
			expect(sent).toHaveLength(1);
		}
	);

test(
	'a pencil leaves a list’s name most of a narrow phone with large text',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await openSetup(page);
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		const words = await rows(page).first().getByText('Quests', { exact: true }).boundingBox();
		const pencil = await pencilOf(page, 'Quests').boundingBox();
		if (!words || !pencil) throw new Error('the name or the pencil has no box');

		expect(words.width).toBeGreaterThanOrEqual(160);
		expect(words.x + words.width).toBeLessThanOrEqual(pencil.x);
		expect(await smallTargets(page), 'touch targets').toEqual([]);
		expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);
	}
);
