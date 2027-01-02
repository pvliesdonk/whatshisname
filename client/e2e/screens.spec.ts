// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The main screen, an entity's panel and the sheets on the notebook's own page, as a phone and a
// tablet draw them, and moving between them (docs/design/look.md). The campaign is made up here,
// in the real server's lists. What the page does with the server: page.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import {
	addressOf,
	answerText,
	answerStart,
	giveEntities,
	giveJournal,
	giveSessions,
	latestSession,
	longAgo,
	returnToPage,
	servedCampaign
} from './campaign.ts';
import { movingUnderReducedMotion, settled } from './floor.ts';

const LONG_AGO = longAgo();

/**
 * Gives the campaign entities in three of its lists, with what is hard to lay out: a title of
 * several lines, one long word, summaries longer than a line, and an entity without entries. The
 * first list and the second are longer than a window 400 px high. Its latest session is long ago,
 * so the panel's bar and the sheet ask, which is when they are highest.
 *
 * @returns The lists, of which the last has no entity.
 */
async function giveSaltRoad(page: Page) {
	const [quests, places, , lore, loot] = (await servedCampaign(page.request)).lists;
	if (!places || !lore || !loot) throw new Error('the campaign has fewer than five lists');
	const entity = (
		list: { id: string },
		id: string,
		title: string,
		summary: string,
		latest_session_number: number | null
	) => ({ id, list_id: list.id, title, summary, parent_id: null, latest_session_number });
	const ferryman = entity(
		quests,
		'find-the-ferryman',
		'Find the missing ferryman',
		'Nobody has crossed the river since he vanished, and the salt carts are piling up on the far bank.',
		3
	);
	const tithe = entity(
		quests,
		'salt-tithe',
		'Carry the salt tithe to Château Vellemont before the first frost sets in',
		'Twelve barrels, sealed by the mine. The steward will not wait past the frost.',
		1
	);
	const bell = entity(
		lore,
		'drowned-bell',
		'The drowned bell',
		'A chapel bell said to have sunk with the old village.',
		2
	);
	const chambers = entity(
		places,
		'floodgate-chambers',
		'The Underbrackwaterfloodgatechambers',
		'What the miners call the flooded tunnels under the old sluice.',
		3
	);
	const village = entity(
		places,
		'brackwater',
		'Brackwater',
		'A salt-mining village where the road meets the river.',
		1
	);
	const well =
		'Three miners refuse to go below the fourth level. They all describe the same sound.';
	await giveEntities(page, [
		ferryman,
		entity(places, 'bitter-cup', 'The Bitter Cup', 'The only inn in Brackwater.', 3),
		chambers,
		entity(quests, 'deep-well', 'Learn what the miners heard in the deep well', well, 2),
		bell,
		tithe,
		village,
		entity(places, 'ferry-landing', 'The ferry landing', 'A jetty and a toll hut.', null)
	]);
	await giveJournal(page, ferryman, [
		{
			...entry(
				2,
				'His boat is tied up at @[e:brackwater], oars gone. Old Hesk says he went out at night, alone.',
				['Mira']
			),
			mentioned_entities: [village]
		},
		{
			...entry(
				3,
				'Found his coat in @[e:floodgate-chambers]. Still wet. He was alive two days ago, according to Dorrit Vane.',
				['Joost', 'Sanne']
			),
			mentioned_entities: [chambers]
		}
	]);
	await giveJournal(page, tithe, [
		entry(1, 'The tithe is ours to carry now. It has to be winter.', ['Teun'])
	]);
	await giveJournal(page, bell, [
		entry(
			2,
			'The old village stood where the river is now.\n\nThe miners say the bell still rings.\n\nHesk laughed at both.',
			['Sanne']
		)
	]);
	await giveSessions(page, [LONG_AGO]);
	return { quests, places, lore, loot };
}

test(
	'a tab shows its list, and under reduced motion its indicator does not move',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const { quests, places } = await giveSaltRoad(page);
		await page.goto('/');
		await expect(page.getByRole('list', { name: quests.name })).toBeVisible();

		await page
			.locator('label')
			.filter({ has: page.getByText(places.name, { exact: true }) })
			.click();

		await expect(page.getByRole('list', { name: places.name })).toBeVisible();
		await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
		// At once, before the indicator's 350 ms would have run out.
		expect(await movingUnderReducedMotion(page)).toEqual([]);
	}
);

