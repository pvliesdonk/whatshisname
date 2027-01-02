// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// All that is typed in a campaign and not saved, as one: it is taken up from the browser, and
// follows other tabs, for every kind at once. How each kind is kept is kept-texts.svelte.ts's, and
// which campaign's is taken up kept-campaigns.svelte.ts's.

import {
	KeptCampaignCorrections,
	KeptCorrections,
	KeptEntryCorrections,
	KeptListCorrections,
	KeptLists,
	KeptMemberCorrections,
	KeptMembers,
	KeptSheets,
	KeptTexts,
	lastTyped,
	type ReadCampaign,
	type TypedIn,
	type Waiting
} from '#lib/kept-texts.svelte.ts';

/** Something of any kind that waits to be saved. */
export type AnyWaiting = Pick<Waiting<unknown>, 'entity' | 'text'>;

/** Keeps what each user typed in a campaign and has not saved, also in an earlier page, until it is saved. */
export class KeptTyped {
	/** The texts for entities' journals. */
	readonly texts: KeptTexts;
	/** What is typed in the sheet of ＋. */
	readonly sheets: KeptSheets;
	/** The corrections of entities' titles and summaries. */
	readonly entities: KeptCorrections;
	/** The corrections of entries. */
	readonly entries: KeptEntryCorrections;
	/** The member that is being added. */
	readonly members: KeptMembers;
	/** The corrections of members' names. */
	readonly memberNames: KeptMemberCorrections;
	/** The correction of the campaign's name and of the number of its first session. */
	readonly setup: KeptCampaignCorrections;
	/** The list that is being added. */
	readonly lists: KeptLists;
	/** The corrections of lists, their names and whether they have a checkbox. */
	readonly listCorrections: KeptListCorrections;

	/** The campaign's id; none for what names no campaign. */
	readonly campaign: string | undefined;

	/**
	 * @param storage - Gives the browser's storage, which may refuse.
	 * @param campaign - The campaign's id; none for what names no campaign.
	 */
	constructor(storage: () => Storage, campaign?: string) {
		this.campaign = campaign;
		this.texts = new KeptTexts(storage, campaign);
		this.sheets = new KeptSheets(storage, campaign);
		this.entities = new KeptCorrections(storage, campaign);
		this.entries = new KeptEntryCorrections(storage, campaign);
		this.members = new KeptMembers(storage, campaign);
		this.memberNames = new KeptMemberCorrections(storage, campaign);
		this.setup = new KeptCampaignCorrections(storage, campaign);
		this.lists = new KeptLists(storage, campaign);
		this.listCorrections = new KeptListCorrections(storage, campaign);
	}

	/** Whether anything that a user typed waits here. */
	hasAnyOf(user: string): boolean {
		return this.#all.some((kept) => kept.waitingOf(user).length > 0);
	}

	/** Moves what a user typed to a campaign's, where it belongs there and there is a place for it. What is typed of members, of lists and of the campaign itself always named its campaign. */
	moveTo(into: KeptTyped, user: string, belongs: (waiting: AnyWaiting) => boolean): void {
		this.texts.moveTo(into.texts, user, belongs);
		this.sheets.moveTo(into.sheets, user, belongs);
		this.entities.moveTo(into.entities, user, belongs);
		this.entries.moveTo(into.entries, user, belongs);
	}

	/** Takes up what the browser keeps of a user, once a read said who is logged in, and how the campaign is if it was read. */
	refresh(user: string, campaign?: ReadCampaign): void {
		for (const kept of this.#all) kept.refresh(user, campaign);
	}

	/** Takes up what other tabs wrote while the page was out of sight, as it is shown again and before anyone types. */
	showAgain(user: string): void {
		for (const kept of this.#all) kept.showAgain(user);
	}

	/**
	 * Follows what other tabs write, but for a field that someone types in here.
	 *
	 * @returns A function that stops following.
	 */
	followTabs(window: Window): () => void {
		const stops = this.#all.map((kept) => kept.followTabs(window));
		return () => {
			for (const stop of stops) stop();
		};
	}

	/** Where a user typed last on the campaign's page, as far as this page knows; `undefined` with nothing to go on with. */
	lastOf(user: string): TypedIn | undefined {
		return lastTyped(user, this.texts, this.sheets, this.entities, this.entries);
	}

	get #all() {
		return [
			this.texts,
			this.sheets,
			this.entities,
			this.entries,
			this.members,
			this.memberNames,
			this.setup,
			this.lists,
			this.listCorrections
		];
	}
}
