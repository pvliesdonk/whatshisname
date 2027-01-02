// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on the roster in which a member's name is corrected: whose it is, where what is typed is
// kept, and how it is saved. What it has in common with every such sheet is in
// screen-correction.svelte.ts. How it looks is view/MemberSheet.svelte's and view/BothTexts.svelte's,
// and what is typed in it member-correction.svelte.ts's.

import type { Api, Member } from '#lib/api/client.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import type { UnsavedMemberCorrection } from '#lib/member-correction.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { ScreenCorrection } from '#lib/screen-correction.svelte.ts';

/** What the open sheet is of: the member's id, and what is typed. */
export interface CorrectingMember {
	readonly member: string;
	readonly typed: UnsavedMemberCorrection;
}

/** Holds which member the open sheet is of, and saves their name. */
export class CorrectMemberState extends ScreenCorrection<CorrectingMember, RosterContent> {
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
		page: ScreenSheetPage<RosterContent>
	) {
		super(lastDone, page);
		this.#api = api;
		this.#kept = kept;
		// Asked before `saving` is: what the first ask makes cannot be made while a value is derived.
		kept.in(page.content.campaign.id);
	}

	/** Whether a correction of any member's name is being saved, also once its sheet has closed, or by another screen of this page. */
	get saving(): boolean {
		const { campaign, user } = this.page.content;
		return this.#kept
			.in(campaign.id)
			.memberNames.waitingOf(user.id)
			.some(({ text }) => text.saving);
	}

	/** Open the sheet on a member's name, or on what was typed there and not saved. */
	open({ id, name }: Member): void {
		const { campaign, user, members } = this.page.content;
		const place = { user: user.id, member: id, title: name };
		const typed = this.#kept.in(campaign.id).memberNames.of(place);
		typed.begin({ position: members.position, name });
		this.show({ member: id, typed });
	}

	protected override send({ member, typed }: CorrectingMember): Promise<object | undefined> {
		return typed.save(this.#api, this.page.content.campaign.id, member);
	}

	protected override whyRefused({ problem }: UnsavedMemberCorrection): string | undefined {
		if (problem?.reason === 'no-such-member') return m.not_saved_no_member();
		return problem && whyRefused(problem);
	}

	protected override refresh(campaign: RosterContent['campaign'], user: string): void {
		this.#kept.in(campaign.id).memberNames.refresh(user, campaign);
	}
}
