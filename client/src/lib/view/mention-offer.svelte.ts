// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What a field offers for an @ that is typed in it: which entities, which of them is
// selected, and what its keys do then (docs/design/look.md, Choosing what an @ means).

import { createContext } from 'svelte';
import type { Api, Entity, List } from '#lib/api/client.ts';
import { TitleMatches } from '#lib/title-matches.svelte.ts';
import {
	MentionSearch,
	queryAt,
	type KnownCampaign,
	type MentionQuery,
	type Selected
} from './mention-search.svelte.ts';
import type { TypedText } from './typed-mentions.ts';

/** Where the fields of a page get what they offer. */
export interface MentionSource {
	readonly api: Api;
	/**
	 * What the page knows of the campaign, asked at each use; nothing while nothing is to be
	 * offered, as once the login has ended.
	 */
	readonly known: () =>
		(Omit<KnownCampaign, 'lists'> & { readonly lists: readonly List[] }) | undefined;
}

/**
 * What the page sets for every field in it, whatever stands between them
 * (docs/design/architecture.md, Client). A page that sets none has fields that offer nothing.
 */
export const [mentionSource, setMentionSource, hasMentionSource] = createContext<MentionSource>();

/**
 * Makes the offer of a field, as its component starts.
 *
 * @param choose - Puts the entity in the text, in place of the @ and what is typed after it.
 * @returns The offer; none where the page has set no source.
 */
export function offerHere(
	choose: (entity: Entity, query: MentionQuery) => void
): MentionOffer | undefined {
	if (!hasMentionSource()) return undefined;
	const { api, known } = mentionSource();
	return new MentionOffer(new MentionSearch(new TitleMatches(api), known), choose);
}

/** How many offers were made, to give each an id of its own. */
let made = 0;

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
	/** The id of the list that shows it. */
	readonly id = `mentions-${String(++made)}`;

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

	/**
	 * How much there is to choose from; 0 while the offer is closed. Whatever shows the offer,
	 * makes room for it or gives it keys asks this, and not how many entities there are. Only
	 * the line above the list says that.
	 */
	get size(): number {
		return this.entities.length;
	}

	/** The one that is selected, if any. */
	get selected(): Entity | undefined {
		return this.entities.find(({ id }) => id === this.#wanted);
	}

	/** The @ it is for, with what is typed after it; none while nobody is typing one. */
	get query(): MentionQuery | undefined {
		return this.#search.query;
	}

	/** Gives the id of an entity's row in the list. */
	rowId({ id }: Entity): string {
		return `${this.id}-${id}`;
	}

	/**
	 * What the field says of the list to a screen reader. A text area can be no `combobox`, so
	 * it has no `aria-expanded`: what it controls is there or not.
	 */
	get attributes() {
		return {
			'aria-autocomplete': 'list',
			'aria-haspopup': 'listbox',
			'aria-controls': this.size > 0 ? this.id : undefined,
			'aria-activedescendant': this.selected && this.rowId(this.selected)
		} as const;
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
		if (this.size === 0 || !isAlone(event)) return;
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
