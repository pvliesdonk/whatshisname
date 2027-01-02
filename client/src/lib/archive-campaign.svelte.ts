// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a campaign and bringing it back, the one that is open or, for an admin, any: whether a try
// is under way, and why the last one failed. Both are one thing here, so that they wait for each
// other, and so that only one request is on its way where the line that offers to bring it back
// (view/ArchivedLine.svelte) is on the page twice.

import {
	archiveOrBringBack,
	type Answer,
	type Api,
	type ArchiveCampaignFailure,
	type CorrectedCampaign,
	type Read
} from '#lib/api/client.ts';
import type { CampaignContent, RosterContent, SaidOfArchived } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What it asks for of a campaign, which an admin who is not part of it can read too: `CampaignContent` has all of it. Each read gives another object, by which it tells that the campaign was read again. */
export interface ArchivableContent extends Pick<
	CampaignContent,
	'campaignsPosition' | 'archivedPosition'
> {
	readonly campaign: Pick<RosterContent['campaign'], 'id' | 'archived'>;
	readonly user: Pick<RosterContent['user'], 'id'>;
}

/** What the page knows and does for it. */
export interface ArchiveCampaignPage {
	/** The campaign as it was last read; none while none is open. */
	readonly content: ArchivableContent | undefined;
	/** Shows the campaign with this id as archived or in use, as the server said, until it is read again. */
	readonly show: (campaign: string, said: SaidOfArchived) => void;
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
}

/** Why the last try did not do what it was to, as far as is known. */
type Problem = ArchiveCampaignFailure | { readonly reason: 'another-user' };

/** A try that failed: whether it was to archive the campaign, why it failed, and what the page had read by then. */
interface Failed {
	readonly archives: boolean;
	readonly problem: Problem;
	readonly content: ArchivableContent | undefined;
}

/**
 * Whether a read has to tell what the campaign is now: the try may have arrived, or the page is
 * behind. Not after a refusal that has the page do what there is to do by itself, or that says
 * that the login is not this user's any more.
 */
function asksForRead(problem: Problem): boolean {
	if (problem.reason === 'status') return problem.status >= 500;
	return ['changed-since', 'unreachable', 'unreadable'].includes(problem.reason);
}

/** Whether a try failed for whoever was logged in, which a read that succeeds later leaves behind. */
function isOfLogin({ reason }: Problem): boolean {
	return reason === 'another-user' || reason === 'login-ended';
}

/** Archives a campaign and brings it back, and holds what became of the last try. */
export class ArchiveCampaign {
	readonly #api: Api;
	readonly #lastDone: Pick<LastDone, 'sayBroughtBack'>;
	readonly #page: ArchiveCampaignPage;

	#saving = $state(false);
	#failed: Failed | undefined = $state.raw();
	/** How many tries there were: the number of the last. */
	#tries = 0;

	/**
	 * @param api - The server that is asked to.
	 * @param lastDone - Says that the campaign is in use again.
	 * @param page - What the page knows and does for it.
	 */
	constructor(api: Api, lastDone: Pick<LastDone, 'sayBroughtBack'>, page: ArchiveCampaignPage) {
		this.#api = api;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** Whether a try is under way, to archive the campaign or to bring it back. */
	get saving(): boolean {
		return this.#saving;
	}

	/**
	 * What to say where the campaign is archived, after a try to that failed. Only the reason, and
	 * not that the campaign was not archived: without an answer nobody knows that before the next read.
	 */
	get whyNotArchived(): string | undefined {
		return this.#whyNot(true, m.campaign_brought_back_again);
	}

	/** What to say where the campaign is brought back, after a try to that failed: the reason alone, as above. */
	get whyNotBroughtBack(): string | undefined {
		return this.#whyNot(false, m.campaign_archived_again);
	}

	#whyNot(archives: boolean, changedSince: () => string): string | undefined {
		if (this.#failed?.archives !== archives) return undefined;
		const { problem } = this.#failed;
		return problem.reason === 'changed-since' ? changedSince() : whyRefused(problem);
	}

	/** Stop saying why the last try failed, as the user goes on. */
	forget(): void {
		this.#failed = undefined;
	}

	/**
	 * Stop saying why the last try failed where what was read since makes that untrue: the campaign is
	 * what the try was to make it, or the user is logged in again. For the page to call after each read.
	 */
	look(): void {
		const { content } = this.#page;
		if (!this.#failed || !content) return;
		const { archives, problem, content: before } = this.#failed;
		const isDone = content.campaign.archived === archives;
		if (isDone || (isOfLogin(problem) && content !== before)) this.forget();
	}

	/**
	 * Archive the campaign, as the user saw it in use. Nothing is said of a success: the page then
	 * has the line that says that the campaign is archived.
	 */
	archive(): Promise<void> {
		return this.#send(true);
	}

	/** Bring the campaign back, as the user saw it archived, and say that it is in use again. */
	bringBack(): Promise<void> {
		return this.#send(false);
	}

	/**
	 * Asks for either. While one try is under way, another does nothing, nor does one for what the
	 * campaign is already. The server is asked first who is logged in, as for a move.
	 */
	async #send(archives: boolean): Promise<void> {
		const { content } = this.#page;
		if (this.#saving || !content || content.campaign.archived === archives) return;
		const { campaign, user } = content;
		this.#saving = true;
		this.#tries += 1;
		this.forget();
		const answer =
			(await notTheirs(this.#api, user.id)) ??
			(await archiveOrBringBack(this.#api, campaign.id, {
				based_on: content.archivedPosition ?? content.campaignsPosition,
				archived: archives
			}));
		this.#saving = false;
		// Another user's page says nothing of it, nor does that of someone who was put out.
		if (this.#page.content?.user.id !== user.id) {
			if (answer.ok) await this.#page.read();
		} else await this.#end(archives, answer, content);
	}

	/** Shows what the server said, also when the read after it fails, or says why the try failed. */
	async #end(
		archives: boolean,
		answer: Answer<Read<CorrectedCampaign>, Problem>,
		{ campaign, user }: ArchivableContent
	): Promise<void> {
		if (answer.ok) {
			this.#page.show(campaign.id, { archived: archives, position: answer.value.position });
			if (!archives) this.#lastDone.sayBroughtBack();
			await this.#page.read();
		} else if (archives && answer.reason === 'campaign-archived') {
			// Someone else archived it, or an earlier try of this user's that lost its answer. The page
			// reads it again by itself, as after any refusal for this reason.
			this.#page.show(campaign.id, { archived: true });
		} else {
			// The next try starts from what this refusal says, also when the read after it fails.
			if (answer.reason === 'changed-since')
				this.#page.show(campaign.id, { archived: !archives, position: answer.position });
			await this.#learnFrom(archives, answer, user.id);
		}
	}

	/** Says why a try failed, unless a read then finds what it was to do: it did arrive, or someone else did it. */
	async #learnFrom(archives: boolean, problem: Problem, user: string): Promise<void> {
		this.#failed = { archives, problem, content: this.#page.content };
		if (!asksForRead(problem)) return;
		const tried = this.#tries;
		await this.#page.read();
		const { content } = this.#page;
		if (this.#tries !== tried || content?.campaign.archived !== archives) return;
		this.forget();
		// Another tab can have logged in as someone else, whose page says nothing of it.
		if (!archives && content.user.id === user) this.#lastDone.sayBroughtBack();
	}
}
