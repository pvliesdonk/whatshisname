// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What every sheet that corrects a name on a campaign's screen beside its page has in common,
// whatever has the name: what is open, what it says of a save that failed, the choice once someone
// else changed meanwhile what the user corrects, and what becomes of saving. What differs is with each:
// correct-member.svelte.ts for a member, correct-campaign.svelte.ts for the campaign,
// correct-list.svelte.ts for a list. What is typed in one is in unsaved-fields.svelte.ts.

import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { CampaignContent, RosterContent } from '#lib/campaign.svelte.ts';
import { ChoiceState, type Typed } from '#lib/choice.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { whyInArchived } from '#lib/stays-open.svelte.ts';
import type { UnsavedFields } from '#lib/unsaved-fields.svelte.ts';
import type { Version } from '#lib/view/BothTexts.svelte';

/** What is typed in such a sheet: a correction with a name among its fields. */
type NameCorrection = Typed &
	Pick<
		UnsavedFields<'name', never>,
		| 'changed'
		| 'choice'
		| 'choose'
		| 'discard'
		| 'isBlank'
		| 'kept'
		| 'mayHaveArrived'
		| 'saving'
		| 'tried'
	> & {
		/** Why the last save saved nothing, which each kind has its own reasons for. */
		readonly problem: object | undefined;
	};

/** What the sheet with both versions says and shows (view/BothTexts.svelte). */
export interface Versions {
	readonly heading: string;
	readonly about: string;
	readonly savedLabel: string;
	readonly saved: Version;
	readonly typed: Version;
	readonly add: string;
	readonly leave: string;
}

/** Whether what the screen shows may be out of date by a try: it was refused, or it may have arrived. */
function mayHaveChanged(typed: NameCorrection): boolean {
	const { saving, problem, changed, mayHaveArrived } = typed;
	return !saving && (problem !== undefined || changed !== undefined || mayHaveArrived);
}

/** Holds what the open sheet is of, and saves what is typed in it. `Content` is what such a sheet knows of the campaign. */
export abstract class ScreenCorrection<
	Open extends { readonly typed: NameCorrection },
	Content extends RosterContent = CampaignContent
> {
	/** What the screen knows and does for the sheet. */
	protected readonly page: ScreenSheetPage<Content>;
	readonly #lastDone: Pick<LastDone, 'forget'>;
	readonly #choosing = new ChoiceState();

	#open: Open | undefined = $state.raw();

	/**
	 * @param lastDone - What the screen says was done last, which is over as the sheet opens.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(lastDone: Pick<LastDone, 'forget'>, page: ScreenSheetPage<Content>) {
		this.#lastDone = lastDone;
		this.page = page;
	}

	/** Sends what is typed in the open sheet. Gives nothing when it was not saved. */
	protected abstract send(open: Open): Promise<object | undefined>;

	/** What to say of a `problem`, if there is one. */
	protected abstract whyRefused(typed: Open['typed']): string | undefined;

	/** Takes up what the browser keeps of a user, once a read said that they are logged in and how the campaign is. */
	protected abstract refresh(campaign: Content['campaign'], user: string): void;

	/** The words for both versions, once there is something to choose. A name's, unless a correction has more than that. */
	protected versionsOf({ choice }: Open['typed']): Versions | undefined {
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

	/** What to say that someone else changed meanwhile, if the last save met anything. Of a name, as `versionsOf`. */
	protected whatChanged({ changed }: Open['typed']): string | undefined {
		const name = changed?.now.name;
		return name === undefined ? undefined : m.member_name_changed({ name });
	}

	/** What the sheet is of, while it is open. */
	get inSheet(): Open | undefined {
		return this.#open;
	}

	/** The words of the sheet with both versions, while the user is to choose between them. */
	get versions(): Versions | undefined {
		const typed = this.#open?.typed;
		return typed && typed === this.#choosing.about ? this.versionsOf(typed) : undefined;
	}

	/** Why what the open sheet holds is not saved, and that the browser keeps it, for as long as it does. Both versions say enough while they show. */
	get whyNot(): string | undefined {
		const typed = this.#open?.typed;
		if (!typed || typed.saving || this.versions) return undefined;
		const { isBlank, saving, kept } = typed;
		const why = this.#whyNotCorrected(typed);
		const said = why && kept ? `${why} ${m.text_kept()}` : why;
		if (!this.page.content.campaign.archived) return said;
		return whyInArchived({ isBlank, saving, saysKept: kept }, said);
	}

	/** Open the sheet on this. */
	protected show(open: Open): void {
		this.#lastDone.forget();
		this.#open = open;
	}

	/** Take note that the user left the sheet. What is typed stays, for the next time. A try that seemed to fail may have arrived: a read shows it. */
	leave(): void {
		const isBehind = this.#open && mayHaveChanged(this.#open.typed);
		this.#closed();
		if (isBehind) this.page.read();
	}

	/**
	 * Take note that the campaign was read again: a sheet with nothing corrected in it goes from an
	 * archived one, and that someone else is logged in, or that the campaign was archived, is no
	 * longer said once that is over.
	 *
	 * @returns Whether the sheet went.
	 */
	look(): boolean {
		const { campaign, user } = this.page.content;
		this.refresh(campaign, user.id);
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
		if (isBehind) this.page.read();
	}

	/**
	 * Save what is typed, close the sheet once the server has it, and have the campaign read again, also
	 * when someone else turns out to have changed it too: both versions then open to choose from.
	 * With nothing corrected it only closes.
	 */
	async save(): Promise<void> {
		const open = this.#open;
		if (!open || open.typed.saving) return;
		if (open.typed.isBlank) this.page.close();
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

	async #send(open: Open): Promise<void> {
		const { typed } = open;
		const saved = await this.#choosing.openAfter(typed, () => this.send(open));
		const isOpen = this.#open?.typed === typed;
		// Unless another tab typed on in it.
		if (saved && isOpen && typed.isBlank) this.page.close();
		// A sheet that Back closed during the save has read nothing yet.
		if (!typed.problem || !isOpen) this.page.read();
	}

	/** Why the last save saved nothing, if it did not, also in an earlier page. */
	#whyNotCorrected(typed: Open['typed']): string | undefined {
		const { problem, tried } = typed;
		const changed = this.whatChanged(typed);
		if (changed) return this.versionsOf(typed) ? `${changed} ${m.correct_choose()}` : changed;
		if (problem) return this.whyRefused(typed);
		return tried ? m.correct_unconfirmed() : undefined;
	}

	#closed(): void {
		this.#open = undefined;
		this.#choosing.drop();
	}
}
