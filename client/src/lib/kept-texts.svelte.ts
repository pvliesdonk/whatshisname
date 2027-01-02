// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is typed and not saved, kept in the browser until the server has it: the
// texts for entities' journals, what the sheet holds that adds an entity, the
// corrections of entities' titles and summaries, of entries, of members' names, of lists and of
// the campaign itself, the member and the list that are being added, and the campaign that is being
// made. What a browser keeps, when, and how it refuses: docs/design/reference/kept-text.md. What is kept, for how long, and
// who can read it: docs/design/threat-model.md, Assets, On the phone.

import { SvelteMap } from 'svelte/reactivity';
import type { Campaign, EntityToAdd, TextToAdd } from '#lib/api/client.ts';
import type { NumberedSession } from '#lib/campaign.svelte.ts';
import {
	CAMPAIGN_FIELDS,
	UnsavedCampaignCorrection,
	firstNumberIn,
	numberAsSent,
	type CampaignCorrectionAsTyped
} from '#lib/campaign-correction.svelte.ts';
import {
	ENTITY_FIELDS,
	UnsavedCorrection,
	type CorrectionAsTyped
} from '#lib/correction.svelte.ts';
import {
	ENTRY_FIELDS,
	UnsavedEntryCorrection,
	type EntryCorrectionAsTyped
} from '#lib/entry-correction.svelte.ts';
import { UnsavedText, type TextAsTyped } from '#lib/journal.svelte.ts';
import {
	LIST_FIELDS,
	UnsavedListCorrection,
	isCheckboxWord,
	type ListCorrectionAsTyped
} from '#lib/list-correction.svelte.ts';
import {
	MEMBER_FIELDS,
	UnsavedMemberCorrection,
	type MemberCorrectionAsTyped
} from '#lib/member-correction.svelte.ts';
import {
	UnsavedEntity,
	type EntityAsTyped,
	type EntityContent,
	type EntityKeeper
} from '#lib/new-entity.svelte.ts';
import { UnsavedCampaign, type CampaignAsTyped } from '#lib/new-campaign.svelte.ts';
import { UnsavedList, type ListAsTyped } from '#lib/new-list.svelte.ts';
import { UnsavedMember, type ChosenUser, type MemberAsTyped } from '#lib/new-member.svelte.ts';
import type { FieldsAsTyped } from '#lib/unsaved-fields.svelte.ts';

/** What is kept under one key, so that no crash can part it, by a title to name it by. */
type Kept<Typed> = Typed & { readonly title: string };

/** Something that is typed in one place, and what is known of saving it. */
interface Unsaved<Typed> {
	readonly saving: boolean;
	readonly isBlank: boolean;
	readonly mayHaveArrived: boolean;
	readonly kept: boolean | undefined;
	take: (typed: Typed) => void;
	drop: () => void;
}

/** What differs between the kinds of text that are kept. */
interface Kind<Typed, Text extends Unsaved<Typed>, Where extends TypedBy> {
	/**
	 * What each key starts with; the user's id and the `ids` follow, with dots between
	 * them. It is this kind's alone: `refresh` removes whatever else it finds under it.
	 */
	readonly prefix: string;
	/** Which ids of its place a key has after the user's, in this order; none for what each user has once. */
	readonly ids: readonly (keyof Where)[];
	/** What else of its place is kept, beside the text: what to name it by. */
	readonly names: readonly (keyof Where)[];
	/** Whether a value from the storage is one of these. */
	readonly isKept: (value: unknown) => value is Kept<Typed>;
	/** Makes one, with what was kept of it. */
	readonly open: (keeper: Keeper<Typed>, kept: Kept<Typed> | undefined) => Text;
	/** What a save of it sends, which says why that failed. */
	readonly toSave: (text: Text) => { problem: { readonly reason: string } | undefined };
}

/** What a read says of a campaign, as far as it ends why something was not saved. */
export type ReadCampaign = Pick<Campaign, 'archived'>;

/** Whether a read that said that the user is logged in, and how the campaign is, ends this reason. */
function isOver(reason: string | undefined, campaign: ReadCampaign | undefined): boolean {
	if (reason === 'another-user') return true;
	return reason === 'campaign-archived' && campaign?.archived === false;
}

/** Each kind, as the keys name it. */
const KINDS = [
	'text',
	'sheet',
	'correction',
	'entry',
	'member',
	'rename',
	'setup',
	'list',
	'list-correction'
] as const;

/**
 * What the keys of a kind start with, in a campaign. Without one, as they did until 30 December
 * 2026, when nothing that was kept named its campaign (#732). None of the first start as one of
 * the second does: a tab that still runs a build of before removes what it does not know there.
 */
function prefixOf(kind: (typeof KINDS)[number], campaign: string | undefined): string {
	return campaign === undefined ? `whatshisname.${kind}.` : `whatshisname.${campaign}.${kind}.`;
}

