// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's setup in a browser: the way there and back with the focus, its addresses, where all
// of it stands, its lists too, correcting the name and the number of the first session, with the
// focus, a reload and what may not move meanwhile, and archiving the campaign, with the focus and a
// double tap. Adding a list: setup-adding-list.spec.ts, correcting one: setup-correcting-list.spec.ts,
// and moving one: setup-moving-list.spec.ts.
// What it says: src/routes/[[campaign]]/setup/setup.svelte.test.ts, correcting-campaign.svelte.test.ts,
// correcting-first-session.svelte.test.ts and archiving-campaign.svelte.test.ts there. What becomes of a typed text and of a save on such a way, and the focus after Bring back: roster.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import {
	addressOf,
	answerCampaignCorrection,
	correctCampaign,
	giveArchived,
	giveLists,
	giveMembers,
	giveSetup,
	listNamed,
	refuseAsChanged,
	returnToPage
} from './campaign.ts';
import { doubleTap } from './double-tap.ts';
import { accessibilityProblems, settled, smallTargets } from './floor.ts';

const EMBER_COAST = { name: 'Ember Coast' };
const setupScreen = (page: Page) => page.getByRole('main', { name: m.campaign_setup() });
const pencil = (page: Page) => page.getByRole('button', { name: m.campaign_edit(), exact: true });
const nameSheet = (page: Page) =>
	page.getByRole('dialog', { name: m.campaign_edit_heading(), exact: true });
const editedName = (page: Page) =>
	nameSheet(page).getByRole('textbox', { name: m.campaign_name() });
const editedNumber = (page: Page) =>
	nameSheet(page).getByRole('textbox', { name: m.campaign_number() });
/** The line under the number, as it shows. */
const lineUnder = (page: Page, line: string) =>
	nameSheet(page).locator('[aria-hidden="true"]').getByText(line, { exact: true });
const inNameSheet = (page: Page, name: string) =>
	nameSheet(page).getByRole('button', { name, exact: true });
const pencilOf = (page: Page, list: string) =>
	page.getByRole('button', { name: m.list_edit({ name: list }), exact: true });
const addButton = (page: Page) => page.getByRole('button', { name: m.list_add(), exact: true });
const archiveButton = (page: Page) =>
	setupScreen(page).getByRole('button', { name: m.campaign_archive(), exact: true });
const question = (page: Page, name = 'Ember Coast') =>
	page.getByRole('dialog', { name: m.campaign_archive_question({ name }), exact: true });
const inQuestion = (page: Page, name: string) =>
	question(page).getByRole('button', { name, exact: true });
/** Opens Ember Coast's setup, and in its sheet types this name. */
async function typeName(page: Page, name: string): Promise<void> {
	await giveSetup(page, { name: 'Ember Coast' });
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await pencil(page).tap();
	await editedName(page).fill(name);
}
/** Has the page send its corrections of Ember Coast to `answer`, and opens its setup. Gives what was sent. */
async function openToArchive(
	page: Page,
	answer: (route: Route) => unknown = (route) => correctCampaign(page, route, EMBER_COAST)
): Promise<unknown[]> {
	const sent: unknown[] = [];
	await answerCampaignCorrection(page, (route) => {
		sent.push(route.request().postDataJSON());
		return answer(route);
	});
	await giveSetup(page, EMBER_COAST);
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(archiveButton(page)).toBeVisible();
	return sent;
}
const listRows = (page: Page) =>
	setupScreen(page)
		.getByRole('list', { name: m.campaign_lists(), exact: true })
		.getByRole('listitem');
const archivedRows = (page: Page) =>
	setupScreen(page).getByRole('list', { name: m.campaign_lists_archived() }).getByRole('listitem');
const goBack = (page: Page) =>
	page.getByRole('button', { name: m.screen_back(), exact: true }).click();
const hashOf = (page: Page) => new URL(page.url()).hash;
const stepsOf = (page: Page) => page.evaluate(() => history.length);

