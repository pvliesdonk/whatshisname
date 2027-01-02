// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A member that is being added to a campaign and is not saved yet, with the user who was chosen
// for them or the username that they are to wait for, if either was. It is kept apart from the
// sheet it is typed in, which goes from the page when it closes, and in the browser until the
// server has it (`kept-texts.svelte.ts`).

import {
	addMember,
	type AddMemberFailure,
	type AddedMember,
	type Answer,
	type Api,
	type Member,
	type MemberToAdd,
	type UserRefusal,
	type UserToLink
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import { isSameUsername } from '#lib/users-to-link.svelte.ts';

/** The user who was chosen for a member to add, with the names that tell a person who it is. */
export type ChosenUser = Readonly<Pick<UserToLink, 'id' | 'name' | 'preferred_username'>>;

/** The user of a member to add, or in their place the username that the member is to wait for. */
type Link =
	| {
			readonly user: ChosenUser;
			/** Whether the server gave this page the names of the user, so that they are not only what the browser kept. */
			readonly isKnown: boolean;
	  }
	| {
			readonly waitsFor: string;
			/** Whether the user of this page typed it here, or the page showed it to them. */
			readonly isSeen: boolean;
	  };

/** The server refused the user or the username of a member to add: which that was, since the sheet does not have it any more. */
type RefusedLink = UserRefusal & {
	readonly user: ChosenUser | undefined;
	readonly waitsFor: string | undefined;
};

/** A member who was added, by the answer of the server, and the username that they were to wait for. */
export interface SavedMember extends AddedMember {
	/** As it was sent. The member can be linked to a user in its place, who has it by now. */
	readonly waitedFor: string | undefined;
}

/** Why a member is not saved: the save failed, or someone else than who typed it is logged in now. */
export type MemberProblem =
	Exclude<AddMemberFailure, UserRefusal> | RefusedLink | { reason: 'another-user' };

/** What a member needs to go on after the page is gone, without being added twice. */
export interface MemberAsTyped {
	/** Blank only with a user or a username. */
	readonly name: string;
	/** The user to link them to, if one was chosen. */
	readonly user?: ChosenUser | undefined;
	/** The username that they are to wait for, if there is one, without spaces around it. Never beside a user. */
	readonly waitsFor?: string | undefined;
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

/** After these what is sent next is another request: for another member, without the user or the username, or as another user. */
const ANOTHER_REQUEST: ReadonlySet<MemberProblem['reason']> = new Set<MemberProblem['reason']>([
	'saved-before',
	'saved-elsewhere',
	'no-such-user',
	'user-has-a-member',
	'username-waited-for',
	'another-user'
]);

/** Whether the server refused the user of a member to add, or the username that they were to wait for. */
export function isOfUser<Problem extends { readonly reason: string }>(
	problem: Problem
): problem is Extract<Problem, UserRefusal> {
	return ['no-such-user', 'user-has-a-member', 'username-waited-for'].includes(problem.reason);
}

/** Only what is kept of a user: not which member they have, which the server gives too. */
const chosen = ({ id, name, preferred_username }: ChosenUser): ChosenUser => ({
	id,
	name,
	preferred_username
});

/** What was kept of the user or the username, which nobody has seen in this page yet. */
function linkAsKept({ user, waitsFor }: MemberAsTyped): Link | undefined {
	if (user) return { user: chosen(user), isKnown: false };
	return waitsFor === undefined ? undefined : { waitsFor, isSeen: false };
}

/** What is typed of a member to add, who was chosen for them or which username they are to wait for, and what became of saving it. */
export class UnsavedMember {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save failed; none before one, while one is under way and after one that did not. */
	problem: MemberProblem | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` with nothing to keep or without a keeper. */
	kept: boolean | undefined = $state();

	#name = $state('');
	/** One of the two or neither, so that a member never has both. */
	#link: Link | undefined = $state.raw();
	/**
	 * What the server recognises a repeat by, so that a second try after a lost answer adds
	 * nobody twice. It stays when the name, the user or the username changes (docs/design/api.md, Adding: `request_id`).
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
		return this.#link && 'user' in this.#link ? this.#link.user : undefined;
	}

	/**
	 * Choose a user as the server gave them to this page, or nobody, which leaves no username to wait
	 * for either. Why what was there before was refused is over then.
	 */
	set user(user: ChosenUser | undefined) {
		this.#choose(user && { user: chosen(user), isKnown: true });
	}

	/** The username that they are to wait for, if there is one, exactly as it is sent. */
	get waitsFor(): string | undefined {
		return this.#link && 'waitsFor' in this.#link ? this.#link.waitsFor : undefined;
	}

	/**
	 * Have them wait for a username, in the place of a user or of another username. Why what was there
	 * before was refused is over then.
	 *
	 * @param username - The username, as the user of this page saw it where they chose to. The
	 *     spaces around it are left out, and a blank one changes nothing.
	 */
	waitFor(username: string): void {
		const waitsFor = username.trim();
		if (waitsFor) this.#choose({ waitsFor, isSeen: true });
	}

	#choose(link: Link | undefined): void {
		this.#link = link;
		if (this.problem && isOfUser(this.problem)) this.problem = undefined;
		this.#keep();
	}

	/**
	 * Whether the server gave this page the names of the user who was chosen. Those that the
	 * browser kept can be another's than whose `id` it is: whoever can write there can choose
	 * both (docs/design/threat-model.md, T26).
	 */
	get isUserKnown(): boolean {
		return this.#link !== undefined && 'user' in this.#link && this.#link.isKnown;
	}

	/**
	 * Whether the user of this page saw the username. One that the browser kept or another tab chose
	 * is not seen before this page has shown it: whoever can write there can put their own there, and
	 * is let in by it at their first login (docs/design/threat-model.md, T26 and T29).
	 */
	get isUsernameSeen(): boolean {
		return this.#link !== undefined && 'waitsFor' in this.#link && this.#link.isSeen;
	}

	/**
	 * Take note that this page showed the username that they are to wait for, for long enough to be read.
	 *
	 * @param username - What was shown: when it is another by now, that one is not seen.
	 */
	see(username: string): void {
		if (this.waitsFor === username) this.#link = { waitsFor: username, isSeen: true };
	}

	/** Have the user who was chosen go by the names that the server gives, if they are among these users. */
	recognise(users: readonly ChosenUser[]): void {
		const known = users.find(({ id }) => id === this.user?.id);
		if (known) this.#link = { user: chosen(known), isKnown: true };
	}

	/** Whether there is nothing to keep: no name, for which blanks do not count, no user and no username. */
	get isBlank(): boolean {
		return !this.hasName && this.#link === undefined;
	}

	/** Whether a name is typed. Blanks are none. */
	get hasName(): boolean {
		return this.#name.trim() !== '';
	}

	/** Whether it can be sent: with a name, and with no user whose names are only what the browser kept and no username that was not seen here. */
	get isReady(): boolean {
		return this.hasName && this.#isLinkSure;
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
	take(kept: MemberAsTyped): void {
		const { name, requestId, tried = false, sent = false, arrived } = kept;
		const isSame = requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next, nor of one with another
		// user or username, or without the one before.
		if (!isSame || !this.#isChosen(kept)) this.problem = undefined;
		this.#name = name;
		this.#takeLink(kept);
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

	/** Takes the user or the username that was kept. One that this page knows or has shown stays so, with the names that the server gave. */
	#takeLink(kept: MemberAsTyped): void {
		if (this.#isChosen(kept) && this.#isLinkSure) return;
		this.#link = linkAsKept(kept);
	}

	/** Whether the user of this page can know who gets in by the user or the username, also since it is neither. */
	get #isLinkSure(): boolean {
		return this.#link === undefined || this.isUserKnown || this.isUsernameSeen;
	}

	/** Whether it is this user who is chosen or this username that is waited for, to the letter, or neither for neither. */
	#isChosen({ user, waitsFor }: Pick<MemberAsTyped, 'user' | 'waitsFor'>): boolean {
		return user?.id === this.user?.id && waitsFor === this.waitsFor;
	}

	/** Start afresh, as when another tab saved it or threw it away. */
	drop(): void {
		this.#name = '';
		this.#link = undefined;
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
	 * user or the username, that is gone, and the name stays.
	 *
	 * @returns The member as the server has them now, or `undefined` when nothing was saved. One who
	 *     was to wait can be linked already.
	 */
	async save(api: Api, campaign: string): Promise<SavedMember | undefined> {
		if (this.saving || !this.isReady) return undefined;
		this.saving = true;
		this.problem = undefined;
		const { user, waitsFor } = this;
		const request = {
			request_id: this.#requestId,
			name: this.#name,
			// Left out for nobody: the server refuses null.
			...(user && { user_id: user.id }),
			...(waitsFor !== undefined && { waits_for: waitsFor })
		};
		const answer = await this.#send(api, campaign, request);
		// Another tab may have gone on meanwhile.
		this.#catchUp();
		this.saving = false;
		if (!answer) return undefined;
		if (answer.ok) this.#confirm(request, answer.value.data);
		else this.#fail(request, isOfUser(answer) ? { ...answer, user, waitsFor } : answer);
		return answer.ok ? { ...answer.value, waitedFor: waitsFor } : undefined;
	}

	/** Sends a request, unless it cannot go as the user's who typed it, or is not what is here any more. */
	async #send(
		api: Api,
		campaign: string,
		request: MemberToAdd
	): Promise<Answer<AddedMember, AddMemberFailure | { reason: 'another-user' }> | undefined> {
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
	#is({ request_id, name, user_id, waits_for }: MemberToAdd): boolean {
		return (
			request_id === this.#requestId &&
			name === this.#name &&
			user_id === this.user?.id &&
			waits_for === this.waitsFor
		);
	}

	/** Leaves nothing of what was saved. What was typed since, as in another tab, stays. */
	#confirm(request: MemberToAdd, added: Member): void {
		if (this.#is(request)) this.discard();
		else if (request.request_id === this.#requestId) this.#goOnAfter(added, request.waits_for);
	}

	#fail(request: MemberToAdd, problem: MemberProblem): void {
		// Another tab saved it or threw it away.
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		if (problem.reason === 'saved-before') this.#goOnAfter(problem.saved);
		else if (problem.reason === 'saved-elsewhere') this.#goOnAfter(undefined);
		else if (isOfUser(problem)) this.#goOnWithout(problem);
		else {
			// Another tab that had not heard of the try may have written over it. While nothing was
			// sent, what it wrote was never tried.
			if (this.#sent) this.#tried = true;
			this.#keep();
		}
	}

	/**
	 * Has nobody be chosen or waited for any more once the server refused this user or username,
	 * unless another tab chose something else meanwhile. What is left was never tried. The `request_id` stays: an earlier try
	 * may still arrive.
	 */
	#goOnWithout(refused: RefusedLink): void {
		if (this.#isChosen(refused)) this.#link = undefined;
		this.#tried = false;
		this.#keep();
	}

	/**
	 * Has what is typed be another member than the one that the last request added, if it is known
	 * who that is. The user whom that one has cannot be linked to a second, and no second can wait
	 * for the same username.
	 *
	 * @param added - The member, unless it is not known who it is.
	 * @param sentFor - The username that the member was sent with, if it is known that there was one:
	 *     whoever has it by now can be linked in its place.
	 */
	#goOnAfter(added: Member | undefined, sentFor?: string): void {
		if (added && this.#isTakenBy(added, sentFor)) this.#link = undefined;
		this.#requestId = crypto.randomUUID();
		this.#tried = false;
		this.#sent = false;
		this.#arrived = added?.name;
		this.#keep();
	}

	/** Whether the user who is chosen, or the username that is waited for, went with this member. */
	#isTakenBy({ user_id, waits_for }: Member, sentFor: string | undefined): boolean {
		const { user, waitsFor } = this;
		if (waitsFor === undefined) return user?.id === user_id;
		return [waits_for, sentFor].some((each) => each && isSameUsername(each, waitsFor));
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
			user: this.user,
			waitsFor: this.waitsFor,
			requestId: this.#requestId,
			tried: this.#tried || undefined,
			sent: this.#sent || undefined,
			arrived: this.#arrived
		});
	}
}
