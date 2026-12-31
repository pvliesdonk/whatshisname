// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A member that is being added to a campaign and is not saved yet. It is kept apart from
// the sheet it is typed in, which goes from the page when it closes, and in the browser
// until the server has it (`kept-texts.svelte.ts`).

import {
	addMember,
	type AddMemberFailure,
	type Answer,
	type Api,
	type Member,
	type MemberToAdd,
	type Read
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';

/** Why a member is not saved: the save failed, or someone else than who typed it is logged in now. */
export type MemberProblem = AddMemberFailure | { reason: 'another-user' };

/** What a member needs to go on after the page is gone, without being added twice. */
export interface MemberAsTyped {
	readonly name: string;
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** Whether a save was tried and no answer said that it was done. */
	readonly tried?: boolean | undefined;
	/** Whether something was sent with this `requestId`, which may have arrived. */
	readonly sent?: boolean | undefined;
	/** The name of the member that an earlier try did add, with something else typed since, if one did. */
	readonly arrived?: string | undefined;
}

/** Keeps the member that one user typed over the end of the page (`kept-texts.svelte.ts`). */
export interface MemberKeeper {
	/** The id of the user who typed it. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it is empty. Gives whether that worked; `undefined` when empty. */
	keep: (typed: MemberAsTyped) => boolean | undefined;
	/** What another tab kept since it was last kept or read here, if anything. */
	news: () => MemberAsTyped | undefined;
	/** Keep nothing any more. */
	remove: () => void;
}

/** After these what is sent next is another request: for another member, or as another user. */
const ANOTHER_REQUEST: ReadonlySet<MemberProblem['reason']> = new Set<MemberProblem['reason']>([
	'saved-before',
	'saved-elsewhere',
	'another-user'
]);

/** What is typed of a member to add, and what became of saving it. */
export class UnsavedMember {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save failed; none before one, while one is under way and after one that did not. */
	problem: MemberProblem | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` with nothing typed or without a keeper. */
	kept: boolean | undefined = $state();

	#name = $state('');
	/**
	 * What the server recognises a repeat by, so that a second try after a lost answer adds
	 * nobody twice. It stays when the name is edited (docs/design/api.md, Adding: `request_id`).
	 */
	#requestId: string = crypto.randomUUID();
	/** Whether a save was tried and no answer said that it was done, also when it never left the page. */
	#tried = $state(false);
	/** Whether something was sent with this `request_id`, which may have arrived. */
	#sent = $state(false);
	#arrived: string | undefined = $state();
	readonly #keeper: MemberKeeper | undefined;

	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: MemberKeeper, typed?: MemberAsTyped) {
		this.#keeper = keeper;
		if (typed) this.take(typed);
	}

	/** The name, as it is typed. */
	get name(): string {
		return this.#name;
	}

	set name(name: string) {
		this.#name = name;
		this.#keep();
	}

	/** Whether nothing is typed, so that there is nothing to save: blanks are no name. */
	get isBlank(): boolean {
		return this.#name.trim() === '';
	}

	/** Whether a try arrived or may have, so that the member may be in the campaign already. */
	get mayHaveArrived(): boolean {
		return this.#sent || this.#arrived !== undefined;
	}

	/**
	 * Whether a save was tried and no answer said that it was done, also in an earlier
	 * page: it failed, or the page went before the answer came.
	 */
	get tried(): boolean {
		return this.#tried;
	}

	/**
	 * The name of the member that an earlier try did add, though its answer was lost and something
	 * else was typed since. That one is in the campaign, and a save adds what is typed as one more.
	 */
	get arrived(): string | undefined {
		return this.#arrived;
	}

	/** Whether a next try is the same request as one that failed, also one that never left the page. */
	get retries(): boolean {
		if (this.saving) return false;
		if (this.problem) return !ANOTHER_REQUEST.has(this.problem.reason);
		// Without a reason, as in a page loaded since, by what was tried.
		return this.#tried;
	}

	/** Go on from what was kept, by an earlier page or another tab. */
	take({ name, requestId, tried = false, sent = false, arrived }: MemberAsTyped): void {
		const isSame = requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next.
		if (!isSame) this.problem = undefined;
		this.#name = name;
		this.#requestId = requestId;
		// The other tab may not have heard yet that this one tried. Before anything was sent, what
		// is typed there was never tried.
		this.#sent = sent || (isSame && this.#sent);
		this.#tried = tried || (isSame && this.#tried && this.#sent);
		this.#arrived = arrived;
		this.kept = true;
	}

	/** Start afresh, as when another tab saved it or threw it away. */
	drop(): void {
		this.#name = '';
		this.#requestId = crypto.randomUUID();
		this.#tried = false;
		this.#sent = false;
		this.#arrived = undefined;
		this.kept = undefined;
		this.problem = undefined;
	}

	/** Throw away what is typed, as when the user cancels it. */
	discard(): void {
		this.#keeper?.remove();
		this.drop();
	}

	/**
	 * Save it. A failure is kept in `problem`, and what is typed stays, to be saved again. Once it
	 * is saved, nothing of it is left. While one save is under way, another does nothing. A name
	 * that is kept for a user goes only as theirs: another tab can have logged in as someone else,
	 * so the server is asked first. Nothing is sent either when another tab has made something else
	 * of it, which then shows here.
	 *
	 * @returns The member as the server has them now, or `undefined` when nothing was saved.
	 */
	async save(api: Api, campaign: string): Promise<Read<Member> | undefined> {
		if (this.saving) return undefined;
		this.saving = true;
		this.problem = undefined;
		const request = { request_id: this.#requestId, name: this.#name };
		const answer = await this.#send(api, campaign, request);
		// Another tab may have gone on meanwhile.
		this.#catchUp();
		this.saving = false;
		if (!answer) return undefined;
		if (answer.ok) this.#confirm(request, answer.value.data);
		else this.#fail(request, answer);
		return answer.ok ? answer.value : undefined;
	}

	/** Sends a request, unless it cannot go as the user's who typed it, or is not what is here any more. */
	async #send(
		api: Api,
		campaign: string,
		request: MemberToAdd
	): Promise<Answer<Read<Member>, MemberProblem> | undefined> {
		this.#catchUp();
		if (!this.#is(request)) return undefined;
		// Kept from here on, so that a page loaded before the answer says that it was not saved.
		this.#tried = true;
		this.#keep();
		const refused = this.#keeper && (await notTheirs(api, this.#keeper.user));
		if (refused) return refused;
		this.#catchUp();
		if (!this.#is(request)) return undefined;
		// Kept before it goes, so that a next try is known for the same request.
		this.#sent = true;
		this.#keep();
		return addMember(api, campaign, request);
	}

	/** Whether what is typed is still what a request adds. */
	#is({ request_id, name }: MemberToAdd): boolean {
		return request_id === this.#requestId && name === this.#name;
	}

	/** Leaves nothing of what was saved. What was typed since, as in another tab, stays. */
	#confirm(request: MemberToAdd, { name }: Member): void {
		if (this.#is(request)) this.discard();
		else if (request.request_id === this.#requestId) this.#goOnAfter(name);
	}

	#fail(request: MemberToAdd, problem: MemberProblem): void {
		// Another tab saved it or threw it away.
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		if (problem.reason === 'saved-before') this.#goOnAfter(problem.saved.name);
		else if (problem.reason === 'saved-elsewhere') this.#goOnAfter(undefined);
		// Another tab that had not heard of the try may have written over it.
		else this.#keep();
	}

	/** Has what is typed be another member than the one that the last request added, whose name this is. */
	#goOnAfter(arrived: string | undefined): void {
		this.#requestId = crypto.randomUUID();
		this.#tried = false;
		this.#sent = false;
		this.#arrived = arrived;
		this.#keep();
	}

	/** Takes what another tab wrote, before this one writes over it. */
	#catchUp(): void {
		// What the browser refused is newer than what it has.
		const news = this.kept === false ? undefined : this.#keeper?.news();
		if (news) this.take(news);
	}

	#keep(): void {
		// Of what is emptied nothing can still arrive when nothing of it was sent.
		if (this.isBlank && !this.#sent) {
			this.#tried = false;
			this.#arrived = undefined;
			this.problem = undefined;
		}
		this.kept = this.#keeper?.keep({
			name: this.#name,
			requestId: this.#requestId,
			tried: this.#tried || undefined,
			sent: this.#sent || undefined,
			arrived: this.#arrived
		});
	}
}
