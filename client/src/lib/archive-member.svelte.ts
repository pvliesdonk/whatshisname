// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a member and bringing one back, on the roster: whether a try is under way, why the
// last one failed, and what the roster shows until it is read again. The button that archives is
// in view/MemberSheet.svelte, and the one that brings back in view/Roster.svelte.

import {
	correctMember,
	type Api,
	type CorrectMemberFailure,
	type Member,
	type Read
} from '#lib/api/client.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import { notTheirs } from '#lib/journal.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What the roster's screen knows and does for it. */
export interface ArchiveMemberPage {
	/** The campaign as it was last read: always the same one, for the same user, and none once the screen is gone. */
	readonly content: RosterContent | undefined;
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
	/** Follows a member, by their id, to the other list: their row is there, and their sheet is done with. */
	readonly follow: (member: string) => void;
	/** Takes note, before the server is asked, that the user asks to leave the campaign by archiving their own member. */
	readonly startLeaving: () => void;
	/**
	 * Has the page let go of the campaign, once the user is no part of it any more. It goes on
	 * elsewhere, or, where the roster stays, with what it is given: that shows, says and reads what
	 * follows for anyone else.
	 */
	readonly leave: (goOn: () => Promise<void>) => Promise<void>;
}

/** What a try is to make of a member. */
interface Wish {
	readonly member: Member;
	readonly archived: boolean;
}

/** Whether it takes the user out of the campaign: it archives their own member. */
const isLeaving = ({ member, archived }: Wish, { id }: RosterContent['user']) =>
	archived && member.user_id === id;

/** Why a try did not do it, as far as is known. */
type Problem = CorrectMemberFailure | { readonly reason: 'another-user' };

/** What the server said of a member. */
interface KnownMember {
	readonly id: string;
	readonly archived: boolean;
	/** Up to which change that is true: what a next try for this member starts from. */
	readonly position: string;
}

/** What the server said of members after a read, each once, for as long as that is the last one. */
interface Known {
	readonly members: readonly KnownMember[];
	/** The members as they were read last by then. */
	readonly after: Read<readonly Member[]>;
}

/** Whether a read has to tell what the member is now: the try may have arrived, or the page is behind. */
function asksForRead(problem: Problem): boolean {
	if (problem.reason === 'status') return problem.status >= 500;
	return ['changed-since', 'no-such-member', 'unreachable', 'unreadable'].includes(problem.reason);
}

/** Whether a problem is over once the campaign could be read: the login is this user's, and the campaign shows whether it is archived. */
function endsWithRead({ reason }: Problem): boolean {
	return ['another-user', 'login-ended', 'campaign-archived'].includes(reason);
}

/** The words for a problem: only the reason, since without an answer nobody knows whether it was done. */
function wordsFor({ member: { name }, archived }: Wish, problem: Problem): string | undefined {
	if (problem.reason === 'no-such-member') return m.not_saved_no_member();
	if (problem.reason !== 'changed-since') return whyRefused(problem);
	return archived ? m.member_in_use_meanwhile({ name }) : m.member_archived_meanwhile({ name });
}

/** Archives a member or brings one back, one at a time, and holds what became of the last try. */
export class ArchiveMember {
	readonly #api: Api;
	readonly #lastDone: Pick<LastDone, 'forget' | 'sayMemberArchived'>;
	readonly #page: ArchiveMemberPage;

	#underWay: Wish | undefined = $state.raw();
	#failed: { readonly wish: Wish; readonly problem: Problem } | undefined = $state.raw();
	#known: Known | undefined = $state.raw();

	/**
	 * @param api - The server that is asked to.
	 * @param lastDone - Says who was archived or is in use again.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(
		api: Api,
		lastDone: Pick<LastDone, 'forget' | 'sayMemberArchived'>,
		page: ArchiveMemberPage
	) {
		this.#api = api;
		this.#lastDone = lastDone;
		this.#page = page;
	}

	/** The id of the member whom a try is under way for, if one is. */
	get saving(): string | undefined {
		return this.#underWay?.member.id;
	}

