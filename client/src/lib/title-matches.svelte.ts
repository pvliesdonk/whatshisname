// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The entities whose title matches what is being typed. Which match, and in
// what order, is the server's to say (docs/design/api.md, Titles that match);
// this decides when to ask, and which answer still counts.

import { readTitleMatches, type Api, type Entity } from '#lib/api/client.ts';

/** How long typing pauses, in milliseconds, before the server is asked. */
export const TYPING_PAUSE = 250;

/** The longest text the server takes, in Unicode code points. */
export const LONGEST_TYPED = 200;

/** Asks the server which titles match while a text is typed, and holds what it last answered. */
export class TitleMatches {
	/**
	 * What matches, the best first. While the answer to a newer text is on its
	 * way the last one stays, so that a list of it does not come and go with
	 * each letter.
	 */
	entities: readonly Entity[] = $state.raw([]);
	/**
	 * Whether the server answers: from its first answer on, until `stop` or a request that
	 * failed.
	 */
	answered: boolean = $state(false);
	/**
	 * The last text of which the server said that nothing matches it, until `stop`. A
	 * request that failed says nothing of its text.
	 */
	unmatched: string | undefined;

	readonly #api: Api;
	/** Gives up what was asked last: the wait before it, or the request itself. */
	#giveUp: () => void = () => undefined;

	constructor(api: Api) {
		this.#api = api;
	}

	/**
	 * Ask for the titles that match `typed`, once typing pauses. Only the text
	 * asked for last counts. A blank one, or one longer than the server takes,
	 * matches nothing at once and asks nothing. When the server gives no usable
	 * answer, nothing matches either, and nobody is told: matches are a help, and
	 * nothing waits for them.
	 */
	ask(campaign: string, typed: string): void {
		if (typed.trim() === '' || Array.from(typed).length > LONGEST_TYPED) {
			this.stop();
			return;
		}
		this.#giveUp();
		const given = new AbortController();
		const wait = setTimeout(() => void this.#read(campaign, typed, given.signal), TYPING_PAUSE);
		this.#giveUp = () => {
			clearTimeout(wait);
			given.abort();
		};
	}

	/** Look for nothing any more: give up what was asked last, have nothing match, and forget what matched nothing. */
	stop(): void {
		this.show([]);
		this.answered = false;
		this.unmatched = undefined;
	}

	/** Give up what was asked last, and hold these until something else is asked and answered. */
	show(entities: readonly Entity[]): void {
		this.#giveUp();
		this.entities = entities;
	}

	async #read(campaign: string, typed: string, givenUp: AbortSignal): Promise<void> {
		const answer = await readTitleMatches(this.#api, campaign, typed, givenUp);
		if (givenUp.aborted) return;
		this.entities = answer.ok ? answer.value.data : [];
		this.answered = answer.ok;
		if (answer.ok && this.entities.length === 0) this.unmatched = typed;
	}
}