test(
	'a long title wraps within the screen, and a long summary keeps to one line',
	{ tag: '@large' },
	async ({ page }) => {
		const { quests } = await giveSaltRoad(page);
		await page.goto('/');
		const rows = page.getByRole('list', { name: quests.name });
		await expect(rows).toBeVisible();

		const longTitle = rows.getByText(/^Carry the salt tithe/);
		const longSummary = rows.getByText(/^Nobody has crossed the river/);
		const shortSummary = rows.getByText(/^Three miners refuse/);
		const titleBox = await longTitle.boundingBox();
		const lineBox = await shortSummary.boundingBox();
		const summaryBox = await longSummary.boundingBox();
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		);

		// The title takes more than one line; the summary is as high as one that fits.
		expect(titleBox?.height).toBeGreaterThan(1.5 * (lineBox?.height ?? 0));
		expect(summaryBox?.height).toBe(lineBox?.height);
		expect(sideways).toBe(false);
	}
);

// Why a test runs in Chromium only: it drives the page through Chromium's DevTools protocol
// (touch events, the page's scale), which WebKit has not got (docs/design/look.md, The quality floor).
const CHROMIUM_ONLY = "drives the page through Chromium's DevTools protocol";

/** The list in view: the one panel of the row that is not inert. */
function listInView(page: Page): Locator {
	return page.locator('section[tabindex="0"]:not([inert])');
}

/** Where the list in view starts, from the left edge of the window. */
async function inViewAt(page: Page): Promise<number | undefined> {
	return (await listInView(page).boundingBox())?.x;
}

test(
	'a swipe to the left brings the next list and chooses its tab',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		const { quests, places } = await giveSaltRoad(page);
		await page.goto('/');
		await expect(page.getByRole('list', { name: quests.name })).toBeVisible();
		const box = await page.getByRole('list', { name: quests.name }).boundingBox();
		if (!box) throw new Error('the first list has no box');
		const y = box.y + box.height / 2;

		// A finger moving 300 px to the left over the list, as touch events: Chromium's own
		// synthesized touch gesture (Input.synthesizeScrollGesture) left the row where it was.
		const devtools = await page.context().newCDPSession(page);
		await devtools.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x: 350, y }]
		});
		for (let step = 1; step <= 10; step++)
			await devtools.send('Input.dispatchTouchEvent', {
				type: 'touchMove',
				touchPoints: [{ x: 350 - 30 * step, y }]
			});
		await devtools.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

		await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
		await expect.poll(() => inViewAt(page)).toBe(0);
		await expect(listInView(page).getByRole('list')).toHaveAccessibleName(places.name);
	}
);

test(
	'a tab scrolls its list into view, and the lists out of view are out of reach',
	{ tag: '@large' },
	async ({ page }) => {
		const { quests, lore } = await giveSaltRoad(page);
		await page.goto('/');
		await expect(page.getByRole('list', { name: quests.name })).toBeVisible();

		await page
			.locator('label')
			.filter({ has: page.getByText(lore.name, { exact: true }) })
			.click();

		await expect.poll(() => inViewAt(page)).toBe(0);
		await expect(listInView(page).getByRole('list')).toHaveAccessibleName(lore.name);
		await expect(page.getByRole('radio', { name: lore.name })).toBeChecked();
		// Inert: no focus, and out of the accessibility tree.
		await expect(
			page.locator('section', { has: page.getByRole('list', { name: quests.name }) })
		).toHaveAttribute('inert', '');
	}
);

test('under reduced motion a tab jumps to its list', { tag: '@large' }, async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const { quests, loot } = await giveSaltRoad(page);
	await page.goto('/');
	await expect(page.getByRole('list', { name: quests.name })).toBeVisible();

	await page
		.locator('label')
		.filter({ has: page.getByText(loot.name, { exact: true }) })
		.click();

	// Read at once: a smooth scroll would still be on its way.
	expect(await inViewAt(page)).toBe(0);
	await expect(page.getByText(m.list_empty({ list: loot.name }))).toBeVisible();
});

test(
	'＋ sits at the bottom trailing corner, and the last row scrolls clear of it',
	{ tag: '@large' },
	async ({ page }) => {
		// A short window, so the first list is longer than the room it has.
		await page.setViewportSize({ width: 412, height: 400 });
		await giveSaltRoad(page);
		await page.goto('/');
		const add = page.getByRole('button', { name: m.add_entity() });
		await expect(add).toBeVisible();
		const panel = listInView(page);
		expect(await panel.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
			true
		);

		await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});

		const plus = await add.boundingBox();
		const lastRow = await panel.getByRole('listitem').last().boundingBox();
		if (!plus || !lastRow) throw new Error('＋ or the last row has no box');
		// 1rem in from the trailing and bottom edges, to within a pixel of rounding.
		expect(plus.x + plus.width).toBeCloseTo(412 - 16, 0);
		expect(plus.y + plus.height).toBeCloseTo(400 - 16, 0);
		expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(plus.y);
	}
);

