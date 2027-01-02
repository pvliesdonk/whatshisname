// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What a field offers for an @, entities and lists to make a new one in, in a sheet and in the
// panel's bar: that it is in sight and in reach of the keyboard, a finger and a screen reader.
// axe leaves undecided whether a keyboard reaches what its box has scrolled out of sight; the
// tests here answer that (docs/design/reference/quality-floor-checks.md, axe-core).

import { expect, test, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { entry } from '../tests/support/campaign.ts';
import {
	answerEntryCorrection,
	answerText,
	chooseToChange,
	giveEntities,
	giveJournal,
	giveLists,
	giveMatches,
	giveSessions,
	latestSession,
	refuseAsChanged,
	refuseToKeep,
	returnToPage,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

/** A phone's window, above a keyboard too (#548), on its side, and a tablet's. */
const WINDOWS = [
	{ width: 411, height: 800 },
	{ width: 411, height: 334 },
	{ width: 800, height: 360 },
	{ width: 1280, height: 800 }
];

/** As many as are offered at most. */
const TITLES = Array.from({ length: 20 }, (_, at) => `The hooded stranger ${String(at + 1)}`);
const LAST = '@The hooded stranger 20';

/** Has the campaign hold the twenty, the first with this text in its journal, and any title match them. */
async function giveTwenty(page: Page, text = 'Gone by morning.'): Promise<void> {
	const [list] = (await servedCampaign(page.request)).lists;
	const entities = TITLES.map((title, at) => ({
		id: `stranger-${String(at + 1)}`,
		list_id: list.id,
		title,
		summary: '',
		parent_id: null,
		latest_session_number: at === 0 ? null : at
	}));
	await giveEntities(page, entities);
	await giveMatches(page, entities);
	await giveSessions(page, [latestSession(3)]);
	if (entities[0]) await giveJournal(page, entities[0], [entry(3, text)]);
}

async function openNew(page: Page, text: string): Promise<Locator> {
	await giveTwenty(page);
	await page.goto('/');
	await page.getByRole('button', { name: m.add_entity() }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The hooded str');
	await expect(sheet.getByRole('listitem')).toHaveCount(TITLES.length);
	const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
	await field.fill(text);
	return field;
}

/** Opens each sheet that has a field for an entry's text, and the panel for its bar, with this text in it. */
const PLACES = {
	'the sheet that adds an entity': openNew,
	'the sheet that writes on an entity': async (page: Page, text: string) => {
		await openNew(page, '');
		await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click();
		const field = page.getByRole('dialog').getByRole('textbox', { name: m.bar_label() });
		await field.fill(text);
		return field;
	},
	'the sheet that corrects an entry': async (page: Page, text: string) => {
		await giveTwenty(page, text);
		await page.goto('/#/stranger-1');
		await chooseToChange(page, m.entry_correct_session({ number: 3 }));
		return page.getByRole('dialog').getByRole('textbox', { name: m.correct_entry_text() });
	},
	'the sheet with both versions': async (page: Page, text: string) => {
		await answerEntryCorrection(page, (route) =>
			refuseAsChanged(route, { text: 'It stopped.', mentioned_entities: [] })
		);
		await giveTwenty(page, 'Gone by morning.');
		await page.goto('/#/stranger-1');
		await chooseToChange(page, m.entry_correct_session({ number: 3 }));
		const sheet = page.getByRole('dialog');
		await sheet.getByRole('textbox', { name: m.correct_entry_text() }).fill('He left.');
		await sheet.getByRole('button', { name: m.correct_save() }).click();
		const field = page.getByRole('textbox', { name: m.both_yours() });
		await field.fill(text);
		return field;
	},
	"the panel's bar": async (page: Page, text: string) => {
		// A journal that scrolls, on a tablet too.
		await giveTwenty(page, LONG.repeat(5));
		await page.goto('/#/stranger-1');
		const field = page.getByRole('textbox', { name: m.bar_label() });
		await field.fill(text);
		return field;
	}
};
type Place = keyof typeof PLACES;
const BAR: Place = "the panel's bar";
const VERSIONS: Place = 'the sheet with both versions';

/** The control that Tab goes to from a field, past its list. */
function next(page: Page, where: Place): Locator {
	if (where === BAR) return page.getByRole('button', { name: m.bar_send() });
	const name = where === VERSIONS ? m.versions_leave() : m.sheet_cancel();
	return page.getByRole('button', { name });
}

/** What the list has to stay clear of below it: the field in the bar, the buttons in a sheet. */
const below = (page: Page, where: Place) =>
	where === BAR ? page.getByRole('textbox', { name: m.bar_label() }) : next(page, where);

/** The entities on offer, apart from the choices of a sheet's own field for the list. */
const optionsOf = (page: Page) =>
	page.getByRole('listbox').getByRole('option').filter({ hasText: /^\s*@/ });
/** The lists on offer to make a new entity in. */
const listsOf = (page: Page) => page.getByRole('option', { name: /^Create “/ });
/** The one that is selected, of either kind. */
const selectedIn = (page: Page) =>
	page.getByRole('listbox').getByRole('option', { selected: true });

/** Opens a field on this text, and types an @ at its end. */
async function typeAt(page: Page, where: Place, text = 'Ask '): Promise<Locator> {
	const field = await PLACES[where](page, text);
	await field.press('ControlOrMeta+End');
	await field.pressSequentially('@');
	await expect(optionsOf(page)).toHaveCount(TITLES.length);
	await settled(page);
	return field;
}

/** Whether an entity's row is whole in sight: within its list and the window, above what is below it, with nothing over it. */
async function isInSight(row: Locator, where: Place): Promise<boolean> {
	const under = await below(row.page(), where).boundingBox();
	if (!under) throw new Error('nothing below the list');
	return row.evaluate((node, above) => {
		const list = node.closest('[role=listbox]');
		if (!list) throw new Error('not in the list');
		// Within the list's border.
		const from = list.getBoundingClientRect().top + list.clientTop;
		const to = Math.min(from + list.clientHeight, above, innerHeight);
		const { top, bottom, left, right } = node.getBoundingClientRect();
		const isSeen = (y: number) => node.contains(document.elementFromPoint((left + right) / 2, y));
		// To the hundredth of a pixel, and not on the row's last one, where Chromium can find the
		// next row at a phone's pixel ratio.
		const isWhole = top >= from - 0.01 && bottom <= to + 0.01;
		return isWhole && isSeen(top + 2) && isSeen(bottom - 2);
	}, under.y);
}

/** Whether the line with the @ is in sight, the last one of a name that takes several: in the field, in the sheet or the bar and in the window, clear of the list. */
function isLineInSight(field: Locator): Promise<boolean> {
	return field.evaluate((area) => {
		const around = area.closest('dialog, .bar');
		const boxOf = (part: Element | null | undefined) => {
			if (!part) throw new Error('nothing is offered');
			return part.getBoundingClientRect();
		};
		const asked = area.closest('.mentions')?.querySelector('[data-asked]');
		const line = [...(asked?.getClientRects() ?? [])].at(-1);
		if (!line) throw new Error('nothing is asked');
		const list = boxOf(around?.querySelector('.popup:has([role=listbox])'));
		const boxes = [boxOf(area), boxOf(around), { top: 0, bottom: innerHeight }];
		// In the bar the list is above the field, in a sheet below it.
		const isClear = line.bottom <= list.top || line.top >= list.bottom;
		return (
			isClear &&
			boxes.every(({ top, bottom }) => line.top >= top - 0.5 && line.bottom <= bottom + 0.5)
		);
	});
}

const LONG = 'He paid in old coins that nobody knew.\n'.repeat(12);

for (const { width, height } of WINDOWS)
	for (const where of Object.keys(PLACES) as Place[])
		test(
			`the arrows bring each entity into sight above the buttons, with the line of the @, in ${where} at ${String(width)} × ${String(height)}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.setViewportSize({ width, height });
				const field = await typeAt(page, where, LONG);
				await expect.poll(() => isLineInSight(field)).toBe(true);

				await field.press('ArrowUp');

				const selected = optionsOf(page).and(page.getByRole('option', { selected: true }));
				await expect(selected).toContainText(LAST);
				await expect.poll(() => isInSight(selected, where)).toBe(true);
				expect(await isLineInSight(field)).toBe(true);
				for (const title of [...TITLES, TITLES[0]]) {
					await field.press('ArrowDown');
					await expect(selected).toHaveCount(1);
					await expect(selected.getByText(`@${String(title)}`, { exact: true })).toBeVisible();
					expect(await isInSight(selected, where), title).toBe(true);
				}
				await expect(field).toBeFocused();
				expect(await isLineInSight(field)).toBe(true);
			}
		);

for (const where of Object.keys(PLACES) as Place[]) {
	test(
		`the line of the @ stays in sight when the window changes with the list open, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 411, height: 800 });
			const field = await typeAt(page, where, LONG);

			for (const height of [334, 800, 420]) {
				await page.setViewportSize({ width: 411, height });
				await expect.poll(() => page.evaluate(() => innerHeight)).toBe(height);
				await expect.poll(() => isLineInSight(field), String(height)).toBe(true);
			}
		}
	);

	test(
		`Tab goes from the field past the list to the next control and back, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);

			await page.keyboard.press('Tab');
			await expect(next(page, where)).toBeFocused();
			await expect(page.getByRole('listbox')).toHaveCount(0);

			await page.keyboard.press('Shift+Tab');
			await expect(field).toBeFocused();
		}
	);

	test(
		`Esc closes the list alone, and once more the sheet it is in, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);

			await field.press('Escape');
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(field).toBeFocused();

			await field.press('Escape');
			await expect(field).toHaveCount(where === BAR ? 1 : 0);
		}
	);

	test(
		`a tap on an entity mentions it and leaves the field its focus, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeAt(page, where);
			await field.evaluate((area) => {
				area.addEventListener('blur', () => {
					area.setAttribute('data-left', '');
				});
			});

			await optionsOf(page).nth(1).tap();

			await expect(field).toHaveValue('Ask @The hooded stranger 2 ');
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(field).toBeFocused();
			await expect(field).not.toHaveAttribute('data-left');
		}
	);
}

test(
	'the field gets the focus of a row that another answer takes away, and the list stays',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeAt(page, 'the sheet that corrects an entry');
		const answer = Promise.withResolvers<undefined>();
		const [list] = (await servedCampaign(page.request)).lists;
		await giveMatches(page, [
			{
				id: 'stranger-1',
				list_id: list.id,
				title: 'The hooded stranger 1',
				summary: '',
				parent_id: null,
				latest_session_number: null
			}
		]);
		await page.route('**/api/campaigns/*/title_matches?*', async (route) => {
			await answer.promise;
			await route.fallback();
		});
		await field.pressSequentially('t');
		await optionsOf(page).last().focus();
		answer.resolve(undefined);

		await expect(optionsOf(page)).toHaveCount(1);
		await expect(field).toBeFocused();
	}
);

test(
	'a screen reader finds each entity by its name, in order, with the selected one, and can press it',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeAt(page, 'the sheet that corrects an entry');
		await field.press('ArrowDown');
		await field.press('ArrowDown');

		const list = page.getByRole('listbox', { name: m.mention_offer(), exact: true });
		const rows = (await list.ariaSnapshot()).split('\n').filter((row) => /^\s+- option/.test(row));
		expect(rows).toHaveLength(TITLES.length);
		for (const [at, title] of TITLES.entries()) expect(rows[at]).toContain(`"@${title} `);
		expect(rows.map((row) => row.includes('[selected]')).indexOf(true)).toBe(1);
		expect(rows.filter((row) => row.includes('[selected]'))).toHaveLength(1);
		const places = await optionsOf(page).evaluateAll((all) =>
			all.map((row) => `${String(row.ariaPosInSet)} of ${String(row.ariaSetSize)}`)
		);
		expect(places).toEqual(TITLES.map((_, at) => `${String(at + 1)} of ${String(TITLES.length)}`));
		const second = await optionsOf(page).nth(1).getAttribute('id');
		await expect(field).toHaveAttribute('aria-activedescendant', String(second));

		// As one does that gives a row focus and then presses it, without a pointer.
		const last = optionsOf(page).last();
		await last.focus();
		await last.dispatchEvent('click');

		await expect(field).toHaveValue(`Ask ${LAST} `);
		await expect(field).toBeFocused();
	}
);

