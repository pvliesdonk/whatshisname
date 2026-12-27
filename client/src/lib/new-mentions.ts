// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Mentions of entities that are made by the save of the text that mentions them. Until that
// save the browser's text has all there is to know of such an entity in a token of its own:
// its list and its title. Only this module knows the form of that token.

import type { Entity, Entry, NewEntities } from '#lib/api/client.ts';

/**
 * The token: `@[new:<list>](<title>)`, and `@[new:<list>](<title>:<entity>)` once the entity
 * is made. It begins as the server's own token for an entity that comes with the request, so
 * the server refuses a text that still has one, as an older version of the page in another
 * tab would send it, and stores none (docs/design/look.md, An entity that is still to be made).
 */
const TOKEN = /@\[new:([\w-]{1,64})\]\(([^\s()[\]:]+)(?::([^\s()[\]:]+))?\)/g;

/** What is stored of an entry's text: the words, and the entities they mention. */
export type StoredText = Pick<Entry, 'text' | 'mentioned_entities'>;

/** A mention of an entity, of which the server only has to make those without an `entity`. */
interface NewMention {
	/** The id of the list. */
	readonly list: string;
	readonly title: string;
	/** The id of the entity, once it is made. */
	readonly entity?: string | undefined;
}

/**
 * What became of entities that a text was to make, by the token of each: its id, or
 * `undefined` for one that was made and that nothing tells from another. One that is not in
 * here is still to be made.
 */
export type Made = ReadonlyMap<string, string | undefined>;

/**
 * Give what stands for a mention of an entity that is still to be made.
 *
 * @param list - The id of the list it goes into.
 * @param title - Its title, which is not blank. Half of a character that takes two code units
 *     is replaced, since no request can hold it.
 * @returns The token, the same for the same list and title: one entity, however often it is mentioned.
 */
export function newMention(list: string, title: string): string {
	return tokenOf({ list, title });
}

function tokenOf({ list, title, entity }: NewMention): string {
	const written = encodeURIComponent(title.toWellFormed())
		.replaceAll('(', '%28')
		.replaceAll(')', '%29');
	const parts = entity === undefined ? written : `${written}:${entity}`;
	return `@[new:${list}](${parts})`;
}

/** The title a token has; `undefined` when it cannot be read, or is blank, which no entity's is. */
function titleIn(written: string): string | undefined {
	try {
		const title = decodeURIComponent(written);
		return title.trim() === '' ? undefined : title;
	} catch {
		return undefined;
	}
}

/** A mention as it stands in a text, with the very letters of its token. */
interface FoundMention extends NewMention {
	readonly token: string;
}

/**
 * Cut a text at its tokens.
 *
 * @param text - The text, as the browser has it.
 * @returns The text around the tokens, and what each token says. What only looks like one is
 *     plain text.
 */
export function cut(text: string): (string | FoundMention)[] {
	const parts: (string | FoundMention)[] = [];
	let from = 0;
	for (const { 0: token, 1: list = '', 2: written = '', 3: entity, index } of text.matchAll(
		TOKEN
	)) {
		const title = titleIn(written);
		if (title === undefined) continue;
		parts.push(text.slice(from, index), { token, list, title, entity });
		from = index + token.length;
	}
	return [...parts, text.slice(from)];
}

/**
 * Tell whether a name chosen again is the entity that a token stands for: in the same list,
 * and the same once both are in capitals. It is that entity also once it is made.
 *
 * @param token - The token of any mention, also of an entity that was there already.
 * @param list - The id of the list chosen.
 * @param title - The title chosen.
 */
export function isNewMentionOf(token: string, list: string, title: string): boolean {
	return cut(token).some(
		(part) =>
			typeof part !== 'string' &&
			part.list === list &&
			inCapitals(part.title) === inCapitals(title.toWellFormed())
	);
}

/**
 * Give a title in capitals, to compare (docs/design/look.md, An entity that is still to be
 * made). Small letters first: ẞ is a capital already, and only its small ß becomes SS. An
 * accent can be a character of its own, which NFC joins to its letter.
 */
function inCapitals(title: string): string {
	return title.toLowerCase().toUpperCase().normalize('NFC');
}

/**
 * Tell what became of the entity of a mention, also when it was made of the name in other
 * capitals.
 *
 * @returns The mention by the title it was made of, with the id of its entity, or without one
 *     where nothing tells which that is; `undefined` for an entity that is still to be made.
 */
function outcomeOf({ list, title }: NewMention, made: Made): NewMention | undefined {
	const exact = tokenOf({ list, title });
	const token = made.has(exact)
		? exact
		: [...made.keys()].find((each) => isNewMentionOf(each, list, title));
	if (token === undefined) return undefined;
	const found = cut(token).find((part) => typeof part !== 'string');
	return { list, title: found?.title ?? title, entity: made.get(token) };
}

/** The mentions in some texts of entities that are still to be made. */
function toMakeIn(texts: readonly string[]): NewMention[] {
	return texts
		.flatMap(cut)
		.filter((part) => typeof part !== 'string')
		.filter(({ entity }) => entity === undefined);
}

/** Whether a text mentions an entity that is still to be made. */
export function makesEntities(text: string): boolean {
	return toMakeIn([text]).length > 0;
}

/**
 * Give a text as the server takes it, with the entities it has to make. The same text gives
 * the same each time, so that a repeat is known as one.
 *
 * @param text - The text, as the browser has it.
 * @returns The text and the entities, each once; no `new_entities` at all without any, as the
 *     server wants it.
 */
