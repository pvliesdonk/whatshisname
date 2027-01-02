// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The campaign the notebook shows, as last read from the server. Kept apart
// from the API client, which stays free of Svelte.

import { placeAt, type Address, type Place } from '#lib/address.ts';
import {
	readCampaigns,
	readCurrentUser,
	readEntities,
	readLists,
	readMembers,
	readSessions,
	type Answer,
	type Api,
	type Campaign,
	type Entity,
	type Failure,
	type List,
	type Member,
	type Read,
	type Session,
	type User
} from '#lib/api/client.ts';
import type { LastCampaign } from '#lib/last-campaign.ts';

/** A campaign with what is in it, the lists, the entities and the members each with their own read's position, and its user, who is part of it. */
export interface CampaignContent {
	readonly campaign: Campaign;
	/** The lists in use, in the campaign's order: the archived ones are left out. */
	readonly lists: Read<readonly List[]>;
	/** The archived lists, in the server's order, from the same read: for Campaign setup and the panel of an entity in one, apart from `lists`, so that nothing else takes one for a list in use. */
	readonly archivedLists: readonly List[];
	/** The entities of all lists together, most recently changed first. */
	readonly entities: Read<readonly Entity[]>;
	/** The campaign's sessions in their order, the latest last. */
	readonly sessions: readonly Session[];
	/** The campaign's roster, in the server's order: as the members were added, the archived ones too. */
	readonly members: Read<readonly Member[]>;
	/** Who the server took this page's user for. */
	readonly user: User;
	/** Every campaign that the user is part of, this one and the archived ones too. */
	readonly campaigns: readonly Campaign[];
	/** Up to which change what is said of those campaigns is true: what a correction of one starts from. */
	readonly campaignsPosition: string;
	/**
	 * Up to which change it is true whether this campaign is archived, once the server said so after
	 * that read: what archiving it or bringing it back starts from then. No other correction does,
	 * since the name and the number are still those of the read.
	 */
	readonly archivedPosition?: string | undefined;
	/**
	 * Up to which change the place of the list last moved is true, once the server said so after the
	 * read of the lists: what a next move starts from then. No other correction of a list does, since
	 * their names and checkboxes are still those of the read.
	 */
	readonly placesPosition?: string | undefined;
}

/** A session as something said of it knows it. */
export interface NumberedSession {
	/** What finds it again; none of what a browser kept before it kept that. */
	readonly id?: string | undefined;
	/** The number that it had then. */
	readonly number: number;
}

/**
 * What the roster's sheets, and what changes a member, ask for of a campaign: nothing of what its
 * group wrote. `CampaignContent` has all of it. Each read gives `members` as a new object, by which
 * these tell that they were read again.
 */
export interface RosterContent extends Pick<CampaignContent, 'members'> {
	readonly campaign: Pick<Campaign, 'id' | 'name' | 'archived'>;
	/** Who looks at the roster, who can be a member of the campaign or not. */
	readonly user: Pick<User, 'id' | 'preferred_username' | 'is_admin'>;
}

/** What the server said of a list that was moved: its place among the lists in use, counted from 1, and up to which change that is true. */
export interface SaidOfPlace {
	readonly place: number;
	readonly position: string;
}

/** What the server said of a campaign after it was read: whether it is archived, and up to which change that is true, if it said that. */
export interface SaidOfArchived {
	readonly archived: boolean;
	readonly position?: string;
}

/**
 * Whether a new entry goes into the campaign's latest session without a
 * question. The server says from which moment it asks (docs/design/api.md,
 * Resources: `asks_from`); whether that has come is for the phone's clock.
 *
 * @param latest - The campaign's latest session.
 * @param now - The moment of the entry.
 */
export function takesEntries(latest: Session, now: Date): boolean {
	return latest.asks_from !== null && now.getTime() < Date.parse(latest.asks_from);
}

/** A user whose campaigns are all archived, so that none opens by itself. */
export type NoneInUse = Pick<CampaignContent, 'user' | 'campaigns'>;

/** What a read finds: one of these. */
interface Found {
	/** The campaign that the address leads to. */
	readonly content?: CampaignContent;
	/** The user, when they are part of no campaign. */
	readonly outsider?: User;
	/** The user and their campaigns, when all are archived and the address names none of them. */
	readonly noneInUse?: NoneInUse;
}

/** That a user asked to leave a campaign. */
interface Leaving {
	readonly campaign: string;
	readonly user: string | undefined;
}

/** The user whom a read last found, with what was known by then of the entities that they mention. */
interface LastSeen {
	readonly user: string;
	readonly entities: readonly Entity[];
}

/**
 * What the reads gave of the campaign that is open: one object for as long as that is the same
 * campaign, also before it is known and while the user is part of none. Another campaign gets one
 * of its own, as does the list of a user's campaigns once this one gives way to that, and this one
 * then stays as it is, so whoever holds it never sees another's parts.
 */