/** Presses a button as a mouse does, which takes the focus at once and is let go later, or as a finger, which takes it as it lets go. */
const PRESSES = {
	'a click': (button: Locator) => button.click({ delay: 100 }),
	'a tap': (button: Locator) => button.tap()
};

/** Has the bar ask which session it is, as a while after the latest one. */
async function haveBarAsk(page: Page): Promise<void> {
	await giveSessions(page, [{ ...latestSession(3), asks_from: '2026-12-06T00:00:00.000Z' }]);
	await returnToPage(page);
}

for (const [how, press] of Object.entries(PRESSES)) {
	test(
		`${how} on “New entity instead” above the list does it, and the list goes`,
		{ tag: '@large' },
		async ({ page }) => {
			await typeAt(page, 'the sheet that writes on an entity');

			await press(page.getByRole('button', { name: m.sheet_add_instead() }));

			await expect(
				page.getByRole('dialog').getByRole('textbox', { name: m.sheet_title() })
			).toBeVisible();
			await expect(page.getByRole('listbox')).toHaveCount(0);
		}
	);

	for (const height of [334, 800])
		test(
			`${how} answers the bar's question above the list, which goes, and the field has the focus, at a height of ${String(height)}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.setViewportSize({ width: 411, height });
				await PLACES[BAR](page, '');
				await haveBarAsk(page);
				const answer = page.getByRole('button', { name: m.session_add({ number: 3 }) });
				await expect(answer).toBeVisible();
				const field = page.getByRole('textbox', { name: m.bar_label() });
				await field.fill('Ask ');
				await field.pressSequentially('@');
				await expect(optionsOf(page)).toHaveCount(TITLES.length);
				await expect(answer).toBeInViewport({ ratio: 1 });
				await expect(field).toBeInViewport({ ratio: 1 });

				await press(answer);

				await expect(answer).toHaveCount(0);
				await expect(page.getByRole('listbox')).toHaveCount(0);
				await expect(field).toBeFocused();
				await expect(field).toHaveValue('Ask @');
			}
		);
}

/** Opens the panel with a text in its bar that was not saved and is not kept, which the bar says in two warnings. */
async function failInBar(page: Page) {
	await refuseToKeep(page);
	await answerText(page, (route) => route.abort('connectionrefused'));
	const field = await PLACES[BAR](page, 'He left.');
	const bar = page.locator('.bar').filter({ has: page.getByRole('textbox') });
	const send = bar.getByRole('button').last();
	await send.click();
	const alert = bar.getByRole('alert');
	await expect(alert).toBeVisible();
	await field.press('ControlOrMeta+End');
	return { bar, field, send, warnings: [alert, bar.getByText(m.text_not_kept())] };
}

// Also as low as holds it all only once the list gives way.
for (const { width, height } of [...WINDOWS, { width: 411, height: 300 }])
	test(
		`the list leaves the field, send and both warnings of the bar in sight, and the journal where it was, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			const { bar, field, send, warnings } = await failInBar(page);
			const scrolled = () =>
				page.evaluate(() =>
					[document.scrollingElement, ...document.querySelectorAll('article, article *')]
						.filter((part) => part && !part.closest('.bar'))
						.map((part) => part?.scrollTop ?? 0)
				);
			// Half way, and at the end, where the bar that grows takes the room.
			for (const share of [0.5, 1]) {
				await page.evaluate((to) => {
					const parts = [document.scrollingElement, ...document.querySelectorAll('*')];
					for (const part of parts)
						if (part && !part.closest('.bar'))
							part.scrollTop = to * (part.scrollHeight - part.clientHeight);
				}, share);
				await settled(page);
				const before = await scrolled();
				expect(Math.max(...before)).toBeGreaterThan(100);

				await field.pressSequentially(' @');
				await expect(optionsOf(page)).toHaveCount(TITLES.length);
				await settled(page);

				for (const part of [field, send, ...warnings])
					await expect(part).toBeInViewport({ ratio: 1 });
				// The list gives way, before the bar scrolls, and is no higher than in a sheet.
				expect(await bar.evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0);
				const rows = await page.getByRole('listbox').boundingBox();
				expect(rows?.height).toBeLessThanOrEqual(172);
				expect(await isInSight(optionsOf(page).first(), BAR)).toBe(true);
				expect(await scrolled()).toEqual(before);

				await field.press('Escape');
				await expect(page.getByRole('listbox')).toHaveCount(0);
				expect(await scrolled()).toEqual(before);
			}
		}
	);

