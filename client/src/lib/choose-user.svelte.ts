// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in the sheet that corrects a member on the roster, the picker behind its Choose
// and the question behind its Unlink: what the line and the question say, which of the two is open,
// and what becomes of a choice, of a username to wait for and of an answer. How the line looks is
// view/UserLines.svelte's, the question view/MemberSheet.svelte's and the picker
// view/UserPicker.svelte's. Whom to choose from is users-to-link.svelte.ts's, and linking,
// unlinking and waiting are link-member.svelte.ts's.

import type { Api, Member, UserToLink } from '#lib/api/client.ts';
import type { RosterContent } from '#lib/campaign.svelte.ts';
import { canBeLinked, LinkMember, type LinkMemberPage } from '#lib/link-member.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownNameOf, UsersToLink } from '#lib/users-to-link.svelte.ts';

/** What the roster's screen knows and does for it. */
export interface ChooseUserPage extends Omit<LinkMemberPage, 'read'> {
	/** Reads the campaign again, and settles once that read has ended. */
	readonly read: () => Promise<void>;
}

/** What the member's sheet has of their user. */
export interface UserLine {
	/** Who they are linked to or wait for, or that it is nobody. */
	readonly heading: string;
	/** What more there is to say of that. */
	readonly about: string | undefined;
	/** Whether that is being changed for this member. */
	readonly saving: boolean;
	/** Whether none of that can be changed now, since a try is under way, for this member or another. */
	readonly waits: boolean;
	/** What the last try did, if that was done last. */
	readonly said: string | undefined;
	/** Why the last try failed, if it did; while the picker is open that says it. */
	readonly whyNot: string | undefined;
	/** Whether a user can be chosen at all. */
	readonly canChoose: boolean;
	/** Whether someone is chosen already, or a username to wait for, who can be replaced and not left out: the button then says Change. */
	readonly canChange?: boolean;
	/** Whether nobody can be chosen in place of who is, who is not linked yet, or of the username to wait for. */
	readonly canChooseNobody?: boolean;
	/** Whether what `whyNot` says can be tried again from there. */
	readonly canTryAgain?: boolean;
	/** Whether the user they have can be unlinked. */
	readonly canUnlink: boolean;
	/** The username that the member waits for, while it can be taken away. */
	readonly removable?: string | undefined;
	/** What is asked before that user is unlinked, while it is asked and while what was asked is under way. */
	readonly question: Question | undefined;
}

/** A question to answer before something is done. */
export interface Question {
	readonly heading: string;
	readonly about: string;
}

/** What the picker is of, while it is open. */
export interface Picking {
	/** The member whose user is looked for. */
	readonly member: Member;
	readonly users: UsersToLink;
	readonly saving: boolean;
	/** Why the last try failed, if it did. */
	readonly whyNot: string | undefined;
}

/** A user, by what tells people who that is: their name, with their username under it when they have both. */
export function wordsForUser(
	user: Pick<UserToLink, 'name' | 'preferred_username'>
): Pick<UserLine, 'heading' | 'about'> {
	const { name, preferred_username } = user;
	return {
		heading: shownNameOf(user),
		about: name === null ? undefined : (preferred_username ?? undefined)
	};
}

/** The question whether to unlink a user. */
interface Asked {
	/** The id of the user whom it names: about anyone else it is another question. */
	readonly user: string;
	/** Whether it was answered with Unlink. */
	readonly isAnswered: boolean;
}

/** What the open sheet is of. */
interface OpenSheet {
	readonly member: string;
	readonly users: UsersToLink;
}

/**
 * What is asked before a user is unlinked from a member (docs/design/look.md, Unlinking a user). That
 * they can be linked again is said only where their username is known, by which anyone can find them.
 *
 * @param member - The member, linked to the user.
 * @param content - Their campaign, and who asks.
 * @param user - The user, when their names are known here.
 */
