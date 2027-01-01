// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The line under the chosen list's tab, for any number of lists, and that tab in sight when they do
// not fit (docs/design/look.md, Main screen). m3-svelte places the line for the first five and
// scrolls no tab into sight; MainScreen.svelte and tab-in-sight.ts do for all, by rules and a script
// that reach into the library's markup, so a release that changes that markup fails here.

import { expect, test, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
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

/** An entity in a list that `openOn` gave, with a title and an id that say which. */
const entityIn = (list: string) => ({
	id: `in-${list}`,
	list_id: list,
	title: `One in ${list}`,
	summary: '',
	latest_session_number: null
});

/** A phone that five tabs do not fit on. */
const NARROW = { width: 360, height: 740 };

/**
 * What is wrong with where the chosen tab is: it is wholly in what shows of the tabs, to within a
 * pixel, or fills that from its start when it is wider; the line is in sight with it; and so are
 * the tabs themselves, in the window.
 */
async function outOfSight(page: Page): Promise<string[]> {
	return page.getByRole('radio', { checked: true }).evaluate((radio) => {
		const tabs = radio.parentElement;
		const line = tabs?.querySelector(':scope > .bar');
		const tab = radio.nextElementSibling?.getBoundingClientRect();
		if (!tabs || !tab || !line) return ['there is no line, or no tab for it'];
		const shown = tabs.getBoundingClientRect();
		const isOut = ({ left, right }: { left: number; right: number }) =>
			left < shown.left - 1 || right > shown.right + 1;
		const start = { left: tab.left, right: Math.min(tab.right, tab.left + shown.width) };
		const checks: [string, boolean][] = [
			[`the tab, from ${String(tab.left)} to ${String(tab.right)}`, isOut(start)],
			['the line', tab.width <= shown.width && isOut(line.getBoundingClientRect())],
			['the tabs themselves', shown.left < 0 || shown.right > innerWidth],
			['the top of the tabs', shown.top < 0 || shown.bottom > innerHeight]
		];
		return checks.filter(([, isWrong]) => isWrong).map(([what]) => what);
	});
}

/** How far each element around the tabs is scrolled, sideways and down: the page, and what the tabs are in. */
async function placesAroundTabs(page: Page): Promise<number[]> {
	return page
		.getByRole('radio')
		.first()
		.evaluate((radio) => {
			const places: number[] = [];
			for (let each = radio.parentElement?.parentElement; each; each = each.parentElement)
				places.push(each.scrollLeft, each.scrollTop);
			return places;
		});
}

/** Waits until the tabs have glided to where they stay, with the chosen tab in sight. */
async function seesChosenTab(page: Page, when: string): Promise<void> {
	await atRest(page);
	// The line has a movement of its own, which can last longer.
	await settled(page);
	expect(await outOfSight(page), when).toEqual([]);
}

/** Waits until neither the tabs nor the lists have moved for ten frames, and gives how far the tabs are scrolled. */
async function atRest(page: Page): Promise<number> {
	return page
		.getByRole('radio')
		.first()
		.evaluate(async (radio) => {
			const tabs = radio.parentElement;
			const lists = document.querySelector('section[tabindex="0"]:not([inert])')?.parentElement;
			const places = () => `${String(tabs?.scrollLeft)} ${String(lists?.scrollLeft)}`;
			let before = places();
			for (let still = 0; still < 10;) {
				await new Promise(requestAnimationFrame);
				const now = places();
				still = now === before ? still + 1 : 0;
				before = now;
			}
			return tabs?.scrollLeft ?? NaN;
		});
}

/** Scrolls the tabs by hand, as far as this tab's middle or its end, and gives how far they are then. */
async function scrollTabsTo(
	page: Page,
	name: string,
	part: 'whole' | 'half' = 'whole'
): Promise<number> {
	await page.getByRole('radio', { name, exact: true }).evaluate((radio, isWhole) => {
		const tabs = radio.parentElement;
		const tab = radio.nextElementSibling?.getBoundingClientRect();
		if (!tabs || !tab) throw new Error('there is no such tab');
		const edge = isWhole ? tab.right : tab.left + tab.width / 2;
		const left = Math.ceil(tabs.scrollLeft + edge - tabs.getBoundingClientRect().right);
		tabs.scrollTo({ left, behavior: 'instant' });
	}, part === 'whole');
	return atRest(page);
}

/** Taps a tab where it shows, without scrolling to it, and gives every place the tabs then have, a frame at a time. */
async function placesAfterTap(page: Page, name: string): Promise<number[]> {
	const radio = page.getByRole('radio', { name, exact: true });
	const at = await radio.evaluate((element) => {
		const tabs = element.parentElement;
		const tab = element.nextElementSibling?.getBoundingClientRect();
		if (!tabs || !tab) throw new Error('there is no such tab');
		const places = [tabs.scrollLeft];
		Object.assign(window, { places });
		const note = () => places.push(tabs.scrollLeft);
		tabs.addEventListener('scroll', note);
		const eachFrame = () => {
			note();
			requestAnimationFrame(eachFrame);
		};
		requestAnimationFrame(eachFrame);
		const shown = tabs.getBoundingClientRect();
		const left = Math.max(tab.left, shown.left);
		return { x: (left + Math.min(tab.right, shown.right)) / 2, y: tab.top + tab.height / 2 };
	});
	await page.touchscreen.tap(at.x, at.y);
	await expect(radio).toBeChecked();
	await atRest(page);
	return page.evaluate(() => (window as unknown as { places: number[] }).places);
}

for (const { count, name } of [
	{ count: 5, name: 'Loot' },
	{ count: 12, name: 'Maps' },
	{ count: 12, name: 'Handouts' }
])
	test(
		`a tap on ${name}, in sight among ${String(count)} tabs that do not fit, leaves the tabs where they are`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(NARROW);
			await openOn(page, NAMES.slice(0, count));
			const before = await scrollTabsTo(page, name);
			expect(before).toBeGreaterThan(0);

			const around = await placesAroundTabs(page);

			const places = await placesAfterTap(page, name);

			expect([...new Set(places)]).toEqual([before]);
			expect(await placesAroundTabs(page)).toEqual(around);
			await seesChosenTab(page, name);
			// As the tap leaves it with the library alone.
			await expect(page.getByRole('radio', { name })).toBeFocused();
		}
	);