test(
	'＋ opens the sheet on the list in view with its title focused, and Esc closes it back to ＋',
	{ tag: '@large' },
	async ({ page }) => {
		const { places } = await giveSaltRoad(page);
		await page.goto('/');
		await page
			.locator('label')
			.filter({ has: page.getByText(places.name, { exact: true }) })
			.click();
		await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
		const add = page.getByRole('button', { name: m.add_entity() });

		await add.click();

		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await expect(sheet).toBeVisible();
		await expect(sheet.getByRole('textbox', { name: m.sheet_title() })).toBeFocused();
		await expect(sheet.getByRole('combobox', { name: m.sheet_list() })).toHaveValue(places.id);
		// Modal: the screen behind is out of reach until the sheet closes.
		expect(await sheet.evaluate((element) => element.matches(':modal'))).toBe(true);

		await page.keyboard.press('Escape');

		await expect(sheet).toBeHidden();
		await expect(add).toBeFocused();
	}
);

test(
	'in a short window the sheet scrolls inside itself, its title in view',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 412, height: 400 });
		await giveSaltRoad(page);
		await page.goto('/');
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await expect(sheet).toBeVisible();
		// Measured once it has risen: mid-way, the sheet and its title would be read at different moments.
		await settled(page);

		const box = await sheet.boundingBox();
		const title = await sheet.getByRole('textbox', { name: m.sheet_title() }).boundingBox();
		if (!box || !title) throw new Error('the sheet or its title has no box');
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(title.y).toBeGreaterThanOrEqual(box.y);
		expect(await sheet.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
			true
		);

		const cancel = sheet.getByRole('button', { name: m.sheet_cancel() });
		await cancel.scrollIntoViewIfNeeded();
		await cancel.click();
		await expect(sheet).toBeHidden();
	}
);

test(
	'a tap on the scrim above the sheet closes it, and a tap on its heading does not',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSaltRoad(page);
		await page.goto('/');
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await expect(sheet).toBeVisible();

		await sheet.getByRole('heading', { name: m.sheet_heading() }).click();
		await expect(sheet).toBeVisible();

		// Half-way between the top of the window and the sheet's top edge lies the scrim.
		const box = await sheet.boundingBox();
		if (!box) throw new Error('the sheet has no box');
		await page.mouse.click(box.x + box.width / 2, box.y / 2);
		await expect(sheet).toBeHidden();
	}
);

// Where a box lies against the visual viewport, all in the layout viewport's CSS pixels.
async function againstVisualViewport(locator: Locator) {
	return locator.evaluate((element) => {
		const viewport = window.visualViewport;
		if (!viewport) throw new Error('no visual viewport');
		const box = element.getBoundingClientRect();
		return {
			top: box.top,
			bottom: box.bottom,
			visibleTop: viewport.offsetTop,
			visibleBottom: viewport.offsetTop + viewport.height
		};
	});
}

/** Which list the row of lists stands at, from 0: a fraction while it is on its way. */
async function rowAt(page: Page): Promise<number> {
	return page.locator('.row').evaluate((row) => row.scrollLeft / row.clientWidth);
}

test(
	'the first list is back in view when its tab is chosen again while the row is leaving it',
	{ tag: '@large' },
	async ({ page }) => {
		const { quests, places } = await giveSaltRoad(page);
		await page.goto('/');
		await expect(page.getByRole('list', { name: quests.name })).toBeVisible();

		// In the page, at the row's first step: from here the row could have arrived by then.
		await page.locator('.row').evaluate(
			(row, [first, second]) =>
				new Promise<void>((left) => {
					const choose = (list: string | undefined) =>
						document
							.querySelector<HTMLElement>(`input[type=radio][value="${list ?? ''}"]`)
							?.click();
					row.addEventListener(
						'scroll',
						() => {
							choose(first);
							left();
						},
						{ once: true }
					);
					choose(second);
				}),
			[quests.id, places.id]
		);

		// It has left, so it stands here only once it came back.
		await expect.poll(() => rowAt(page)).toBe(0);
		await expect(page.getByRole('radio', { name: quests.name })).toBeChecked();
		await expect(listInView(page).getByRole('list')).toHaveAccessibleName(quests.name);
	}
);

