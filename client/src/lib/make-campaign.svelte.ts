// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet in which an admin makes a campaign with its first member: whether it is open, what it
// says of a save that failed, and what becomes of saving. What is typed in it is
// new-campaign.svelte.ts's, and choosing the first member's user user-to-add.svelte.ts's.

import type { Api, Campaign } from '#lib/api/client.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { CampaignProblem, UnsavedCampaign } from '#lib/new-campaign.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { UserToAdd } from '#lib/user-to-add.svelte.ts';
import { shownNameOf } from '#lib/users-to-link.svelte.ts';

/** What the screen knows and does for the sheet. */
export interface MakeCampaignPage {
	/** The id of the admin whose screen it is: always the same one. */
	readonly user: string;
	/** Reads every campaign again, and the admin's own, which say who is logged in. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there. */
	readonly close: () => void;
}

/** The words for an earlier try that did make a campaign, by its name or null when the server gave none, while the sheet has something else by now. */
const wordsForArrived = (name: string | null): string =>
	name === null ? m.not_saved_campaign_before_unnamed() : m.not_saved_campaign_before({ name });

/** Why a campaign is not made, if a try failed, also in an earlier page, or an earlier try arrived. */
function whyNotMade({ isReady, problem, arrived, tried }: UnsavedCampaign): string | undefined {
	if (problem) return whyRefusedToMake(problem);
	// Why it failed is not said: that may be over. Before what arrived, since that was an earlier
	// try still: this one is sent again as it was.
	if (tried) {
		// It cannot be tried again while something is missing, nor before it is known who is chosen.
		return isReady ? m.not_saved_unconfirmed() : m.not_saved_unconfirmed_yet();
	}
	return arrived === undefined ? undefined : wordsForArrived(arrived);
}

function whyRefusedToMake(problem: CampaignProblem): string | undefined {
	switch (problem.reason) {
		case 'saved-before':
			return wordsForArrived(problem.saved?.name ?? null);
		case 'no-such-user':
			return problem.user && m.not_saved_no_user_to_make({ user: shownNameOf(problem.user) });
		default:
			return whyRefused(problem);
	}
}

/** Whether the campaigns that were read are out of date by why a campaign was not made, or not for this user any more. */
const isOfList = ({ reason }: CampaignProblem) =>
	reason === 'saved-before' || reason === 'not-an-admin';

/** Holds what the open sheet has, and saves it. */
export class MakeCampaignState {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'toMake'>;
	readonly #page: MakeCampaignPage;
	/** The user to link the first member to or the username they are to wait for, and the picker in which one is chosen. */
	readonly user: UserToAdd;

	/** What the open sheet holds; it stays until the sheet has closed. */
	#open: UnsavedCampaign | undefined = $state.raw();

	/**
	 * @param api - The server that a campaign is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(api: Api, kept: Pick<KeptCampaigns, 'toMake'>, page: MakeCampaignPage) {
		this.#api = api;
		this.#kept = kept;
		this.#page = page;
		const typed = () => this.#open?.firstMember;
		this.user = new UserToAdd(api, {
			content: undefined,
			get typed() {
				return typed();
			}
		});
	}

	/** What the sheet holds, while it is open. */
	get inSheet(): UnsavedCampaign | undefined {
		return this.#open;
	}

	/** Whether the campaign can be made: with both names, and a user or a username that the admin can have seen. */
	get isReady(): boolean {
		return this.#open?.isReady === true && this.user.isReady;
	}

	/** Why what the open sheet holds is not saved, and that the browser keeps it, for as long as it does. */
	get whyNot(): string | undefined {
		const typed = this.#open;
		if (!typed || typed.saving || typed.isBlank) return undefined;
		const why = whyNotMade(typed);
		return why && typed.kept ? `${why} ${m.text_kept()}` : why;
	}

	/** Open the sheet on what was typed and not saved, or on nothing. */
	open(): void {
		// Taken once: while nothing is typed there is another one each time.
		this.#open = this.#kept.toMake.ofUser(this.#page.user);
		this.user.enter();
	}

	/** Take note that the sheet is off the page. What is typed in it stays, for the next time it opens. */
	closed(): void {
		this.user.leave();
		this.#open = undefined;
	}

	/** Take note that a read found the admin logged in: that someone else was is then no longer said. */
	look(): void {
		this.#kept.toMake.refresh(this.#page.user);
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
	 * Make the campaign, and close the sheet once the server has it. The campaigns are read again
	 * then, when an earlier try turns out to have made one, when another tab changed, sent or threw
	 * away what was typed, and when the user is no admin any more. When the chosen user is not
	 * there, the users are read again.
	 *
	 * @returns The campaign as it was made, or `undefined` when none was.
	 */
	async save(): Promise<Campaign | undefined> {
		const typed = this.#open;
		if (!typed || typed.saving || !this.isReady) return undefined;
		const made = await typed.save(this.#api);
		if (made) this.#page.close();
		else if (typed.problem?.reason === 'no-such-user') {
			void this.user.readAgain();
			return undefined;
		} else if (typed.problem && !isOfList(typed.problem)) return undefined;
		this.#page.read();
		return made?.data;
	}
}
