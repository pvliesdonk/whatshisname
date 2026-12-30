// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Bringing the archived campaign that is open back: whether a try is under way, and why the last
// one failed. The line that offers it (view/ArchivedLine.svelte) can be on the page twice, and both
// go by this one, so that only one request is on its way.

import { bringCampaignBack, type Api, type BringBackFailure } from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What the page knows and does for it. */
export interface BringBackPage {
	/** The campaign as it was last read; none while the user is part of none. */
	readonly content: CampaignContent | undefined;
	/** Shows the campaign with this id as one in use, until it is read again. */
	readonly showInUse: (campaign: string) => void;
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
}

/** Why the last try did not bring the campaign back, as far as is known. */
type Problem = BringBackFailure | { readonly reason: 'another-user' };

/**
 * Whether a read has to tell what the campaign is now: the try may have arrived, or the page is
 * behind. Not after a refusal that has the page do what there is to do by itself, or that says
 * that the login is not this user's any more.
 */
function asksForRead(problem: Problem): boolean {
	if (problem.reason === 'status') return problem.status >= 500;
	return ['changed-since', 'unreachable', 'unreadable'].includes(problem.reason);
}

/** Brings the open campaign back, and holds what became of the last try. */
export class BringBack {
	readonly #api: Api;
	readonly #lastDone: Pick<LastDone, 'sayBroughtBack'>;
	readonly #page: BringBackPage;

	#saving = $state(false);
	#problem: Problem | undefined = $state.raw();
	/** How many tries there were: the number of the last. */
	#tries = 0;

	/**
	 * @param api - The server that is asked to.
	 * @param lastDone - Says that the campaign is in use again.
	 * @param page - What the page knows and does for it.
	 */
	constructor(api: Api, lastDone: Pick<LastDone, 'sayBroughtBack'>, page: BringBackPage) {
		this.#api = api;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** Whether a try is under way. */
	get saving(): boolean {
		return this.#saving;
	}

	/**
	 * What to say of a try that failed. Only the reason, and not that the campaign was not brought
	 * back: without an answer nobody knows that before the next read.
	 */
	get whyNot(): string | undefined {
		if (!this.#problem) return undefined;
		return this.#problem.reason === 'changed-since'
			? m.campaign_archived_again()
			: whyRefused(this.#problem);
	}

	/** Stop saying why the last try failed, as the user goes on or once the campaign is in use. */
	forget(): void {
		this.#problem = undefined;
	}

	/**
	 * Bring the campaign back, as the user saw it. While one try is under way, another does
	 * nothing. The server is asked first who is logged in, as for a move.
	 */
	async send(): Promise<void> {
		const { content } = this.#page;
		if (this.#saving || !content) return;
		const { campaign, user } = content;
		this.#saving = true;
		this.#tries += 1;
		this.#problem = undefined;
		const answer =
			(await notTheirs(this.#api, user.id)) ??
			(await bringCampaignBack(this.#api, campaign.id, content.campaignsPosition));
		this.#saving = false;
		// Another user's page says nothing of it, nor does that of someone who was put out.
		if (this.#page.content?.user.id !== user.id) {
			if (answer.ok) await this.#page.read();
		} else if (answer.ok) await this.#end(campaign.id);
		else await this.#learnFrom(answer, user.id);
	}

	/** Shows the campaign in use and says so, also when the read after it fails. */
	async #end(campaign: string): Promise<void> {
		this.#page.showInUse(campaign);
		this.#lastDone.sayBroughtBack();
		await this.#page.read();
	}

	/** Says why a try failed, unless a read then finds the campaign in use: it did arrive, or someone else did it. */
	async #learnFrom(problem: Problem, user: string): Promise<void> {
		this.#problem = problem;
		if (!asksForRead(problem)) return;
		const tried = this.#tries;
		await this.#page.read();
		const { content } = this.#page;
		if (this.#tries !== tried || content?.campaign.archived !== false) return;
		this.#problem = undefined;
		// Another tab can have logged in as someone else, whose page says nothing of it.
		if (content.user.id !== user) return;
		this.#lastDone.sayBroughtBack();
	}
}