export class OpenCampaign {
	/** Whether the page opened with it, and no other campaign was open before. */
	readonly isFirst: boolean;
	/** What was last read, archived or in use, and with a list moved, as the server said after that; a read that fails leaves it, and one that finds the user in no campaign takes it away. */
	content: CampaignContent | undefined = $state.raw();
	/** The user, when the last read that did not fail found them part of no campaign. */
	outsider: User | undefined = $state.raw();
	/** What the last read that did not fail found when it opened none, because all the user's campaigns are archived. */
	noneInUse: NoneInUse | undefined = $state.raw();
	/**
	 * The entities of the campaign that `outsider` was part of, as this page last read them, for
	 * the titles in what they typed. None of a campaign that another user saw here.
	 */
	lostEntities: readonly Entity[] = $state.raw([]);
	/** The campaign's id, from the first read that gave one on if it was not known before, also once the user is part of none. */
	id: string | undefined = $state.raw();
	/** Whom a read found in the campaign that the user left for this one, if they did. */
	readonly #before: LastSeen | undefined;

	/**
	 * @param isFirst - Whether no other campaign was open before.
	 * @param id - The campaign's id, when it is known before it is read.
	 * @param left - What the user left, if this one is open since: a user who turns out to be part
	 *     of none has the titles of its entities still, for what they typed there.
	 */
	constructor(isFirst: boolean, id?: string, left?: OpenCampaign) {
		this.isFirst = isFirst;
		this.id = id;
		this.#before = left?.lastSeen;
	}

	/** Whom the last read that did not fail found, with the entities as they are known. */
	get lastSeen(): LastSeen | undefined {
		const { content, outsider } = this;
		if (content) return { user: content.user.id, entities: content.entities.data };
		return outsider ? { user: outsider.id, entities: this.lostEntities } : this.#before;
	}

	/** Whether a read gave what to show of it, also that the user is part of none or that none is in use. */
	get wasRead(): boolean {
		return (this.content ?? this.outsider ?? this.noneInUse) !== undefined;
	}

	/** Whether what a read found is of another campaign than this one, or that this one is not to be open. */
	isOtherThan({ content, noneInUse }: Found): boolean {
		if (this.id === undefined) return false;
		return noneInUse !== undefined || (content !== undefined && content.campaign.id !== this.id);
	}

	/** Take what a read found, of this campaign or of none. */
	take({ content, outsider, noneInUse }: Found): void {
		const before = this.lastSeen;
		this.lostEntities = outsider && outsider.id === before?.user ? before.entities : [];
		this.content = content;
		this.outsider = outsider;
		this.noneInUse = noneInUse;
		this.id ??= content?.campaign.id;
	}

	/** Take note of what the server said of a campaign, which may be another than this one. */
	showArchived(id: string, said: SaidOfArchived): void {
		if (!this.content) return;
		const { campaign, campaigns, archivedPosition } = this.content;
		this.content = {
			...this.content,
			campaign: withArchived(campaign, id, said),
			campaigns: campaigns.map((each) => withArchived(each, id, said)),
			archivedPosition: campaign.id === id ? said.position : archivedPosition
		};
	}

	/** Put a list where the server said that it stands, with the others in the order they had, if this is its campaign. */
	showPlace(id: string, list: string, { place, position }: SaidOfPlace): void {
		if (this.content?.campaign.id !== id) return;
		const { lists } = this.content;
		const moved = lists.data.find((each) => each.id === list);
		if (!moved) return;
		const others = lists.data.filter((each) => each !== moved);
		const data = others
			.toSpliced(place - 1, 0, moved)
			.map((each, at) => ({ ...each, place: at + 1 }));
		this.content = {
			...this.content,
			lists: { ...lists, data },
			placesPosition: position
		};
	}
}

/** A campaign, archived or in use as the server said if it is the one with this id. */
function withArchived(campaign: Campaign, id: string, { archived }: SaidOfArchived): Campaign {
	return campaign.id === id ? { ...campaign, archived } : campaign;
}

/** Reads the campaign that the address leads the user to. */
export class CampaignReader {
	/** What the reads gave of it. Another object only once another campaign was read, or none is to be open any more, or the address leads elsewhere. */
	open: OpenCampaign = $state.raw(new OpenCampaign(true));
	/** Every campaign of the user's, as the last read that did not fail found them, but for one archived, brought back or left since. */
	campaigns: readonly Campaign[] = $state.raw([]);
	/** The user whom the last read that did not fail found, in a campaign or in none; nobody before that. They stay while another campaign is opened and is still to be read. */
	user: User | undefined = $state.raw();
	/** Why the last read failed; none while one is under way or after one that did not. */
	failure: Failure | undefined = $state.raw();
	/** Whether the last read to end failed, which stays so while the next one is under way. */
	failed: boolean = $state(false);

