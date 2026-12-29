// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// An entry as the panel shows it, from the API's own shape, its text as the panel
// lays it out, and an entry's text elsewhere. The text comes as parts, plain text and mentions; a blank
// line in a text part ends a paragraph (types.ts).

import type { Entity, Entry } from '#lib/api/client.ts';
import { cut } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import type { EntryPart, EntryView } from './types.ts';

/**
 * What can be a mention. The brackets around it cannot be in an identifier, so what looks
 * like the start of one takes nothing of a mention after it.
 */
const MENTION = /@\[e:([^[\]]+)\]/g;

/** An identifier as the API writes one, which is what makes `@[e:…]` a mention to the server. */
const IDENTIFIER = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Gives an entry of the API's as the panel shows it.
 *
 * Its text is exactly as typed but for the blanks at its ends, which would show as
 * empty lines, and with each mention as a part of its own. A writer who had no member in
 * the campaign has no name there, and is named as such, so that nobody is left out unseen.
 *
 * Args:
 *     entry: The entry, as the server gives it.
 *
 * Returns:
 *     Its session's number, its writers' names in their order (`namesOf`), and its text.
 */
export function entryView({
	session_number,
	text,
	mentioned_entities,
	written_by
}: Entry): EntryView {
	return {
		session: session_number,
		writtenBy: namesOf(written_by),
		// The server names every entity it knows of, so what mentions anything else is text
		// (docs/design/api.md, A journal).
		parts: partsOf(text.trim(), titlesOf(mentioned_entities))
	};
}

/**
 * Names those who wrote an entry. The server gives a user once for each member they had, and
 * those can have one name, which then shows once. Two users of one name show both.
 */
function namesOf(writers: Entry['written_by']): string[] {
	const names = new Map<string, string>();
	for (const { user_id, name } of writers) {
		const shown = name ?? m.entry_writer_without_member();
		names.set(`${user_id} ${shown}`, shown);
	}
	return [...names.values()];
}

/**
 * Cuts an entry's text at its mentions, for a text that has no titles beside it.
 *
 * An entity that the campaign's last read does not have, as one that someone else added
 * since, is named in general words: its identifier says nothing to a reader. One that the
 * save of the text makes has the title it was given, until the campaign's read has it.
 *
 * Args:
 *     text: The text as it is stored, or as the browser has it.
 *     entities: The campaign's entities, as far as they are read.
 *
 * Returns:
 *     Its parts, with everything but the mentions as it stands in the text.
 */
export function partsAmong(text: string, entities: readonly Titled[]): EntryPart[] {
	const titleOf = titlesOf(entities);
	const titleOrWords: TitleOf = (id) =>
		titleOf(id) ?? (IDENTIFIER.test(id) ? m.mention_not_read() : undefined);
	return cut(text).flatMap((part) => {
		if (typeof part === 'string') return partsOf(part, titleOrWords);
		const { token, title, entity } = part;
		if (entity === undefined) return [{ newMention: { token, title, isMade: false } }];
		return [{ newMention: { token, title: titleOf(entity) ?? title, isMade: true } }];
	});
}

type Titled = Pick<Entity, 'id' | 'title'>;
type TitleOf = (id: string) => string | undefined;

function titlesOf(entities: readonly Titled[]): TitleOf {
	const titles = new Map(entities.map(({ id, title }) => [id, title]));
	return (id) => titles.get(id);
}

/** Cuts a text at each mention that has a title. */
function partsOf(text: string, titleOf: TitleOf): EntryPart[] {
	const parts: EntryPart[] = [];
	let from = 0;
	for (const { 0: token, 1: id = '', index } of text.matchAll(MENTION)) {
		const title = titleOf(id);
		if (title === undefined) continue;
		if (index > from) parts.push({ text: text.slice(from, index) });
		parts.push({ mention: { id, title } });
		from = index + token.length;
	}
	if (from < text.length) parts.push({ text: text.slice(from) });
	return parts;
}

/**
 * Splits an entry's parts into its paragraphs, at each blank line.
 *
 * A text part that holds a blank line is cut there, so a paragraph can end in
 * the middle of a part and a mention stays in the paragraph it was written in.
 * A single line break stays inside its paragraph. A paragraph left empty, by a
 * blank line at the start or end or two in a row, is left out.
 *
 * Args:
 *     parts: The entry's text, as the server gives it.
 *
 * Returns:
 *     The paragraphs in order, each a run of parts.
 */
export function paragraphs(parts: readonly EntryPart[]): EntryPart[][] {
	const result: EntryPart[][] = [];
	let current: EntryPart[] = [];
	for (const part of parts) {
		if (!('text' in part)) {
			current.push(part);
			continue;
		}
		const [first = '', ...rest] = part.text.split(/\n\s*\n/);
		if (first !== '') current.push({ text: first });
		for (const piece of rest) {
			result.push(current);
			current = piece === '' ? [] : [{ text: piece }];
		}
	}
	result.push(current);
	return result.filter((paragraph) => paragraph.length > 0);
}