test(
	'with the visual viewport halved, as the on-screen keyboard does, the sheet stays inside it',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await giveSaltRoad(page);
		await page.goto('/');
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		const title = sheet.getByRole('textbox', { name: m.sheet_title() });
		await expect(title).toBeFocused();

		// Page scale 2 halves the visual viewport and leaves the layout viewport whole,
		// as a phone's keyboard does (docs/design/reference/on-screen-keyboard.md).
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
		await page.waitForFunction(() => window.visualViewport?.scale === 2);

		await expect
			.poll(async () => {
				const { top, bottom, visibleTop, visibleBottom } = await againstVisualViewport(sheet);
				return top >= visibleTop && bottom <= visibleBottom + 0.5;
			})
			.toBe(true);
		const shown = await againstVisualViewport(title);
		expect(shown.top).toBeGreaterThanOrEqual(shown.visibleTop);
		expect(shown.bottom).toBeLessThanOrEqual(shown.visibleBottom);

		// A field further down, once focused, is brought into view inside the sheet.
		const entry = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
		await entry.focus();
		await expect
			.poll(async () => {
				const { top, bottom, visibleTop, visibleBottom } = await againstVisualViewport(entry);
				return top >= visibleTop && bottom <= visibleBottom + 0.5;
			})
			.toBe(true);
	}
);

test(
	"an entity's address shows its panel over the main screen, and a reload keeps it",
	{ tag: '@large' },
	async ({ page }) => {
		const { quests } = await giveSaltRoad(page);
		await page.goto('/#/find-the-ferryman');

		const panel = page.getByRole('article', { name: 'Find the missing ferryman' });
		await expect(panel).toBeVisible();
		await expect(panel.getByText(quests.name, { exact: true })).toBeVisible();
		await expect(panel.getByRole('heading', { level: 3 })).toHaveText([
			/Session 2\s*· Mira/,
			/Session 3\s*· Joost, Sanne/
		]);
		// The main screen under it is out of sight and out of reach.
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeHidden();

		await page.reload();
		await expect(panel).toBeVisible();
	}
);

test(
	'a mention shows in the accent: the tint behind, its text on it',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSaltRoad(page);
		await page.goto('/#/find-the-ferryman');
		const mention = page.getByRole('article').getByText('Brackwater', { exact: true });

		const [tint, text, accent, onAccent] = await mention.evaluate((element) => {
			const probe = document.createElement('span');
			document.body.append(probe);
			probe.style.color = 'var(--m3c-primary-container)';
			probe.style.backgroundColor = 'var(--m3c-on-primary-container)';
			const style = getComputedStyle(probe);
			const own = getComputedStyle(element);
			const result = [own.backgroundColor, own.color, style.color, style.backgroundColor];
			probe.remove();
			return result;
		});

		expect(tint).toBe(accent);
		expect(text).toBe(onAccent);
	}
);

// The panel's own Back, and the browser's, which a phone's back gesture is.
for (const [way, goBack] of [
	[
		'its Back',
		(page: Page, list: string) => page.getByRole('button', { name: m.panel_back({ list }) }).click()
	],
	["the browser's back", (page: Page) => page.goBack()]
] as const) {
	test(
		`${way} on a panel a row opened shows the main screen as it was left, focus on the row`,
		{ tag: '@large' },
		async ({ page }) => {
			// A short window, so the list scrolls.
			await page.setViewportSize({ width: 412, height: 400 });
			const { places } = await giveSaltRoad(page);
			await page.goto('/');
			await page
				.locator('label')
				.filter({ has: page.getByText(places.name, { exact: true }) })
				.click();
			const inView = listInView(page);
			await expect(page.getByRole('list', { name: places.name })).toBeVisible();
			// Once the slide to that list has ended: a click during it can move the list.
			await expect.poll(() => inViewAt(page)).toBe(0);
			await inView.evaluate((element) => {
				element.scrollTop = element.scrollHeight;
			});
			const scrolled = await inView.evaluate((element) => element.scrollTop);
			expect(scrolled).toBeGreaterThan(0);
			const row = inView.getByRole('link').last();
			await row.click();
			await expect(page.getByRole('article')).toBeVisible();

			await goBack(page, places.name);

			await expect(page.getByRole('article')).toBeHidden();
			expect(new URL(page.url()).hash).toBe(await addressOf(page));
			await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
			expect(await inView.evaluate((element) => element.scrollTop)).toBe(scrolled);
			await expect(row).toBeFocused();
			// Back went back in the history: forward opens the panel again,
			// and its Back then goes back once more.
			await page.goForward();
			await expect(page.getByRole('article')).toBeVisible();
			await page.getByRole('button', { name: m.panel_back({ list: places.name }) }).click();
			await expect(page.getByRole('article')).toBeHidden();
			await page.goForward();
			await expect(page.getByRole('article')).toBeVisible();
		}
	);
}