/** The id of the campaign in a key for something that a user typed; none for any other key. */
export function campaignIn(key: string, user: string): string | undefined {
	const [app, campaign, kind, whose] = key.split('.');
	const isTyped = app === 'whatshisname' && KINDS.some((each) => each === kind);
	return isTyped && whose === user ? campaign : undefined;
}

/** What each text gets to keep itself with. */
interface Keeper<Typed> extends Omit<EntityKeeper, 'keep' | 'news' | 'peek'> {
	keep: (typed: Typed) => boolean | undefined;
	news: () => Typed | undefined;
	peek: () => Typed | undefined;
}

/** The place of anything that is typed: whose it is. */
interface TypedBy {
	/** The id of the user who typed it. */
	readonly user: string;
}

/** The place of a text: whose it is, and which entity it is about. */
interface Place extends TypedBy {
	/** The id of the entity. */
	readonly entity: string;
	/** The entity's title as it was when the text was typed. */
	readonly title: string;
}

/** The place of a correction of an entry: which one in the entity's journal. */
export interface EntryPlace extends Place {
	/** The id of the entry. */
	readonly entry: string;
	/** The number of the entry's session as it was when the text was typed. */
	readonly session: number;
	/** The id of that session, by which its present number is found; none of what was kept without. */
	readonly session_id?: string | undefined;
}

/** The session of an entry that is corrected, as it was known when the text was typed. */
export function sessionOf({
	session,
	session_id
}: Pick<EntryPlace, 'session' | 'session_id'>): NumberedSession {
	return { id: session_id, number: session };
}

/** A text that is not saved, and what it is about. */
export type Waiting<Text, Where extends TypedBy = Place> = Where & { readonly text: Text };

/** What a key and its value have of the place of a text that is about an entity and no more. */
const ABOUT_ENTITY = { ids: ['entity'], names: ['title'] } as const;

/**
 * Gives what a user is typing in a place, the same each time while it is not saved,
 * also to a page loaded later. Each user has their own, which stay when the login
 * ends and show to nobody else.
 *
 * With one text open in two tabs the last input wins, and the other tab follows it,
 * but not under the hands of someone who types: while the page has the focus, a field
 * with text in it changes only by a save of its own, or by an answer given there about it.
 */
class KeptByPlace<Typed, Text extends Unsaved<Typed>, Where extends TypedBy = Place> {
	readonly #kind: Kind<Typed, Text, Where>;
	readonly #storage: () => Storage;
	/** By key, the text of each place that was opened, an empty one too. Nothing on the screen follows it, and `of` fills it while a value is derived. */
	readonly #texts = new Map<string, Text>();
	/** By key, what this page last wrote or read there: anything else was written by another tab since. Nothing on the screen follows it either. */
	readonly #known = new Map<string, string>();
	/** By key, the texts that are not empty. */
	readonly #waiting = new SvelteMap<string, Waiting<Text, Where>>();
	/** The page's window, once it follows other tabs. */
	#window: Window | undefined;

	/**
	 * @param kind - Which texts these are.
	 * @param storage - Gives the browser's storage. It may throw, as may the
	 *     storage: then a text lasts as long as the page, and says so (`kept`).
	 */
	constructor(kind: Kind<Typed, Text, Where>, storage: () => Storage) {
		this.#kind = kind;
		this.#storage = storage;
	}

	/** The text a user is typing about an entity. */
	of(place: Where): Text {
		const key = this.#keyOf(place);
		const open = this.#texts.get(key);
		// One that is emptied after a try that may have arrived still has its request: typed
		// again in this page, the same text goes as the same.
		if (open && (open.saving || !open.isBlank || open.mayHaveArrived)) return open;
		return this.#open(key, place, this.#read(key));
	}

