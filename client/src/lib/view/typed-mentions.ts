// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A text with mentions as a field shows it. A text area holds letters only, so what is a
// mention among them is kept beside them: which characters they are, and the token they stand
// for in the stored text. An edit is read from the text before and after it, not from what the
// event says it did, which differs between browsers (docs/design/reference/text-input-events.md).

import type { Attachment } from 'svelte/attachments';
import type { Entity } from '#lib/api/client.ts';
import { partsAmong } from './entry.ts';

/** A mention among the characters of a field, from `start` up to `end`, as the field counts them. */
export interface TypedMention {
	/** What stands for the mention in the stored text. */
	readonly token: string;
	readonly start: number;
	readonly end: number;
}

/** What a field shows, and its mentions in the order in which they stand there. */
export interface TypedText {
	readonly shown: string;
	readonly mentions: readonly TypedMention[];
}

/** What the text area gets that shows such a text (MentionLayer.svelte). */
export interface FieldInLayer {
	/** The letters to show, and to change: `bind:value={shown.value}`. */
	value: string;
	/** The same letters, with those that are a mention. */
	readonly typed: TypedText;
	/** For the text area, as `{@attach shown.attach}`. */
	readonly attach: Attachment<HTMLTextAreaElement>;
}

/**
 * Gives a mention as a field shows it.
 *
 * Args:
 *     title: The entity's title. It can hold anything; a line break in it would break the
 *         line in the field, so it is on one line here, as everywhere else it is shown.
 *
 * Returns:
 *     The letters that are the mention.
 */
export function mentionLabel(title: string): string {
	return `@${title.trim().replace(/\s+/g, ' ')}`;
}

/**
 * Gives a stored text as a field shows it.
 *
 * Args:
 *     stored: The text, as it is stored or was sent. Its line breaks become the ones a text
 *         area has, since the characters are counted in what the field holds.
 *     entities: The entities whose titles are known. One that is not among them is shown in
 *         general words, and still stands for what it did.
 *
 * Returns:
 *     The text to show, with its mentions.
 */
export function typedText(
	stored: string,
	entities: readonly Pick<Entity, 'id' | 'title'>[]
): TypedText {
	let shown = '';
	const mentions: TypedMention[] = [];
	for (const part of partsAmong(stored, entities)) {
		if ('mention' in part) {
			const { id, title } = part.mention;
			const start = shown.length;
			shown += mentionLabel(title);
			mentions.push({ token: `@[e:${id}]`, start, end: shown.length });
		} else {
			shown += part.text.replace(/\r\n?/g, '\n');
		}
	}
	return { shown, mentions };
}

/**
 * Gives what a field shows as it is to be stored.
 *
 * Args:
 *     typed: The text and its mentions. What was typed is taken as it stands, also when it
 *         is written like a token: the stored form has no way to say that it is not one.
 *
 * Returns:
 *     The text, with its token for each mention.
 */
export function storedText({ shown, mentions }: TypedText): string {
	let stored = '';
	let from = 0;
	for (const { token, start, end } of mentions) {
		stored += shown.slice(from, start) + token;
		from = end;
	}
	return stored + shown.slice(from);
}

/**
 * Tells which mentions are left after the user changed the text in a field.
 *
 * A mention before or after the change stays, and moves along. One of whose letters any was
 * taken away or parted from the next ends: its letters are plain text from then on. No letters
 * become a mention here, whatever they spell.
 *
 * A change in two places at once is read as one from the first to the last, so the mentions
 * between them end too. WebKit reports one when letters are dragged within the field.
 *
 * Args:
 *     before: The text before the change, with its mentions.
 *     shown: What the field holds now.
 *     caret: Where its selection ends now, which tells which of two equal letters is new.
 *
 * Returns:
 *     What the field holds now, with the mentions that are left.
 */
export function afterInput(before: TypedText, shown: string, caret: number): TypedText {
	if (shown === before.shown) return before;
	const { start, end } = replacedIn(before.shown, shown, caret);
	const longer = shown.length - before.shown.length;
	const mentions = before.mentions.flatMap((mention) => {
		if (mention.end <= start) return [mention];
		if (mention.start < end) return [];
		return [{ ...mention, start: mention.start + longer, end: mention.end + longer }];
	});
	return { shown, mentions };
}

/** Finds the characters of `before` that an edit replaced to give `after`. */
function replacedIn(before: string, after: string, caret: number): { start: number; end: number } {
	// An edit leaves the caret behind what it put in, so all that follows it was there before.
	// Where that does not hold, as in the middle of a composition, the letters alone decide.
	const kept = after.slice(caret);
	const known = caret <= after.length && before.endsWith(kept);
	const shorter = Math.min(before.length, after.length);
	const start = commonStart(before, after, known ? shorter - kept.length : shorter);
	const following = known ? kept.length : commonEnd(before, after, shorter - start);
	return { start, end: before.length - following };
}

/** Counts the characters, at most `limit`, with which both texts start. */
function commonStart(one: string, other: string, limit: number): number {
	let count = 0;
	while (count < limit && one[count] === other[count]) count++;
	return count;
}

/** Counts the characters, at most `limit`, with which both texts end. */
function commonEnd(one: string, other: string, limit: number): number {
	let count = 0;
	while (count < limit && one.at(-1 - count) === other.at(-1 - count)) count++;
	return count;
}