test(
	'the bar scrolls to its field and the list where the window is too low for all it holds',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 240 });
		const { bar, field, send } = await failInBar(page);

		await field.pressSequentially(' @');
		await expect(optionsOf(page)).toHaveCount(TITLES.length);
		await settled(page);

		expect(await bar.evaluate((box) => box.scrollHeight - box.clientHeight)).toBeGreaterThan(0);
		for (const part of [field, send]) await expect(part).toBeInViewport({ ratio: 1 });
		expect(await isInSight(optionsOf(page).first(), BAR)).toBe(true);
	}
);

test(
	'send closes the list, and an answer that comes after it opens none',
	{ tag: '@large' },
	async ({ page }) => {
		// Never answered.
		await answerText(page, () => undefined);
		const field = await typeAt(page, BAR);
		const answer = Promise.withResolvers<undefined>();
		await page.route('**/api/campaigns/*/title_matches?*', async (route) => {
			await answer.promise;
			await route.fallback();
		});
		const asked = page.waitForRequest('**/api/campaigns/*/title_matches?*');
		await field.pressSequentially('the');
		await asked;

		await next(page, BAR).tap();
		await expect(page.getByRole('listbox')).toHaveCount(0);
		await expect(field).toBeFocused();

		answer.resolve(undefined);
		await expect(page.getByText(m.sheet_saving())).toBeVisible();
		await page.evaluate(() => new Promise(requestAnimationFrame));
		await expect(page.getByRole('listbox')).toHaveCount(0);
	}
);

