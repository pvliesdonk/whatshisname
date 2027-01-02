// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The quality floor over everything the client shows, at phone width, in the
// light and the dark scheme (docs/design/look.md, The quality floor). A screen
// adds each of its states to STATES, and the checks of e2e/floor.ts run on it.

import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import type { components } from '#lib/api/generated/schema.ts';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import { NOT_LOGGED_IN, sessionMovedOn } from '../tests/support/problems.ts';
import {
	addList,
	addMember,
	addressOf,
	answerAsRemoved,
	answerCampaignCorrection,
	answerCorrection,
	answerEntryCorrection,
	answerList,
	answerListCorrection,
	answerMember,
	answerMemberCorrection,
	answerStart,
	answerText,
	campaignNamed,
	chooseToChange,
	correctList,
	correctMember,
	giveArchived,
	giveCampaigns,
	giveEntities,
	giveEveryCampaign,
	giveEveryUser,
	giveJournal,
	giveLists,
	giveMatches,
	giveMembers,
	giveNoCampaign,
	giveOthersMembers,
	giveSessions,
	giveSetup,
	giveUser,
	giveUsers,
	latestSession,
	leaveCampaignCorrectionUnanswered,
	leaveListCorrectionUnanswered,
	leaveListUnanswered,
	listNamed,
	longAgo,
	loseFirstAnswer,
	makeCampaigns,
	refuseAsChanged,
	refuseNameOf,
	refuseToKeep,
	returnToPage,
	servedCampaign
} from './campaign.ts';
import { allowCopying } from './clipboard.ts';
import {
	accessibilityProblems,
	focusWithoutRing,
	holdLongTimers,
	movingUnderReducedMotion,
	settled,
	smallFields,
	smallTargets
} from './floor.ts';

type Session = components['schemas']['Session'];

const LONG_AGO = longAgo();

/** Something the client shows, and how a test brings it about from a fresh page. */
interface State {
	name: string;
	reach: (page: Page) => Promise<void>;
}

async function openMenu(page: Page): Promise<void> {
	await page.getByRole('button', { name: m.menu() }).click();
	await expect(page.getByRole('button', { name: m.log_out() })).toBeVisible();
}

/**
 * Taps a list's tab, its label, which m3-svelte draws over the radio button it stands for, and
 * waits for the tabs to come to rest. Until then two things lie across the label, and axe cannot
 * decide its contrast: the indicator, moving, and the ripple of the tap. m3-svelte draws the ripple
 * as an SVG (its class active-ripple) animated by SMIL, which getAnimations() does not return, and
 * removes it once it has faded. The row then scrolls to the tab's list, smoothly.
 */
async function chooseList(page: Page, name: string): Promise<void> {
	await page
		.locator('label')
		.filter({ has: page.getByText(name, { exact: true }) })
		.click();
	await expect(page.locator('.active-ripple')).toHaveCount(0);
	// The list in view, the one panel that is not inert, has reached the window's edge.
	await expect
		.poll(async () => (await page.locator('section[tabindex="0"]:not([inert])').boundingBox())?.x)
		.toBe(0);
	await settled(page);
}

const TWO_ENTITIES = [
	{
		id: 'hooded-stranger',
		title: 'The hooded stranger',
		summary: 'Tall, grey cloak, pays in old coins.',
		parent_id: null,
		latest_session_number: 3
	},
	{
		id: 'old-mill',
		title: 'The Old Mill',
		summary: '',
		parent_id: null,
		latest_session_number: null
	}
] as const;

/** Opens the front page on the campaign, with two entities in its first list, by default while a new entry goes into session 3. */
async function openCampaign(page: Page, latest = latestSession(3)): Promise<void> {
	const [first] = (await servedCampaign(page.request)).lists;
	await giveEntities(
		page,
		TWO_ENTITIES.map((each) => ({ ...each, list_id: first.id }))
	);
	await giveSessions(page, [latest]);
	await page.goto('/');
	await expect(page.getByRole('list', { name: first.name })).toBeVisible();
	await settled(page);
}

const JOURNAL = [
	entry(1, 'Met him at the inn.\n\nHe paid for our rooms.\nNobody knew the coins.', ['Joost']),
	entry(3, 'Gone by morning.', ['Zoë', null])
];

/** An entry that mentions the other entity. */
const MENTIONING = {
	...entry(1, 'Met him at @[e:old-mill].'),
	mentioned_entities: [{ id: 'old-mill', title: 'The Old Mill' }]
};

/**
 * Opens the front page on the campaign, with one of its entities chosen.
 *
 * @param journal - Its entries, or what becomes of the read of them.
 */
async function openEntity(
	page: Page,
	journal: ReturnType<typeof entry>[] | ((route: Route) => unknown) = JOURNAL
): Promise<void> {
	await openCampaign(page);
	if (Array.isArray(journal)) {
		const [first] = (await servedCampaign(page.request)).lists;
		await giveJournal(page, { ...TWO_ENTITIES[0], list_id: first.id }, journal);
	} else await page.route('**/api/campaigns/*/entities/hooded-stranger', journal);
	await page.getByRole('link', { name: /^The hooded stranger/ }).click();
	await expect(page.getByRole('article', { name: 'The hooded stranger' })).toBeVisible();
	const last = Array.isArray(journal) ? journal.at(-1) : undefined;
	if (last) await expect(page.getByText(last.text)).toBeVisible();
	await atRest(page);
}

/** Opens the campaign for a user who is part of two more, one of them archived. Gives the button to choose. */
async function openOneOfThree(page: Page): Promise<Locator> {
	const { name } = await servedCampaign(page.request);
	await openCampaign(page);
	const other = { first_session_number: 1, next_session_number: 1 };
	await giveCampaigns(page, [
		{ ...other, id: 'winter', name: 'Winter at Karst', archived: true },
		{ ...other, id: 'low-tide', name: 'Low Tide', archived: false }
	]);
	await returnToPage(page);
	const button = page.getByRole('button', { name: m.campaign_choose({ name }) });
	await expect(button).toBeVisible();
	return button;
}

/** Has the page find at a read that its campaign was archived. */
async function findArchived(page: Page): Promise<void> {
	await giveArchived(page);
	await returnToPage(page);
	// On a phone the panel has the line too, over the one under the top bar.
	await expect(page.getByText(m.campaign_archived()).filter({ visible: true })).toBeVisible();
	await expect(page.getByRole('button', { name: m.add_entity() })).toHaveCount(0);
	await atRest(page);
}

/** Chooses Bring back where it is in reach, and has `answer` decide what becomes of it. */
async function tryToBringBack(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await answerCampaignCorrection(page, answer);
	await page.getByRole('button', { name: m.campaign_bring_back() }).click();
}

