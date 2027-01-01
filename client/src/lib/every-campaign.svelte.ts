// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Every campaign of the notebook, for an admin, as last read from the server (docs/design/api.md,
// What only an admin may do). The campaign that is open is campaign.svelte.ts's.

import {
	readEveryCampaign,
	type Api,
	type CampaignForAdmin,
	type Read,
	type ReadEveryCampaignFailure
} from '#lib/api/client.ts';

/**
 * Reads every campaign for one admin, and holds what the last read gave. Another user gets one of
 * their own, so that nobody sees what was read for someone else.
 */
export class EveryCampaign {
	/** The campaigns, the oldest first, as last read, with the position that a correction of one starts from. None before that, and none once the user turned out to be no admin; any other failure leaves them. */
	campaigns: Read<readonly CampaignForAdmin[]> | undefined = $state.raw();
	/** Why the last read to end failed, if it did, which stays so while the next one is under way. */
	failure: ReadEveryCampaignFailure | undefined = $state.raw();
	/** Whether a read is under way. */
	reading: boolean = $state(false);

	readonly #api: Api;
	readonly #onNotAnAdmin: () => void;
	/** How many reads were asked for: the number of the latest. */
	#asked = 0;

	/**
	 * @param api - The server.
	 * @param onNotAnAdmin - Called when a read finds that the user is no admin, once what was read
	 *     is gone: they are one no more, or another tab logged in as someone else.
	 */
	constructor(api: Api, onNotAnAdmin: () => void) {
		this.#api = api;
		this.#onNotAnAdmin = onNotAnAdmin;
	}

	/**
	 * Read the campaigns from the server, afresh each time. Of reads that overlap only the one
	 * asked for last counts, whichever is answered last.
	 */
	async read(): Promise<void> {
		this.reading = true;
		this.#asked += 1;
		const asked = this.#asked;
		const answer = await readEveryCampaign(this.#api);
		if (asked !== this.#asked) return;
		this.reading = false;
		this.failure = answer.ok ? undefined : answer;
		if (answer.ok) this.campaigns = answer.value;
		else if (answer.reason === 'not-an-admin') {
			this.campaigns = undefined;
			this.#onNotAnAdmin();
		}
	}
}