test(
	'the menu leads to Campaign setup, and its Back and the browser lead there and back, with the focus on what shows',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSetup(page, { name: 'Ember Coast' });
		const lists = await addressOf(page);
		const heading = page.getByRole('heading', { level: 1 });
		await page.goto(`/${lists}`);
		await expect(heading).toHaveText('Ember Coast');
		await page.getByRole('button', { name: m.menu() }).click();
		await page.getByRole('link', { name: m.campaign_setup() }).click();
		await expect(setupScreen(page)).toBeFocused();
		expect(hashOf(page)).toBe(`${lists}/setup`);
		await expect(page).toHaveTitle('Campaign setup · Whatshisname');
		const steps = await stepsOf(page);

		await goBack(page);

		await expect(heading).toHaveText('Ember Coast');
		await expect(page.getByRole('main')).toBeFocused();
		expect(hashOf(page)).toBe(lists);
		await page.goForward();
		await expect(setupScreen(page)).toBeFocused();
		await page.goBack();
		await expect(heading).toHaveText('Ember Coast');
		expect(await stepsOf(page)).toBe(steps);
	}
);

test(
	"Back on a setup whose address was typed on the roster shows the campaign's page in its place, also after a reload",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await giveSetup(page);
		const lists = await addressOf(page);
		for (const reloads of [false, true]) {
			await page.goto('about:blank');
			await page.goto(`/${lists}/roster`);
			await expect(page.getByRole('main', { name: m.roster() })).toBeVisible();
			await page.goto(`/${lists}/setup`);
			await expect(setupScreen(page)).toBeFocused();
			if (reloads) await page.reload();
			await expect(setupScreen(page)).toBeFocused();
			const steps = await stepsOf(page);

			await goBack(page);

			await expect(setupScreen(page)).toHaveCount(0);
			expect(hashOf(page)).toBe(lists);
			expect(await stepsOf(page)).toBe(steps);
			await page.goBack();
			await expect(page.getByRole('main', { name: m.roster() })).toBeVisible();
		}
	}
);

test(
	'an address that has setup for a campaign, or names none, says that nothing is there',
	{ tag: '@large' },
	async ({ page }) => {
		for (const address of ['#/setup', '#/setup/setup', '#/setup/roster']) {
			await page.goto('about:blank');
			await page.goto(`/${address}`);

			await expect(page.getByText(m.address_not_there())).toBeVisible();
			await expect(setupScreen(page)).toHaveCount(0);
			expect(hashOf(page)).toBe(address);
		}
	}
);

for (const { where, size, column } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, column: { x: 0, width: 412 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, column: { x: 320, width: 640 } }
])
	test(
		`the name and the lists, each with its pencil, what adds a list, the archived lists and what archives the campaign stand in their column ${where}, one under the other`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveSetup(page, { name: 'Ember Coast' });
			const rumours = { ...listNamed('Rumours', true), archived: true };
			await giveLists(page, [listNamed('Loot', true), listNamed('Places'), rumours]);
			await page.goto(`/${await addressOf(page, 'setup')}`);

			const row = await page.getByText('Ember Coast').locator('../..').boundingBox();
			const bar = await setupScreen(page).locator('header').boundingBox();
			const edit = await pencil(page).boundingBox();

			if (!row || !bar || !edit) throw new Error('the bar, the row or the pencil has no box');
			expect(row).toEqual({ ...column, y: bar.y + bar.height, height: 60 });
			expect([bar.width, bar.height]).toEqual([size.width, 64]);
			const end = column.x + column.width - 4;
			expect(edit).toEqual({ x: end - 44, y: row.y + 8, width: 44, height: 44 });

			const about = await setupScreen(page).getByText(m.campaign_archive_line()).boundingBox();
			const archive = await archiveButton(page).boundingBox();
			if (!about || !archive) throw new Error('the line or the button to archive has no box');
			expect([about.x, about.width]).toEqual([column.x + 16, column.width - 32]);

			const [withCheckbox, without] = [listRows(page).first(), listRows(page).last()];
			const heading = setupScreen(page).getByRole('heading', {
				name: m.campaign_lists(),
				exact: true
			});
			// 20 px above its words and 4 below, and 60 a list.
			let y = row.y + row.height;
			for (const [part, height] of [
				[heading, 44],
				[withCheckbox, 60],
				[without, 60]
			] as const) {
				expect(await part.boundingBox()).toEqual({ ...column, y, height });
				y += height;
			}
			expect(await pencilOf(page, 'Loot').boundingBox()).toEqual({ ...edit, y: y - 112 });
			expect(await pencilOf(page, 'Places').boundingBox()).toEqual({ ...edit, y: y - 52 });
			const add = await addButton(page).boundingBox();
			if (!add) throw new Error('the button that adds a list has no box');
			expect([add.x, add.y, add.height]).toEqual([column.x + 16, y + 12, 44]);
			y = add.y + add.height;
			const archivedHeading = setupScreen(page).getByRole('heading', {
				name: m.campaign_lists_archived()
			});
			expect(await archivedHeading.boundingBox()).toEqual({ ...column, y, height: 44 });
			expect(await archivedRows(page).boundingBox()).toEqual({ ...column, y: y + 44, height: 60 });
			const name = m.list_bring_back_name({ name: 'Rumours' });
			const back = await archivedRows(page).getByRole('button', { name }).boundingBox();
			if (!back) throw new Error('the button that brings a list back has no box');
			expect([back.x + back.width, back.y, back.height]).toEqual([end, y + 52, 44]);
			const colourOf = (words: Locator) =>
				words.evaluate((element) => getComputedStyle(element).color);
			const quiet = await colourOf(archivedHeading);
			expect(await colourOf(archivedRows(page).getByText('Rumours'))).toBe(quiet);
			expect(await colourOf(without.getByText('Places'))).not.toBe(quiet);
			// The line across, with its room.
			expect(about.y).toBe(y + 104 + 33);
			expect(archive.x).toBe(about.x);
			expect(archive.y).toBeGreaterThan(about.y + about.height);
			expect(archive.height).toBe(44);
		}
	);

