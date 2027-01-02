// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign that an admin is making and that is not saved yet: its name, and its first member with
// their user or the username that they are to wait for. It is kept apart from the sheet it is typed
// in, which goes from the page when it closes, and in the browser until the server has it
// (`kept-texts.svelte.ts`).

import {
	makeCampaign,
	type Answer,
	type Api,
	type Campaign,
	type CampaignToMake,
	type MakeCampaignFailure,
	type Read
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import { UnsavedMember, type ChosenUser, type MemberAsTyped } from '#lib/new-member.svelte.ts';

/** Why a campaign is not made: the save failed, with the user who is not there if it is for them, or someone else than who typed it is logged in now. */
export type CampaignProblem =
	| Exclude<MakeCampaignFailure, { reason: 'no-such-user' }>
	| { reason: 'no-such-user'; user: ChosenUser | undefined }
	| { reason: 'another-user' };

/** What a campaign needs to go on after the page is gone, without being made twice. */
export interface CampaignAsTyped {
	/** The campaign's name, which can be blank while something of its first member is there. */
	readonly name: string;
	readonly firstMember: Pick<MemberAsTyped, 'name' | 'user' | 'waitsFor'>;
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** Whether a save was tried and no answer said that it was done. */
	readonly tried?: boolean | undefined;
	/** Whether something was sent with this `requestId`, which may have arrived. */
	readonly sent?: boolean | undefined;
	/** The name of the campaign that an earlier try did make, with something else typed since, if one did; null when the server did not give it. */
	readonly arrived?: string | null | undefined;
}

/** Keeps the campaign that one user typed over the end of the page (`kept-texts.svelte.ts`). */
export interface CampaignKeeper {
	/** The id of the user who typed it. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it is empty. Gives whether that worked; `undefined` when empty. */
	keep: (typed: CampaignAsTyped) => boolean | undefined;
	/** What another tab kept since it was last kept or read here, if anything. */
	news: () => CampaignAsTyped | undefined;
	/** Keep nothing any more. */
	remove: () => void;
}

/** What is typed and chosen of the first member. They are sent and thrown away with the campaign alone. */
export type FirstMember = Pick<UnsavedMember, 'name' | 'user' | 'waitFor' | 'see' | 'recognise'> &
	Readonly<
		Pick<UnsavedMember, 'waitsFor' | 'isUserKnown' | 'isUsernameSeen' | 'hasName' | 'saving'>
	>;

/** After these what is sent next is another request: for another campaign, without the user, or as another user. */
const ANOTHER_REQUEST: ReadonlySet<CampaignProblem['reason']> = new Set<CampaignProblem['reason']>([
	'saved-before',
	'no-such-user',
	'another-user'
]);

/** What is typed of a campaign to make, and what became of saving it. */
export class UnsavedCampaign {
	/** Why the last save failed; none before one, while one is under way and after one that did not. That the user is not there is over as soon as someone else is chosen. */
	problem: CampaignProblem | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` with nothing to keep or without a keeper. */
	kept: boolean | undefined = $state();

	#name = $state('');
	/** Never saved by itself: it has what is typed of a member, and who may be sent as their user. */
	readonly #member: UnsavedMember;
	/**
	 * What the server recognises a repeat by, so that a second try after a lost answer makes no
	 * campaign twice. It stays when anything typed changes (docs/design/api.md, Adding: `request_id`).
	 */
	#requestId: string = crypto.randomUUID();
	/** Whether a save was tried and no answer said that it was done, also when it never left the page. */
	#tried = $state(false);
	/** Whether something was sent with this `request_id`, which may have arrived. */
	#sent = $state(false);
	#arrived: string | null | undefined = $state();
	readonly #keeper: CampaignKeeper | undefined;

	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: CampaignKeeper, typed?: CampaignAsTyped) {
		this.#keeper = keeper;
		// Each change of the member is kept with the campaign, and is news and removed with it.
		this.#member = new UnsavedMember({
			user: keeper?.user ?? '',
			keep: () => {
				this.#endRefusalOfUser();
				this.#keep();
				return this.kept;
			},
			news: () => undefined,
			remove: () => undefined
		});
		if (typed) this.take(typed);
	}

	/** The campaign's name, as it is typed. */
	get name(): string {
		return this.#name;
	}

	set name(name: string) {
		this.#name = name;
		this.#keep();
	}

	/** The first member: their name, and their user or the username that they are to wait for. */
	get firstMember(): FirstMember {
		return this.#member;
	}

	/** Whether a save is under way. */
	get saving(): boolean {
		return this.#member.saving;
	}

	/** Whether there is nothing to keep: no name, for which blanks do not count, and nothing of the first member. */
	get isBlank(): boolean {
		return !this.#hasName && this.#member.isBlank;
	}

	/**
	 * Whether it can be sent: with the campaign's name, the member's, and their user or username, when
	 * the user of this page can know who gets in by that (`UnsavedMember.isReady`).
	 */
	get isReady(): boolean {
		return this.#hasName && this.#hasLink && this.#member.isReady;
	}

	/** Whether a try arrived or may have, so that the campaign may be there already. */
	get mayHaveArrived(): boolean {
		return this.#sent || this.#arrived !== undefined;
	}

	/**
	 * Whether a save was tried and no answer said that it was done, also in an earlier page: it
	 * failed, or the page went before the answer came. Not once the server refused the user.
	 */
	get tried(): boolean {
		return this.#tried;
	}

	/**
	 * The name of the campaign that an earlier try did make, though its answer was lost and something
	 * else was typed or chosen since, or null for one whose name is not given to an admin who is not
	 * part of it. That one is there, and a save makes what is typed as one more.
	 */
	get arrived(): string | null | undefined {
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
	take({
		name,
		firstMember,
		requestId,
		tried = false,
		sent = false,
		arrived
	}: CampaignAsTyped): void {
		const isSame = requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next, nor of one with another
		// user or username, or without the one before.
		if (!isSame || !this.#isLinkedTo(firstMember)) this.problem = undefined;
		this.#name = name;
		this.#member.take({ ...firstMember, requestId });
		this.#requestId = requestId;
		this.#tried = tried || (isSame && this.#hasUnheardTry(sent));
		this.#sent = sent || (isSame && this.#sent);
		this.#arrived = arrived;
		this.kept = true;
	}

	/** Start afresh, as when another tab saved it or threw it away. */
	drop(): void {
		this.#name = '';
		this.#member.drop();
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
	 * Save it. A failure is kept in `problem`, and what is typed stays, to be saved again. Once it is
	 * saved, nothing of it is left. While one save is under way, another does nothing, nor does one
	 * before it can be sent (`isReady`). What is kept for a user goes only as theirs: another tab can
	 * have logged in as someone else, so the server is asked first. Nothing is sent either when
	 * another tab has made something else of it, which then shows here. Once the server says that the
	 * user is not there, they are gone, and the rest stays.
	 *
	 * @returns The campaign as it was made, or `undefined` when nothing was saved.
	 */
	async save(api: Api): Promise<Read<Campaign> | undefined> {
		if (this.saving || !this.isReady) return undefined;
		this.#member.saving = true;
		this.problem = undefined;
		const { user } = this.#member;
		const request = this.#request;
		const answer = await this.#send(api, request);
		// Another tab may have gone on meanwhile.
		this.#catchUp();
		this.#member.saving = false;
		if (!answer) return undefined;
		if (answer.ok) this.#confirm(request, answer.value.data);
		else this.#fail(request, answer.reason === 'no-such-user' ? { ...answer, user } : answer);
		return answer.ok ? answer.value : undefined;
	}

	get #hasName(): boolean {
		return this.#name.trim() !== '';
	}

	get #hasLink(): boolean {
		return (this.#member.user ?? this.#member.waitsFor) !== undefined;
	}

	/** Whether the first member has this user or waits for this username, or has neither for neither. */
	#isLinkedTo({ user, waitsFor }: CampaignAsTyped['firstMember']): boolean {
		return user?.id === this.#member.user?.id && waitsFor === this.#member.waitsFor;
	}

	/** What is typed and chosen now, as a request. */
	get #request(): CampaignToMake {
		const { name, user, waitsFor } = this.#member;
		return {
			request_id: this.#requestId,
			name: this.#name,
			first_member: {
				name,
				...(user && { user_id: user.id }),
				...(waitsFor !== undefined && { waits_for: waitsFor })
			}
		};
	}

	/** Whether what is typed and chosen is still what a request makes. */
	#is(request: CampaignToMake): boolean {
		return JSON.stringify(request) === JSON.stringify(this.#request);
	}

	/** Sends a request, unless it cannot go as the user's who typed it, or is not what is here any more. */
	async #send(
		api: Api,
		request: CampaignToMake
	): Promise<Answer<Read<Campaign>, MakeCampaignFailure | { reason: 'another-user' }> | undefined> {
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
		return makeCampaign(api, request);
	}

	/** Leaves nothing of what was saved. What was typed since, as in another tab, stays. */
	#confirm(request: CampaignToMake, { name }: Campaign): void {
		if (this.#is(request)) this.discard();
		else if (request.request_id === this.#requestId) this.#goOnAfter(name);
	}

	#fail(request: CampaignToMake, problem: CampaignProblem): void {
		// Another tab saved it or threw it away.
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		if (problem.reason === 'saved-before') this.#goOnAfter(problem.saved?.name ?? null);
		else if (problem.reason === 'no-such-user') this.#goOnWithout(problem.user);
		else {
			// Another tab that had not heard of the try may have written over it. While nothing was
			// sent, what it wrote was never tried.
			if (this.#sent) this.#tried = true;
			this.#keep();
		}
	}

	/**
	 * Has nobody be chosen any more once this user turned out not to be there, unless another tab
	 * chose someone else meanwhile. What is left was never tried. The `request_id` stays: an earlier
	 * try may still arrive.
	 */
	#goOnWithout(user: ChosenUser | undefined): void {
		this.#tried = false;
		if (this.#member.user?.id === user?.id) this.#member.user = undefined;
		this.#keep();
	}

	/** Says no more that the user is not there, once the member has another or a username to wait for. */
	#endRefusalOfUser(): void {
		if (this.problem?.reason === 'no-such-user' && this.#hasLink) this.problem = undefined;
	}

	/** Has what is typed be another campaign than the one that the last request made, whose name this is. Its first member can have the same user. */
	#goOnAfter(arrived: string | null): void {
		this.#requestId = crypto.randomUUID();
		this.#tried = false;
		this.#sent = false;
		this.#arrived = arrived;
		this.#keep();
	}

	/**
	 * Whether this page tried something while the other tab knew of nothing that was sent, so that it
	 * had not heard of the try. Before anything was sent, what is typed there was never tried.
	 */
	#hasUnheardTry(knowsOfSent: boolean): boolean {
		return !knowsOfSent && this.#tried && this.#sent;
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
		const { name, user, waitsFor } = this.#member;
		this.kept = this.#keeper?.keep({
			name: this.#name,
			firstMember: { name, user, waitsFor },
			requestId: this.#requestId,
			tried: this.#tried || undefined,
			sent: this.#sent || undefined,
			arrived: this.#arrived
		});
	}
}
