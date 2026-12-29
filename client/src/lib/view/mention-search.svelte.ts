// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is typed after an @ in a field, the entities it can mean, and the title it
// gives a new one (docs/design/look.md, What is typed after an @). Which titles
// match is the server's to say.

import type { Entity, List } from '#lib/api/client.ts';
import { LONGEST_TYPED, type TitleMatches } from '#lib/title-matches.svelte.ts';
import type { TypedText } from './typed-mentions.ts';

/** How many entities a bare @ offers: as many as the server gives at most for a text. */
const MOST_OFFERED = 20;

/** How many words a new entity can be made of at most: a longer text is taken for a sentence, not a name. */
const MOST_WORDS = 6;

/** An @ that can start a mention, with what stands before it: nothing, a blank or an opening sign. */
const START = /(?<=^|[\s\p{Ps}\p{Pi}"'¿¡])@/gu;

/** What ends the text after an @: a line break, closing punctuation, or a blank right after the @. */
const END = /(?:^\s)|[\n\r.,;:!?)\]}"”“»]/u;

/**
 * A letter or a digit. A text with none is looked for in another way than one that goes on with
 * some. Not a modifier letter, such as the ʻokina: the server reads some of those as signs.
 */
const WORD = /[\p{Lu}\p{Ll}\p{Lt}\p{Lo}\p{N}]/u;

/** The text after an @, up to the caret. */
export interface MentionQuery {
	/** Where the @ stands, as the field counts its characters. */
	readonly at: number;
	/** What is typed after it, the blanks in it included; empty for a bare @. */
	readonly typed: string;
}

/** Where a text area has its caret, or what is selected in it. */
export type Selected = Pick<HTMLTextAreaElement, 'selectionStart' | 'selectionEnd'>;

/** The campaign as the page last read it. */
export interface KnownCampaign {
	readonly campaign: string;
	/** Its lists in use. An entity in another one is on no screen, and is not offered either. */
	readonly lists: readonly Pick<List, 'id'>[];
	/** Its entities, most recently changed first. */
	readonly entities: readonly Entity[];
}

/**
 * Finds what is typed after an @ at the caret.
 *
 * Args:
 *     text: What the field shows. The @ of a mention there starts nothing, and no text goes
 *         on past a mention.
 *     selected: Where the caret is.
 *
 * Returns:
 *     The nearest @ before the caret that can start a mention, with the text after it; nothing
 *     without one, once that text has ended, or while letters are selected.
 */
export function queryAt(
	{ shown, mentions }: TypedText,
	{ selectionStart: caret, selectionEnd }: Selected
): MentionQuery | undefined {
	if (caret !== selectionEnd) return undefined;
	const from = mentions.findLast(({ start }) => start < caret)?.end ?? 0;
	const at = [...shown.slice(0, caret).matchAll(START)].at(-1)?.index;
	if (at === undefined || at < from) return undefined;
	const typed = shown.slice(at + 1, caret);
	return END.test(typed) ? undefined : { at, typed };
}

/**
 * Gives the title of the entity that a typed text can become. The rules for which texts can
 * belong here.
 *
 * @param typed - What is typed after an @.
 * @returns The text, without blanks at its ends and with one space for a run of them; nothing
 *     for one without a letter or a digit, of too many words, or longer than the server can
 *     be asked about. A word is what stands between blanks and has a letter or a digit.
 */
function titleFrom(typed: string): string | undefined {
	const title = typed.trim().replaceAll(/\s+/g, ' ');
	const words = title.split(' ').filter((part) => WORD.test(part)).length;
	const isName = words > 0 && words <= MOST_WORDS;
	return isName && Array.from(title).length <= LONGEST_TYPED ? title : undefined;
}

/**
 * Follows what is typed after an @ in one field, and holds the entities it can mean.
 *
 * Typing starts it, and a caret that is moved ends it: an @ in a text that was there already
 * asks nothing until someone types behind it.
 */
export class MentionSearch {
	/** What is typed after the @; none while nobody is typing one. */
	query: MentionQuery | undefined = $state.raw();

	readonly #matches: TitleMatches;
	readonly #known: () => KnownCampaign | undefined;

	/**
	 * @param matches - Asks the server, for this search alone.
	 * @param known - What the page knows of the campaign, asked each time; nothing while
	 *     nothing is to be offered.
	 */
	constructor(matches: TitleMatches, known: () => KnownCampaign | undefined) {
		this.#matches = matches;
		this.#known = known;
	}

	/** The entities it can mean, the best first. */
	get entities(): readonly Entity[] {
		return this.#matches.entities.filter((entity) => this.#isShown(entity));
	}

	/**
	 * The title that what is typed now gives a new entity. There is none until the server has
	 * answered for this @, nor after a request that failed until it answers again, unless
	 * nothing matched a beginning of the text. While an answer is under way the entities can
	 * be those of the text before; the title never is.
	 */
	get newTitle(): string | undefined {
		if (!this.#known() || !this.query) return undefined;
		const { typed } = this.query;
		const may = this.#matches.answered || this.#isKnownToMatchNothing(typed);
		return may ? titleFrom(typed) : undefined;
	}

	/** Take what the field holds after an input, also one in the middle of a composition. */
	typed(text: TypedText, selected: Selected): void {
		const known = this.#known();
		const query = known && queryAt(text, selected);
		if (!known || !query) {
			this.stop();
			return;
		}
		// Some inputs change nothing, as one that ends a composition.
		if (this.#isAt(query)) return;
		if (query.at !== this.query?.at) this.#matches.stop();
		this.query = query;
		this.#look(known, query.typed);
	}

	/** Take that the caret may have moved. It has not when it is where the last input left it. */
	moved(text: TypedText, selected: Selected): void {
		if (this.query && !this.#isAt(queryAt(text, selected))) this.stop();
	}

	/** Look for nothing any more, until the next input. */
	stop(): void {
		this.query = undefined;
		this.#matches.stop();
	}

	#isAt(query: MentionQuery | undefined): boolean {
		return query?.at === this.query?.at && query?.typed === this.query?.typed;
	}

	#look({ campaign, entities }: KnownCampaign, typed: string): void {
		if (typed === '')
			this.#matches.show(entities.filter((each) => this.#isShown(each)).slice(0, MOST_OFFERED));
		else if (this.#isKnownToMatchNothing(typed)) this.#matches.show([]);
		else this.#matches.ask(campaign, typed);
	}

	/** Whether this goes on from a text that nothing matched, as a sentence does. More letters only leave fewer titles. */
	#isKnownToMatchNothing(typed: string): boolean {
		const { unmatched } = this.#matches;
		return unmatched !== undefined && WORD.test(unmatched) && typed.startsWith(unmatched);
	}

	#isShown({ list_id }: Entity): boolean {
		return this.#known()?.lists.some(({ id }) => id === list_id) ?? false;
	}
}