	/** The members as they were read last, but for those whom the server said something else of since. */
	get members(): readonly Member[] {
		return (this.#page.content?.members.data ?? []).map((each) => {
			const archived = this.#knownOf(each.id)?.archived ?? each.archived;
			return archived === each.archived ? each : { ...each, archived };
		});
	}

	/** Why the last try failed, if it was for this member and it did. */
	whyNot(member: string): string | undefined {
		if (this.#failed?.wish.member.id !== member) return undefined;
		return wordsFor(this.#failed.wish, this.#failed.problem);
	}

	/** Stop saying why the last try failed, as the user goes on. */
	forget(): void {
		this.#failed = undefined;
	}

	/**
	 * Archive a member, or bring one back, as the user saw them. While one try is under way, another
	 * does nothing. The server is asked first who is logged in, as for a move. A user who archives
	 * their own member leaves the campaign, and the page tells whether the rest follows here.
	 */
	async send(member: Member, archived: boolean): Promise<void> {
		const { content } = this.#page;
		if (this.#underWay || !content) return;
		const wish = { member, archived };
		const { campaign, user, members } = content;
		const based_on = this.#knownOf(member.id)?.position ?? members.position;
		const leaves = isLeaving(wish, user);
		if (leaves) this.#page.startLeaving();
		this.#underWay = wish;
		this.#failed = undefined;
		this.#lastDone.forget();
		const answer =
			(await notTheirs(this.#api, user.id)) ??
			(await correctMember(this.#api, campaign.id, member.id, { based_on, archived }));
		this.#underWay = undefined;
		if (!answer.ok) {
			await this.#learnFrom(wish, answer);
			return;
		}
		const goOn = () => this.#succeed(wish, answer.value);
		await (leaves ? this.#page.leave(goOn) : goOn());
	}

	/** Shows and says what the server did, and has the campaign read again. */
	async #succeed(wish: Wish, { position, data }: Read<Member>): Promise<void> {
		this.#learn(wish, position);
		this.#end(data, wish.archived);
		await this.#page.read();
	}

	/**
	 * Take note that the campaign was read again: a try that seemed to fail turns out to have
	 * arrived, or why it failed is over.
	 */
	look(): void {
		const { content } = this.#page;
		if (!this.#failed || !content) return;
		const { wish, problem } = this.#failed;
		const now = this.members.find(({ id }) => id === wish.member.id);
		if (now?.archived === wish.archived) this.#end(now, wish.archived);
		else if (content.campaign.archived || endsWithRead(problem)) this.forget();
	}

	/** Says why a try failed, unless a read then finds that it was done: it did arrive, or someone else did it. */
	async #learnFrom(wish: Wish, problem: Problem): Promise<void> {
		this.#failed = { wish, problem };
		// The user is told what the refusal says, so a next try starts from there.
		if (problem.reason === 'changed-since')
			this.#learn({ ...wish, archived: !wish.archived }, problem.position);
		if (!asksForRead(problem)) return;
		await this.#page.read();
		this.look();
	}

	/** Says that it was done, by the name that the server has. */
	#end({ id, name }: Member, archived: boolean): void {
		this.#failed = undefined;
		this.#lastDone.sayMemberArchived(name, archived);
		this.#page.follow(id);
	}

	#learn({ member: { id }, archived }: Wish, position: string): void {
		const after = this.#page.content?.members;
		const others = this.#knownNow().filter((each) => each.id !== id);
		this.#known = after && { members: [...others, { id, archived, position }], after };
	}

	/** What the server said of members since the last read. */
	#knownNow(): readonly KnownMember[] {
		const known = this.#known;
		return known && known.after === this.#page.content?.members ? known.members : [];
	}

	#knownOf(member: string): KnownMember | undefined {
		return this.#knownNow().find(({ id }) => id === member);
	}
}
