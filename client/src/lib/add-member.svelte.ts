// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on the roster in which a member is added: whether it is open, what it says of a save
// that failed, and what becomes of saving. How it looks is view/MemberSheet.svelte's, what is
// typed in it new-member.svelte.ts's, and choosing the member's user user-to-add.svelte.ts's.

import type { Api, Member } from '#lib/api/client.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { wordsForTaken, wordsForWaitedFor } from '#lib/link-member.svelte.ts';
import {
	isOfUser,
	type MemberProblem,
	type SavedMember,
	type UnsavedMember
} from '#lib/new-member.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { whyInArchived } from '#lib/stays-open.svelte.ts';
import { UserToAdd } from '#lib/user-to-add.svelte.ts';
import { shownNameOf } from '#lib/users-to-link.svelte.ts';

/** Why a member is not added, if a try failed, also in an earlier page, or an earlier try arrived. */
function whyNotAdded(typed: UnsavedMember): string | undefined {
	const { hasName, isReady, problem, arrived, tried } = typed;
	if (!hasName) return undefined;
	if (problem) return whyRefusedToAdd(problem, typed);
	// Why it failed is not said: that may be over. Before what arrived, since that was an earlier
	// try still: this one is sent again as it was.
	if (tried) {
		// It cannot be tried again before it is known who is chosen, or the username was seen.
		return isReady ? m.not_saved_unconfirmed() : m.not_saved_unconfirmed_yet();
	}
	return arrived === undefined ? undefined : wordsForArrived({ name: arrived }, typed);
}

/**
 * The words for an earlier try that did add a member, while the sheet has something else by now.
 * With the same name it is only the user or the username that differs: then the one who is there is
 * meant, and no second one.
 *
 * @param added - The member who is there: the name, and the rest if that is known.
 * @param typed - What the sheet has now.
 */
function wordsForArrived(
	{ name, user_id, waits_for }: Pick<Member, 'name'> & Partial<Member>,
	typed: UnsavedMember
): string {
	if (typed.name.trim() === name.trim()) return m.not_saved_member_same({ name });
	// The sheet can have had that user or that username too, and has neither now.
	if (!typed.user && typed.waitsFor === undefined) {
		if (user_id) return m.not_saved_member_linked({ name });
		if (waits_for) return m.not_saved_member_waits({ name, username: waits_for });
	}
	return m.not_saved_member_before({ name });
}

function whyRefusedToAdd(problem: MemberProblem, typed: UnsavedMember): string | undefined {
	switch (problem.reason) {
		case 'saved-before':
			return wordsForArrived(problem.saved, typed);
		case 'saved-elsewhere':
			return m.not_saved_elsewhere();
		case 'no-such-user':
			return problem.user && m.not_saved_no_user_to_add({ user: shownNameOf(problem.user) });
		case 'user-has-a-member': {
			// Of who has a username nothing else is known.
			const whose = problem.user ?? { name: null, preferred_username: problem.waitsFor ?? null };
			return wordsForTaken(whose, problem.member);
		}
		case 'username-waited-for':
			return wordsForWaitedFor(problem.member);
		default:
			return whyRefused(problem);
	}
}

/**
 * What became of the username that a member was added with, by the member as they are now: someone
 * can have logged in with it meanwhile. After an earlier try anyone can have changed it since.
 */
function wordsForWait({ data, waitedFor, wasThere }: SavedMember): string | undefined {
	const { name, user_id, waits_for } = data;
	if (waitedFor === undefined) return undefined;
	if (waits_for !== null) return m.member_waits({ name, username: waits_for });
	if (user_id === null) return undefined;
	return wasThere
		? m.member_linked_by_now({ name })
		: m.member_linked_at_once({ name, username: waitedFor });
}

/** Holds what the open sheet has, and saves it. */
export class AddMemberState {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'in'>;
	readonly #lastDone: Pick<LastDone, 'forget' | 'sayMemberAdded'>;
	readonly #page: ScreenSheetPage<RosterContent>;
	/** The user to link the member to or the username they are to wait for, and the picker in which one is chosen. */
	readonly user: UserToAdd;

	/** What the open sheet holds; it stays until the sheet has closed. */
	#open: UnsavedMember | undefined = $state.raw();

	/**
	 * @param api - The server that a member is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says who was added.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget' | 'sayMemberAdded'>,
		page: ScreenSheetPage<RosterContent>
	) {
		this.#api = api;
		this.#kept = kept;
		this.#lastDone = lastDone;
		this.#page = page;
		const typed = () => this.#open;
		this.user = new UserToAdd(api, {
			get content() {
				return page.content;
			},
			get typed() {
				return typed();
			}
		});
		// Asked before `saving` is: what the first ask makes cannot be made while a value is derived.
		kept.in(page.content.campaign.id);
	}

	/** What the sheet holds, while it is open. */
	get inSheet(): UnsavedMember | undefined {
		return this.#open;
	}

	/** Whether a member is being added, also once the sheet has closed, or by another screen of this page. */
	get saving(): boolean {
		const { campaign, user } = this.#page.content;
		return this.#kept
			.in(campaign.id)
			.members.waitingOf(user.id)
			.some(({ text }) => text.saving);
	}

	/** Whether the member can be added: with a name, and with no user and no username that the user cannot have seen. */
	get isReady(): boolean {
		return this.#open?.isReady === true && this.user.isReady;
	}

	/** Why what the open sheet holds is not saved, and that the browser keeps it, for as long as it does. */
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
		this.#open = this.#kept.in(campaign.id).members.ofUser(user.id);
		this.user.enter();
	}

	/** Take note that the sheet is off the page. What is typed in it stays, for the next time it opens. */
	closed(): void {
		this.user.leave();
		this.#open = undefined;
	}

	/**
	 * Take note that the campaign was read again: a sheet with nothing typed in it goes from an
	 * archived one, and why something was not saved is no longer said once that is over.
	 *
	 * @returns Whether the sheet went.
	 */
	look(): boolean {
		const { campaign, user } = this.#page.content;
		this.#kept.in(campaign.id).members.refresh(user.id, campaign);
		this.user.look();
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
	 * Add the member, close the sheet and say so once the server has them, and what became of a
	 * username that they were to wait for. The campaign is read again then, when an earlier try or
	 * another tab turns out to have added someone, and when the server refused the user or the
	 * username, with the users then.
	 */
	async save(): Promise<void> {
		const typed = this.#open;
		if (!typed || typed.saving || !this.isReady) return;
		// Before the wait: the screen can be gone after it.
		const { campaign, members } = this.#page.content;
		const saved = await typed.save(this.#api, campaign.id);
		if (saved) {
			this.#lastDone.sayMemberAdded(saved.data.name, () =>
				this.#isStill(saved.data, members) ? wordsForWait(saved) : undefined
			);
			this.#page.close();
		} else if (typed.problem && isOfUser(typed.problem)) void this.user.readAgain();
		else if (typed.problem && typed.problem.reason !== 'saved-before') return;
		this.#page.read();
	}

	/**
	 * Whether a member who was added is linked, or waits, as they were then, as far as was read since.
	 *
	 * @param member - The member as the server gave them then.
	 * @param before - The members as they were read before they were sent, which say nothing of that.
	 */
	#isStill({ id, user_id, waits_for }: Member, before: RosterContent['members']): boolean {
		const { members } = this.#page.content;
		if (members === before) return true;
		const now = members.data.find((each) => each.id === id);
		return !now || (now.user_id === user_id && now.waits_for === waits_for);
	}
}
