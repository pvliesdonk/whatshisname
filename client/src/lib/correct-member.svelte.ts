// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on the roster in which a member's name is corrected: whose it is, what it says of a
// save that failed, the choice once someone else changed the name meanwhile, and what becomes of
// saving. How it looks is view/MemberSheet.svelte's and view/BothTexts.svelte's, and what is typed
// in it member-correction.svelte.ts's.

import type { AddMemberPage } from '#lib/add-member.svelte.ts';
import type { Api, Member } from '#lib/api/client.ts';
import { ChoiceState } from '#lib/choice.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import type { UnsavedMemberCorrection } from '#lib/member-correction.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { whyInArchived } from '#lib/stays-open.svelte.ts';

/** What the open sheet is of: the member's id, and what is typed. */
export interface CorrectingMember {
	readonly member: string;
	readonly typed: UnsavedMemberCorrection;
}

/** Why the last save saved nothing, if it did not, also in an earlier page. */
function whyNotCorrected(typed: UnsavedMemberCorrection): string | undefined {
	const { changed, choice, problem, tried } = typed;
	if (changed?.now.name !== undefined) {
		const said = m.member_name_changed({ name: changed.now.name });
		return choice ? `${said} ${m.correct_choose()}` : said;
	}
	if (problem?.reason === 'no-such-member') return m.not_saved_no_member();
	if (problem) return whyRefused(problem);
	return tried ? m.correct_unconfirmed() : undefined;
}

/** Whether what the roster shows may be out of date by a try: it was refused, or it may have arrived. */
function mayHaveChanged(typed: UnsavedMemberCorrection): boolean {
	const { saving, problem, changed, mayHaveArrived } = typed;
	return !saving && (problem !== undefined || changed !== undefined || mayHaveArrived);
}

/** Holds which member the open sheet is of, and saves their name. */
export class CorrectMemberState {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'in'>;
	readonly #lastDone: Pick<LastDone, 'forget'>;
	readonly #page: AddMemberPage;
	readonly #choosing = new ChoiceState();

	#open: CorrectingMember | undefined = $state.raw();

	/**
	 * @param api - The server that a correction is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - What the screen says was done last, which is over as the sheet opens.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget'>,
		page: AddMemberPage
	) {
		this.#api = api;
		this.#kept = kept;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** What the sheet is of, while it is open. */
	get inSheet(): CorrectingMember | undefined {
		return this.#open;
	}

	/** The words of the sheet with both versions, while the user is to choose between them. */
	get versions() {
		const typed = this.#open?.typed;
		const choice = typed === this.#choosing.about ? typed?.choice : undefined;
		if (!choice) return undefined;
		return {
			heading: m.versions_name_heading(),
			about: m.versions_about(),
			savedLabel: m.versions_now(),
			saved: { title: choice.theirs.name },
			typed: { title: choice.mine.name },
			add: m.versions_save(),
			leave: m.versions_leave()
		};
	}

	/** Why what the open sheet holds is not saved, and that the browser keeps it, for as long as it does. Both versions say enough while they show. */
	get whyNot(): string | undefined {
		const typed = this.#open?.typed;
		if (!typed || typed.saving || this.versions) return undefined;
		const { isBlank, saving, kept } = typed;
		const why = whyNotCorrected(typed);
		const said = why && kept ? `${why} ${m.text_kept()}` : why;
		if (!this.#page.content.campaign.archived) return said;
		return whyInArchived({ isBlank, saving, saysKept: kept }, said);
	}

	/** Open the sheet on a member's name, or on what was typed there and not saved. */
	open({ id, name }: Member): void {
		this.#lastDone.forget();
		const { campaign, user, members } = this.#page.content;
		const place = { user: user.id, member: id, title: name };
		const typed = this.#kept.in(campaign.id).memberNames.of(place);
		typed.begin({ position: members.position, name });
		this.#open = { member: id, typed };
	}

	/** Take note that the user left the sheet. What is typed stays, for the next time. A try that seemed to fail may have arrived: a read shows it. */
	leave(): void {
		const isBehind = this.#open && mayHaveChanged(this.#open.typed);
		this.#closed();
		if (isBehind) this.#page.read();
	}

	/**
	 * Take note that the campaign was read again: a sheet with nothing corrected in it goes from an
	 * archived one, and that someone else is logged in is no longer said once that is over.
	 *
	 * @returns Whether the sheet went.
	 */
	look(): boolean {
		const { campaign, user } = this.#page.content;
		this.#kept.in(campaign.id).memberNames.refresh(user.id);
		if (!campaign.archived || !this.#open?.typed.isBlank) return false;
		this.#closed();
		return true;
	}

	/** Throw away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	discard(): void {
		const typed = this.#open?.typed;
		// Asked first, since nothing of it is left after that.
		const isBehind = typed && mayHaveChanged(typed);
		typed?.discard();
		if (isBehind) this.#page.read();
	}

	/**
	 * Save the name, close the sheet once the server has it, and have the campaign read again, also
	 * when someone else turns out to have changed the name: both versions then open to choose from.
	 * With nothing corrected it only closes.
	 */
	async save(): Promise<void> {
		const open = this.#open;
		if (!open || open.typed.saving) return;
		if (open.typed.isBlank) this.#page.close();
		else await this.#send(open);
	}

	/** Go on with the version that the user chose, and save what is left of it to save. */
	async goOnWith(version: 'mine' | 'theirs'): Promise<void> {
		if (this.#open?.typed.choose(version)) await this.save();
	}

	/** Take note that the sheet with both versions is closed, or that there is nothing to choose any more. */
	stopChoosing(): void {
		this.#choosing.stop();
	}

	async #send({ member, typed }: CorrectingMember): Promise<void> {
		const { id } = this.#page.content.campaign;
		const saved = await this.#choosing.openAfter(typed, () => typed.save(this.#api, id, member));
		const isOpen = this.#open?.typed === typed;
		// Unless another tab typed on in it.
		if (saved && isOpen && typed.isBlank) this.#page.close();
		// A sheet that Back closed during the save has read nothing yet.
		if (!typed.problem || !isOpen) this.#page.read();
	}

	#closed(): void {
		this.#open = undefined;
		this.#choosing.drop();
	}
}
