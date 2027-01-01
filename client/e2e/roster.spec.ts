// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's roster in a browser: the way there and back, with the focus and what is typed,
// adding a member, with a user, a username to wait for or neither, correcting one's name, linking a user and unlinking one,
// having one wait for a username, archiving one and archiving yourself, and where all of it stands. When it shows, and what it says:
// src/routes/[[campaign]]/roster/roster.svelte.test.ts, and adding-member.svelte.test.ts,
// adding-member-with-user.svelte.test.ts, adding-member-who-waits.svelte.test.ts,
// correcting-member.svelte.test.ts, linking-user.svelte.test.ts, unlinking-user.svelte.test.ts,
// waiting-for-username.svelte.test.ts,
// archiving-member.svelte.test.ts and archiving-yourself.svelte.test.ts there.

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import {
	addMember,
	addressOf,
	answerCampaignCorrection,
	answerMember,
	answerMemberCorrection,
	answerText,
	bringBack,
	correctMember,
	giveArchived,
	giveEntities,
	giveLowTide,
	giveMembers,
	giveNoCampaign,
	giveSessions,
	giveUsers,
	latestSession,
	putOut,
	putYourselfOut,
	refuseAsChanged,
	refuseToKeep,
	returnToPage,
	servedCampaign
} from './campaign.ts';

const roster = (page: Page) => page.getByRole('main', { name: m.roster() });
const mill = (page: Page) => page.getByRole('article', { name: 'The Old Mill' });
const field = (page: Page) => mill(page).getByRole('textbox', { name: m.bar_label() });
const hashOf = (page: Page) => new URL(page.url()).hash;

/** Goes to the roster by the menu of the campaign's page. */
async function chooseRoster(page: Page): Promise<void> {
	await page.getByRole('button', { name: m.menu() }).click();
	await page.getByRole('link', { name: m.roster() }).click();
	await expect(roster(page)).toBeFocused();
}

/** Gives the campaign the Old Mill, in session 3, and opens it. */
async function openOldMill(page: Page) {
	const [list] = (await servedCampaign(page.request)).lists;
	const entity = {
		id: 'old-mill',
		list_id: list.id,
		title: 'The Old Mill',
		summary: '',
		latest_session_number: null
	};
	await giveEntities(page, [entity]);
	await giveSessions(page, [latestSession(3)]);
	await page.goto(`/${await addressOf(page, 'old-mill')}`);
	await expect(field(page)).toBeVisible();
	return entity;
}

test(
	'the menu leads to the roster, and its Back and the browser lead there and back, with the focus on what shows',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const lists = await addressOf(page);
		const { name } = await servedCampaign(page.request);
		await page.goto(`/${lists}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await chooseRoster(page);
		expect(hashOf(page)).toBe(`${lists}/roster`);
		await expect(page).toHaveTitle('Roster · Whatshisname');
		const steps = await page.evaluate(() => history.length);

		await roster(page).getByRole('button', { name: m.screen_back(), exact: true }).click();

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect(page.getByRole('main')).toBeFocused();
		expect(hashOf(page)).toBe(lists);
		await page.goForward();
		await expect(roster(page)).toBeFocused();
		await page.goBack();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		await expect(page.getByRole('main')).toBeFocused();
		expect(await page.evaluate(() => history.length)).toBe(steps);
	}
);

test(
	"Back on the roster that the notebook opened on shows the campaign's page, in the roster's place in the history",
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await expect(roster(page)).toBeFocused();
		const steps = await page.evaluate(() => history.length);

		await page.getByRole('button', { name: m.screen_back(), exact: true }).click();

		await expect(roster(page)).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
		expect(hashOf(page)).toBe(await addressOf(page));
		expect(await page.evaluate(() => history.length)).toBe(steps);
	}
);

test.describe('beside the list', () => {
	// Where the menu can be reached while a panel is open.
	test.use({ viewport: { width: 1280, height: 800 } });

	test(
		'a text that is typed is there after a look at the roster, in a browser that keeps nothing',
		{ tag: '@large' },
		async ({ page }) => {
			await refuseToKeep(page);
			await openOldMill(page);
			await field(page).fill('The wheel turned.');

			await chooseRoster(page);
			await page.getByRole('button', { name: m.screen_back(), exact: true }).click();

			await expect(mill(page)).toBeFocused();
			await expect(field(page)).toHaveValue('The wheel turned.');
		}
	);

	for (const { where, keepsNothing } of [
		{ where: 'in a browser that keeps it', keepsNothing: false },
		{ where: 'in one that keeps nothing', keepsNothing: true }
	])
		test(
			`a text whose save ends during a look at the roster is in the journal after it, ${where}`,
			{ tag: '@large' },
			async ({ page }) => {
				if (keepsNothing) await refuseToKeep(page);
				const entity = await openOldMill(page);
				const sent = Promise.withResolvers<Route>();
				await answerText(page, (route) => {
					sent.resolve(route);
				});
				await field(page).fill('The wheel turned.');
				await page.getByRole('button', { name: m.bar_send() }).click();
				const route = await sent.promise;
				await chooseRoster(page);

				const data = {
					...entity,
					latest_session_number: 3,
					journal: [entry(3, 'The wheel turned.')]
				};
				await page.route('**/api/campaigns/*/entities/old-mill', (read) =>
					read.fulfill({ json: { position: 'a-position', data } })
				);
				const read = page.waitForResponse('**/api/campaigns/*/members');
				await route.fulfill({
					json: { position: 'a-position', data, session: latestSession(3), session_started: false }
				});
				await read;
				await expect(roster(page)).toBeFocused();
				await page.goBack();

				await expect(mill(page).getByText('The wheel turned.')).toBeVisible();
				await expect(field(page)).toHaveValue('');
			}
		);
});

test(
	'someone who is put out while they look at the roster sees it no more, and has the focus on what they read',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await expect(page.getByText('Sanne')).toBeVisible();
		await putOut(page);

		await returnToPage(page);

		await expect(page.getByRole('region', { name: m.in_no_campaign() })).toBeVisible();
		await expect(page.getByText('Sanne')).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
	}
);

test(
	"the address of another campaign's roster shows no members, and says that nothing is there",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		for (const address of ['#/ember-coast/roster', '#/roster']) {
			await page.goto('about:blank');
			await page.goto(`/${address}`);

			await expect(page.getByText(m.address_not_there())).toBeVisible();
			await expect(roster(page)).toHaveCount(0);
			await expect(page.getByText('Sanne')).toHaveCount(0);
			expect(hashOf(page)).toBe(address);
		}
	}
);

test(
	"Bring back on an archived campaign's roster gives its focus to the roster, which says that the campaign is in use",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await giveArchived(page);
		await answerCampaignCorrection(page, (route) => bringBack(page, route));
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await expect(page.getByText(m.campaign_archived())).toBeVisible();
		await page.getByRole('button', { name: m.campaign_bring_back() }).focus();

		await page.keyboard.press('Enter');

		await expect(page.getByText(m.campaign_brought_back())).toBeVisible();
		await expect(page.getByText(m.campaign_archived())).toHaveCount(0);
		await expect(roster(page)).toBeFocused();
		await expect(page.getByText('Sanne')).toBeVisible();
	}
);

const addButton = (page: Page) => page.getByRole('button', { name: m.member_add() });
const memberSheet = (page: Page) => page.getByRole('dialog', { name: m.member_add() });
const nameField = (page: Page) => memberSheet(page).getByRole('textbox', { name: m.member_name() });
/** Chooses the button with this name in the sheet that adds a member. */
const choose = (page: Page, name: string) =>
	memberSheet(page).getByRole('button', { name, exact: true }).click();

/** Where something on the screen starts and ends, from the top. */
async function edges(shown: Locator): Promise<{ top: number; bottom: number }> {
	await expect(shown).toBeVisible();
	const box = await shown.boundingBox();
	if (!box) throw new Error('it has no box');
	return { top: box.y, bottom: box.y + box.height };
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a member who is added ${where} is on the roster, which says so politely, with the focus back on the button`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveMembers(page);
			await answerMember(page, (route) => addMember(page, route));
			await page.goto(`/${await addressOf(page, 'roster')}`);
			const [last, button, archived] = [
				await edges(page.getByText('Sanne')),
				await edges(addButton(page)),
				await edges(page.getByText(m.roster_archived()))
			];
			expect(button.bottom - button.top).toBeCloseTo(44, 0);
			expect(button.top).toBeGreaterThan(last.bottom);
			expect(button.bottom).toBeLessThanOrEqual(archived.top);

			// By a tap, which gives a button no focus in every browser.
			await addButton(page).tap();
			await expect(nameField(page)).toBeFocused();
			await page.keyboard.type('Noor');
			await choose(page, m.sheet_add());

			await expect(memberSheet(page)).toHaveCount(0);
			await expect(page.getByRole('listitem').filter({ hasText: 'Noor' })).toBeVisible();
			await expect(addButton(page)).toBeFocused();
			const live = page.locator('[aria-live="polite"]').filter({ hasText: 'Noor' });
			await expect(live).toHaveText(m.member_added({ name: 'Noor' }));
		}
	);