test(
	'a tap on a tab that is half in sight brings the rest, the shortest way',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES.slice(0, 5));
		const whole = await scrollTabsTo(page, 'Lore & rumours');
		const half = await scrollTabsTo(page, 'Lore & rumours', 'half');

		const places = await placesAfterTap(page, 'Lore & rumours');

		// On its way there and never back.
		expect(places).toEqual([...places].sort((one, other) => one - other));
		expect(places[0]).toBe(half);
		expect(Math.abs((places.at(-1) ?? NaN) - whole)).toBeLessThanOrEqual(1);
		// It glides, as the line under it does.
		expect(new Set(places).size).toBeGreaterThan(2);
		await seesChosenTab(page, 'tapped');

		// The same tab again, half out of sight since: no choice changes.
		await scrollTabsTo(page, 'Lore & rumours', 'half');
		await placesAfterTap(page, 'Lore & rumours');
		await seesChosenTab(page, 'tapped again');
	}
);

test(
	'under reduced motion the tabs jump to a tab that is half in sight',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES);
		await scrollTabsTo(page, 'Handouts', 'half');

		const places = await placesAfterTap(page, 'Handouts');

		expect(new Set(places).size).toBe(2);
		await seesChosenTab(page, 'tapped');
	}
);

for (const { how, size, fontSize, names } of [
	{ how: 'five tabs', size: NARROW, fontSize: '100%', names: NAMES.slice(0, 5) },
	{ how: 'twelve tabs', size: NARROW, fontSize: '100%', names: NAMES },
	{
		how: 'twelve tabs in large text',
		size: { width: 320, height: 640 },
		fontSize: '200%',
		names: NAMES
	}
])
	test(
		`of ${how}, the one that a key or the lists choose comes into sight`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await openOn(page, names);
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			// In large text that brings the tabs into the window, from under a long name (#634).
			await page.getByRole('radio', { checked: true }).focus();
			const around = await placesAroundTabs(page);

			for (const name of names.slice(1)) {
				await page.keyboard.press('ArrowRight');
				const radio = page.getByRole('radio', { name, exact: true });
				await expect(radio).toBeChecked();
				await seesChosenTab(page, `${name}, by a key`);
				await expect(radio).toBeFocused();
			}
			// And back: the shortest way is the other one.
			for (const name of names.slice(1, -1).reverse()) {
				await page.keyboard.press('ArrowLeft');
				await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
				await seesChosenTab(page, `${name}, by a key back`);
			}

			for (const name of ['Loot', 'Lore & rumours', 'People & things'] as const) {
				// As a swipe leaves them.
				await page.locator('section[tabindex="0"]:not([inert])').evaluate((panel, to) => {
					const row = panel.parentElement;
					row?.scrollTo({ left: to * row.clientWidth, behavior: 'instant' });
				}, names.indexOf(name));
				await expect(page.getByRole('radio', { name })).toBeChecked();
				await seesChosenTab(page, `${name}, by the lists`);
				await expect(page.getByRole('radio', { name: names[1] })).toBeFocused();
			}
			expect(await placesAroundTabs(page)).toEqual(around);
		}
	);

test(
	'the tab of the list chosen last is in sight when the tabs were on their way to another',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES);

		// The second choice while its tab is in sight still and the tabs glide away from it.
		await page.getByRole('radio', { name: 'Maps' }).evaluate(async (last) => {
			const tabs = last.parentElement;
			const second = tabs?.querySelectorAll('input')[1];
			(last as HTMLInputElement).click();
			while (tabs?.scrollLeft === 0) await new Promise(requestAnimationFrame);
			second?.click();
		});

		await expect(page.getByRole('radio', { name: 'Places' })).toBeChecked();
		await seesChosenTab(page, 'chosen last');
	}
);