	/** Whether a read is under way, so that something the open campaign lacks may still come. */
	reading: boolean = $state(false);
	/** How many changes ended after their screen went, for whatever a screen shows beside the campaign: it reads that again. */
	endedUnseen: number = $state(0);

	/** Which campaigns were asked to be left, by whom, whatever became of that. */
	#leaving: readonly Leaving[] = $state.raw([]);

	readonly #api: Api;
	readonly #address: () => Address;
	readonly #last: LastCampaign;
	/** How many reads were asked for: the number of the latest. */
	#asked = 0;

	/**
	 * @param api - The server.
	 * @param address - What the page's address names, asked at each read.
	 * @param last - Which campaign each user had open last, for an address that names none of theirs.
	 */
	constructor(api: Api, address: () => Address, last: LastCampaign) {
		this.#api = api;
		this.#address = address;
		this.#last = last;
	}

	/** The campaign that an address leads to, as far as the user's campaigns are known: the one that a read of it opens. */
	#campaignAt(address: Address): Campaign | undefined {
		const last = this.user === undefined ? undefined : this.#last.of(this.user.id);
		return placeAt(address, this.campaigns, last).campaign;
	}

	/**
	 * Whether an address leads to another campaign than the open one, or from that one to none since
	 * all are archived, as far as the user's campaigns are known.
	 */
	leadsElsewhere(address: Address): boolean {
		return this.campaigns.length > 0 && this.#campaignAt(address)?.id !== this.open.id;
	}

	/** Open what an address leads to, a campaign or none, in the place of the open one. It is still to be read. */
	goTo(address: Address): void {
		this.open = new OpenCampaign(false, this.#campaignAt(address)?.id);
		this.failure = undefined;
		this.failed = false;
	}

	/**
	 * Take note that the user asks to leave a campaign, before the server is asked: the answer can be
	 * lost, and then a read finds first that they left. The note stays after a try that failed, since
	 * an earlier one can still arrive.
	 */
	startLeaving(id: string): void {
		if (!this.#asksToLeave(id))
			this.#leaving = [...this.#leaving, { campaign: id, user: this.user?.id }];
	}

	/** Whether the user who is logged in, as last read, asked to leave a campaign. */
	#asksToLeave(id: string): boolean {
		return this.#leaving.some(({ campaign, user }) => campaign === id && user === this.user?.id);
	}

	/**
	 * Whether the user asked to leave a campaign and is not part of it any more. Its address then
	 * leads where the front page's does: they know that there is such a campaign. Another user who
	 * logs in is told what anyone is.
	 *
	 * @param id - What an address names first.
	 */
	hasLeft(id: string | undefined): boolean {
		if (id === undefined || !this.#asksToLeave(id)) return false;
		return !this.campaigns.some((each) => each.id === id);
	}

	/**
	 * Let go of a campaign that the user left, at once: nothing of it shows from here on, nor does
	 * a read that was under way bring it back. If it was open, what the front page leads to is open
	 * in its place. The caller reads that.
	 */
	leave(id: string): void {
		this.startLeaving(id);
		this.#asked += 1;
		this.reading = false;
		this.campaigns = this.campaigns.filter((each) => each.id !== id);
		if (this.open.id !== id) return;
		this.open = new OpenCampaign(false, this.#campaignAt({})?.id, this.open);
		this.failure = undefined;
		this.failed = false;
	}

	/**
	 * Read the campaign from the server, afresh each time. Of reads that
	 * overlap only the one asked for last counts, whichever is answered last.
	 */
	async read(): Promise<void> {
		this.failure = undefined;
		this.reading = true;
		this.#asked += 1;
		const asked = this.#asked;
		const answer = await readContent(this.#api, this.#address, this.#last);
		if (asked !== this.#asked) return;
		this.reading = false;
		this.failed = !answer.ok;
		if (!answer.ok) {
			this.failure = answer;
			return;
		}
		this.#take(answer.value);
	}

	/**
	 * Read again after a change whose screen went before it ended, for the screen that is there by
	 * now. Nothing is read for a campaign that is not open any more.
	 *
	 * @param campaign - The id of the campaign that was changed.
	 */
	async readUnseen(campaign: string | undefined): Promise<void> {
		if (campaign !== this.open.id) return;
		this.endedUnseen += 1;
		await this.read();
	}

	/** Take note that a campaign was archived or brought back, so that it shows also while no read succeeds after that. */
	showArchived(id: string, said: SaidOfArchived): void {
		this.campaigns = this.campaigns.map((each) => withArchived(each, id, said));
		this.open.showArchived(id, said);
	}

	/** Take note that a list of a campaign was moved, so that it shows also while no read succeeds after that. */
	showPlace(id: string, list: string, said: SaidOfPlace): void {
		this.open.showPlace(id, list, said);
	}

	#take(found: Found): void {
		if (this.open.isOtherThan(found)) this.open = new OpenCampaign(false);
		this.open.take(found);
		const known = found.content ?? found.noneInUse;
		this.campaigns = known?.campaigns ?? [];
		this.user = known?.user ?? found.outsider;
		if (found.content) this.#last.opened(found.content.user.id, found.content.campaign.id);
	}
}

/** Reads the ids of all lists and entities of a campaign, archived ones too; `undefined` when that fails. */
export async function readIdsOf(
	api: Api,
	campaign: string
): Promise<readonly string[] | undefined> {
	const [lists, entities] = await Promise.all([
		readLists(api, campaign),
		readEntities(api, campaign)
	]);
	if (!lists.ok || !entities.ok) return undefined;
	return [...lists.value.data, ...entities.value.data].map(({ id }) => id);
}

/** What a read gives when the campaign is not there for the user: what the server's refusal of a part gives. */
const NOT_THERE = { ok: false, reason: 'status', status: 404 } as const;

/**
 * Reads the campaign. When it goes between the list of campaigns and the rest, as for a user
 * who is put out meanwhile, all is read once more: the list then says what the user is part of.
 * Never a third time, so that a server that contradicts itself is not asked without end.
 */
async function readContent(
	api: Api,
	address: () => Address,
	last: LastCampaign
): Promise<Answer<Found>> {
	const found = await readOnce(api, address, last);
	const isGone = !found.ok && found.reason === 'status' && found.status === NOT_THERE.status;
	return isGone ? readOnce(api, address, last) : found;
}

async function readOnce(
	api: Api,
	address: () => Address,
	last: LastCampaign
): Promise<Answer<Found>> {
	const campaigns = await readCampaigns(api);
	if (!campaigns.ok) return campaigns;
	const { position, data } = campaigns.value;
	const opened = await readLastOpened(api, placeAt(address(), data), data, last);
	if (!opened.ok) return opened;
	const { campaign } = placeAt(address(), data, opened.value);
	if (campaign) return readPartsOf(api, campaign, { position, data });
	const user = await readCurrentUser(api);
	if (!user.ok) return user;
	// The list holds only the campaigns that the user is part of, so one with none
	// says that they are part of none.
	const isOutsider = data.length === 0;
	return {
		ok: true,
		value: isOutsider
			? { outsider: user.value }
			: { noneInUse: { user: user.value, campaigns: data } }
	};
}

/**
 * Gives the campaign that the user had open last, where that decides which one opens. Only then is
 * the server asked who they are: not when the address names a campaign, or at most one is in use.
 */
async function readLastOpened(
	api: Api,
	{ isNamed }: Place,
	campaigns: readonly Campaign[],
	last: LastCampaign
): Promise<Answer<string | undefined>> {
	const inUse = campaigns.filter(({ archived }) => !archived);
	if (isNamed || inUse.length < 2) return { ok: true, value: undefined };
	const user = await readCurrentUser(api);
	return user.ok ? { ok: true, value: last.of(user.value.id) } : user;
}

async function readPartsOf(
	api: Api,
	campaign: Campaign,
	campaigns: Read<readonly Campaign[]>
): Promise<Answer<Found>> {
	// The user is read each time too: another tab can have logged in as someone
	// else, and an answer that failed once comes with the next read.
	const [lists, entities, sessions, user, members] = await Promise.all([
		readLists(api, campaign.id),
		readEntities(api, campaign.id),
		readSessions(api, campaign.id),
		readCurrentUser(api),
		readMembers(api, campaign.id)
	]);
	if (!lists.ok) return lists;
	if (!entities.ok) return entities;
	if (!sessions.ok) return sessions;
	if (!user.ok) return user;
	if (!members.ok) return members;
	// Who is part of it is as the server has it (docs/design/api.md, Who may read and change a
	// campaign). The roster can lack the user only when they were put out, or another tab
	// logged in as someone else, between two requests of this read.
	const isPart = members.value.data.some(
		({ user_id, archived }) => user_id === user.value.id && !archived
	);
	if (!isPart) return NOT_THERE;
	const { position, data } = lists.value;
	const inUse = { position, data: data.filter(({ archived }) => !archived) };
	return {
		ok: true,
		value: {
			content: {
				campaign,
				lists: inUse,
				archivedLists: data.filter(({ archived }) => archived),
				entities: entities.value,
				sessions: sessions.value.data,
				members: members.value,
				user: user.value,
				campaigns: campaigns.data,
				campaignsPosition: campaigns.position
			}
		}
	};
}
