// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of an entry's text that a user types and that is not saved yet. It is
// kept in the browser until the server has it (`kept-texts.svelte.ts`). What it has in
// common with every correction is in `unsaved-fields.svelte.ts`.

import {
	correctEntry,
	type Answer,
	type Api,
	type CorrectEntryFailure,
	type EntityWithJournal,
	type EntryToCorrect,
	type Read
} from '#lib/api/client.ts';
import { arrivedAmong, findMade } from '#lib/journal.svelte.ts';
import {
	asSent,
	madeBy,
	madeIn,
	makesEntities,
	unlinkedIn,
	withMade,
	type Made,
	type StoredText
} from '#lib/new-mentions.ts';
import {
	UnsavedFields,
	type AddingRequest,
	type FieldsAsTyped,
	type FieldsChoice,
	type FieldsKeeper,
	type SentAnswer
} from '#lib/unsaved-fields.svelte.ts';

/** What can be typed to correct an entry. */
export const ENTRY_FIELDS = ['text'] as const;

type EntryField = (typeof ENTRY_FIELDS)[number];

/** What the correction of an entry needs to go on after the page is gone. */
export type EntryCorrectionAsTyped = FieldsAsTyped<EntryField>;

/** Why a correction of an entry is not saved, but for what someone else changed or an earlier try. */
type Missing = 'no-such-entry' | 'no-such-list' | 'no-such-mention';

type EntryAnswer = SentAnswer<EntryField, Missing>;

/** Which entry is corrected. */
interface EntryAddress {
	readonly api: Api;
	readonly campaign: string;
	readonly entry: string;
}

/** What a journal has of an entry: a removed one is not in it. */
function storedIn({ journal }: EntityWithJournal, entry: string): StoredText {
	return journal.find(({ id }) => id === entry) ?? { text: '', mentioned_entities: [] };
}

/** That the entry has another text now, and whether the user knows it: `undefined` where its words tell. */
function changedSince(
	position: string,
	{ text }: { readonly text: string },
	isKnown: boolean | undefined
): EntryAnswer {
	return { ok: false, reason: 'changed-since', position, now: { text }, isKnown };
}

/** Two versions of an entry's text, for the user to choose from; the one that is empty is a removed entry. */
export type EntryCorrectionChoice = FieldsChoice<EntryField>;

/**
 * What a user types to correct an entry, and what became of saving it. It is the whole text
 * of the entry. An empty one removes the entry, and is what a removed entry has, also where
 * someone else removed it meanwhile (`changed`, `choice`).
 */
export class UnsavedEntryCorrection extends UnsavedFields<EntryField, Missing> {
	/** As in an `UnsavedText`. */
	unlinked: readonly string[] = $state.raw([]);
	/** What became of the entities that tries were to make, as far as the save under way has learnt. */
	#made: Made = madeIn('');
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
		this.unlinked = [];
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
		if (#blank in this) {
			this.#blank = '';
			this.unlinked = [];
		}
	}

	/** Correct nothing any more, as when another tab saved it or threw it away. */
	override drop(): void {
		super.drop();
		this.#blank = '';
		this.unlinked = [];
	}

	protected override settled(text: string): string {
		return withMade(text, this.#made);
	}

	protected override settleWords(): void {
		const unlinked = unlinkedIn(this.words.text, this.#made);
		if (unlinked.length > 0) this.unlinked = [...this.unlinked, ...unlinked];
		super.settleWords();
	}

	/**
	 * The request stays the same one while the text is edited, and also while the text makes
	 * nothing: that an earlier try with entities arrived shows only when it is sent again.
	 */
	#toAdd(text: string, refusedAt?: string): AddingRequest | undefined {
		if (!makesEntities(text)) return this.adding;
		const { requestId, position, texts } = this.adding ?? {
			requestId: crypto.randomUUID(),
			position: this.position,
			texts: []
		};
		const isRepeat = texts.at(-1) === text;
		return {
			requestId,
			position: refusedAt ?? (isRepeat ? position : this.position),
			texts: [...texts.filter((each) => each !== text), text]
		};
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
		if (this.saving) return undefined;
		this.#made = madeIn('');
		this.unlinked = [];
		const saved = await this.saveAs(api, {
			// The text is always among the fields that go, which the type does not say.
			correct: (position, { text = '' }) => this.#correct({ api, campaign, entry }, position, text),
			toAdd: ({ text = '' }, refusedAt) => this.#toAdd(text, refusedAt),
			wordsIn: (entity) => ({ text: storedIn(entity, entry).text })
		});
		if (saved) this.#blank = '';
		if (this.isBlank) this.unlinked = [];
		return saved;
	}

	/** Sends a text, and learns from the answer which entities that or an earlier try made. */
	async #correct(at: EntryAddress, position: string, text: string): Promise<EntryAnswer> {
		const { api, campaign, entry } = at;
		const adding = makesEntities(text) ? this.adding : undefined;
		const correction = {
			based_on: adding?.position ?? position,
			text,
			...(adding && { request_id: adding.requestId })
		};
		const answer = await correctEntry(api, campaign, entry, correction);
		if (!answer.ok) return this.#learn(at, answer, correction);
		if (adding) this.#made = madeBy(text, [storedIn(answer.value.data, entry)]) ?? madeIn(text);
		return answer;
	}

	/**
	 * Finds out what earlier tries made, as an `UnsavedText` does. That one of them arrived is
	 * for the user what it is for any other correction: the entry has their own words, over
	 * which the next ones go, or what someone else made of it since, which they choose about.
	 */
	async #learn(
		at: EntryAddress,
		refused: Extract<Answer<Read<EntityWithJournal>, CorrectEntryFailure>, { ok: false }>,
		{ based_on, text }: Pick<EntryToCorrect, 'based_on' | 'text'>
	): Promise<EntryAnswer> {
		switch (refused.reason) {
			case 'changed-since': {
				// A request that adds entities would have been known again, so none of its tries arrived.
				const isOwn = !makesEntities(text) && this.#findIn(refused.now);
				// Otherwise its words tell, as those of any correction.
				return changedSince(refused.position, refused.now, isOwn || undefined);
			}
			case 'saved-before': {
				const now = storedIn(refused.saved, at.entry);
				const isOwn = this.#findIn(now);
				if (this.adding) {
					const found = await findMade(at.api, at.campaign, this.adding.texts);
					if (!found.ok) return found;
					this.#made = found.value;
					this.adding = undefined;
				}
				return changedSince(refused.position, now, isOwn);
			}
			case 'saved-and-removed': {
				const found = await findMade(at.api, at.campaign, [text]);
				if (!found.ok) return found;
				this.#made = madeIn(text, found.value);
				this.adding = undefined;
				// It says no position. The one that this was based on overwrites nothing unseen.
				return changedSince(based_on, { text: '' }, false);
			}
			default:
				return refused;
		}
	}

	/**
	 * Looks in an entry for the try that arrived, and takes from there which entities it made.
	 *
	 * @returns Whether the entry is just what that try made it, so that nobody changed it since.
	 */
	#findIn(stored: StoredText): boolean {
		const arrived = arrivedAmong(this.adding?.texts ?? [], [stored]);
		if (!arrived) return false;
		this.#made = arrived.made;
		this.adding = undefined;
		return asSent(withMade(arrived.text, arrived.made)).text === stored.text;
	}
}
