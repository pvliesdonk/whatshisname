// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that corrects an entity's title and summary, or that corrects or removes an entry:
// which one is open, and what becomes of saving it. How the sheets look is
// view/EditEntitySheet.svelte's and view/CorrectEntrySheet.svelte's; what is typed in one is
// correction.svelte.ts's and entry-correction.svelte.ts's.

import type { Api, EntityWithJournal, Read } from '#lib/api/client.ts';
import type { UnsavedCorrection } from '#lib/correction.svelte.ts';
import type { UnsavedEntryCorrection } from '#lib/entry-correction.svelte.ts';
import type { EntryPlace, KeptCorrections, KeptEntryCorrections } from '#lib/kept-texts.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import type { TypedCorrection } from '#lib/not-corrected.ts';
import { saysOutOfDate, type ShownCampaign } from '#lib/shown-campaign.svelte.ts';

/** A correction in a sheet: whose it is, which entity or which entry it is of, and what is typed. */
export type Correcting =
	| { readonly user: string; readonly entity: string; readonly typed: UnsavedCorrection }
	| (EntryPlace & { readonly typed: UnsavedEntryCorrection });

/** What the page does when the sheet asks for it. */
export interface CorrectPage {
	/** Shows an entity's journal as an answer has it, where its panel is open. */
	readonly takeJournal: (saved: Read<EntityWithJournal>) => void;
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there. */
	readonly close: () => void;
	/** Has the sheet on the screen take the choice for a removal as the answer to its question. */
	readonly confirmRemoval: () => void;
	/** Opens the sheet with both versions. */
	readonly choose: (typed: TypedCorrection) => void;
	/** Has a save open that sheet when it ends in a choice. */
	readonly orChoose: <Saved>(typed: TypedCorrection, save: () => Promise<Saved>) => Promise<Saved>;
}

/** What is typed in the sheets and kept until it is saved. */
export interface KeptInSheets {
	readonly entities: KeptCorrections;
	readonly entries: KeptEntryCorrections;
}

/** Whether what the page shows may be out of date by a correction that was tried: it was refused, or it may have arrived. */
function mayHaveChanged({ saving, problem, changed, mayHaveArrived }: TypedCorrection): boolean {
	return !saving && (problem !== undefined || changed !== undefined || mayHaveArrived);
}

/** Holds which correction the open sheet is of, and saves it. */
export class CorrectSheetState {
	readonly #campaign: ShownCampaign;
	readonly #kept: KeptInSheets;
	readonly #lastDone: Pick<LastDone, 'forget' | 'sayRemoved'>;
	readonly #api: Api;
	readonly #page: CorrectPage;

	/** That of the open sheet. */
	#open: Correcting | undefined = $state.raw();

	/**
	 * @param campaign - The campaign as the page shows it, which takes what a correction changed.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says that an entry was removed.
	 * @param api - The server that a correction is sent to.
	 * @param page - What the page does for the sheet.
	 */
	constructor(
		campaign: ShownCampaign,
		kept: KeptInSheets,
		lastDone: Pick<LastDone, 'forget' | 'sayRemoved'>,
		api: Api,
		page: CorrectPage
	) {
		this.#campaign = campaign;
		this.#kept = kept;
		this.#lastDone = lastDone;
		this.#api = api;
		this.#page = page;
	}

	/** The correction in the open sheet, while its user is logged in. It stays when a read finds the entity gone, with what is typed. */
	get inSheet(): Correcting | undefined {
		return this.#open?.user === this.#user ? this.#open : undefined;
	}

	/** Whether a sheet is on the page, also another user's. */
	get isOpen(): boolean {
		return this.#open !== undefined;
	}

	/** Whether the sheet is open on a try that seemed to fail, which may have arrived. */
	get mayBeBehind(): boolean {
		return this.#open !== undefined && mayHaveChanged(this.#open.typed);
	}

	/** Open the sheet on an entity's title and summary, or on what was typed there and not saved. */
	openEntity(id: string): void {
		const user = this.#user;
		const entity = this.#campaign.content?.entities.data.find((each) => each.id === id);
		const start = entity && this.#campaign.startOf(entity);
		if (!start || user === undefined) return;
		this.#lastDone.forget();
		const typed = this.#kept.entities.of({ user, entity: id, title: entity.title });
		typed.begin(start);
		this.#open = { user, entity: id, typed };
	}

	/** Open it on what was typed there and not saved, or else on this start. */
	openEntry(
		{ user, entity, entry, title, session }: EntryPlace,
		start?: { readonly position: string; readonly text: string }
	): void {
		this.#lastDone.forget();
		const place = { user, entity, entry, title, session };
		const typed = this.#kept.entries.of(place);
		if (start) typed.begin(start);
		this.#open = { ...place, typed };
	}

	/** Take note that the sheet is off the page. What is typed in it stays, for Edit or Correct. */
	closed(): void {
		this.#open = undefined;
	}

	/** Take note that the user left the sheet. A try that seemed to fail may have arrived: a read shows it. */
	leave(): void {
		const isBehind = this.mayBeBehind;
		this.closed();
		if (isBehind) this.#page.read();
	}

	/**
	 * Save what is typed in the sheet. To remove an entry that someone else is known to have
	 * changed, the user chooses first, which is the question whether to remove it.
	 */
	async saveFromSheet(open: Correcting, campaign: string): Promise<void> {
		if ('entry' in open && open.typed.removes && open.typed.choice) this.#page.choose(open.typed);
		else await this.#save(open, campaign);
	}

	/** Go on with the version of a correction that the user chose, and save what is left of it to save. */
	async goOnWith(version: 'mine' | 'theirs', open: Correcting, campaign: string): Promise<void> {
		if (!open.typed.choose(version)) return;
		if (version === 'mine') this.#page.confirmRemoval();
		await this.#save(open, campaign);
	}

	/** Throw away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	discard(typed: TypedCorrection): void {
		const isBehind = mayHaveChanged(typed);
		typed.discard();
		if (isBehind) this.#page.read();
	}

	/**
	 * Saves a correction, shows the entity as it is then, and closes the sheet. With
	 * nothing corrected it only closes. The campaign is read again after a save, and when
	 * a refusal says that what the page shows is out of date.
	 */
	async #save(open: Correcting, campaign: string): Promise<void> {
		const { user: by, typed } = open;
		if (typed.isBlank) {
			this.#page.close();
			return;
		}
		const saved = await this.#page.orChoose(typed, () =>
			'entry' in open
				? open.typed.save(this.#api, campaign, open.entry)
				: open.typed.save(this.#api, campaign, open.entity)
		);
		// Another user's page neither shows nor closes anything for it.
		if (by !== this.#user) return;
		if (saved) this.#show(saved, open);
		// Without a problem it was saved, or changed by someone else or in another tab. What is
		// typed stays on the screen when the read finds the entity gone. A sheet that Back
		// closed during the save has read nothing yet.
		if (!typed.problem || saysOutOfDate(typed.problem) || this.inSheet?.typed !== typed)
			this.#page.read();
	}

	/** Shows an entity and its journal as they are once one of them is corrected, says that an entry was removed, and closes the sheet, unless another tab typed on in it. */
	#show(saved: Read<EntityWithJournal>, open: Correcting): void {
		this.#campaign.take(saved);
		this.#page.takeJournal(saved);
		if ('entry' in open && !saved.data.journal.some(({ id }) => id === open.entry))
			this.#lastDone.sayRemoved(open);
		if (this.inSheet?.typed === open.typed && open.typed.isBlank) this.#page.close();
	}

	get #user(): string | undefined {
		return this.#campaign.asRead?.user.id;
	}
}
