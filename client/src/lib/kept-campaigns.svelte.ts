// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is typed and not saved, apart for each campaign: only that of the open campaign is taken
// up, and the rest waits for its own. What was kept before it named its campaign goes to the one
// that has its entity or its list. What is typed of a campaign to make has none to wait for, and is
// each user's alone. How it is kept: kept-typed.ts and kept-texts.svelte.ts.

import { SvelteMap } from 'svelte/reactivity';
import type { CampaignContent, NoneInUse } from '#lib/campaign.svelte.ts';
import { campaignIn, KeptCampaignsToMake } from '#lib/kept-texts.svelte.ts';
import { KeptTyped, type AnyWaiting } from '#lib/kept-typed.ts';
import { UnsavedEntity } from '#lib/new-entity.svelte.ts';

/** What is typed on the campaign's page of every kind, as each kind keeps it: not what is typed of members, of lists or of the campaign itself. */
export type KeptStores = Pick<KeptTyped, 'texts' | 'sheets' | 'entities' | 'entries'>;

/** Something kept of which some or all is left over where the user is now. */
export interface LeftIn {
	/** Where it is kept, by its campaign's id if it names one. */
	readonly kept: KeptStores & Pick<KeptTyped, 'campaign'>;
	readonly isLeft: (waiting: AnyWaiting) => boolean;
}

/** What is typed in the campaign that a page has open, and what else that page has to say. */
export interface KeptHere extends KeptStores, Pick<KeptTyped, 'lastOf' | 'campaign'> {
	/**
	 * What is left over beside what was typed in this campaign: what names no campaign and has
	 * no other to wait for, or all there is while the user is part of none. While none is open
	 * because all are archived it is only the first, since the rest waits in its campaign.
	 *
	 * @param content - The campaign; none while none is open.
	 */
	readonly leftBeside: (content: CampaignContent | undefined) => readonly LeftIn[];
}

/** Gives the ids of all lists and entities of a campaign, archived ones too; `undefined` when they cannot be read. */
export type ReadIds = (campaign: string) => Promise<readonly string[] | undefined>;

/**
 * Whether a campaign has the entity that something is typed about, or the list that a
 * new one goes into. A sheet that writes on an entity goes by that one or, once it is gone, its list.
 */
function isAbout(ids: readonly string[], { entity, text }: AnyWaiting): boolean {
	if (!(text instanceof UnsavedEntity)) return ids.includes(entity);
	const { writingOn, list } = text;
	if (!writingOn) return ids.includes(list);
	return ids.includes(writingOn.entity.id) || ids.includes(writingOn.entity.list_id);
}

/** A user's campaigns as they were read, with what the page shows of the open one, if any is. */
type CampaignsRead = NoneInUse & Partial<Pick<CampaignContent, 'campaign' | 'lists' | 'entities'>>;

/** The ids of what a page shows of the open campaign. */
function idsShown({ lists, entities }: CampaignsRead): readonly string[] {
	return [...(lists?.data ?? []), ...(entities?.data ?? [])].map(({ id }) => id);
}

/** Keeps what each user typed and has not saved, for each campaign apart, also in an earlier page. */
export class KeptCampaigns {
	/** The campaign that is being made, which is in none of the others. */
	readonly toMake: KeptCampaignsToMake;
	readonly #storage: () => Storage;
	readonly #readIds: ReadIds;
	/** What names no campaign: a build of before 30 December 2026 kept it. */
	readonly #unnamed: KeptTyped;
	/** By a campaign's id. Nothing on the screen follows it, and `in` fills it while a value is derived. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a derived value may not fill a reactive one
	readonly #named = new Map<string, KeptTyped>();
	/** All there was when the user was last found to be part of no campaign. */
	#all: readonly KeptTyped[] = $state.raw([]);
	/** By a campaign's id, what it had when it was read for what names no campaign. */
	readonly #ids = new SvelteMap<string, readonly string[]>();
	/** By a campaign's id, the read of it that is under way. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the screen follows it
	readonly #reading = new Map<string, ReturnType<ReadIds>>();
	/** The page's window, while it follows other tabs, and what stops that. */
	#following: { readonly window: Window; readonly stops: (() => void)[] } | undefined;

	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param readIds - Reads what a campaign has, to find where something belongs that names none.
	 */
	constructor(storage: () => Storage, readIds: ReadIds) {
		this.#storage = storage;
		this.#readIds = readIds;
		this.#unnamed = new KeptTyped(storage);
		this.toMake = new KeptCampaignsToMake(storage);
	}

