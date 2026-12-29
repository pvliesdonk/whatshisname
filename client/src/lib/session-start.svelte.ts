// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The start of a campaign's next session. Kept apart from the sheet that asks for
// it, which goes from the page when it closes.

import {
	startSession,
	type Api,
	type Session,
	type SessionToStart,
	type StartSessionFailure
} from '#lib/api/client.ts';
import { dateOn } from '#lib/view/dates.ts';

/**
 * A start as the user was asked about it. What it follows and its number stay as
 * they were then, whatever is read meanwhile: what is confirmed is what is sent.
 */
export class SessionStart {
	/** The number the user was shown for the session it starts. */
	readonly number: number;
	/** Whether it is on its way to the server. */
	saving: boolean = $state(false);
	/** Why the last try started nothing; none before one, while one is under way and after one that did. */
	problem: StartSessionFailure | undefined = $state.raw();
	/** The session it turned out to mean, when that was there already. */
	found: Session | undefined = $state.raw();

	readonly #follows: string | null;
	/** What was sent, which a next try sends again: the server knows the start by what it follows. */
	#sent: SessionToStart | undefined;

	/**
	 * @param follows - The id of the latest session, or null when the campaign has none.
	 * @param number - The number the session it starts would get, as the server says.
	 */
	constructor(follows: string | null, number: number) {
		this.#follows = follows;
		this.number = number;
	}

	/** Whether its question is answered without a session of its own: trying again would not help. */
	get settled(): boolean {
		return this.found !== undefined || this.problem?.reason === 'session-moved-on';
	}

	/**
	 * Send it, with the phone's date at the first try. A failure is kept in
	 * `problem`, and the same start can then be sent again. While one is under
	 * way, another does nothing.
	 *
	 * @returns The campaign's latest session as the answer has it, if it has one: the
	 *     session started or found, or the one a refusal names. `undefined` when the
	 *     answer says nothing of that.
	 */
	async send(api: Api, campaign: string): Promise<{ latest: Session | undefined } | undefined> {
		if (this.saving) return undefined;
		this.saving = true;
		this.problem = undefined;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once, and never changed
		this.#sent ??= { follows: this.#follows, date: dateOn(new Date()) };
		const answer = await startSession(api, campaign, this.#sent);
		this.saving = false;
		if (answer.ok) {
			const { session, wasThere } = answer.value;
			if (wasThere) this.found = session;
			return { latest: session };
		}
		this.problem = answer;
		return answer.reason === 'session-moved-on'
			? { latest: answer.latest ?? undefined }
			: undefined;
	}
}