test(
	'a member whose save failed is typed still after a reload, and Retry sends the same request',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const sent: unknown[] = [];
		await answerMember(page, (route) => {
			sent.push(route.request().postDataJSON());
			return sent.length === 1 ? route.abort('connectionreset') : addMember(page, route);
		});
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await addButton(page).click();
		await nameField(page).fill('Noor');
		await choose(page, m.sheet_add());
		await expect(memberSheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(roster(page)).toBeVisible();
		await expect(memberSheet(page)).toHaveCount(0);
		await addButton(page).click();
		await expect(nameField(page)).toHaveValue('Noor');
		await choose(page, m.sheet_retry());

		await expect(page.getByRole('listitem').filter({ hasText: 'Noor' })).toBeVisible();
		expect(sent).toHaveLength(2);
		expect(sent[1]).toEqual(sent[0]);
	}
);

for (const { what, name } of [
	{ what: 'takes the sheet with nothing typed', name: '' },
	{ what: 'leaves a typed name until the sheet closes', name: 'Noor' }
])
	test(
		`a campaign that is archived meanwhile ${what}, and the focus then goes to the roster`,
		{ tag: '@large' },
		async ({ page }) => {
			await giveMembers(page);
			await page.goto(`/${await addressOf(page, 'roster')}`);
			await addButton(page).click();
			await nameField(page).fill(name);
			await giveArchived(page);

			await returnToPage(page);

			if (name) {
				await expect(memberSheet(page).getByRole('alert')).toContainText(m.not_saved_archived());
				await expect(nameField(page)).toBeFocused();
				await page.keyboard.press('Escape');
			}
			await expect(memberSheet(page)).toHaveCount(0);
			await expect(addButton(page)).toHaveCount(0);
			await expect(roster(page)).toBeFocused();
		}
	);

const pencil = (page: Page, name: string) =>
	page.getByRole('button', { name: m.member_edit({ name }), exact: true });
const editSheet = (page: Page) => page.getByRole('dialog', { name: m.member_edit_heading() });
const editedName = (page: Page) =>
	editSheet(page).getByRole('textbox', { name: m.member_name(), exact: true });
const inEditSheet = (page: Page, name: string) =>
	editSheet(page).getByRole('button', { name, exact: true });