/** The names of a campaign with many lists, one of them long. */
const LISTS = [
	'Quests',
	'Places',
	'People and things that somebody mentioned once and nobody wrote down',
	...Array.from({ length: 7 }, (_, at) => `List ${String(at + 4)}`)
];

/** Has the campaign hold these lists, the first the one that `giveTwenty` uses. */
async function giveManyLists(page: Page): Promise<void> {
	const [first] = (await servedCampaign(page.request)).lists;
	await giveLists(
		page,
		LISTS.map((name, at) => ({
			...first,
			id: at === 0 ? first.id : `list-${String(at)}`,
			name,
			place: at + 1
		}))
	);
}

/** Opens a field, and types an @ with a name that no title matches, in a campaign with many lists. */
async function typeNew(page: Page, where: Place, name: string, text = 'Ask '): Promise<Locator> {
	await giveManyLists(page);
	const field = await PLACES[where](page, text);
	await giveMatches(page, []);
	await field.press('ControlOrMeta+End');
	await field.pressSequentially(`@${name}`);
	await expect(listsOf(page)).toHaveCount(LISTS.length);
	await expect(optionsOf(page)).toHaveCount(0);
	await settled(page);
	return field;
}

/** A name of six words, the most that a new entity can be made of. */
const LONG_NAME =
	'The Honourable-Company-of-Grumpy-Gondoliers by-the-Old-Jetty-in-the-Fog and their-Everlasting-Quarrel-with-the-Ferryman about-the-Bell-that-nobody-rang';

