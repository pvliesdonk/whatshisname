// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Whom to choose from when a user is looked for to link to a member: the users that the server
// lists, those of them that match what is typed, and who has exactly that as their username, in the
// list or not (docs/design/api.md, Users to link). It decides when to ask and which answer counts.

import {
	readUserByUsername,
	readUsersToLink,
	type Answer,
	type Api,
	type Failure,
	type Read,
	type UserToLink
} from '#lib/api/client.ts';
import { TYPING_PAUSE } from '#lib/title-matches.svelte.ts';

/** What the server said of a username, or why it said nothing. */
type Lookup = Answer<Read<UserToLink[]>>;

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

/** Holds the users to choose from in one campaign, and finds the one whom the user types. */
export class UsersToLink {
	readonly #api: Api;
	readonly #campaign: string;

	#listed: readonly UserToLink[] | undefined = $state.raw();
	/** Why the last read of the list failed, if it did. */
	#listFailure: Failure | undefined = $state.raw();
	#typed = $state('');
	/** What the server said of the text that is typed now; none until it did. */
	#lookup: Lookup | undefined = $state.raw();
	/** Gives up the last read of the list. */
	#giveUpList: () => void = () => undefined;
	/** Gives up what was asked last of a username: the wait before it, or the request itself. */
	#giveUpLookup: () => void = () => undefined;

	/**
	 * @param api - The server that is asked.
	 * @param campaign - The id of the campaign whose member is to be linked.
	 */
	constructor(api: Api, campaign: string) {
		this.#api = api;
		this.#campaign = campaign;
	}

	/** The users to choose from, by name, as they were read last; `undefined` before the first read. */
	get listed(): readonly UserToLink[] | undefined {
		return this.#listed;
	}

	/** What is typed to find a user. */
	get typed(): string {
		return this.#typed;
	}

	/**
	 * The server is asked for the text as a username once typing pauses, and not for a blank one.
	 * Until it answered nothing is known of who has it.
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
		const exact = this.#lookup?.ok ? this.#lookup.value.data : [];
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
		if (!this.#lookup?.ok || this.#lookup.value.data.length > 0) return undefined;
		return this.#typed.trim();
	}

	/** Whether the server was asked for the text that is typed now, as a username, and answered or failed to. */
	get answered(): boolean {
		return this.#lookup !== undefined;
	}

	/** Why the list could not be read, or else why nobody knows who has the username that is typed. */
	get failure(): Failure | undefined {
		if (this.#listFailure) return this.#listFailure;
		return this.#lookup?.ok === false ? this.#lookup : undefined;
	}

	/**
	 * Read the list, and ask again for the username that is typed. To be done each time that someone
	 * is to choose, and once a link was refused: a login changes the names without a trace in any
	 * `position`. What was read before stays until the answer, and when that is a failure.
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
		const answer = await readUsersToLink(this.#api, this.#campaign, given.signal);
		if (given.signal.aborted) return;
		this.#listFailure = answer.ok ? undefined : answer;
		if (answer.ok) this.#listed = answer.value.data;
	}

	/** Asks who has the username that is typed, unless that is blank, in place of what was asked last. */
	async #lookUp(): Promise<void> {
		this.#giveUpLookup();
		const typed = this.#typed;
		if (typed.trim() === '') return;
		const given = new AbortController();
		this.#giveUpLookup = () => {
			given.abort();
		};
		const answer = await readUserByUsername(this.#api, this.#campaign, typed, given.signal);
		if (!given.signal.aborted) this.#lookup = answer;
	}
}