	/** The texts of a user that are not saved, as far as this page knows of them. */
	waitingOf(user: string): Waiting<Text, Where>[] {
		return [...this.#waiting.values()].filter((each) => each.user === user);
	}

	/**
	 * Let go of the text in a place, once it is saved or thrown away: the next one there
	 * starts afresh, or from what another tab has typed since.
	 */
	letGo(place: Where): void {
		const key = this.#keyOf(place);
		this.#texts.delete(key);
		this.#forget(key);
		this.#takeUp(key);
	}

	/**
	 * Move what a user typed to the same place among others of its kind, as those of a campaign.
	 * It stays where something is typed in that place already, or the browser has no room.
	 *
	 * @param into - The others.
	 * @param user - The id of the user.
	 * @param belongs - Whether it goes there.
	 */
	moveTo(
		into: KeptByPlace<Typed, Text, Where>,
		user: string,
		belongs: (waiting: Waiting<Text, Where>) => boolean
	): void {
		for (const waiting of this.waitingOf(user).filter(belongs)) {
			const from = this.#keyOf(waiting);
			const to = into.#keyOf(waiting);
			const value = this.#item(from);
			if (value === null || into.#waiting.has(to) || into.#item(to) !== null) continue;
			if (!into.#write(to, value)) continue;
			this.#remove(from);
			this.#texts.delete(from);
			this.#forget(from);
			into.#takeUp(to);
		}
	}

	/**
	 * Take up what the browser keeps of a user, by this page or another tab. To be
	 * called once a read said that this user is logged in, and which entities are gone or
	 * that they are part of no campaign. Why something was not saved goes once that read says
	 * that it is over: someone else was logged in, or the campaign was archived.
	 *
	 * @param user - The id of the user.
	 * @param campaign - The campaign as it was read; none when none was, or for what is in none.
	 */
	refresh(user: string, campaign?: ReadCampaign): void {
		for (const key of this.#keysOf(user))
			if (!this.#isKey(key)) this.#remove(key);
			else if (!this.#isTypedIn(key)) this.#takeUp(key);
		for (const { text } of this.waitingOf(user)) {
			const toSave = this.#kind.toSave(text);
			if (isOver(toSave.problem?.reason, campaign)) toSave.problem = undefined;
		}
	}

	/**
	 * Take up what another tab wrote while this page was out of sight. To be called as
	 * the page is shown again, before anyone can type in it: a page that was frozen
	 * heard of nothing, and its next input would go over what was typed there. At any
	 * other moment `refresh` is the one to call: this changes a field also under the
	 * hands of someone who types in it.
	 *
	 * A text whose key is gone stays: whether it was saved there or the browser deleted
	 * it does not show. Sent again, its `request_id` keeps it from being added twice.
	 */
	showAgain(user: string): void {
		for (const key of this.#keysOf(user).filter((each) => this.#isKey(each))) this.#takeUp(key);
	}

	/**
	 * Follow what other tabs write, but for a field that someone types in here: the
	 * tab they type in has the focus, and only the others follow.
	 *
	 * @returns A function that stops following.
	 */
	followTabs(window: Window): () => void {
		this.#window = window;
		const listener = ({ key, newValue }: StorageEvent) => {
			// No key means that everything was cleared, which says nothing of a text.
			const text = key === null ? undefined : this.#texts.get(key);
			if (key === null || !text || text.kept === false) return;
			if (this.#isTypedIn(key)) return;
			if (this.#item(key) !== null) this.#takeUp(key);
			else if (newValue === null) {
				// Saved there, or emptied.
				this.#forget(key);
				text.drop();
			}
		};
		window.addEventListener('storage', listener);
		return () => {
			window.removeEventListener('storage', listener);
		};
	}

	/** Whether someone may be typing on in the text of a key. */
	#isTypedIn(key: string): boolean {
		const text = this.#texts.get(key);
		return !!text && !text.isBlank && (this.#window?.document.hasFocus() ?? false);
	}

	/** Has the text of a key be what the browser keeps there, unless it refused what is typed here. */
	#takeUp(key: string): void {
		const isNews = this.#item(key) !== this.#known.get(key);
		const kept = this.#read(key);
		if (!kept) return;
		const place = this.#placeOf(key, kept);
		const open = this.#texts.get(key);
		if (open && isNews && open.kept !== false) open.take(kept);
		const text = open ?? this.#open(key, place, kept);
		if (!text.isBlank) this.#wait(key, { ...place, text });
	}

	/** Makes the text of a place, with what is kept of it. */
	#open(key: string, place: Where, kept: Kept<Typed> | undefined): Text {
		const keeper: Keeper<Typed> = {
			user: place.user,
			keep: (typed) => this.#keep(key, { ...place, text }, typed),
			news: () => this.#news(key),
			peek: () => this.#peek(key),
			remove: () => {
				this.#forget(key);
				this.#remove(key);
			}
		};
		const text = this.#kind.open(keeper, kept);
		this.#texts.set(key, text);
		return text;
	}

	#wait(key: string, waiting: Waiting<Text, Where>): void {
		if (this.#waiting.get(key)?.text !== waiting.text) this.#waiting.set(key, waiting);
	}

	#forget(key: string): void {
		this.#waiting.delete(key);
		this.#known.delete(key);
	}

	/** Keeps a text, or nothing of an empty one. Gives whether the browser took it; `undefined` for an empty one. */
	#keep(key: string, waiting: Waiting<Text, Where>, typed: Typed): boolean | undefined {
		if (waiting.text.isBlank) {
			this.#forget(key);
			this.#remove(key);
			return undefined;
		}
		this.#wait(key, waiting);
		const value = JSON.stringify({ ...this.#partOf(waiting, this.#kind.names), ...typed });
		const took = this.#write(key, value);
		if (took) this.#known.set(key, value);
		return took;
	}

	/** Gives whether the browser took it. */
	#write(key: string, value: string): boolean {
		const took = this.#try((storage) => {
			storage.setItem(key, value);
			return true;
		});
		return took ?? false;
	}

	/** What another tab wrote since this page last read or wrote there, which counts as read then. */
	#news(key: string): Kept<Typed> | undefined {
		return this.#peek(key) && this.#read(key);
	}

	/** What another tab wrote since this page last read or wrote there, which goes on being news. */
	#peek(key: string): Kept<Typed> | undefined {
		const value = this.#item(key);
		return value === null || value === this.#known.get(key) ? undefined : this.#parsed(value);
	}

	/** What the browser keeps under a key, unless there is nothing to trust, which is then removed. */
	#read(key: string): Kept<Typed> | undefined {
		const value = this.#item(key);
		if (value === null) return undefined;
		const kept = this.#parsed(value);
		if (kept) this.#known.set(key, value);
		else this.#remove(key);
		return kept;
	}

	#item(key: string): string | null {
		return this.#try((storage) => storage.getItem(key)) ?? null;
	}