for (const { where, size, end } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, end: 412 },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, end: 960 }
])
	test(
		`the pencil at the end of a row ${where} corrects that member's name, and has the focus after it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveMembers(page);
			await answerMemberCorrection(page, (route) => correctMember(page, route));
			await page.goto(`/${await addressOf(page, 'roster')}`);
			const row = page.getByRole('listitem').filter({ hasText: 'Joost' });
			const [box, around] = [await pencil(page, 'Joost').boundingBox(), await row.boundingBox()];
			if (!box || !around) throw new Error('the pencil or its row has no box');
			// Beside a scroll bar, in a browser that gives one a place of its own.
			const within = await roster(page).evaluate((main) => main.clientWidth);
			expect([box.width, box.height]).toEqual([44, 44]);
			expect(box.x + box.width).toBeCloseTo(end - 4 - (size.width - within) / 2, 0);
			expect(around.height).toBeCloseTo(60, 0);
			expect(box.y + box.height / 2).toBeCloseTo(around.y + around.height / 2, 0);

			// By a tap, which gives a button no focus in every browser.
			await pencil(page, 'Joost').click();
			await expect(editedName(page)).toBeFocused();
			await expect(editedName(page)).toHaveValue('Joost');
			await editedName(page).fill('Joost Hartman');
			await inEditSheet(page, m.correct_save()).click();

			await expect(editSheet(page)).toHaveCount(0);
			await expect(page.getByRole('listitem').filter({ hasText: 'Joost Hartman' })).toBeVisible();
			await expect(pencil(page, 'Joost Hartman')).toBeFocused();
		}
	);

test(
	"a member's name that was not saved is typed still after a reload, and Retry saves it",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		let tries = 0;
		await answerMemberCorrection(page, (route) =>
			++tries === 1 ? route.abort('connectionreset') : correctMember(page, route)
		);
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await pencil(page, 'Joost').click();
		await editedName(page).fill('Joost Hartman');
		await inEditSheet(page, m.correct_save()).click();
		await expect(editSheet(page).getByRole('alert')).toContainText(m.server_unreachable());

		await page.reload();
		await expect(roster(page)).toBeVisible();
		await expect(editSheet(page)).toHaveCount(0);
		await pencil(page, 'Joost').click();
		await expect(editedName(page)).toHaveValue('Joost Hartman');
		await inEditSheet(page, m.sheet_retry()).click();

		await expect(pencil(page, 'Joost Hartman')).toBeFocused();
		expect(tries).toBe(2);
	}
);

test(
	'a name that someone else changed shows in both versions over the sheet, with the focus on the pencil after the choice',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const refused = 'a-position';
		await answerMemberCorrection(page, (route) => {
			const { based_on } = route.request().postDataJSON() as { based_on: string };
			return based_on === refused
				? refuseAsChanged(route, { name: 'Joost van Dam' })
				: correctMember(page, route);
		});
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await pencil(page, 'Joost').click();
		await editedName(page).fill('Joost Hartman');
		await inEditSheet(page, m.correct_save()).click();
		const both = page.getByRole('dialog', { name: m.versions_name_heading() });
		await expect(both.getByRole('group', { name: m.versions_now() })).toContainText(
			'Joost van Dam'
		);
		await expect(both.getByRole('group', { name: m.both_yours() })).toContainText('Joost Hartman');
		await page.keyboard.press('Escape');
		await expect(both).toHaveCount(0);
		await expect(editSheet(page).getByRole('alert')).toContainText(m.correct_choose());

		await inEditSheet(page, m.correct_save()).click();
		await both.getByRole('button', { name: m.versions_save() }).click();

		await expect(both).toHaveCount(0);
		await expect(editSheet(page)).toHaveCount(0);
		await expect(pencil(page, 'Joost Hartman')).toBeFocused();
	}
);

test(
	'a campaign that is archived while a name is corrected leaves it to read, and the focus then goes to the roster',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await page.goto(`/${await addressOf(page, 'roster')}`);
		await pencil(page, 'Joost').click();
		await editedName(page).fill('Joost Hartman');
		await giveArchived(page);

		await returnToPage(page);

		await expect(editSheet(page).getByRole('alert')).toContainText(m.not_saved_archived());
		await expect(editedName(page)).toHaveValue('Joost Hartman');
		await page.keyboard.press('Escape');
		await expect(editSheet(page)).toHaveCount(0);
		await expect(pencil(page, 'Joost')).toHaveCount(0);
		await expect(roster(page)).toBeFocused();
	}
);

const chooseButton = (page: Page) => inEditSheet(page, m.member_choose_user_name());
const picker = (page: Page, name = 'Sanne') =>
	page.getByRole('dialog', { name: m.users_heading({ name }) });
const search = (page: Page, name = 'Sanne') =>
	picker(page, name).getByRole('textbox', { name: m.users_typed() });
const userButton = (page: Page, name: string, member = 'Sanne') =>
	picker(page, member).getByRole('button', { name: new RegExp(`^${name}`) });

/** So many users more to choose from. */
const guestsOf = (length: number) =>
	Array.from({ length }, (_, at) => ({
		id: `user-guest-${String(at)}`,
		name: `Guest ${String(at)}`,
		preferred_username: `guest.${String(at)}`
	}));

/** In a low window: opens the picker by a key, since Choose can lie where Sanne's pencil was, and a tap there would be the second of a double tap. */
const openPickerInLowWindow = (page: Page) => chooseButton(page).press('Enter');

/** Has the roster of `giveMembers` on the screen, with the users to link, of whom `guests` have no member, and Sanne's sheet open. */
async function openSheetOfSanne(page: Page, guests = 0): Promise<void> {
	await giveMembers(page);
	await giveUsers(page, guestsOf(guests));
	await page.goto(`/${await addressOf(page, 'roster')}`);
	await pencil(page, 'Sanne').tap();
	await expect(editedName(page)).toBeFocused();
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a tap on a user ${where} links them to the member, leaves a typed name, and has the focus where the user goes on`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await answerMemberCorrection(page, (route) => correctMember(page, route));
			await openSheetOfSanne(page);
			await editedName(page).fill('Sanne V.');
			const box = await chooseButton(page).boundingBox();
			expect(box?.height).toBeCloseTo(44, 0);

			// By taps, which give a button no focus in every browser.
			await chooseButton(page).tap();
			await expect(search(page)).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(picker(page)).toHaveCount(0);
			await expect(chooseButton(page)).toBeFocused();
			await chooseButton(page).tap();
			await search(page).fill('vos');
			await userButton(page, 'Sanne Vos').tap();

			await expect(picker(page)).toHaveCount(0);
			await expect(editedName(page)).toBeFocused();
			await expect(editedName(page)).toHaveValue('Sanne V.');
			await expect(chooseButton(page)).toHaveCount(0);
			const line = editSheet(page).getByRole('region', { name: m.member_user() });
			await expect(line).toContainText('Sanne Vos');
			await expect(line).toContainText('sanne');
			await expect(editedName(page)).toHaveAccessibleDescription(
				m.member_linked({ name: 'Sanne', user: 'Sanne Vos' })
			);

			await page.reload();
			await expect(
				page.getByRole('listitem').filter({ hasText: 'Sanne' }).getByText(m.member_no_user())
			).toHaveCount(0);
			await pencil(page, 'Sanne').tap();
			await expect(line).toContainText('Sanne Vos');
			await expect(editedName(page)).toHaveValue('Sanne V.');
		}
	);

test(
	'the keyboard passes the users who have a member by in the picker',
	{ tag: '@large' },
	async ({ page }) => {
		await openSheetOfSanne(page);
		await chooseButton(page).press('Enter');
		await expect(picker(page).getByRole('listitem')).toHaveCount(5);

		const passed: string[] = [];
		for (let time = 0; time < 3; time += 1) {
			await page.keyboard.press('Tab');
			passed.push(await page.evaluate(() => document.activeElement?.textContent.trim() ?? ''));
		}

		expect(passed[0]).toBe('noor.el.amrani');
		expect(passed[1]).toContain('Sanne Vos');
		expect(passed[2]).toBe(m.sheet_cancel());
	}
);

/** What lies at a place on the screen: the words of a button, or else the kind of element, which is a dialog for its scrim. */
const at = (page: Page, x: number, y: number) =>
	page.evaluate(
		([across, down]) => {
			const element = document.elementFromPoint(across, down);
			return (element?.closest('button')?.textContent ?? element?.tagName ?? '').trim();
		},
		[x, y] as const
	);

