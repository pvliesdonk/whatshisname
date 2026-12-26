// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What a field offers for an @ that is typed in it: which entities, which of them is
// selected, and what its keys do then (docs/design/look.md, Choosing what an @ means).

import type { Entity } from '#lib/api/client.ts';
import {
	queryAt,
	type MentionQuery,
	type MentionSearch,
	type Selected
} from './mention-search.svelte.ts';
import type { TypedText } from './typed-mentions.ts';

/** What the offer reads of a key, and how it keeps the key from the field. */
export type Key = Pick<
	KeyboardEvent,
	'key' | 'isComposing' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey' | 'preventDefault'
>;

/** Whether a key is pressed by itself. Those of a composition are the input method's. */
function isAlone({ isComposing, shiftKey, ctrlKey, altKey, metaKey }: Key): boolean {
	return !(isComposing || shiftKey || ctrlKey || altKey || metaKey);
}

/**
 * The entities offered in one field for the @ at the caret, and the one that is selected.
 *
 * Nothing is selected until the user goes to it with a key, and nothing again once they type
 * on: so Enter breaks the line unless they chose otherwise.
 */
export class MentionOffer {
	readonly #search: MentionSearch;
	readonly #choose: (entity: Entity, query: MentionQuery) => void;
	/** The entity gone to by key, which a newer answer may leave out. */
	#wanted: string | undefined = $state();
	/** Where the @ stands for which the user closed the offer. */
	#closedFor: number | undefined;

	/**
	 * @param search - Finds the entities, for this field alone.
	 * @param choose - Puts the entity in the text, in place of the @ and what is typed after it.
	 */
	constructor(search: MentionSearch, choose: (entity: Entity, query: MentionQuery) => void) {
		this.#search = search;
		this.#choose = choose;
	}

	/** The entities to offer, the best first; none while the offer is closed. */
	get entities(): readonly Entity[] {
		return this.#search.entities;
	}

	/** The one that is selected, if any. */
	get selected(): Entity | undefined {
		return this.entities.find(({ id }) => id === this.#wanted);
	}

	/** Take what the field holds after an input. */
	typed(text: TypedText, selected: Selected): void {
		this.#wanted = undefined;
		if (!this.#isClosedAt(text, selected)) this.#search.typed(text, selected);
	}

	/** Take that the caret may have moved. */
	moved(text: TypedText, selected: Selected): void {
		if (!this.#isClosedAt(text, selected)) this.#search.moved(text, selected);
	}

	/**
	 * Take a key before the field does: the arrows go through the entities, Enter and Tab
	 * choose the selected one, and Esc closes the offer. A key it uses does nothing else.
	 */
	pressed(event: Key): void {
		if (this.entities.length === 0 || !isAlone(event)) return;
		const act = this.#actOf(event.key);
		if (!act) return;
		event.preventDefault();
		act();
	}

	/** Choose one of the entities, as by a tap on it. */
	choose(entity: Entity): void {
		const { query } = this.#search;
		if (!query) return;
		this.stop();
		this.#choose(entity, query);
	}

	/** Offer nothing any more, until the next input, as when the field loses focus. */
	stop(): void {
		this.#wanted = undefined;
		this.#search.stop();
	}

	#actOf(key: string): (() => void) | undefined {
		const { selected } = this;
		switch (key) {
			case 'ArrowDown':
				return () => {
					this.#go(1);
				};
			case 'ArrowUp':
				return () => {
					this.#go(-1);
				};
			case 'Escape':
				return () => {
					this.#close();
				};
			case 'Enter':
			case 'Tab':
				return (
					selected &&
					(() => {
						this.choose(selected);
					})
				);
			default:
				return undefined;
		}
	}

	/** Goes to the next entity or the one before; past either end to the other. */
	#go(step: 1 | -1): void {
		const { entities, selected } = this;
		// With none selected, down goes to the first, and up to the last.
		const before = step === 1 ? -1 : 0;
		const from = selected ? entities.indexOf(selected) : before;
		this.#wanted = entities.at((from + step) % entities.length)?.id;
	}

	#close(): void {
		this.#closedFor = this.#search.query?.at;
		this.stop();
	}

	/** Whether the user closed the offer for the @ at the caret. It is forgotten once the caret is at none, or at another. */
	#isClosedAt(text: TypedText, selected: Selected): boolean {
		if (this.#closedFor === undefined) return false;
		if (queryAt(text, selected)?.at === this.#closedFor) return true;
		this.#closedFor = undefined;
		return false;
	}
}