for (const { width, height } of WINDOWS)
	for (const where of Object.keys(PLACES) as Place[])
		test(
			`the arrows bring each list to make an entity in into sight, however long the names, in ${where} at ${String(width)} × ${String(height)}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.setViewportSize({ width, height });
				const field = await typeNew(page, where, LONG_NAME, LONG);
				await expect.poll(() => isLineInSight(field)).toBe(true);
				// Something of a button says what the words above it are for.
				await expect(listsOf(page).first()).toBeInViewport();

				for (const name of [...LISTS, LISTS[0]]) {
					await field.press('ArrowDown');
					await expect(selectedIn(page)).toHaveText(String(name));
					await expect.poll(() => isInSight(selectedIn(page), where), name).toBe(true);
				}

				const box = page.getByRole('listbox');
				expect(await box.evaluate((list) => list.scrollWidth - list.clientWidth)).toBe(0);
				const sizes = await listsOf(page).evaluateAll((rows) =>
					rows.map((row) => row.getBoundingClientRect()).map((row) => [row.width, row.height])
				);
				for (const size of sizes.flat()) expect(size).toBeGreaterThanOrEqual(44);
				await expect(field).toBeFocused();
			}
		);

// Also about as wide as text is in DejaVu Sans, in which a warning takes a line more (#625).
for (const [how, spacing] of [
	['', '0'],
	[', in a wide font', '0.15em']
] as const)
	test(
		`the list shows a button under a long name where both warnings leave it the least room${how}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 411, height: 300 });
			await giveManyLists(page);
			const { bar, field, send, warnings } = await failInBar(page);
			await page.evaluate((space) => {
				document.documentElement.style.wordSpacing = space;
			}, spacing);
			await giveMatches(page, []);
			await field.press('ControlOrMeta+End');
			await field.pressSequentially(` @${LONG_NAME}`);
			await expect(listsOf(page)).toHaveCount(LISTS.length);
			await expect(optionsOf(page)).toHaveCount(0);
			await settled(page);

			const box = await page.getByRole('listbox').boundingBox();
			const button = await listsOf(page).first().boundingBox();
			const shown = Number(box?.y) + Number(box?.height) - Number(button?.y);
			// Its edge and the top of its letters, 17 px, which say that there is more to scroll to.
			expect(shown).toBeGreaterThanOrEqual(16);
			// All of the bar.
			expect(await bar.evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0);
			for (const part of [field, send, ...warnings])
				await expect(part).toBeInViewport({ ratio: 1 });
		}
	);

