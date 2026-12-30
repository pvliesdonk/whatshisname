// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which campaign each user had open last, kept on the device, so that the notebook opens on it
// again (docs/design/look.md, The panel, Its address). What is kept, and what becomes of it:
// docs/design/threat-model.md, Assets. What a browser keeps, and how it refuses:
// docs/design/reference/kept-text.md.

/** Where the device keeps the id of the campaign that a user had open last: one for each user. */
const keyOf = (user: string) => `whatshisname.last-campaign.${user}`;

/** Remembers which campaign a user had open last. */
export class LastCampaign {
	/** The one that this page opened last, and for whom: it goes before what another tab opened since. */
	#here: { readonly user: string; readonly campaign: string } | undefined;
	readonly #storage: () => Storage;

	/**
	 * @param storage - Gives the browser's storage. It may throw, as may the storage: then the
	 *     campaign is remembered for as long as the page.
	 */
	constructor(storage: () => Storage) {
		this.#storage = storage;
	}

	/** The id of the campaign that a user had open last, which they may not be part of any more; none when it is not known. */
	of(user: string): string | undefined {
		if (this.#here?.user === user) return this.#here.campaign;
		try {
			return this.#storage().getItem(keyOf(user)) ?? undefined;
		} catch {
			return undefined;
		}
	}

	/** Notes that a user has a campaign open, by their ids. */
	opened(user: string, campaign: string): void {
		this.#here = { user, campaign };
		try {
			this.#storage().setItem(keyOf(user), campaign);
		} catch {
			// The browser refuses or is full: this page still knows.
		}
	}
}
