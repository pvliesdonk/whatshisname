// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of an entry's text that a user types and that is not saved yet. It is
// kept in the browser until the server has it (`kept-texts.svelte.ts`). What it has in
// common with every correction is in `unsaved-fields.svelte.ts`.

import { correctEntry, type Api, type EntityWithJournal, type Read } from '#lib/api/client.ts';
import {
	UnsavedFields,
	type FieldsAsTyped,
	type FieldsChoice,
	type FieldsKeeper
} from '#lib/unsaved-fields.svelte.ts';

/** What can be typed to correct an entry. */
export const ENTRY_FIELDS = ['text'] as const;

type EntryField = (typeof ENTRY_FIELDS)[number];

/** What the correction of an entry needs to go on after the page is gone. */
export type EntryCorrectionAsTyped = FieldsAsTyped<EntryField>;

/** Two versions of an entry's text, for the user to choose from; the one that is empty is a removed entry. */
export type EntryCorrectionChoice = FieldsChoice<EntryField>;

/**
 * What a user types to correct an entry, and what became of saving it. It is the whole text
 * of the entry. An empty one removes the entry, and is what a removed entry has, also where
 * someone else removed it meanwhile (`changed`, `choice`).
 */
export class UnsavedEntryCorrection extends UnsavedFields<
	EntryField,
	'no-such-entry' | 'no-such-mention'
> {
	/** The spaces and line breaks that are typed while there is nothing else. */
	#blank = $state('');

	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: FieldsKeeper<EntryField>, typed?: EntryCorrectionAsTyped) {
		super(ENTRY_FIELDS, keeper, typed);
	}

	/**
	 * The text, as it is typed. One with only spaces and line breaks counts as an empty one,
	 * as the server takes it (docs/design/api.md, Correcting an entry), and is kept and sent
	 * so: a refusal after a lost answer has the text as it was stored.
	 */
	get text(): string {
		return this.words.text || this.#blank;
	}

	set text(text: string) {
		const isBlank = text.trim() === '';
		this.#blank = isBlank ? text : '';
		this.type('text', isBlank ? '' : text);
	}

	/** Whether saving it removes the entry. */
	get removes(): boolean {
		return this.words.text === '';
	}

	/** Whether it can be saved: any text can, and an empty one removes the entry. */
	override readonly isComplete = true;

	/** Go on from what was kept, by an earlier page or another tab: the spaces typed here are not in it. */
	override take(typed: EntryCorrectionAsTyped): void {
		super.take(typed);
		// The base class takes what was kept as it is made, before this field is there.
		if (#blank in this) this.#blank = '';
	}

	/** Correct nothing any more, as when another tab saved it or threw it away. */
	override drop(): void {
		super.drop();
		this.#blank = '';
	}

	/**
	 * Save it (`saveAs`).
	 *
	 * @returns The entity with its journal as the server has them now, or `undefined` when nothing was saved.
	 */
	async save(
		api: Api,
		campaign: string,
		entry: string
	): Promise<Read<EntityWithJournal> | undefined> {
		const saved = await this.saveAs(api, {
			// The text is always among the fields that go, which the type does not say.
			correct: (position, fields) =>
				correctEntry(api, campaign, entry, {
					based_on: position,
					text: this.words.text,
					...fields
				}),
			// A removed entry is not in the journal.
			wordsIn: ({ journal }) => ({ text: journal.find(({ id }) => id === entry)?.text ?? '' })
		});
		if (saved) this.#blank = '';
		return saved;
	}
}
