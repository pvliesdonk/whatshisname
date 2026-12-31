// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A member that is being added to a campaign and is not saved yet, with the user who was chosen
// for them, if one was. It is kept apart from the sheet it is typed in, which goes from the page
// when it closes, and in the browser until the server has it (`kept-texts.svelte.ts`).

import {
	addMember,
	type AddMemberFailure,
	type Answer,
	type Api,
	type Member,
	type MemberToAdd,
	type Read,
	type UserRefusal,
	type UserToLink
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';

/** The user who was chosen for a member to add, with the names that tell a person who it is. */
export type ChosenUser = Readonly<Pick<UserToLink, 'id' | 'name' | 'preferred_username'>>;

/** The server refused the user of a member to add: who that was, since they are not chosen any more. */
type RefusedUser = UserRefusal & { readonly user: ChosenUser | undefined };

/** Why a member is not saved: the save failed, or someone else than who typed it is logged in now. */
export type MemberProblem =
	Exclude<AddMemberFailure, UserRefusal> | RefusedUser | { reason: 'another-user' };

/** What a member needs to go on after the page is gone, without being added twice. */
export interface MemberAsTyped {
	/** Blank only with a user. */
	readonly name: string;
	/** The user to link them to, if one was chosen. */
	readonly user?: ChosenUser | undefined;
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

/** After these what is sent next is another request: for another member, without the user, or as another user. */
const ANOTHER_REQUEST: ReadonlySet<MemberProblem['reason']> = new Set<MemberProblem['reason']>([
	'saved-before',
	'saved-elsewhere',
	'no-such-user',
	'user-has-a-member',
	'another-user'
]);

/** Whether the server refused the user of a member to add. */
export function isOfUser<Problem extends { readonly reason: string }>(
	problem: Problem
): problem is Extract<Problem, UserRefusal> {
	return ['no-such-user', 'user-has-a-member'].includes(problem.reason);
}

/** Only what is kept of a user: not which member they have, which the server gives too. */
const chosen = ({ id, name, preferred_username }: ChosenUser): ChosenUser => ({
	id,
	name,
	preferred_username
});

/** What is typed of a member to add and who was chosen for them, and what became of saving it. */
export class UnsavedMember {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save failed; none before one, while one is under way and after one that did not. */
	problem: MemberProblem | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` with nothing to keep or without a keeper. */
	kept: boolean | undefined = $state();

	#name = $state('');
	#user: ChosenUser | undefined = $state.raw();
	/** Whether the server gave this page the names of the user, so that they are not only what the browser kept. */
	#isUserKnown = $state(false);
	/**
	 * What the server recognises a repeat by, so that a second try after a lost answer adds
	 * nobody twice. It stays when the name or the user changes (docs/design/api.md, Adding: `request_id`).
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

	/** The user to link them to, if one was chosen. */
	get user(): ChosenUser | undefined {
		return this.#user;
	}

	/** Choose a user as the server gave them to this page, or nobody. Why the one before was refused is over then. */
	set user(user: ChosenUser | undefined) {
		this.#user = user && chosen(user);
		this.#isUserKnown = user !== undefined;
		if (this.problem && isOfUser(this.problem)) this.problem = undefined;
		this.#keep();
	}

	/**
	 * Whether the server gave this page the names of the user who was chosen. Those that the
	 * browser kept can be another's than whose `id` it is: whoever can write there can choose
	 * both (docs/design/threat-model.md, T26).
	 */
	get isUserKnown(): boolean {
		return this.#isUserKnown;
	}

	/** Have the user who was chosen go by the names that the server gives, if they are among these users. */
	recognise(users: readonly ChosenUser[]): void {
		const known = users.find(({ id }) => id === this.#user?.id);
		if (!known) return;
		this.#user = chosen(known);
		this.#isUserKnown = true;
	}

	/** Whether there is nothing to keep: no name, for which blanks do not count, and no user. */
	get isBlank(): boolean {
		return !this.hasName && this.#user === undefined;
	}

	/** Whether a name is typed. Blanks are none. */
	get hasName(): boolean {
		return this.#name.trim() !== '';
	}

	/** Whether it can be sent: with a name, and with no user whose names are only what the browser kept. */
	get isReady(): boolean {
		return this.hasName && (this.#user === undefined || this.#isUserKnown);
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
	 * else was typed or chosen since. That one is in the campaign, and a save adds what is typed as one more.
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
	take({ name, user, requestId, tried = false, sent = false, arrived }: MemberAsTyped): void {
		const isSame = requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next, nor of one with another
		// user or without the one before.
		if (!isSame || !this.#isChosen(user)) this.problem = undefined;
		this.#name = name;
		this.#takeUser(user);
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

	/** Whether it is this user who is chosen, or nobody for `undefined`. */
	#isChosen(user: ChosenUser | undefined): boolean {
		return user?.id === this.#user?.id;
	}

	/** Takes the user who was kept. One whom this page knows keeps the names that the server gave. */
	#takeUser(user: ChosenUser | undefined): void {
		if (this.#isUserKnown && this.#isChosen(user)) return;
		this.#user = user && chosen(user);
		this.#isUserKnown = false;
	}

	/** Start afresh, as when another tab saved it or threw it away. */
	drop(): void {
		this.#name = '';
		this.#takeUser(undefined);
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
	 * of it, which then shows here, nor before it can be (`isReady`). Once the server refuses the
	 * user, nobody is chosen any more, and the name stays.
	 *
	 * @returns The member as the server has them now, or `undefined` when nothing was saved.
	 */
	async save(api: Api, campaign: string): Promise<Read<Member> | undefined> {
		if (this.saving || !this.isReady) return undefined;
		this.saving = true;
		this.problem = undefined;
		const user = this.#user;
		const request = {
			request_id: this.#requestId,
			name: this.#name,
			// Left out for nobody: the server refuses null.
			...(user && { user_id: user.id })
		};
		const answer = await this.#send(api, campaign, request);
		// Another tab may have gone on meanwhile.
		this.#catchUp();
		this.saving = false;
		if (!answer) return undefined;
		if (answer.ok) this.#confirm(request, answer.value.data);
		else this.#fail(request, isOfUser(answer) ? { ...answer, user } : answer);
		return answer.ok ? answer.value : undefined;
	}

	/** Sends a request, unless it cannot go as the user's who typed it, or is not what is here any more. */
	async #send(
		api: Api,
		campaign: string,
		request: MemberToAdd
	): Promise<Answer<Read<Member>, AddMemberFailure | { reason: 'another-user' }> | undefined> {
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

	/** Whether what is typed and chosen is still what a request adds. */
	#is({ request_id, name, user_id }: MemberToAdd): boolean {
		return request_id === this.#requestId && name === this.#name && user_id === this.#user?.id;
	}

	/** Leaves nothing of what was saved. What was typed since, as in another tab, stays. */
	#confirm(request: MemberToAdd, added: Member): void {
		if (this.#is(request)) this.discard();
		else if (request.request_id === this.#requestId) this.#goOnAfter(added);
	}

	#fail(request: MemberToAdd, problem: MemberProblem): void {
		// Another tab saved it or threw it away.
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		if (problem.reason === 'saved-before') this.#goOnAfter(problem.saved);
		else if (problem.reason === 'saved-elsewhere') this.#goOnAfter(undefined);
		else if (isOfUser(problem)) this.#goOnWithout(problem.user);
		else {
			// Another tab that had not heard of the try may have written over it. While nothing was
			// sent, what it wrote was never tried.
			if (this.#sent) this.#tried = true;
			this.#keep();
		}
	}

	/**
	 * Has nobody be chosen any more once the server refused this user, unless another tab chose
	 * someone else meanwhile. What is left was never tried. The `request_id` stays: an earlier try
	 * may still arrive.
	 */
	#goOnWithout(refused: ChosenUser | undefined): void {
		if (this.#isChosen(refused)) this.#takeUser(undefined);
		this.#tried = false;
		this.#keep();
	}

	/**
	 * Has what is typed be another member than the one that the last request added, if it is known
	 * who that is. The user whom that one has cannot be linked to a second.
	 */
	#goOnAfter(added: Member | undefined): void {
		if (added && added.user_id === this.#user?.id) this.#takeUser(undefined);
		this.#requestId = crypto.randomUUID();
		this.#tried = false;
		this.#sent = false;
		this.#arrived = added?.name;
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
			user: this.#user,
			requestId: this.#requestId,
			tried: this.#tried || undefined,
			sent: this.#sent || undefined,
			arrived: this.#arrived
		});
	}
}