	#remove(key: string): void {
		this.#try((storage) => {
			storage.removeItem(key);
		});
	}

	/** Every key for a user's texts. The storage has those of other applications on this host too. */
	#keysOf(user: string): string[] {
		const start = `${this.#kind.prefix}${user}.`;
		const keys = this.#try((storage) =>
			Array.from({ length: storage.length }, (_, at) => storage.key(at) ?? '')
		);
		// With the dot after it, a key that ends with the user's id is found too, and no other user's is.
		return (keys ?? []).filter((key) => `${key}.`.startsWith(start));
	}

	#keyOf(place: Where): string {
		const ids = this.#kind.ids.map((name) => String(place[name]));
		return `${this.#kind.prefix}${[place.user, ...ids].join('.')}`;
	}

	/** The ids in a key, the user's first: none of them has a dot in it. */
	#idsIn(key: string): string[] {
		return key.slice(this.#kind.prefix.length).split('.');
	}

	/** Whose text a key is for and what it is about, by what is kept there. */
	#placeOf(key: string, kept: Kept<Typed>): Where {
		const [user, ...ids] = this.#idsIn(key);
		const about = this.#kind.ids.map((name, at) => [name, ids[at]]);
		return {
			user,
			...Object.fromEntries(about),
			...this.#partOf(kept, this.#kind.names)
		} as Where;
	}

	/** Some of what a place has, from it or from what is kept there. */
	#partOf(from: object, names: readonly (keyof Where)[]): Partial<Where> {
		return Object.fromEntries(
			Object.entries(from).filter(([name]) => names.includes(name as keyof Where))
		) as Partial<Where>;
	}

	/** Whether a key is one this module makes, so that no two stand for one place. */
	#isKey(key: string): boolean {
		const ids = this.#idsIn(key);
		return ids.length === this.#kind.ids.length + 1 && !ids.includes('');
	}

	/** The text a value from the storage holds, or `undefined` when it holds something else. */
	#parsed(value: string): Kept<Typed> | undefined {
		let kept: unknown;
		try {
			kept = JSON.parse(value);
		} catch {
			return undefined;
		}
		return this.#kind.isKept(kept) ? kept : undefined;
	}

	/** Does something with the storage; `undefined` from a browser that refuses. */
	#try<Result>(use: (storage: Storage) => Result): Result | undefined {
		try {
			return use(this.#storage());
		} catch {
			return undefined;
		}
	}
}

/** Keeps the texts a user types in the panels, one for each entity. */
export class KeptTexts extends KeptByPlace<TextAsTyped, UnsavedText> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('text', campaign),
				...ABOUT_ENTITY,
				isKept: isKeptText,
				open: (keeper, kept) => new UnsavedText(keeper, kept),
				toSave: (text) => text
			},
			storage
		);
	}
}

/** Where a user types what is not there yet, an entity, a member, a list or a campaign, so without an id: there is one sheet for each. */
const inSheet = (user: string): Place => ({ user, entity: 'new', title: '' });

/** Keeps what a user types in the sheet that adds an entity, turned into writing on another one or not: one for each user. */
export class KeptSheets extends KeptByPlace<EntityAsTyped, UnsavedEntity> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('sheet', campaign),
				...ABOUT_ENTITY,
				isKept: isKeptSheet,
				open: (keeper, kept) => new UnsavedEntity(kept?.list ?? '', keeper, kept),
				toSave: (typed) => typed.toSave
			},
			storage
		);
	}

	/** What a user types in the sheet; without a list to start on when nothing was typed yet. */
	ofUser(user: string): UnsavedEntity {
		return this.of(inSheet(user));
	}

	/** What a user typed in the sheet and has not saved, as far as this page knows, if anything. */
	waitingFor(user: string): UnsavedEntity | undefined {
		return this.waitingOf(user).find(({ entity }) => entity === inSheet(user).entity)?.text;
	}

	/** Let go of what a user typed in the sheet, once it is saved or thrown away. */
	letGoOf(user: string): void {
		this.letGo(inSheet(user));
	}
}