test(
	"an address brings its list's tab into sight, on a tablet and behind a phone's panel",
	{ tag: '@large' },
	async ({ page }) => {
		await openOn(page, NAMES);
		await giveEntities(page, [entityIn('Songs')]);
		const address = `/${await addressOf(page, 'in-Songs')}`;

		for (const size of [{ width: 1280, height: 800 }, NARROW]) {
			await page.setViewportSize(size);
			// Loaded afresh, which an address with only another hash is not.
			await page.goto('about:blank');
			await page.goto(address);
			await expect(page.getByRole('article', { name: 'One in Songs' })).toBeVisible();
			if (size === NARROW)
				await page.getByRole('button', { name: m.panel_back({ list: 'Songs' }) }).click();
			await expect(page.getByRole('radio', { name: 'Songs' })).toBeChecked();
			// There at once: the first look finds it.
			expect(await outOfSight(page), `at ${String(size.width)} px`).toEqual([]);
			await seesChosenTab(page, `at rest at ${String(size.width)} px`);
		}
	}
);

test(
	"an entity that was just added brings its list's tab into sight, and focus stays",
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES);
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('One in Songs');
		await sheet.getByRole('combobox', { name: m.sheet_list() }).selectOption('Songs');
		const added = entityIn('Songs');
		await giveEntities(page, [added]);
		await page.route('**/api/campaigns/*/entities', (route) =>
			route.request().method() === 'POST'
				? route.fulfill({
						status: 201,
						json: {
							position: 'a-position',
							data: { ...added, journal: [] },
							session: null,
							session_started: false
						}
					})
				: route.fallback()
		);

		await sheet.getByRole('button', { name: m.sheet_add() }).click();

		await expect(page.getByRole('radio', { name: 'Songs' })).toBeChecked();
		await seesChosenTab(page, 'added');
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
	}
);

test(
	'a read that changes the lists brings the chosen tab into sight, and one that does not leaves the tabs where a hand scrolled them',
	{ tag: '@large' },
	async ({ page }) => {
		/** Has the page read these lists, which it is to show in this order. */
		const readAgain = async (names: readonly string[], renamed?: Record<string, string>) => {
			const lists = await giveListsNamed(page, names, renamed);
			const read = page.waitForResponse('**/api/campaigns/*/lists');
			await returnToPage(page);
			await read;
			await expect
				.poll(() => page.locator('label').allInnerTexts())
				.toEqual(lists.map(({ name }) => name));
		};
		const chosen = page.getByRole('radio', { checked: true });
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES);
		await scrollTabsTo(page, 'Loot');
		await placesAfterTap(page, 'Loot');

		const byHand = await scrollTabsTo(page, 'Maps');
		await readAgain(NAMES);
		// What the page does with a read has no sign when it changes nothing: rest is ten frames.
		expect(await atRest(page), 'the same lists').toBe(byHand);

		const moved = [...NAMES.filter((name) => name !== 'Loot'), 'Loot'];
		await scrollTabsTo(page, 'Quests');
		await readAgain(moved);
		await expect(chosen).toHaveAccessibleName('Loot');
		await seesChosenTab(page, 'moved to the end');

		await readAgain(moved, { Loot: 'What the dragon kept from everyone' });
		await expect(chosen).toHaveAccessibleName('What the dragon kept from everyone');
		await seesChosenTab(page, 'renamed');

		await readAgain(moved, { Quests: 'Everything that somebody asked us to do' });
		await expect(chosen).toHaveAccessibleName('Loot');
		await seesChosenTab(page, 'another renamed');

		await readAgain(moved.slice(0, -1));
		await expect(chosen).toHaveAccessibleName('Quests');
		await seesChosenTab(page, 'itself archived');
	}
);

test(
	'keyboard focus that comes to the tabs brings the chosen one into sight, and focus that comes back after a tap does not',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openOn(page, NAMES);
		await scrollTabsTo(page, 'Loot');
		await placesAfterTap(page, 'Loot');
		const loot = page.getByRole('radio', { name: 'Loot' });

		// As when the user goes to another app after a tap and returns.
		const byHand = await scrollTabsTo(page, 'Maps');
		await loot.evaluate((radio) => {
			radio.blur();
			radio.focus();
		});
		await expect(loot).toBeFocused();
		expect(await atRest(page)).toBe(byHand);

		// Out of the tabs and in again.
		await page.keyboard.press('Shift+Tab');
		await expect(loot).not.toBeFocused();
		await scrollTabsTo(page, 'Maps');
		await page.keyboard.press('Tab');

		await expect(loot).toBeFocused();
		await seesChosenTab(page, 'focused');
	}
);

test(
	'the chosen tab is in sight after the phone is turned, and after its text got larger',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 740, height: 360 });
		await openOn(page, NAMES);
		await scrollTabsTo(page, 'Handouts');
		await placesAfterTap(page, 'Handouts');

		await page.setViewportSize(NARROW);
		await seesChosenTab(page, 'turned');

		await page.addStyleTag({ content: ':root { font-size: 150%; }' });
		await seesChosenTab(page, 'larger text');
	}
);