test(
	"Back on a panel opened at its address shows the main screen, in the panel's place in the history",
	{ tag: '@large' },
	async ({ page }) => {
		const { places } = await giveSaltRoad(page);
		await page.goto('/#/brackwater');
		const panel = page.getByRole('article', { name: 'Brackwater' });
		await expect(panel).toBeVisible();
		const entries = await page.evaluate(() => history.length);

		await panel.getByRole('button', { name: m.panel_back({ list: places.name }) }).click();

		await expect(panel).toBeHidden();
		expect(new URL(page.url()).hash).toBe(await addressOf(page));
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeVisible();
		expect(await page.evaluate(() => history.length)).toBe(entries);
	}
);

test(
	"the bar that adds to tonight's entry sits at the panel's foot, and the last entry scrolls clear of it, however tall it grows",
	{ tag: '@large' },
	async ({ page }) => {
		// A short window, so the journal is longer than the room it has.
		await page.setViewportSize({ width: 412, height: 500 });
		await giveSaltRoad(page);
		await page.goto('/#/find-the-ferryman');
		const panel = page.getByRole('article', { name: 'Find the missing ferryman' });
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		// The page asks whether it is still session 3, so the bar is at its tallest.
		await expect(panel.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeVisible();
		const bar = panel.locator('.bar');

		const atFoot = await bar.boundingBox();
		if (!atFoot) throw new Error('the bar has no box');
		expect(atFoot.y + atFoot.height).toBeCloseTo(500, 0);
		expect(atFoot.width).toBe(412);
		await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});
		const journal = panel.getByRole('region', { name: m.panel_journal() });
		const last = journal.getByRole('paragraph').last();
		const clear = await last.boundingBox();
		if (!clear) throw new Error('the last entry has no box');
		expect(clear.y + clear.height).toBeLessThanOrEqual(atFoot.y);

		// Five lines typed: the bar grows, its foot stays, and the journal still ends above it.
		await field.fill('One\nTwo\nThree\nFour\nFive');
		await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});
		const grown = await bar.boundingBox();
		const stillClear = await last.boundingBox();
		if (!grown || !stillClear) throw new Error('the bar or the last entry has no box');
		expect(grown.height).toBeGreaterThan(atFoot.height + 50);
		expect(grown.y + grown.height).toBeCloseTo(500, 0);
		expect(stillClear.y + stillClear.height).toBeLessThanOrEqual(grown.y);

		// Answered: the question goes, and the bar still sits at the foot with the journal above it.
		const answer = panel.getByRole('button', { name: m.session_add({ number: 3 }) });
		await answer.click();
		await expect(answer).toBeHidden();
		await panel.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});
		const answered = await bar.boundingBox();
		const clearOfAnswered = await last.boundingBox();
		if (!answered || !clearOfAnswered) throw new Error('the bar or the last entry has no box');
		expect(answered.height).toBeLessThan(grown.height);
		expect(answered.y + answered.height).toBeCloseTo(500, 0);
		expect(clearOfAnswered.y + clearOfAnswered.height).toBeLessThanOrEqual(answered.y);

		// A journal shorter than the window: the bar still sits at its foot.
		await page.goto('/#/ferry-landing');
		const short = await page.getByRole('article').locator('.bar').boundingBox();
		if (!short) throw new Error('the bar has no box');
		expect(short.y + short.height).toBeCloseTo(500, 0);
	}
);

test(
	"with the visual viewport halved, as the on-screen keyboard does, the panel's bar stays inside it",
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
		test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
		await giveSaltRoad(page);
		await page.goto('/#/find-the-ferryman');
		const field = page.getByRole('textbox', { name: m.bar_label() });
		await field.focus();

		// Page scale 2 halves the visual viewport and leaves the layout viewport whole,
		// as a phone's keyboard does (docs/design/reference/on-screen-keyboard.md).
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
		await page.waitForFunction(() => window.visualViewport?.scale === 2);

		await expect
			.poll(async () => {
				const { bottom, visibleBottom } = await againstVisualViewport(
					page.getByRole('article').locator('.bar')
				);
				return Math.abs(bottom - visibleBottom) <= 0.5;
			})
			.toBe(true);
		const shown = await againstVisualViewport(field);
		expect(shown.top).toBeGreaterThanOrEqual(shown.visibleTop);
		expect(shown.bottom).toBeLessThanOrEqual(shown.visibleBottom);
	}
);