/** Keeps the corrections a user types, one for each entity. */
export class KeptCorrections extends KeptByPlace<CorrectionAsTyped, UnsavedCorrection> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('correction', campaign),
				...ABOUT_ENTITY,
				isKept: isKeptCorrection,
				open: (keeper, kept) => new UnsavedCorrection(keeper, kept),
				toSave: (correction) => correction
			},
			storage
		);
	}
}

/** Keeps the corrections of entries a user types, one for each entry. */
export class KeptEntryCorrections extends KeptByPlace<
	EntryCorrectionAsTyped,
	UnsavedEntryCorrection,
	EntryPlace
> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('entry', campaign),
				ids: ['entity', 'entry'],
				names: ['title', 'session', 'session_id'],
				isKept: isKeptEntryCorrection,
				open: (keeper, kept) => new UnsavedEntryCorrection(keeper, kept),
				toSave: (correction) => correction
			},
			storage
		);
	}
}

/** Keeps the member that a user types and has not added: one for each user. */
export class KeptMembers extends KeptByPlace<MemberAsTyped, UnsavedMember> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are added to; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('member', campaign),
				...ABOUT_ENTITY,
				isKept: isKeptMember,
				open: (keeper, kept) => new UnsavedMember(keeper, kept),
				toSave: (member) => member
			},
			storage
		);
	}

	/** The member that a user types; a new one each time while nothing is typed. */
	ofUser(user: string): UnsavedMember {
		return this.of(inSheet(user));
	}
}

/** Keeps the list that a user types and has not added: one for each user. */
export class KeptLists extends KeptByPlace<ListAsTyped, UnsavedList> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign it is added to; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('list', campaign),
				...ABOUT_ENTITY,
				isKept: isKeptList,
				open: (keeper, kept) => new UnsavedList(keeper, kept),
				toSave: (list) => list
			},
			storage
		);
	}

	/** The list that a user types; a new one each time while nothing is typed. */
	ofUser(user: string): UnsavedList {
		return this.of(inSheet(user));
	}
}

/**
 * Keeps the campaign that a user types and has not made: one for each user, and in no campaign's
 * place, since it is none yet.
 */
export class KeptCampaignsToMake extends KeptByPlace<CampaignAsTyped, UnsavedCampaign> {
	/** @param storage - Gives the browser's storage, which may refuse. */
	constructor(storage: () => Storage) {
		super(
			{
				// None of `KINDS`, which a key has after its campaign.
				prefix: 'whatshisname.campaign.',
				...ABOUT_ENTITY,
				isKept: isKeptCampaign,
				open: (keeper, kept) => new UnsavedCampaign(keeper, kept),
				toSave: (campaign) => campaign
			},
			storage
		);
	}

	/** The campaign that a user types; a new one each time while nothing is typed. */
	ofUser(user: string): UnsavedCampaign {
		return this.of(inSheet(user));
	}
}

/** The place of a correction of a member's name. */
export interface MemberPlace extends TypedBy {
	/** The id of the member. */
	readonly member: string;
	/** The member's name as it was when the correction was typed. */
	readonly title: string;
}

/** Keeps the corrections of members' names a user types, one for each member. */
export class KeptMemberCorrections extends KeptByPlace<
	MemberCorrectionAsTyped,
	UnsavedMemberCorrection,
	MemberPlace
> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('rename', campaign),
				ids: ['member'],
				names: ['title'],
				isKept: isKeptMemberCorrection,
				open: (keeper, kept) => new UnsavedMemberCorrection(keeper, kept),
				toSave: (correction) => correction
			},
			storage
		);
	}
}

/** The place of a correction of a list. */
export interface ListPlace extends TypedBy {
	/** The id of the list. */
	readonly list: string;
	/** The list's name as it was when the correction was typed. */
	readonly title: string;
}

/** Keeps the corrections of lists a user types, the name and whether there is a checkbox: one for each list. */
export class KeptListCorrections extends KeptByPlace<
	ListCorrectionAsTyped,
	UnsavedListCorrection,
	ListPlace
> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they are typed in; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('list-correction', campaign),
				ids: ['list'],
				names: ['title'],
				isKept: isKeptListCorrection,
				open: (keeper, kept) => new UnsavedListCorrection(keeper, kept),
				toSave: (correction) => correction
			},
			storage
		);
	}
}

/** The place of a correction of a campaign, which is the one it is kept in. */
export interface CampaignPlace extends TypedBy {
	/** The campaign's name as it was when the correction was typed. */
	readonly title: string;
}

/** Keeps the correction of the campaign itself that a user types, its name and the number of its first session: one for each user. */
export class KeptCampaignCorrections extends KeptByPlace<
	CampaignCorrectionAsTyped,
	UnsavedCampaignCorrection,
	CampaignPlace
