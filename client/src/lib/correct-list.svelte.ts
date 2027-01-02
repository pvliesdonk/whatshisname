// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on Campaign setup in which a list's name, and whether it has a checkbox, are corrected:
// which list it is of, where what is typed is kept, how it is saved, and what it says once another
// list has the name, someone else changed the name, or the list was archived. What it has in
// common with every such sheet is in screen-correction.svelte.ts. How it looks is
// view/ListSheet.svelte's and view/BothTexts.svelte's, and what is typed in it
// list-correction.svelte.ts's.

import type { Api, List } from '#lib/api/client.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { startOfList, type UnsavedListCorrection } from '#lib/list-correction.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { ScreenCorrection, type Versions } from '#lib/screen-correction.svelte.ts';

/** What the open sheet is of: the list's id, and what is typed. */
export interface CorrectingList {
	readonly list: string;
	readonly typed: UnsavedListCorrection;
}

/** Holds which list the open sheet is of, and saves its name and whether it has a checkbox. */
export class CorrectListState extends ScreenCorrection<CorrectingList> {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'in'>;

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
		page: ScreenSheetPage
	) {
		super(lastDone, page);
		this.#api = api;
		this.#kept = kept;
		// Asked before `saving` is: what the first ask makes cannot be made while a value is derived.
		kept.in(page.content.campaign.id);
	}

	/** Whether a correction of any list is being saved, also once its sheet has closed. */
	get saving(): boolean {
		const { campaign, user } = this.page.content;
		return this.#kept
			.in(campaign.id)
			.listCorrections.waitingOf(user.id)
			.some(({ text }) => text.saving);
	}

	/**
	 * Whether what the open sheet holds can be saved: not while its list is out of use, unless it
	 * corrects nothing, when Save only closes the sheet. A save under way leaves it so, since a button
	 * that is disabled meanwhile loses its focus.
	 */
	get isReady(): boolean {
		const typed = this.inSheet?.typed;
		return (
			typed !== undefined && typed.isComplete && (typed.isBlank || typed.saving || !this.#isGone)
		);
	}

	/** Which list has the name already, to be said at the name, once the server refused it for that. */
	get nameTaken(): string | undefined {
		const typed = this.inSheet?.typed;
		// No other name helps while the list itself is out of use.
		if (typed?.problem?.reason !== 'list-name-taken' || this.#isGone) return undefined;
		return m.not_saved_list_name({ name: typed.problem.list.name });
	}

	/** Why else what the open sheet holds is not saved. That its list is out of use says enough, unless the campaign is archived, which keeps every list from being corrected. */
	override get whyNot(): string | undefined {
		const typed = this.inSheet?.typed;
		if (!typed || !this.#isGone || this.page.content.campaign.archived) return super.whyNot;
		if (typed.isBlank || typed.saving || this.versions) return undefined;
		const why = this.#isArchived
			? m.not_saved_list_archived({ heading: m.campaign_lists_archived() })
			: m.not_saved_list_gone();
		return typed.kept ? `${why} ${m.text_kept()}` : why;
	}

	/** Open the sheet on a list, or on what was typed there and not saved. */
	open(list: List): void {
		const { campaign, user, lists } = this.page.content;
		const place = { user: user.id, list: list.id, title: list.name };
		const typed = this.#kept.in(campaign.id).listCorrections.of(place);
		typed.begin(startOfList(list, lists.position));
		this.show({ list: list.id, typed });
	}

	/**
	 * Take note that the campaign was read again (`ScreenCorrection`). A sheet with nothing corrected
	 * in it goes with its list too.
	 */
	override look(): boolean {
		if (super.look()) return true;
		if (!this.#isGone || !this.inSheet?.typed.isBlank) return false;
		this.leave();
		return true;
	}

	/**
	 * Save it (`ScreenCorrection`), unless its list is out of use. The server would correct an archived
	 * list as well, but the user could see nothing of that here, nor that another list has the name.
	 */
	override async save(): Promise<void> {
		if (this.isReady) await super.save();
	}

	/** Whether the campaign, as it was last read, has the list no more among those in use. */
	get #isGone(): boolean {
		const list = this.inSheet?.list;
		return list !== undefined && !this.page.content.lists.data.some(({ id }) => id === list);
	}

	/** Whether the campaign, as it was last read, has the list among the archived ones. */
	get #isArchived(): boolean {
		return this.page.content.archivedLists.some(({ id }) => id === this.inSheet?.list);
	}

	protected override async send({ list, typed }: CorrectingList): Promise<object | undefined> {
		const saved = await typed.save(this.#api, this.page.content.campaign.id, list);
		// The list that has the name may be new here. Once the sheet has closed, the campaign is read anyhow.
		if (typed.problem?.reason === 'list-name-taken' && this.inSheet?.typed === typed)
			this.page.read();
		return saved;
	}

	protected override whyRefused({ problem }: UnsavedListCorrection): string | undefined {
		// Said at the name.
		if (!problem || problem.reason === 'list-name-taken') return undefined;
		return problem.reason === 'no-such-list' ? m.not_saved_list_gone() : whyRefused(problem);
	}

	/** As for a name. Of the checkbox there are never two versions: it is what someone else made it, or what the user wants. */
	protected override versionsOf(typed: UnsavedListCorrection): Versions | undefined {
		const { choice } = typed;
		if (choice?.theirs.name === undefined) return undefined;
		const versions = super.versionsOf(typed);
		// Neither choice saves anything once the list is out of use.
		if (!versions || choice.besides.has_checkbox === undefined || this.#isGone) return versions;
		return { ...versions, about: `${versions.about} ${m.versions_checkbox_besides()}` };
	}

	protected override whatChanged(typed: UnsavedListCorrection): string | undefined {
		// Only when it was changed twice while it was being saved: the next save goes through.
		if (typed.changed?.now.name === undefined && typed.changed?.now.has_checkbox !== undefined)
			return m.list_checkbox_changed();
		return super.whatChanged(typed);
	}

	protected override refresh(campaign: RosterContent['campaign'], user: string): void {
		this.#kept.in(campaign.id).listCorrections.refresh(user, campaign);
	}
}
