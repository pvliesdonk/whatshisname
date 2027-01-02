// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Moving a list one place up or down among the lists in use, on Campaign setup: whether a move is
// under way, and what is said of the last one, for as long as that is true. Nothing of it is typed,
// so nothing is kept once the page has gone.

import {
	moveList,
	type Answer,
	type Api,
	type List,
	type MoveListFailure,
	type Read
} from '#lib/api/client.ts';
import type { CampaignContent, SaidOfPlace } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import type { LastDone, SaidOfList } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What the screen knows and does for it. */
export interface MoveListPage {
	/** The campaign as it was last read; none while none is open. */
	readonly content: CampaignContent | undefined;
	/** Puts a list of a campaign where the server said that it stands, until the campaign is read again. */
	readonly show: (campaign: string, list: string, said: SaidOfPlace) => void;
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
}

/** Why a list was not moved, as far as is known. */
type Problem = MoveListFailure | { readonly reason: 'another-user' };

/** A move that the server was asked for. */
interface Tried {
	readonly list: Pick<List, 'id' | 'name'>;
	/** The place it was to get. */
	readonly place: number;
	/** The id of the user who asked for it. */
	readonly user: string;
	/** Why it did not work; none when it did. */
	readonly problem: Problem | undefined;
	/** The lists as the screen had them once the server had answered. */
	readonly lists: CampaignContent['lists'];
}

/** What is said of a move, and which part of it says where the list is, when that is said. */
interface Words extends SaidOfList {
	readonly at?: string | undefined;
}

/** Where a list stands among those in use as they were last read, counted from 1; none for one that is not there. */
function placeOf({ lists }: CampaignContent, list: string): number | undefined {
	const at = lists.data.findIndex(({ id }) => id === list);
	return at < 0 ? undefined : at + 1;
}

/** Where a list stands, in short: '' for one that is not in use. */
function placeWords(content: CampaignContent, list: string): string {
	const place = placeOf(content, list);
	return place === undefined ? '' : m.list_place({ place, count: content.lists.data.length });
}

/** A refusal that says that the lists are others than the user saw. */
type ListsChanged = Extract<
	Problem,
	{ reason: 'changed-since' | 'no-such-place' | 'no-such-list' }
>;

const isOfLists = (problem: Problem): problem is ListsChanged =>
	['changed-since', 'no-such-place', 'no-such-list'].includes(problem.reason);

/** Whether a try failed for whoever was logged in, which a read that succeeds leaves behind. */
const isOfLogin = ({ reason }: Problem): boolean =>
	reason === 'another-user' || reason === 'login-ended';

/** Whether a read has to tell where the list is now: it was moved, it may have been, or the page is behind. */
function asksForRead(problem: Problem | undefined): boolean {
	if (!problem || isOfLists(problem)) return true;
	if (problem.reason === 'status') return problem.status >= 500;
	return ['unreachable', 'unreadable'].includes(problem.reason);
}

/** Why it did not work. A list that was archived meanwhile and has the place that was asked for is not refused, but is not among those in use either. */
function problemOf(answer: Answer<Read<List>, Problem>): Problem | undefined {
	if (!answer.ok) return answer;
	return answer.value.data.archived ? { reason: 'no-such-list' } : undefined;
}

/** What to say of a move by what the screen shows now, or nothing once that says enough. */
function wordsFor(tried: Tried, content: CampaignContent): Words | undefined {
	const { list, place, problem } = tried;
	const now = placeOf(content, list.id);
	const isRead = content.lists !== tried.lists;
	// The screen itself says that the campaign is archived.
	if (content.campaign.archived && isRead) return undefined;
	const at = whereItIs(list.id, content);
	if (at === undefined || now === undefined)
		return { list: list.id, words: at ?? m.list_gone({ name: list.name }), at };
	// Also when a try that seemed to fail turns out to have arrived, or someone else moved it there.
	if (!problem || now === place)
		return { list: list.id, words: at, place: placeWords(content, list.id), at };
	return isRead ? wordsAfterRead(list, problem, at) : wordsBeforeRead(list, problem);
}

/** Where a list is, in use or archived, in words with the name it has now: none for one that is not there. */
function whereItIs(list: string, content: CampaignContent): string | undefined {
	const inUse = content.lists.data.find(({ id }) => id === list);
	if (inUse) return m.list_moved({ name: inUse.name, where: placeWords(content, list) });
	const archived = content.archivedLists.find(({ id }) => id === list);
	return archived && m.list_archived({ name: archived.name, heading: m.campaign_lists_archived() });
}

/** Why a list was not moved that is still among those in use, now that the screen shows where: `at`. */
function wordsAfterRead(list: Tried['list'], problem: Problem, at: string): Words | undefined {
	if (isOfLists(problem)) return { list: list.id, words: `${m.list_moved_meanwhile()} ${at}`, at };
	return isOfLogin(problem) ? undefined : wordsForReason(list, whyRefused(problem));
}