> {
	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The id of the campaign they correct; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		super(
			{
				prefix: prefixOf('setup', campaign),
				ids: [],
				names: ['title'],
				isKept: isKeptCampaignCorrection,
				open: (keeper, kept) => new UnsavedCampaignCorrection(keeper, kept),
				toSave: (correction) => correction
			},
			storage
		);
	}
}

/** Where a user typed something that is not saved: in the panel of an entity, in the sheet that corrects that entity or an entry in its journal, or in the one that adds one. */
export type TypedIn =
	| { readonly entity: string; readonly corrects: boolean; readonly entry?: string }
	| { readonly sheet: UnsavedEntity };

/**
 * Where a user typed last, of all that is not saved except what is typed of members, of lists, of the
 * campaign itself and of a campaign to make, as far as this page knows; `undefined` with nothing to
 * go on with. A sheet turned to an entity without a text for it is nothing.
 */
export function lastTyped(
	user: string,
	texts: KeptTexts,
	sheets: KeptSheets,
	corrections: KeptCorrections,
	entryCorrections: KeptEntryCorrections
): TypedIn | undefined {
	const aboutEntities = [texts, corrections].flatMap((kept) =>
		kept.waitingOf(user).map(({ entity, text: { typedAt } }) => {
			return { typedAt, where: { entity, corrects: kept === corrections } };
		})
	);
	const aboutEntries = entryCorrections
		.waitingOf(user)
		.map(({ entity, entry, text: { typedAt } }) => {
			return { typedAt, where: { entity, corrects: true, entry } };
		});
	const sheet = sheets.waitingFor(user);
	const inSheet =
		sheet && (sheet.hasText || !sheet.writingOn)
			? [{ typedAt: sheet.typedAt, where: { sheet } }]
			: [];
	const all = [...aboutEntities, ...aboutEntries, ...inSheet];
	return all.toSorted((a, b) => b.typedAt - a.typedAt)[0]?.where;
}

/** A position as the server gives it: it refuses any other, and would for good. */
const POSITION = /^[\w-]{1,100}$/;

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/** Whether a value has a request's own value and a moment, as each text and each new entity that is kept has. */
function isRequested({ requestId, typedAt }: Record<string, unknown>): boolean {
	return isRequestId(requestId) && Number.isSafeInteger(typedAt);
}

/** Whether a value is a `request_id`: the server refuses any other, and would for good. */
function isRequestId(value: unknown): boolean {
	return isText(value) && UUID.test(value);
}

function isKeptText(value: unknown): value is Kept<TextAsTyped> {
	return isTextAsTyped(value) && 'title' in value && isText(value.title) && isFilled(value.text);
}

function isTextAsTyped(value: unknown): value is TextAsTyped {
	if (!isRecord(value) || !isRequested(value)) return false;
	const { text, requestId, sent, tried, sentTexts, arrived, arrivedText, chosen, removed } = value;
	return (
		isText(text) &&
		isAbsentOr(sent, (request) => isSentText(request, requestId)) &&
		isAbsentOr(tried, isText) &&
		isAbsentOr(sentTexts, (texts) => Array.isArray(texts) && texts.every(isText)) &&
		typeof arrived === 'boolean' &&
		isAbsentOr(arrivedText, isText) &&
		isAbsentOr(chosen, isFlag) &&
		isAbsentOr(removed, isFlag)
	);
}

function isKeptSheet(value: unknown): value is EntityAsTyped {
	if (!isRecord(value) || !isRequested(value)) return false;
	const { title, list, entry, requestId, sent, tried, beside, writingOn } = value;
	return (
		[title, list, entry].every(isText) &&
		([title, entry].some(isFilled) || writingOn !== undefined) &&
		isAbsentOr(sent, (request) => isSentEntity(request, requestId)) &&
		isAbsentOr(tried, isFlag) &&
		isArrival(value) &&
		isAbsentOr(beside, isText) &&
		isAbsentOr(writingOn, isWritingOn)
	);
}

function isKeptMember(value: unknown): value is Kept<MemberAsTyped> {
	return (
		isRecord(value) &&
		isText(value['title']) &&
		isText(value['name']) &&
		(isFilled(value['name']) || hasLink(value)) &&
		isLinkOrNone(value) &&
		isRequestId(value['requestId']) &&
		[value['tried'], value['sent']].every((flag) => isAbsentOr(flag, isFlag)) &&
		isAbsentOr(value['arrived'], isText)
	);
}

function isKeptList(value: unknown): value is Kept<ListAsTyped> {
	return (
		isRecord(value) &&
		isText(value['title']) &&
		isFilled(value['name']) &&
		isFlag(value['hasCheckbox']) &&
		isRequestId(value['requestId']) &&
		[value['tried'], value['sent']].every((flag) => isAbsentOr(flag, isFlag)) &&
		isAbsentOr(value['arrived'], isText)
	);
}

