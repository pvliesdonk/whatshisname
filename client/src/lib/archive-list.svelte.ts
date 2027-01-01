// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a list and bringing one back, on Campaign setup: whether a try is under way, and what
// is said of the last one. Those words are worked out from the campaign as it was last read, each
// time they are asked for, so they are true after every read without anything that corrects them.

import {
	archiveOrBringBackList,
	type Api,
	type ArchiveListFailure,
	type List
} from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import type { LastDone, SaidOfArchivedList } from '#lib/last-done.svelte.ts';
import { isSameName } from '#lib/new-list.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What the screen knows and does for it. */
export interface ArchiveListPage {
	/** The campaign as it was last read; none while none is open. */
	readonly content: CampaignContent | undefined;
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
}

/** Why a list was not archived or not brought back, as far as is known. */
type Problem = ArchiveListFailure | { readonly reason: 'another-user' };

/** A try that has ended. */
interface Tried {
	/** The list, by the name in the answer once it was done. */
	readonly list: Pick<List, 'id' | 'name'>;
	/** Whether it was to be archived; otherwise it was to be in use. */
	readonly archived: boolean;
	/** The id of the user who asked for it. */
	readonly user: string;
	/** Why it did not work; none when it did. */
	readonly problem: Problem | undefined;
	/** The archived lists as the screen had them by then: each read gives others. */
	readonly before: CampaignContent['archivedLists'] | undefined;
}

/**
 * Whether a refusal is about the login or the campaign, and not about the list. No read is asked
 * for after one, since the page sees to that by itself, and one that succeeds leaves it behind.
 */
const isOfPage = ({ reason }: Problem): boolean =>
	['login-ended', 'another-user', 'campaign-archived'].includes(reason);

/** The words for a list that is as the user asked. */
const wordsDone = (name: string, archived: boolean): string =>
	archived ? m.list_archived_done({ name }) : m.list_brought_back({ name });

/** That the lists are others than the user saw, and where this one is. */
function wordsChanged({ name, archived }: List): string {
	const where = archived
		? m.list_archived({ name, heading: m.campaign_lists_archived() })
		: m.list_in_use({ name });
	return `${m.list_moved_meanwhile()} ${where}`;
}

/** Why a list is not as the user asked, by the server's answer alone. */
function wordsBeforeRead({ name }: Tried['list'], problem: Problem): string | undefined {
	switch (problem.reason) {
		case 'no-such-list':
			return m.list_gone({ name });
		case 'list-name-taken':
			return m.list_name_in_use({ name: problem.list.name });
		case 'last-list-in-use':
			return m.list_last_in_use();
		case 'changed-since':
			return m.list_moved_meanwhile();
		default:
			return whyRefused(problem);
	}
}

/** Why a list is not as the user asked, now that a read has found it so: what the server refused it for can be over. */
function wordsAfterRead(
	now: List,
	problem: Problem,
	{ lists }: CampaignContent
): string | undefined {
	switch (problem.reason) {
		case 'list-name-taken': {
			const other = lists.data.find(({ name }) => isSameName(name, now.name));
			return other ? m.list_name_in_use({ name: other.name }) : wordsChanged(now);
		}
		case 'last-list-in-use':
			return lists.data.length === 1 ? m.list_last_in_use() : wordsChanged(now);
		case 'no-such-list':
		case 'changed-since':
			return wordsChanged(now);
		default:
			return isOfPage(problem) ? undefined : whyRefused(problem);
	}
}

/** What to say of a try, by the campaign as it was last read. */
function saidOf(tried: Tried, content: CampaignContent): SaidOfArchivedList | undefined {
	const { list, archived, problem } = tried;
	const now = [...content.lists.data, ...content.archivedLists].find(({ id }) => id === list.id);
	const isRead = content.archivedLists !== tried.before;
	const say = (words: string | undefined, isDone = false) =>
		words === undefined ? undefined : { list: list.id, words, isDone };
	if (!problem && !isRead) return say(wordsDone(list.name, archived), true);
	// Also when a try that seemed to fail turns out to have arrived, or someone else did it.
	if (now?.archived === archived) return say(wordsDone(now.name, archived), true);
	// The screen itself says that the campaign is archived, and nothing can be done about the list then.
	if (isRead && content.campaign.archived) return undefined;
	if (!now) return say(m.list_gone({ name: list.name }));
	if (!problem) return say(wordsChanged(now));
	return say(isRead ? wordsAfterRead(now, problem, content) : wordsBeforeRead(list, problem));
}

/** Archives a list or brings one back, one at a time, and has the page say what became of the last try. */
export class ArchiveList {
	readonly #api: Api;
	readonly #lastDone: Pick<LastDone, 'forget' | 'sayOfArchivedList'>;
	readonly #page: ArchiveListPage;

	#saving: string | undefined = $state();

	/**
	 * @param api - The server that is asked to.
	 * @param lastDone - Says what became of a try, until the user goes on.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		lastDone: Pick<LastDone, 'forget' | 'sayOfArchivedList'>,
		page: ArchiveListPage
	) {
		this.#api = api;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** The id of the list that is being archived or brought back, if one is. */
	get saving(): string | undefined {
		return this.#saving;
	}

	/**
	 * Archive a list, or bring one back, as the user saw it. While one try is under way, another does
	 * nothing. The server is asked first who is logged in, as for a move. What became of it is said as
	 * soon as the server answers; the list itself shows where it is once the campaign was read again.
	 *
	 * @param list - The list.
	 * @param archived - Whether it is to be archived; otherwise it is brought back.
	 */
	async send(list: Pick<List, 'id' | 'name'>, archived: boolean): Promise<void> {
		const { content } = this.#page;
		if (this.#saving !== undefined || !content) return;
		const { campaign, user, lists } = content;
		this.#saving = list.id;
		this.#lastDone.forget();
		const answer =
			(await notTheirs(this.#api, user.id)) ??
			(await archiveOrBringBackList(this.#api, campaign.id, list.id, {
				based_on: lists.position,
				archived
			}));
		this.#saving = undefined;
		const problem = answer.ok ? undefined : answer;
		this.#say({
			list: answer.ok ? answer.value.data : list,
			archived,
			user: user.id,
			problem,
			before: this.#page.content?.archivedLists
		});
		if (!problem || !isOfPage(problem)) await this.#page.read();
	}

	#say(tried: Tried): void {
		this.#lastDone.sayOfArchivedList(() => {
			const { content } = this.#page;
			// Another user's page says nothing of it.
			return content?.user.id === tried.user ? saidOf(tried, content) : undefined;
		});
	}
}