test(
	'a panel keeps a long title and long words inside the window, an entry its paragraphs',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSaltRoad(page);
		await page.goto('/#/salt-tithe');
		// By its name: the top bar's title is a heading of this level too, there until the campaign is read.
		const title = page.getByRole('heading', { level: 1, name: /^Carry the salt tithe/ });
		await expect(title).toBeVisible();
		const box = await title.boundingBox();
		if (!box) throw new Error('the title has no box');
		expect(box.height).toBeGreaterThan(40);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			412
		);

		await page.goto('/#/drowned-bell');
		await expect(page.getByRole('article').locator('.entry p')).toHaveCount(3);

		await page.goto('/#/ferry-landing');
		await expect(page.getByText(m.panel_no_entries())).toBeVisible();
	}
);

for (const width of [320, 412]) {
	test(
		`the new number of the chosen session moves nothing in the bar and the sheet at ${String(width)} px`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			const { quests } = await giveSaltRoad(page);
			await giveSessions(page, [longAgo(13)]);
			await page.goto(await addressOf(page, 'find-the-ferryman'));
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await page.getByRole('button', { name: m.session_add({ number: 13 }) }).click();
			await field.fill('He left his cloak.');
			const send = page.getByRole('button', { name: m.bar_send() });
			const places = [await field.boundingBox(), await send.boundingBox()];

			await giveSessions(page, [longAgo(12)]);
			await returnToPage(page);

			await expect(page.getByText(m.bar_renumbered({ before: 13, number: 12 }))).toBeVisible();
			expect([await field.boundingBox(), await send.boundingBox()]).toEqual(places);

			// What is typed would bring a page that is loaded afresh back to this panel.
			await page.getByRole('button', { name: m.panel_back({ list: quests.name }) }).click();
			await page.getByRole('button', { name: m.add_entity() }).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog.getByText(m.sheet_session_was({ number: 12, before: 13 }))).toBeVisible();
			await settled(page);
			const inSheet = [
				dialog.getByRole('textbox', { name: m.sheet_title() }),
				dialog.getByRole('textbox', { name: m.sheet_first_entry() }),
				dialog.getByRole('button', { name: m.sheet_cancel() })
			];
			const boxes = () => Promise.all(inSheet.map((each) => each.boundingBox()));
			const withWords = await boxes();
			// The number that the user chose again, so that nothing is said.
			await giveSessions(page, [longAgo(13)]);
			await returnToPage(page);
			await expect(
				dialog.getByText(m.sheet_session({ number: 13 }), { exact: true })
			).toBeVisible();
			expect(await boxes()).toEqual(withWords);
		}
	);
}

test(
	'the bar stays in its place while a text is saved whose session has another number',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await giveSaltRoad(page);
		await giveSessions(page, [longAgo(13)]);
		await page.goto(await addressOf(page, 'find-the-ferryman'));
		const field = page.getByRole('textbox', { name: m.bar_label() });
		await page.getByRole('button', { name: m.session_start({ number: 14 }) }).click();
		await field.fill('He left his cloak.');
		await giveSessions(page, [longAgo(12)]);
		await returnToPage(page);
		await expect(page.getByText(m.bar_next_renumbered({ number: 13 }))).toBeVisible();
		const place = await field.boundingBox();
		// Never answered.
		await answerText(page, () => undefined);

		await page.getByRole('button', { name: m.bar_send() }).click();

		await expect(page.getByText(m.sheet_saving())).toBeVisible();
		expect(await field.boundingBox()).toEqual(place);
	}
);

test.describe('the session sheet on a phone west of Greenwich, in British English', () => {
	// Its date is read as that day on the phone: midnight UTC would be the day before here.
	test.use({ locale: 'en-GB', timezoneId: 'America/New_York' });

	test(
		'the session button opens the session sheet on the latest session, and Esc closes it back to the button',
		{ tag: '@large' },
		async ({ page }) => {
			await giveSaltRoad(page);
			await page.goto('/');
			const button = page.getByRole('button', { name: m.session_name({ number: 3 }) });

			await button.click();

			const sheet = page.getByRole('dialog', { name: m.session_name({ number: 3 }) });
			await expect(sheet).toBeVisible();
			expect(await sheet.evaluate((element) => element.matches(':modal'))).toBe(true);
			// The latest session, 5 December 2026, in the browser's own format.
			await expect(sheet.getByText('Saturday 5 December')).toBeVisible();

			await page.keyboard.press('Escape');

			await expect(sheet).toBeHidden();
			await expect(button).toBeFocused();
		}
	);
});

