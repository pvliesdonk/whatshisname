// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What a campaign's screen beside its page, such as the roster, asks of the server: reading the
// campaign again, seeing a change through that outlasts the screen, archiving the campaign and
// bringing it back, and moving, archiving and bringing back its lists.

import { createApi, type Api } from '#lib/api/client.ts';
import { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
import { ArchiveList } from '#lib/archive-list.svelte.ts';
import type { CampaignReader, OpenCampaign } from '#lib/campaign.svelte.ts';
import { apiBaseUrl } from '#lib/config.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { endLogin, login } from '#lib/login.svelte.ts';
import { MoveList } from '#lib/move-list.svelte.ts';

/** Reads the campaign for one screen, for as long as that is there. */
export class ScreenReads {
	/** The server, for what the screen changes. A refusal that says that the campaign is gone or archived has it read again. */
	readonly api: Api;
	readonly #reader: CampaignReader;
	readonly #campaign: OpenCampaign;
	/** No state: nothing follows it. */
	#isGone = false;

	/**
	 * @param reader - Reads the campaign.
	 * @param campaign - What it read of the screen's campaign.
	 */
	constructor(reader: CampaignReader, campaign: OpenCampaign) {
		this.#reader = reader;
		this.#campaign = campaign;
		this.api = createApi({
			baseUrl: apiBaseUrl(),
			onLoginEnded: endLogin,
			onCampaignGone: this.read,
			onCampaignArchived: this.read
		});
	}

	/** Whether another screen took this one's place, which then reads what became of what this one began. */
	get isGone(): boolean {
		return this.#isGone;
	}

	/** Take note that the screen went. */
	end(): void {
		this.#isGone = true;
	}

	/** Read the campaign again, and wait for it: not once the login has ended, when that could only fail. */
	readonly readAgain = async (): Promise<void> => {
		if (!login.ended && !this.#isGone) await this.#reader.read();
	};

	/** Read the campaign again. */
	readonly read = (): void => {
		void this.readAgain();
	};

	/**
	 * Make what archives the screen's campaign and brings it back. For one screen all of it goes
	 * through the same one, so that each try waits for the other.
	 *
	 * @param lastDone - Says that the campaign is in use again.
	 */
	archiving(lastDone: Pick<LastDone, 'sayBroughtBack'>): ArchiveCampaign {
		const campaign = this.#campaign;
		return new ArchiveCampaign(this.api, lastDone, {
			get content() {
				return campaign.content;
			},
			show: (id, said) => {
				this.#reader.showArchived(id, said);
			},
			read: this.readAgain
		});
	}

	/**
	 * Make what moves the lists of the screen's campaign, one at a time.
	 *
	 * @param lastDone - Says what became of a move.
	 */
	moving(lastDone: Pick<LastDone, 'forget' | 'ofMovedList' | 'sayOfMovedList'>): MoveList {
		const campaign = this.#campaign;
		return new MoveList(this.api, lastDone, {
			get content() {
				return campaign.content;
			},
			show: (id, list, said) => {
				this.#reader.showPlace(id, list, said);
			},
			read: this.readAgain
		});
	}

	/**
	 * Make what archives the lists of the screen's campaign and brings them back, one at a time.
	 *
	 * @param lastDone - Says what became of a try.
	 */
	archivingList(lastDone: Pick<LastDone, 'forget' | 'sayOfArchivedList'>): ArchiveList {
		const campaign = this.#campaign;
		return new ArchiveList(this.api, lastDone, {
			get content() {
				return campaign.content;
			},
			read: this.readAgain
		});
	}

	/**
	 * Wait for a change that the user asked for. When the screen went meanwhile, the one that is
	 * there by then reads what became of it.
	 */
	readonly seeThrough = async (change: Promise<void>): Promise<void> => {
		await change;
		if (this.#isGone && !login.ended) await this.#reader.readUnseen(this.#campaign.id);
	};
}