/** Taps this twice, in a page whose clock is installed, the second time once `under` lies there instead. */
async function doubleTap(page: Page, target: Locator, under: RegExp): Promise<void> {
	await target.tap({ trial: true });
	const box = await target.boundingBox();
	if (!box) throw new Error('there is nothing to tap');
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	// However slow the machine is, no time passes for the page between the two.
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	await page.touchscreen.tap(x, y);
	await expect.poll(() => at(page, x, y)).toMatch(under);
	await page.touchscreen.tap(x, y);
	await page.clock.resume();
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a double tap ${where} on Choose chooses nobody, and one in the picker does nothing in the sheet under it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const sent: unknown[] = [];
			await answerMemberCorrection(page, (route) => {
				sent.push(route.request().postDataJSON());
				return correctMember(page, route);
			});
			await openSheetOfSanne(page, 30);
			await editedName(page).fill('Sanne V.');

			await doubleTap(page, chooseButton(page), /^Guest/);
			await expect(picker(page)).toBeVisible();
			await expect(picker(page).getByRole('button', { name: m.sheet_cancel() })).toBeEnabled();
			expect(sent).toEqual([]);

			// Save lies under the picker's Cancel.
			const cancel = picker(page).getByRole('button', { name: m.sheet_cancel() });
			await doubleTap(page, cancel, new RegExp(`^${m.correct_save()}$`));
			await expect(picker(page)).toHaveCount(0);
			await expect(chooseButton(page)).toBeVisible();
			expect(sent).toEqual([]);

			// And the scrim under the users at the top, where a tap closes the sheet.
			await chooseButton(page).click();
			await doubleTap(page, userButton(page, 'noor'), /^DIALOG$/);
			await expect(picker(page)).toHaveCount(0);
			await expect(editSheet(page).getByText('noor.el.amrani', { exact: true })).toBeVisible();
			await expect(editedName(page)).toHaveValue('Sanne V.');
			expect(sent).toEqual([{ based_on: 'a-position', user_id: 'user-noor' }]);
		}
	);

test(
	'above a keyboard the picker keeps its Cancel in sight while many users with long names scroll, by the keyboard too',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 334 });
		await openSheetOfSanne(page, 30);
		const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
		await giveUsers(page, [{ id: 'user-long', name: long, preferred_username: long }]);
		await openPickerInLowWindow(page);
		const cancel = picker(page).getByRole('button', { name: m.sheet_cancel() });
		const last = userButton(page, long);
		await expect(last).toBeAttached();
		await expect(cancel).toBeInViewport({ ratio: 1 });

		for (let time = 0; time < 3; time += 1) await page.keyboard.press('Tab');

		await expect(last).toBeFocused();
		await expect(cancel).toBeInViewport({ ratio: 1 });
		const [row, foot] = [await last.boundingBox(), await cancel.boundingBox()];
		if (!row || !foot) throw new Error('the user or Cancel has no box');
		expect(row.y + row.height).toBeLessThanOrEqual(foot.y);
		expect(await picker(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
	}
);

const removeButton = (page: Page) => inEditSheet(page, m.member_remove_username_name());
const waitButton = (page: Page, username: string, name?: string) =>
	picker(page, name).getByRole('button', { name: m.users_wait({ username }), exact: true });
const nobodyYet = (page: Page) =>
	picker(page).getByText(m.users_nobody_waits({ name: 'Sanne' }), { exact: true });

