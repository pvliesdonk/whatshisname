// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The roster of one campaign of the notebook, for an admin, part of it or not, as last read from the
// server (docs/design/api.md, What only an admin may do). The roster of the campaign that is open is
// campaign.svelte.ts's, with the rest of it.

import {
	readMembers,
	SAVE_TIMEOUT,
	type Api,
	type Failure,
	type Member,
	type Read
} from '#lib/api/client.ts';

/**
 * Reads the members of one campaign, and holds what the last read gave. Another campaign gets one of
 * its own, so that the members of one are never there under the name of another.
 */
export class AnyRoster {
	/** The members, archived or not, in the server's order, as last read. None before that, and none once the server gives them to this user no more; any other failure leaves them. */
	members: Read<readonly Member[]> | undefined = $state.raw();
	/** Why the last read to end failed, if it did, which stays so while the next one is under way. */
	failure: Failure | undefined = $state.raw();
	/** Whether a read is under way. */
	reading: boolean = $state(false);

	readonly #api: Api;
	readonly #campaign: string;
	readonly #onRefused: () => void;
	/** How many reads were asked for: the number of the latest. */
	#asked = 0;

	/**
	 * @param api - The server.
	 * @param campaign - The id of a campaign that is there.
	 * @param onRefused - Called when a read finds no such campaign for this user, once what was read
	 *     is gone: none is ever removed, so they are an admin no more.
	 */
	constructor(api: Api, campaign: string, onRefused: () => void) {
		this.#api = api;
		this.#campaign = campaign;
		this.#onRefused = onRefused;
	}

	/**
	 * Read the members from the server, afresh each time. Of reads that overlap only the one asked
	 * for last counts, whichever is answered last.
	 */
	async read(): Promise<void> {
		this.reading = true;
		this.#asked += 1;
		const asked = this.#asked;
		const answer = await readMembers(
			this.#api,
			this.#campaign,
			// Nothing else ends a read that is never answered.
			AbortSignal.timeout(SAVE_TIMEOUT)
		);
		if (asked !== this.#asked) return;
		this.reading = false;
		this.failure = answer.ok ? undefined : answer;
		if (answer.ok) this.members = answer.value;
		else if (answer.reason === 'status' && answer.status === 404) {
			this.members = undefined;
			this.#onRefused();
		}
	}
}
