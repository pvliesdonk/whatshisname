// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The panel of an entity whose list is archived, in a browser: where the focus goes as it is left
// and as its Move is used, and what fits on a narrow phone with large text. What the panel says and
// offers: src/routes/[[campaign]]/[[entity]]/page-archived-list.svelte.test.ts.
// Every test of a run shares the campaign's lists and entities, so each page is given its own.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import { addressOf, giveEntities, giveJournal, giveLists, listNamed } from './campaign.ts';
import { settled, smallTargets } from './floor.ts';

const ARCHIVED = 'Old rumours';
const inn = {
	id: 'inn',
	list_id: 'Places',
	title: 'The Bitter Cup',
	summary: '',
	parent_id: null,
	latest_session_number: 1
};
const well = { ...inn, id: 'well', list_id: ARCHIVED, title: 'The well sings' };
const MENTIONING = {
	...entry(1, 'They say @[e:well].'),
	mentioned_entities: [{ id: well.id, title: well.title }]
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('article', { name: well.title });

/** Opens the page at an entity's address, in a campaign with one list in use and an archived one of this name. */
async function openAt(page: Page, entity: string, name = ARCHIVED): Promise<void> {
	await giveLists(page, [
		listNamed('Places'),
		{ ...listNamed(ARCHIVED), name, place: 2, archived: true }
	]);
	await giveEntities(page, [inn, well]);
	await giveJournal(page, inn, [MENTIONING]);
	await page.goto(`/${await addressOf(page, entity)}`);
}

test(
	'a mention opens the panel of an entity in an archived list, and Back gives the focus to the lists',
	{ tag: '@large' },
	async ({ page }) => {
		await openAt(page, inn.id);
		await page.getByRole('link', { name: well.title }).tap();
		await expect(panel(page).getByText(m.panel_list_archived({ list: ARCHIVED }))).toBeVisible();

		await button(page, m.screen_back()).tap();

		await expect(page.getByRole('radio')).toHaveCount(1);
		await expect(page.getByRole('main')).toBeFocused();
	}
);

test(
	'its Move opens the lists with the focus on Cancel, and moves it by a tap to one where Back finds its row',
	{ tag: '@large' },
	async ({ page }) => {
		await openAt(page, well.id);
		const sheet = page.getByRole('dialog', { name: m.move_heading() });
		await button(page, m.panel_move()).tap();
		await expect(sheet.getByRole('button', { name: m.sheet_cancel() })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(sheet).toHaveCount(0);
		await expect(button(page, m.panel_more())).toBeFocused();

		await button(page, m.panel_move()).tap();
		// Also what the server answers to the move.
		await giveEntities(page, [{ ...well, list_id: inn.list_id }, inn]);
		await sheet.getByRole('button', { name: 'Places' }).tap();

		await expect(panel(page).getByText(m.move_done({ list: 'Places' }))).toBeVisible();
		await expect(button(page, m.panel_move())).toHaveCount(0);
		await expect(button(page, m.panel_more())).toBeFocused();
		await button(page, m.panel_back({ list: 'Places' })).tap();
		await expect(page.getByRole('link', { name: well.title })).toBeFocused();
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
		`what it says of an archived list with a long name fits ${where}, with Move whole beside it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			await openAt(page, well.id, name);
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			const says = panel(page).getByText(m.panel_list_archived({ list: name }));
			const move = button(page, m.panel_move());
			await move.scrollIntoViewIfNeeded();
			await settled(page);

			await expect(move).toBeInViewport({ ratio: 1 });
			const [text, beside] = [await says.boundingBox(), await move.boundingBox()];
			if (!text || !beside) throw new Error('the line does not show');
			expect(text.x + text.width).toBeLessThanOrEqual(beside.x);
			expect(
				await says.evaluate((each) => each.scrollWidth - each.clientWidth),
				'text past its edge'
			).toBe(0);
			expect(await smallTargets(page)).toEqual([]);
		}
	);