/** Why a list was not moved, by what the server said alone. */
function wordsBeforeRead(list: Tried['list'], problem: Problem): Words | undefined {
	if (problem.reason === 'no-such-list')
		return wordsForReason(list, m.list_gone({ name: list.name }));
	return wordsForReason(list, isOfLists(problem) ? m.list_moved_meanwhile() : whyRefused(problem));
}

const wordsForReason = ({ id }: Tried['list'], why: string | undefined): Words | undefined =>
	why === undefined ? undefined : { list: id, words: why };

/** Moves a list one place, one at a time, and holds what became of the last try. */
export class MoveList {
	readonly #api: Api;
	readonly #lastDone: Pick<LastDone, 'forget' | 'ofMovedList' | 'sayOfMovedList'>;
	readonly #page: MoveListPage;

	#saving: string | undefined = $state();
	/** The last try, once the server answered. No state: nothing follows it. */
	#tried: Tried | undefined;
	/** What was said of it. */
	#said: Words | undefined;
	/** Whether the read after it has ended, so that a later one can only leave behind what was said. */
	#isSettled = false;

	/**
	 * @param api - The server that is asked to.
	 * @param lastDone - Says what became of a move, until the user goes on.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		lastDone: Pick<LastDone, 'forget' | 'ofMovedList' | 'sayOfMovedList'>,
		page: MoveListPage
	) {
		this.#api = api;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** The id of the list that is being moved, if one is. */
	get saving(): string | undefined {
		return this.#saving;
	}

	/**
	 * Move a list one place from where the user sees it, and say where it stands then. While one move
	 * is under way another does nothing, nor does one past either end of the lists. The server is
	 * asked first who is logged in, as for a move of an entity.
	 *
	 * @param list - The list.
	 * @param by - One place up, or one down.
	 */
	async move(list: Pick<List, 'id' | 'name'>, by: -1 | 1): Promise<void> {
		const { content } = this.#page;
		if (!content) return;
		const place = this.#placeFor(list, by, content);
		if (place === undefined) return;
		const { campaign, user, lists, placesPosition } = content;
		this.#saving = list.id;
		this.#tried = undefined;
		this.#lastDone.forget();
		const answer =
			(await notTheirs(this.#api, user.id)) ??
			(await moveList(this.#api, campaign.id, list.id, {
				based_on: placesPosition ?? lists.position,
				place
			}));
		this.#saving = undefined;
		const problem = problemOf(answer);
		if (answer.ok && !problem) {
			const { data, position } = answer.value;
			this.#page.show(campaign.id, list.id, { place: data.place, position });
		}
		const after = this.#page.content?.lists ?? lists;
		await this.#end({ list, place, user: user.id, problem, lists: after });
	}

	/** The place that a list is to get, unless it cannot be moved there or nothing can be moved now. */
	#placeFor({ id }: Pick<List, 'id'>, by: -1 | 1, content: CampaignContent): number | undefined {
		if (this.#saving !== undefined || content.campaign.archived) return undefined;
		const from = placeOf(content, id);
		if (from === undefined) return undefined;
		const place = from + by;
		return place >= 1 && place <= content.lists.data.length ? place : undefined;
	}

	/**
	 * Take note that the campaign was read again: a try that seemed to fail turns out to have arrived,
	 * or what is said of the last one is no longer true.
	 */
	look(): void {
		const { content } = this.#page;
		if (!this.#isSettled || !this.#tried || !this.#isSaid) return;
		const { at, list } = this.#said ?? {};
		if (at === undefined || !content || list === undefined) this.#say(this.#tried);
		else if (at !== whereItIs(list, content)) this.#lastDone.sayOfMovedList(undefined);
	}

	/**
	 * Says what became of a try, and once more by what a read then finds, unless the user went on. That
	 * the lists were changed is said after that read alone, also to a user who went on: they have not
	 * been told before that their list was not moved. Only a next move, begun during that read, leaves
	 * it unsaid: what is said is of the last move.
	 */
	async #end(tried: Tried): Promise<void> {
		const { problem } = tried;
		this.#tried = tried;
		this.#isSettled = false;
		this.#said = undefined;
		// Where a list stands that someone else moved, only the read tells.
		const waitsForRead = problem !== undefined && isOfLists(problem);
		if (!waitsForRead) this.#say(tried);
		if (asksForRead(problem)) await this.#page.read();
		if (this.#tried !== tried) return;
		this.#isSettled = true;
		if (waitsForRead || this.#isSaid) this.#say(tried);
	}

	/** Whether what was said last of the try is still said: not once the user went on. */
	get #isSaid(): boolean {
		return this.#said !== undefined && this.#lastDone.ofMovedList === this.#said;
	}

	#say(tried: Tried): void {
		const { content } = this.#page;
		// Another user's page says nothing of it.
		this.#said = content?.user.id === tried.user ? wordsFor(tried, content) : undefined;
		this.#lastDone.sayOfMovedList(this.#said);
	}
}