const LONG_USERNAME = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
for (const { where, size, text, username } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, text: '100%', username: 'ann' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, text: '100%', username: 'ann' },
	{ where: 'above a keyboard', size: { width: 412, height: 334 }, text: '100%', username: 'ann' },
	{
		where: 'on a narrow phone with large text and a long username',
		size: { width: 320, height: 640 },
		text: '200%',
		username: LONG_USERNAME
	},
	{
		where: 'on a phone where nobody matches',
		size: { width: 412, height: 915 },
		text: '100%',
		username: 'sannevos'
	},
	{
		where: 'on a tablet where nobody matches',
		size: { width: 1280, height: 800 },
		text: '100%',
		username: 'sannevos'
	}
])
	test(
		`the button to wait ${where} comes without moving the field, Cancel or a user who is found`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await openSheetOfSanne(page);
			await giveUsers(page, [
				{ id: 'user-long', name: 'Anna Wolf', preferred_username: `${LONG_USERNAME}.anna` }
			]);
			await page.addStyleTag({ content: `:root { font-size: ${text}; }` });
			const answer = Promise.withResolvers<undefined>();
			await page.route('**/api/campaigns/*/users?*', async (route) => {
				await answer.promise;
				await route.fallback();
			});
			await openPickerInLowWindow(page);
			const cancel = picker(page).getByRole('button', { name: m.sheet_cancel() });
			await expect(userButton(page, 'Anna Wolf')).toBeAttached();
			const asked = page.waitForRequest(/preferred_username=/);
			await search(page).fill(username);
			await asked;
			await cancel.tap({ trial: true });
			const found = await userButton(page, 'Anna Wolf').all();
			expect(found).toHaveLength(username === 'sannevos' ? 0 : 1);
			const boxes = () =>
				Promise.all([search(page), cancel, ...found].map((each) => each.boundingBox()));
			const before = await boxes();
			await expect(waitButton(page, username)).toHaveCount(0);

			answer.resolve(undefined);

			await expect(nobodyYet(page)).toBeVisible();
			await expect(waitButton(page, username)).toBeVisible();
			expect(await boxes()).toEqual(before);
			expect(await picker(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
		}
	);

test(
	'above a keyboard the button to wait is in sight with the field and what it does, where nobody is found',
	{ tag: '@large' },
	async ({ page }) => {
		// What a keyboard left of the page on the owner's phone (#548).
		await page.setViewportSize({ width: 411, height: 334 });
		await openSheetOfSanne(page);
		await openPickerInLowWindow(page);

		await search(page).fill('sannevos');

		const wait = waitButton(page, 'sannevos');
		for (const each of [
			search(page),
			picker(page).getByText(m.roster_about()),
			nobodyYet(page),
			wait
		])
			await expect(each).toBeInViewport({ ratio: 1 });
		const [button, cancel] = [
			await wait.boundingBox(),
			await picker(page).getByRole('button', { name: m.sheet_cancel() }).boundingBox()
		];
		if (!button || !cancel) throw new Error('the button to wait or Cancel has no box');
		expect(button.y + button.height).toBeLessThanOrEqual(cancel.y);
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a member waits for a username ${where} by a tap, and one who waits has Remove, which leaves Choose in its place`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent: unknown[] = [];
			await answerMemberCorrection(page, (route) => {
				sent.push(route.request().postDataJSON());
				return correctMember(page, route);
			});
			await openSheetOfSanne(page);
			await chooseButton(page).tap();
			await search(page).fill('SanneVos');
			const wait = waitButton(page, 'SanneVos');
			await expect(wait).toBeVisible();
			await wait.tap({ trial: true });
			expect((await wait.boundingBox())?.height).toBeCloseTo(44, 0);

			await wait.tap();

			await expect(picker(page)).toHaveCount(0);
			await expect(editedName(page)).toBeFocused();
			await expect(editedName(page)).toHaveAccessibleDescription(
				m.member_waits({ name: 'Sanne', username: 'SanneVos' })
			);
			await expect(editSheet(page).getByText('SanneVos', { exact: true })).toBeVisible();
			await removeButton(page).tap({ trial: true });
			const remove = await removeButton(page).boundingBox();
			await removeButton(page).tap();

			await expect(chooseButton(page)).toBeFocused();
			await expect(chooseButton(page)).toHaveAccessibleDescription(
				m.member_waits_no_more({ name: 'Sanne', username: 'SanneVos' })
			);
			const choose = await chooseButton(page).boundingBox();
			if (!remove || !choose) throw new Error('Remove or Choose has no box');
			expect(remove.height).toBeCloseTo(44, 0);
			expect(choose.x + choose.width).toBeCloseTo(remove.x + remove.width, 0);
			expect(sent).toEqual([
				{ based_on: 'a-position', waits_for: 'SanneVos' },
				{ based_on: 'a-position', waits_for: null }
			]);
		}
	);

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a double tap ${where} on the button to wait, or on Remove, does nothing to what comes under it`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await page.clock.install();
			const sent: unknown[] = [];
			await answerMemberCorrection(page, (route) => {
				sent.push(route.request().postDataJSON());
				return correctMember(page, route);
			});
			await openSheetOfSanne(page);
			await editedName(page).fill('Sanne V.');
			await chooseButton(page).tap();
			await search(page).fill('noor');
			await expect(waitButton(page, 'noor')).toBeVisible();

			await doubleTap(page, waitButton(page, 'noor'), /^(?!Wait for)/);
			await expect(picker(page)).toHaveCount(0);
			await expect(removeButton(page)).toBeVisible();
			await expect(editedName(page)).toHaveValue('Sanne V.');
			await doubleTap(page, removeButton(page), new RegExp(`^${m.member_choose_user()}$`));

			await expect(chooseButton(page)).toBeFocused();
			await expect(picker(page)).toHaveCount(0);
			await expect(editedName(page)).toHaveValue('Sanne V.');
			expect(sent).toEqual([
				{ based_on: 'a-position', waits_for: 'noor' },
				{ based_on: 'a-position', waits_for: null }
			]);
		}
	);

const chooseInAdd = (page: Page) =>
	memberSheet(page).getByRole('button', { name: m.member_choose_user_name() });
/** Opens the sheet that adds a member, with Noor typed in it, over the roster and the users of `giveMembers`. */
async function openAddSheet(
	page: Page,
	users: Parameters<typeof giveUsers>[1] = []
): Promise<void> {
	await giveMembers(page);
	await giveUsers(page, users);
	await page.goto(`/${await addressOf(page, 'roster')}`);
	await addButton(page).tap();
	await nameField(page).fill('Noor');
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a member is added with their user ${where} by taps, also after a reload, and Choose stays where it was`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent: unknown[] = [];
			await answerMember(page, (route) => {
				sent.push(route.request().postDataJSON());
				return addMember(page, route);
			});
			await openAddSheet(page);
			const right = async () => {
				const box = await chooseInAdd(page).boundingBox();
				return (box?.x ?? 0) + (box?.width ?? 0);
			};
			const before = await right();

			await chooseInAdd(page).tap();
			await expect(search(page, 'Noor')).toBeFocused();
			await userButton(page, 'Sanne Vos', 'Noor').tap();
			await expect(picker(page, 'Noor')).toHaveCount(0);
			await expect(chooseInAdd(page)).toBeFocused();
			await expect(chooseInAdd(page)).toHaveAccessibleDescription(
				m.member_user_on_add({ user: 'Sanne Vos' })
			);
			expect(await right()).toBeCloseTo(before, 0);
			expect(sent).toEqual([]);

			await page.reload();
			await addButton(page).tap();
			await expect(memberSheet(page).getByText('Sanne Vos', { exact: true })).toBeVisible();
			await choose(page, m.sheet_add());

			await expect(memberSheet(page)).toHaveCount(0);
			expect(sent).toEqual([expect.objectContaining({ name: 'Noor', user_id: 'user-sanne' })]);
		}
	);

test(
	'for a member to add, a double tap on Choose chooses nobody, and one in the picker does nothing in the sheet under it',
	{ tag: '@large' },
	async ({ page }) => {
		await page.clock.install();
		const sent: unknown[] = [];
		await answerMember(page, (route) => {
			sent.push(route.request().postDataJSON());
			return addMember(page, route);
		});
		await openAddSheet(page, guestsOf(30));

		await doubleTap(page, chooseInAdd(page), /^Guest/);
		await expect(picker(page, 'Noor')).toBeVisible();

		// Add lies under the picker's Cancel, and the scrim under the users at the top.
		const cancel = picker(page, 'Noor').getByRole('button', { name: m.sheet_cancel() });
		await doubleTap(page, cancel, new RegExp(`^${m.sheet_add()}$`));
		await expect(picker(page, 'Noor')).toHaveCount(0);
		await expect(chooseInAdd(page)).toBeVisible();
		expect(sent).toEqual([]);

		await chooseInAdd(page).click();
		await doubleTap(page, userButton(page, 'noor', 'Noor'), /^DIALOG$/);
		await expect(
			memberSheet(page).getByText(m.member_user_on_add({ user: 'noor.el.amrani' }))
		).toBeVisible();
		expect(sent).toEqual([]);
	}
);

test(
	'above a keyboard the sheet with a member to add and a user of a long name keeps Add in sight and scrolls down alone',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 334 });
		await openAddSheet(page);
		const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
		await giveUsers(page, [{ id: 'user-long', name: long, preferred_username: long }]);
		await chooseInAdd(page).tap();
		await userButton(page, long, 'Noor').tap();
		await expect(picker(page, 'Noor')).toHaveCount(0);

		await expect(chooseInAdd(page)).toBeFocused();
		await expect(
			memberSheet(page).getByRole('button', { name: m.sheet_add(), exact: true })
		).toBeInViewport({ ratio: 1 });
		expect(await memberSheet(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
		const nobody = memberSheet(page).getByRole('button', { name: m.member_choose_nobody_name() });
		await nobody.tap();
		await expect(nobody).toHaveCount(0);
		await expect(memberSheet(page).getByText(m.member_no_user())).toBeVisible();
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`a member who waits for a username is added ${where} by taps, also after a reload, and Choose stays where it was`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const sent: unknown[] = [];
			await answerMember(page, (route) => {
				sent.push(route.request().postDataJSON());
				return addMember(page, route);
			});
			await openAddSheet(page);
			const right = async () => {
				const box = await chooseInAdd(page).boundingBox();
				return (box?.x ?? 0) + (box?.width ?? 0);
			};
			const before = await right();

			await chooseInAdd(page).tap();
			await search(page, 'Noor').fill('Noor.B');
			await waitButton(page, 'Noor.B', 'Noor').tap();
			await expect(picker(page, 'Noor')).toHaveCount(0);
			await expect(chooseInAdd(page)).toBeFocused();
			await expect(chooseInAdd(page)).toHaveAccessibleDescription(
				m.member_waits_on_add({ username: 'Noor.B' })
			);
			expect(await right()).toBeCloseTo(before, 0);
			expect(sent).toEqual([]);

			await page.reload();
			await addButton(page).tap();
			await expect(memberSheet(page).getByText('Noor.B', { exact: true })).toBeVisible();
			await choose(page, m.sheet_add());

			await expect(memberSheet(page)).toHaveCount(0);
			expect(sent).toEqual([expect.objectContaining({ name: 'Noor', waits_for: 'Noor.B' })]);
			await expect(addButton(page)).toBeFocused();
			await expect(
				page.getByText(m.member_waits({ name: 'Noor', username: 'Noor.B' }))
			).toBeVisible();
			await expect(page.getByRole('listitem').filter({ hasText: 'Noor' })).toContainText(
				m.member_not_logged_in()
			);
		}
	);

test(
	'for a member to add, a double tap on the button to wait does nothing in the sheet under it',
	{ tag: '@large' },
	async ({ page }) => {
		await page.clock.install();
		const sent: unknown[] = [];
		await answerMember(page, (route) => {
			sent.push(route.request().postDataJSON());
			return addMember(page, route);
		});
		await openAddSheet(page);
		await chooseInAdd(page).tap();
		await search(page, 'Noor').fill('Noor.B');
		await expect(waitButton(page, 'Noor.B', 'Noor')).toBeVisible();

		await doubleTap(page, waitButton(page, 'Noor.B', 'Noor'), /^(?!Wait for)/);

		await expect(picker(page, 'Noor')).toHaveCount(0);
		await expect(chooseInAdd(page)).toBeVisible();
		await expect(memberSheet(page).getByText('Noor.B', { exact: true })).toBeVisible();
		expect(sent).toEqual([]);
	}
);

test(
	'above a keyboard the sheet with a long username to wait for keeps Add in sight and scrolls down alone',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 334 });
		await openAddSheet(page);
		await chooseInAdd(page).tap();
		await search(page, 'Noor').fill(LONG_USERNAME);
		await waitButton(page, LONG_USERNAME, 'Noor').tap();
		await expect(picker(page, 'Noor')).toHaveCount(0);

		await expect(chooseInAdd(page)).toBeFocused();
		await expect(
			memberSheet(page).getByRole('button', { name: m.sheet_add(), exact: true })
		).toBeInViewport({ ratio: 1 });
		expect(await memberSheet(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
	}
);

const bringBackOf = (page: Page, name: string) =>
	page.getByRole('button', { name: m.member_bring_back_name({ name }), exact: true });
/** What the roster says politely of what was done last. */
const said = (page: Page, text: string) =>
	page.locator('[aria-live="polite"]').filter({ hasText: text });

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`Archive in a member's sheet ${where} and Bring back in their row undo each other, each with the focus on the other way`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveMembers(page);
			await answerMemberCorrection(page, (route) => correctMember(page, route));
			await page.goto(`/${await addressOf(page, 'roster')}`);
			await pencil(page, 'Joost').click();
			await expect(editedName(page)).toBeFocused();
			// In one go, since the sheet may still be on its way up.
			const boxes = await editSheet(page).evaluate((sheet) =>
				[...sheet.querySelectorAll('input, button')].map((each) => {
					const { x, y, width, height } = each.getBoundingClientRect();
					return {
						text: each.textContent.trim(),
						left: x,
						right: x + width,
						middle: y + height / 2,
						height
					};
				})
			);
			const boxOf = (text: string) => {
				const box = boxes.find((each) => each.text === text);
				if (!box) throw new Error(`${text || 'the name'} has no box`);
				return box;
			};
			const [archive, cancel, save] = [
				boxOf(m.member_archive()),
				boxOf(m.sheet_cancel()),
				boxOf(m.correct_save())
			];
			expect(archive.height).toBeCloseTo(44, 0);
			expect(archive.middle).toBeCloseTo(cancel.middle, 0);
			expect(archive.left).toBeLessThan(boxOf('').left + 16);
			expect(archive.right).toBeLessThan(cancel.left);
			expect(cancel.right).toBeLessThan(save.left);

			// By taps, which give a button no focus in every browser.
			await inEditSheet(page, m.member_archive()).tap();

			await expect(editSheet(page)).toHaveCount(0);
			await expect(bringBackOf(page, 'Joost')).toBeFocused();
			await expect(said(page, 'Joost')).toHaveText(m.member_archived({ name: 'Joost' }));
			const [box, row] = [
				await bringBackOf(page, 'Joost').boundingBox(),
				await page.getByRole('listitem').filter({ hasText: 'Joost' }).boundingBox()
			];
			if (!box || !row) throw new Error('Bring back or its row has no box');
			expect(box.height).toBeCloseTo(44, 0);
			expect(row.height).toBeCloseTo(60, 0);
			expect(row.x + row.width - (box.x + box.width)).toBeCloseTo(4, 0);

			await bringBackOf(page, 'Joost').tap();

			await expect(pencil(page, 'Joost')).toBeFocused();
			await expect(said(page, 'Joost')).toHaveText(m.member_in_use({ name: 'Joost' }));
			await expect(bringBackOf(page, 'Joost')).toHaveCount(0);
		}
	);

