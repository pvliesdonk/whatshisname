// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What a field offers for an @ that is typed in it: which entities, in which lists a new one
// can be made, what of that is selected, and what its keys do then (docs/design/look.md,
// Choosing what an @ means).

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
import type { Mentionable, TypedText } from './typed-mentions.ts';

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
 * @param choose - Puts the choice in the text, in place of the @ and what is typed after it.
 * @returns The offer; none where the page has set no source.
 */
export function offerHere(
	choose: (chosen: Mentionable, query: MentionQuery) => void
): MentionOffer | undefined {
	if (!hasMentionSource()) return undefined;
	const { api, known } = mentionSource();
	const search = new MentionSearch(new TitleMatches(api), known);
	return new MentionOffer(search, () => known()?.lists ?? [], choose);
}

/** One thing to choose: an entity, or a list in which to make a new one of what is typed. */
export type MentionOption = Entity | List;

/** Whether it is an entity, and not a list to make one in. */
function isEntity(option: MentionOption): option is Entity {
	return 'list_id' in option;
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
 * What is offered in one field for the @ at the caret, and what of it is selected: the
 * entities, and after them the lists in which what is typed can become a new one.
 *
 * Nothing is selected until the user goes to it with a key, and nothing again once they type
 * on: so Enter breaks the line unless they chose otherwise.
 */
export class MentionOffer {
	/** The id of the list that shows it. */
	readonly id = `mentions-${String(++made)}`;

	readonly #search: MentionSearch;
	readonly #inUse: () => readonly List[];
	readonly #choose: (chosen: Mentionable, query: MentionQuery) => void;
	/** The row gone to by key, which a newer answer may leave out. */
	#wanted: string | undefined = $state();
	/** Where the @ stands for which the user closed the offer. */
	#closedFor: number | undefined;

	/**
	 * @param search - Finds the entities, for this field alone.
	 * @param inUse - Gives the campaign's lists in use, in its order, asked at each use.
	 * @param choose - Puts the choice in the text, in place of the @ and what is typed after it.
	 */
	constructor(
		search: MentionSearch,
		inUse: () => readonly List[],
		choose: (chosen: Mentionable, query: MentionQuery) => void
	) {
		this.#search = search;
		this.#inUse = inUse;
		this.#choose = choose;
	}

	/** The entities to offer, the best first; none while the offer is closed. */
	get entities(): readonly Entity[] {
		return this.#search.entities;
	}

	/** The title that a new entity would get: always that of what is typed now. None while no entity can be made of it. */
	get newTitle(): string | undefined {
		return this.#search.newTitle;
	}

	/** The lists in which a new entity can be made; none while there is no title for one. */
	get lists(): readonly List[] {
		return this.newTitle === undefined ? [] : this.#inUse();
	}

	/** All there is to choose from, in the order in which the arrows go through it. */
	get #options(): readonly MentionOption[] {
		return [...this.entities, ...this.lists];
	}

	/**
	 * How much there is to choose from; 0 while the offer is closed. Whatever shows the offer,
	 * makes room for it or gives it keys asks this, and not how many entities there are. Only
	 * the line above the list says that.
	 */
	get size(): number {
		return this.#options.length;
	}

	/** The one that is selected, if any. */
	get selected(): MentionOption | undefined {
		return this.#options.find((option) => this.rowId(option) === this.#wanted);
	}

	/** The @ it is for, with what is typed after it; none while nobody is typing one. */
	get query(): MentionQuery | undefined {
		return this.#search.query;
	}

	/** Gives the id of the row of an entity, or of a list to make one in. */
	rowId(option: MentionOption): string {
		return `${this.id}-${isEntity(option) ? 'entity' : 'list'}-${option.id}`;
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
	 * Take a key before the field does: the arrows go through what is offered, Enter and Tab
	 * choose what is selected, and Esc closes the offer. A key it uses does nothing else.
	 */
	pressed(event: Key): void {
		if (this.size === 0 || !isAlone(event)) return;
		const act = this.#actOf(event.key);
		if (!act) return;
		event.preventDefault();
		act();
	}

	/** Choose an entity, or to make one in a list of what is typed now, as by a tap on it. */
	choose(option: MentionOption): void {
		const { query, newTitle } = this.#search;
		const chosen = isEntity(option) ? option : newTitle && { list: option.id, title: newTitle };
		if (!query || !chosen) return;
		this.stop();
		this.#choose(chosen, query);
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

	/** Goes to the next row or the one before; past either end to the other. */
	#go(step: 1 | -1): void {
		const rows = this.#options.map((option) => this.rowId(option));
		const { selected } = this;
		// With none selected, down goes to the first, and up to the last.
		const before = step === 1 ? -1 : 0;
		const from = selected ? rows.indexOf(this.rowId(selected)) : before;
		this.#wanted = rows.at((from + step) % rows.length);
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
