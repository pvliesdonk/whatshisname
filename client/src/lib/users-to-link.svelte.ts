// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Whom to choose from when a user is looked for to link to a member: the users that the server
// lists, those of them that match what is typed, and who has exactly that as their username, in the
// list or not (docs/design/api.md, Users to link). For a campaign that is still to be made these are
// every user of the notebook, whom the server gives to an admin (there, What only an admin may do).
// It decides when to ask and which answer counts.

import {
	readEveryUser,
	readUserByUsername,
	readUsersToLink,
	type Answer,
	type Api,
	type Read,
	type ReadEveryUserFailure,
	type UserToLink
} from '#lib/api/client.ts';
import { TYPING_PAUSE } from '#lib/title-matches.svelte.ts';

/** Users as the server gave them, or why it gave none: that the user is no admin it says only of every user. */
type UsersRead = Answer<readonly UserToLink[], ReadEveryUserFailure>;

/**
 * A text in the form in which names are matched: capitals make no difference, nor do the accents of
 * Latin, Greek and Cyrillic letters. The marks of other scripts stay, since some are vowels. In
 * capitals, small letters first, for ß and the two small sigmas.
 */
function fold(text: string): string {
	return text
		.normalize('NFKD')
		.replaceAll(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.toUpperCase();
}

/** A username in the form in which the server tells it from others: capitals and the spaces around it make no difference. In capitals, small letters first, for ß. */
const comparable = (username: string) => username.trim().toLowerCase().toUpperCase();

/** Whether two usernames are one to the server. */
export function isSameUsername(one: string, other: string): boolean {
	return comparable(one) === comparable(other);
}

/** Whether a user's name or username has a folded text in it. */
function matches({ name, preferred_username }: UserToLink, folded: string): boolean {
	return [name, preferred_username].some((each) => each !== null && fold(each).includes(folded));
}

/** What to call a user: their name, or their username when the login service gives none. The server lists nobody without either. */
export function shownNameOf({
	name,
	preferred_username
}: Pick<UserToLink, 'name' | 'preferred_username'>): string {
	return name ?? preferred_username ?? '';
}

/**
 * Asks the server for the users to choose from, by name.
 *
 * @param campaign - The id of the campaign whose member is to be linked; `undefined` for one that is
 *     still to be made, where an admin has every user, none of whom has a member there.
 * @param signal - Aborted when the answer is no longer wanted.
 */
export async function readUsers(
	api: Api,
	campaign: string | undefined,
	signal: AbortSignal
): Promise<UsersRead> {
	if (campaign !== undefined) return usersIn(await readUsersToLink(api, campaign, signal));
	const every = await readEveryUser(api, signal);
	if (!every.ok) return every;
	return { ok: true, value: every.value.data.map((user) => ({ ...user, member: null })) };
}

const usersIn = (answer: Answer<Read<UserToLink[]>>): UsersRead =>
	answer.ok ? { ok: true, value: answer.value.data } : answer;

/** Holds the users to choose from, and finds the one whom the user types. */
export class UsersToLink {
	readonly #api: Api;
	readonly #campaign: string | undefined;

	#listed: readonly UserToLink[] | undefined = $state.raw();
	/** Why the last read of the list failed, if it did. */
	#listFailure: ReadEveryUserFailure | undefined = $state.raw();
	/** The last read of the list, also while it is under way. */
	#listRead: Promise<UsersRead> | undefined;
	#typed = $state('');
	/** What the server said of the text that is typed now; none until it did. */
	#lookup: UsersRead | undefined = $state.raw();
	/** Gives up the last read of the list. */
	#giveUpList: () => void = () => undefined;
	/** Gives up what was asked last of a username: the wait before it, or the request itself. */
	#giveUpLookup: () => void = () => undefined;

	/**
	 * @param api - The server that is asked.
	 * @param campaign - The id of the campaign whose member is to be linked, or `undefined` for one
	 *     that is still to be made, whose first member can have any user of the notebook.
	 */
	constructor(api: Api, campaign: string | undefined) {
		this.#api = api;
		this.#campaign = campaign;
	}

	/** The users to choose from, by name, as they were read last; `undefined` before the first read, and once the server said that the user is no admin. */
	get listed(): readonly UserToLink[] | undefined {
		return this.#listed;
	}

	/** What is typed to find a user. */
	get typed(): string {
		return this.#typed;
	}

	/**
	 * Who has the text as their username is looked up once typing pauses, and not for a blank one: the
	 * server is asked, unless the list has everyone. Until then nothing is known of who has it.
	 */
	set typed(typed: string) {
		if (typed === this.#typed) return;
		this.#typed = typed;
		this.#lookup = undefined;
		this.#giveUpLookup();
		if (typed.trim() === '') return;
		const pause = setTimeout(() => void this.#lookUp(), TYPING_PAUSE);
		this.#giveUpLookup = () => {
			clearTimeout(pause);
		};
	}

	/**
	 * The users that match what is typed: everyone in the list for a blank text, and otherwise those
	 * with the text in their name or username, and after them whoever has it as their username and is
	 * not among those. One who has a member in the campaign is there too, with that `member`. Of a
	 * user who is in both, what the server said of the username counts, since it said that later.
	 */
	get found(): readonly UserToLink[] {
		const folded = fold(this.#typed.trim());
		const inList = (this.#listed ?? []).filter((user) => matches(user, folded));
		const exact = this.#lookup?.ok ? this.#lookup.value : [];
		return [
			...inList.map((user) => exact.find(({ id }) => id === user.id) ?? user),
			...exact.filter(({ id }) => !inList.some((user) => user.id === id))
		];
	}

	/**
	 * The username that is typed, without the spaces around it, once the server said that nobody has
	 * it. That says nothing of `found`: it can be a part of someone's name.
	 */
	get unknown(): string | undefined {
		if (!this.#lookup?.ok || this.#lookup.value.length > 0) return undefined;
		return this.#typed.trim();
	}

	/** Whether the text that is typed now was looked up as a username, and the server answered or failed to. */
	get answered(): boolean {
		return this.#lookup !== undefined;
	}

	/** Why the list could not be read, or else why nobody knows who has the username that is typed. */
	get failure(): ReadEveryUserFailure | undefined {
		if (this.#listFailure) return this.#listFailure;
		return this.#lookup?.ok === false ? this.#lookup : undefined;
	}

	/**
	 * Read the list, and ask again for the username that is typed. To be done each time that someone
	 * is to choose, and once a link was refused: a login changes the names without a trace in any
	 * `position`. What was read before stays until the answer, and when that is a failure,
	 * but not when it is that the user is no admin: then they are shown nobody any more.
	 */
	async read(): Promise<void> {
		await Promise.all([this.#readList(), this.#lookUp()]);
	}

	/** Give up what was asked, and type nothing any more, as when nobody is to choose now. The list stays for the next time, until that reads it again. */
	stop(): void {
		this.#giveUpList();
		this.#giveUpLookup();
		this.#typed = '';
		this.#lookup = undefined;
	}

	async #readList(): Promise<void> {
		this.#giveUpList();
		const given = new AbortController();
		this.#giveUpList = () => {
			given.abort();
		};
		this.#listRead = readUsers(this.#api, this.#campaign, given.signal);
		const answer = await this.#listRead;
		if (given.signal.aborted) return;
		this.#listFailure = answer.ok ? undefined : answer;
		if (answer.ok) this.#listed = answer.value;
		else if (answer.reason === 'not-an-admin') this.#listed = undefined;
	}

	/** Looks up who has the username that is typed, unless that is blank, in place of what was asked last. */
	async #lookUp(): Promise<void> {
		this.#giveUpLookup();
		const typed = this.#typed;
		if (typed.trim() === '') return;
		const given = new AbortController();
		this.#giveUpLookup = () => {
			given.abort();
		};
		const answer = await this.#readByUsername(typed, given.signal);
		if (!given.signal.aborted) this.#lookup = answer;
	}

	/**
	 * Who has this username. Every user who can be found by one is in the list of every user, so there
	 * the last read of that says it, and the server is not asked for it: `undefined` before any read.
	 */
	async #readByUsername(username: string, signal: AbortSignal): Promise<UsersRead | undefined> {
		if (this.#campaign !== undefined)
			return usersIn(await readUserByUsername(this.#api, this.#campaign, username, signal));
		const list = await this.#listRead;
		if (!list?.ok) return list;
		const isTheirs = ({ preferred_username }: UserToLink) =>
			preferred_username !== null && isSameUsername(preferred_username, username);
		return { ok: true, value: list.value.filter(isTheirs) };
	}
}