test(
	'the pencil corrects the name, and has the focus after it, and Back leads to the new name',
	{ tag: '@large' },
	async ({ page }) => {
		await answerCampaignCorrection(page, (route) => correctCampaign(page, route));
		await giveSetup(page, { name: 'Ember Coast' });
		await page.goto(`/${await addressOf(page, 'setup')}`);
		// By a tap, which gives a button no focus in every browser.
		await pencil(page).tap();
		await expect(editedName(page)).toBeFocused();
		await expect(editedName(page)).toHaveValue('Ember Coast');
		await editedName(page).fill('Ember Shore');
		await inNameSheet(page, m.correct_save()).tap();

		await expect(nameSheet(page)).toHaveCount(0);
		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
		await goBack(page);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ember Shore');
	}
);

test(
	'the number of the first session is corrected in the same sheet, and the top bar follows',
	{ tag: '@large' },
	async ({ page }) => {
		const setup = { name: 'Ember Coast', sessions: 13 };
		await answerCampaignCorrection(page, (route) => correctCampaign(page, route, setup));
		await giveSetup(page, setup);
		await page.goto(`/${await addressOf(page, 'setup')}`);
		await pencil(page).tap();
		await expect(editedNumber(page)).toHaveValue('1');
		await editedNumber(page).fill('0');
		const moves = m.campaign_number_moves({ before: 1, beforeLast: 13, first: 0, last: 12 });
		await expect(lineUnder(page, moves)).toBeVisible();
		await expect(editedNumber(page)).toHaveAccessibleDescription(moves);

		await inNameSheet(page, m.correct_save()).tap();

		await expect(nameSheet(page)).toHaveCount(0);
		await expect(
			setupScreen(page).getByText(m.campaign_first_session({ number: 0 }))
		).toBeVisible();
		await expect(pencil(page)).toBeFocused();
		await goBack(page);
		await expect(page.getByRole('button', { name: m.session_name({ number: 12 }) })).toBeVisible();
	}
);

