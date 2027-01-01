// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The line under the chosen list's tab, for any number of lists (docs/design/look.md, Main
// screen). m3-svelte places it for the first five; MainScreen.svelte does for all, by a rule that
// reaches into the library's markup, so a release that changes that markup fails here.

import { expect, test, type Page } from '@playwright/test';
import {
	addressOf,
	giveEntities,
	giveLists,
	giveSessions,
	returnToPage,
	servedCampaign,
	type ServedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

/** Twelve lists: short names, a long one, and some with blanks. */
const NAMES = [
	'Quests',
	'Places',
	'People & things',
	'Lore & rumours',
	'Loot',
	'XP',
	'Handouts',
	'A list with quite a long name',
	'Ships',
	'Songs',
	'Debts',
	'Maps'
] as const;

type GivenList = ServedCampaign['lists'][number];

/** Has the campaign hold lists of these names in this order. A list's id is the name it first had. */
async function giveListsNamed(
	page: Page,
	names: readonly string[],
	renamed: Readonly<Record<string, string>> = {}
): Promise<GivenList[]> {
	const [first] = (await servedCampaign(page.request)).lists;
	const lists = names.map((id, at) => ({
		...first,
		id,
		name: renamed[id] ?? id,
		place: at + 1
	}));
	await giveLists(page, lists);
	return lists;
}

/**
 * Opens the notebook on lists of these names, without a session: beside the button of one, large
 * text on a narrow phone leaves the campaign's name one letter a line, and the tabs below the window (#634).
 */
async function openOn(page: Page, names: readonly string[]): Promise<void> {
	await giveListsNamed(page, names);
	await giveEntities(page, []);
	await giveSessions(page, []);
	await page.goto('/');
	await expect(page.getByRole('radio')).toHaveCount(names.length);
}

/** Taps a list's tab, which Playwright scrolls into sight first. */
async function tapTab(page: Page, name: string): Promise<void> {
	await page
		.locator('label')
		.filter({ has: page.getByText(name, { exact: true }) })
		.click();
	await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
}

/**
 * What is wrong with the line and the tabs, to within a pixel: the line is 3rem wide, in the
 * middle of the chosen tab and at its foot, in the colour of its name; the tabs stand side by side
 * from 1rem in, and nothing comes after the last or under them. The line has no role to be found by.
 */
async function wrongWithLine(page: Page): Promise<string[]> {
	return page.getByRole('radio', { checked: true }).evaluate((radio) => {
		const tabs = radio.parentElement;
		const chosen = radio.nextElementSibling;
		const line = tabs?.querySelector(':scope > .bar');
		if (!tabs || !chosen || !line) return ['there is no line, or no tab for it'];
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const tab = chosen.getBoundingClientRect();
		const drawn = line.getBoundingClientRect();
		const labels = [...tabs.querySelectorAll('label')].map((each) => each.getBoundingClientRect());
		const start = tabs.getBoundingClientRect().left - tabs.scrollLeft + rem;
		const end = labels.at(-1)?.right ?? 0;
		const sizes: [string, number, number][] = [
			['the middle of the line', drawn.left + drawn.width / 2, tab.left + tab.width / 2],
			['the foot of the line', drawn.bottom, tab.bottom],
			['the width of the line', drawn.width, 3 * rem],
			['the height of the line', drawn.height, (3 * rem) / 16],
			['the height of the tabs', tabs.clientHeight, tab.height],
			[
				'the width of the tabs',
				tabs.scrollWidth,
				Math.max(tabs.clientWidth, end - start + 2 * rem)
			],
			...labels.map((label, at): [string, number, number] => [
				`the start of tab ${String(at + 1)}`,
				label.left,
				labels[at - 1]?.right ?? start
			])
		];
		const colours = [getComputedStyle(line).backgroundColor, getComputedStyle(chosen).color];
		return [
			...sizes
				.filter(([, is, should]) => Math.abs(is - should) > 1)
				.map(([what, is, should]) => `${what} is ${String(is)}, not ${String(should)}`),
			...(colours[0] === colours[1] ? [] : [`the colours differ: ${colours.join(' and ')}`])
		];
	});
}

for (const count of [1, 2, 5, 6, 12]) {
	test(
		`with ${String(count)} of them, the line is under the tab of the list that is tapped`,
		{ tag: '@large' },
		async ({ page }) => {
			const names = NAMES.slice(0, count);
			await openOn(page, names);
			expect(await wrongWithLine(page), 'as it opens').toEqual([]);

			for (const name of names) {
				await tapTab(page, name);
				await settled(page);
				expect(await wrongWithLine(page), name).toEqual([]);
			}

			// Scrolled sideways, as far as they do not fit, the line goes with its tab.
			const last = page.locator('label').last();
			await last.scrollIntoViewIfNeeded();
			await expect(last).toBeInViewport({ ratio: 1 });
			expect(await wrongWithLine(page), 'scrolled').toEqual([]);
		}
	);
}

for (const { how, size, fontSize, scheme } of [
	{
		how: 'on a narrow phone with large text, in dark',
		size: { width: 320, height: 640 },
		fontSize: '200%',
		scheme: 'dark'
	},
	{
		how: 'on a tablet, in light',
		size: { width: 1280, height: 800 },
		fontSize: '100%',
		scheme: 'light'
	}
] as const)
	test(`the line is under a tab after the fifth ${how}`, { tag: '@large' }, async ({ page }) => {
		await page.setViewportSize(size);
		await page.emulateMedia({ colorScheme: scheme });
		await openOn(page, NAMES);
		await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });

		for (const name of ['Loot', 'XP', 'A list with quite a long name', 'Maps']) {
			await tapTab(page, name);
			await settled(page);
			expect(await wrongWithLine(page), name).toEqual([]);
		}
	});