test(
	'with little height left the session sheet, which has no field, leaves the page behind it in sight',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 334 });
		await giveSaltRoad(page);
		await page.goto('/');
		await page.getByRole('button', { name: m.session_name({ number: 3 }) }).click();
		const sheet = page.getByRole('dialog', { name: m.session_name({ number: 3 }) });

		// At the window's bottom once it has risen, below at least the margin of 4.5rem.
		const edges = async () => {
			const { y, height } = (await sheet.boundingBox()) ?? { y: 0, height: 0 };
			return { bottom: y + height, belowMargin: y >= 72 };
		};
		await expect.poll(edges).toEqual({ bottom: 334, belowMargin: true });
	}
);

test(
	'Start on the session sheet asks once, and starting closes it back to the session button',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSaltRoad(page);
		await answerStart(page, async (route) => {
			const data = latestSession(4);
			await giveSessions(page, [LONG_AGO, data]);
			await route.fulfill({ status: 201, json: { position: 'a-position', data } });
		});
		await page.goto('/');
		await page.getByRole('button', { name: m.session_name({ number: 3 }) }).click();
		const sheet = page.getByRole('dialog', { name: m.session_name({ number: 3 }) });
		await sheet.getByRole('button', { name: m.session_start({ number: 4 }) }).click();

		const question = page.getByRole('dialog', { name: m.session_start_question({ number: 4 }) });
		await expect(question).toBeVisible();
		await expect(question.getByRole('button', { name: m.session_start_cancel() })).toBeFocused();

		await question.getByRole('button', { name: m.session_start({ number: 4 }) }).click();

		await expect(question).toBeHidden();
		// The same button, which names the session just started.
		await expect(page.getByRole('button', { name: m.session_name({ number: 4 }) })).toBeFocused();
	}
);

test(
	"a while after the latest session, the panel's bar asks, and the answer settles the sheet's session line too",
	{ tag: '@large' },
	async ({ page }) => {
		const { quests } = await giveSaltRoad(page);
		await page.goto('/#/find-the-ferryman');
		const panel = page.getByRole('article', { name: 'Find the missing ferryman' });
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		await field.fill('Found his coat by the floodgate.');
		await expect(panel.getByRole('button', { name: m.bar_send() })).toBeDisabled();

		await panel.getByRole('button', { name: m.session_add({ number: 3 }) }).click();

		await expect(field).toBeFocused();
		await expect(field).toHaveAttribute('placeholder', m.bar_placeholder({ number: 3 }));
		await expect(panel.getByRole('button', { name: m.bar_send() })).toBeEnabled();
		await panel.getByRole('button', { name: m.panel_back({ list: quests.name }) }).click();
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await expect(sheet.getByText(m.sheet_session({ number: 3 }))).toBeVisible();
	}
);

test(
	'a while after the latest session, the sheet asks on its session line, and the answer gives the first entry focus',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSaltRoad(page);
		await page.goto('/');
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The hooded stranger');
		const entry = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
		await entry.fill('Waiting at the ferry landing.');
		await expect(sheet.getByRole('button', { name: m.sheet_add(), exact: true })).toBeDisabled();

		await sheet.getByRole('button', { name: m.session_start({ number: 4 }) }).click();

		await expect(entry).toBeFocused();
		await expect(sheet.getByText(m.sheet_session({ number: 4 }))).toBeVisible();
		await expect(sheet.getByRole('button', { name: m.sheet_add(), exact: true })).toBeEnabled();
	}
);

test(
	"Back from a panel opened at its address shows the entity's own list, its row focused",
	{ tag: '@large' },
	async ({ page }) => {
		const { places } = await giveSaltRoad(page);
		await page.goto('/#/brackwater');
		// The row opens on that list at once, with no scroll to watch.
		await expect(page.getByRole('article', { name: 'Brackwater' })).toBeVisible();
		expect(await rowAt(page)).toBe(1);
		await page.getByRole('button', { name: m.panel_back({ list: places.name }) }).click();

		await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
		await expect(page.locator('a[data-entity="brackwater"]')).toBeFocused();
		await expect(page.getByRole('list', { name: places.name })).toBeInViewport();
	}
);