const NARROW = { width: 320, height: 640 };
for (const { how, size, fontSize, sessions } of [
	{ how: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%', sessions: 13 },
	...[0, 1, 13].map((each) => ({
		how: 'on a narrow phone with large text',
		size: NARROW,
		fontSize: '200%',
		sessions: each
	}))
])
	test(
		`nothing moves while a number is typed ${how}, with ${String(sessions)} sessions so far, nor once someone else changed it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveSetup(page, { sessions });
			await page.goto(`/${await addressOf(page, 'setup')}`);
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			await pencil(page).tap();
			await editedNumber(page).fill('0');
			const parts = [
				editedName(page),
				editedNumber(page),
				inNameSheet(page, m.sheet_cancel()),
				inNameSheet(page, m.correct_save())
			];
			const boxes = async () => {
				await settled(page);
				return Promise.all(parts.map((each) => each.boundingBox()));
			};
			const before = await boxes();
			const [name, number] = before;
			expect([number?.x, number?.width]).toEqual([name?.x, name?.width]);

			for (const typed of ['1', '', '05', '444444', '1000000', '1000001', '0']) {
				await editedNumber(page).fill(typed);
				expect(await boxes(), `with “${typed}” typed`).toEqual(before);
			}
			await editedNumber(page).fill('1');
			await giveSetup(page, { sessions, first_session_number: 4 });
			await returnToPage(page);
			await expect(
				nameSheet(page).locator('p[aria-hidden]').getByText(m.campaign_number_meanwhile())
			).toBeVisible();
			expect(await boxes()).toEqual(before);
			const wider = await nameSheet(page).evaluate(
				(sheet) => sheet.scrollWidth - sheet.clientWidth
			);
			expect(wider).toBe(0);
		}
	);

for (const { how, size, fontSize } of [
	{ how: 'above a phone’s keyboard', size: { width: 411, height: 334 }, fontSize: '100%' },
	{ how: 'on a narrow phone with large text', size: NARROW, fontSize: '200%' }
])
	test(
		`the number that is typed in stands clear of its label and of the buttons ${how}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveSetup(page, { sessions: 13 });
			await page.goto(`/${await addressOf(page, 'setup')}`);
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });
			await pencil(page).tap();

			// Focus is what a tap gives a field, and what scrolls it into sight.
			await editedNumber(page).focus();
			await settled(page);

			const field = await editedNumber(page).boundingBox();
			const label = await nameSheet(page).getByText(m.campaign_number()).boundingBox();
			const cancel = await inNameSheet(page, m.sheet_cancel()).boundingBox();
			if (!field || !label || !cancel) throw new Error('the field, its label or Cancel has no box');
			const { above, below } = await editedNumber(page).evaluate((input) => {
				const { paddingTop, paddingBottom } = getComputedStyle(input);
				return { above: parseFloat(paddingTop), below: parseFloat(paddingBottom) };
			});
			expect(label.y + label.height).toBeLessThanOrEqual(field.y + above + 1);
			expect(field.height - above - below).toBeGreaterThan(20);
			expect(field.y).toBeGreaterThanOrEqual(0);
			expect(field.y + field.height).toBeLessThanOrEqual(cancel.y);
		}
	);

test(
	'above a phone’s keyboard the line under the number is in sight as it is typed',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 334 });
		await giveSetup(page, { sessions: 13 });
		await page.goto(`/${await addressOf(page, 'setup')}`);
		await pencil(page).tap();
		await editedNumber(page).tap();

		await editedNumber(page).fill('0');

		const moves = m.campaign_number_moves({ before: 1, beforeLast: 13, first: 0, last: 12 });
		const line = await lineUnder(page, moves).boundingBox();
		const save = await inNameSheet(page, m.correct_save()).boundingBox();
		if (!line || !save) throw new Error('the line or Save has no box');
		expect(line.y + line.height).toBeLessThanOrEqual(save.y);
	}
);

test(
	'a name that was not saved is typed still after a reload, and Retry saves it',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await answerCampaignCorrection(page, (route) =>
			++tries === 1 ? route.abort('connectionreset') : correctCampaign(page, route)
		);
		await typeName(page, 'Ember Shore');
		await inNameSheet(page, m.correct_save()).click();
		await expect(nameSheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(setupScreen(page)).toBeVisible();
		await expect(nameSheet(page)).toHaveCount(0);
		await pencil(page).click();
		await expect(editedName(page)).toHaveValue('Ember Shore');
		await inNameSheet(page, m.sheet_retry()).click();

		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
		expect(tries).toBe(2);
	}
);

