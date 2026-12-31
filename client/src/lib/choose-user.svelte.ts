// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in the sheet that corrects a member on the roster, and the picker behind its
// Choose: what the line says, whether the picker is open, and what becomes of a choice. How they
// look is view/MemberSheet.svelte's and view/UserPicker.svelte's, whom to choose from is
// users-to-link.svelte.ts's, and the link itself link-member.svelte.ts's.

import type { Api, Member, UserToLink } from '#lib/api/client.ts';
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
	/** Who they are linked to, or that they are to nobody. */
	readonly heading: string;
	/** What more there is to say of that. */
	readonly about: string | undefined;
	/** Whether a user is being linked to this member. */
	readonly saving: boolean;
	/** Whether nobody can be chosen now, since a try is under way, for this member or another. */
	readonly waits: boolean;
	/** That a user was linked, if that was done last. */
	readonly said: string | undefined;
	/** Why the last try failed, if it did; while the picker is open that says it. */
	readonly whyNot: string | undefined;
	/** Whether a user can be chosen at all. */
	readonly canChoose: boolean;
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

/** What the open sheet is of. */
interface OpenSheet {
	readonly member: string;
	readonly users: UsersToLink;
}

/** Holds the user of the member whose sheet is open, and has one chosen and linked. */
export class ChooseUserState {
	readonly #api: Api;
	readonly #page: ChooseUserPage;
	readonly #linking: LinkMember;

	#open: OpenSheet | undefined = $state.raw();
	/** Whether the user asked for the picker and has not left it. */
	#isAsked = $state(false);

	/**
	 * @param api - The server that has the users, and is asked to link one.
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
			read: () => this.#readAgain()
		});
	}

	/** The members as the roster shows them, with whom each is linked to by what the server said last. */
	get members(): readonly Member[] {
		return this.#linking.members;
	}

	/** The id of the member to whom a user is being linked, if one is. */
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
			canChoose
		};
	}

	/** The picker, while it is open: only for as long as the member can be linked. */
	get picking(): Picking | undefined {
		const [open, member] = [this.#open, this.#member];
		if (!this.#isAsked || !this.#canChoose || !open || !member) return undefined;
		const [saving, whyNot] = [this.saving === member.id, this.whyNot(member.id)];
		return { member, users: open.users, saving, whyNot };
	}

	/** Why the last try to link a user to this member failed, if it did. */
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

	/** Whether that member can be linked to a user. */
	get #canChoose(): boolean {
		const member = this.#member;
		const isInUse = member?.archived === false && !this.#page.content?.campaign.archived;
		return isInUse && canBeLinked(member);
	}

	/** Who this member is linked to, by the names in the list: the user's identifier is on no screen. */
	#wordsOf(member: Member, canChoose: boolean): Pick<UserLine, 'heading' | 'about'> {
		if (member.waits_for !== null) return { heading: m.member_not_logged_in(), about: undefined };
		if (member.user_id === null)
			return {
				heading: m.member_no_user(),
				about: canChoose ? m.member_no_user_about() : undefined
			};
		const user = this.#listed(member.user_id);
		if (!user) return { heading: m.member_has_user(), about: undefined };
		const { name, preferred_username } = user;
		return {
			heading: shownNameOf(user),
			about: name === null ? undefined : (preferred_username ?? undefined)
		};
	}

	#listed(user: string): UserToLink | undefined {
		return this.#open?.users.listed?.find(({ id }) => id === user);
	}

	/** Reads the users when the member has one whose names are not known here. */
	#findNames(): void {
		const user = this.#member?.user_id;
		if (typeof user === 'string' && !this.#listed(user)) void this.#open?.users.read();
	}

	/** Closes the picker for good once the member cannot be linked any more, so that it does not come back by itself. */
	#settle(): void {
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