const question = (page: Page) => page.getByRole('dialog', { name: m.member_archive_yourself() });

/** Goes from the lists to the roster, and has the user's own sheet ask whether to archive them. */
async function askToArchiveYourself(page: Page): Promise<void> {
	await page.goto(`/${await addressOf(page)}`);
	await chooseRoster(page);
	await pencil(page, 'Anna').click();
	await inEditSheet(page, m.member_archive()).click();
	await expect(question(page).getByRole('button', { name: m.sheet_cancel() })).toBeFocused();
}
const confirm = (page: Page) =>
	question(page).getByRole('button', { name: m.member_archive(), exact: true }).click();

/** Keeps everything that is ever on the page from now on, for `hasShown`. */
async function watchPage(page: Page): Promise<void> {
	await page.evaluate(() => {
		const shown = [document.body.innerText];
		Object.assign(globalThis, { shown });
		new MutationObserver(() => shown.push(document.body.innerText)).observe(document.body, {
			childList: true,
			characterData: true,
			subtree: true
		});
	});
}
const hasShown = (page: Page, text: string) =>
	page.evaluate(
		(looksFor) => (globalThis as unknown as { shown: string[] }).shown.join().includes(looksFor),
		text
	);

test(
	'archiving yourself leads to the page of a user who is part of none, in the place of the roster, and Back shows nothing of the campaign',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const { name } = await servedCampaign(page.request);
		const read = Promise.withResolvers<undefined>();
		await answerMemberCorrection(page, async (route) => {
			await putYourselfOut(page, route);
			await page.route('**/api/campaigns', async (list) => {
				await read.promise;
				await list.fallback();
			});
		});
		await askToArchiveYourself(page);
		const steps = await page.evaluate(() => history.length);
		await watchPage(page);

		await confirm(page);

		await expect(page.getByText(m.campaign_reading())).toBeVisible();
		await expect(page.getByText(name)).toHaveCount(0);
		await expect(page.getByText('Joost')).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
		await expect.poll(() => hashOf(page)).toBe('#/');
		read.resolve(undefined);
		const inNone = page.getByRole('region', { name: m.in_no_campaign() });
		await expect(inNone).toBeVisible();
		await expect(page.getByRole('main')).toBeFocused();
		expect(await page.evaluate(() => history.length)).toBe(steps);

		await page.goBack();

		await expect.poll(() => hashOf(page)).toBe('#/');
		await expect(inNone).toBeVisible();
		await expect(page.getByText(name)).toHaveCount(0);
		expect(await hasShown(page, m.address_not_there())).toBe(false);
	}
);