function questionOf(
	{ name, user_id }: Member,
	{ campaign: { name: campaign }, user: asker }: RosterContent,
	user: UserToLink | undefined
): Question {
	if (user_id === asker.id) {
		const again =
			asker.preferred_username === null
				? m.member_link_you_again_maybe()
				: m.member_link_you_again();
		return {
			heading: m.member_unlink_yourself(),
			about: `${m.member_unlink_yourself_about({ campaign, name })} ${again}`
		};
	}
	const again = user?.preferred_username ? m.member_link_again() : m.member_link_again_maybe();
	if (!user)
		return {
			heading: m.member_unlink_unknown(),
			about: `${m.member_unlink_unknown_about({ campaign, name })} ${again}`
		};
	const called = shownNameOf(user);
	return {
		heading: m.member_unlink_question({ user: called }),
		about: `${m.member_unlink_about({ user: called, campaign, name })} ${again}`
	};
}

/** Holds the user of the member whose sheet is open, has one chosen and linked, or unlinked, and has the member wait for a username. */
export class ChooseUserState {
	readonly #api: Api;
	readonly #page: ChooseUserPage;
	readonly #linking: LinkMember;

	#open: OpenSheet | undefined = $state.raw();
	/** Whether the user asked for the picker and has not left it. */
	#isAsked = $state(false);
	/** The question about unlinking that was asked last, until the user leaves it. */
	#asked: Asked | undefined = $state.raw();

