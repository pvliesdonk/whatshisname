// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in the sheet that adds a member to the roster, or has the first member of a campaign
// to make, and the picker behind its Choose:
// whom the member is to be linked to once they are added, and who that is by the names that the
// server gives, or which username they are to wait for. Nothing is linked and nobody waits here:
// what is chosen is kept with the name that is typed (new-member.svelte.ts), and goes with it. The
// line of a member who is there already is choose-user.svelte.ts's.

import {
	readUserByUsername,
	type Answer,
	type Api,
	type ReadEveryUserFailure,
	type UserToLink
} from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import { wordsForUser, type UserLine } from '#lib/choose-user.svelte.ts';
import type { FirstMember } from '#lib/new-campaign.svelte.ts';
import type { ChosenUser } from '#lib/new-member.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { readUsers, shownNameOf, UsersToLink } from '#lib/users-to-link.svelte.ts';

/**
 * How long the names of a user whom the browser kept, or a username that it kept, stand in the sheet
 * before the member can be added, in milliseconds: a tap that was on its way to Add when they came in
 * lets nobody in unseen.
 */
const TIME_TO_SEE = 500;

/** What the sheet knows. */
export interface UserToAddSheet {
	/** The campaign as it was last read; `undefined` for one that is still to be made, whose first member can have any user of the notebook. */
	readonly content:
		{ readonly campaign: Pick<CampaignContent['campaign'], 'id' | 'archived'> } | undefined;
	/** What the sheet holds of the member, while it is open: an `UnsavedMember`, or the first member of a campaign to make. */
	readonly typed: FirstMember | undefined;
}

/** What the picker is of, while it is open. */
export interface PickingToAdd {
	/** The name that is typed for the member, which can be blank. */
	readonly name: string;
	readonly users: UsersToLink;
}

/** What is said of a member to add, and of the first member of a campaign to make, who cannot do without a user or a username. */
const WORDS = {
	member: {
		nobody: m.member_no_user_about,
		chosen: m.member_user_on_add,
		waits: m.member_waits_on_add,
		unknown: m.member_user_unknown_about,
		lost: m.member_user_lost
	},
	firstMember: {
		nobody: m.first_member_no_user_about,
		chosen: m.first_member_user_on_make,
		waits: m.first_member_waits_on_make,
		unknown: m.first_member_user_unknown_about,
		lost: m.first_member_user_lost
	}
};

/** Whether a user is chosen for a member, or a username to wait for. */
const hasLink = ({ user, waitsFor }: FirstMember) => (user ?? waitsFor) !== undefined;

/**
 * Asks the server for a user by their id: in the list of users to choose from, or else by their
 * username, by which one is found who is not in it. Of a campaign that is still to be made the list
 * has everyone. The value is `undefined` when they are not found.
 */
async function findUser(
	api: Api,
	campaign: string | undefined,
	{ id, preferred_username }: ChosenUser,
	signal: AbortSignal
): Promise<Answer<UserToLink | undefined, ReadEveryUserFailure>> {
	const isThem = (user: UserToLink) => user.id === id;
	const list = await readUsers(api, campaign, signal);
	if (!list.ok) return list;
	const listed = list.value.find(isThem);
	if (listed || campaign === undefined || !preferred_username?.trim())
		return { ok: true, value: listed };
	const exact = await readUserByUsername(api, campaign, preferred_username, signal);
	return exact.ok ? { ok: true, value: exact.value.data.find(isThem) } : exact;
}

/** Holds who is chosen for the member whom the open sheet adds, or the username that they are to wait for. */
export class UserToAdd {
	readonly #api: Api;
	readonly #sheet: UserToAddSheet;

	/** Whom to choose from, while the sheet is open. */
	#users: UsersToLink | undefined = $state.raw();
	/** Whether the user asked for the picker and has not left it. */
	#isAsked = $state(false);
	/** Why it is not known who was chosen earlier: the id, and why the server did not say. */
	#notRead: { readonly id: string; readonly failure: ReadEveryUserFailure } | undefined =
		$state.raw();
	/** Who was chosen earlier and cannot be found any more. */
	#lost: ChosenUser | undefined = $state.raw();
	/** Whether the names of who was chosen earlier came in only just now. */
	#isJustSeen = $state(false);
	#seeing: ReturnType<typeof setTimeout> | undefined;
	/** Gives up asking who was chosen earlier. */
	#giveUp: () => void = () => undefined;