test(
	"archiving yourself opens another campaign of the user's, and so does Back to the one they left",
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const { campaign } = await giveLowTide(page);
		const { name } = await servedCampaign(page.request);
		await answerMemberCorrection(page, (route) => putYourselfOut(page, route, [campaign]));
		await askToArchiveYourself(page);
		await watchPage(page);

		await confirm(page);

		const heading = page.getByRole('heading', { level: 1 });
		await expect(heading).toHaveText(campaign.name);
		await expect.poll(() => hashOf(page)).toBe(`#/${campaign.id}`);
		await expect(page.getByRole('main')).toBeFocused();

		await page.goBack();

		await expect.poll(() => hashOf(page)).toBe(`#/${campaign.id}`);
		await expect(heading).toHaveText(campaign.name);
		await expect(page.getByText(name)).toHaveCount(0);
		expect(await hasShown(page, m.address_not_there())).toBe(false);
	}
);

test(
	'archiving yourself shows nothing of the campaign when nothing can be read after it, nor by Back',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const { name } = await servedCampaign(page.request);
		await answerMemberCorrection(page, async (route) => {
			await putYourselfOut(page, route);
			await page.route('**/api/campaigns', (list) => list.abort('connectionreset'));
		});
		await askToArchiveYourself(page);

		await confirm(page);

		const alert = page.getByRole('alert').filter({ hasText: m.campaign_not_read() });
		await expect(alert).toBeVisible();
		await expect(page.getByText(name)).toHaveCount(0);
		await page.goBack();
		await expect.poll(() => hashOf(page)).toBe('#/');
		await expect(alert).toBeVisible();
		await expect(page.getByText(name)).toHaveCount(0);
		await giveNoCampaign(page);
		await page.getByRole('button', { name: m.campaign_try_again() }).click();
		await expect(page.getByRole('region', { name: m.in_no_campaign() })).toBeVisible();
	}
);

test(
	'a lost answer to archiving yourself ends where a read finds the user',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		let hasArrived = false;
		await answerMemberCorrection(page, async (route) => {
			if (hasArrived) await putOut(page);
			hasArrived = true;
			await route.abort('connectionreset');
		});
		await askToArchiveYourself(page);
		await watchPage(page);

		// The first try never arrives.
		await confirm(page);
		await expect(editSheet(page).getByRole('alert')).toContainText(m.server_unreachable());
		await expect(editedName(page)).toBeFocused();
		await inEditSheet(page, m.member_archive()).click();
		await confirm(page);

		await expect(page.getByRole('region', { name: m.in_no_campaign() })).toBeVisible();
		await expect.poll(() => hashOf(page)).toBe('#/');
		expect(await hasShown(page, m.address_not_there())).toBe(false);
	}
);

for (const { where, size, text } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, text: '100%' },
	{ where: 'on a narrow phone with large text', size: { width: 320, height: 640 }, text: '200%' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, text: '100%' }
])
	test(
		`a double tap on Archive in your own sheet ${where} archives nobody, and leaves the question to be read`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveMembers(page);
			let tries = 0;
			await answerMemberCorrection(page, () => {
				tries += 1;
			});
			await page.goto(`/${await addressOf(page, 'roster')}`);
			await page.addStyleTag({ content: `:root { font-size: ${text}; }` });
			await pencil(page, 'Anna').click();
			await expect(editedName(page)).toBeFocused();
			const archive = inEditSheet(page, m.member_archive());
			await archive.click({ trial: true });
			const box = await archive.boundingBox();
			if (!box) throw new Error('Archive has no box');

			for (const across of [0.1, 0.5, 0.9]) {
				await page.mouse.click(box.x + box.width * across, box.y + box.height / 2, {
					clickCount: 2
				});
				await expect(question(page)).toBeVisible();
				await question(page).getByRole('button', { name: m.sheet_cancel() }).click();
				await expect(editedName(page)).toBeFocused();
			}

			expect(tries).toBe(0);
		}
	);

test(
	'the question before you archive yourself breaks a long name of the campaign',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);
		await page.route('**/api/campaigns', async (route) => {
			const response = await route.fetch();
			const json = (await response.json()) as { data: object[] };
			await route.fulfill({
				response,
				json: { ...json, data: json.data.map((each) => ({ ...each, name })) }
			});
		});

		await askToArchiveYourself(page);

		await expect(question(page).getByText(name)).toBeVisible();
		expect(await question(page).evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
	}
);