function isKeptCampaign(value: unknown): value is Kept<CampaignAsTyped> {
	if (!isRecord(value) || !isRecord(value['firstMember'])) return false;
	const { title, name, firstMember, requestId, tried, sent, arrived } = value;
	return (
		[title, name, firstMember['name']].every(isText) &&
		([name, firstMember['name']].some(isFilled) || hasLink(firstMember)) &&
		isLinkOrNone(firstMember) &&
		isRequestId(requestId) &&
		[tried, sent].every((flag) => isAbsentOr(flag, isFlag)) &&
		(arrived === null || isAbsentOr(arrived, isText))
	);
}

/** Whether what is kept of a member to add has a user, a username or neither: never both, which the server refuses. */
function isLinkOrNone({ user, waitsFor }: Record<string, unknown>): boolean {
	if (user !== undefined && waitsFor !== undefined) return false;
	return isAbsentOr(user, isChosenUser) && isAbsentOr(waitsFor, isUsername);
}

/** Whether a member to add has a user, or a username to wait for. */
const hasLink = ({ user, waitsFor }: Record<string, unknown>) =>
	user !== undefined || waitsFor !== undefined;

/** Whether a value is a username as one is kept to wait for: without spaces around it, which would not show. */
const isUsername = (value: unknown) => isText(value) && isFilled(value) && value === value.trim();

/** Whether a value is a user, with a name or a username to show them by. */
function isChosenUser(value: unknown): value is ChosenUser {
	if (!isRecord(value) || !isFilled(value['id'])) return false;
	const names = [value['name'], value['preferred_username']];
	return names.every((name) => name === null || isText(name)) && names.some(isFilled);
}

/** Which fields a correction has, and what is right for each. */
interface FieldRules<Name extends string> {
	readonly names: readonly Name[];
	readonly isField: (value: unknown, name: Name) => boolean;
}

/** Those that the server takes for an entity: a summary is one line. */
const ENTITY_RULES: FieldRules<(typeof ENTITY_FIELDS)[number]> = {
	names: ENTITY_FIELDS,
	isField: (value, name) => isText(value) && (name !== 'summary' || !/[\r\n]/.test(value))
};

function isKeptCorrection(value: unknown): value is Kept<CorrectionAsTyped> {
	return areKeptFields(value, ENTITY_RULES);
}

/** An entry's text can be any, an empty one too. */
const ENTRY_RULES: FieldRules<(typeof ENTRY_FIELDS)[number]> = {
	names: ENTRY_FIELDS,
	isField: isText
};

function isKeptEntryCorrection(value: unknown): value is Kept<EntryCorrectionAsTyped> {
	if (!areKeptFields(value, ENTRY_RULES) || !('session' in value)) return false;
	if ('session_id' in value && !isText(value.session_id)) return false;
	// What is typed has no spaces alone. What came from the server can: what is blank there
	// is not the same to a character.
	const typed = [value.words, ...(value.sent ?? [])];
	// A campaign can give its first session any whole number (docs/design/ontology.md, Session).
	return (
		Number.isSafeInteger(value.session) && typed.every(({ text }) => text === '' || isFilled(text))
	);
}

/** A member's name can be any text, as an entity's title can. */
const MEMBER_RULES: FieldRules<(typeof MEMBER_FIELDS)[number]> = {
	names: MEMBER_FIELDS,
	isField: isText
};

function isKeptMemberCorrection(value: unknown): value is Kept<MemberCorrectionAsTyped> {
	return areKeptFields(value, MEMBER_RULES);
}

/** A list's name can be any text, as a member's can; whether it has a checkbox is one of two words. */
const LIST_RULES: FieldRules<(typeof LIST_FIELDS)[number]> = {
	names: LIST_FIELDS,
	isField: (value, name) => (name === 'has_checkbox' ? isCheckboxWord(value) : isText(value))
};

function isKeptListCorrection(value: unknown): value is Kept<ListCorrectionAsTyped> {
	return areKeptFields(value, LIST_RULES);
}

/** A campaign's name can be any text, as a member's can, and so can what is typed as a number. */
const CAMPAIGN_RULES: FieldRules<(typeof CAMPAIGN_FIELDS)[number]> = {
	names: CAMPAIGN_FIELDS,
	isField: isText
};

/** Whether a text is a number as it is sent, and as the server gives it. */
const isNumberAsSent = (text: string) =>
	firstNumberIn(text) !== undefined && numberAsSent(text) === text;

function isKeptCampaignCorrection(value: unknown): value is Kept<CampaignCorrectionAsTyped> {
	if (!areKeptFields(value, CAMPAIGN_RULES)) return false;
	const { words, start, sent = [], changed } = value;
	const numbers = [...sent, changed?.now].flatMap((each) => each?.first_session_number ?? []);
	return (
		// The server gives an admin who is not part of the campaign no number.
		(start.first_session_number === '' || isNumberAsSent(start.first_session_number)) &&
		numbers.every(isNumberAsSent) &&
		// The same number typed another way corrects nothing.
		(sent.length > 0 ||
			words.name !== start.name ||
			numberAsSent(words.first_session_number) !== start.first_session_number)
	);
}