export function asSent(text: string): { text: string; new_entities?: NewEntities } {
	const entities = new Map<string, NewEntities[number]>();
	let number = 0;
	const keyFor = (): string => {
		// A key that is typed in the text by hand would mention this entity too.
		do number += 1;
		while (text.includes(`@[new:${String(number)}]`));
		return String(number);
	};
	const sent = cut(text).map((part) => {
		if (typeof part === 'string') return part;
		if (part.entity !== undefined) return `@[e:${part.entity}]`;
		const token = tokenOf(part);
		const entity = entities.get(token) ?? {
			key: keyFor(),
			list_id: part.list,
			title: part.title
		};
		entities.set(token, entity);
		return `@[new:${entity.key}]`;
	});
	const new_entities = [...entities.values()];
	return { text: sent.join(''), ...(new_entities.length > 0 && { new_entities }) };
}

/**
 * Give a text once some of the entities it was to make are there, so that they are not made again.
 *
 * @param text - The text, as the browser has it.
 * @param made - What became of them.
 * @returns The text, in which each that is known has its id, and one that nothing tells from
 *     another is the plain letters of its mention.
 */
export function withMade(text: string, made: Made): string {
	return cut(text)
		.map((part) => {
			if (typeof part === 'string') return part;
			const outcome = part.entity === undefined ? outcomeOf(part, made) : undefined;
			if (!outcome) return tokenOf(part);
			return outcome.entity === undefined ? `@${part.title}` : tokenOf(outcome);
		})
		.join('');
}

/** The titles, each once, of what `withMade` leaves as plain letters in a text. */
export function unlinkedIn(text: string, made: Made): readonly string[] {
	const unlinked = toMakeIn([text]).filter((mention) => {
		const outcome = outcomeOf(mention, made);
		return outcome !== undefined && outcome.entity === undefined;
	});
	return [...new Set(unlinked.map(({ title }) => title))];
}

/** Every entity that a text did make, with what is `known` of some: nothing tells which the others are. */
export function madeIn(text: string, known: Made = new Map()): Made {
	return new Map([
		...toMakeIn([text]).map((mention) => [tokenOf(mention), undefined] as const),
		...known
	]);
}

/**
 * Tell which entities a text made, from the journal it was added to. An entry has the text as
 * it was sent, with an empty line before what comes next (docs/design/storage.md), and an id
 * in place of each new entity.
 *
 * @param text - The text, as the browser had it when it was sent.
 * @param journal - The entries.
 * @returns What it made; `undefined` when the text is in no entry with the titles it gave.
 */
export function madeBy(text: string, journal: readonly StoredText[]): Made | undefined {
	const parts = cut(`\n\n${text}\n\n`).map((part) =>
		typeof part !== 'string' && part.entity !== undefined ? `@[e:${part.entity}]` : part
	);
	const found = journal.flatMap((entry) => readIn(entry, parts));
	if (found.length === 0) return undefined;
	const made = new Map<string, string | undefined>();
	for (const [token, entity] of found.flatMap((each) => [...each])) {
		// The same words twice, about two entities of one title: nothing tells which was this text.
		made.set(token, made.has(token) && made.get(token) !== entity ? undefined : entity);
	}
	return made;
}

/** The entities that a text can have made, for each place in an entry where it can stand. */
function readIn(entry: StoredText, parts: readonly (string | NewMention)[]): Map<string, string>[] {
	const stored = `\n\n${entry.text}\n\n`;
	const titles = new Map(entry.mentioned_entities.map(({ id, title }) => [id, title]));
	const start = typeof parts[0] === 'string' ? parts[0] : '';
	const found: Map<string, string>[] = [];
	for (let at = stored.indexOf(start); at !== -1; at = stored.indexOf(start, at + 1)) {
		const made = readAt(stored.slice(at), parts, titles);
		if (made) found.push(made);
	}
	return found;
}

/** The entities mentioned at the start of a stored text in place of the new ones, if it starts with these parts. */
function readAt(
	stored: string,
	parts: readonly (string | NewMention)[],
	titles: ReadonlyMap<string, string>
): Map<string, string> | undefined {
	const made = new Map<string, string>();
	let rest = stored;
	for (const part of parts) {
		if (typeof part === 'string') {
			if (!rest.startsWith(part)) return undefined;
			rest = rest.slice(part.length);
			continue;
		}
		const token = tokenOf(part);
		const [mention, id] = /^@\[e:([^[\]]+)\]/.exec(rest) ?? [];
		if (mention === undefined || id === undefined || titles.get(id) !== part.title)
			return undefined;
		if ((made.get(token) ?? id) !== id) return undefined;
		made.set(token, id);
		rest = rest.slice(mention.length);
	}
	return made;
}

/**
 * Tell which entities some texts made, from all that a campaign has, where no journal has
 * the text any more: the one of the same title in the same list.
 *
 * @param texts - The texts, as the browser had them when they were sent.
 * @param entities - The campaign's entities.
 * @returns What they made. One that no entity fits is not in it.
 */
export function madeAmong(texts: readonly string[], entities: readonly Entity[]): Made {
	const made = new Map<string, string | undefined>();
	for (const mention of toMakeIn(texts)) {
		const [first, ...more] = entities.filter(
			({ list_id, title }) => list_id === mention.list && title === mention.title
		);
		if (first) made.set(tokenOf(mention), more.length > 0 ? undefined : first.id);
	}
	return made;
}
