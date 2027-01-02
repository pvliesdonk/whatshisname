// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A server that has a campaign, for tests that read one: a stand-in for the
// routes under /api/campaigns, for /api/me and for every campaign and every user, which it gives to an admin
// alone (docs/design/api.md). It adds every
// entity, with its first entry, and every text it is asked to; it starts a session, adds a
// member with a user or without one, adds a list, corrects an entity, an entry or a member's name, archives a
// member and brings one back, links a user to a member and unlinks one, has a member wait for a
// username or stop that, corrects a list's name, its checkbox and its nesting, moves it, archives it or brings it back, corrects a campaign's name and the number of its first session, and
// archives a campaign or brings it back, and makes a campaign with its first member for an admin, or refuses to, as the server does. It makes the entities that any of these texts mentions as new ones. Of the requests that arrive again it knows
// only a member, a list, a campaign to make and a correction with those; `losingFirstAnswer` knows the first one that adds something,
// and `losingFirstCorrection` loses the answer to the first correction.
// It refuses every change in an archived campaign but the one that brings it back.
// Its answers have the generated types, so one that no longer matches the API's
// description fails the type check.

import type { components } from '#lib/api/generated/schema.ts';
import {
	campaignArchived,
	changedSince,
	lastListInUse,
	listNameTaken,
	memberIsLinked,
	noSuchCampaign,
	noSuchEntity,
	noSuchEntry,
	noSuchList,
	noSuchMember,
	noSuchPlace,
	noSuchSession,
	noSuchUser,
	notAnAdmin,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn,
	userHasAMember,
	usernameWaitedFor
} from './problems.ts';

type Schemas = components['schemas'];

/** The title, the summary or the list of an entity, or several of these. */
type Fields = Schemas['RefusedEntityFields'];

/** The name of a campaign, the number of its first session, whether it is archived, or several of these. */
type CampaignFields = Schemas['RefusedCampaignFields'];

/** The name of a member, whether they are archived, whom they are linked to or wait for, or several of these. */
type MemberFields = Schemas['RefusedMemberFields'];

/** The name of a list, its place, whether it has a checkbox, whether it has nesting, whether it is archived, or several of these. */
type ListFields = Schemas['RefusedListFields'];

/** A user as others see them. */
type UserNames = Schemas['UserWithName'];

/** What the server holds: the campaigns, what it gives of any of them, and who it takes everyone for. */
export interface Notebook {
	campaigns: Schemas['Campaign'][];
	lists: Schemas['List'][];
	entities: Schemas['Entity'][];
	/** By an entity's id, its journal's entries in session order; an entity without one has none. */
	journals: Record<string, Schemas['Entry'][]>;
	sessions: Schemas['Session'][];
	members: Schemas['Member'][];
	/** What an admin sees of the campaigns that the user is not part of, which come after those in `campaigns`. */
	othersCampaigns: Schemas['CampaignForAdmin'][];
	/** By the id of one of those, its members, also once the user is part of it; one without an entry has none. */
	othersMembers: Record<string, Schemas['Member'][]>;
	/** The users to choose from when a member is linked, in their order: who of them has a member here follows from `members`. */
	usersToLink: UserNames[];
	/** Users whom only their exact `preferred_username` finds in a campaign; the list of every user has them too. */
	otherUsers: UserNames[];
	user: Schemas['User'];
	/** Every correction of a campaign so far, the oldest first: which one, and its name, the number of its first session, whether it is archived, or several of these. The position of the list of campaigns says how many there were. */
	campaignCorrections: { campaign: string; of: CampaignFields }[];
	/** Every correction so far, the oldest first: which entity and which of its fields, which entry, a text added to it too, which member and which of theirs, or which list and which of its fields. */
	corrections: (
		| { entity: string; fields: Fields }
		| { entry: string }
		| { member: string; of: MemberFields }
		| { list: string; of: ListFields }
	)[];
	/** By its id, each entry that was removed, with its entity's id. */
	removed: Record<string, { entity: string; entry: Schemas['Entry'] }>;
	/** By its `request_id`, each correction that made entities, as it was sent. */
	requests: Record<string, string>;
	/** By its `request_id`, each member that was added: the id, and what was sent of them. */
	addedMembers: Record<string, { id: string; sent: string }>;
	/** By its `request_id`, each list that was added, in the same way. */
	addedLists: Record<string, { id: string; sent: string }>;
	/** By its `request_id`, each campaign that was made: as it was then, and what was sent. */
	madeCampaigns: Record<string, { made: Schemas['Campaign']; sent: string }>;
}

/** The positions of the reads: another one each, as when a change came in between. */
export const POSITIONS = {
	campaigns: 'position-1',
	lists: 'position-2',
	entities: 'position-3',
	members: 'position-4',
	users: 'position-17',
	matches: 'position-6',
	sessions: 'position-7',
	entity: 'position-9'
};

/**
 * A campaign with two lists in use, an archived one between them, and an entity
 * in each. It has no session yet. The user, Zoë, is one of its two members; the
 * other never logs in. Of the users to link Sanne has no member, and Mei-Lin is found there by her
 * exact username alone.
 */
