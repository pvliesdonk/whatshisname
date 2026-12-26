// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// An entry as the panel shows it, from the API's own shape, and its text as the
// panel lays it out. The text comes as parts, plain text and mentions; a blank
// line in a text part ends a paragraph (types.ts).

import type { Entity, Entry } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import type { EntryPart, EntryView } from './types.ts';

/**
 * What can be a mention. The brackets around it cannot be in an identifier, so what looks
 * like the start of one takes nothing of a mention after it.
 */
const MENTION = /@\[e:([^[\]]+)\]/g;

/**
 * Gives an entry of the API's as the panel shows it.
 *
 * Its text is exactly as typed but for the blanks at its ends, which would show as
 * empty lines, and with each mention as a part of its own. A writer without a member in
 * the campaign has no name there, and is named as such, so that nobody is left out unseen.
 *
 * Args:
 *     entry: The entry, as the server gives it.
 *
 * Returns:
 *     Its session's number, its writers' names in their order, and its text.
 */
export function entryView({
	session_number,
	text,
	mentioned_entities,
	written_by
}: Entry): EntryView {
	return {
		session: session_number,
		writtenBy: written_by.map(({ name }) => name ?? m.entry_writer_without_member()),
		parts: partsOf(text.trim(), mentioned_entities)
	};
}

/**
 * Cuts a text at its mentions of these entities, which are all that the server knows of.
 * What looks like a mention of anything else is text (docs/design/storage.md, Mentions in a text).
 */
function partsOf(text: string, mentioned: readonly Pick<Entity, 'id' | 'title'>[]): EntryPart[] {
	const titles = new Map(mentioned.map(({ id, title }) => [id, title]));
	const parts: EntryPart[] = [];
	let from = 0;
	for (const { 0: token, 1: id = '', index } of text.matchAll(MENTION)) {
		const title = titles.get(id);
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
		if ('mention' in part) {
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
