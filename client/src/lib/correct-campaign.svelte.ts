// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on Campaign setup, and on an admin's screen of any campaign, in which the campaign's name
// and the number of its first session are corrected: where what is typed is kept, how it is saved, and
// which words say that someone else changed either or both meanwhile (campaign-versions.ts). What it
// has in common with every such sheet is in screen-correction.svelte.ts. How it looks is
// view/CampaignSheet.svelte's and view/BothTexts.svelte's, what it says of the sessions' numbers
// campaign-numbers.ts's, and what is typed in it campaign-correction.svelte.ts's.

import type { Api, CorrectedCampaign } from '#lib/api/client.ts';
import {
	startOfCampaign,
	type UnsavedCampaignCorrection
} from '#lib/campaign-correction.svelte.ts';
import { versionsOfCampaign, whatChangedOfCampaign } from '#lib/campaign-versions.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { ScreenCorrection, type Versions } from '#lib/screen-correction.svelte.ts';

/** What the sheet knows of the campaign, which an admin who is not part of it can read too: `CampaignContent` has all of it. */
export interface NamedContent extends RosterContent {
	/** With a number of the first session of null where that is not known. */
	readonly campaign: RosterContent['campaign'] & Pick<CorrectedCampaign, 'first_session_number'>;
	/** Up to which change the name and the number are true, both of the same read: what a correction starts from. */
	readonly campaignsPosition: string;
}

/** What is typed in the open sheet. */
export interface CorrectingCampaign {
	readonly typed: UnsavedCampaignCorrection;
}

/** Holds what is typed in the sheet while it is open, and saves the campaign's name and the number of its first session. */
export class CorrectCampaignState extends ScreenCorrection<CorrectingCampaign, NamedContent> {
	readonly #api: Api;
	readonly #kept: Pick<KeptCampaigns, 'in'>;

	/**
	 * @param api - The server that a correction is sent to.
	 * @param kept - What the browser keeps of what is typed.
	 * @param lastDone - What the screen says was done last, which is over as the sheet opens.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget'>,
		page: ScreenSheetPage<NamedContent>
	) {
		super(lastDone, page);
		this.#api = api;
		this.#kept = kept;
		// What a campaign's typed corrections are in is made as it is first asked for. Made while `saving`
		// is derived, nothing in it would be followed there.
		kept.in(page.content.campaign.id);
	}

	/**
	 * Whether a save of this user's is under way, also one that outlasts its sheet, or the screen that
	 * began it. Asked of all that is typed, since a sheet that opens can start with a new correction.
	 */
	get saving(): boolean {
		const { campaign, user } = this.page.content;
		return this.#kept
			.in(campaign.id)
			.setup.waitingOf(user.id)
			.some(({ text }) => text.saving);
	}

	/** Open the sheet on the campaign's name and number, or on what was typed there and not saved. */
	open(): void {
		const { campaign, campaignsPosition, user } = this.page.content;
		const typed = this.#kept.in(campaign.id).setup.of({ user: user.id, title: campaign.name });
		typed.begin(startOfCampaign(campaign, campaignsPosition));
		this.show({ typed });
	}

	protected override send({ typed }: CorrectingCampaign): Promise<object | undefined> {
		return typed.save(this.#api, this.page.content.campaign.id);
	}

	protected override whyRefused({ problem }: UnsavedCampaignCorrection): string | undefined {
		return problem && whyRefused(problem);
	}

	protected override versionsOf({ choice }: UnsavedCampaignCorrection): Versions | undefined {
		return choice && versionsOfCampaign(choice);
	}

	protected override whatChanged({ changed }: UnsavedCampaignCorrection): string | undefined {
		return changed && whatChangedOfCampaign(changed.now);
	}

	protected override refresh(campaign: RosterContent['campaign'], user: string): void {
		this.#kept.in(campaign.id).setup.refresh(user, campaign);
	}
}