export function saltRoad(): Notebook {
	return {
		campaigns: [
			{
				id: 'salt-road',
				name: 'The Salt Road',
				archived: false,
				first_session_number: 1,
				next_session_number: 1
			}
		],
		lists: [
			{
				id: 'quests',
				name: 'Quests',
				place: 1,
				has_checkbox: true,
				has_nesting: false,
				archived: false
			},
			{
				id: 'rumours',
				name: 'Rumours',
				place: 2,
				has_checkbox: false,
				has_nesting: false,
				archived: true
			},
			{
				id: 'places',
				name: 'Places',
				place: 3,
				has_checkbox: false,
				has_nesting: false,
				archived: false
			}
		],
		entities: [
			{
				id: 'inn',
				list_id: 'places',
				title: 'The Bitter Cup',
				summary: 'The only inn.',
				parent_id: null,
				latest_session_number: null
			},
			{
				id: 'well',
				list_id: 'rumours',
				title: 'The well sings',
				summary: '',
				parent_id: null,
				latest_session_number: null
			},
			{
				id: 'ferryman',
				list_id: 'quests',
				title: 'Find the ferryman',
				summary: '',
				parent_id: null,
				latest_session_number: null
			}
		],
		journals: {},
		sessions: [],
		members: [
			{ id: 'joost', name: 'Joost', user_id: null, waits_for: null, archived: false },
			{ id: 'zoe', name: 'Zoë', user_id: 'user-zoe', waits_for: null, archived: false }
		],
		othersCampaigns: [],
		othersMembers: {},
		usersToLink: [
			{ id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne' },
			{ id: 'user-zoe', name: 'Zoë', preferred_username: 'zoe' }
		],
		otherUsers: [{ id: 'user-meilin', name: 'Mei-Lin', preferred_username: 'meilin' }],
		user: {
			id: 'user-zoe',
			name: 'Zoë',
			subject: 'subject-z',
			preferred_username: 'zoe',
			is_admin: false,
			notebook_has_admin: false
		},
		campaignCorrections: [],
		corrections: [],
		removed: {},
		requests: {},
		addedMembers: {},
		addedLists: {},
		madeCampaigns: {}
	};
}

/**
 * Has another tab log in as Joost, who is part of the campaign: his member is linked to his user.
 * For someone who is not, change the user and take the campaigns away.
 */
export function logInAsJoost(notebook: Notebook): void {
	notebook.user = {
		id: 'user-joost',
		name: 'Joost',
		subject: 'subject-j',
		preferred_username: 'joost',
		is_admin: false,
		notebook_has_admin: false
	};
	notebook.members = notebook.members.map((each) =>
		each.id === 'joost' ? { ...each, user_id: notebook.user.id } : each
	);
}

/**
 * Puts the user out of the campaign while they are part of another, Low Tide, with a list and an
 * entity of its own and no session yet. From then on the server gives that one.
 */
export function leaveForLowTide(notebook: Notebook): void {
	Object.assign(notebook, {
		campaigns: [
			{
				id: 'low-tide',
				name: 'Low Tide',
				archived: false,
				first_session_number: 1,
				next_session_number: 1
			}
		],
		lists: [
			{
				id: 'wrecks',
				name: 'Wrecks',
				place: 1,
				has_checkbox: false,
				has_nesting: false,
				archived: false
			}
		],
		entities: [
			{
				id: 'lighthouse',
				list_id: 'wrecks',
				title: 'The dark lighthouse',
				summary: '',
				parent_id: null,
				latest_session_number: null
			}
		],
		journals: {},
		sessions: []
	} satisfies Partial<Notebook>);
}

/** The Salt Road for a user who is part of Low Tide too, after it in their list. */
export function withLowTide({ archived = false } = {}): Notebook {
	const [notebook, lowTide] = [saltRoad(), saltRoad()];
	leaveForLowTide(lowTide);
	const others = lowTide.campaigns.map((each) => ({ ...each, archived }));
	return { ...notebook, campaigns: [...notebook.campaigns, ...others] };
}

/** A `fetch` answered by a server that gives each of these two campaigns its own parts, and both in their user's list. */
export function servingBoth(
	first: Notebook,
	second: Notebook,
	instead?: Parameters<typeof serving>[1]
): (request: Request) => Promise<Response> {
	const [one] = second.campaigns;
	return (request) => {
		const isSecond = one && `${request.url}/`.includes(`/campaigns/${one.id}/`);
		if (isSecond) return serving(second, instead)(request);
		const isList = request.url.endsWith('/campaigns');
		const campaigns = [...first.campaigns, ...second.campaigns];
		// To a test that archives one of the two, the position of the list is that one's too.
		const campaignCorrections = [...first.campaignCorrections, ...second.campaignCorrections];
		return serving(isList ? { ...first, campaigns, campaignCorrections } : first, instead)(request);
	};
}

/** What a journal says for a session: by default Joost wrote it. */
export function entry(
	session: number,
	text: string,
	names: (string | null)[] = ['Joost']
): Schemas['Entry'] {
	return {
		id: `entry-${String(session)}`,
		session_id: `session-${String(session)}`,
		session_number: session,
		text,
		mentioned_entities: [],
		written_by: names.map((name, at) => ({ user_id: `user-${String(at)}`, name }))
	};
}

/**
 * The same campaign after two sessions, the latest on 23 December 2026. A new
 * entry goes into that one until half past three in the afternoon after, UTC.
 */
export function afterTwoSessions(): Notebook {
	const notebook = saltRoad();
	return {
		...notebook,
		campaigns: notebook.campaigns.map((each) => ({ ...each, next_session_number: 3 })),
		sessions: [
			{ id: 'first', number: 1, date: '2026-12-16', title: null, asks_from: null },
			{
				id: 'second',
				number: 2,
				date: '2026-12-23',
				title: 'Fog over the ferry',
				asks_from: '2026-12-24T15:30:00.000Z'
			}
		]
	};
}

/**
 * The entities whose title has what is typed in it, whatever its case. Of the
 * server's rule (docs/design/api.md, Titles that match) that is all: a test of
 * the order gives the answer itself.
 */
function matching(typed: string, notebook: Notebook): Schemas['Entity'][] {
	const looksFor = typed.trim().toLowerCase();
	if (!looksFor) return [];
	return notebook.entities.filter(({ title }) => title.toLowerCase().includes(looksFor));
}

/** What a text asks to make with it. */
type WithNewEntities = Pick<Schemas['TextForSession'], 'new_entities'>;

/**
 * Whether there is no list for an entity that a text is to make. The server looks at the session
 * first, and undoes the start of one. Here the list comes first, since nothing is undone: a text
 * with neither its session nor that list is refused for the other of the two.
 */
function lacksListFor({ new_entities = [] }: WithNewEntities, { lists }: Notebook): boolean {
	return new_entities.some(({ list_id }) => !lists.some(({ id }) => id === list_id));
}

/** What is written of a new entity without a first entry. */
const WITHOUT_ENTRY = { session: null, started: false };

/** The session of a new entity's first entry, or the refusal of that or of a list. */
function firstEntryIn(first: Schemas['TextForSession'], notebook: Notebook) {
	if (lacksListFor(first, notebook)) return noSuchList();
	return sessionFor(first, notebook) ?? noSessionFor(first, notebook);
}

/**
 * Adds an entity the way the server does, at the top as the one changed last, with
 * its first entry if it has one, and answers with it; or refuses its session.
 */
async function add(request: Request, notebook: Notebook): Promise<Response> {
	const sent = (await request.json()) as Schemas['EntityToAdd'];
	const { list_id, title, summary, first_entry: first } = sent;
	const written = first ? firstEntryIn(first, notebook) : WITHOUT_ENTRY;
	if (written instanceof Response) return written;
	const entity = {
		id: `added-${String(notebook.entities.length)}`,
		list_id,
		title,
		summary,
		parent_id: null,
		latest_session_number: written.session?.number ?? null
	};
	const { session, started } = written;
	notebook.entities = [entity, ...notebook.entities];
	const text = first && withNewEntities(first, notebook);
	const journal = text && session ? withText([], session, text, notebook) : [];
	notebook.journals[entity.id] = journal;
	const body: Schemas['AnswerToNewEntity'] = {
		position: 'position-5',
		data: { ...entity, journal },
		session,
		session_started: started
	};
	return Response.json(body, { status: 201 });
}

/** Puts a session after the others, as a start by anyone does, and gives it; a new entry asks from `asksFrom`. */
export function addSession(
	notebook: Notebook,
	date: string,
	asksFrom = '2999-12-31T00:00:00.000Z'
): Schemas['Session'] {
	const number = notebook.campaigns[0]?.next_session_number ?? 1;
	const session = {
		id: `started-${String(number)}`,
		number,
		date,
		title: null,
		asks_from: asksFrom
	};
	notebook.sessions = [...notebook.sessions.map((each) => ({ ...each, asks_from: null })), session];
	notebook.campaigns = notebook.campaigns.map((each) => ({
		...each,
		next_session_number: number + 1
	}));
	return session;
}

/** Corrects a campaign, as any user who is part of it can, or an admin. What the numbers move is `renumber`'s. */
function correctFieldsOfCampaign(notebook: Notebook, id: string, of: CampaignFields): void {
	notebook.campaignCorrections.push({ campaign: id, of });
	notebook.campaigns = notebook.campaigns.map((each) =>
		each.id === id ? { ...each, ...of } : each
	);
	notebook.othersCampaigns = notebook.othersCampaigns.map((each) =>
		each.id === id ? { ...each, ...of } : each
	);
}

/** Gives a campaign, the first in the user's list unless told otherwise, another name, as any user of it can. */
export function nameCampaign(
	notebook: Notebook,
	name: string,
	id = notebook.campaigns[0]?.id ?? ''
): void {
	correctFieldsOfCampaign(notebook, id, { name });
}

/** Gives the first session another number, by which every session's moves, as a correction of the campaign, the first in the user's list, does. */
export function renumber(notebook: Notebook, first: number): void {
	const campaign = notebook.campaigns[0];
	if (!campaign) throw new Error('there is no campaign whose sessions have numbers');
	const by = first - campaign.first_session_number;
	correctFieldsOfCampaign(notebook, campaign.id, { first_session_number: first });
	notebook.campaigns = notebook.campaigns.map((each) =>
		each.id === campaign.id ? { ...each, next_session_number: each.next_session_number + by } : each
	);
	notebook.sessions = notebook.sessions.map((each) => ({ ...each, number: each.number + by }));
	notebook.entities = notebook.entities.map((each) => ({
		...each,
		latest_session_number:
			each.latest_session_number === null ? null : each.latest_session_number + by
	}));
	for (const [entity, entries] of Object.entries(notebook.journals))
		notebook.journals[entity] = entries.map((each) => ({
			...each,
			session_number: each.session_number + by
		}));
}

/** The session a start means, made when there is none, or `undefined` when nobody can tell (docs/design/api.md, Starting a session). */
function meant(
	{ follows, date }: Schemas['SessionToStart'],
	notebook: Notebook
): { session: Schemas['Session']; started: boolean } | undefined {
	const at = notebook.sessions.findIndex(({ id }) => id === follows);
	const since = notebook.sessions.slice(at + 1);
	const [found] = since;
	if ((follows !== null && at < 0) || since.length > 1) return undefined;
	return { session: found ?? addSession(notebook, date), started: !found };
}

/** Starts the session that follows the one named, or finds it, or refuses. */
async function start(request: Request, notebook: Notebook): Promise<Response> {
	const means = meant((await request.json()) as Schemas['SessionToStart'], notebook);
	if (!means) return sessionMovedOn(notebook.sessions.at(-1) ?? null);
	const body: Schemas['Answer_Session_'] = { position: 'position-8', data: means.session };
	return Response.json(body, { status: means.started ? 201 : 200 });
}

/** An entity's journal with text added to its entry for a session, by Zoë. */
function withText(
	journal: readonly Schemas['Entry'][],
	{ id, number }: Schemas['Session'],
	added: string,
	notebook: Notebook
): Schemas['Entry'][] {
	const before = journal.find(({ session_number }) => session_number === number);
	const text = before ? `${before.text}\n\n${added}` : added;
	const written = {
		...entry(number, text, ['Zoë']),
		session_id: id,
		mentioned_entities: mentionedIn(text, notebook)
	};
	return [...journal.filter((each) => each !== before), written].toSorted(
		(one, other) => one.session_number - other.session_number
	);
}

/** The session a text names, or `undefined` when the campaign does not have it. */
function named(id: string | undefined, { sessions }: Notebook): ReturnType<typeof meant> {
	const session = sessions.find((each) => each.id === id);
	return session && { session, started: false };
}

/** The session a text's start means, or `undefined` too when that is one a new entry asks about. */
function meantByText(
	starts: Schemas['SessionToStart'],
	notebook: Notebook
): ReturnType<typeof meant> {
	const means = meant(starts, notebook);
	const asksFrom = means?.session.asks_from;
	return asksFrom && Date.now() >= Date.parse(asksFrom) ? undefined : means;
}

/** The session a text is for, by its id or a start of it, or `undefined` for a refusal. */
function sessionFor(
	{ start: starts, session_id }: Schemas['TextForSession'],
	notebook: Notebook
): ReturnType<typeof meant> {
	return starts ? meantByText(starts, notebook) : named(session_id, notebook);
}

/** The refusal of a text whose session there is not, or after whose start the campaign has moved on. */
function noSessionFor(text: Schemas['TextForSession'], { sessions }: Notebook): Response {
	return text.start ? sessionMovedOn(sessions.at(-1) ?? null) : noSuchSession();
}

/** Adds text to an entity's journal, for its session or a start of it, or refuses (docs/design/api.md, Adding text to a journal). */
async function append(id: string, request: Request, notebook: Notebook): Promise<Response> {
	const sent = (await request.json()) as Schemas['TextToAdd'];
	const entity = notebook.entities.find((each) => each.id === id);
	if (!entity) return noSuchEntity();
	if (lacksListFor(sent, notebook)) return noSuchList();
	const means = sessionFor(sent, notebook);
	if (!means) return noSessionFor(sent, notebook);
	// Of all that one change touched the one added last comes first: those it makes, before this one.
	notebook.entities = [entity, ...notebook.entities.filter((each) => each !== entity)];
	const text = withNewEntities(sent, notebook);
	const journal = withText(notebook.journals[id] ?? [], means.session, text, notebook);
	const changed = {
		...entity,
		latest_session_number: journal.at(-1)?.session_number ?? null
	};
	notebook.journals[id] = journal;
	const written = journal.find(({ session_id }) => session_id === means.session.id);
	// Text that is added to an entry changes it, as a correction does.
	if (written) notebook.corrections.push({ entry: written.id });
	// An entry that was removed is there again, with this text alone.
	notebook.removed = Object.fromEntries(
		Object.entries(notebook.removed).filter(([each]) => each !== written?.id)
	);
	notebook.entities = notebook.entities.map((each) => (each === entity ? changed : each));
	const body: Schemas['AnswerWithSession'] = {
		position: afterCorrections('position-10', notebook),
		data: { ...changed, journal },
		session: means.session,
		session_started: means.started
	};
	return Response.json(body, { status: 201 });
}

/** The position of an answer, which says too how many corrections came before it. */
function afterCorrections(
	position: string,
	{ corrections }: { readonly corrections: readonly unknown[] }
): string {
	return corrections.length === 0 ? position : `${position}-after-${String(corrections.length)}`;
}

/** How many corrections came before a read with this position. */
function correctionsBefore(basedOn: string): number {
	return Number(/-after-(\d+)$/.exec(basedOn)?.[1] ?? 0);
}

/** Corrects an entity, as any user of the campaign can. */
export function correct(notebook: Notebook, id: string, fields: Fields): void {
	notebook.corrections.push({ entity: id, fields });
	notebook.entities = notebook.entities
		.map((each) => (each.id === id ? { ...each, ...fields } : each))
		.toSorted((one, other) => Number(other.id === id) - Number(one.id === id));
}

/** The fields for which `is` holds. */
function fieldsWhere(fields: Fields, is: (name: keyof Fields) => boolean): Fields {
	return Object.fromEntries(Object.entries(fields).filter(([name]) => is(name as keyof Fields)));
}

/**
 * Corrects an entity's title, its summary and the list it is in, or refuses each that would
 * become different and was corrected after `based_on` (docs/design/api.md, Changing: `based_on`).
 */
async function correctOne(id: string, request: Request, notebook: Notebook): Promise<Response> {
	const { based_on, ...sent } = (await request.json()) as Schemas['EntityToCorrect'];
	const entity = notebook.entities.find((each) => each.id === id);
	if (!entity) return noSuchEntity();
	const fields = fieldsWhere(sent, (name) => sent[name] !== entity[name]);
	const since = notebook.corrections.slice(correctionsBefore(based_on));
	const isRefused = (name: keyof Fields) =>
		since.some((each) => 'fields' in each && each.entity === id && each.fields[name] !== undefined);
	if (Object.keys(fieldsWhere(fields, isRefused)).length > 0)
		return changedSince(
			afterCorrections('position-12', notebook),
			fieldsWhere(
				{ title: entity.title, summary: entity.summary, list_id: entity.list_id },
				(name) => fields[name] !== undefined && isRefused(name)
			)
		);
	if (Object.keys(fields).length > 0) correct(notebook, id, fields);
	const body: Schemas['Answer_EntityWithJournal_'] = {
		position: afterCorrections('position-11', notebook),
		data: { ...entity, ...fields, journal: notebook.journals[id] ?? [] }
	};
	return Response.json(body);
}

/** An entry with the id of its entity, one that was removed with an empty text. */
function entryOf(id: string, { journals, removed }: Notebook) {
	const gone = removed[id];
	if (gone) return { ...gone, entry: { ...gone.entry, text: '' } };
	for (const [entity, journal] of Object.entries(journals)) {
		const found = journal.find((each) => each.id === id);
		if (found) return { entity, entry: found };
	}
	return undefined;
}

/** Corrects an entry, as any user of the campaign can: an empty text removes it, and another brings it back. */
export function correctText(notebook: Notebook, id: string, text: string): void {
	const found = entryOf(id, notebook);
	if (!found) throw new Error('the campaign has no such entry');
	const { entity, entry: before } = found;
	const removed = Object.fromEntries(
		Object.entries(notebook.removed).filter(([each]) => each !== id)
	);
	const others = (notebook.journals[entity] ?? []).filter((each) => each.id !== id);
	const mentioned_entities = mentionedIn(text, notebook);
	const journal = [...others, { ...before, text, mentioned_entities }].toSorted(
		(one, other) => one.session_number - other.session_number
	);
	notebook.corrections.push({ entry: id });
	notebook.removed = text === '' ? { ...removed, [id]: { entity, entry: before } } : removed;
	notebook.journals[entity] = text === '' ? others : journal;
}

/** The entities that a stored text mentions, as an entry has them. */
function mentionedIn(text: string, { entities }: Notebook): Schemas['MentionedEntity'][] {
	return entities
		.filter(({ id }) => text.includes(`@[e:${id}]`))
		.map(({ id, title }) => ({ id, title }));
}

/** Makes the entities that a text mentions as new ones, and gives it with an id for each. */
function withNewEntities(
	{ text, new_entities = [] }: WithNewEntities & { text: string },
	notebook: Notebook
): string {
	return new_entities.reduce((sofar, { key, list_id, title }) => {
		const id = `made-${String(notebook.entities.length)}`;
		const made = { id, list_id, title, summary: '', parent_id: null, latest_session_number: null };
		notebook.entities = [made, ...notebook.entities];
		return sofar.replaceAll(`@[new:${key}]`, `@[e:${id}]`);
	}, text);
}

/** What a request that was saved before is answered with, or `undefined` for a new one (docs/design/api.md, Adding: `request_id`). */
function answerToRepeat(
	sent: Schemas['EntryToCorrect'],
	{ data, text }: { data: Schemas['EntityWithJournal']; text: string },
	notebook: Notebook
): Response | undefined {
	const before = sent.request_id && notebook.requests[sent.request_id];
	if (!before) return undefined;
	if (before !== JSON.stringify(sent))
		return savedBefore(data, afterCorrections('position-12', notebook));
	if (text === '') return savedAndRemoved();
	const body: Schemas['Answer_EntityWithJournal_'] = {
		position: afterCorrections('position-11', notebook),
		data
	};
	return Response.json(body);
}

/** Whether an entry was changed after a read with this position. */
function isChangedSince(basedOn: string, id: string, { corrections }: Notebook): boolean {
	return corrections
		.slice(correctionsBefore(basedOn))
		.some((each) => 'entry' in each && each.entry === id);
}

/** Why a correction that would change an entry is refused, if it is (docs/design/api.md, Correcting an entry). */
function refusalToCorrect(
	sent: Schemas['EntryToCorrect'],
	{ id, text, mentioned_entities }: Schemas['Entry'],
	notebook: Notebook
): Response | undefined {
	if (lacksListFor(sent, notebook)) return noSuchList();
	if (!isChangedSince(sent.based_on, id, notebook)) return undefined;
	return changedSince(afterCorrections('position-12', notebook), { text, mentioned_entities });
}

/**
 * Replaces the text of an entry, a blank one with an empty one, or refuses when it would
 * become different and was corrected after `based_on` (docs/design/api.md, Correcting an entry).
 */
async function correctEntryOf(id: string, request: Request, notebook: Notebook): Promise<Response> {
	const sent = (await request.json()) as Schemas['EntryToCorrect'];
	const found = entryOf(id, notebook);
	const entity = notebook.entities.find((each) => each.id === found?.entity);
	if (!found || !entity) return noSuchEntry();
	const answer = () => ({
		position: afterCorrections('position-11', notebook),
		data: { ...entity, journal: notebook.journals[entity.id] ?? [] }
	});
	const repeat = answerToRepeat(sent, { data: answer().data, text: found.entry.text }, notebook);
	if (repeat) return repeat;
	const text = sent.text.trim() === '' ? '' : sent.text;
	if (text !== found.entry.text) {
		const refusal = refusalToCorrect(sent, found.entry, notebook);
		if (refusal) return refusal;
		correctText(notebook, id, withNewEntities({ ...sent, text }, notebook));
		if (sent.request_id) notebook.requests[sent.request_id] = JSON.stringify(sent);
	}
	const body: Schemas['Answer_EntityWithJournal_'] = answer();
	return Response.json(body);
}

/** Corrects a member, as any user of the campaign can. */
function correctFieldsOf(notebook: Notebook, id: string, of: MemberFields): void {
	notebook.corrections.push({ member: id, of });
	notebook.members = notebook.members.map((each) => (each.id === id ? { ...each, ...of } : each));
}

/** Corrects a member's name, as any user of the campaign can. */
export function rename(notebook: Notebook, id: string, name: string): void {
	correctFieldsOf(notebook, id, { name });
}

/** Archives a member, or brings them back, as any user of the campaign can. */
export function archive(notebook: Notebook, id: string, archived = true): void {
	correctFieldsOf(notebook, id, { archived });
}

/** Links a member to a user, or to none, or has them wait for a username, as any user of the campaign can, or as a login does. */
export function link(
	notebook: Notebook,
	id: string,
	user_id: string | null,
	waits_for: string | null = null
): void {
	const before = notebook.members.find((each) => each.id === id);
	const fields = { user_id, waits_for };
	const isChange = ([field, value]: [string, unknown]) =>
		value !== before?.[field as keyof typeof fields];
	correctFieldsOf(notebook, id, Object.fromEntries(Object.entries(fields).filter(isChange)));
}

/** A username in the form in which the server tells it from others: capitals and the spaces around it make no difference. */
const comparable = (username: string) => username.trim().toLowerCase().toUpperCase();

/** Whether two usernames are one to the server. */
const isSameUsername = (one: string | null, other: string) =>
	one !== null && comparable(one) === comparable(other);

/** The user who has a username: of several the first, where the server means the last who logged in. */
function userNamed(username: string, { usersToLink, otherUsers }: Notebook) {
	return [...usersToLink, ...otherUsers].find((each) =>
		isSameUsername(each.preferred_username, username)
	);
}

/**
 * Someone logs in for the first time, and is linked to the member who waits for their username, unless
 * the campaign is archived or they have a member there (docs/design/api.md, Waiting for a user).
 */
export function logInAs(notebook: Notebook, user: UserNames): void {
	notebook.otherUsers.push(user);
	const username = user.preferred_username;
	const waits = notebook.members.find(
		({ waits_for }) => username !== null && isSameUsername(waits_for, username)
	);
	const isPassedOver =
		notebook.campaigns.some(({ archived }) => archived) ||
		notebook.members.some(({ user_id }) => user_id === user.id);
	if (waits && !isPassedOver) link(notebook, waits.id, user.id);
}

/** What a correction or an addition puts in the place of a member's link, a username that a user has being that user; `undefined` when it puts nothing there. */
function linkAskedFor(
	{ user_id, waits_for }: Pick<Schemas['MemberToCorrect'], 'user_id' | 'waits_for'>,
	notebook: Notebook
): Pick<Schemas['Member'], 'user_id' | 'waits_for'> | undefined {
	if (user_id) return { user_id, waits_for: null };
	if (typeof waits_for !== 'string') return undefined;
	const user = userNamed(waits_for, notebook);
	return user
		? { user_id: user.id, waits_for: null }
		: { user_id: null, waits_for: waits_for.trim() };
}

/** The refusal to have a member wait for a username, if there is one (docs/design/api.md, Waiting for a user). */
function refusalToWait(
	username: string,
	member: Schemas['Member'],
	notebook: Notebook
): Response | undefined {
	const waits = notebook.members.find(
		({ id, waits_for }) => id !== member.id && isSameUsername(waits_for, username)
	);
	if (waits) return usernameWaitedFor(waits, afterCorrections('position-12', notebook));
	return member.user_id === null ? undefined : memberIsLinked();
}

/** The refusal of a link that would make this member different, if there is one (docs/design/api.md, Linking a user). */
function refusalToLink(
	user: string,
	member: Schemas['Member'],
	notebook: Notebook
): Response | undefined {
	const { members, usersToLink, otherUsers } = notebook;
	if (![...usersToLink, ...otherUsers].some(({ id }) => id === user)) return noSuchUser();
	const has = members.find(({ user_id }) => user_id === user);
	if (has) return userHasAMember(has, afterCorrections('position-12', notebook));
	return member.user_id === null ? undefined : memberIsLinked();
}

/** The refusal of what a correction or an addition makes of a member's link, if it changes that and there is one. */
function refusalOfLink(
	{ user_id, waits_for }: MemberFields,
	member: Schemas['Member'],
	notebook: Notebook
): Response | undefined {
	if (user_id) return refusalToLink(user_id, member, notebook);
	return waits_for ? refusalToWait(waits_for, member, notebook) : undefined;
}

/** What a request corrects of a member, unless this server does not take that. */
async function correctionOfMember(request: Request): Promise<Schemas['MemberToCorrect']> {
	const correction = (await request.json()) as Schemas['MemberToCorrect'];
	if (Object.keys(correction).length < 2 || correction.waits_for?.trim() === '')
		throw new Error('the server takes no correction of nothing, and no blank username');
	if ('user_id' in correction && 'waits_for' in correction)
		throw new Error('this server does not know how to correct both of a member at once');
	return correction;
}

/**
 * Corrects a member's name, whether they are archived, which user they are linked to and which
 * username they wait for, or refuses each that would become different and was corrected after
 * `based_on` (docs/design/api.md, Correcting a member). A link takes away the username that they wait
 * for; unlinking leaves that alone. A user who
 * archives their own member or unlinks themselves is not given the campaign any more.
 */
async function correctMemberOf(
	id: string,
	request: Request,
	notebook: Notebook
): Promise<Response> {
	const { based_on, ...asked } = await correctionOfMember(request);
	const member = notebook.members.find((each) => each.id === id);
	if (!member) return noSuchMember();
	const since = notebook.corrections
		.slice(correctionsBefore(based_on))
		.flatMap((each) => ('member' in each && each.member === id ? [each.of] : []));
	const sent = Object.entries({ ...asked, ...linkAskedFor(asked, notebook) });
	const isChange = ([field, value]: [string, unknown]) =>
		value !== member[field as keyof MemberFields];
	const fields: MemberFields = Object.fromEntries(sent.filter(isChange));
	const refused = Object.keys(fields).filter((field) => since.some((of) => field in of));
	if (refused.length > 0) {
		const now = refused.map((field) => [field, member[field as keyof MemberFields]]);
		return changedSince(
			afterCorrections('position-12', notebook),
			Object.fromEntries(now) as MemberFields
		);
	}
	const refusal = refusalOfLink(fields, member, notebook);
	if (refusal) return refusal;
	if (Object.keys(fields).length > 0) correctFieldsOf(notebook, id, fields);
	const body: Schemas['Answer_Member_'] = {
		position: afterCorrections('position-16', notebook),
		data: { ...member, ...fields }
	};
	return Response.json(body);
}

/**
 * The users to choose from when a member is linked, or the one who has a `preferred_username`
 * (docs/design/api.md, Users to link). Of several with one name it gives the first,
 * and for a blank one nobody, which the server refuses.
 */
function usersFor(username: string | null, notebook: Notebook): Schemas['UserToLink'][] {
	const { members, usersToLink } = notebook;
	const exact = username === null ? undefined : userNamed(username, notebook);
	const found = username === null ? usersToLink : exact ? [exact] : [];
	return found.map((each) => ({
		...each,
		member: members.find(({ user_id }) => user_id === each.id) ?? null
	}));
}

/** The answer to a read of one of a campaign's parts, or `undefined` for one it does not have. */
function partOf(part: string, query: URLSearchParams, notebook: Notebook): Response | undefined {
	switch (part) {
		case 'lists': {
			const body: Schemas['Answer_list_List__'] = {
				position: afterCorrections(POSITIONS.lists, notebook),
				data: notebook.lists
			};
			return Response.json(body);
		}
		case 'entities': {
			const body: Schemas['Answer_list_Entity__'] = {
				position: afterCorrections(POSITIONS.entities, notebook),
				data: notebook.entities
			};
			return Response.json(body);
		}
		case 'sessions': {
			const body: Schemas['Answer_list_Session__'] = {
				position: POSITIONS.sessions,
				data: notebook.sessions
			};
			return Response.json(body);
		}
		case 'members': {
			const body: Schemas['Answer_list_Member__'] = {
				position: afterCorrections(POSITIONS.members, notebook),
				data: notebook.members
			};
			return Response.json(body);
		}
		case 'users': {
			const body: Schemas['Answer_list_UserToLink__'] = {
				position: afterCorrections(POSITIONS.users, notebook),
				data: usersFor(query.get('preferred_username'), notebook)
			};
			return Response.json(body);
		}
		case 'title_matches': {
			const body: Schemas['Answer_list_Entity__'] = {
				position: POSITIONS.matches,
				data: matching(query.get('typed') ?? '', notebook)
			};
			return Response.json(body);
		}
		default:
			return undefined;
	}
}

/** The answer to a read of one entity with its journal, or `undefined` for one the campaign does not have. */
function entityOf(id: string, notebook: Notebook): Response | undefined {
	const { entities, journals } = notebook;
	const entity = entities.find((each) => each.id === id);
	if (!entity) return undefined;
	const body: Schemas['Answer_EntityWithJournal_'] = {
		position: afterCorrections(POSITIONS.entity, notebook),
		data: { ...entity, journal: journals[id] ?? [] }
	};
	return Response.json(body);
}

/**
 * Every campaign, to an admin: those that the user is part of, with how many members are in use and
 * have a user, and the others. The refusal to anyone else.
 */
function everyCampaign(notebook: Notebook): Response {
	if (!notebook.user.is_admin) return notAnAdmin();
	const body: Schemas['Answer_list_CampaignForAdmin__'] = {
		position: afterCampaignCorrections(POSITIONS.campaigns, notebook),
		data: [
			...notebook.campaigns.map(({ id, name, archived }) => ({
				id,
				name,
				archived,
				...countsOf(asIn(id, notebook))
			})),
			...notebook.othersCampaigns
		]
	};
	return Response.json(body);
}

/** The id of the campaign that an address is in, if it is in one. */
function campaignIn(path: string): string | undefined {
	const id = /^\/api\/campaigns\/([^/]+)\//.exec(path)?.[1];
	return id && decodeURIComponent(id);
}

/** The notebook as it is in one campaign: with that one's members, where `othersMembers` has them. */
function asIn(campaign: string, notebook: Notebook): Notebook {
	const { othersCampaigns, othersMembers } = notebook;
	if (!othersMembers[campaign] && !othersCampaigns.some(({ id }) => id === campaign))
		return notebook;
	return {
		...notebook,
		get members() {
			return othersMembers[campaign] ?? [];
		},
		set members(members) {
			othersMembers[campaign] = members;
		}
	};
}

/** Whether the user is part of the campaign that this notebook has the members of. */
const isPartOf = ({ members, user }: Notebook) =>
	members.some(({ user_id, archived }) => user_id === user.id && !archived);

/** How many members of a campaign are in use, and how many of those have a user. */
function countsOf({ members }: Notebook) {
	const inUse = members.filter(({ archived }) => !archived);
	const linked = inUse.filter(({ user_id }) => user_id !== null);
	return { members: inUse.length, linked_members: linked.length };
}

/** Every user who has a name, to an admin, by name: those whom only their username finds elsewhere too. The refusal to anyone else. */
function everyUser({ user, usersToLink, otherUsers }: Notebook): Response {
	if (!user.is_admin) return notAnAdmin();
	const shown = ({ name, preferred_username }: UserNames) => name ?? preferred_username ?? '';
	const body: Schemas['Answer_list_UserWithName__'] = {
		position: POSITIONS.campaigns,
		data: [...usersToLink, ...otherUsers].toSorted((one, other) =>
			shown(one).localeCompare(shown(other))
		)
	};
	return Response.json(body);
}

/** Takes a campaign that the user left from theirs: an admin still has it, among the others. */
function letGoOf(id: string, notebook: Notebook): void {
	const left = notebook.campaigns.find((each) => each.id === id);
	notebook.campaigns = notebook.campaigns.filter((each) => each !== left);
	if (!left || !notebook.user.is_admin) return;
	const there = asIn(id, notebook);
	notebook.othersMembers[id] = there.members;
	const { name, archived } = left;
	notebook.othersCampaigns = [
		...notebook.othersCampaigns,
		{ id, name, archived, ...countsOf(there) }
	];
}

/** Puts a campaign that an admin has made themselves part of among theirs. It has no session then. */
function letInto(id: string, notebook: Notebook): void {
	const joined = notebook.othersCampaigns.find((each) => each.id === id);
	if (!joined) return;
	notebook.othersCampaigns = notebook.othersCampaigns.filter((each) => each !== joined);
	const { name, archived } = joined;
	const numbers = { first_session_number: 1, next_session_number: 1 };
	notebook.campaigns = [...notebook.campaigns, { id, name, archived, ...numbers }];
}

/** The answer to a read of an address, or `undefined` for one that is no campaign's. */
function answerTo({ pathname: path, searchParams }: URL, notebook: Notebook): Response | undefined {
	if (path === '/api/campaigns') {
		const body: Schemas['Answer_list_Campaign__'] = {
			position: afterCampaignCorrections(POSITIONS.campaigns, notebook),
			data: notebook.campaigns
		};
		return Response.json(body);
	}
	if (path === '/api/me') return Response.json(notebook.user);
	if (path === '/api/admin/campaigns') return everyCampaign(notebook);
	if (path === '/api/admin/users') return everyUser(notebook);
	const campaign = campaignIn(path);
	if (campaign === undefined) return undefined;
	const part = path.split('/').slice(4).join('/');
	const entity = /^entities\/([^/]+)$/.exec(part)?.[1];
	if (entity !== undefined) return entityOf(entity, notebook);
	return partOf(part, searchParams, asIn(campaign, notebook));
}

/** The answer to a request that added this member, now or, for a repeat, before. */
function answerAdded(member: Schemas['Member'], status: 200 | 201): Response {
	const body: Schemas['Answer_Member_'] = { position: 'position-15', data: member };
	return Response.json(body, { status });
}

/** What a request has of a member to add, unless the server does not take that. */
async function additionOfMember(request: Request): Promise<Schemas['MemberToAdd']> {
	const addition = (await request.json()) as Schemas['MemberToAdd'];
	if ('user_id' in addition && 'waits_for' in addition)
		throw new Error('the server takes no member with both a user and a username');
	const known = ['request_id', 'name', 'user_id', 'waits_for'];
	if (Object.keys(addition).some((field) => !known.includes(field)))
		throw new Error('the server takes nothing else of a member to add');
	if (Object.values(addition).some((value) => typeof value !== 'string' || !value.trim()))
		throw new Error('the server takes no null and nothing blank of a member to add');
	return addition;
}

/**
 * Adds a member with a name, and with a user, a username to wait for or neither, answers a repeat
 * with the member as they are now, or refuses a request that came before with anything else in it, to
 * the letter, and then a user who cannot be linked or a username that cannot be waited for
 * (docs/design/api.md, Adding a member).
 */
async function addMember(request: Request, notebook: Notebook): Promise<Response> {
	const { request_id, name, ...link } = await additionOfMember(request);
	const sent = JSON.stringify([name, link.user_id, link.waits_for]);
	const before = notebook.addedMembers[request_id];
	if (before) {
		const known = notebook.members.find(({ id }) => id === before.id);
		return known && before.sent === sent ? answerAdded(known, 200) : savedBefore(known ?? null);
	}
	const id = `added-member-${String(notebook.members.length)}`;
	const added = { id, name, user_id: null, waits_for: null, archived: false };
	const asked = linkAskedFor(link, notebook);
	const refusal = asked && refusalOfLink(asked, added, notebook);
	if (refusal) return refusal;
	const member = { ...added, ...asked };
	notebook.members = [...notebook.members, member];
	notebook.addedMembers[request_id] = { id, sent };
	return answerAdded(member, 201);
}

/** What a request has of a campaign to make, unless the server does not take that. */
async function campaignToMake(request: Request): Promise<Schemas['CampaignToMake']> {
	const toMake = (await request.json()) as Schemas['CampaignToMake'];
	const { first_member: member } = toMake;
	const fields = [toMake, member].map((each) => Object.keys(each).toSorted().join());
	if (fields[0] !== 'first_member,name,request_id')
		throw new Error('the server takes this and nothing else of a campaign to make');
	if (!['name,user_id', 'name,waits_for'].includes(fields[1] ?? ''))
		throw new Error('the server takes a first member with a user or a username, and not both');
	if ([toMake.name, ...Object.values(member)].some((value) => !value.trim()))
		throw new Error('the server takes nothing blank of a campaign to make');
	return toMake;
}

/**
 * Makes a campaign with its first member for an admin, answers a repeat with the campaign as it was
 * made, or refuses a request that came before with anything else in it, and then a user who is not
 * there (docs/design/api.md, Making a campaign). It goes among the user's own campaigns or the
 * others', by who its first member is.
 */
async function makeCampaign(request: Request, notebook: Notebook): Promise<Response> {
	if (!notebook.user.is_admin) return notAnAdmin();
	const { request_id, ...toMake } = await campaignToMake(request);
	const sent = JSON.stringify(toMake);
	const before = notebook.madeCampaigns[request_id];
	if (before?.sent === sent) return answerMade(before.made, 200);
	if (before)
		return savedBefore(notebook.campaigns.find(({ id }) => id === before.made.id) ?? null);
	const { name, ...link } = toMake.first_member;
	const nobody = { id: 'first-member', name, user_id: null, waits_for: null, archived: false };
	const asked = linkAskedFor(link, notebook);
	const refusal = asked && refusalOfLink(asked, nobody, { ...notebook, members: [] });
	if (refusal) return refusal;
	const id = `made-campaign-${String(Object.keys(notebook.madeCampaigns).length)}`;
	const numbers = { first_session_number: 1, next_session_number: 1 };
	const made = { id, name: toMake.name, archived: false, ...numbers };
	notebook.othersMembers[id] = [{ ...nobody, ...asked }];
	notebook.madeCampaigns[request_id] = { made, sent };
	if (isPartOf(asIn(id, notebook))) notebook.campaigns = [...notebook.campaigns, made];
	else
		notebook.othersCampaigns = [
			...notebook.othersCampaigns,
			{ id, name: made.name, archived: false, ...countsOf(asIn(id, notebook)) }
		];
	return answerMade(made, 201);
}

/** The answer to a request that made this campaign, now or, for a repeat, before. */
function answerMade(made: Schemas['Campaign'], status: 200 | 201): Response {
	const body: Schemas['Answer_Campaign_'] = { position: 'position-20', data: made };
	return Response.json(body, { status });
}

/** A list's name in the form in which the server tells it from others. */
const comparableName = (name: string) => name.trim().toLowerCase();

/** The one of these lists that has a name, if one does. */
const listWithName = (lists: readonly Schemas['List'][], name: string) =>
	lists.find((each) => comparableName(each.name) === comparableName(name));

/**
 * Gives the lists in use this order, with the archived ones after them, and each its place in that.
 * Every list that got another place counts as corrected, as on the server.
 */
function arrange(notebook: Notebook, inUse: Schemas['List'][], archived: Schemas['List'][]): void {
	const before = placesOf(notebook);
	notebook.lists = [...inUse, ...archived].map((each, at) => ({ ...each, place: at + 1 }));
	for (const { id, place } of notebook.lists)
		if (before.indexOf(id) + 1 !== place) notebook.corrections.push({ list: id, of: { place } });
}

/** The ids of all lists in the order of their places on the server, where the archived ones are last. */
const placesOf = ({ lists }: Notebook) =>
	[...lists.filter((each) => !each.archived), ...lists.filter((each) => each.archived)].map(
		({ id }) => id
	);

/** Moves a list in use to a place among those, as any user of the campaign can. */
export function putList(notebook: Notebook, id: string, place: number): void {
	const inUse = notebook.lists.filter((each) => !each.archived);
	const moved = inUse.filter((each) => each.id === id);
	const others = inUse.filter((each) => each.id !== id);
	const archived = notebook.lists.filter((each) => each.archived);
	arrange(notebook, others.toSpliced(place - 1, 0, ...moved), archived);
}

/**
 * Archives a list in use, or brings an archived one back, as any user of the campaign can. It goes
 * after those that stay in use and before the other archived ones: last of the former, or first of the latter.
 */
function setListArchived(notebook: Notebook, id: string, archived: boolean): void {
	const { lists } = notebook;
	const changed = lists.filter((each) => each.id === id).map((each) => ({ ...each, archived }));
	const others = lists.filter((each) => each.id !== id);
	const inUse = others.filter((each) => !each.archived);
	const away = others.filter((each) => each.archived);
	notebook.corrections.push({ list: id, of: { archived } });
	if (archived) arrange(notebook, inUse, [...changed, ...away]);
	else arrange(notebook, [...inUse, ...changed], away);
}

/** Archives a list in use, as any user of the campaign can. */
export function putListAway(notebook: Notebook, id: string): void {
	setListArchived(notebook, id, true);
}

/** Brings an archived list back, as any user of the campaign can. */
export function bringListBack(notebook: Notebook, id: string): void {
	setListArchived(notebook, id, false);
}

/** Whether the server lets a list have a place: any that a list in use has, or its own for an archived one. */
function canHavePlace({ id, archived }: Schemas['List'], place: number, notebook: Notebook) {
	if (archived) return placesOf(notebook).indexOf(id) + 1 === place;
	return place <= notebook.lists.filter((each) => !each.archived).length;
}

/** Corrects a list's name or whether it has a checkbox, as any user of the campaign can. */
export function changeList(
	notebook: Notebook,
	id: string,
	of: Pick<ListFields, 'name' | 'has_checkbox'>
): void {
	notebook.corrections.push({ list: id, of });
	notebook.lists = notebook.lists.map((each) => (each.id === id ? { ...each, ...of } : each));
}

const YES_OR_NO = { takes: (value: unknown) => typeof value === 'boolean', what: 'a boolean' };

/** What the server takes for each field of a list to correct. */
const LIST_FIELDS: Record<keyof ListFields, { takes: (value: unknown) => boolean; what: string }> =
	{
		name: { takes: (value) => String(value).trim() !== '', what: 'a name that is not blank' },
		place: {
			takes: (value) => Number.isInteger(value) && Number(value) >= 1,
			what: 'a whole number from 1'
		},
		has_checkbox: YES_OR_NO,
		has_nesting: YES_OR_NO,
		archived: YES_OR_NO
	};

/** What a request corrects of a list, unless the server does not take that or this one does not know it. */
async function correctionOfList(request: Request): Promise<{ based_on: string } & ListFields> {
	const correction = (await request.json()) as Schemas['ListToCorrect'];
	const { based_on, ...fields } = correction;
	if (Object.keys(fields).length === 0)
		throw new Error('the server takes no correction of nothing');
	for (const [field, value] of Object.entries(fields)) {
		if (!(field in LIST_FIELDS)) throw new Error(`the server knows no ${field} of a list`);
		const { takes, what } = LIST_FIELDS[field as keyof ListFields];
		if (!takes(value)) throw new Error(`the server takes nothing but ${what} for ${field}`);
	}
	if ('archived' in fields && 'place' in fields)
		throw new Error('this server does not know how to archive a list or bring it back at a place');
	return { based_on, ...fields };
}

/**
 * The list in use that has the name of this one, when that keeps a correction from being made: it
 * renames a list that is in use afterwards, or brings one back, by the name it has then.
 */
function takenBy(list: Schemas['List'], fields: ListFields, { lists }: Notebook) {
	const { name, archived } = { ...list, ...fields };
	if (archived || (fields.name === undefined && fields.archived === undefined)) return undefined;
	return listWithName(
		lists.filter((each) => each.id !== list.id && !each.archived),
		name
	);
}

/** Whether a list is the only one in use. */
const isLastInUse = ({ id }: Schemas['List'], { lists }: Notebook): boolean =>
	lists.every((each) => each.archived || each.id === id);

/**
 * Why the server does not make a correction of a list that nobody else's stands in the way of: a
 * place that it cannot have, then that it is to archive the last one in use, and then a name that
 * another list in use has, unless the list is archived afterwards.
 */
function refusalOfList(
	list: Schemas['List'],
	fields: ListFields,
	notebook: Notebook
): Response | undefined {
	if (fields.place !== undefined && !canHavePlace(list, fields.place, notebook))
		return noSuchPlace();
	if (fields.archived && isLastInUse(list, notebook)) return lastListInUse();
	const taken = takenBy(list, fields, notebook);
	return taken && listNameTaken(taken, afterCorrections('position-12', notebook));
}

/**
 * Corrects a list's name, its checkbox and its nesting, moves it, archives it or brings it back, or
 * refuses each that would become different and was corrected after `based_on`, and then what
 * `refusalOfList` does (docs/design/api.md, Correcting a list).
 */
async function correctListOf(id: string, request: Request, notebook: Notebook): Promise<Response> {
	const { based_on, ...sent } = await correctionOfList(request);
	const found = notebook.lists.find((each) => each.id === id);
	if (!found) return noSuchList();
	const list = { ...found, place: placesOf(notebook).indexOf(id) + 1 };
	const since = notebook.corrections
		.slice(correctionsBefore(based_on))
		.flatMap((each) => ('list' in each && each.list === id ? [each.of] : []));
	const fields: ListFields = Object.fromEntries(
		Object.entries(sent).filter(([field, value]) => value !== list[field as keyof ListFields])
	);
	const refused = Object.keys(fields).filter((field) => since.some((of) => field in of));
	if (refused.length > 0) {
		const now = refused.map((field) => [field, list[field as keyof ListFields]]);
		return changedSince(
			afterCorrections('position-12', notebook),
			Object.fromEntries(now) as ListFields
		);
	}
	const refusal = refusalOfList(list, fields, notebook);
	if (refusal) return refusal;
	const { place, archived, ...rest } = fields;
	if (Object.keys(rest).length > 0) changeList(notebook, id, rest);
	if (place !== undefined) putList(notebook, id, place);
	if (archived !== undefined) setListArchived(notebook, id, archived);
	const body: Schemas['Answer_List_'] = {
		position: afterCorrections('position-19', notebook),
		data: { ...list, ...fields, place: placesOf(notebook).indexOf(id) + 1 }
	};
	return Response.json(body);
}

/** The answer to a request that added this list, now or, for a repeat, before. */
function answerAddedList(list: Schemas['List'], status: 200 | 201): Response {
	const body: Schemas['Answer_List_'] = { position: 'position-18', data: list };
	return Response.json(body, { status });
}

/** What a request has of a list to add, unless the server does not take that or this one does not know it. */
async function additionOfList(request: Request): Promise<Schemas['ListToAdd']> {
	const addition = (await request.json()) as Schemas['ListToAdd'];
	if (Object.keys(addition).toSorted().join() !== 'has_checkbox,name,request_id')
		throw new Error('the server takes a list with these three and nothing else');
	if (!addition.name.trim() || typeof addition.has_checkbox !== 'boolean')
		throw new Error('the server takes no blank name and nothing but a boolean for the checkbox');
	return addition;
}

/** The lists with this one last of those in use, after which the archived ones come. */
function withListAdded(
	inUse: readonly Schemas['List'][],
	added: Schemas['List'],
	{ lists }: Notebook
): Schemas['List'][] {
	const archived = lists.filter((each) => each.archived);
	const moved = archived.map((each, at) => ({ ...each, place: added.place + 1 + at }));
	return [...inUse, added, ...moved];
}

/**
 * Adds a list, answers a repeat with the list as it is now, or refuses a request that came before
 * with another name or checkbox, and then a name that another list in use has (docs/design/api.md,
 * Adding a list).
 */
async function addList(request: Request, notebook: Notebook): Promise<Response> {
	const { request_id, name, has_checkbox } = await additionOfList(request);
	const sent = JSON.stringify([name, has_checkbox]);
	const before = notebook.addedLists[request_id];
	if (before) {
		const known = notebook.lists.find(({ id }) => id === before.id);
		return known && before.sent === sent ? answerAddedList(known, 200) : savedBefore(known ?? null);
	}
	const inUse = notebook.lists.filter(({ archived }) => !archived);
	const taken = listWithName(inUse, name);
	if (taken) return listNameTaken(taken);
	const id = `added-list-${String(notebook.lists.length)}`;
	const place = (inUse.at(-1)?.place ?? 0) + 1;
	const added = { id, name, place, has_checkbox, has_nesting: false, archived: false };
	notebook.lists = withListAdded(inUse, added, notebook);
	notebook.addedLists[request_id] = { id, sent };
	return answerAddedList(added, 201);
}

/** What a write is answered with, or `undefined` for an address that takes none. */
async function write(
	path: string,
	request: Request,
	notebook: Notebook
): Promise<Response | undefined> {
	if (path === '/api/campaigns') return makeCampaign(request, notebook);
	const about = /\/entities\/([^/]+)\/journal\/append$/.exec(path)?.[1];
	if (about !== undefined) return append(about, request, notebook);
	if (path.endsWith('/entities')) return add(request, notebook);
	if (path.endsWith('/members')) return changeMembers(path, request, notebook, addMember);
	if (path.endsWith('/lists')) return addList(request, notebook);
	return path.endsWith('/sessions/start') ? start(request, notebook) : undefined;
}

/** What a request corrects of a campaign, unless this server does not take or know that. */
async function correctionOfCampaign(request: Request): Promise<Schemas['CampaignToCorrect']> {
	const correction = (await request.json()) as Schemas['CampaignToCorrect'];
	const { name, first_session_number: first } = correction;
	if (Object.keys(correction).length < 2 || name?.trim() === '')
		throw new Error('the server takes no correction of nothing, and no blank name');
	if ('first_session_number' in correction && !(Number.isInteger(first) && isFirstNumber(first)))
		throw new Error('the server takes no such number for a first session');
	return correction;
}

const isFirstNumber = (number = -1) => number >= 0 && number <= 1_000_000;

/**
 * Corrects a campaign's name and the number of its first session, archives it or brings it back,
 * or refuses each that would become different and was corrected after `based_on`. An archived one
 * takes nothing but being brought back alone (docs/design/api.md, Correcting a campaign). An admin who
 * is not part of it is not given the number, and a request with one is refused whole.
 */
async function correctCampaignOf(
	id: string,
	request: Request,
	notebook: Notebook
): Promise<Response> {
	const campaign = correctableIn(notebook, id);
	if (!campaign) return noSuchCampaign();
	const { based_on, ...sent } = await correctionOfCampaign(request);
	if (campaign.first_session_number === null && 'first_session_number' in sent)
		return noSuchCampaign();
	if (campaign.archived && JSON.stringify(sent) !== '{"archived":false}') return campaignArchived();
	const since = notebook.campaignCorrections
		.slice(correctionsBefore(based_on))
		.flatMap((each) => (each.campaign === id ? [each.of] : []));
	const fields: CampaignFields = Object.fromEntries(
		Object.entries(sent).filter(
			([field, value]) => value !== campaign[field as keyof CampaignFields]
		)
	);
	const refused = Object.keys(fields).filter((field) => since.some((of) => field in of));
	if (refused.length > 0) {
		const now = refused.map((field) => [field, campaign[field as keyof CampaignFields]]);
		return changedSince(
			afterCampaignCorrections('position-14', notebook),
			Object.fromEntries(now) as CampaignFields
		);
	}
	changeCampaign(id, fields, notebook);
	const body: Schemas['Answer_CorrectedCampaign_'] = {
		position: afterCampaignCorrections('position-13', notebook),
		data: correctableIn(notebook, id) ?? campaign
	};
	return Response.json(body);
}

/** The campaign as an answer to a correction has it: one that the user is not part of for an admin alone, without its numbers. */
function correctableIn(
	{ campaigns, othersCampaigns, user }: Notebook,
	id: string
): Schemas['CorrectedCampaign'] | undefined {
	const own = campaigns.find((each) => each.id === id);
	const other = user.is_admin ? othersCampaigns.find((each) => each.id === id) : undefined;
	if (own || !other) return own;
	const { name, archived } = other;
	return { id, name, archived, first_session_number: null, next_session_number: null };
}

/** Changes these fields of a campaign, whose sessions have to be the notebook's for a number. */
function changeCampaign(id: string, fields: CampaignFields, notebook: Notebook): void {
	const { name, first_session_number: first, archived } = fields;
	if (first !== undefined && notebook.campaigns[0]?.id !== id)
		throw new Error('this server only knows the sessions of the first campaign');
	if (archived !== undefined) correctFieldsOfCampaign(notebook, id, { archived });
	if (name !== undefined) correctFieldsOfCampaign(notebook, id, { name });
	if (first !== undefined) renumber(notebook, first);
}

/**
 * Adds or corrects a member of the campaign at an address. A user who has no member in use there by
 * then is not given the campaign any more, and one who has one from now on is.
 */
async function changeMembers(
	path: string,
	request: Request,
	notebook: Notebook,
	change: (request: Request, notebook: Notebook) => Promise<Response>
): Promise<Response> {
	const id = campaignIn(path) ?? '';
	const there = asIn(id, notebook);
	const wasPartOfIt = isPartOf(there);
	const answer = await change(request, there);
	if (wasPartOfIt && !isPartOf(there)) letGoOf(id, notebook);
	if (!wasPartOfIt && isPartOf(there)) letInto(id, notebook);
	return answer;
}

/** Corrects the campaign, the entity, the entry, the member or the list at an address, or refuses. */
async function correctAt(path: string, request: Request, notebook: Notebook): Promise<Response> {
	const campaign = /^\/api\/campaigns\/([^/]+)$/.exec(path)?.[1];
	if (campaign !== undefined) return correctCampaignOf(campaign, request, notebook);
	const [, what, id = ''] = /\/(entities|entries|members|lists)\/([^/]+)$/.exec(path) ?? [];
	if (what === 'entities') return correctOne(id, request, notebook);
	if (what === 'lists') return correctListOf(id, request, notebook);
	if (what === 'members')
		return changeMembers(path, request, notebook, (sent, there) =>
			correctMemberOf(id, sent, there)
		);
	return what ? correctEntryOf(id, request, notebook) : new Response(null, { status: 404 });
}

/**
 * The refusal of a request in a campaign that the notebook does not give, as it is to a user who
 * was put out, or of a change in an archived one; `undefined` for any other request. Of the others'
 * campaigns an admin is given the members and the users to link (docs/design/api.md, An admin and any
 * campaign).
 */
function refusalIn(
	path: string,
	{ method }: Request,
	{ campaigns, othersCampaigns, user }: Notebook
): Response | undefined {
	const about = campaignIn(path);
	if (about === undefined) return undefined;
	const isOfRoster = /^\/api\/campaigns\/[^/]+\/(members|users)(\/|$)/.test(path);
	const given = user.is_admin && isOfRoster ? [...campaigns, ...othersCampaigns] : campaigns;
	const campaign = given.find(({ id }) => id === about);
	if (!campaign) return noSuchCampaign();
	return campaign.archived && method !== 'GET' ? campaignArchived() : undefined;
}

/** The position of an answer about campaigns, which says too how many corrections of one came before it. */
function afterCampaignCorrections(position: string, notebook: Notebook): string {
	return afterCorrections(position, { corrections: notebook.campaignCorrections });
}

/** Someone archives every campaign of the notebook, or brings them back. */
export function setArchived(notebook: Notebook, archived: boolean): void {
	for (const { id } of notebook.campaigns) correctFieldsOfCampaign(notebook, id, { archived });
}

/**
 * A `fetch` answered by a server that holds `notebook`, read at each request. An
 * entity, a text, a member or a list it is asked to add, a campaign to make, a correction, or a session to start, goes into
 * `notebook`, for the reads after it.
 *
 * @param notebook - What the server holds; a test may change it between requests.
 * @param instead - What answers a request first, for a refusal or another route.
 */
export function serving(
	notebook: Notebook,
	instead: (path: string, request: Request) => Response | undefined = () => undefined
): (request: Request) => Promise<Response> {
	return async (request) => {
		const url = new URL(request.url);
		const path = url.pathname;
		const first = instead(path, request);
		if (first) return first;
		const refusal = refusalIn(path, request, notebook);
		if (refusal) return refusal;
		if (request.method === 'PATCH') return correctAt(path, request, notebook);
		const reads = request.method === 'GET' ? answerTo(url, notebook) : undefined;
		const writes = request.method === 'POST' ? await write(path, request, notebook) : undefined;
		return reads ?? writes ?? new Response(null, { status: 404 });
	};
}

/**
 * A server that holds `notebook` and has the first save, though its answer is lost. The same
 * request again gets that answer, where the server gives the entity as it is by then; another
 * one with its `request_id` is refused with what the first one wrote (docs/design/api.md,
 * Adding: `request_id`).
 */
export function losingFirstAnswer(notebook: Notebook): (request: Request) => Promise<Response> {
	const server = serving(notebook);
	let first: { id: string; sent: string; answer: Schemas['AnswerWithSession'] } | undefined;
	return async (request) => {
		if (request.method !== 'POST') return server(request);
		const sent = await request.clone().text();
		const { request_id: id } = JSON.parse(sent) as { request_id: string };
		if (!first) {
			const answer = (await (await server(request)).json()) as Schemas['AnswerWithSession'];
			first = { id, sent, answer };
			throw new TypeError('connection lost');
		}
		const refusal = refusalIn(new URL(request.url).pathname, request, notebook);
		if (refusal) return refusal;
		// The server knows the members and the lists it added, and the campaigns it made, by itself.
		if (id !== first.id || /\/(members|lists|campaigns)$/.test(request.url)) return server(request);
		if (sent === first.sent) return Response.json(first.answer);
		const about = first.answer.data.id;
		const written = notebook.entities.find((each) => each.id === about);
		if (!written) throw new Error('the first save wrote nothing');
		return savedBefore({ ...written, journal: notebook.journals[about] ?? [] });
	};
}

/** A server that holds `notebook` and has the first correction, though its answer is lost. */
export function losingFirstCorrection(notebook: Notebook): (request: Request) => Promise<Response> {
	const server = serving(notebook);
	let isLost = false;
	return async (request) => {
		const answer = await server(request);
		if (request.method !== 'PATCH' || isLost) return answer;
		isLost = true;
		throw new TypeError('connection lost');
	};
}