const unlinkButton = (page: Page) => inEditSheet(page, m.member_unlink_name());
const unlinkQuestion = (page: Page, heading: string) => {
	const sheet = page.getByRole('dialog', { name: heading });
	return {
		sheet,
		cancel: sheet.getByRole('button', { name: m.sheet_cancel() }),
		unlink: sheet.getByRole('button', { name: m.member_unlink(), exact: true })
	};
};
/** The question about Joost's user, as `giveUsers` names him. */
const ofJoost = (page: Page) =>
	unlinkQuestion(page, m.member_unlink_question({ user: 'Joost Hartman' }));

/** Has the roster of `giveMembers` on the screen, with the users to link, and Joost's sheet open with his user. */
async function openSheetOfJoost(page: Page): Promise<void> {
	await giveMembers(page);
	await giveUsers(page);
	await page.goto(`/${await addressOf(page, 'roster')}`);
	await pencil(page, 'Joost').tap();
	await expect(editedName(page)).toBeFocused();
	await expect(editSheet(page).getByText('Joost Hartman')).toBeVisible();
}

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 915 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`Unlink ${where} is asked once more, clear of where it stood, and then has Choose in its place`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await answerMemberCorrection(page, (route) => correctMember(page, route));
			await openSheetOfJoost(page);
			await unlinkButton(page).tap({ trial: true });
			const first = await unlinkButton(page).boundingBox();
			const line = editSheet(page).getByRole('region', { name: m.member_user() });
			const within = await line.boundingBox();
			if (!first || !within) throw new Error('Unlink or its line has no box');
			expect(first.height).toBeCloseTo(44, 0);
			expect(first.x + first.width).toBeCloseTo(within.x + within.width, 0);

			// By taps, which give a button no focus in every browser.
			await unlinkButton(page).tap();

			const { sheet, cancel, unlink } = ofJoost(page);
			await expect(cancel).toBeFocused();
			const second = await unlink.boundingBox();
			if (!second) throw new Error('the Unlink of the question has no box');
			expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
			await unlink.tap();

			await expect(sheet).toHaveCount(0);
			await expect(editedName(page)).toBeFocused();
			await expect(editedName(page)).toHaveAccessibleDescription(
				m.member_unlinked({ name: 'Joost' })
			);
			await expect(chooseButton(page)).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(pencil(page, 'Joost')).toBeFocused();
			await expect(page.getByRole('listitem').filter({ hasText: 'Joost' })).toContainText(
				m.member_no_user()
			);
		}
	);

for (const { where, size, text } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, text: '100%' },
	{ where: 'on a narrow phone with large text', size: { width: 320, height: 640 }, text: '200%' },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, text: '100%' }
])
	test(
		`a double tap on Unlink ${where} unlinks nobody, and leaves the question to be read`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			let tries = 0;
			await answerMemberCorrection(page, () => {
				tries += 1;
			});
			await openSheetOfJoost(page);
			await page.addStyleTag({ content: `:root { font-size: ${text}; }` });
			await unlinkButton(page).click({ trial: true });
			const box = await unlinkButton(page).boundingBox();
			if (!box) throw new Error('Unlink has no box');

			await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2 });

			await expect(ofJoost(page).unlink).toBeEnabled();
			await expect(ofJoost(page).sheet).toBeVisible();
			expect(tries).toBe(0);
		}
	);

test(
	'unlinking yourself leads to the page of a user who is part of none, and Back shows nothing of the campaign',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMembers(page);
		await giveUsers(page);
		const { name } = await servedCampaign(page.request);
		await answerMemberCorrection(page, (route) => putYourselfOut(page, route));
		await page.goto(`/${await addressOf(page)}`);
		await chooseRoster(page);
		await pencil(page, 'Anna').click();
		await unlinkButton(page).click();
		await watchPage(page);

		await unlinkQuestion(page, m.member_unlink_yourself()).unlink.click();

		const inNone = page.getByRole('region', { name: m.in_no_campaign() });
		await expect(inNone).toBeVisible();
		await expect(page.getByRole('main')).toBeFocused();
		await expect.poll(() => hashOf(page)).toBe('#/');
		await page.goBack();
		await expect.poll(() => hashOf(page)).toBe('#/');
		await expect(inNone).toBeVisible();
		await expect(page.getByText(name)).toHaveCount(0);
		expect(await hasShown(page, m.address_not_there())).toBe(false);
	}
);

for (const { where, size, column } of [
	{ where: 'on a phone', size: { width: 412, height: 915 }, column: { x: 0, width: 412 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 }, column: { x: 320, width: 640 } }
])
	test(
		`the roster stands in its column ${where}, under a bar and a line across the window, and all of it can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			await giveMembers(page, [
				{ name: 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4) },
				...Array.from({ length: 20 }, (_, at) => ({ name: `Guest ${String(at)}` }))
			]);
			await giveArchived(page);
			await page.goto(`/${await addressOf(page, 'roster')}`);
			await expect(roster(page)).toBeVisible();

			const bar = await roster(page).locator('header').boundingBox();
			// The words, their column, and the line.
			const line = await page.getByText(m.campaign_archived()).locator('../..').boundingBox();
			if (!bar || !line) throw new Error('the bar or the line has no box');
			expect(line.y).toBeCloseTo(bar.y + bar.height, 0);
			// Beside a scroll bar, in a browser that gives one a place of its own.
			const within = await roster(page).evaluate((main) => main.clientWidth);
			expect([bar.width, line.width]).toEqual([within, within]);
			const rows = page.getByRole('listitem');
			const row = await rows.first().boundingBox();
			expect(row?.x).toBeCloseTo(column.x - (size.width - within) / 2, 0);
			expect(row?.width).toBeCloseTo(Math.min(column.width, within), 0);
			expect(row?.height).toBeCloseTo(60, 0);
			const [last, back] = [
				page.getByText('Ruben'),
				page.getByRole('button', { name: m.screen_back(), exact: true })
			];
			for (const reached of [last, back]) {
				await reached.scrollIntoViewIfNeeded();
				await expect(reached).toBeInViewport({ ratio: 1 });
			}
			expect(
				await page.evaluate(() => {
					const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
					const main = document.querySelector('main');
					const fits = main !== null && main.scrollWidth <= main.clientWidth;
					return fits && scrollWidth <= clientWidth && scrollHeight <= clientHeight;
				})
			).toBe(true);
		}
	);