	/**
	 * @param api - The server that has the users, and is asked to change whom a member has.
	 * @param page - What the screen knows and does for it.
	 */
	constructor(api: Api, page: ChooseUserPage) {
		this.#api = api;
		this.#page = page;
		this.#linking = new LinkMember(api, {
			get content() {
				return page.content;
			},
			get members() {
				return page.members;
			},
			read: () => this.#readAgain(),
			startLeaving: () => {
				page.startLeaving();
			},
			leave: (goOn) => page.leave(goOn)
		});
	}

	/** The members as the roster shows them, with whom each is linked to by what the server said last. */
	get members(): readonly Member[] {
		return this.#linking.members;
	}

	/** The id of the member whose user, or the username they wait for, is being changed, if one is. */
	get saving(): string | undefined {
		return this.#linking.saving;
	}

	/** The user of the member whose sheet is open. */
	get line(): UserLine | undefined {
		const member = this.#member;
		if (!member) return undefined;
		const canChoose = this.#canChoose;
		return {
			...this.#wordsOf(member, canChoose),
			saving: this.saving === member.id,
			waits: this.saving !== undefined,
			said: this.#linking.said(member.id),
			whyNot: this.picking ? undefined : this.whyNot(member.id),
			canChoose,
			canUnlink: this.#canUnlink,
			removable: this.#isInUse ? (member.waits_for ?? undefined) : undefined,
			question: this.#question
		};
	}

	/** The picker, while it is open: only for as long as the member can be linked. */
	get picking(): Picking | undefined {
		const [open, member] = [this.#open, this.#member];
		if (!this.#isAsked || !this.#canChoose || !open || !member) return undefined;
		const [saving, whyNot] = [this.saving === member.id, this.whyNot(member.id)];
		return { member, users: open.users, saving, whyNot };
	}

	/** Why the last try to change whom this member has or waits for failed, if it did. */
	whyNot(member: string): string | undefined {
		return this.#linking.whyNot(member);
	}

	/** Take note that the sheet of a member opened. */
	enter(member: string): void {
		const { content } = this.#page;
		this.leave();
		if (!content) return;
		this.#open = { member, users: new UsersToLink(this.#api, content.campaign.id) };
		this.#findNames();
	}

	/** Take note that the user left the sheet, and the picker with it. */
	leave(): void {
		this.close();
		this.keep();
		this.forget();
		this.#open?.users.stop();
		this.#open = undefined;
	}

	/** Open the picker, on the users as they are now. */
	ask(): void {
		if (!this.#canChoose || this.saving !== undefined) return;
		this.forget();
		this.#isAsked = true;
		void this.#open?.users.read();
	}

	/** Take note that the picker is closed. What was typed in it is over, and so is why a try failed, unless one is under way. */
	close(): void {
		if (!this.#isAsked) return;
		this.#stopPicking();
		this.forget();
	}

	/** Link the user who was chosen to the member. */
	async choose(user: UserToLink): Promise<void> {
		if (this.#open) await this.#linking.send(this.#open.member, user);
	}

	/** Have the member wait for a username that no user has, as it stood where the user chose to. */
	async wait(username: string): Promise<void> {
		if (this.#open) await this.#linking.wait(this.#open.member, username);
	}

	/** Take away the username that the member waits for, as the line showed it. */
	async stopWaiting(username: string): Promise<void> {
		if (this.#open) await this.#linking.stopWaiting(this.#open.member, username);
	}

	/** Ask whether to unlink the user whom the member has. */
	askToUnlink(): void {
		const user = this.#member?.user_id;
		if (typeof user !== 'string' || !this.#canUnlink || this.saving !== undefined) return;
		this.forget();
		this.#asked = { user, isAnswered: false };
	}

	/** Take note that the question was answered with Cancel. */
	keep(): void {
		this.#asked = undefined;
	}

	/** Unlink the user whom the question names, once it was asked. */
	async unlink(): Promise<void> {
		const [open, asked] = [this.#open, this.#asked];
		if (!open || !asked || !this.#question || this.saving !== undefined) return;
		this.#asked = { ...asked, isAnswered: true };
		await this.#linking.unlink(open.member, asked.user);
	}

	/** Stop saying what became of the last try, as the user goes on. */
	forget(): void {
		this.#linking.forget();
	}

	/** Take note that the campaign was read again. */
	look(): void {
		this.#linking.look();
		this.#settle();
		this.#findNames();
	}

	/** The member whose sheet is open. */
	get #member(): Member | undefined {
		return this.members.find(({ id }) => id === this.#open?.member);
	}

	/** Whether that member and the campaign are in use, so that their link can change. */
	get #isInUse(): boolean {
		return this.#member?.archived === false && !this.#page.content?.campaign.archived;
	}

	/** Whether that member can be linked to a user. */
	get #canChoose(): boolean {
		const member = this.#member;
		return this.#isInUse && member !== undefined && canBeLinked(member);
	}

	/** Whether that member has a user who can be unlinked. */
	get #canUnlink(): boolean {
		return this.#isInUse && typeof this.#member?.user_id === 'string';
	}

	/** The question about unlinking, for as long as the member has the user whom it is about and it is not over. */
	get #question(): Question | undefined {
		const [member, asked, { content }] = [this.#member, this.#asked, this.#page];
		if (!member || !asked || !content || !this.#canUnlink) return undefined;
		if (member.user_id !== asked.user) return undefined;
		if (asked.isAnswered && this.saving !== member.id) return undefined;
		return questionOf(member, content, this.#listed(asked.user));
	}

	/**
	 * Who this member is linked to, by the names in the list: the user's identifier is on no screen.
	 * Or the username they wait for, which a login links to nobody while the campaign is archived.
	 */
	#wordsOf(member: Member, canChoose: boolean): Pick<UserLine, 'heading' | 'about'> {
		if (member.waits_for !== null)
			return {
				heading: member.waits_for,
				about: this.#page.content?.campaign.archived
					? m.member_waiting_about_archived()
					: m.member_waiting_about()
			};
		if (member.user_id === null)
			return {
				heading: m.member_no_user(),
				about: canChoose ? m.member_no_user_about() : undefined
			};
		const user = this.#listed(member.user_id);
		return user ? wordsForUser(user) : { heading: m.member_has_user(), about: undefined };
	}

	#listed(user: string): UserToLink | undefined {
		return this.#open?.users.listed?.find(({ id }) => id === user);
	}

	/** Reads the users when the member has one whose names are not known here. */
	#findNames(): void {
		const user = this.#member?.user_id;
		if (typeof user === 'string' && !this.#listed(user)) void this.#open?.users.read();
	}

	/**
	 * Closes the picker for good once the member cannot be linked any more, and the question once it
	 * is not about who they have, so that neither comes back by itself.
	 */
	#settle(): void {
		if (!this.#question) this.keep();
		if (this.#isAsked && !this.#canChoose) this.#stopPicking();
	}

	#stopPicking(): void {
		this.#isAsked = false;
		this.#open?.users.stop();
	}

	/** Reads the campaign and the users. The picker is done with first, since that gives up a read of the users. */
	async #readAgain(): Promise<void> {
		this.#settle();
		await Promise.all([this.#page.read(), this.#open?.users.read()]);
	}
}