test(
	'the line moves to a tab after the fifth from the one it was under',
	{ tag: '@large' },
	async ({ page }) => {
		await openOn(page, NAMES);
		await tapTab(page, 'Places');
		await settled(page);

		// Read in the page, at the first moment of the move, which lasts 350 ms.
		const apart = await page.getByRole('radio', { name: 'Handouts' }).evaluate(async (radio) => {
			const middle = (element: Element | null | undefined) => {
				const box = element?.getBoundingClientRect();
				return box ? box.left + box.width / 2 : NaN;
			};
			const line = radio.parentElement?.querySelector(':scope > .bar');
			const from = radio.parentElement?.querySelector('input:checked + label');
			(radio as HTMLInputElement).click();
			await Promise.resolve();
			const [move] = line?.getAnimations() ?? [];
			if (!move) throw new Error('the line does not move');
			move.pause();
			move.currentTime = 0;
			const starts = middle(line) - middle(from);
			move.finish();
			return { starts, ends: middle(line) - middle(radio.nextElementSibling) };
		});

		// The library reckons the start from places and widths in whole pixels.
		expect(Math.abs(apart.starts)).toBeLessThan(2);
		expect(Math.abs(apart.ends)).toBeLessThan(1);
	}
);

test(
	'under reduced motion the line is under a tab after the fifth at once',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await openOn(page, NAMES);

		await tapTab(page, 'Handouts');

		expect(await wrongWithLine(page)).toEqual([]);
	}
);

test(
	'the line follows a choice that no tap makes: by a key, by the lists and by an address',
	{ tag: '@large' },
	async ({ page }) => {
		await openOn(page, NAMES);
		await tapTab(page, 'Loot');

		await page.keyboard.press('ArrowRight');
		await expect(page.getByRole('radio', { name: 'XP' })).toBeChecked();
		await settled(page);
		expect(await wrongWithLine(page), 'by a key').toEqual([]);

		// The lists scrolled sideways to the ninth, as a swipe leaves them.
		await page.locator('section[tabindex="0"]:not([inert])').evaluate((panel) => {
			const row = panel.parentElement;
			row?.scrollTo({ left: 8 * row.clientWidth, behavior: 'instant' });
		});
		await expect(page.getByRole('radio', { name: 'Ships' })).toBeChecked();
		await settled(page);
		expect(await wrongWithLine(page), 'by the lists').toEqual([]);

		// Wide enough to show the lists beside the panel.
		await page.setViewportSize({ width: 1280, height: 800 });
		const song = { id: 'song', title: 'The bell', summary: '', latest_session_number: null };
		await giveEntities(page, [{ ...song, list_id: 'Songs' }]);
		await page.goto(`/${await addressOf(page, 'song')}`);
		await expect(page.getByRole('radio', { name: 'Songs' })).toBeChecked();
		await settled(page);
		expect(await wrongWithLine(page), 'by an address').toEqual([]);
	}
);

test(
	'the line stays under the chosen tab while others change the lists',
	{ tag: '@large' },
	async ({ page }) => {
		const chosen = page.getByRole('radio', { checked: true });
		/** Has the page read these lists. */
		const readAgain = async (names: readonly string[], renamed?: Record<string, string>) => {
			const lists = await giveListsNamed(page, names, renamed);
			await returnToPage(page);
			await expect
				.poll(() => page.locator('label').allInnerTexts())
				.toEqual(lists.map(({ name }) => name));
			await settled(page);
		};
		await openOn(page, NAMES.slice(0, 5));
		await tapTab(page, 'Loot');

		await readAgain(['Ships', ...NAMES.slice(0, 5)]);
		await expect(chosen).toHaveAccessibleName('Loot');
		expect(await wrongWithLine(page), 'one added before it').toEqual([]);

		await readAgain(['Ships', 'Quests', 'Places', 'Loot', 'People & things', 'Lore & rumours']);
		await expect(chosen).toHaveAccessibleName('Loot');
		expect(await wrongWithLine(page), 'moved up').toEqual([]);

		await readAgain(['Ships', 'Quests', 'Places', 'People & things', 'Lore & rumours', 'Loot']);
		await expect(chosen).toHaveAccessibleName('Loot');
		expect(await wrongWithLine(page), 'moved down').toEqual([]);

		const renamed = { Loot: 'What the dragon kept', Ships: 'Ships and boats' };
		await readAgain(
			['Ships', 'Quests', 'Places', 'People & things', 'Lore & rumours', 'Loot'],
			renamed
		);
		await expect(chosen).toHaveAccessibleName('What the dragon kept');
		expect(await wrongWithLine(page), 'renamed').toEqual([]);

		await readAgain(['Ships', 'Places', 'People & things', 'Lore & rumours', 'Loot'], renamed);
		await expect(chosen).toHaveAccessibleName('What the dragon kept');
		expect(await wrongWithLine(page), 'one before it archived').toEqual([]);

		await readAgain(NAMES.filter((name) => name !== 'Loot'));
		await expect(chosen).toHaveAccessibleName('Quests');
		expect(await wrongWithLine(page), 'itself archived').toEqual([]);
	}
);
