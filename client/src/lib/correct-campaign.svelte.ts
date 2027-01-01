// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet on Campaign setup in which the campaign's name is corrected: where what is typed is
// kept, and how it is saved. What it has in common with every such sheet is in
// screen-correction.svelte.ts. How it looks is view/CampaignSheet.svelte's and
// view/BothTexts.svelte's, and what is typed in it campaign-correction.svelte.ts's.

import type { Api } from '#lib/api/client.ts';
import {
	startOfCampaign,
	type UnsavedCampaignCorrection
} from '#lib/campaign-correction.svelte.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { ScreenCorrection } from '#lib/screen-correction.svelte.ts';

/** What is typed in the open sheet. */
export interface CorrectingCampaign {
	readonly typed: UnsavedCampaignCorrection;
}

/** Holds what is typed in the sheet while it is open, and saves the campaign's name. */
export class CorrectCampaignState extends ScreenCorrection<CorrectingCampaign> {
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
		page: ScreenSheetPage
	) {
		super(lastDone, page);
		this.#api = api;
		this.#kept = kept;
	}

	/** Open the sheet on the campaign's name, or on what was typed there and not saved. */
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

	protected override refresh(campaign: string, user: string): void {
		this.#kept.in(campaign).setup.refresh(user);
	}
}
