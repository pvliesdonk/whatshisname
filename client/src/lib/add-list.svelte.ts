// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on a campaign's setup in which a list is added: whether it is open, what it says of a
// save that failed, and what becomes of saving. How it looks is view/ListSheet.svelte's, and what
// is typed in it new-list.svelte.ts's.

import type { Api } from '#lib/api/client.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { isSameName, type UnsavedList } from '#lib/new-list.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { whyInArchived } from '#lib/stays-open.svelte.ts';

/** Why a list is not added, if a try failed, also in an earlier page, or an earlier try arrived. */
function whyNotAdded({ name, problem, arrived, tried }: UnsavedList): string | undefined {
	if (problem) {
		switch (problem.reason) {
			case 'saved-before':
				return wordsForArrived(problem.saved.name, name);
			case 'saved-elsewhere':
				return m.not_saved_elsewhere();
			case 'list-name-taken':
				// Said at the name.
				return undefined;
			default:
				return whyRefused(problem);
		}
	}
	// Why it failed is not said: that may be over. Before what arrived, since that was an earlier
	// try still: this one is sent again as it was.
	if (tried) return m.not_saved_unconfirmed();
	return arrived === undefined ? undefined : wordsForArrived(arrived, name);
}

/**
 * The words for an earlier try that did add a list, while the sheet has something else by now.
 * With the same name, but for capitals and the spaces around it, that list is there, and the server
 * takes no second one of the name.
 *
 * @param arrived - The name of the list that is there.
 * @param typed - The name that the sheet has now.
 */
function wordsForArrived(arrived: string, typed: string): string {
	return isSameName(arrived, typed)
		? m.not_saved_list_same({ name: arrived })
		: m.not_saved_list_before({ name: arrived });
}

/** Holds what the open sheet has, and saves it. */
export class AddListState {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'in'>;
	readonly #lastDone: Pick<LastDone, 'forget' | 'sayListAdded'>;
	readonly #page: ScreenSheetPage;

	/** What the open sheet holds; it stays until the sheet has closed. */
	#open: UnsavedList | undefined = $state.raw();

	/**
	 * @param api - The server that a list is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says which list was added.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget' | 'sayListAdded'>,
		page: ScreenSheetPage
	) {
		this.#api = api;
		this.#kept = kept;
		this.#lastDone = lastDone;
		this.#page = page;
		// Asked before `saving` is: what the first ask makes cannot be made while a value is derived.
		kept.in(page.content.campaign.id);
	}

	/** What the sheet holds, while it is open. */
	get inSheet(): UnsavedList | undefined {
		return this.#open;
	}

	/** Whether a list is being saved, also once its sheet has closed. */
	get saving(): boolean {
		const { campaign, user } = this.#page.content;
		return this.#kept
			.in(campaign.id)
			.lists.waitingOf(user.id)
			.some(({ text }) => text.saving);
	}

	/** Which list has the name already, to be said at the name, once the server refused it for that. */
	get nameTaken(): string | undefined {
		const typed = this.#open;
		if (typed?.saving || typed?.problem?.reason !== 'list-name-taken') return undefined;
		const { name } = typed.problem.list;
		// An earlier try of the user's own added that one.
		return typed.arrived !== undefined && isSameName(typed.arrived, name)
			? m.not_saved_list_same({ name })
			: m.not_saved_list_name({ name });
	}

	/** Why else what the open sheet holds is not saved, and that the browser keeps it, for as long as it does. */
	get whyNot(): string | undefined {
		const typed = this.#open;
		if (!typed || typed.saving || typed.isBlank) return undefined;
		const why = whyNotAdded(typed);
		const said = why && typed.kept ? `${why} ${m.text_kept()}` : why;
		if (!this.#page.content.campaign.archived) return said;
		return whyInArchived({ isBlank: false, saving: false, saysKept: typed.kept }, said);
	}

	/** Open the sheet on what was typed and not saved, or on nothing. */
	open(): void {
		this.#lastDone.forget();
		const { campaign, user } = this.#page.content;
		// Taken once: while nothing is typed there is another one each time.
		this.#open = this.#kept.in(campaign.id).lists.ofUser(user.id);
	}

	/** Take note that the sheet is off the page. What is typed in it stays, for the next time it opens. */
	closed(): void {
		this.#open = undefined;
	}

	/**
	 * Take note that the campaign was read again: a sheet with no name typed in it goes from an
	 * archived one, and why something was not saved is no longer said once that is over.
	 *
	 * @returns Whether the sheet went.
	 */
	look(): boolean {
		const { campaign, user } = this.#page.content;
		this.#kept.in(campaign.id).lists.refresh(user.id, campaign);
		if (!campaign.archived || !this.#open?.isBlank) return false;
		this.closed();
		return true;
	}

	/** Throw away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	discard(): void {
		const typed = this.#open;
		// Asked first, since nothing of it is left after that.
		const isBehind = typed?.mayHaveArrived;
		typed?.discard();
		if (isBehind) this.#page.read();
	}

	/**
	 * Add the list, close the sheet and say so once the server has it. The campaign is read again
	 * then, when an earlier try or another tab turns out to have added one, and when another list has
	 * the name, which the screen may not show yet.
	 */
	async save(): Promise<void> {
		const typed = this.#open;
		if (!typed || typed.saving || typed.isBlank) return;
		// By what was sent: the answer to a repeat has the list as it is by now.
		const name = typed.name.trim();
		if (await typed.save(this.#api, this.#page.content.campaign.id)) {
			this.#lastDone.sayListAdded(name);
			this.#page.close();
		} else if (
			typed.problem &&
			typed.problem.reason !== 'saved-before' &&
			typed.problem.reason !== 'list-name-taken'
		)
			return;
		this.#page.read();
	}
}