	/**
	 * @param api - The server that has the users.
	 * @param sheet - What the sheet knows.
	 */
	constructor(api: Api, sheet: UserToAddSheet) {
		this.#api = api;
		this.#sheet = sheet;
	}

	/**
	 * The id of the user who is chosen while the server has not said who that is, as for one whom
	 * only the browser kept. Whoever shows the sheet calls `recognise` each time that this is another.
	 */
	get unknown(): string | undefined {
		const { typed } = this.#sheet;
		return this.#isInUse && typed?.isUserKnown === false ? typed.user?.id : undefined;
	}

	/**
	 * The username to wait for that the sheet shows and that its user has not had the time to see, as
	 * one that the browser kept or another tab chose; none while the picker lies over it. Whoever
	 * shows the sheet calls `show` each time that this is another, and stops that once it is.
	 */
	get unseen(): string | undefined {
		const { typed } = this.#sheet;
		if (!typed || typed.isUsernameSeen || !this.#isInUse || this.picking) return undefined;
		return typed.waitsFor;
	}

	/**
	 * Take note that the page shows the username that is `unseen`. Once it has stood there for long
	 * enough the member can be added with it (`UnsavedMember.isReady`).
	 *
	 * @returns What to call when the page stops showing it.
	 */
	show(): () => void {
		const [{ typed }, username] = [this.#sheet, this.unseen];
		const seeing = setTimeout(() => {
			if (username !== undefined) typed?.see(username);
		}, TIME_TO_SEE);
		return () => {
			clearTimeout(seeing);
		};
	}

	/** Whether the member can be added as far as their user goes: not before the user can have seen who that is. */
	get isReady(): boolean {
		return this.unknown === undefined && !this.#isJustSeen;
	}

	/**
	 * Whether the server answered that the user of this page is no admin, when it was asked for every
	 * user or who was chosen earlier. Whoever shows the sheet then has it read again who they are.
	 */
	get isNoAdmin(): boolean {
		return [this.#users?.failure, this.#failed?.failure].some(
			(failure) => failure?.reason === 'not-an-admin'
		);
	}

	/** What the sheet has of the user or the username. */
	get line(): UserLine | undefined {
		const { typed } = this.#sheet;
		if (!typed) return undefined;
		const isInUse = this.#isInUse;
		const canReplace = isInUse && hasLink(typed);
		return {
			...this.#wordsOf(typed),
			saving: false,
			waits: typed.saving,
			whyNot: this.#whyNot,
			canChoose: isInUse,
			// The first member of a campaign cannot do without either.
			...(this.#sheet.content ? { canChooseNobody: canReplace } : { canChange: canReplace }),
			canTryAgain: this.#failed !== undefined,
			canUnlink: false,
			question: undefined
		};
	}

	/** The picker, while it is open: only for as long as someone can be chosen. */
	get picking(): PickingToAdd | undefined {
		const [{ typed }, users] = [this.#sheet, this.#users];
		if (!this.#isAsked || !this.#canChange || !typed || !users) return undefined;
		return { name: typed.name, users };
	}

	/** Take note that the sheet opened. */
	enter(): void {
		this.leave();
		this.#users = new UsersToLink(this.#api, this.#sheet.content?.campaign.id);
	}

	/** Take note that the sheet is off the page, and the picker with it. */
	leave(): void {
		this.close();
		this.#forget();
		this.#users = undefined;
	}

	/** Open the picker, on the users as they are now. */
	ask(): void {
		if (!this.#canChange) return;
		this.#lost = undefined;
		this.#isAsked = true;
		void this.readAgain();
	}

	/** Take note that the picker is closed. What was typed in it is over. */
	close(): void {
		this.#isAsked = false;
		this.#users?.stop();
	}

	/** Have the member linked to this user once they are added. */
	choose(user: UserToLink): void {
		if (!user.member) this.#set(user);
	}

	/** Have the member linked to nobody, and wait for nobody. */
	chooseNobody(): void {
		this.#set(undefined);
	}

	/** Have the member wait for a username that no user has, as it stood where the user chose to, once they are added. */
	wait(username: string): void {
		this.#change((typed) => {
			typed.waitFor(username);
		});
	}

	/**
	 * Ask the server who it is that was chosen, once it is not known here. When it has nobody with
	 * that id, nobody is chosen any more, and the line says so.
	 */
	async recognise(): Promise<void> {
		const { typed, content } = this.#sheet;
		const user = typed?.user;
		if (!user || this.unknown === undefined) return;
		this.#giveUp();
		// Another tab can have chosen this one after nobody was found for an earlier one.
		this.#lost = undefined;
		const given = new AbortController();
		this.#giveUp = () => {
			given.abort();
		};
		const answer = await findUser(this.#api, content?.campaign.id, user, given.signal);
		// Someone else can be chosen by now, here or in another tab.
		if (given.signal.aborted || this.unknown !== user.id) return;
		this.#notRead = answer.ok ? undefined : { id: user.id, failure: answer };
		if (!answer.ok) return;
		if (answer.value) this.#see([answer.value]);
		else {
			typed.user = undefined;
			this.#lost = user;
		}
	}

	/** Read the users again, as once the one who was chosen was refused. */
	async readAgain(): Promise<void> {
		const users = this.#users;
		await users?.read();
		if (users && users === this.#users) this.#see(users.listed ?? []);
	}

	/** Take note that the campaign was read again: once it is archived the picker goes, and does not come back by itself. */
	look(): void {
		if (this.#isAsked && !this.#isInUse) this.close();
	}

	get #words() {
		return this.#sheet.content ? WORDS.member : WORDS.firstMember;
	}

	get #isInUse(): boolean {
		return !this.#sheet.content?.campaign.archived;
	}

	/** Whether someone else or nobody can be chosen now. */
	get #canChange(): boolean {
		const { typed } = this.#sheet;
		return this.#isInUse && typed !== undefined && !typed.saving;
	}

	/** Why the server did not say who is chosen, if it did not. */
	get #failed() {
		return this.#notRead?.id === this.unknown ? this.#notRead : undefined;
	}

	/** Why the user who was chosen earlier cannot be linked. */
	get #whyNot(): string | undefined {
		if (this.#failed) return whyRefused(this.#failed.failure);
		const { typed } = this.#sheet;
		if (!this.#isInUse || !typed || hasLink(typed) || !this.#lost) return undefined;
		return this.#words.lost({ user: shownNameOf(this.#lost) });
	}

	/**
	 * Who the member is to be linked to. Names that only the browser kept are not shown as theirs. Or
	 * the username they are to wait for, exactly as it is sent, of which nobody knows whether someone
	 * has it by now.
	 */
	#wordsOf(typed: FirstMember): Pick<UserLine, 'heading' | 'about' | 'said'> {
		const { user, isUserKnown, waitsFor } = typed;
		const isInUse = this.#isInUse;
		if (waitsFor !== undefined)
			return {
				heading: waitsFor,
				about: undefined,
				said: this.#words.waits({ username: waitsFor })
			};
		if (!user)
			return {
				heading: m.member_no_user(),
				about: isInUse ? this.#words.nobody() : undefined,
				said: undefined
			};
		if (isUserKnown)
			return { ...wordsForUser(user), said: this.#words.chosen({ user: shownNameOf(user) }) };
		return {
			heading: m.member_user_unknown(),
			about: isInUse && !this.#failed ? m.users_reading() : undefined,
			said: isInUse ? this.#words.unknown() : undefined
		};
	}

	/** Has the one who is chosen go by the names that the server gave, and be seen before the member is added. */
	#see(users: readonly UserToLink[]): void {
		const before = this.unknown;
		this.#sheet.typed?.recognise(users);
		if (before === undefined || this.unknown !== undefined) return;
		this.#isJustSeen = true;
		clearTimeout(this.#seeing);
		this.#seeing = setTimeout(() => {
			this.#isJustSeen = false;
		}, TIME_TO_SEE);
	}

	/** Chooses this user, or nobody. */
	#set(user: UserToLink | undefined): void {
		this.#change((typed) => {
			typed.user = user;
		});
	}

	/** Changes what is chosen, if it can be, and is done with the picker and with who was chosen earlier. */
	#change(change: (typed: FirstMember) => void): void {
		const { typed } = this.#sheet;
		if (!typed || !this.#canChange) return;
		change(typed);
		this.#forget();
		this.close();
	}

	/** Has nothing of who was chosen earlier any more. */
	#forget(): void {
		this.#giveUp();
		this.#notRead = undefined;
		this.#lost = undefined;
		clearTimeout(this.#seeing);
		this.#isJustSeen = false;
	}
}