/** Whether a value is a correction of these fields, by a title to name it by. */
function areKeptFields<Name extends string>(
	value: unknown,
	rules: FieldRules<Name>
): value is Kept<FieldsAsTyped<Name>> {
	if (!isRecord(value) || !isText(value['title']) || !Number.isSafeInteger(value['typedAt']))
		return false;
	const { words, start, sent } = value;
	return (
		areWords(words, rules) &&
		areWords(start, rules) &&
		isPosition(start) &&
		areItsTries(value, rules) &&
		// Of anything else there is nothing to go on with.
		(sent !== undefined || rules.names.some((name) => words[name] !== start[name]))
	);
}

/** Whether what a value has of earlier tries to save a correction is of the right kind. */
function areItsTries<Name extends string>(
	{ sent, tried, changed, adding }: Record<string, unknown>,
	rules: FieldRules<Name>
): boolean {
	const areThese = (value: unknown) => areFields(value, rules);
	return (
		isAbsentOr(sent, (all) => Array.isArray(all) && all.every(areThese)) &&
		isAbsentOr(tried, isFlag) &&
		isAbsentOr(changed, (now) => isRecord(now) && isPosition(now) && areThese(now['now'])) &&
		isAbsentOr(adding, isAdding)
	);
}

/** Whether a value is a request that added entities with a correction. */
function isAdding(value: unknown): boolean {
	if (!isRecord(value) || !isPosition(value)) return false;
	const { requestId, texts } = value;
	return isRequestId(requestId) && Array.isArray(texts) && texts.every(isText);
}

function isPosition({ position }: Record<string, unknown>): boolean {
	return isText(position) && POSITION.test(position);
}

/** Whether a value has every field. */
function areWords<Name extends string>(
	value: unknown,
	{ names, isField }: FieldRules<Name>
): value is Record<string, unknown> {
	return isRecord(value) && names.every((name) => isField(value[name], name));
}

/** Whether a value has one of the fields or more. */
function areFields<Name extends string>(
	value: unknown,
	{ names, isField }: FieldRules<Name>
): boolean {
	return (
		isRecord(value) &&
		names.some((name) => value[name] !== undefined) &&
		names.every((name) => isAbsentOr(value[name], (field) => isField(field, name)))
	);
}

/** Whether what a value has of an earlier try to add an entity is of the right kind. */
function isArrival({ sentContents, arrived, arrivedContent, chosen }: Record<string, unknown>) {
	return (
		isAbsentOr(sentContents, (all) => Array.isArray(all) && all.every(isContent)) &&
		isAbsentOr(arrived, isText) &&
		isAbsentOr(arrivedContent, isContent) &&
		isAbsentOr(chosen, isFlag)
	);
}

function isContent(value: unknown): value is EntityContent {
	return isRecord(value) && [value['title'], value['list'], value['entry']].every(isText);
}

/** Whether a value is an entity to write on and the text for it. */
function isWritingOn(value: unknown): boolean {
	if (!isRecord(value) || !isRecord(value['entity']) || !isTextAsTyped(value['text'])) return false;
	const { id, title, list_id, latest_session_number: latest } = value['entity'];
	return [id, title, list_id].every(isText) && (latest === null || Number.isSafeInteger(latest));
}

function isText(value: unknown): value is string {
	return typeof value === 'string';
}

function isFlag(value: unknown): value is boolean {
	return typeof value === 'boolean';
}

function isAbsentOr(value: unknown, is: (value: unknown) => boolean): boolean {
	return value === undefined || is(value);
}

function isFilled(value: unknown): boolean {
	return isText(value) && value.trim() !== '';
}

/** Whether a value is a request to add a text, of the text it is kept with. */
function isSentText(value: unknown, requestId: unknown): value is TextToAdd {
	return isRecord(value) && value['request_id'] === requestId && isForSession(value);
}

/** Whether a value is a request to add an entity, of the entity it is kept with. */
function isSentEntity(value: unknown, requestId: unknown): value is EntityToAdd {
	if (!isRecord(value) || value['request_id'] !== requestId) return false;
	const { list_id, title, summary, first_entry: first } = value;
	return (
		[list_id, title, summary].every(isText) &&
		isAbsentOr(first, (entry) => isRecord(entry) && isForSession(entry))
	);
}

/** Whether a value has a text and the session it goes into. */
function isForSession({ text, session_id, start }: Record<string, unknown>): boolean {
	if (!isText(text)) return false;
	if (start === undefined) return isText(session_id);
	return (
		session_id === undefined &&
		isRecord(start) &&
		(start['follows'] === null || isText(start['follows'])) &&
		isText(start['date'])
	);
}
