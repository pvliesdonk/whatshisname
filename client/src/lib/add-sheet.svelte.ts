// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet of ＋, in which an entity is added or a text is written on one that is there: whether
// it is open and for whom, and what becomes of saving what it holds. How it looks is
// view/NewEntitySheet.svelte's; what is typed in it is new-entity.svelte.ts's, and what it says
// of a save that failed not-saved-in-sheet.ts's.

import type { AfterAdding } from '#lib/after-adding.ts';
import type { Api } from '#lib/api/client.ts';
import type { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
import type { ChoiceState } from '#lib/choice.svelte.ts';
import type { UnsavedText } from '#lib/journal.svelte.ts';
import type { KeptStores } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import type { UnsavedEntity } from '#lib/new-entity.svelte.ts';
import type { ShownCampaign } from '#lib/shown-campaign.svelte.ts';

/** What a save goes by, and what it changes on the page once the server answered. */
export interface Saving {
	/** Tells which session a text or a first entry goes into. */
	readonly sessions: Pick<CampaignSessions, 'ofText' | 'showWritten'>;
	/** Takes what the server answers. */
	readonly after: AfterAdding;
	/** Says what was added, and where a text went. */
	readonly lastDone: Pick<LastDone, 'forget' | 'sayAdded' | 'sayWroteOn'>;
}

/** What the page does when the sheet asks for it. */
export interface AddPage {
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there. */
	readonly close: () => void;
	/** Opens the sheet with both versions. */
	readonly choice: ChoiceState;
}

/** Holds what the open sheet has and whose it is, and saves it. */
export class AddSheetState {
	readonly #campaign: ShownCampaign;
	readonly #kept: Pick<KeptStores, 'sheets'>;
	readonly #saving: Saving;
	readonly #api: Api;
	readonly #page: AddPage;

	/** What the open sheet holds, and whose it is; it stays until the sheet has closed. */
	#open: { readonly user: string; readonly typed: UnsavedEntity } | undefined = $state.raw();

	/**
	 * @param campaign - The campaign as the page shows it, which says who is logged in.
	 * @param kept - Where what is typed is kept.
	 * @param saving - What a save goes by, and what it changes.
	 * @param api - The server that it is sent to.
	 * @param page - What the page does for the sheet.
	 */
	constructor(
		campaign: ShownCampaign,
		kept: Pick<KeptStores, 'sheets'>,
		saving: Saving,
		api: Api,
		page: AddPage
	) {
		this.#campaign = campaign;
		this.#kept = kept;
		this.#saving = saving;
		this.#api = api;
		this.#page = page;
	}

	/** What the open sheet holds, while the user who typed it is logged in. */
	get inSheet(): UnsavedEntity | undefined {
		return this.#open?.user === this.#user ? this.#open?.typed : undefined;
	}

	/**
	 * Open the sheet on what was not saved, or on a new entity.
	 *
	 * @param list - The id of the list in view, which a new entity starts in.
	 * @param beside - The id in the page's address of the entity whose panel is open, if one is.
	 */
	open(list: string, beside: string | undefined): void {
		this.#saving.lastDone.forget();
		const user = this.#user;
		if (user === undefined) return;
		const typed = this.#kept.sheets.ofUser(user);
		if (typed.isBlank && !typed.saving && !typed.mayHaveArrived) typed.list = list;
		typed.beside = beside;
		this.#open = { user, typed };
	}

	/** Take note that the sheet is off the page. What is typed in it stays, for ＋. */
	closed(): void {
		this.#open = undefined;
	}

	/**
	 * Save what the sheet holds, once there is nothing to choose about it.
	 *
	 * @param by - The id of the user whose sheet it is.
	 */
	async saveFromSheet(entity: UnsavedEntity, campaign: string, by: string): Promise<void> {
		const { toSave, writingOn } = entity;
		if (toSave.choice) this.#page.choice.open(toSave);
		else if (writingOn) await this.#saveText(entity, writingOn.text, campaign, by);
		else await this.#save(entity, campaign, by);
	}

	/** Throw away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	discard(entity: UnsavedEntity, by: string): void {
		entity.discard();
		this.#kept.sheets.letGoOf(by);
		if (entity.toSave.problem || entity.toSave.mayHaveArrived) this.#page.read();
	}

	/** Leave it at what an earlier try saved: all that is typed goes, unless another tab made something else of it. */
	leaveIt(entity: UnsavedEntity, by: string): void {
		if (!entity.leave()) return;
		this.#kept.sheets.letGoOf(by);
		this.#page.close();
	}

	/**
	 * Adds the entity, and closes the sheet once the server has it. The campaign is
	 * read again then, and when the refusal says that what the page shows of it is
	 * out of date.
	 */
	async #save(entity: UnsavedEntity, campaign: string, by: string): Promise<void> {
		const { sessions, after, lastDone } = this.#saving;
		const saved = await this.#page.choice.openAfter(entity, () =>
			entity.save(this.#api, campaign, () => sessions.ofText())
		);
		if (saved) {
			this.#kept.sheets.letGoOf(by);
			// Another user's page neither says nor closes anything for it.
			if (by !== this.#user) return;
			lastDone.sayAdded(saved);
			this.#page.close();
			if (saved.session) sessions.showWritten(saved.session);
			this.#page.read();
		} else if (entity.problem) await after.learnFrom(entity.problem);
		else this.#page.read(); // Another tab may have saved it.
	}

	/**
	 * Saves the text for an entity that is there already, and closes the sheet once
	 * the server has it. Then nothing of what was typed for a new entity is kept
	 * either.
	 */
	async #saveText(
		entity: UnsavedEntity,
		text: UnsavedText,
		campaign: string,
		by: string
	): Promise<void> {
		const { sessions, after, lastDone } = this.#saving;
		const saved = await this.#page.choice.openAfter(text, () =>
			entity.saveText(this.#api, campaign, () => sessions.ofText())
		);
		if (saved) {
			this.#kept.sheets.letGoOf(by);
			if (by !== this.#user) return;
			lastDone.sayWroteOn(text.added && { title: saved.data.title, ...text.added });
			this.#page.close();
			await after.showWritten(saved);
		} else if (text.problem) await after.learnFrom(text.problem);
		else this.#page.read(); // As above.
	}

	get #user(): string | undefined {
		return this.#campaign.asRead?.user.id;
	}
}
