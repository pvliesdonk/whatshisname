// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A list that is being added to a campaign and is not saved yet: its name, and whether it has a
// checkbox. It is kept apart from the sheet it is typed in, which goes from the page when it
// closes, and in the browser until the server has it (`kept-texts.svelte.ts`).

import {
	addList,
	type AddListFailure,
	type Answer,
	type Api,
	type List,
	type ListToAdd,
	type Read
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';

/** Why a list is not saved: the save failed, or someone else than who typed it is logged in now. */
export type ListProblem = AddListFailure | { reason: 'another-user' };

/** What a list needs to go on after the page is gone, without being added twice. */
export interface ListAsTyped {
	readonly name: string;
	readonly hasCheckbox: boolean;
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** Whether a save was tried and no answer said that it was done, or that another list has the name. */
	readonly tried?: boolean | undefined;
	/** Whether something was sent with this `requestId`, which may have arrived. */
	readonly sent?: boolean | undefined;
	/** The name of the list that an earlier try did add, with something else typed since, if one did. */
	readonly arrived?: string | undefined;
}

/** Keeps the list that one user typed over the end of the page (`kept-texts.svelte.ts`). */
export interface ListKeeper {
	/** The id of the user who typed it. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it is empty. Gives whether that worked; `undefined` when empty. */
	keep: (typed: ListAsTyped) => boolean | undefined;
	/** What another tab kept since it was last kept or read here, if anything. */
	news: () => ListAsTyped | undefined;
	/** Keep nothing any more. */
	remove: () => void;
}

/**
 * After these the next save is no repeat of one that may have arrived: it is for another list, as
 * another user, or of a name that the server refused, by which nothing arrived.
 */
const ANOTHER_REQUEST: ReadonlySet<ListProblem['reason']> = new Set<ListProblem['reason']>([
	'saved-before',
	'saved-elsewhere',
	'list-name-taken',
	'another-user'
]);

/**
 * A name in the form in which the server tells it from others, for which capitals and the spaces
 * around it make no difference. In capitals, small letters first, for ß. That makes ı and i one too,
 * which they are not to the server. It has the last word: this only says when its refusal of a name
 * is over, and which words go with an earlier try, and keeps nobody from saving.
 */
const comparable = (name: string) => name.trim().toLowerCase().toUpperCase();

/** Whether two names are one to the server, as far as can be told here. */
export const isSameName = (one: string, other: string): boolean =>
	comparable(one) === comparable(other);

/** What is typed of a list to add, and what became of saving it. */
export class UnsavedList {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/**
	 * Why the last save failed; none before one, while one is under way and after one that did not.
	 * That another list has the name is over as soon as another name is typed.
	 */
	problem: ListProblem | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` without a name or without a keeper. */
	kept: boolean | undefined = $state();

	#name = $state('');
	#hasCheckbox = $state(false);
	/**
	 * What the server recognises a repeat by, so that a second try after a lost answer adds no list
	 * twice. It stays when the name or the checkbox changes (docs/design/api.md, Adding: `request_id`).
	 */
	#requestId: string = crypto.randomUUID();
	/** Whether a save was tried and no answer said that it was done, or that another list has the name, also when it never left the page. */
	#tried = $state(false);
	/** Whether something was sent with this `request_id`, which may have arrived. */
	#sent = $state(false);
	#arrived: string | undefined = $state();
	readonly #keeper: ListKeeper | undefined;

	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: ListKeeper, typed?: ListAsTyped) {
		this.#keeper = keeper;
		if (typed) this.take(typed);
	}

	/** The name, as it is typed. */
	get name(): string {
		return this.#name;
	}

	set name(name: string) {
		this.#name = name;
		this.#endRefusalOfName();
		this.#keep();
	}

	/** Whether the entities of the list have a checkbox. None have until the user says so. */
	get hasCheckbox(): boolean {
		return this.#hasCheckbox;
	}

	set hasCheckbox(hasCheckbox: boolean) {
		this.#hasCheckbox = hasCheckbox;
		this.#keep();
	}

	/** Whether there is nothing to save or to keep: no name, for which blanks do not count, whatever the checkbox. */
	get isBlank(): boolean {
		return this.#name.trim() === '';
	}

	/** Whether a try arrived or may have, so that the list may be in the campaign already. */
	get mayHaveArrived(): boolean {
		return this.#sent || this.#arrived !== undefined;
	}

	/**
	 * Whether a save was tried and no answer said that it was done, also in an earlier page: it
	 * failed, or the page went before the answer came. Not once the server refused the name, since
	 * nothing of that try can still arrive.
	 */
	get tried(): boolean {
		return this.#tried;
	}

	/**
	 * The name of the list that an earlier try did add, though its answer was lost and the name or
	 * the checkbox changed since. That one is in the campaign, and a save adds what is typed as one
	 * more, which the server refuses while the name is the same.
	 */
	get arrived(): string | undefined {
		return this.#arrived;
	}

	/** Whether a next try repeats one that failed, also one that never left the page; not one whose name the server refused. */
	get retries(): boolean {
		if (this.saving) return false;
		if (this.problem) return !ANOTHER_REQUEST.has(this.problem.reason);
		// Without a reason, as in a page loaded since, by what was tried.
		return this.#tried;
	}

	/** Go on from what was kept, by an earlier page or another tab. */
	take({ name, hasCheckbox, requestId, tried = false, sent = false, arrived }: ListAsTyped): void {
		const isSame = requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next.
		if (!isSame) this.problem = undefined;
		this.#name = name;
		this.#endRefusalOfName();
		this.#hasCheckbox = hasCheckbox;
		this.#requestId = requestId;
		this.#tried = tried || (isSame && this.#hasUnheardTry(sent));
		this.#sent = sent || (isSame && this.#sent);
		this.#arrived = arrived;
		this.kept = true;
	}

	/**
	 * Whether this page tried something while the other tab knew of nothing that was sent, so that it
	 * had not heard of the try. Before anything was sent, what is typed there was never tried.
	 */
	#hasUnheardTry(knowsOfSent: boolean): boolean {
		return !knowsOfSent && this.#tried && this.#sent;
	}

	/** Start afresh, as when another tab saved it or threw it away. */
	drop(): void {
		this.#name = '';
		this.#hasCheckbox = false;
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
	 * is saved, nothing of it is left. While one save is under way, another does nothing, nor does
	 * one without a name. A list that is kept for a user goes only as theirs: another tab can have
	 * logged in as someone else, so the server is asked first. Nothing is sent either when another
	 * tab has made something else of it, which then shows here.
	 *
	 * @returns The list as the server has it now, or `undefined` when nothing was saved.
	 */
	async save(api: Api, campaign: string): Promise<Read<List> | undefined> {
		if (this.saving || this.isBlank) return undefined;
		this.saving = true;
		this.problem = undefined;
		const request = {
			request_id: this.#requestId,
			name: this.#name,
			has_checkbox: this.#hasCheckbox
		};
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
		request: ListToAdd
	): Promise<Answer<Read<List>, ListProblem> | undefined> {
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
		return addList(api, campaign, request);
	}

	/** Whether what is typed is still what a request adds. */
	#is({ request_id, name, has_checkbox }: ListToAdd): boolean {
		return (
			request_id === this.#requestId && name === this.#name && has_checkbox === this.#hasCheckbox
		);
	}

	/** Leaves nothing of what was saved. What was typed since, as in another tab, stays. */
	#confirm(request: ListToAdd, { name }: List): void {
		if (this.#is(request)) this.discard();
		else if (request.request_id === this.#requestId) this.#goOnAfter(name);
	}

	#fail(request: ListToAdd, problem: ListProblem): void {
		// Another tab saved it or threw it away.
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		if (problem.reason === 'saved-before') this.#goOnAfter(problem.saved.name);
		else if (problem.reason === 'saved-elsewhere') this.#goOnAfter(undefined);
		else if (problem.reason === 'list-name-taken') this.#goOnUnderAnotherName();
		else {
			// Another tab that had not heard of the try may have written over it. While nothing was
			// sent, what it wrote was never tried.
			if (this.#sent) this.#tried = true;
			this.#keep();
		}
	}

	/**
	 * Has what is typed count as never tried once the server refused its name. The `request_id`
	 * stays: an earlier try, by another name, may still arrive.
	 */
	#goOnUnderAnotherName(): void {
		this.#tried = false;
		// Another tab may have typed another name meanwhile.
		this.#endRefusalOfName();
		this.#keep();
	}

	/** Says no more that another list has the name, once what is typed is not that name. */
	#endRefusalOfName(): void {
		const { problem } = this;
		if (problem?.reason !== 'list-name-taken') return;
		if (!isSameName(problem.list.name, this.#name)) this.problem = undefined;
	}

	/** Has what is typed be another list than the one that the last request added, whose name this is. */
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
			hasCheckbox: this.#hasCheckbox,
			requestId: this.#requestId,
			tried: this.#tried || undefined,
			sent: this.#sent || undefined,
			arrived: this.#arrived
		});
	}
}
