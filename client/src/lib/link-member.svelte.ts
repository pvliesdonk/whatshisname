// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Linking a user to a member who has none, unlinking the one a member has, having a member wait for a
// username that no user has yet, and taking that username away, on the roster: whether a try is
// under way, why the last one failed, what the last one did, and what the roster shows until it is
// read again. Whom to choose from is users-to-link.svelte.ts's.

import {
	linkMember,
	stopWaiting,
	unlinkMember,
	waitForUsername,
	type Api,
	type LinkedTo,
	type LinkMemberFailure,
	type Member,
	type Read,
	type UserToLink
} from '#lib/api/client.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownNameOf } from '#lib/users-to-link.svelte.ts';

/** What the roster's screen knows and does for it. */
export interface LinkMemberPage {
	/** The campaign as it was last read: always the same one, for the same user, and none once the screen is gone. */
	readonly content: RosterContent | undefined;
	/** The campaign's members as the roster shows them, but for what is known here of whom they are linked to. */
	readonly members: readonly Member[];
	/** Reads the campaign and the users to link again, and settles once both reads have ended. */
	readonly read: () => Promise<void>;
	/** Takes note, before the server is asked, that the user asks to leave the campaign by unlinking themselves. */
	readonly startLeaving: () => void;
	/**
	 * Has the page let go of the campaign, once the user is no part of it any more. It goes on
	 * elsewhere, or, where the roster stays, with what it is given: that shows, says and reads what
	 * follows for anyone else.
	 */
	readonly leave: (goOn: () => Promise<void>) => Promise<void>;
}

/** What a try is to make of whom a member is linked to or waits for. */
type Change =
	| { readonly to: 'link'; readonly user: UserToLink }
	| { readonly to: 'unlink' }
	| { readonly to: 'wait'; readonly username: string }
	| { readonly to: 'stop-waiting' };

/** A change that a user asked for. */
interface Wish {
	/** The member as the user saw them. */
	readonly member: Member;
	readonly change: Change;
}

/** A try that was done, and what the member's link was after it: not always what was asked, since a user can have the username by then. */
interface Done {
	readonly wish: Wish;
	readonly now: LinkedTo;
}

/** Why a try did not do it, as far as is known. */
type Problem = LinkMemberFailure | { readonly reason: 'another-user' };

/** A try that did not do it. */
interface Failed {
	readonly wish: Wish;
	readonly problem: Problem;
	/** The members as they were read last by then: only a later read says whether it is over. */
	readonly after: Read<readonly Member[]> | undefined;
}

/** What the server said since the last read of whom a member is linked to and waits for. */
interface KnownLink {
	readonly member: string;
	readonly now: LinkedTo;
	/** Up to which change that is true: what a next try for this member starts from. */
	readonly position: string;
	/** The members as they were read last by then: once they are read again, that says it. */
	readonly after: Read<readonly Member[]>;
}

/** Whether a member can be linked: they have no user, and wait for none, whose name a link would take away. */
export function canBeLinked({ user_id, waits_for }: LinkedTo): boolean {
	return user_id === null && waits_for === null;
}

/** A username in the form in which the server tells it from others: capitals and the spaces around it make no difference. In capitals, small letters first, for ß. */
const comparable = (username: string) => username.trim().toLowerCase().toUpperCase();

/** Whether two usernames are one to the server. */
export function isSameUsername(one: string, other: string): boolean {
	return comparable(one) === comparable(other);
}

/** Whether a member's link is what a try was to make of it. */
function isDone({ change }: Wish, now: LinkedTo): boolean {
	switch (change.to) {
		case 'link':
			return now.user_id === change.user.id;
		case 'unlink':
			return now.user_id === null;
		case 'wait':
			return now.waits_for !== null && isSameUsername(now.waits_for, change.username);
		case 'stop-waiting':
			return now.waits_for === null;
	}
}

/** Whether a member's link is still what the try started from. */
function isAsBefore({ member, change }: Wish, now: LinkedTo): boolean {
	switch (change.to) {
		case 'link':
		case 'wait':
			return canBeLinked(now);
		case 'unlink':
			return now.user_id === member.user_id;
		case 'stop-waiting':
			return now.waits_for === member.waits_for;
	}
}

