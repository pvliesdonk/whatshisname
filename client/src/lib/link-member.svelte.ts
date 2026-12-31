// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Linking a user to a member who has none, on the roster: whether a try is under way, why the last
// one failed, whom the last one linked, and what the roster shows until it is read again. Whom to
// choose from is users-to-link.svelte.ts's.

import {
	linkMember,
	type Api,
	type LinkedTo,
	type LinkMemberFailure,
	type Member,
	type Read,
	type UserToLink
} from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownNameOf } from '#lib/users-to-link.svelte.ts';

/** What the roster's screen knows and does for it. */
export interface LinkMemberPage {
	/** The campaign as it was last read: always the same one, for the same user, and none once the screen is gone. */
	readonly content: CampaignContent | undefined;
	/** The campaign's members as the roster shows them, but for what is known here of whom they are linked to. */
	readonly members: readonly Member[];
	/** Reads the campaign and the users to link again, and settles once both reads have ended. */
	readonly read: () => Promise<void>;
}

/** Whom a try is to link to which member. */
interface Wish {
	readonly member: Member;
	readonly user: UserToLink;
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

/** Whether a problem is over once the campaign could be read: the login is this user's, and the campaign shows whether it is archived. */
function endsWithRead({ reason }: Problem): boolean {
	return ['another-user', 'login-ended', 'campaign-archived'].includes(reason);
}

/** Whether a read has to tell what is so now: the try may have arrived, or the page is behind. */
function asksForRead(problem: Problem): boolean {
	return problem.reason === 'status' ? problem.status >= 500 : !endsWithRead(problem);
}

/**
 * The words for a member whom someone else linked, or had wait, since the user saw that they were
 * free. One who is free now was linked and unlinked again, unless the server could not tell what
 * happened since (docs/design/errors.md, changed-since).
 */
function wordsForMeanwhile(name: string, { user_id, waits_for }: LinkedTo): string {
	if (user_id !== null) return m.member_linked_meanwhile({ name });
	return waits_for === null
		? m.member_maybe_linked_meanwhile({ name })
		: m.member_waits_meanwhile({ name });
}

/** The words for a user who has a member in the campaign. */
export function wordsForTaken(user: UserToLink, { name, archived }: Member): string {
	const named = { user: shownNameOf(user), name };
	return archived ? m.member_user_taken_archived(named) : m.member_user_taken(named);
}

/** The words for a problem: only the reason, since without an answer nobody knows whether it was done. */
function wordsFor({ member: { name }, user }: Wish, problem: Problem): string | undefined {
	switch (problem.reason) {
		case 'no-such-member':
			return m.not_saved_no_member();
		case 'no-such-user':
			return m.not_saved_no_user();
		case 'user-has-a-member':
			return wordsForTaken(user, problem.member);
		case 'member-is-linked':
			return m.member_linked_meanwhile({ name });
		case 'changed-since':
			return wordsForMeanwhile(name, problem.now);
		default:
			return whyRefused(problem);
	}
}

/** Links a user to a member, one at a time, and holds what became of the last try. */
export class LinkMember {
	readonly #api: Api;
	readonly #page: LinkMemberPage;

	#underWay: Wish | undefined = $state.raw();
	#failed: Failed | undefined = $state.raw();
	/** The last try, once it was done. */
	#done: Wish | undefined = $state.raw();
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

	/** The members as the roster shows them, with whom each is linked to by what the server said since they were read. */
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

	/** That a user was linked to this member, if that was done last and is still so. */
	said(member: string): string | undefined {
		const user = this.#done?.user;
		const now = this.#find(member);
		if (!user || this.#done?.member.id !== member || now?.user_id !== user.id) return undefined;
		return m.member_linked({ name: now.name, user: shownNameOf(user) });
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
		const { content } = this.#page;
		const member = this.#find(id);
		if (this.#underWay || !content || !member) return;
		if (!canBeLinked(member) || user.member) return;
		const wish = { member, user };
		const based_on = this.#knownOf(id)?.position ?? content.members.position;
		this.#underWay = wish;
		this.forget();
		const answer =
			(await notTheirs(this.#api, content.user.id)) ??
			(await linkMember(this.#api, content.campaign.id, id, { based_on, user_id: user.id }));
		this.#underWay = undefined;
		if (answer.ok) {
			this.#learn(id, answer.value.data, answer.value.position);
			this.#done = wish;
			await this.#page.read();
		} else await this.#learnFrom(wish, answer);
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
		if (now?.user_id === wish.user.id) {
			this.#failed = undefined;
			this.#done = wish;
		} else if (content.campaign.archived || endsWithRead(problem)) this.#failed = undefined;
		else if (now) {
			const left = this.#problemNow(this.#failed, now, content.members.position);
			this.#failed = left && { wish, problem: left, after: content.members };
		}
	}

	/** What a problem is once the campaign was read, by what the member is linked to now; none when it is over. */
	#problemNow({ wish, problem }: Failed, now: Member, position: string): Problem | undefined {
		const isOfLink = ['changed-since', 'member-is-linked'].includes(problem.reason);
		if (isOfLink || !canBeLinked(now)) return { reason: 'changed-since', position, now };
		if (problem.reason !== 'user-has-a-member') return problem;
		const member = this.members.find(({ user_id }) => user_id === wish.user.id);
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
