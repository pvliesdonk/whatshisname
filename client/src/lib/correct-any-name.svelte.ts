// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet in which an admin corrects the name of any campaign of the notebook, part of it or not
// (AnyCampaignChanges.svelte). What is typed is what Campaign setup has of the same campaign, where the
// number of its first session can be typed too: here that neither shows nor is sent.

import { CorrectCampaignState } from '#lib/correct-campaign.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

/**
 * Holds what is typed in that sheet while it is open, and saves the name alone. With another number
 * typed beside it on Campaign setup it saves nothing, and says so: a save sends all that is typed.
 */
export class CorrectAnyNameState extends CorrectCampaignState {
	/** Whether a number is typed that this sheet does not show. */
	get #hasNumber(): boolean {
		return this.inSheet?.typed.correctsNumber ?? false;
	}

	/** As for every such sheet, and that the number has to be saved or thrown away first. */
	override get whyNot(): string | undefined {
		const isHeldUp = this.#hasNumber && !this.inSheet?.typed.saving;
		if (!isHeldUp || this.page.content.campaign.archived) return super.whyNot;
		return m.one_campaign_number_typed();
	}

	override async save(): Promise<void> {
		if (!this.#hasNumber) await super.save();
	}
}