/** What someone sees who has only just opened something, on a phone and on a tablet. */
const JUST_OPENED: State[] = [
	{
		name: "the campaign's name on a button, for a user who is part of more than one",
		reach: async (page) => {
			await openOneOfThree(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet with the campaigns to choose from, one of them archived',
		reach: async (page) => {
			const button = await openOneOfThree(page);
			await button.click();
			await expect(page.getByRole('heading', { name: m.campaigns_archived() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet that adds an entity, with nothing typed yet',
		reach: async (page) => {
			await openCampaign(page);
			await page.getByRole('button', { name: m.add_entity() }).click();
			await expect(page.getByRole('dialog', { name: m.sheet_heading() })).toBeVisible();
			// Measured once it has risen: mid-way, its transform leaves the buttons a hair under 44 px.
			await atRest(page);
		}
	},
	{
		name: 'the session sheet a while after the latest session, which says nothing of new entries',
		reach: async (page) => {
			await openCampaign(page, LONG_AGO);
			await page.getByRole('button', { name: m.session_name({ number: 3 }) }).click();
			const sheet = page.getByRole('dialog', { name: m.session_name({ number: 3 }) });
			await expect(sheet).toBeVisible();
			await expect(sheet.getByText(m.session_takes_entries())).toHaveCount(0);
			await atRest(page);
		}
	},
	{
		name: "an entity's panel whose journal mentions another",
		reach: async (page) => {
			await openEntity(page, [MENTIONING, ...JOURNAL.slice(1)]);
			await expect(
				page.getByRole('article').getByRole('link', { name: 'The Old Mill' })
			).toBeVisible();
		}
	}
];

/** Opens the roster of the campaign, with a member in every state and two with a long name, one of them archived. */
async function openRoster(page: Page): Promise<void> {
	const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
	await giveMembers(page, [{ name }, { name: `${name} II`, archived: true }]);
	await giveUsers(page);
	await page.goto(`/${await addressOf(page, 'roster')}`);
	await expect(page.getByRole('main', { name: m.roster() })).toBeVisible();
	await atRest(page);
}

/** Opens the setup of the campaign, with a long name. */
async function openSetup(page: Page, setup: Parameters<typeof giveSetup>[1] = {}): Promise<void> {
	await giveSetup(page, { name: 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3), ...setup });
	await page.goto(`/${await addressOf(page, 'setup')}`);
	await expect(page.getByRole('main', { name: m.campaign_setup() })).toBeVisible();
	await atRest(page);
}

/** Opens the sheet that corrects the campaign's name and the number of its first session on its setup. */
async function openNameSheet(
	page: Page,
	setup?: Parameters<typeof giveSetup>[1]
): Promise<Locator> {
	await openSetup(page, setup);
	await page.getByRole('button', { name: m.campaign_edit() }).click();
	const sheet = page.getByRole('dialog', { name: m.campaign_edit_heading(), exact: true });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** Types another name for the campaign in its sheet and saves it. What becomes of that is told to the page before. */
async function saveName(page: Page): Promise<Locator> {
	const sheet = await openNameSheet(page);
	await sheet.getByRole('textbox', { name: m.campaign_name() }).fill('Ember Shore');
	await sheet.getByRole('button', { name: m.correct_save() }).click();
	return sheet;
}

/** Types another number for the first of 13 sessions in that sheet, and gives it. */
async function typeNumber(page: Page, number: string): Promise<Locator> {
	const sheet = await openNameSheet(page, { sessions: 13 });
	await sheet.getByRole('textbox', { name: m.campaign_number() }).fill(number);
	return sheet;
}

/** Opens the sheet that adds a list on the campaign's setup, with this name typed and its checkbox on. */
async function typeList(page: Page, name = 'Ships'): Promise<Locator> {
	await openSetup(page);
	await page.getByRole('button', { name: m.list_add() }).click();
	const sheet = page.getByRole('dialog', { name: m.list_add() });
	await sheet.getByRole('textbox', { name: m.list_name() }).fill(name);
	await sheet.getByRole('switch', { name: m.list_checkbox() }).click();
	return sheet;
}

/** Adds a list in that sheet. What becomes of that is told to the page before. */
async function saveList(page: Page, name?: string): Promise<Locator> {
	const sheet = await typeList(page, name);
	await sheet.getByRole('button', { name: m.sheet_add() }).click();
	return sheet;
}

/** Opens the sheet that corrects a list on the campaign's setup, of two lists of which that one has a checkbox. */
async function openListSheet(page: Page, list = 'Ships'): Promise<Locator> {
	await giveLists(page, [listNamed(list, true), listNamed('Places')]);
	await openSetup(page);
	await page.getByRole('button', { name: m.list_edit({ name: list }) }).click();
	const sheet = page.getByRole('dialog', { name: m.list_edit_heading() });
	await expect(sheet.getByRole('switch', { name: m.list_checkbox() })).toBeChecked();
	return sheet;
}

/** Types another name for that list and takes its checkbox away. */
async function correctListSheet(page: Page, name = 'Boats'): Promise<Locator> {
	const sheet = await openListSheet(page);
	await sheet.getByRole('textbox', { name: m.list_name() }).fill(name);
	await sheet.getByRole('switch', { name: m.list_checkbox() }).click();
	return sheet;
}

/** Saves that. What becomes of it is told to the page before. */
async function saveListCorrection(page: Page, name?: string): Promise<Locator> {
	const sheet = await correctListSheet(page, name);
	await sheet.getByRole('button', { name: m.correct_save() }).click();
	return sheet;
}

/** Moves the first of three lists one down on the campaign's setup, and gives its row. What becomes of that is told to the page before. */
async function moveFirstList(page: Page): Promise<Locator> {
	await giveLists(page, THREE_LISTS);
	await openSetup(page);
	await page.getByRole('button', { name: m.list_move_down({ name: 'Quests' }) }).click();
	return page.getByRole('listitem').filter({ hasText: 'Quests' });
}

/** Brings an archived list back on the campaign's setup, beside another one, and gives its row. What becomes of that is told to the page before. */
async function bringOneBack(page: Page): Promise<Locator> {
	const archived = ['Old rumours', 'Songs'].map((name) => ({ ...listNamed(name), archived: true }));
	await giveLists(page, [...THREE_LISTS, ...archived]);
	await openSetup(page);
	const name = m.list_bring_back_name({ name: 'Old rumours' });
	await page.getByRole('button', { name }).click();
	return page.getByRole('listitem').filter({ hasText: 'Old rumours' });
}

/** Asks in the sheet of a list, with another name typed, whether to archive that list, and gives the question. */
async function askToArchiveList(page: Page): Promise<Locator> {
	const sheet = await correctListSheet(page);
	await sheet.getByRole('button', { name: m.list_archive() }).click();
	const question = page.getByRole('dialog', { name: m.list_archive_question({ name: 'Ships' }) });
	await expect(question).toContainText(m.list_archive_typed());
	return question;
}

/** Answers that with Archive. What becomes of it is told to the page before. */
async function archiveList(page: Page): Promise<Locator> {
	const question = await askToArchiveList(page);
	await question.getByRole('button', { name: m.list_archive() }).click();
	return question;
}

/** Asks on the campaign's setup whether to archive it, and gives the question. */
async function askToArchive(page: Page): Promise<Locator> {
	await openSetup(page);
	await page.getByRole('button', { name: m.campaign_archive() }).click();
	const question = page.getByRole('dialog');
	await expect(question).toContainText(m.campaign_archive_about());
	return question;
}

/** Archives the campaign on its setup. What becomes of that is told to the page before. */
async function tryToArchive(page: Page): Promise<Locator> {
	const question = await askToArchive(page);
	await question.getByRole('button', { name: m.campaign_archive_confirm() }).click();
	return question;
}

const THREE_LISTS = [listNamed('Quests', true), listNamed('Places'), listNamed('Loot')];

/** A campaign's setup, on a phone and on a tablet. */
const SETUPS: State[] = [
	{ name: "the campaign's setup", reach: (page) => openSetup(page) },
	{
		name: 'the setup of a campaign without a session',
		reach: async (page) => {
			await openSetup(page, { sessions: 0 });
			await expect(page.getByText(m.campaign_first_session_to_come({ number: 1 }))).toBeVisible();
		}
	},
	{
		name: 'the setup of a campaign with many lists, one of them with a long name',
		reach: async (page) => {
			const [first] = (await servedCampaign(page.request)).lists;
			const names = [
				'Wolfeschlegelsteinhausenbergerdorff'.repeat(3),
				...['Quests', 'Places', 'People & things', 'Lore & rumours', 'Loot', 'Handouts'],
				...['Ships', 'Songs', 'Debts', 'Maps', 'Letters']
			];
			await giveLists(
				page,
				names.map((name, at) => ({ ...first, id: name, name, place: at + 1 }))
			);
			await openSetup(page);
			await expect(page.getByRole('listitem')).toHaveCount(names.length);
		}
	},
	{
		name: "the campaign's setup with archived lists, one of them with a long name",
		reach: async (page) => {
			const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			const archived = ['Old rumours', long].map((name) => ({
				...listNamed(name),
				archived: true
			}));
			await giveLists(page, [...THREE_LISTS, ...archived]);
			await openSetup(page);
			const rows = page
				.getByRole('list', { name: m.campaign_lists_archived() })
				.getByRole('listitem');
			await expect(rows).toHaveCount(2);
		}
	},
	{
		name: "an archived campaign's setup, with an archived list",
		reach: async (page) => {
			await giveLists(page, [...THREE_LISTS, { ...listNamed('Old rumours'), archived: true }]);
			await openSetup(page, { archived: true });
			await expect(page.getByText('Old rumours')).toBeVisible();
			await expect(page.getByText(m.campaign_archived())).toBeVisible();
		}
	},
	{
		name: 'the question whether to archive the campaign',
		reach: async (page) => {
			await askToArchive(page);
			await atRest(page);
		}
	},
	{
		name: 'that question while the campaign is being archived',
		reach: async (page) => {
			await leaveCampaignCorrectionUnanswered(page);
			const question = await tryToArchive(page);
			await expect(question.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'that question once the campaign could not be archived',
		reach: async (page) => {
			await answerCampaignCorrection(page, (route) => route.abort('connectionrefused'));
			const question = await tryToArchive(page);
			await expect(question.getByRole('alert')).toHaveText(m.server_unreachable());
			await atRest(page);
		}
	},
	{
		name: 'the sheet that adds a list, with nothing in it',
		reach: async (page) => {
			await openSetup(page);
			await page.getByRole('button', { name: m.list_add() }).click();
			await expect(page.getByRole('switch', { name: m.list_checkbox() })).not.toBeChecked();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a list to add that has a checkbox',
		reach: async (page) => {
			const sheet = await typeList(page);
			await expect(sheet.getByRole('switch')).toBeChecked();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a list that is being added',
		reach: async (page) => {
			await leaveListUnanswered(page);
			const sheet = await saveList(page);
			await expect(sheet.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a list that was not added and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await answerList(page, (route) => route.abort('connectionrefused'));
			const sheet = await saveList(page);
			await expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(sheet.getByText(m.text_not_kept())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a list whose name another list has, a long one',
		reach: async (page) => {
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			await answerList(page, (route) => refuseNameOf(route, listNamed(name)));
			const sheet = await saveList(page, name);
			await expect(sheet.getByRole('alert')).toContainText(name);
			await atRest(page);
		}
	},
	{
		name: 'the setup with a list just added',
		reach: async (page) => {
			const before = [listNamed('Quests', true), listNamed('Places')];
			await giveLists(page, before);
			await answerList(page, (route) => addList(page, route, before));
			await saveList(page);
			await expect(page.getByText(m.list_added({ name: 'Ships' }))).toBeVisible();
			// Its row comes with the read after it.
			await expect(
				page.getByRole('button', { name: m.list_edit({ name: 'Ships' }) })
			).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the setup while a list is being moved',
		reach: async (page) => {
			await leaveListCorrectionUnanswered(page);
			const row = await moveFirstList(page);
			await expect(row.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the setup with a list just moved',
		reach: async (page) => {
			await answerListCorrection(page, (route) => correctList(page, route, THREE_LISTS));
			const row = await moveFirstList(page);
			await expect(row).toContainText(m.list_place({ place: 2, count: 3 }));
			await expect(row.getByRole('button', { disabled: true })).toHaveCount(0);
			await atRest(page);
		}
	},
	{
		name: 'the setup with a list that could not be moved',
		reach: async (page) => {
			await answerListCorrection(page, (route) => route.abort('connectionrefused'));
			const row = await moveFirstList(page);
			await expect(row.getByText(m.server_unreachable())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the setup while an archived list is being brought back',
		reach: async (page) => {
			await leaveListCorrectionUnanswered(page);
			const row = await bringOneBack(page);
			await expect(row.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the setup with an archived list that could not be brought back',
		reach: async (page) => {
			await answerListCorrection(page, (route) => route.abort('connectionrefused'));
			const row = await bringOneBack(page);
			await expect(row.getByText(m.server_unreachable())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet that corrects a list, one with a long name',
		reach: async (page) => {
			await openListSheet(page, 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3));
			await atRest(page);
		}
	},
	{
		name: 'the sheet of the last list in use, which cannot be archived',
		reach: async (page) => {
			await giveLists(page, [listNamed('Ships'), { ...listNamed('Places'), archived: true }]);
			await openSetup(page);
			await page.getByRole('button', { name: m.list_edit({ name: 'Ships' }) }).click();
			await expect(page.getByText(m.list_last_in_use())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the question whether to archive a list, with a correction of it that is not saved',
		reach: async (page) => {
			await askToArchiveList(page);
			await atRest(page);
		}
	},
	{
		name: 'that question while the list is being archived',
		reach: async (page) => {
			await leaveListCorrectionUnanswered(page);
			const question = await archiveList(page);
			await expect(question.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a list that could not be archived',
		reach: async (page) => {
			await answerListCorrection(page, (route) => route.abort('connectionrefused'));
			await archiveList(page);
			const sheet = page.getByRole('dialog', { name: m.list_edit_heading() });
			await expect(sheet.getByRole('alert')).toContainText(m.server_unreachable());
			await atRest(page);
		}
	},
	{
		name: 'the setup with a list just archived',
		reach: async (page) => {
			const before = [listNamed('Ships', true), listNamed('Places')];
			await answerListCorrection(page, (route) => correctList(page, route, before));
			await archiveList(page);
			const name = m.list_bring_back_name({ name: 'Ships' });
			await expect(page.getByRole('button', { name })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a correction of a list that is being saved',
		reach: async (page) => {
			await leaveListCorrectionUnanswered(page);
			const sheet = await saveListCorrection(page);
			await expect(sheet.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a correction of a list that was not saved and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await answerListCorrection(page, (route) => route.abort('connectionrefused'));
			const sheet = await saveListCorrection(page);
			await expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(sheet.getByText(m.text_not_kept())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet that corrects a list to a name that another list has',
		reach: async (page) => {
			await answerListCorrection(page, (route) => refuseNameOf(route, listNamed('Places')));
			const sheet = await saveListCorrection(page, 'Places');
			await expect(sheet.getByRole('alert')).toContainText('Places');
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a correction of a list that was archived',
		reach: async (page) => {
			const sheet = await correctListSheet(page);
			const archived = { ...listNamed('Ships', true), archived: true };
			await giveLists(page, [listNamed('Places'), archived]);
			await returnToPage(page);
			await expect(sheet.getByRole('alert')).toContainText(
				m.not_saved_list_archived({ heading: m.campaign_lists_archived() })
			);
			await atRest(page);
		}
	},
	{
		name: "both versions of a list's name to choose from, beside a checkbox that is saved either way",
		reach: async (page) => {
			await answerListCorrection(page, (route) => refuseAsChanged(route, { name: 'Barges' }));
			await saveListCorrection(page);
			const both = page.getByRole('dialog', { name: m.versions_name_heading() });
			await expect(both.getByText(m.versions_checkbox_besides())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "the sheet that corrects the campaign's name and the number of its first session",
		reach: async (page) => {
			await openNameSheet(page);
			await atRest(page);
		}
	},
	{
		name: "the sheet with a campaign's name that is being saved",
		reach: async (page) => {
			await leaveCampaignCorrectionUnanswered(page);
			const sheet = await saveName(page);
			await expect(sheet.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "the sheet with a campaign's name that was not saved and that the browser does not keep",
		reach: async (page) => {
			await refuseToKeep(page);
			await answerCampaignCorrection(page, (route) => route.abort('connectionrefused'));
			const sheet = await saveName(page);
			await expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(sheet.getByText(m.text_not_kept())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "both versions of a campaign's name to choose from, once someone else changed it meanwhile",
		reach: async (page) => {
			await answerCampaignCorrection(page, (route) =>
				refuseAsChanged(route, { name: 'Ember Isles' })
			);
			await saveName(page);
			await expect(page.getByRole('dialog', { name: m.versions_name_heading() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'that sheet with another number, and what becomes of 13 sessions',
		reach: async (page) => {
			const sheet = await typeNumber(page, '0');
			const moves = m.campaign_number_moves({ before: 1, beforeLast: 13, first: 0, last: 12 });
			await expect(sheet.locator('p[aria-hidden]').getByText(moves)).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'that sheet without a number, which cannot be saved',
		reach: async (page) => {
			const sheet = await typeNumber(page, '');
			await expect(sheet.getByRole('button', { name: m.correct_save() })).toBeDisabled();
			await atRest(page);
		}
	},
	{
		name: "both versions of a campaign's name and number, once someone else changed both meanwhile",
		reach: async (page) => {
			await answerCampaignCorrection(page, (route) =>
				refuseAsChanged(route, { name: 'Ember Isles', first_session_number: 4 })
			);
			const sheet = await typeNumber(page, '0');
			await sheet.getByRole('textbox', { name: m.campaign_name() }).fill('Ember Shore');
			await sheet.getByRole('button', { name: m.correct_save() }).click();
			const both = page.getByRole('dialog', { name: m.versions_name_number_heading() });
			await expect(both.getByText(m.campaign_first_number({ number: '4' }))).toBeVisible();
			await atRest(page);
		}
	}
];

/** Opens the sheet that adds a member on the roster. */
async function openMemberSheet(page: Page): Promise<Locator> {
	await openRoster(page);
	await page.getByRole('button', { name: m.member_add() }).click();
	const sheet = page.getByRole('dialog', { name: m.member_add() });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** Opens the sheet that corrects a member on the roster. */
async function openEditSheet(page: Page, name = 'Joost'): Promise<Locator> {
	await openRoster(page);
	await page.getByRole('button', { name: m.member_edit({ name }) }).click();
	const sheet = page.getByRole('dialog', { name: m.member_edit_heading() });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** Has the user's own sheet on the roster ask whether to archive them. */
async function openOwnQuestion(page: Page): Promise<Locator> {
	const sheet = await openEditSheet(page, 'Anna');
	await sheet.getByRole('button', { name: m.member_archive() }).click();
	const question = page.getByRole('dialog', { name: m.member_archive_yourself() });
	await expect(question).toBeVisible();
	return question;
}

/** Opens the sheet of a member without a user, and in it the picker, with users in every state and one with a long name. */
async function openPicker(page: Page): Promise<Locator> {
	const sheet = await openEditSheet(page, 'Sanne');
	const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
	await giveUsers(
		page,
		[
			{ id: 'user-long', name: long, preferred_username: long },
			{ id: 'user-old', name: 'Old Tom', preferred_username: 'tom' }
		],
		[{ name: 'Tom', user_id: 'user-old', archived: true }]
	);
	await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
	const picker = page.getByRole('dialog', { name: m.users_heading({ name: 'Sanne' }) });
	await expect(picker.getByText(m.users_taken_archived({ name: 'Tom' }))).toBeVisible();
	return picker;
}

/** Opens the sheet that adds a member, with a name typed and a user with a long name chosen. */
async function openSheetWithLongUser(page: Page): Promise<void> {
	const sheet = await openMemberSheet(page);
	const long = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
	await giveUsers(page, [{ id: 'user-long', name: long, preferred_username: long }]);
	await sheet.getByRole('textbox', { name: m.member_name() }).fill('Noor');
	await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
	const picker = page.getByRole('dialog', { name: m.users_heading({ name: 'Noor' }) });
	await picker.getByRole('button', { name: long }).click();
	await expect(picker).toHaveCount(0);
	await expect(sheet.getByText(m.member_user_on_add({ user: long }))).toBeVisible();
}

/** Opens the sheet that adds a member, with a name typed and a long username to wait for. */
async function openSheetWithLongUsername(
	page: Page
): Promise<{ sheet: Locator; username: string }> {
	const sheet = await openMemberSheet(page);
	const username = `“${'Wolfeschlegelsteinhausenbergerdorff'.repeat(3)}”`;
	await sheet.getByRole('textbox', { name: m.member_name() }).fill('Noor');
	await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
	const picker = page.getByRole('dialog', { name: m.users_heading({ name: 'Noor' }) });
	await picker.getByRole('textbox').fill(username);
	await picker.getByRole('button', { name: m.users_wait({ username }) }).click();
	await expect(picker).toHaveCount(0);
	await expect(sheet.getByText(m.member_waits_on_add({ username }))).toBeVisible();
	return { sheet, username };
}

/** Opens every campaign of the notebook, which are these, as the admin that the browser tests' user is. */
async function openEveryCampaign(
	page: Page,
	campaigns: Parameters<typeof giveEveryCampaign>[1]
): Promise<void> {
	await giveEveryCampaign(page, campaigns);
	await page.goto('/#/campaigns');
	await expect(page.getByRole('heading', { level: 1, name: m.all_campaigns() })).toBeVisible();
	await expect(page.getByText(m.all_campaigns_reading())).toHaveCount(0);
	await expect(page.getByRole('listitem')).toHaveCount(campaigns.length);
}

/** Opens the sheet that makes a campaign, from the list of every one. */
async function openMakeSheet(page: Page): Promise<Locator> {
	await giveEveryUser(page);
	await openEveryCampaign(page, [campaignNamed('Ember Coast')]);
	await page.getByRole('button', { name: m.campaign_make() }).click();
	const sheet = page.getByRole('dialog', { name: m.make_campaign_heading() });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** One campaign of the notebook as an admin sees it who is not part of it, with members in use, one with a long name, and an archived one. */
async function openOneCampaign(
	page: Page,
	more: Parameters<typeof campaignNamed>[1] = {}
): Promise<void> {
	await giveEveryCampaign(page, [campaignNamed('ember-coast', { name: 'Ember Coast', ...more })]);
	await giveOthersMembers(page, 'ember-coast', [
		{ name: 'Bram', user_id: 'user-bram' },
		{ name: 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3), waits_for: 'mei.lin' },
		{ name: 'Ruben', archived: true }
	]);
	await page.goto('/#/campaigns/ember-coast');
	// In the list's place on a phone, and in a pane beside it on a tablet.
	const shown = page
		.getByRole('main', { name: 'Ember Coast' })
		.or(page.getByRole('region', { name: 'Ember Coast' }));
	await expect(shown.getByRole('listitem')).toHaveCount(3);
	await settled(page);
}

/** Every campaign of the notebook and the page that leads an admin there who is part of none, on a phone and on a tablet. */
const EVERY_CAMPAIGN: State[] = [
	{
		name: 'the page of an admin who is part of no campaign',
		reach: async (page) => {
			await giveNoCampaign(page);
			await page.goto('/');
			await expect(page.getByText(m.in_no_campaign_admin())).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'every campaign of the notebook, for an admin',
		reach: (page) =>
			openEveryCampaign(page, [
				campaignNamed('Ember Coast'),
				campaignNamed('Wolfeschlegelsteinhausenbergerdorff'.repeat(3), { linked_members: 0 }),
				campaignNamed('Winter at Karst', { archived: true })
			])
	},
	{
		name: 'one campaign of the notebook, for an admin who is not part of it',
		reach: (page) => openOneCampaign(page)
	},
	{
		name: 'the sheet that corrects a member of a campaign that an admin is not part of',
		reach: async (page) => {
			await giveUsers(page);
			await openOneCampaign(page);
			await page.getByRole('button', { name: m.member_edit({ name: 'Bram' }) }).click();
			await expect(page.getByRole('dialog', { name: m.member_edit_heading() })).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'one campaign of the notebook, with what an admin did last, while it could not be read again',
		reach: async (page) => {
			await openOneCampaign(page);
			const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			await answerMemberCorrection(page, (route) => {
				const data = { id: 'member-2', name, user_id: null, waits_for: null, archived: false };
				return route.fulfill({ json: { position: 'a-position', data } });
			});
			await page.route('**/api/admin/campaigns', (route) => route.fulfill({ status: 503 }));
			await page.getByRole('button', { name: m.member_bring_back_name({ name: 'Ruben' }) }).click();
			await expect(page.getByText(m.member_in_use({ name }))).toBeVisible();
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'the question whether to archive a campaign of the notebook, for an admin',
		reach: async (page) => {
			await openOneCampaign(page);
			await page.getByRole('button', { name: m.campaign_archive() }).click();
			await expect(page.getByRole('dialog')).toContainText(m.campaign_archive_about());
			await settled(page);
		}
	},
	{
		name: 'one campaign of the notebook while it is being archived, for an admin who closed the question',
		reach: async (page) => {
			await leaveCampaignCorrectionUnanswered(page);
			await openOneCampaign(page);
			await page.getByRole('button', { name: m.campaign_archive() }).click();
			const question = page.getByRole('dialog');
			await question.getByRole('button', { name: m.campaign_archive_confirm() }).click();
			await expect(question.getByText(m.sheet_saving())).toBeVisible();
			await question.evaluate((dialog: HTMLDialogElement) => {
				dialog.close();
			});
			await expect(question).toHaveCount(0);
			await expect(page.getByRole('main').getByText(m.sheet_saving())).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'an archived campaign of the notebook, for an admin, which could not be read again',
		reach: async (page) => {
			await openOneCampaign(page, { archived: true });
			await page.route('**/api/campaigns/ember-coast/members', (route) =>
				route.fulfill({ status: 503 })
			);
			await returnToPage(page);
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'an archived campaign of the notebook, which an admin could not bring back',
		reach: async (page) => {
			await openOneCampaign(page, { archived: true });
			await answerCampaignCorrection(page, (route) => route.abort('connectionrefused'));
			await page.getByRole('button', { name: m.campaign_bring_back(), exact: true }).click();
			await expect(page.getByText(m.server_unreachable())).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'one campaign of the notebook whose roster could not be read, for an admin',
		reach: async (page) => {
			await giveEveryCampaign(page, [campaignNamed('ember-coast')]);
			await page.route('**/api/campaigns/ember-coast/members', (route) =>
				route.fulfill({ status: 503 })
			);
			await page.goto('/#/campaigns/ember-coast');
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'a notebook without a campaign, for an admin',
		reach: async (page) => {
			await openEveryCampaign(page, []);
			await expect(page.getByText(m.all_campaigns_none())).toBeVisible();
			await expect(page.getByRole('button', { name: m.campaign_make() })).toBeVisible();
		}
	},
	{
		name: 'the sheet that makes a campaign',
		reach: async (page) => {
			await openMakeSheet(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a campaign that was not made and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await page.route('**/api/campaigns', (route) =>
				route.request().method() === 'POST' ? route.abort('connectionrefused') : route.fallback()
			);
			const sheet = await openMakeSheet(page);
			await sheet.getByRole('textbox', { name: m.make_campaign_name() }).fill('Low Tide');
			await sheet.getByRole('textbox', { name: m.member_name(), exact: true }).fill('Sanne');
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			await page.getByRole('button', { name: /^Sanne Vos/ }).click();
			await sheet.getByRole('button', { name: m.make_campaign_make(), exact: true }).click();
			await expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(sheet.getByText(m.text_not_kept())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the users to choose the first member of a campaign from, over the sheet that makes it',
		reach: async (page) => {
			const sheet = await openMakeSheet(page);
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			await expect(page.getByRole('button', { name: /^Sanne Vos/ })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'every campaign of the notebook, with one that was made, while it could not be read again',
		reach: async (page) => {
			await makeCampaigns(page, [campaignNamed('Ember Coast')], false);
			const sheet = await openMakeSheet(page);
			await sheet.getByRole('textbox', { name: m.make_campaign_name() }).fill('Low Tide');
			await sheet.getByRole('textbox', { name: m.member_name(), exact: true }).fill('Sanne');
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			await page.getByRole('button', { name: /^Sanne Vos/ }).click();
			await sheet.getByRole('button', { name: m.make_campaign_make(), exact: true }).click();
			await expect(page.getByText(m.campaign_made({ name: 'Low Tide' }))).toBeVisible();
			await atRest(page);
		}
	}
];

/** A campaign's roster, on a phone and on a tablet. */
const ROSTERS: State[] = [
	{ name: "the campaign's roster", reach: openRoster },
	{
		name: "an archived campaign's roster",
		reach: async (page) => {
			await giveArchived(page);
			await openRoster(page);
			await expect(page.getByText(m.campaign_archived())).toBeVisible();
		}
	},
	{
		name: 'the sheet that adds a member',
		reach: async (page) => {
			await openMemberSheet(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a member who was not saved and whom the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await answerMember(page, (route) => route.abort('connectionrefused'));
			const sheet = await openMemberSheet(page);
			await sheet.getByRole('textbox', { name: m.member_name() }).fill('Noor');
			await sheet.getByRole('button', { name: m.sheet_add(), exact: true }).click();
			await expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(sheet.getByText(m.text_not_kept())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a member to add and a user of a long name chosen for them',
		reach: async (page) => {
			await openSheetWithLongUser(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a member to add whose user the server has not named',
		reach: async (page) => {
			await openSheetWithLongUser(page);
			await page.route('**/api/campaigns/*/users*', (route) => route.abort('connectionreset'));
			await page.reload();
			await page.getByRole('button', { name: m.member_add() }).click();
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker for a member who has no name yet',
		reach: async (page) => {
			const sheet = await openMemberSheet(page);
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			const picker = page.getByRole('dialog', { name: m.users_heading_unnamed() });
			await expect(picker.getByText('Sanne Vos')).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker for a member who has no name yet, with a username that nobody has',
		reach: async (page) => {
			const sheet = await openMemberSheet(page);
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			const picker = page.getByRole('dialog', { name: m.users_heading_unnamed() });
			await picker.getByRole('textbox').fill('nobody.here');
			await expect(picker.getByText(m.users_nobody_waits_unnamed())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a member to add who is to wait for a long username',
		reach: async (page) => {
			await openSheetWithLongUsername(page);
			await atRest(page);
		}
	},
	{
		name: 'the roster once a member was added who waits for a long username',
		reach: async (page) => {
			await answerMember(page, (route) => addMember(page, route));
			const { sheet, username } = await openSheetWithLongUsername(page);
			await sheet.getByRole('button', { name: m.sheet_add(), exact: true }).click();
			await expect(sheet).toHaveCount(0);
			await expect(page.getByText(m.member_waits({ name: 'Noor', username }))).toBeVisible();
			// The campaign is read again after it, which changes the rows.
			await expect(page.getByRole('listitem').filter({ hasText: 'Noor' })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "the sheet that corrects a member's name",
		reach: async (page) => {
			await openEditSheet(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a member who can be linked to a user',
		reach: async (page) => {
			const sheet = await openEditSheet(page, 'Sanne');
			await expect(sheet.getByText(m.member_no_user_about())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a member who was just linked to a user',
		reach: async (page) => {
			await answerMemberCorrection(page, (route) => correctMember(page, route));
			const picker = await openPicker(page);
			await picker.getByRole('button', { name: /^Sanne Vos/ }).click();
			await expect(picker).toHaveCount(0);
			await expect(
				page.getByText(m.member_linked({ name: 'Sanne', user: 'Sanne Vos' }))
			).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker of the user of a member',
		reach: async (page) => {
			await openPicker(page);
			await atRest(page);
		}
	},
	{
		name: 'the picker with a username that nobody has',
		reach: async (page) => {
			const picker = await openPicker(page);
			await picker.getByRole('textbox').fill('nobody.here');
			await expect(picker.getByText(m.users_nobody_waits({ name: 'Sanne' }))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker with a long username that nobody has, beside a user who has it in theirs',
		reach: async (page) => {
			const picker = await openPicker(page);
			await picker.getByRole('textbox').fill('Wolfeschlegelsteinhausenbergerdorff'.repeat(2));
			await expect(picker.getByRole('button', { name: /^Wait for/ })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a member who waits for a long username',
		reach: async (page) => {
			await openRoster(page);
			const username = `“${'Wolfeschlegelsteinhausenbergerdorff'.repeat(3)}”`;
			await giveMembers(page, [{ name: 'Tom', waits_for: username }]);
			await page.reload();
			await page.getByRole('button', { name: m.member_edit({ name: 'Tom' }) }).click();
			await expect(page.getByRole('dialog').getByText(username)).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker while a user is being linked',
		reach: async (page) => {
			await answerMemberCorrection(page, () => undefined);
			const picker = await openPicker(page);
			await picker.getByRole('button', { name: /^Sanne Vos/ }).click();
			await expect(picker.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the picker with a user who was not linked',
		reach: async (page) => {
			await answerMemberCorrection(page, (route) => route.abort('connectionreset'));
			const picker = await openPicker(page);
			await picker.getByRole('button', { name: /^Sanne Vos/ }).click();
			await expect(picker.getByRole('alert')).toContainText(m.server_unreachable());
			await atRest(page);
		}
	},
	{
		name: 'the picker whose users could not be read',
		reach: async (page) => {
			const sheet = await openEditSheet(page, 'Sanne');
			await page.route('**/api/campaigns/*/users*', (route) => route.abort('connectionreset'));
			await sheet.getByRole('button', { name: m.member_choose_user_name() }).click();
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the question before a user with a long name is unlinked',
		reach: async (page) => {
			await openRoster(page);
			const user = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(3);
			await giveMembers(page, [{ name: 'Tom', user_id: 'user-long' }]);
			await giveUsers(page, [{ id: 'user-long', name: user, preferred_username: user }]);
			await page.reload();
			await page.getByRole('button', { name: m.member_edit({ name: 'Tom' }) }).click();
			const sheet = page.getByRole('dialog', { name: m.member_edit_heading() });
			await expect(sheet.getByText(user).first()).toBeVisible();
			await sheet.getByRole('button', { name: m.member_unlink_name() }).click();
			await expect(
				page.getByRole('dialog', { name: m.member_unlink_question({ user }) })
			).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the question before the user archives themselves',
		reach: async (page) => {
			await openOwnQuestion(page);
			await atRest(page);
		}
	},
	{
		name: 'that question while the user is being archived',
		reach: async (page) => {
			await answerMemberCorrection(page, () => undefined);
			const question = await openOwnQuestion(page);
			await question.getByRole('button', { name: m.member_archive() }).click();
			await expect(question.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a member who is being archived',
		reach: async (page) => {
			await answerMemberCorrection(page, () => undefined);
			const sheet = await openEditSheet(page);
			await sheet.getByRole('button', { name: m.member_archive() }).click();
			await expect(sheet.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet of a member who was not archived',
		reach: async (page) => {
			await answerMemberCorrection(page, (route) => route.abort('connectionreset'));
			const sheet = await openEditSheet(page);
			await sheet.getByRole('button', { name: m.member_archive() }).click();
			await expect(sheet.getByRole('alert')).toContainText(m.server_unreachable());
			await atRest(page);
		}
	},
	{
		name: 'the roster with an archived member who is being brought back',
		reach: async (page) => {
			await answerMemberCorrection(page, () => undefined);
			await openRoster(page);
			await page.getByRole('button', { name: m.member_bring_back_name({ name: 'Ruben' }) }).click();
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the roster with an archived member of a long name who was not brought back',
		reach: async (page) => {
			await answerMemberCorrection(page, (route) => route.abort('connectionreset'));
			await openRoster(page);
			await page.getByRole('listitem').last().getByRole('button').click();
			await expect(page.getByRole('alert')).toContainText(m.server_unreachable());
			await atRest(page);
		}
	},
	{
		name: "both versions of a member's name to choose from, once someone else changed it meanwhile",
		reach: async (page) => {
			await answerMemberCorrection(page, (route) =>
				refuseAsChanged(route, { name: 'Joost van Dam' })
			);
			const sheet = await openEditSheet(page);
			await sheet.getByRole('textbox', { name: m.member_name() }).fill('Joost Hartman');
			await sheet.getByRole('button', { name: m.correct_save() }).click();
			await expect(page.getByRole('dialog', { name: m.versions_name_heading() })).toBeVisible();
			await atRest(page);
		}
	}
];

/** What an archived campaign shows, and what a user reads who has no other, on a phone and on a tablet. */
const ARCHIVED: State[] = [
	{
		name: 'the list of a user whose campaigns are all archived, at an address that leads nowhere',
		reach: async (page) => {
			await giveArchived(page, [{ id: 'winter', name: 'Winter at Karst' }]);
			await page.goto('/#/nobody');
			await expect(page.getByRole('region', { name: m.none_in_use() })).toBeVisible();
			await expect(page.getByText(m.address_not_there())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the lists of an archived campaign',
		reach: async (page) => {
			await openCampaign(page);
			await findArchived(page);
		}
	},
	{
		name: "an entity's panel in an archived campaign",
		reach: async (page) => {
			await openEntity(page, [MENTIONING, ...JOURNAL.slice(1)]);
			await findArchived(page);
		}
	},
	{
		name: 'the lists of an archived campaign that is being brought back',
		reach: async (page) => {
			await openCampaign(page);
			await findArchived(page);
			// Never answered.
			await tryToBringBack(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel in a campaign that was archived again as the user brought it back",
		reach: async (page) => {
			await openEntity(page, [MENTIONING, ...JOURNAL.slice(1)]);
			await findArchived(page);
			await tryToBringBack(page, (route) => refuseAsChanged(route, { archived: true }));
			await expect(
				page.getByText(m.campaign_archived_again()).filter({ visible: true })
			).toBeVisible();
			await atRest(page);
		}
	}
];

/** What an entity's journal shows beside its entries, on a phone and on a tablet. */
const JOURNALS: State[] = [
	{
		name: "an entity's panel while its journal is being read",
		reach: async (page) => {
			// Never answered.
			await openEntity(page, () => undefined);
			await expect(page.getByText(m.journal_reading())).toBeVisible();
		}
	},
	{
		name: "an entity's panel whose journal could not be read",
		reach: async (page) => {
			await openEntity(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByText(m.journal_not_read())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel whose journal could not be read again",
		reach: async (page) => {
			await openEntity(page);
			await page.route('**/api/campaigns/*/entities/hooded-stranger', (route) =>
				route.abort('connectionrefused')
			);
			await returnToPage(page);
			await expect(page.getByText(m.campaign_behind())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel with a journal longer than the window",
		reach: (page) =>
			openEntity(
				page,
				Array.from({ length: 20 }, (_, at) =>
					entry(at + 1, `Session ${String(at + 1)}, he was there.`)
				)
			)
	}
];

/** Opens an entity's panel, writes in its bar, and has `answer` decide what becomes of that. */
async function writeText(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await openEntity(page);
	await answerText(page, answer);
	await page.getByRole('textbox', { name: m.bar_label() }).fill('He left his cloak.\nIt is wet.');
	await page.getByRole('button', { name: m.bar_send() }).click();
}

/** Leaves a text that could not be saved. */
async function failToWrite(page: Page): Promise<void> {
	await writeText(page, (route) => route.abort('connectionrefused'));
	await expect(page.getByRole('article').getByRole('alert')).toBeVisible();
	await atRest(page);
}

/** Has the bar of the open panel ask which session it is, as a while after the latest one. */
async function haveBarAsk(page: Page): Promise<void> {
	await giveSessions(page, [LONG_AGO]);
	await returnToPage(page);
	await expect(page.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeVisible();
}

/** Has the bar of the open panel say that the session chosen there has another number since. */
async function haveBarRenumber(page: Page): Promise<void> {
	await haveBarAsk(page);
	await page.getByRole('button', { name: m.session_add({ number: 3 }) }).click();
	await giveSessions(page, [longAgo(2)]);
	await returnToPage(page);
	await expect(page.getByText(m.bar_renumbered({ before: 3, number: 2 }))).toBeVisible();
}

/** What the bar of an entity's panel shows, on a phone and on a tablet. */
const WRITINGS: State[] = [
	{
		name: "an entity's panel with a text longer than its bar shows, which mentions an entity and one still to be made",
		reach: async (page) => {
			await openEntity(page);
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await field.fill(
				`${'He left.\n'.repeat(12)}Ask @[e:hooded-stranger] at ${newMention('places', 'The Dam')}.`
			);
			await page.reload();
			await expect(field).toHaveValue(/\nAsk @The hooded stranger at @The Dam\.$/);
			await atRest(page);
		}
	},
	{
		name: "an entity's panel whose bar asks a while after the latest session, with text in it",
		reach: async (page) => {
			await openEntity(page);
			await haveBarAsk(page);
			await page.getByRole('textbox', { name: m.bar_label() }).fill('He left his cloak.');
		}
	},
	{
		name: "an entity's panel whose bar says that the chosen session has another number",
		reach: async (page) => {
			await openEntity(page);
			await haveBarRenumber(page);
		}
	},
	{
		name: "an entity's panel with text in its bar being saved",
		reach: async (page) => {
			// Never answered.
			await writeText(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{ name: "an entity's panel with a text that was not saved", reach: failToWrite },
	{
		name: "an entity's panel with a text that was not saved and that the browser does not keep",
		reach: async (page) => {
			await refuseToKeep(page);
			await failToWrite(page);
			await expect(page.getByText(m.text_not_kept())).toBeVisible();
		}
	},
	{
		name: "an entity's panel with a text whose entry was removed after it arrived",
		reach: async (page) => {
			await failToWrite(page);
			await answerAsRemoved(page);
			await page.getByRole('button', { name: m.sheet_retry() }).click();
			await expect(page.getByText(m.not_saved_text_removed())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel once a text was added",
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			const data = { ...TWO_ENTITIES[0], list_id: list.id };
			const journal = [entry(3, 'He left his cloak.\nIt is wet.', ['Zoë'])];
			await writeText(page, (route) =>
				route.fulfill({
					json: {
						position: 'a-position',
						data: { ...data, journal },
						session: latestSession(3),
						session_started: false
					}
				})
			);
			await expect(page.getByText(m.bar_added({ number: 3 }))).toBeVisible();
			await atRest(page);
		}
	}
];

/** Opens the sheet of the campaign's latest session on the front page. */
async function openSession(page: Page): Promise<void> {
	await openCampaign(page);
	await page.getByRole('button', { name: m.session_name({ number: 3 }) }).click();
	const sheet = page.getByRole('dialog', { name: m.session_name({ number: 3 }) });
	await expect(sheet.getByText(m.session_takes_entries())).toBeVisible();
	await atRest(page);
}

/** Opens the front page on a campaign with no session yet. */
async function openWithoutSession(page: Page): Promise<void> {
	await giveSessions(page, []);
	await page.goto('/');
	await expect(page.getByRole('button', { name: m.session_start({ number: 1 }) })).toBeVisible();
	await settled(page);
}

/** Chooses Start in the sheet of session 3, which then asks. */
async function askToStart(page: Page): Promise<void> {
	await openSession(page);
	await page.getByRole('button', { name: m.session_start({ number: 4 }) }).click();
	await expect(
		page.getByRole('dialog', { name: m.session_start_question({ number: 4 }) })
	).toBeVisible();
	await atRest(page);
}

/** Confirms the start of session 4, and has `answer` decide what becomes of it. */
async function start(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await askToStart(page);
	await answerStart(page, answer);
	await page.getByRole('button', { name: m.session_start({ number: 4 }) }).click();
}

/** Has the server refuse the start of session 4, with this latest session, which reads then give too. */
async function startRefused(page: Page, latest: Session | null): Promise<void> {
	const refusal = sessionMovedOn(latest);
	const body = await refusal.text();
	await start(page, async (route) => {
		await giveSessions(page, latest ? [latest] : []);
		await route.fulfill({
			status: refusal.status,
			contentType: 'application/problem+json',
			body
		});
	});
	const next = (latest?.number ?? 0) + 1;
	// The campaign has been read again since.
	await expect(
		page.getByRole('dialog').getByRole('button', { name: m.session_start({ number: next }) })
	).toBeVisible();
	await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
	await atRest(page);
}

/** Opens the page as a user who is part of no campaign, in a notebook without an admin, who has just copied their identifier. */
async function copyInNoCampaign(page: Page): Promise<void> {
	await allowCopying(page);
	await giveNoCampaign(page);
	await giveUser(page, { is_admin: false, notebook_has_admin: false });
	await page.goto('/');
	await page.getByRole('button', { name: m.not_in_roster_copy_label() }).click();
	await expect(page.getByText(m.not_in_roster_copied())).toBeVisible();
	await expect(page.locator('.active-ripple')).toHaveCount(0);
	await settled(page);
}

/**
 * Asks for an entity to be added on the front page, once `open` has opened it, and has `answer`
 * decide what becomes of that.
 *
 * @param firstEntry - Its first entry, if it has one.
 */
async function addEntity(
	page: Page,
	answer: (route: Route) => unknown,
	open: (page: Page) => Promise<void> = openCampaign,
	firstEntry = ''
): Promise<void> {
	await open(page);
	await page.route('**/api/campaigns/*/entities', (route) =>
		route.request().method() === 'POST' ? answer(route) : route.fallback()
	);
	await page.getByRole('button', { name: m.add_entity() }).click();
	const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
	await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The Ferry');
	await sheet.getByRole('textbox', { name: m.sheet_first_entry() }).fill(firstEntry);
	await sheet.getByRole('button', { name: m.sheet_add() }).click();
}

/** Waits until nothing is left of the last tap and nothing moves. */
async function atRest(page: Page): Promise<void> {
	await expect(page.locator('.active-ripple')).toHaveCount(0);
	await settled(page);
}

/**
 * Adds an entity on the page `open` opens, with this first entry if any, whose row then stays highlighted.
 *
 * @param journal - What its journal has by then.
 */
async function seeAdded(
	page: Page,
	open: (page: Page) => Promise<void>,
	firstEntry = '',
	journal = firstEntry ? [entry(3, firstEntry)] : []
): Promise<void> {
	const [list] = (await servedCampaign(page.request)).lists;
	const data = {
		id: 'ferry',
		list_id: list.id,
		title: 'The Ferry',
		summary: 'By the inn.',
		parent_id: null,
		latest_session_number: journal.at(-1)?.session_number ?? null
	};
	await holdLongTimers(page);
	const answer = async (route: Route) => {
		await giveEntities(page, [
			data,
			...TWO_ENTITIES.map((each) => ({ ...each, list_id: list.id }))
		]);
		await route.fulfill({
			status: 201,
			json: {
				position: 'a-position',
				data: { ...data, journal },
				session: firstEntry ? latestSession(3) : null,
				session_started: false
			}
		});
	};
	await addEntity(page, answer, open, firstEntry);
	await expect(page.locator('a[data-added]')).toHaveText(/The Ferry/);
	await expect(
		page.getByText(m.entity_added({ title: 'The Ferry', list: list.name }))
	).toBeVisible();
	await atRest(page);
}

/** What starting a session shows, on a phone and on a tablet. */
const STARTS: State[] = [
	{ name: 'the bar offering the first session', reach: openWithoutSession },
	{ name: "the front page's session sheet asking before it starts a session", reach: askToStart },
	{
		name: 'the session sheet while a start is being saved',
		reach: async (page) => {
			// Never answered.
			await start(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the session sheet with a start that was not saved',
		reach: async (page) => {
			await start(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the session sheet once the campaign has moved on',
		reach: (page) => startRefused(page, latestSession(6))
	},
	{
		name: 'the session sheet once the campaign has no session any more',
		reach: (page) => startRefused(page, null)
	}
];

/** Has six entities match whatever is typed. */
async function giveSixMatches(page: Page): Promise<void> {
	const lists = (await servedCampaign(page.request)).lists;
	await giveMatches(
		page,
		Array.from({ length: 6 }, (_, at) => ({
			id: `stranger-${String(at)}`,
			list_id: lists[at % lists.length]?.id ?? '',
			title: 'The hooded stranger',
			summary: '',
			parent_id: null,
			latest_session_number: at === 0 ? null : at
		}))
	);
}

/** Opens the sheet on six entities that match the title typed. */
async function openMatches(page: Page): Promise<void> {
	await openCampaign(page);
	await giveSixMatches(page);
	await page.getByRole('button', { name: m.add_entity() }).click();
	const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
	await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The hooded str');
	await expect(sheet.getByRole('listitem')).toHaveCount(6);
	await atRest(page);
}

/** Turns the sheet into writing on the last of the six, with this text. */
async function writeOnMatch(page: Page, text: string): Promise<void> {
	await openMatches(page);
	await page.getByRole('dialog').getByRole('listitem').last().getByRole('button').click();
	const sheet = page.getByRole('dialog', {
		name: m.sheet_heading_write_on({ title: 'The hooded stranger' })
	});
	await sheet.getByRole('textbox', { name: m.bar_label() }).fill(text);
	await atRest(page);
}

/** Has the text written on a match fail to be saved. */
async function failToWriteOnMatch(page: Page): Promise<void> {
	await answerText(page, (route) => route.abort('connectionrefused'));
	await writeOnMatch(page, FIRST_ENTRY);
	await page.getByRole('button', { name: m.sheet_add(), exact: true }).click();
	await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
	await atRest(page);
}

const FIRST_ENTRY = 'Moored at the far bank.\nNobody aboard.';

/** What adding an entity with a first entry shows, on a phone and on a tablet. */
const FIRST_ENTRIES: State[] = [
	{
		name: 'the sheet with a first entry and entities that match the title',
		reach: async (page) => {
			await openMatches(page);
			await page.getByRole('textbox', { name: m.sheet_first_entry() }).fill(FIRST_ENTRY);
			await expect(page.getByText(m.sheet_session({ number: 3 }))).toBeAttached();
			await atRest(page);
		}
	},
	{
		name: 'the sheet asking which session a first entry goes into',
		reach: async (page) => {
			await openMatches(page);
			await page.getByRole('textbox', { name: m.sheet_first_entry() }).fill(FIRST_ENTRY);
			await giveSessions(page, [LONG_AGO]);
			await returnToPage(page);
			await expect(page.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeVisible();
			await expect(page.getByRole('button', { name: m.sheet_add(), exact: true })).toBeDisabled();
			await atRest(page);
		}
	},
	{
		name: 'the sheet saying that the chosen session has another number',
		reach: async (page) => {
			await openMatches(page);
			await giveSessions(page, [LONG_AGO]);
			await returnToPage(page);
			await page.getByRole('button', { name: m.session_add({ number: 3 }) }).click();
			await giveSessions(page, [longAgo(2)]);
			await returnToPage(page);
			await expect(page.getByText(m.sheet_session_was({ number: 2, before: 3 }))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet while an entity is being saved with its first entry',
		reach: async (page) => {
			// Never answered.
			await addEntity(page, () => undefined, openCampaign, FIRST_ENTRY);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with an entity that was not saved, nor its first entry',
		reach: async (page) => {
			await addEntity(page, (route) => route.abort('connectionrefused'), openCampaign, FIRST_ENTRY);
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with an entity that was not saved and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await addEntity(page, (route) => route.abort('connectionrefused'), openCampaign, FIRST_ENTRY);
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await expect(page.getByText(m.text_not_kept())).toBeAttached();
			await atRest(page);
		}
	},
	{
		name: 'the main screen saying which session the first entry of an entity just added is in',
		reach: async (page) => {
			await seeAdded(page, openCampaign, FIRST_ENTRY);
			await expect(page.getByText(m.entity_added_entry({ number: 3 }))).toBeVisible();
		}
	},
	{
		name: 'the main screen saying that the first entry of an entity just added was removed since',
		reach: async (page) => {
			await seeAdded(page, openCampaign, FIRST_ENTRY, []);
			await expect(page.getByText(m.entity_added_entry_removed())).toBeVisible();
		}
	}
];

/** Long enough to scroll beside another one like it, on every size of screen. */
const LONG_TEXT = Array.from({ length: 12 }, () => 'He pays in old coins that nobody knows.').join(
	'\n'
);

/** What someone sees who changed what they typed after a save that had arrived, on a phone and on a tablet. */
const CHOICES: State[] = [
	{
		name: 'both texts to choose from, one with a mention, once an earlier try turns out to have arrived',
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await openEntity(page);
			await answerText(page, loseFirstAnswer({ ...TWO_ENTITIES[0], list_id: list.id }));
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await field.fill(LONG_TEXT);
			await page.getByRole('button', { name: m.bar_send() }).click();
			await expect(page.getByRole('article').getByRole('alert')).toBeVisible();
			await field.fill(`${LONG_TEXT}\nOr so @[e:hooded-stranger] says.`);
			await page.getByRole('button', { name: m.bar_send() }).click();
			await expect(page.getByRole('dialog', { name: m.both_heading() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'both entities to choose from, one mentioning an entity still to be made, once an earlier try turns out to have added one',
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await addEntity(
				page,
				loseFirstAnswer({ id: 'ferry', list_id: list.id }),
				openCampaign,
				LONG_TEXT
			);
			await page
				.getByRole('textbox', { name: m.sheet_title() })
				.fill('The Ferry at the Bend of the River');
			await page
				.getByRole('textbox', { name: m.sheet_first_entry() })
				.fill(`Near ${newMention(list.id, 'The Dam')}.\n${LONG_TEXT}`);
			await page.getByRole('button', { name: m.sheet_retry() }).click();
			const choice = page.getByRole('dialog', { name: m.both_heading() });
			await expect(
				choice.getByText(`The Dam${m.mention_not_made()}`, { exact: true })
			).toBeVisible();
			await atRest(page);
		}
	}
];

/** What writing on an entity that matches shows. */
const WRITINGS_ON_MATCH: State[] = [
	{
		name: 'the sheet turned into writing on an entity, with no text yet',
		reach: (page) => writeOnMatch(page, '')
	},
	{
		name: 'the sheet writing on an entity, asking which session the text goes into',
		reach: async (page) => {
			await writeOnMatch(page, FIRST_ENTRY);
			await giveSessions(page, [LONG_AGO]);
			await returnToPage(page);
			await expect(page.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a text for an entity that was not saved',
		reach: failToWriteOnMatch
	},
	{
		name: 'the sheet with a text for an entity whose entry was removed after it arrived',
		reach: async (page) => {
			await failToWriteOnMatch(page);
			await answerAsRemoved(page);
			await page.getByRole('button', { name: m.sheet_retry() }).click();
			const said = m.not_saved_match_removed({ title: 'The hooded stranger' });
			await expect(page.getByText(said)).toBeVisible();
			await atRest(page);
		}
	}
];

/** Opens the sheet that corrects an entity, changes both its fields, and has `answer` decide what becomes of saving that. */
async function correctEntity(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await openEntity(page);
	await answerCorrection(page, answer);
	await chooseToChange(page);
	const sheet = page.getByRole('dialog', { name: m.correct_heading() });
	await sheet.getByRole('textbox', { name: m.correct_title() }).fill('The hooded woman');
	await sheet.getByRole('textbox', { name: m.correct_summary() }).fill('Pays in new coins now.');
	await sheet.getByRole('button', { name: m.correct_save() }).click();
}

/** Leaves a correction that met someone else's. */
async function refuseCorrection(page: Page): Promise<void> {
	await correctEntity(page, (route) =>
		refuseAsChanged(route, { title: 'The man with the coins', summary: 'Gone by morning.' })
	);
	await expect(page.getByRole('dialog', { name: m.versions_both_heading() })).toBeVisible();
	await atRest(page);
}

/** What the sheet that corrects an entity shows, and the panel that asks what to correct, on a phone and on a tablet. */
const CORRECTIONS: State[] = [
	{
		name: "the sheet with an entity's title and summary to correct",
		reach: async (page) => {
			await openEntity(page);
			await chooseToChange(page);
			await expect(page.getByRole('dialog', { name: m.correct_heading() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'both versions to choose from, once a correction met that of someone else',
		reach: refuseCorrection
	},
	{
		name: 'the sheet with a correction that someone else came before, the choice closed',
		reach: async (page) => {
			await refuseCorrection(page);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet while a correction is being saved',
		reach: async (page) => {
			// Never answered.
			await correctEntity(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a correction that was not saved and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await correctEntity(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel that asks what to change, with an entry that mentions an entity",
		reach: async (page) => {
			await openEntity(page, [MENTIONING, ...JOURNAL.slice(1)]);
			await page.getByRole('button', { name: m.panel_edit() }).click();
			await expect(page.getByText(m.panel_edit_what())).toBeVisible();
			await atRest(page);
		}
	}
];

/** Opens the sheet that corrects an entity's entry of session 1, replaces its text, and has `answer` decide what becomes of saving that. */
async function correctEntry(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await openEntity(page);
	await answerEntryCorrection(page, answer);
	const name = m.entry_correct_session({ number: 1 });
	await chooseToChange(page, name);
	const sheet = page.getByRole('dialog', { name });
	await sheet.getByRole('textbox', { name: m.correct_entry_text() }).fill('He paid for our rooms.');
	await sheet.getByRole('button', { name: m.correct_save() }).click();
}

/** Empties the open panel's entry of session 1 and chooses Save, which asks whether to remove it. */
async function emptyEntry(page: Page): Promise<void> {
	const name = m.entry_correct_session({ number: 1 });
	await chooseToChange(page, name);
	const sheet = page.getByRole('dialog', { name });
	await sheet.getByRole('textbox', { name: m.correct_entry_text() }).fill('');
	await sheet.getByRole('button', { name: m.correct_save() }).click();
	await expect(page.getByRole('dialog', { name: m.remove_entry_question() })).toBeVisible();
}

/** Leaves a corrected entry that met someone else's text. */
async function refuseEntryCorrection(page: Page): Promise<void> {
	await correctEntry(page, (route) =>
		refuseAsChanged(route, {
			text: 'Met him at @[e:old-mill].\n\nHe paid for the horses.',
			mentioned_entities: [{ id: 'old-mill', title: 'The Old Mill' }]
		})
	);
	const versions = page.getByRole('dialog', { name: m.versions_entry_heading() });
	await expect(versions.getByText('The Old Mill')).toBeVisible();
	await atRest(page);
}

/** What the sheet that corrects an entry shows, on a phone and on a tablet. */
const ENTRY_CORRECTIONS: State[] = [
	{
		name: 'the sheet with the text of an entry to correct, which mentions an entity',
		reach: async (page) => {
			await openEntity(page, [MENTIONING, ...JOURNAL.slice(1)]);
			const name = m.entry_correct_session({ number: 1 });
			await chooseToChange(page, name);
			const text = page.getByRole('dialog', { name }).getByRole('textbox');
			await expect(text).toHaveValue('Met him at @The Old Mill.');
			await atRest(page);
		}
	},
	{
		name: 'both versions of an entry to choose from, once someone else changed it meanwhile',
		reach: refuseEntryCorrection
	},
	{
		name: 'both versions of an entry to choose from, once someone else changed one that is to be removed',
		reach: async (page) => {
			await openEntity(page);
			await answerEntryCorrection(page, (route) =>
				refuseAsChanged(route, { text: 'He paid for the horses.', mentioned_entities: [] })
			);
			await emptyEntry(page);
			await page.getByRole('button', { name: m.remove_entry(), exact: true }).click();
			await expect(page.getByRole('button', { name: m.versions_entry_remove() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a corrected entry that someone else changed meanwhile, the choice closed',
		reach: async (page) => {
			await refuseEntryCorrection(page);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet that asks whether to remove an entry',
		reach: async (page) => {
			await openEntity(page);
			await emptyEntry(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet while a corrected entry is being saved',
		reach: async (page) => {
			// Never answered.
			await correctEntry(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with a corrected entry that was not saved and that the browser does not keep',
		reach: async (page) => {
			await refuseToKeep(page);
			await correctEntry(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel saying that a corrected entry is not saved, once the entry was removed",
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await correctEntry(page, async (route) => {
				await giveJournal(page, { ...TWO_ENTITIES[0], list_id: list.id }, JOURNAL.slice(1));
				await refuseAsChanged(route, { text: '', mentioned_entities: [] });
			});
			const versions = page.getByRole('dialog', { name: m.versions_entry_removed_heading() });
			await expect(versions).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(versions).toHaveCount(0);
			await page.keyboard.press('Escape');
			await expect(page.getByText(m.entry_correction_waits({ number: 1 }))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel saying that an entry was removed",
		reach: async (page) => {
			await openEntity(page, [entry(1, 'He paid for our rooms.', ['Joost'])]);
			const [list] = (await servedCampaign(page.request)).lists;
			const stranger = { ...TWO_ENTITIES[0], list_id: list.id };
			await answerEntryCorrection(page, async (route) => {
				await giveJournal(page, stranger, []);
				await route.fulfill({
					json: { position: 'a-position', data: { ...stranger, journal: [] } }
				});
			});
			await emptyEntry(page);
			await page.getByRole('button', { name: m.remove_entry() }).click();
			await expect(page.getByText(m.entry_removed({ number: 1 }))).toBeVisible();
			await atRest(page);
		}
	}
];

/** Opens the menu under More, and chooses its one choice. */
async function openMove(page: Page): Promise<void> {
	await page.getByRole('button', { name: m.panel_more() }).click();
	await page.getByRole('button', { name: m.move_heading() }).click();
	await expect(page.getByRole('dialog', { name: m.move_heading() })).toBeVisible();
}

/** Moves an entity to the campaign's second list, and has `answer` decide what becomes of that. Gives that list. */
async function moveEntity(
	page: Page,
	answer: (route: Route, to: string) => unknown
): Promise<{ id: string; name: string }> {
	const [, to] = (await servedCampaign(page.request)).lists;
	if (!to) throw new Error('the campaign has one list');
	await openEntity(page);
	await answerCorrection(page, (route) => answer(route, to.id));
	await openMove(page);
	await page.getByRole('dialog').getByRole('button', { name: to.name }).click();
	return to;
}

/** Has the reads after a move give the first entity in another list than the second one. */
async function giveMoved(page: Page, list: string): Promise<void> {
	const [first] = (await servedCampaign(page.request)).lists;
	const [moved, stayed] = TWO_ENTITIES;
	await giveEntities(page, [
		{ ...moved, list_id: list },
		{ ...stayed, list_id: first.id }
	]);
	await giveJournal(page, { ...moved, list_id: list }, JOURNAL);
}

/** What moving an entity to another list shows, on a phone and on a tablet. */
const MOVES: State[] = [
	{
		name: "an entity's panel whose list is archived",
		reach: async (page) => {
			await openEntity(page);
			const [first] = (await servedCampaign(page.request)).lists;
			await giveLists(page, [listNamed('Places'), { ...first, place: 2, archived: true }]);
			await returnToPage(page);
			await expect(page.getByText(m.panel_list_archived({ list: first.name }))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the menu under More',
		reach: async (page) => {
			await openEntity(page);
			await page.getByRole('button', { name: m.panel_more() }).click();
			await expect(page.getByRole('button', { name: m.move_heading() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with the lists to move an entity to',
		reach: async (page) => {
			await openEntity(page);
			await openMove(page);
			await atRest(page);
		}
	},
	{
		name: 'the sheet while an entity is being moved',
		reach: async (page) => {
			// Never answered.
			await moveEntity(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet saying that an entity was moved by someone else meanwhile',
		reach: async (page) => {
			const last = (await servedCampaign(page.request)).lists.at(-1);
			if (!last) throw new Error('the campaign has no list');
			await moveEntity(page, async (route) => {
				await giveMoved(page, last.id);
				await refuseAsChanged(route, { list_id: last.id });
			});
			const sheet = page.getByRole('dialog');
			await expect(sheet.getByRole('alert')).toContainText(m.move_met({ list: last.name }));
			await atRest(page);
		}
	},
	{
		name: "an entity's panel saying where it was moved to",
		reach: async (page) => {
			const to = await moveEntity(page, async (route, list_id) => {
				await giveMoved(page, list_id);
				await route.fulfill({
					json: {
						position: 'another-position',
						data: { ...TWO_ENTITIES[0], list_id, journal: JOURNAL }
					}
				});
			});
			await expect(page.getByText(m.move_done({ list: to.name }))).toBeVisible();
			await atRest(page);
		}
	}
];

/** Types an @ and more in a field, which offers six entities, and goes to the second. */
async function askForMention(field: Locator): Promise<void> {
	const page = field.page();
	await field.pressSequentially('Ask @the');
	const offered = page.getByRole('listbox').getByRole('option');
	await expect(offered.filter({ hasText: '@' })).toHaveCount(6);
	await field.press('ArrowDown');
	await field.press('ArrowDown');
	await expect(offered.nth(1)).toHaveAttribute('aria-selected', 'true');
	await atRest(page);
}

/** Types an @ and a name that no title matches, which can become an entity in each list, and goes to the last. */
async function askForNew(field: Locator): Promise<void> {
	const page = field.page();
	await giveMatches(page, []);
	await field.pressSequentially('Ask @the dam');
	const last = page.getByRole('listbox').getByRole('option').last();
	await expect(last).toHaveAccessibleName(/^Create “the dam” in /);
	await field.press('ArrowUp');
	await expect(last).toHaveAttribute('aria-selected', 'true');
	await atRest(page);
}

/** Has the bar of the open panel offer six entities. */
async function askInBar(page: Page): Promise<void> {
	await giveSixMatches(page);
	await askForMention(page.getByRole('textbox', { name: m.bar_label() }));
}

/** What a sheet and the panel's bar offer for an @, on a phone, above its keyboard and on a tablet. */
const MENTIONS: State[] = [
	{
		name: 'the sheet with entities to mention, and those that match the title',
		reach: async (page) => {
			await openMatches(page);
			await askForMention(
				page.getByRole('dialog').getByRole('textbox', { name: m.sheet_first_entry() })
			);
		}
	},
	{
		name: 'the sheet that writes on an entity, with entities to mention',
		reach: async (page) => {
			await writeOnMatch(page, '');
			await askForMention(page.getByRole('dialog').getByRole('textbox', { name: m.bar_label() }));
		}
	},
	{
		name: 'the sheet that corrects an entry, with entities to mention',
		reach: async (page) => {
			await openEntity(page);
			await giveSixMatches(page);
			await chooseToChange(page, m.entry_correct_session({ number: 3 }));
			const field = page.getByRole('dialog').getByRole('textbox', { name: m.correct_entry_text() });
			await field.press('ControlOrMeta+End');
			await field.press('Enter');
			await askForMention(field);
		}
	},
	{
		name: 'both versions of an entry to choose from, with entities to mention',
		reach: async (page) => {
			await refuseEntryCorrection(page);
			await giveSixMatches(page);
			await askForMention(page.getByRole('textbox', { name: m.both_yours() }));
		}
	},
	{
		name: "an entity's panel with entities to mention in its bar",
		reach: async (page) => {
			await openEntity(page);
			await askInBar(page);
		}
	},
	{
		name: "an entity's panel with entities to mention in its bar, which asks which session it is",
		reach: async (page) => {
			await openEntity(page);
			await haveBarAsk(page);
			await askInBar(page);
		}
	},
	{
		name: "an entity's panel with entities to mention in its bar, whose text was not saved and is not kept",
		reach: async (page) => {
			await refuseToKeep(page);
			await failToWrite(page);
			await askInBar(page);
		}
	},
	{
		name: 'the sheet that corrects an entry, with lists to make an entity in',
		reach: async (page) => {
			await openEntity(page);
			await chooseToChange(page, m.entry_correct_session({ number: 3 }));
			const field = page.getByRole('dialog').getByRole('textbox', { name: m.correct_entry_text() });
			await field.press('ControlOrMeta+End');
			await field.press('Enter');
			await askForNew(field);
		}
	},
	{
		name: "an entity's panel with lists to make an entity in above its bar",
		reach: async (page) => {
			await openEntity(page);
			await askForNew(page.getByRole('textbox', { name: m.bar_label() }));
		}
	}
];

const STATES: State[] = [
	{
		name: 'the sheet with a member to add and a user of a long name chosen for them, above an on-screen keyboard',
		reach: async (page) => {
			await page.setViewportSize({ width: 411, height: 334 });
			await openSheetWithLongUser(page);
			await atRest(page);
		}
	},
	...MENTIONS,
	...MENTIONS.map(({ name, reach }) => ({
		name: `${name}, above an on-screen keyboard`,
		reach: async (page: Page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await reach(page);
		}
	})),
	...STARTS,
	...MOVES,
	{
		name: 'the main screen saying that an entity was not moved',
		reach: async (page) => {
			const answer = Promise.withResolvers();
			await moveEntity(page, async (route) => {
				await answer.promise;
				await route.fulfill({ status: 503 });
			});
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await page.goBack();
			await expect(page.getByRole('article')).toHaveCount(0);
			answer.resolve(undefined);
			await expect(page.getByText(m.move_failed({ title: 'The hooded stranger' }))).toBeVisible();
			await atRest(page);
		}
	},
	...CORRECTIONS,
	...CORRECTIONS.slice(0, 3).map(({ name, reach }) => ({
		name: `${name}, above an on-screen keyboard`,
		reach: async (page: Page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await reach(page);
		}
	})),
	{
		name: 'the main screen saying that a correction is not saved',
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await refuseCorrection(page);
			// The choice, and then the sheet under it.
			await page.keyboard.press('Escape');
			await page.keyboard.press('Escape');
			await page.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
			await expect(
				page.getByText(m.correction_not_saved({ title: 'The hooded stranger' }))
			).toBeVisible();
			await atRest(page);
		}
	},
	...ENTRY_CORRECTIONS,
	...ENTRY_CORRECTIONS.slice(0, 5).map(({ name, reach }) => ({
		name: `${name}, above an on-screen keyboard`,
		reach: async (page: Page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await reach(page);
		}
	})),
	{
		name: 'the main screen saying that a corrected entry is not saved',
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await refuseEntryCorrection(page);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog')).toHaveCount(1);
			await page.keyboard.press('Escape');
			await page.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
			const about = { title: 'The hooded stranger', number: 1 };
			await expect(page.getByText(m.entry_correction_not_saved(about))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the main screen with a corrected entry of an entity that is gone',
		reach: async (page) => {
			await refuseEntryCorrection(page);
			await giveEntities(page, []);
			await returnToPage(page);
			await expect(page.getByRole('article')).toHaveCount(0);
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog')).toHaveCount(1);
			await page.keyboard.press('Escape');
			const about = { title: 'The hooded stranger', number: 1 };
			const name = m.entry_correction_left_over(about);
			await expect(page.getByRole('textbox', { name })).toBeVisible();
			await atRest(page);
		}
	},
	...WRITINGS_ON_MATCH,
	...WRITINGS_ON_MATCH.slice(0, 2).map(({ name, reach }) => ({
		name: `${name}, above an on-screen keyboard`,
		reach: async (page: Page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await reach(page);
		}
	})),
	{
		name: 'the main screen saying that a text written in the sheet is not saved',
		reach: async (page) => {
			await failToWriteOnMatch(page);
			await page.keyboard.press('Escape');
			await expect(
				page.getByText(m.sheet_text_not_saved({ title: 'The hooded stranger' }))
			).toBeVisible();
			await atRest(page);
		}
	},
	...FIRST_ENTRIES,
	...FIRST_ENTRIES.slice(0, 2).map(({ name, reach }) => ({
		name: `${name}, above an on-screen keyboard`,
		reach: async (page: Page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await reach(page);
		}
	})),
	{
		name: 'the page of a user who is part of no campaign, who copied their identifier',
		reach: copyInNoCampaign
	},
	{
		name: 'the page of a user who was put out of the campaign, with a text they had typed',
		reach: async (page) => {
			await openEntity(page);
			await page
				.getByRole('textbox', { name: m.bar_label() })
				.fill('He left his cloak.\nIt is wet.');
			await giveNoCampaign(page);
			await giveUser(page, { is_admin: false, notebook_has_admin: false });
			await returnToPage(page);
			await expect(page.getByText(m.in_no_campaign())).toBeVisible();
			await expect(page.getByRole('button', { name: m.text_throw_away() })).toBeVisible();
			await atRest(page);
		}
	},
	{ name: "the campaign's first list", reach: openCampaign },
	{ name: "the panel of one of the campaign's entities", reach: (page) => openEntity(page) },
	...JOURNALS,
	...WRITINGS,
	...CHOICES,
	{
		name: 'the main screen saying that a text is not saved',
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			await failToWrite(page);
			await page.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
			await expect(
				page.getByText(m.text_not_saved({ title: 'The hooded stranger' }))
			).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the main screen with a text about an entity that is gone',
		reach: async (page) => {
			await openEntity(page);
			await page
				.getByRole('textbox', { name: m.bar_label() })
				.fill('He left his cloak.\nIt is wet.');
			await giveEntities(page, []);
			await returnToPage(page);
			await expect(page.getByRole('button', { name: m.text_throw_away() })).toBeVisible();
			await atRest(page);
		}
	},
	{ name: "the sheet of the campaign's latest session", reach: openSession },
	{
		name: 'the sheet with entities that match the title',
		reach: openMatches
	},
	{
		name: 'the sheet with entities that match the title, above an on-screen keyboard',
		reach: async (page) => {
			// What a keyboard left of the page on the owner's phone (#548).
			await page.setViewportSize({ width: 411, height: 334 });
			await openMatches(page);
		}
	},
	{
		name: 'the sheet while an entity is being saved',
		reach: async (page) => {
			// Never answered.
			await addEntity(page, () => undefined);
			await expect(page.getByText(m.sheet_saving())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the sheet with an entity that was not saved',
		reach: async (page) => {
			await addEntity(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the main screen saying that an entity is not saved',
		reach: async (page) => {
			await addEntity(page, (route) => route.abort('connectionrefused'));
			await expect(page.getByRole('button', { name: m.sheet_retry() })).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(page.getByText(m.entity_not_saved({ title: 'The Ferry' }))).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the main screen saying that an entity was added, its row highlighted',
		reach: async (page) => {
			await seeAdded(page, openCampaign);
		}
	},
	{
		name: 'an address with no entity to show',
		reach: async (page) => {
			await giveSessions(page, [latestSession(3)]);
			await page.goto('/#/nobody');
			await expect(page.getByText(m.address_not_there())).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'an address of three parts, which no route has',
		reach: async (page) => {
			await page.goto('/#/a/b/c');
			await expect(page.getByRole('link', { name: m.open_notebook() })).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'the campaign being read',
		reach: async (page) => {
			// Never answered.
			await page.route('**/api/campaigns', () => undefined);
			await page.goto('/');
			await expect(page.getByText(m.campaign_reading())).toBeVisible();
		}
	},
	{
		name: 'the alert that the campaign could not be read',
		reach: async (page) => {
			await page.route('**/api/campaigns', (route) => route.abort('connectionrefused'));
			await page.goto('/');
			await expect(page.getByRole('button', { name: m.campaign_try_again() })).toBeVisible();
		}
	},
	{
		name: 'the campaign being read again',
		reach: async (page) => {
			await page.route('**/api/campaigns', (route) => route.abort('connectionrefused'));
			await page.goto('/');
			const again = page.getByRole('button', { name: m.campaign_try_again() });
			await expect(again).toBeVisible();
			// Never answered.
			await page.route('**/api/campaigns', () => undefined);
			await again.click();
			await expect(page.getByText(m.campaign_reading())).toBeVisible();
			await expect(again).toBeVisible();
			await expect(page.locator('.active-ripple')).toHaveCount(0);
			await settled(page);
		}
	},
	{
		name: 'the campaign shown while it cannot be read again',
		reach: async (page) => {
			await openCampaign(page);
			await page.route('**/api/campaigns', (route) => route.abort('connectionrefused'));
			await returnToPage(page);
			await expect(page.getByText(m.campaign_behind())).toBeVisible();
			await settled(page);
		}
	},
	{
		name: 'the open menu',
		reach: async (page) => {
			await openCampaign(page);
			await openMenu(page);
			await expect(page.getByRole('status')).not.toBeEmpty();
		}
	},
	{
		name: 'the alert that logging out is not possible',
		reach: async (page) => {
			await openCampaign(page);
			await openMenu(page);
			// The developer's fixed name has no logout (playwright.config.ts).
			await page.getByRole('button', { name: m.log_out() }).click();
			await expect(page.getByRole('alert')).toHaveText(m.log_out_not_possible());
		}
	},
	{
		name: "the campaign's second list, once its tab is chosen",
		reach: async (page) => {
			const [, second] = (await servedCampaign(page.request)).lists;
			if (!second) throw new Error('the campaign has one list');
			await giveEntities(
				page,
				TWO_ENTITIES.map((each) => ({ ...each, list_id: second.id }))
			);
			await giveSessions(page, [latestSession(3)]);
			await page.goto('/');
			await chooseList(page, second.name);
			await expect(page.getByRole('list', { name: second.name })).toBeVisible();
		}
	},
	{
		name: 'a list with no entity in it',
		reach: async (page) => {
			const last = (await servedCampaign(page.request)).lists.at(-1);
			if (!last) throw new Error('the campaign has no list');
			await openCampaign(page);
			await chooseList(page, last.name);
			await expect(page.getByText(m.list_empty({ list: last.name }))).toBeVisible();
		}
	},
	...JUST_OPENED,
	...EVERY_CAMPAIGN,
	...ROSTERS,
	...SETUPS,
	...ARCHIVED,
	{
		name: 'the sheet with a title and no first entry, asking a while after the latest session',
		reach: async (page) => {
			await openCampaign(page, LONG_AGO);
			await page.getByRole('button', { name: m.add_entity() }).click();
			const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
			await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The Ferry');
			await expect(sheet.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel with a long title",
		reach: async (page) => {
			const [list] = (await servedCampaign(page.request)).lists;
			const title = 'Carry the salt tithe to Château Vellemont before the first frost sets in';
			await giveEntities(page, [{ ...TWO_ENTITIES[0], list_id: list.id, title }]);
			await giveSessions(page, [latestSession(3)]);
			await page.goto('/#/hooded-stranger');
			await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: "an entity's panel with no entry",
		reach: async (page) => {
			await openEntity(page, []);
			await expect(page.getByText(m.panel_no_entries())).toBeVisible();
			await atRest(page);
		}
	},
	{
		name: 'the notice that the login has ended',
		reach: async (page) => {
			await openCampaign(page);
			// What the server answers once a login has ended.
			await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));
			await returnToPage(page);
			await expect(page.getByRole('link', { name: m.login_again() })).toBeVisible();
		}
	},
	{
		name: 'the notice that someone has logged out',
		reach: async (page) => {
			// What the notebook's own login answers; the browser tests run the developer's fixed name.
			await page.route('**/api/logout', (route) => route.fulfill({ status: 204 }));
			await openCampaign(page);
			await openMenu(page);
			await page.getByRole('button', { name: m.log_out() }).click();
			await expect(page.getByRole('alert')).toContainText(m.logged_out());
		}
	}
];

for (const { name, reach } of STATES) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`${name} meets the quality floor in ${scheme}`, { tag: '@large' }, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await reach(page);

			expect(await smallTargets(page), 'touch targets').toEqual([]);
			expect(await smallFields(page), 'fields').toEqual([]);
			expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);
			expect(await focusWithoutRing(page), 'keyboard focus').toEqual([]);
		});
	}

	test(`${name} keeps still under reduced motion`, { tag: '@large' }, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await reach(page);
		// Focus moving runs m3-svelte's focus animation, which a still page would not show.
		expect(await focusWithoutRing(page), 'keyboard focus').toEqual([]);

		expect(await movingUnderReducedMotion(page)).toEqual([]);
	});
}

// The tablet layout, from 840 px: the list beside the entity (#341).
const TABLET_STATES: State[] = [
	...STARTS.map(({ name, reach }) => ({ name: `a tablet with ${name}`, reach })),
	{
		name: "a tablet with the campaign's first list, before an entity is chosen",
		reach: openCampaign
	},
	{
		name: "a tablet with one of the campaign's entities chosen",
		reach: (page) => openEntity(page)
	},
	...[
		...JUST_OPENED,
		...EVERY_CAMPAIGN,
		...ROSTERS,
		...SETUPS,
		...ARCHIVED,
		...FIRST_ENTRIES,
		...JOURNALS,
		...WRITINGS,
		...CHOICES,
		...CORRECTIONS,
		...ENTRY_CORRECTIONS,
		...MENTIONS,
		...MOVES
	].map(({ name, reach }) => ({
		name: `a tablet with ${name}`,
		reach
	})),
	{ name: "a tablet with the sheet of the campaign's latest session", reach: openSession },
	{
		name: 'a tablet with an entity chosen and another just added, both rows marked',
		reach: async (page) => {
			await seeAdded(page, openEntity);
		}
	},
	{
		name: 'a tablet with the page of a user who is part of no campaign, who copied their identifier',
		reach: copyInNoCampaign
	}
];

test.describe('from 840 px wide', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	for (const { name, reach } of TABLET_STATES) {
		for (const scheme of ['light', 'dark'] as const) {
			test(`${name} meets the quality floor in ${scheme}`, { tag: '@large' }, async ({ page }) => {
				await page.emulateMedia({ colorScheme: scheme });
				await reach(page);

				expect(await smallTargets(page), 'touch targets').toEqual([]);
				expect(await smallFields(page), 'fields').toEqual([]);
				expect(await accessibilityProblems(page), 'axe, WCAG AA').toEqual([]);
				expect(await focusWithoutRing(page), 'keyboard focus').toEqual([]);
			});
		}

		test(`${name} keeps still under reduced motion`, { tag: '@large' }, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await reach(page);
			// Focus moving runs m3-svelte's focus animation, which a still page would not show.
			expect(await focusWithoutRing(page), 'keyboard focus').toEqual([]);

			expect(await movingUnderReducedMotion(page)).toEqual([]);
		});
	}
});