test.describe('from 840 px wide', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test(
		'the list stands beside the chosen entity, its row marked, with no Back',
		{ tag: '@large' },
		async ({ page }) => {
			const { quests } = await giveSaltRoad(page);
			await page.goto('/');
			await expect(page.getByText(m.pane_choose())).toBeVisible();

			await page.getByRole('link', { name: /Find the missing ferryman/ }).click();

			const panel = page.getByRole('article', { name: 'Find the missing ferryman' });
			await expect(panel).toBeFocused();
			await expect(page.getByText(m.pane_choose())).toBeHidden();
			const list = await page.getByRole('list', { name: quests.name }).boundingBox();
			const pane = await panel.boundingBox();
			if (!list || !pane) throw new Error('the list or the panel has no box');
			expect(list.width).toBeLessThanOrEqual(412);
			expect(pane.x).toBeGreaterThanOrEqual(list.x + list.width);
			expect(pane.x + pane.width).toBeLessThanOrEqual(1280);
			await expect(page.locator('a[data-entity="find-the-ferryman"]')).toHaveAttribute(
				'aria-current',
				'page'
			);
			await expect(
				panel.getByRole('button', { name: m.panel_back({ list: quests.name }) })
			).toHaveCount(0);
		}
	);

	test(
		"an entity's list is back in view after Back and at once Forward to its panel",
		{ tag: '@large' },
		async ({ page }) => {
			const { places } = await giveSaltRoad(page);
			await page.goto('/#/find-the-ferryman');
			await expect(page.getByRole('article', { name: 'Find the missing ferryman' })).toBeVisible();
			await page.evaluate(() => {
				location.hash = '#/brackwater';
			});
			await expect(page.getByRole('article', { name: 'Brackwater' })).toBeVisible();
			await expect.poll(() => rowAt(page)).toBe(1);

			// In the page, at the row's first step: from here the row could have arrived by then.
			// On a slow machine Forward can still come late, and this passes also without another
			// scroll; MainScreen.svelte.test.ts checks that one is asked for.
			await page.locator('.row').evaluate(
				(row) =>
					new Promise<void>((left) => {
						row.addEventListener(
							'scroll',
							() => {
								history.forward();
								left();
							},
							{ once: true }
						);
						history.back();
					})
			);

			// It has left, so it stands here only once it came back.
			await expect.poll(() => rowAt(page)).toBe(1);
			await expect(page.getByRole('radio', { name: places.name })).toBeChecked();
			await expect(page.getByRole('article', { name: 'Brackwater' })).toBeVisible();
		}
	);

	test(
		'another row starts its panel afresh, its bar empty',
		{ tag: '@large' },
		async ({ page }) => {
			await giveSaltRoad(page);
			await page.goto('/#/find-the-ferryman');
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await field.fill('Found his coat by the floodgate.');

			await page.getByRole('link', { name: /Learn what the miners heard/ }).click();

			await expect(
				page.getByRole('article', { name: /Learn what the miners heard/ })
			).toBeVisible();
			await expect(field).toHaveValue('');
			await expect(page.locator('a[data-entity="deep-well"]')).toHaveAttribute(
				'aria-current',
				'page'
			);
			await expect(page.locator('a[data-entity="find-the-ferryman"]')).not.toHaveAttribute(
				'aria-current'
			);
		}
	);

	test(
		'narrowed below 840 px the panel covers the list again, with Back, and widened it stands beside it',
		{ tag: '@large' },
		async ({ page }) => {
			const { quests } = await giveSaltRoad(page);
			await page.goto('/');
			await page.getByRole('link', { name: /Find the missing ferryman/ }).click();
			const back = page.getByRole('button', { name: m.panel_back({ list: quests.name }) });

			await page.setViewportSize({ width: 839, height: 800 });
			await expect(back).toBeVisible();
			await expect(page.getByRole('list', { name: quests.name })).toBeHidden();

			await page.setViewportSize({ width: 840, height: 800 });
			await expect(back).toHaveCount(0);
			await expect(page.getByRole('list', { name: quests.name })).toBeVisible();

			await page.setViewportSize({ width: 600, height: 800 });
			await back.click();
			await expect(page.getByRole('article')).toHaveCount(0);
			await expect(page.locator('a[data-entity="find-the-ferryman"]')).toBeFocused();
		}
	);

	test(
		"with the visual viewport halved, as the on-screen keyboard does, the pane's bar stays inside it",
		{ tag: '@large' },
		async ({ page, browserName }) => {
			// Skipped in WebKit, which has no DevTools protocol in Playwright: see CHROMIUM_ONLY.
			test.skip(browserName !== 'chromium', CHROMIUM_ONLY);
			await giveSaltRoad(page);
			await page.goto('/#/find-the-ferryman');
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await field.focus();

			const cdp = await page.context().newCDPSession(page);
			await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
			await page.waitForFunction(() => window.visualViewport?.scale === 2);

			await expect
				.poll(async () => {
					const shown = await againstVisualViewport(field);
					return shown.top >= shown.visibleTop && shown.bottom <= shown.visibleBottom;
				})
				.toBe(true);
		}
	);
});