test(
	'a name that someone else changed shows in both versions over the sheet, with the focus on the pencil after the choice',
	{ tag: '@large' },
	async ({ page }) => {
		let tries = 0;
		await answerCampaignCorrection(page, (route) =>
			++tries === 1 ? refuseAsChanged(route, { name: 'Ember Isles' }) : correctCampaign(page, route)
		);
		await typeName(page, 'Ember Shore');
		await inNameSheet(page, m.correct_save()).click();
		const both = page.getByRole('dialog', { name: m.versions_name_heading() });
		await expect(both.getByRole('group', { name: m.versions_now() })).toContainText('Ember Isles');
		await expect(both.getByRole('group', { name: m.both_yours() })).toContainText('Ember Shore');

		await both.getByRole('button', { name: m.versions_save() }).tap();

		await expect(both).toHaveCount(0);
		await expect(nameSheet(page)).toHaveCount(0);
		await expect(setupScreen(page).getByText('Ember Shore')).toBeVisible();
		await expect(pencil(page)).toBeFocused();
	}
);

test(
	'a campaign that is archived while its name is corrected leaves it to read, and the focus then goes to the setup',
	{ tag: '@large' },
	async ({ page }) => {
		await typeName(page, 'Ember Shore');
		await giveArchived(page);

		await returnToPage(page);

		await expect(nameSheet(page).getByRole('alert')).toContainText(m.not_saved_archived());
		await expect(editedName(page)).toHaveValue('Ember Shore');
		await page.keyboard.press('Escape');
		await expect(nameSheet(page)).toHaveCount(0);
		await expect(pencil(page)).toHaveCount(0);
		await expect(setupScreen(page)).toBeFocused();
	}
);