/** Whether it takes the user out of the campaign: it unlinks themselves. */
const isLeaving = ({ member, change }: Wish, { id }: RosterContent['user']) =>
	change.to === 'unlink' && member.user_id === id;

/** Whether a problem is over once the campaign could be read: the login is this user's, and the campaign shows whether it is archived. */
function endsWithRead({ reason }: Problem): boolean {
	return ['another-user', 'login-ended', 'campaign-archived'].includes(reason);
}

/** Whether a read has to tell what is so now: the try may have arrived, or the page is behind. */
function asksForRead(problem: Problem): boolean {
	return problem.reason === 'status' ? problem.status >= 500 : !endsWithRead(problem);
}

/** The words for a member who has a user by now whom the one who asked has not seen: another one, unless they were waited for. */
function wordsForLinked({ member: { name }, change }: Wish): string {
	return change.to === 'wait' || change.to === 'stop-waiting'
		? m.member_linked_by_now({ name })
		: m.member_linked_meanwhile({ name });
}

/**
 * The words for a member whom someone else linked, or had wait, since the user saw whom they were
 * linked to or waited for. One whose link is the same now had another meanwhile, unless the server
 * could not tell what happened since (docs/design/errors.md, changed-since).
 */
function wordsForMeanwhile(wish: Wish, now: LinkedTo): string {
	const {
		member: { name },
		change
	} = wish;
	if (change.to === 'unlink' && isAsBefore(wish, now)) return m.member_maybe_relinked({ name });
	if (now.user_id !== null) return wordsForLinked(wish);
	if (now.waits_for === null) return m.member_maybe_linked_meanwhile({ name });
	return change.to === 'stop-waiting'
		? m.member_username_changed({ name, username: now.waits_for })
		: m.member_waits_meanwhile({ name });
}

/** The words for what a try did, about a member by the name they have now. */
function wordsForDone({ wish: { member, change }, now }: Done, name: string): string {
	switch (change.to) {
		case 'link':
			return m.member_linked({ name, user: shownNameOf(change.user) });
		case 'unlink':
			return m.member_unlinked({ name });
		case 'wait':
			return now.waits_for === null
				? m.member_linked_at_once({ name, username: change.username })
				: m.member_waits({ name, username: now.waits_for });
		case 'stop-waiting':
			return now.user_id === null
				? m.member_waits_no_more({ name, username: member.waits_for ?? '' })
				: m.member_linked_by_now({ name });
	}
}

/** The words for a user who has a member in the campaign. */
export function wordsForTaken(
	user: Pick<UserToLink, 'name' | 'preferred_username'>,
	{ name, archived }: Member
): string {
	const named = { user: shownNameOf(user), name };
	return archived ? m.member_user_taken_archived(named) : m.member_user_taken(named);
}

/** The words for a username that another member of the campaign waits for. */
export function wordsForWaitedFor({ name, waits_for, archived }: Member): string {
	const named = { name, username: waits_for ?? '' };
	return archived ? m.member_username_taken_archived(named) : m.member_username_taken(named);
}

/** The words for whoever has a member in the campaign: the user who was chosen, or who has the username by now. */
function wordsForTakenBy(change: Change, member: Member): string | undefined {
	switch (change.to) {
		case 'link':
			return wordsForTaken(change.user, member);
		case 'wait':
			return wordsForTaken({ name: null, preferred_username: change.username }, member);
		default:
			return undefined;
	}
}

/** The words for a problem: only the reason, since without an answer nobody knows whether it was done. */
function wordsFor(wish: Wish, problem: Problem): string | undefined {
	switch (problem.reason) {
		case 'no-such-member':
			return m.not_saved_no_member();
		case 'no-such-user':
			return m.not_saved_no_user();
		case 'user-has-a-member':
			return wordsForTakenBy(wish.change, problem.member);
		case 'username-waited-for':
			return wordsForWaitedFor(problem.member);
		case 'member-is-linked':
			return wordsForLinked(wish);
		case 'changed-since':
			return wordsForMeanwhile(wish, problem.now);
		default:
			return whyRefused(problem);
	}
}

