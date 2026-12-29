// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// All that is typed on the main page and not saved, as one: the page takes it up from the browser,
// and follows other tabs, for every kind at once. How each kind is kept is kept-texts.svelte.ts's.

import {
	KeptCorrections,
	KeptEntryCorrections,
	KeptSheets,
	KeptTexts,
	lastTyped,
	type TypedIn
} from '#lib/kept-texts.svelte.ts';

/** Keeps what each user typed and has not saved, also in an earlier page, until it is saved. */
export class KeptTyped {
	/** The texts for entities' journals. */
	readonly texts: KeptTexts;
	/** What is typed in the sheet of ＋. */
	readonly sheets: KeptSheets;
	/** The corrections of entities' titles and summaries. */
	readonly entities: KeptCorrections;
	/** The corrections of entries. */
	readonly entries: KeptEntryCorrections;

	/** @param storage - Gives the browser's storage, which may refuse. */
	constructor(storage: () => Storage) {
		this.texts = new KeptTexts(storage);
		this.sheets = new KeptSheets(storage);
		this.entities = new KeptCorrections(storage);
		this.entries = new KeptEntryCorrections(storage);
	}

	/** Takes up what the browser keeps of a user, once the campaign was read, which says who is logged in. */
	refresh(user: string): void {
		for (const kept of this.#all) kept.refresh(user);
	}

	/** Takes up what other tabs wrote while the page was out of sight, as it is shown again and before anyone types. */
	showAgain(user: string): void {
		for (const kept of this.#all) kept.showAgain(user);
	}

	/**
	 * Follows what other tabs write, but for a field that someone types in here.
	 *
	 * @returns A function that stops following.
	 */
	followTabs(window: Window): () => void {
		const stops = this.#all.map((kept) => kept.followTabs(window));
		return () => {
			for (const stop of stops) stop();
		};
	}

	/** Where a user typed last, as far as this page knows; `undefined` with nothing to go on with. */
	lastOf(user: string): TypedIn | undefined {
		return lastTyped(user, this.texts, this.sheets, this.entities, this.entries);
	}

	get #all() {
		return [this.texts, this.sheets, this.entities, this.entries];
	}
}
