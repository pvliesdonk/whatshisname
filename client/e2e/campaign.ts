// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The campaign on the front page, for the browser tests. The campaign and its
// lists are the real server's. Its entities can be given by the test, because
// every test shares one database, also those of the other engine: an entity one
// of them adds shows in the others, at any moment.

import type { APIRequestContext, Page, Route } from '@playwright/test';
import type { components } from '#lib/api/generated/schema.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry, leaveForLowTide, saltRoad } from '../tests/support/campaign.ts';
import {
	changedSince,
	listNameTaken,
	noSuchCampaign,
	savedAndRemoved,
	savedBefore
} from '../tests/support/problems.ts';

/** The developer's fixed name the tests' servers run with: an admin, and a member of the campaign that scripts/developer_server.py makes. */
export const TESTS_USER = 'dev';

type Schemas = components['schemas'];

/** The campaign that the script made before the server listened, with its lists in order. */
export interface ServedCampaign {
	id: string;
	name: string;
	/** Never empty: a campaign starts with five lists. */
	lists: [Schemas['List'], ...Schemas['List'][]];
}

/** Asks the server for its campaign and the lists in it. */
export async function servedCampaign(request: APIRequestContext): Promise<ServedCampaign> {
	const campaigns = (await (
		await request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const campaign = campaigns.data[0];
	if (!campaign) throw new Error('the server has no campaign');
	const lists = (await (
		await request.get(`/api/campaigns/${campaign.id}/lists`)
	).json()) as Schemas['Answer_list_List__'];
	const [first, ...rest] = lists.data;
	if (!first) throw new Error('the campaign has no lists');
	return { id: campaign.id, name: campaign.name, lists: [first, ...rest] };
}

/** What the address of the server's campaign has after the page's own, or with an entity that entity's. */
export async function addressOf(page: Page, entity?: string): Promise<string> {
	const { id } = await servedCampaign(page.request);
	return `#/${id}${entity === undefined ? '' : `/${entity}`}`;
}

/** Makes this page's user part of these campaigns too, which come after the server's. */
export async function giveCampaigns(
	page: Page,
	others: readonly Schemas['Campaign'][]
): Promise<void> {
	const { position, data } = (await (
		await page.request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const json: Schemas['Answer_list_Campaign__'] = { position, data: [...data, ...others] };
	await page.route('**/api/campaigns', (route) => route.fulfill({ json }));
}

/**
 * Makes this page's user part of a second campaign too, Low Tide, which comes after the server's
 * and has one list, one entity and no session. As the newest it opens where an address names no
 * campaign, unless the server's was open last. To be called after what gives the parts of a campaign.
 *
 * @returns The entity's address, as `addressOf` gives one, its title, and the campaign.
 */
export async function giveLowTide(
	page: Page
): Promise<{ address: string; title: string; campaign: Schemas['Campaign'] }> {
	const lowTide = saltRoad();
	leaveForLowTide(lowTide);
	const [entity] = lowTide.entities;
	const [campaign] = lowTide.campaigns;
	if (!entity || !campaign) throw new Error('Low Tide has no entity');
	const { id } = await servedUser(page.request);
	const members = lowTide.members.map((each) => ({ ...each, user_id: each.user_id && id }));
	const parts = {
		lists: lowTide.lists,
		entities: lowTide.entities,
		sessions: [],
		members,
		[`entities/${entity.id}`]: { ...entity, journal: [] }
	};
	await giveCampaigns(page, [campaign]);
	for (const [part, json] of Object.entries(parts))
		await page.route(`**/api/campaigns/${campaign.id}/${part}`, (route) =>
			route.fulfill({ json: { position: 'a-position', data: json } })
		);
	return { address: `#/${campaign.id}/${entity.id}`, title: entity.title, campaign };
}

/**
 * Answers this page's read of the campaign's entities with these, in this order, and its read
 * of each by itself with an empty journal, unless `giveJournal` comes after. Adding one is not a read.
 */
export async function giveEntities(
	page: Page,
	entities: readonly Schemas['Entity'][]
): Promise<void> {
	const json: Schemas['Answer_list_Entity__'] = { position: 'a-position', data: [...entities] };
	await page.route('**/api/campaigns/*/entities', (route) =>
		route.request().method() === 'GET' ? route.fulfill({ json }) : route.fallback()
	);
	for (const entity of entities) await giveJournal(page, entity, []);
}

/** Answers this page's read of one entity with that entity and these entries, in this order. */
export async function giveJournal(
	page: Page,
	entity: Schemas['Entity'],
	journal: readonly Schemas['Entry'][]
): Promise<void> {
	const json: Schemas['Answer_EntityWithJournal_'] = {
		position: 'a-position',
		data: { ...entity, journal: [...journal] }
	};
	await page.route(`**/api/campaigns/*/entities/${entity.id}`, (route) => route.fulfill({ json }));
}

/** Answers this page's question which titles match, whatever is typed, with these, in this order. */
export async function giveMatches(
	page: Page,
	entities: readonly Schemas['Entity'][]
): Promise<void> {
	const json: Schemas['Answer_list_Entity__'] = { position: 'a-position', data: [...entities] };
	await page.route('**/api/campaigns/*/title_matches?*', (route) => route.fulfill({ json }));
}

/** Answers this page's read of the campaign's lists with these, in this order. Adding or correcting one is not a read: `answerList` and `answerListCorrection` say what becomes of that. */
export async function giveLists(page: Page, lists: readonly Schemas['List'][]): Promise<void> {
	const json: Schemas['Answer_list_List__'] = { position: 'a-position', data: [...lists] };
	await page.route('**/api/campaigns/*/lists', (route) =>
		route.request().method() === 'GET' ? route.fulfill({ json }) : route.fallback()
	);
}

/** A list in use of this name, to give the page. */
export const listNamed = (name: string, has_checkbox = false): Schemas['List'] => ({
	id: name,
	name,
	place: 1,
	has_checkbox,
	has_nesting: false,
	archived: false
});

/** Has `answer` decide what becomes of the lists this page adds, so that none reaches the server. */
export async function answerList(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await page.route('**/api/campaigns/*/lists', (route) =>
		route.request().method() === 'POST' ? answer(route) : route.fallback()
	);
}

/** Answers a try to add a list, and this page's reads of the lists from then on, as when it added it after `before`. */
export async function addList(
	page: Page,
	route: Route,
	before: readonly Schemas['List'][]
): Promise<void> {
	const { name, has_checkbox } = route.request().postDataJSON() as Schemas['ListToAdd'];
	const data = listNamed(name, has_checkbox);
	await giveLists(page, [...before, data]);
	const json: Schemas['Answer_List_'] = { position: 'a-position', data };
	await route.fulfill({ status: 201, json });
}

/** Refuses a list to add or a correction of one, since this list has its name. */
export async function refuseNameOf(route: Route, list: Schemas['List']): Promise<void> {
	const refusal = listNameTaken(list);
	await route.fulfill({
		status: refusal.status,
		contentType: 'application/problem+json',
		json: (await refusal.json()) as unknown
	});
}

/**
 * Leaves this page's requests of this kind without an answer. To be called before the page is opened.
 * They never leave the page: WebKit sends what a route still holds as its page closes, and what every
 * test shares would then be changed.
 *
 * @param path - What an address ends with after `/api/campaigns/`, as a regular expression.
 */
async function leaveUnanswered(page: Page, method: string, path: string): Promise<void> {
	await page.addInitScript(
		([held, end]) => {
			const send = window.fetch.bind(window);
			window.fetch = (input, init) => {
				const sent = input instanceof Request ? input : new Request(input, init);
				const isHeld = sent.method === held && new RegExp(`/api/campaigns/${end}$`).test(sent.url);
				return isHeld ? new Promise<Response>(() => undefined) : send(input, init);
			};
		},
		[method, path] as const
	);
}

/** Leaves the lists that this page adds without an answer (`leaveUnanswered`). */
export const leaveListUnanswered = (page: Page): Promise<void> =>
	leaveUnanswered(page, 'POST', '[^/]+/lists');

/** Leaves this page's corrections of a list without an answer (`leaveUnanswered`). */
export const leaveListCorrectionUnanswered = (page: Page): Promise<void> =>
	leaveUnanswered(page, 'PATCH', '[^/]+/lists/[^/]+');

/** Has `answer` decide what becomes of this page's corrections of a list, so that none reaches the server. */
export async function answerListCorrection(
	page: Page,
	answer: (route: Route) => unknown
): Promise<void> {
	await page.route('**/api/campaigns/*/lists/*', answer);
}

/**
 * Answers a correction of one of these lists, a move of one, archiving one or bringing one back, and this page's
 * reads of the lists from then on, as when it did so. Gives the lists as they are then, for the next one.
 */
export async function correctList(
	page: Page,
	route: Route,
	before: readonly Schemas['List'][]
): Promise<readonly Schemas['List'][]> {
	const { name, has_checkbox, place, archived } = route.request().postDataJSON() as Partial<
		Schemas['List']
	>;
	const id = new URL(route.request().url()).pathname.split('/').at(-1);
	const list = before.find((each) => each.id === id);
	if (!list) throw new Error('that list was not given');
	// One that is brought back comes after the others in use, which are given before the archived ones,
	// and one that is archived is the first of those.
	const afterUsed = before.filter((each) => each !== list && !each.archived).length + 1;
	const data = {
		...list,
		name: name ?? list.name,
		has_checkbox: has_checkbox ?? list.has_checkbox,
		archived: archived ?? list.archived,
		place: place ?? (archived === undefined ? before.indexOf(list) + 1 : afterUsed)
	};
	const after = before.filter((each) => each !== list).toSpliced(data.place - 1, 0, data);
	await giveLists(page, after);
	const json: Schemas['Answer_List_'] = { position: 'a-position', data };
	await route.fulfill({ json });
	return after;
}

/** A member to give the page, with what is not as with someone in use whom no user is linked to. */
type GivenMember = Partial<Schemas['Member']> & Pick<Schemas['Member'], 'name'>;

/** Every state that a member can be in, for `giveMembers`: the page's user first, two others with a user, and three without. */
const MEMBERS: readonly GivenMember[] = [
	{ name: 'Anna' },
	{ name: 'Bram', user_id: 'user-bram' },
	{ name: 'Joost', user_id: 'user-joost' },
	{ name: 'Mei', waits_for: 'mei.lin' },
	{ name: 'Sanne' },
	{ name: 'Ruben', archived: true }
];

/** One member in every state, the first of them linked to the page's user, and then these. */
async function membersWith(
	page: Page,
	others: readonly GivenMember[]
): Promise<Schemas['Member'][]> {
	const { id } = await servedUser(page.request);
	return [...MEMBERS, ...others].map((each, at) => ({
		id: `member-${String(at)}`,
		user_id: at === 0 ? id : null,
		waits_for: null,
		archived: false,
		...each
	}));
}

/** Answers this page's reads of the members of its campaign, or of the one given, with these. */
async function giveRoster(page: Page, data: Schemas['Member'][], campaign = '*'): Promise<void> {
	const json: Schemas['Answer_list_Member__'] = { position: 'a-position', data };
	await page.route(`**/api/campaigns/${campaign}/members`, (route) =>
		route.request().method() === 'GET' ? route.fulfill({ json }) : route.fallback()
	);
}

/** Answers this page's reads of the members of a campaign with these alone, the page's user not among them: what an admin gets of one that they are not part of. */
export async function giveOthersMembers(
	page: Page,
	campaign: string,
	members: readonly GivenMember[]
): Promise<void> {
	await giveRoster(page, othersMembersOf(members), campaign);
}

/** These members, with what was not given of each, none of them the page's user unless told so. */
function othersMembersOf(members: readonly GivenMember[]): Schemas['Member'][] {
	const without = { user_id: null, waits_for: null, archived: false };
	return members.map((each, at) => ({ id: `member-${String(at)}`, ...without, ...each }));
}

/** The same, and takes what this page changes of them: a name, whether one is archived, and a member to add by a name alone. */
export async function keepOthersMembers(
	page: Page,
	campaign: string,
	given: readonly GivenMember[]
): Promise<void> {
	let members = othersMembersOf(given);
	const position = 'a-position';
	await page.route(`**/api/campaigns/${campaign}/members{,/*}`, (route) => {
		const request = route.request();
		if (request.method() === 'GET') return route.fulfill({ json: { position, data: members } });
		const { name, archived } = request.postDataJSON() as Partial<Schemas['Member']>;
		const fields = {
			...(name !== undefined && { name }),
			...(archived !== undefined && { archived })
		};
		if (request.method() === 'POST') {
			const [data] = othersMembersOf([{ name: '', ...fields, id: 'member-added' }]);
			if (data) members = [...members, data];
			return route.fulfill({ status: 201, json: { position, data } });
		}
		const id = new URL(request.url()).pathname.split('/').at(-1);
		members = members.map((each) => (each.id === id ? { ...each, ...fields } : each));
		return route.fulfill({ json: { position, data: members.find((each) => each.id === id) } });
	});
}

/**
 * Answers this page's read of its campaign's members with one in every state, the first of them
 * linked to the page's user, so that they are part of the campaign, and then with these. Adding
 * or correcting one is not a read: `answerMember` and `answerMemberCorrection` say what becomes of that.
 */
export async function giveMembers(page: Page, others: readonly GivenMember[] = []): Promise<void> {
	await giveRoster(page, await membersWith(page, others));
}

/** A user to give the page, for `giveUsers`. */
type GivenUser = Omit<Schemas['UserToLink'], 'member'>;

/** The users of `giveMembers`, but the page's own, and two who have no member there, one of them without a name. */
const USERS: readonly GivenUser[] = [
	{ id: 'user-bram', name: 'Bram de Wit', preferred_username: 'bram' },
	{ id: 'user-joost', name: 'Joost Hartman', preferred_username: 'joost.hartman' },
	{ id: 'user-noor', name: null, preferred_username: 'noor.el.amrani' },
	{ id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne' }
];

/** Answers this page's reads of the users to link with these, who have these members: all of them, or whoever has the username that it asks for. */
async function giveUsersOf(
	page: Page,
	members: readonly Schemas['Member'][],
	users: readonly GivenUser[]
): Promise<void> {
	const data = users.map((user) => ({
		...user,
		member: members.find(({ user_id }) => user_id === user.id) ?? null
	}));
	await page.route('**/api/campaigns/*/users*', (route) => {
		const username = new URL(route.request().url()).searchParams.get('preferred_username');
		const asked = username?.trim().toLowerCase();
		const json: Schemas['Answer_list_UserToLink__'] = {
			position: 'a-position',
			data: data.filter(
				({ preferred_username }) => asked === undefined || preferred_username === asked
			)
		};
		return route.fulfill({ json });
	});
}

/** Answers this page's reads of the users to link with the page's own, those of the members of `giveMembers`, two who have none there, and then these. */
export async function giveUsers(
	page: Page,
	others: readonly GivenUser[] = [],
	members: readonly GivenMember[] = []
): Promise<void> {
	const { id, name } = await servedUser(page.request);
	const own = { id, name, preferred_username: TESTS_USER };
	await giveUsersOf(page, await membersWith(page, members), [own, ...USERS, ...others]);
}

/** Answers this page's read of every user of the notebook with its own, two others, one of them without a name, and then these. */
export async function giveEveryUser(page: Page, others: readonly GivenUser[] = []): Promise<void> {
	const { id, name } = await servedUser(page.request);
	const own = { id, name, preferred_username: TESTS_USER };
	const json: Schemas['Answer_list_UserWithName__'] = {
		position: 'a-position',
		data: [own, ...USERS.slice(-2), ...others]
	};
	await page.route('**/api/admin/users', (route) => route.fulfill({ json }));
}

/** Has `answer` decide what becomes of the members this page adds, so that none reaches the server. */
export async function answerMember(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await page.route('**/api/campaigns/*/members', (route) =>
		route.request().method() === 'POST' ? answer(route) : route.fallback()
	);
}

/** Answers a try to add a member, with a user, a username to wait for, which nobody has, or neither, and this page's reads of the members from then on, as when it added them after those of `giveMembers`. */
export async function addMember(page: Page, route: Route): Promise<void> {
	const { name, ...link } = route.request().postDataJSON() as Schemas['MemberToAdd'];
	const added = { name, user_id: link.user_id ?? null, waits_for: link.waits_for ?? null };
	await giveMembers(page, [added]);
	const data = { id: 'member-added', ...added, archived: false };
	const json: Schemas['Answer_Member_'] = { position: 'a-position', data };
	await route.fulfill({ status: 201, json });
}

/** Has `answer` decide what becomes of this page's corrections of a member, so that none reaches the server. */
export async function answerMemberCorrection(
	page: Page,
	answer: (route: Route) => unknown
): Promise<void> {
	await page.route('**/api/campaigns/*/members/*', answer);
}

/**
 * Answers a correction of a member, their name, their user, the username they wait for, which nobody
 * has, or whether they are archived, and from then on this page's reads of the members, and after a
 * link or an unlinking of the users to link, as when it changed one of `giveMembers`.
 */
export async function correctMember(page: Page, route: Route): Promise<void> {
	const { name, archived, user_id, waits_for } = route.request().postDataJSON() as Partial<
		Schemas['Member']
	>;
	const id = new URL(route.request().url()).pathname.split('/').at(-1);
	const members = await membersWith(page, []);
	const data = members.find((each) => each.id === id);
	if (!data) throw new Error('that member was not given');
	if (name !== undefined) data.name = name;
	if (archived !== undefined) data.archived = archived;
	if (waits_for !== undefined) data.waits_for = waits_for;
	if (user_id !== undefined) {
		data.user_id = user_id;
		await giveUsersOf(page, members, USERS);
	}
	await giveRoster(page, members);
	const json: Schemas['Answer_Member_'] = { position: 'a-position', data };
	await route.fulfill({ json });
}

/** Answers a try to archive the member of the page's own user, the first of `giveMembers`, or to unlink them, and from then on this page's reads as when that put them out. */
export async function putYourselfOut(
	page: Page,
	route: Route,
	others: readonly Schemas['Campaign'][] = []
): Promise<void> {
	await putOut(page, others);
	const [member] = await membersWith(page, []);
	if (!member) throw new Error('the user has no member');
	const { archived = false, user_id = member.user_id } = route.request().postDataJSON() as Partial<
		Schemas['Member']
	>;
	const json: Schemas['Answer_Member_'] = {
		position: 'a-position',
		data: { ...member, archived, user_id }
	};
	await route.fulfill({ json });
}

/** Answers this page's read of the campaigns as it does a user who is part of these alone, or of none. */
export async function giveNoCampaign(
	page: Page,
	others: readonly Schemas['Campaign'][] = []
): Promise<void> {
	const json: Schemas['Answer_list_Campaign__'] = { position: 'a-position', data: [...others] };
	await page.route('**/api/campaigns', (route) => route.fulfill({ json }));
}

/**
 * Has the server answer this page as it does a user who was put out of its campaign since it was
 * read, and is part of `others` still.
 */
export async function putOut(
	page: Page,
	others: readonly Schemas['Campaign'][] = []
): Promise<void> {
	const { id } = await servedCampaign(page.request);
	const refusal = noSuchCampaign();
	const { status } = refusal;
	const body = await refusal.text();
	await page.route(`**/api/campaigns/${id}/**`, (route) =>
		route.fulfill({ status, contentType: 'application/problem+json', body })
	);
	await giveNoCampaign(page, others);
}

/**
 * Answers this page's read of the campaign's sessions with these, the latest last,
 * and its read of the campaign with the number of the next one: both change in the
 * database all tests share, as soon as one of them starts a session.
 */
export async function giveSessions(
	page: Page,
	sessions: readonly Schemas['Session'][]
): Promise<void> {
	const json: Schemas['Answer_list_Session__'] = { position: 'a-position', data: [...sessions] };
	await page.route('**/api/campaigns/*/sessions', (route) => route.fulfill({ json }));
	const { position, data } = (await (
		await page.request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const last = sessions.at(-1);
	const campaigns: Schemas['Answer_list_Campaign__'] = {
		position,
		data: data.map((each) => ({
			...each,
			next_session_number: last ? last.number + 1 : each.first_session_number
		}))
	};
	await page.route('**/api/campaigns', (route) => route.fulfill({ json: campaigns }));
}

/**
 * Has the server answer this page from now on as when someone archived its campaign. To be called after `giveSessions`.
 *
 * @param others - Archived campaigns that its user is part of too, which come after the server's, without their parts.
 */
export async function giveArchived(
	page: Page,
	others: readonly Pick<Schemas['Campaign'], 'id' | 'name'>[] = []
): Promise<void> {
	const { position, data } = (await (
		await page.request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const json: Schemas['Answer_list_Campaign__'] = {
		position,
		data: [
			...data,
			...others.map((each) => ({ ...each, first_session_number: 1, next_session_number: 1 }))
		].map((each) => ({ ...each, archived: true }))
	};
	await page.route('**/api/campaigns', (route) => route.fulfill({ json }));
}

/** What a campaign's setup has, and how many sessions the campaign has, for `giveSetup`. */
type GivenSetup = Partial<
	Pick<Schemas['Campaign'], 'name' | 'archived' | 'first_session_number'>
> & { sessions?: number };

/**
 * Answers this page's reads of the campaign and its sessions as when its setup is this: one session
 * unless told otherwise, the first number 1 unless told otherwise, and the rest as the server has it.
 * Takes the place of `giveSessions` and `giveArchived`, whichever came last.
 *
 * @returns The campaign as the page then reads it, and the position of that read.
 */
export async function giveSetup(
	page: Page,
	setup: GivenSetup = {}
): Promise<{ position: string; data: Schemas['Campaign'] }> {
	const { sessions = 1, first_session_number = 1, ...others } = setup;
	await giveSessions(
		page,
		Array.from({ length: sessions }, (_, at) => latestSession(first_session_number + at))
	);
	const { position, data } = (await (
		await page.request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const next_session_number = first_session_number + sessions;
	const json: Schemas['Answer_list_Campaign__'] = {
		position,
		data: data.map((each) => ({ ...each, ...others, first_session_number, next_session_number }))
	};
	await page.route('**/api/campaigns', (route) => route.fulfill({ json }));
	const [campaign] = json.data;
	if (!campaign) throw new Error('the server has no campaign');
	return { position, data: campaign };
}

/** Has `answer` decide what becomes of this page's corrections of a campaign, of which archiving it and bringing it back are two, so that none reaches the server. One that `answer` leaves unanswered still can: `leaveCampaignCorrectionUnanswered` is for a change that the server would take. */
export async function answerCampaignCorrection(
	page: Page,
	answer: (route: Route) => unknown
): Promise<void> {
	await page.route('**/api/campaigns/*', answer);
}

/** Leaves this page's corrections of a campaign, archiving one too, without an answer (`leaveUnanswered`). */
export const leaveCampaignCorrectionUnanswered = (page: Page): Promise<void> =>
	leaveUnanswered(page, 'PATCH', '[^/]+');

/** Answers a try to bring the campaign back, and this page's reads from then on, as when it was archived until now. */
export async function bringBack(page: Page, route: Route): Promise<void> {
	const { position, data } = (await (
		await page.request.get('/api/campaigns')
	).json()) as Schemas['Answer_list_Campaign__'];
	const json: Schemas['Answer_list_Campaign__'] = { position, data };
	await page.route('**/api/campaigns', (read) => read.fulfill({ json }));
	const [campaign] = data;
	if (!campaign) throw new Error('the server has no campaign');
	const answer: Schemas['Answer_CorrectedCampaign_'] = { position, data: campaign };
	await route.fulfill({ json: answer });
}

/**
 * Answers a correction of the campaign's name, the number of its first session or both, archiving it
 * or bringing it back, and this page's reads from then on, as when `setup` was given to `giveSetup` before.
 */
export async function correctCampaign(
	page: Page,
	route: Route,
	setup: GivenSetup = {}
): Promise<void> {
	const { name, first_session_number, archived } = route.request().postDataJSON() as GivenSetup;
	const json: Schemas['Answer_CorrectedCampaign_'] = await giveSetup(page, {
		...setup,
		...(name === undefined ? {} : { name }),
		...(first_session_number === undefined ? {} : { first_session_number }),
		...(archived === undefined ? {} : { archived })
	});
	await route.fulfill({ json });
}

/** Has `answer` decide what becomes of this page's starts of a session, so that none reaches the server. */
export async function answerStart(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await page.route('**/api/campaigns/*/sessions/start', answer);
}

/** Has `answer` decide what becomes of the texts this page adds to a journal, so that none reaches the server. */
export async function answerText(page: Page, answer: (route: Route) => unknown): Promise<void> {
	await page.route('**/api/campaigns/*/entities/*/journal/append', answer);
}

/** Has the server answer a text that it had it already, and that its entry was removed since. */
export async function answerAsRemoved(page: Page): Promise<void> {
	const refusal = savedAndRemoved();
	const { status } = refusal;
	const body = await refusal.text();
	await answerText(page, (route) =>
		route.fulfill({ status, contentType: 'application/problem+json', body })
	);
}

/** Has `answer` decide what becomes of this page's corrections of an entity, so that none reaches the server. */
export async function answerCorrection(
	page: Page,
	answer: (route: Route) => unknown
): Promise<void> {
	await page.route('**/api/campaigns/*/entities/*', (route) =>
		route.request().method() === 'PATCH' ? answer(route) : route.fallback()
	);
}

/** Has `answer` decide what becomes of this page's corrections of an entry, so that none reaches the server. */
export async function answerEntryCorrection(
	page: Page,
	answer: (route: Route) => unknown
): Promise<void> {
	await page.route('**/api/campaigns/*/entries/*', answer);
}

/** Refuses a correction, a member's, a list's or a campaign's too, or bringing a campaign back, as one of fields that someone else changed meanwhile, each as it is now. */
export async function refuseAsChanged(
	route: Route,
	now:
		| Schemas['RefusedCampaignFields']
		| Schemas['RefusedEntityFields']
		| Schemas['RefusedEntryFields']
		| Schemas['RefusedListFields']
		| Schemas['RefusedMemberFields']
): Promise<void> {
	const refusal = changedSince('another-position', now);
	await route.fulfill({
		status: refusal.status,
		contentType: 'application/problem+json',
		json: (await refusal.json()) as unknown
	});
}

/**
 * Answers to writes of which the first arrives though its answer is lost, so that the next
 * one with other words is refused with what the first one wrote, in session 3.
 *
 * @param about - The entity written about, or its id and its list to be of one that is added.
 */
export function loseFirstAnswer(
	about: Partial<Schemas['Entity']> & Pick<Schemas['Entity'], 'id' | 'list_id'>
): (route: Route) => Promise<void> {
	const sent: Partial<Schemas['EntityToAdd'] & Schemas['TextToAdd']>[] = [];
	return async (route) => {
		const request = route.request().postDataJSON() as (typeof sent)[number];
		sent.push(request);
		const [first] = sent;
		if (!first || first === request) return route.abort('connectionreset');
		const text = first.text ?? first.first_entry?.text;
		const saved = savedBefore({
			title: first.title ?? '',
			summary: '',
			parent_id: null,
			latest_session_number: 3,
			...about,
			journal: text === undefined ? [] : [entry(3, text)]
		});
		return route.fulfill({ status: saved.status, json: (await saved.json()) as unknown });
	};
}

/** A latest session on 5 December 2026, which new entries go into for as long as these tests last. */
export function latestSession(number: number): Schemas['Session'] {
	return {
		id: `session-${String(number)}`,
		number,
		date: '2026-12-05',
		title: 'Fog over the ferry',
		asks_from: '2999-12-31T00:00:00.000Z'
	};
}

/** Session 3, long enough ago that the page asks which session a new entry goes into; by another number once the campaign's first session got another. */
export function longAgo(number = 3): Schemas['Session'] {
	return { ...latestSession(3), number, asks_from: '2026-12-06T00:00:00.000Z' };
}

/**
 * Sees to it that the real server's campaign has a session, the first if need be. A refusal means
 * that it has several. A test that then starts one on the latest it reads is never refused: that
 * takes two starts in between, and each engine makes one.
 */
export async function haveSession(request: APIRequestContext, campaign: string): Promise<void> {
	await request.post(`/api/campaigns/${campaign}/sessions/start`, {
		headers: { 'X-Requested-With': 'whatshisname' },
		data: { follows: null, date: '2026-12-05' }
	});
}

/** A campaign as an admin sees it, with five members who can all open it unless told otherwise, for `giveEveryCampaign`. */
export const campaignNamed = (
	name: string,
	more: Partial<Schemas['CampaignForAdmin']> = {}
): Schemas['CampaignForAdmin'] => ({
	...{ id: name, name, archived: false, members: 5, linked_members: 5 },
	...more
});

/**
 * Answers this page's read of every campaign of the notebook, which an admin makes, with these:
 * how many the server has depends on the other tests.
 */
export async function giveEveryCampaign(
	page: Page,
	campaigns: readonly Schemas['CampaignForAdmin'][]
): Promise<void> {
	const json: Schemas['Answer_list_CampaignForAdmin__'] = {
		position: 'a-position',
		data: [...campaigns]
	};
	await page.route('**/api/admin/campaigns', (route) => route.fulfill({ json }));
}

/**
 * The same, and makes the campaign that this page sends, so that none reaches the server: the
 * notebook has it from then on, by the id `made-campaign`, with its first member. Gives what was
 * sent so far. To be called after what answers the read of the page's own campaigns. With
 * `isReadAgain` false the list can no longer be read once one was made.
 */
export async function makeCampaigns(
	page: Page,
	campaigns: readonly Schemas['CampaignForAdmin'][],
	isReadAgain = true
): Promise<Schemas['CampaignToMake'][]> {
	const sent: Schemas['CampaignToMake'][] = [];
	const id = 'made-campaign';
	await giveEveryCampaign(page, campaigns);
	await page.route('**/api/campaigns', async (route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		const toMake = route.request().postDataJSON() as Schemas['CampaignToMake'];
		sent.push(toMake);
		const { name, user_id = null, waits_for = null } = toMake.first_member;
		await giveOthersMembers(page, id, [{ name, user_id, waits_for }]);
		if (!isReadAgain)
			await page.route('**/api/admin/campaigns', (each) => each.fulfill({ status: 503 }));
		const members = { members: 1, linked_members: user_id === null ? 0 : 1 };
		if (isReadAgain)
			await giveEveryCampaign(page, [
				...campaigns,
				campaignNamed(id, { ...members, name: toMake.name })
			]);
		const numbers = { first_session_number: 1, next_session_number: 1 };
		const json: Schemas['Answer_Campaign_'] = {
			position: 'a-position',
			data: { id, name: toMake.name, archived: false, ...numbers }
		};
		return route.fulfill({ status: 201, json });
	});
	return sent;
}

/** What a page corrects of a campaign that its admin is not part of. */
type SentOfCampaign = Pick<Schemas['CampaignToCorrect'], 'name' | 'archived'>;

/** The same, and takes what this page corrects of one that the admin is not part of: its name, or whether it is archived. Gives what was sent so far. */
export async function keepEveryCampaign(
	page: Page,
	campaigns: readonly Schemas['CampaignForAdmin'][]
): Promise<SentOfCampaign[]> {
	const sent: SentOfCampaign[] = [];
	let now = campaigns;
	await giveEveryCampaign(page, now);
	await answerCampaignCorrection(page, async (route) => {
		const id = new URL(route.request().url()).pathname.split('/').at(-1);
		const campaign = now.find((each) => each.id === id);
		if (!campaign) throw new Error('the notebook has no such campaign');
		const { name, archived } = route.request().postDataJSON() as SentOfCampaign;
		sent.push({ ...(name !== undefined && { name }), ...(archived !== undefined && { archived }) });
		const corrected = {
			...campaign,
			name: name ?? campaign.name,
			archived: archived ?? campaign.archived
		};
		now = now.map((each) => (each === campaign ? corrected : each));
		const json: Schemas['Answer_CorrectedCampaign_'] = {
			position: 'a-position',
			data: {
				...{ id: corrected.id, name: corrected.name, archived: corrected.archived },
				...{ first_session_number: null, next_session_number: null }
			}
		};
		await giveEveryCampaign(page, now);
		await route.fulfill({ json });
	});
	return sent;
}

/** Who the server takes this page's user for. */
export async function servedUser(request: APIRequestContext): Promise<Schemas['User']> {
	return (await (await request.get('/api/me')).json()) as Schemas['User'];
}

/** Has the server say these things of this page's user, and the rest as it has them: that they are no admin, for one. */
export async function giveUser(page: Page, changes: Partial<Schemas['User']>): Promise<void> {
	const json: Schemas['User'] = { ...(await servedUser(page.request)), ...changes };
	await page.route('**/api/me', (route) => route.fulfill({ json }));
}

/**
 * Tells the page that it is shown again, as when the user returns to it. Sent
 * by hand: a headless browser keeps the page visible.
 */
export async function returnToPage(page: Page): Promise<void> {
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

/** Has the browser keep nothing for the page, as one that is set to (docs/design/reference/kept-text.md). */
export async function refuseToKeep(page: Page): Promise<void> {
	await page.addInitScript(() => {
		Object.defineProperty(window, 'localStorage', {
			get: () => {
				throw new DOMException('refused', 'SecurityError');
			}
		});
	});
}

/**
 * Chooses Edit in the open panel, and there what to change, by what its button is called: the title
 * and the summary unless told otherwise. Of an entity without entries, Edit alone opens those.
 */
export async function chooseToChange(page: Page, name = m.correct_heading()): Promise<void> {
	const panel = page.getByRole('article');
	await panel.getByRole('button', { name: m.panel_edit(), exact: true }).click();
	await panel.getByRole('button', { name, exact: true }).click();
}