	/** What is typed in a campaign. */
	in(campaign: string): KeptTyped {
		const known = this.#named.get(campaign);
		if (known) return known;
		const made = new KeptTyped(this.#storage, campaign);
		this.#named.set(campaign, made);
		this.#following?.stops.push(made.followTabs(this.#following.window));
		return made;
	}

	/**
	 * What is typed in the campaign that a page has open, by its id each time it is asked for.
	 * Nothing can be typed there before that is known.
	 */
	at(open: {
		readonly id: string | undefined;
		readonly noneInUse?: NoneInUse | undefined;
	}): KeptHere {
		const here = () => (open.id === undefined ? this.#unnamed : this.in(open.id));
		return {
			get campaign() {
				return open.id;
			},
			get texts() {
				return here().texts;
			},
			get sheets() {
				return here().sheets;
			},
			get entities() {
				return here().entities;
			},
			get entries() {
				return here().entries;
			},
			lastOf: (user) => here().lastOf(user),
			leftBeside: (content) => {
				const read = content ?? open.noneInUse;
				return read
					? [{ kept: this.#unnamed, isLeft: (waiting) => this.#isStray(waiting, read) }]
					: this.#all.map((kept) => ({ kept, isLeft: () => true }));
			}
		};
	}

	/**
	 * Takes up what the browser keeps of a user, once their campaigns were read, with the open one
	 * if any is.
	 *
	 * @returns When everything that names no campaign has gone to its own, as far as could be read.
	 */
	async refresh(read: CampaignsRead): Promise<void> {
		const { campaign, campaigns, user } = read;
		if (campaign) this.in(campaign.id).refresh(user.id, campaign);
		this.#unnamed.refresh(user.id);
		// What is this campaign's goes there at once, so that the page can open on it.
		if (campaign) this.#moveTo(campaign.id, idsShown(read), user.id);
		if (!this.#unnamed.hasAnyOf(user.id)) return;
		await Promise.all(campaigns.map(({ id }) => this.#findIn(id, user.id)));
	}

	/** Takes up all that the browser keeps of a user, whatever the campaign, once a read said that they are part of none. */
	refreshAll(user: string): void {
		for (const campaign of this.#campaignsOf(user)) this.in(campaign);
		this.#all = this.#made;
		for (const kept of this.#all) kept.refresh(user);
	}

	/** Takes up what other tabs wrote while the page was out of sight, as it is shown again and before anyone types. */
	showAgain(user: string): void {
		for (const kept of [...this.#made, this.toMake]) kept.showAgain(user);
	}

	/**
	 * Follows what other tabs write, but for a field that someone types in here.
	 *
	 * @returns A function that stops following.
	 */
	followTabs(window: Window): () => void {
		const stops = [...this.#made, this.toMake].map((kept) => kept.followTabs(window));
		this.#following = { window, stops };
		return () => {
			this.#following = undefined;
			for (const stop of stops) stop();
		};
	}

	get #made(): readonly KeptTyped[] {
		return [...this.#named.values(), this.#unnamed];
	}

	/** Moves to a campaign what names none and is about something it has, which is read once. */
	async #findIn(campaign: string, user: string): Promise<void> {
		const ids = this.#ids.get(campaign) ?? (await this.#readOnce(campaign));
		if (!ids) return;
		this.#ids.set(campaign, ids);
		this.#moveTo(campaign, ids, user);
	}

	/** Reads what a campaign has, or waits for the read of it that is under way. */
	#readOnce(campaign: string): ReturnType<ReadIds> {
		const underWay = this.#reading.get(campaign);
		if (underWay) return underWay;
		const reading = this.#readIds(campaign).finally(() => this.#reading.delete(campaign));
		this.#reading.set(campaign, reading);
		return reading;
	}

	#moveTo(campaign: string, ids: readonly string[], user: string): void {
		this.#unnamed.moveTo(this.in(campaign), user, (waiting) => isAbout(ids, waiting));
	}

	/**
	 * Whether something that names no campaign is left over where the user is: it is about something here
	 * and could not be moved, or about nothing in any of the user's campaigns. While one of those
	 * was not read it may be that one's, and nothing is said.
	 */
	#isStray(waiting: AnyWaiting, read: CampaignsRead): boolean {
		if (isAbout(idsShown(read), waiting)) return true;
		return read.campaigns.every(({ id }) => {
			const ids = this.#ids.get(id);
			return ids && (id === read.campaign?.id || !isAbout(ids, waiting));
		});
	}

	/** The campaigns that the browser keeps something of for a user. */
	#campaignsOf(user: string): readonly string[] {
		try {
			const storage = this.#storage();
			const keys = Array.from({ length: storage.length }, (_, at) => storage.key(at) ?? '');
			return keys.flatMap((key) => campaignIn(key, user) ?? []);
		} catch {
			// The browser refuses: there is what this page has.
			return [];
		}
	}
}
