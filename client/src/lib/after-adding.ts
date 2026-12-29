// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the page shows and reads again once the server answered something that was to be added:
// a text for a journal, from the panel's bar or from the sheet, or a new entity. What is said
// of a refusal is with each of the places that say it.

import type { AddedText, EntityWithJournal } from '#lib/api/client.ts';
import type { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
import type { TextProblem } from '#lib/journal.svelte.ts';
import type { EntityProblem } from '#lib/new-entity.svelte.ts';

/** What the page does with what an answer tells. */
export interface AnsweredPage {
	/** Shows the journal an answer came with, at its end, when its entity's panel is open. */
	readonly showJournal: (entity: EntityWithJournal, position?: string) => Promise<void>;
	/** Reads the campaign again. */
	readonly read: () => void;
}

/** Takes what the server's answers tell that the page did not know. */
export class AfterAdding {
	readonly #sessions: CampaignSessions;
	readonly #page: AnsweredPage;

	/**
	 * @param sessions - Where the campaign is with its sessions, which an answer can change.
	 * @param page - What the page does with what an answer tells.
	 */
	constructor(sessions: CampaignSessions, page: AnsweredPage) {
		this.#sessions = sessions;
		this.#page = page;
	}

	/** Show what a text added to a journal, and read the campaign again. */
	async showWritten({ data, session, position }: AddedText): Promise<void> {
		this.#sessions.showWritten(session);
		await this.#page.showJournal(data, position);
		this.#page.read();
	}

	/** Take what a refusal of a text or an entity says that this page did not know. */
	async learnFrom(problem: TextProblem | EntityProblem): Promise<void> {
		switch (problem.reason) {
			case 'saved-before':
				await this.#page.showJournal(problem.saved);
				break;
			case 'session-moved-on':
				this.#sessions.showLatest(problem.latest ?? undefined);
				break;
			case 'saved-and-removed':
			case 'not-a-member':
			case 'no-such-list':
			case 'no-such-session':
			case 'no-such-mention':
				break;
			// Nor after 'another-user': a read would put the text off the screen with the reason.
			default:
				return;
		}
		this.#page.read();
	}
}