for (const archived of [false, true])
	test(
		`long names of the campaign and of lists break on a narrow phone with large text, and all of ${archived ? 'an archived' : 'a'} campaign’s setup can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 640 });
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);
			await giveSetup(page, { name, archived });
			await giveLists(page, [
				listNamed(name, true),
				...['Quests', 'Places', 'Loot', 'Ships', 'Songs', 'Debts'].map((each) => listNamed(each)),
				{ ...listNamed(name.slice(0, 70)), archived: true }
			]);
			await page.goto(`/${await addressOf(page, 'setup')}`);
			await page.addStyleTag({ content: ':root { font-size: 200%; }' });

			const number = page.getByText(m.campaign_first_session({ number: 1 }));
			await number.scrollIntoViewIfNeeded();

			await expect(number).toBeInViewport({ ratio: 1 });
			const checkbox = setupScreen(page).getByText(m.list_with_checkbox());
			await checkbox.scrollIntoViewIfNeeded();
			await expect(checkbox).toBeInViewport({ ratio: 1 });
			await listRows(page).last().scrollIntoViewIfNeeded();
			await expect(listRows(page).last()).toBeInViewport({ ratio: 1 });
			await archivedRows(page).scrollIntoViewIfNeeded();
			await expect(archivedRows(page)).toBeInViewport({ ratio: 1 });
			await expect(pencil(page)).toHaveCount(archived ? 0 : 1);
			if (!archived) {
				await pencil(page).scrollIntoViewIfNeeded();
				await expect(pencil(page)).toBeInViewport({ ratio: 1 });
				await pencilOf(page, name).scrollIntoViewIfNeeded();
				await expect(pencilOf(page, name)).toBeInViewport({ ratio: 1 });
				await addButton(page).scrollIntoViewIfNeeded();
				await expect(addButton(page)).toBeInViewport({ ratio: 1 });
				await archiveButton(page).scrollIntoViewIfNeeded();
				await expect(archiveButton(page)).toBeInViewport({ ratio: 1 });
				const words = await archiveButton(page).evaluate((button) => {
					const range = document.createRange();
					range.selectNodeContents(button);
					const [text, box] = [range.getBoundingClientRect(), button.getBoundingClientRect()];
					return [text.top - box.top, box.bottom - text.bottom, text.left - box.left];
				});
				expect(Math.min(...words), 'its words stay inside it').toBeGreaterThanOrEqual(0);
			}
			await expect(archiveButton(page)).toHaveCount(archived ? 0 : 1);
			await expect(addButton(page)).toHaveCount(archived ? 0 : 1);
			const wider = await setupScreen(page).evaluate((main) => main.scrollWidth - main.clientWidth);
			expect(wider).toBe(0);
			expect(await smallTargets(page), 'touch targets').toEqual([]);
			expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);
		}
	);

test(
	'the campaign is archived and brought back on its setup, with the focus on what is there after each',
	{ tag: '@large' },
	async ({ page }) => {
		const sent = await openToArchive(page);
		// By taps, which give a button no focus in every browser.
		await archiveButton(page).tap();
		await expect(inQuestion(page, m.sheet_cancel())).toBeFocused();
		await inQuestion(page, m.sheet_cancel()).tap();
		await expect(question(page)).toHaveCount(0);
		await expect(archiveButton(page)).toBeFocused();
		expect(sent).toEqual([]);

		await archiveButton(page).tap();
		await inQuestion(page, m.campaign_archive_confirm()).tap();

		await expect(question(page)).toHaveCount(0);
		await expect(setupScreen(page).getByText(m.campaign_archived())).toBeVisible();
		await expect(setupScreen(page)).toBeFocused();
		await expect(archiveButton(page)).toHaveCount(0);
		await expect(pencil(page)).toHaveCount(0);
		await setupScreen(page).getByRole('button', { name: m.campaign_bring_back() }).tap();
		await expect(archiveButton(page)).toBeVisible();
		await expect(setupScreen(page)).toBeFocused();
		expect(sent).toMatchObject([{ archived: true }, { archived: false }]);
	}
);

for (const { where, size, fontSize } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, fontSize: '100%' },
	{ where: 'on a narrow phone with large text', size: NARROW, fontSize: '200%' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, fontSize: '100%' }
])
	test(
		`a double tap ${where} on the button to archive only asks, and one on Archive archives once`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const held = Promise.withResolvers<undefined>();
			const sent = await openToArchive(page, async (route) => {
				await held.promise;
				await correctCampaign(page, route, EMBER_COAST);
			});
			await page.addStyleTag({ content: `:root { font-size: ${fontSize}; }` });

			await doubleTap(page, archiveButton(page), new RegExp(`^(?!${m.campaign_archive()}$)`));
			await expect(question(page)).toBeVisible();
			await settled(page);
			await expect(question(page)).toBeVisible();
			expect(sent).toEqual([]);

			const archive = inQuestion(page, m.campaign_archive_confirm());
			await doubleTap(page, archive, new RegExp(`^${m.campaign_archive_confirm()}$`));
			await expect(question(page).getByText(m.sheet_saving())).toBeVisible();
			held.resolve(undefined);
			await expect(question(page)).toHaveCount(0);
			await expect(setupScreen(page).getByText(m.campaign_archived())).toBeVisible();
			expect(sent).toHaveLength(1);
		}
	);

test(
	'on a narrow phone with large text the question shows whatever has the focus, and why it failed',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		await openToArchive(page, (route) => route.abort('connectionreset'));
		await page.addStyleTag({ content: ':root { font-size: 200%; }' });
		await archiveButton(page).tap();
		const cancel = inQuestion(page, m.sheet_cancel());
		const archive = inQuestion(page, m.campaign_archive_confirm());
		await settled(page);
		await expect(cancel).toBeFocused();
		await expect(cancel).toBeInViewport({ ratio: 1 });

		await page.keyboard.press('Tab');
		await expect(archive).toBeFocused();
		await expect(archive).toBeInViewport({ ratio: 1 });
		const wider = await question(page).evaluate((sheet) => sheet.scrollWidth - sheet.clientWidth);
		expect(wider).toBe(0);

		await page.keyboard.press('Enter');
		const why = question(page).getByRole('alert');
		await expect(why).toHaveText(m.server_unreachable());
		await expect(why).toBeInViewport({ ratio: 1 });
		await expect(archive).toBeFocused();
		await archive.press('Shift+Tab');
		await expect(cancel).toBeFocused();
		await expect(cancel).toBeInViewport({ ratio: 1 });
	}
);
