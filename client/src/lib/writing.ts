// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Writing a text in the bar of the open panel: whether there is a bar for it, what becomes of
// saving it, and what the bar says when it is not saved. How the bar looks is
// view/EntryBar.svelte's; what is typed in it, and one try to save that, is journal.svelte.ts's.

import type { AfterAdding } from '#lib/after-adding.ts';
import type { Api } from '#lib/api/client.ts';
import type { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
import type { UnsavedText } from '#lib/journal.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyNotAdded, withUnlinked } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What the page does when a text is sent. */
export interface WritingPage {
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Opens the sheet with both texts. */
	readonly choose: (text: UnsavedText) => void;
	/** Has a save open that sheet when it ends in a choice. */
	readonly orChoose: <Saved>(text: UnsavedText, save: () => Promise<Saved>) => Promise<Saved>;
}

/**
 * Whether the panel has a bar with this text: for a member, and for a user without one when
 * the text is typed already, as before they lost their member.
 */
export function hasBar(text: UnsavedText, isMember: boolean): boolean {
	return isMember || text.saving || !text.isBlank;
}

/**
 * What the bar says of a text that is not saved, if a save failed or an earlier try arrived.
 *
 * @param session - The number of the session a new entry goes into now, as for `whyNotAdded`.
 */
export function whyNotSent(text: UnsavedText, session: number | undefined): string | undefined {
	if (text.isBlank || text.saving) return undefined;
	return withUnlinked(why(text, session), text);
}

/** Why the text is not saved, by itself. */
function why(text: UnsavedText, session: number | undefined): string | undefined {
	// Also when an earlier page tried to save it.
	if (text.choice) return m.not_saved_text_before();
	if (text.problem) return whyNotAdded(text.problem, session);
	if (text.removed) return m.not_saved_text_removed();
	// Why it failed is not said: that may be over, as an ended login is once this page is read.
	return text.tried ? m.not_saved_unconfirmed() : undefined;
}

/** Saves what is typed in the bar. */
export class Writing {
	readonly #sessions: Pick<CampaignSessions, 'ofText'>;
	readonly #after: AfterAdding;
	readonly #lastDone: Pick<LastDone, 'forgetInPanel'>;
	readonly #api: Api;
	readonly #page: WritingPage;

	/**
	 * @param sessions - Tells which session a text goes into.
	 * @param after - Takes what the server answers.
	 * @param lastDone - What the panel says was done last, which ends when a text is sent.
	 * @param api - The server that a text is sent to.
	 * @param page - What the page does when a text is sent.
	 */
	constructor(
		sessions: Pick<CampaignSessions, 'ofText'>,
		after: AfterAdding,
		lastDone: Pick<LastDone, 'forgetInPanel'>,
		api: Api,
		page: WritingPage
	) {
		this.#sessions = sessions;
		this.#after = after;
		this.#lastDone = lastDone;
		this.#api = api;
		this.#page = page;
	}

	/** Save the text about an entity as the user sends it, once there is nothing to choose about it. */
	async send(text: UnsavedText, entity: string, campaign: string): Promise<void> {
		this.#lastDone.forgetInPanel();
		if (text.choice) this.#page.choose(text);
		else await this.save(text, entity, campaign);
	}

	/**
	 * Save the text about an entity, and show it in the journal when that is still
	 * open. The campaign is read again then, for the entity's row and the sessions,
	 * and when a refusal says that what the page shows is out of date.
	 */
	async save(text: UnsavedText, entity: string, campaign: string): Promise<void> {
		const saved = await this.#page.orChoose(text, () =>
			text.save(this.#api, campaign, entity, () => this.#sessions.ofText())
		);
		if (saved) await this.#after.showWritten(saved);
		else if (text.problem) await this.#after.learnFrom(text.problem);
		else this.#page.read(); // Another tab may have saved it.
	}
}