/**
 * Links a user to a member or unlinks one, has a member wait for a username or takes that away, one at
 * a time, and holds what became of the last try.
 */
export class LinkMember {
	readonly #api: Api;
	readonly #page: LinkMemberPage;

	#underWay: Wish | undefined = $state.raw();
	#failed: Failed | undefined = $state.raw();
	/** The last try, once it was done. */
	#done: Done | undefined = $state.raw();
	#known: readonly KnownLink[] = $state.raw([]);

	/**
	 * @param api - The server that is asked to.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(api: Api, page: LinkMemberPage) {
		this.#api = api;
		this.#page = page;
	}

	/** The id of the member whom a try is under way for, if one is. */
	get saving(): string | undefined {
		return this.#underWay?.member.id;
	}

	/** The members as the roster shows them, with whom each is linked to or waits for by what the server said since they were read. */
	get members(): readonly Member[] {
		return this.#page.members.map((each) => {
			const now = this.#knownOf(each.id)?.now;
			return now ? { ...each, ...now } : each;
		});
	}

	/** Why the last try failed, if it was for this member and it did. */
	whyNot(member: string): string | undefined {
		if (this.#failed?.wish.member.id !== member) return undefined;
		return wordsFor(this.#failed.wish, this.#failed.problem);
	}

	/** What the last try did, if that was for this member and whom they are linked to or wait for is still as it was then. */
	said(member: string): string | undefined {
		const done = this.#done;
		const now = this.#find(member);
		if (done?.wish.member.id !== member || !now) return undefined;
		const isStill = now.user_id === done.now.user_id && now.waits_for === done.now.waits_for;
		return isStill ? wordsForDone(done, now.name) : undefined;
	}

	/** Stop saying what became of the last try, as the user goes on. */
	forget(): void {
		this.#failed = undefined;
		this.#done = undefined;
	}

	/**
	 * Link a user to a member, as the user who asks saw both. While one try is under way another does
	 * nothing, nor does one that could not be done by what is known already: for a member who is
	 * linked or waits, or for a user who has a member here. The server is asked first who is logged
	 * in, as for archiving a member. Nothing is sent again by itself.
	 *
	 * @param id - The member's id.
	 * @param user - Whom to link, as the users to link have them.
	 */
	async send(id: string, user: UserToLink): Promise<void> {
		const member = this.#find(id);
		if (member && canBeLinked(member) && !user.member)
			await this.#try({ member, change: { to: 'link', user } });
	}

	/**
	 * Unlink the user of a member, as `send` links one. It does nothing either once the member is
	 * known to be linked to someone else than the user who asks saw. Users who unlink themselves leave
	 * the campaign, and the page tells whether the rest follows here.
	 *
	 * @param id - The member's id.
	 * @param user - The id of the user whom the user who asks saw that they have.
	 */
	async unlink(id: string, user: string): Promise<void> {
		const member = this.#find(id);
		if (member?.user_id === user) await this.#try({ member, change: { to: 'unlink' } });
	}

	/**
	 * Have a member wait for a username that no user has, as `send` links one: not a member who is
	 * linked or waits already. When a user has it by then, the server links them at once, and that is
	 * what is said of it.
	 *
	 * @param id - The member's id.
	 * @param username - The username, as the user who asks saw it. The spaces around it are left out, and a blank one is not sent.
	 */
	async wait(id: string, username: string): Promise<void> {
		const member = this.#find(id);
		const change = { to: 'wait', username: username.trim() } as const;
		if (member && canBeLinked(member) && change.username) await this.#try({ member, change });
	}

	/**
	 * Take away the username that a member waits for, unless they are known to wait for another than
	 * the user who asks saw, or for none. One who was linked to a user meanwhile stays linked, and
	 * that is what is said of it.
	 *
	 * @param id - The member's id.
	 * @param username - The username that the user who asks saw.
	 */
	async stopWaiting(id: string, username: string): Promise<void> {
		const member = this.#find(id);
		if (member?.waits_for === username) await this.#try({ member, change: { to: 'stop-waiting' } });
	}

	async #try(wish: Wish): Promise<void> {
		const { content } = this.#page;
		if (this.#underWay || !content) return;
		const { id } = wish.member;
		const position = this.#knownOf(id)?.position ?? content.members.position;
		const leaves = isLeaving(wish, content.user);
		if (leaves) this.#page.startLeaving();
		this.#underWay = wish;
		this.forget();
		const answer =
			(await notTheirs(this.#api, content.user.id)) ??
			(await this.#ask(wish, content.campaign.id, position));
		this.#underWay = undefined;
		if (!answer.ok) {
			await this.#learnFrom(wish, answer);
			return;
		}
		const goOn = () => this.#succeed(wish, answer.value);
		await (leaves ? this.#page.leave(goOn) : goOn());
	}

	/** Shows and says what the server did, and has the campaign and the users read again. */
	async #succeed(wish: Wish, { position, data }: Read<Member>): Promise<void> {
		this.#learn(wish.member.id, data, position);
		this.#done = { wish, now: data };
		await this.#page.read();
	}

	/** Asks the server, from this position on. */
	#ask({ member: { id }, change }: Wish, campaign: string, based_on: string) {
		switch (change.to) {
			case 'link':
				return linkMember(this.#api, campaign, id, { based_on, user_id: change.user.id });
			case 'unlink':
				return unlinkMember(this.#api, campaign, id, based_on);
			case 'wait':
				return waitForUsername(this.#api, campaign, id, { based_on, waits_for: change.username });
			case 'stop-waiting':
				return stopWaiting(this.#api, campaign, id, based_on);
		}
	}

	/**
	 * Take note that the campaign was read again: a try that seemed to fail turns out to have
	 * arrived, someone else was first, or why it failed is over or has changed.
	 */
	look(): void {
		const { content } = this.#page;
		if (!this.#failed || !content || content.members === this.#failed.after) return;
		const { wish, problem } = this.#failed;
		const now = this.#find(wish.member.id);
		if (now && isDone(wish, now)) {
			this.#failed = undefined;
			this.#done = { wish, now };
		} else if (content.campaign.archived || endsWithRead(problem)) this.#failed = undefined;
		else if (now) {
			const left = this.#problemNow(this.#failed, now, content.members.position);
			this.#failed = left && { wish, problem: left, after: content.members };
		}
	}

	/** What a problem is once the campaign was read, by what the member is linked to now; none when it is over. */
	#problemNow({ wish, problem }: Failed, now: Member, position: string): Problem | undefined {
		const isOfLink = ['changed-since', 'member-is-linked'].includes(problem.reason);
		if (isOfLink || !isAsBefore(wish, now)) return { reason: 'changed-since', position, now };
		if (problem.reason !== 'user-has-a-member' && problem.reason !== 'username-waited-for')
			return problem;
		const { user_id, waits_for } = problem.member;
		const member = this.members.find(
			(each) => each.user_id === user_id && isSameUsername(each.waits_for ?? '', waits_for ?? '')
		);
		return member && { ...problem, member };
	}

	/** Says why a try failed, unless a read then finds that it was done: it did arrive, or someone else did it. */
	async #learnFrom(wish: Wish, problem: Problem): Promise<void> {
		const { member } = wish;
		this.#failed = { wish, problem, after: this.#page.content?.members };
		// The user is told what the refusal says, so a next try starts from there.
		if (problem.reason === 'changed-since') this.#learn(member.id, problem.now, problem.position);
		if (!asksForRead(problem)) return;
		await this.#page.read();
		this.look();
	}

	#find(member: string): Member | undefined {
		return this.members.find(({ id }) => id === member);
	}

	#learn(member: string, { user_id, waits_for }: LinkedTo, position: string): void {
		const after = this.#page.content?.members;
		if (!after) return;
		const others = this.#known.filter((each) => each.after === after && each.member !== member);
		this.#known = [...others, { member, now: { user_id, waits_for }, position, after }];
	}

	/** What the server said of a member since the last read. */
	#knownOf(member: string): KnownLink | undefined {
		const after = this.#page.content?.members;
		return this.#known.find((each) => each.after === after && each.member === member);
	}
}