for (const where of Object.keys(PLACES) as Place[])
	test(
		`a tap on a list mentions an entity to be made and leaves the field its focus, in ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await typeNew(page, where, 'The Dam');
			await field.evaluate((area) => {
				area.addEventListener('blur', () => {
					area.setAttribute('data-left', '');
				});
			});

			await listsOf(page).nth(1).tap();

			await expect(field).toHaveValue('Ask @The Dam ');
			await expect(page.getByRole('listbox')).toHaveCount(0);
			await expect(field).toBeFocused();
			await expect(field).not.toHaveAttribute('data-left');
		}
	);

test(
	'a screen reader finds the lists after the entities, by what choosing one does, and hears no line between',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeAt(page, 'the sheet that corrects an entry');
		const { lists } = await servedCampaign(page.request);
		await field.pressSequentially('old');
		await expect(listsOf(page)).toHaveCount(lists.length);
		await field.press('ArrowUp');

		const list = page.getByRole('listbox', { name: m.mention_offer(), exact: true });
		const lines = (await list.ariaSnapshot()).split('\n').slice(1);
		const names = lists.map(({ name }) => m.mention_create_in({ title: 'old', list: name }));
		expect(lines).toHaveLength(TITLES.length + names.length);
		for (const [at, name] of names.entries())
			expect(lines[TITLES.length + at]).toContain(`option "${name}"`);
		expect(lines.map((line) => line.includes('[selected]')).indexOf(true)).toBe(lines.length - 1);
		const last = await listsOf(page).last().getAttribute('id');
		await expect(field).toHaveAttribute('aria-activedescendant', String(last));
	}
);

test(
	'the list that is selected has an outline in forced colours, and each a border',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ forcedColors: 'active' });
		const field = await typeNew(page, 'the sheet that corrects an entry', 'The Dam');

		await field.press('ArrowDown');

		await expect(selectedIn(page)).toHaveCSS('outline-style', 'solid');
		await expect(listsOf(page).nth(1)).toHaveCSS('outline-style', 'none');
		await expect(listsOf(page).nth(1)).toHaveCSS('border-top-style', 'solid');
	}
);

test(
	'an entity to be made is taken back by one undo, to the letters that were typed',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeNew(page, BAR, 'The  Dam');
		const dashed = page.locator('.mentions .unsaved');
		await listsOf(page).first().tap();
		await expect(field).toHaveValue('Ask @The Dam ');
		await expect(dashed).toHaveCount(1);

		await field.press('ControlOrMeta+z');

		await expect(field).toHaveValue('Ask @The  Dam');
		await expect(dashed).toHaveCount(0);
	}
);

test(
	'Enter breaks the line after more words, though an arrow key went into the lists before them',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await typeNew(page, BAR, 'The Dam');
		await field.press('ArrowUp');
		await expect(listsOf(page).last()).toHaveAttribute('aria-selected', 'true');

		await field.pressSequentially(' and on');
		await field.press('Enter');

		await expect(field).toHaveValue('Ask @The Dam and on\n');
		await expect(page.locator('.mentions .unsaved')).toHaveCount(0);
		await expect(page.getByRole('listbox')).toHaveCount(0);
	}
);

/** How a press is held and let go: a finger's only where the browser can be told of one apart from its end. */
const HOLDS = {
	'a mouse': async (page: Page, x: number, y: number) => {
		await page.mouse.move(x, y);
		await page.mouse.down();
		return () => page.mouse.up();
	},
	'a finger': async (page: Page, x: number, y: number) => {
		const devtools = await page.context().newCDPSession(page);
		await devtools.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x, y }]
		});
		return () => devtools.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	}
};

for (const [how, hold] of Object.entries(HOLDS))
	test(
		`${how} that went down on one list makes nothing in another that an answer moved under it`,
		{ tag: '@large' },
		async ({ page, browserName }) => {
			const canHold = how === 'a mouse' || browserName === 'chromium';
			// Skipped in WebKit for a finger: Playwright holds one by the DevTools protocol, which that has not got.
			test.skip(!canHold, 'only Chromium can be told of a touch and its end apart');
			await giveManyLists(page);
			const field = await PLACES['the sheet that corrects an entry'](page, 'Ask ');
			await field.press('ControlOrMeta+End');
			await giveMatches(page, [
				{
					id: 'stranger-1',
					list_id: (await servedCampaign(page.request)).lists[0].id,
					title: 'The hooded stranger 1',
					summary: '',
					parent_id: null,
					latest_session_number: null
				}
			]);
			await field.pressSequentially('@the');
			await expect(optionsOf(page)).toHaveCount(1);
			await expect(listsOf(page)).toHaveCount(LISTS.length);
			await settled(page);
			const answer = Promise.withResolvers<undefined>();
			await giveMatches(page, []);
			await page.route('**/api/campaigns/*/title_matches?*', async (route) => {
				await answer.promise;
				await route.fallback();
			});
			const asked = page.waitForRequest('**/api/campaigns/*/title_matches?*');
			await field.pressSequentially('r');
			await asked;
			const button = listsOf(page).first();
			const box = await button.boundingBox();
			if (!box) throw new Error('the list is not there');
			const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
			const under = () =>
				page.evaluate(
					([left = 0, top = 0]) =>
						document.elementFromPoint(left, top)?.closest('[role=option]')?.id,
					[x, y]
				);
			const pressed = await under();
			expect(pressed).toBe(await button.getAttribute('id'));

			const letGo = await hold(page, x, y);
			answer.resolve(undefined);
			await expect(optionsOf(page)).toHaveCount(0);
			const moved = await under();
			expect(moved).toBeDefined();
			expect(moved).not.toBe(pressed);
			await letGo();
			await settled(page);

			await expect(field).toHaveValue(/@ther$/);
			await expect(listsOf(page)).toHaveCount(LISTS.length);
			// The next tap is an ordinary one.
			await button.tap();
			await expect(field).toHaveValue(/@ther $/);
		}
	);
