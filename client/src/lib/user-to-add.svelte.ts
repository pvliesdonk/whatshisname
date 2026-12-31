// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in the sheet that adds a member to the roster, and the picker behind its Choose:
// whom the member is to be linked to once they are added, and who that is by the names that the
// server gives. Nothing is linked here: who is chosen is kept with the name that is typed
// (new-member.svelte.ts), and goes with it. The line of a member who is there already is
// choose-user.svelte.ts's.

import {
	readUserByUsername,
	readUsersToLink,
	type Answer,
	type Api,
	type UserToLink
} from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import { wordsForUser, type UserLine } from '#lib/choose-user.svelte.ts';
import type { ChosenUser, UnsavedMember } from '#lib/new-member.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownNameOf, UsersToLink } from '#lib/users-to-link.svelte.ts';

/**
 * How long the names of a user whom the browser kept stand in the sheet before the member can be
 * added, in milliseconds: a tap that was on its way to Add when they came in lets nobody in unseen.
 */
const TIME_TO_SEE = 500;

/** What the sheet knows. */
export interface UserToAddSheet {
	/** The campaign as it was last read. */
	readonly content: {
		readonly campaign: Pick<CampaignContent['campaign'], 'id' | 'archived'>;
	};
	/** What the sheet holds, while it is open. */
	readonly typed: UnsavedMember | undefined;
}

/** What the picker is of, while it is open. */
export interface PickingToAdd {
	/** The name that is typed for the member, which can be blank. */
	readonly name: string;
	readonly users: UsersToLink;
}

/**
 * Asks the server for a user by their id: in the list of users to link, or else by their username,
 * by which one is found who is not in it. The value is `undefined` when neither has them.
 */
async function findUser(
	api: Api,
	campaign: string,
	{ id, preferred_username }: ChosenUser,
	signal: AbortSignal
): Promise<Answer<UserToLink | undefined>> {
	const isThem = (user: UserToLink) => user.id === id;
	const list = await readUsersToLink(api, campaign, signal);
	if (!list.ok) return list;
	const listed = list.value.data.find(isThem);
	if (listed || !preferred_username?.trim()) return { ok: true, value: listed };
	const exact = await readUserByUsername(api, campaign, preferred_username, signal);
	return exact.ok ? { ok: true, value: exact.value.data.find(isThem) } : exact;
}

/** Holds who is chosen for the member whom the open sheet adds. */
export class UserToAdd {
	readonly #api: Api;
	readonly #sheet: UserToAddSheet;

	/** Whom to choose from, while the sheet is open. */
	#users: UsersToLink | undefined = $state.raw();
	/** Whether the user asked for the picker and has not left it. */
	#isAsked = $state(false);
	/** Why it is not known who was chosen earlier: the id, and why the server did not say. */
	#notRead: { readonly id: string; readonly why: string | undefined } | undefined = $state.raw();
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

	/** Whether the member can be added as far as their user goes: not before the user can have seen who that is. */
	get isReady(): boolean {
		return this.unknown === undefined && !this.#isJustSeen;
	}

	/** What the sheet has of the user. */
	get line(): UserLine | undefined {
		const { typed } = this.#sheet;
		if (!typed) return undefined;
		const isInUse = this.#isInUse;
		return {
			...this.#wordsOf(typed),
			saving: false,
			waits: typed.saving,
			whyNot: this.#whyNot,
			canChoose: isInUse,
			canChooseNobody: isInUse && typed.user !== undefined,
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
		this.#users = new UsersToLink(this.#api, this.#sheet.content.campaign.id);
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

	/** Have the member linked to nobody. */
	chooseNobody(): void {
		this.#set(undefined);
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
		const answer = await findUser(this.#api, content.campaign.id, user, given.signal);
		// Someone else can be chosen by now, here or in another tab.
		if (given.signal.aborted || this.unknown !== user.id) return;
		this.#notRead = answer.ok ? undefined : { id: user.id, why: whyRefused(answer) };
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

	get #isInUse(): boolean {
		return !this.#sheet.content.campaign.archived;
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
		if (this.#failed) return this.#failed.why;
		const isOver = !this.#isInUse || this.#sheet.typed?.user !== undefined;
		if (isOver || !this.#lost) return undefined;
		return m.member_user_lost({ user: shownNameOf(this.#lost) });
	}

	/** Who the member is to be linked to. Names that only the browser kept are not shown as theirs. */
	#wordsOf({ user, isUserKnown }: UnsavedMember): Pick<UserLine, 'heading' | 'about' | 'said'> {
		const isInUse = this.#isInUse;
		if (!user)
			return {
				heading: m.member_no_user(),
				about: isInUse ? m.member_no_user_about() : undefined,
				said: undefined
			};
		if (isUserKnown)
			return { ...wordsForUser(user), said: m.member_user_on_add({ user: shownNameOf(user) }) };
		return {
			heading: m.member_user_unknown(),
			about: isInUse && !this.#failed ? m.users_reading() : undefined,
			said: isInUse ? m.member_user_unknown_about() : undefined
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

	/** Chooses this user, or nobody, and is done with the picker and with who was chosen earlier. */
	#set(user: UserToLink | undefined): void {
		const { typed } = this.#sheet;
		if (!typed || !this.#canChange) return;
		typed.user = user;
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
