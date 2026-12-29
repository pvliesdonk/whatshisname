// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A text with mentions as a field shows it. A text area holds letters only, so what is a
// mention among them is kept beside them: which characters they are, and the token they stand
// for in the stored text. An edit is read from the text before and after it, not from what the
// event says it did, which differs between browsers (docs/design/reference/text-input-events.md).

import type { Attachment } from 'svelte/attachments';
import type { Entity } from '#lib/api/client.ts';
import { isNewMentionOf, newMention } from '#lib/new-mentions.ts';
import { partsAmong } from './entry.ts';
import type { MentionOffer } from './mention-offer.svelte.ts';
import type { MentionQuery } from './mention-search.svelte.ts';
import type { Replacement } from './replace-letters.ts';

/** A mention among the characters of a field, from `start` up to `end`, as the field counts them. */
export interface TypedMention {
	/** What stands for the mention in the stored text. */
	readonly token: string;
	readonly start: number;
	readonly end: number;
	/** Whether its entity is there: the save of the text makes one that is not. */
	readonly isMade: boolean;
}

/** What a field shows, and its mentions in the order in which they stand there. */
export interface TypedText {
	readonly shown: string;
	readonly mentions: readonly TypedMention[];
}

/** An entity that the save of the text is to make, by the id of its list and its title. */
interface EntityToMake {
	readonly list: string;
	readonly title: string;
}

/** What can be put in a text as a mention: an entity, or one that is still to be made. */
export type Mentionable = Pick<Entity, 'id' | 'title'> | EntityToMake;

/** What the text area gets that shows such a text (MentionLayer.svelte). */
export interface FieldInLayer {
	/** The letters to show, and to change: `bind:value={shown.value}`. */
	value: string;
	/** The same letters, with those that are a mention. */
	readonly typed: TypedText;
	/**
	 * Puts a mention in the text, in place of the @ and what was typed after it. Its entity can
	 * be one that is still to be made. When those letters are not there any more, as after a
	 * change from outside, it does nothing.
	 */
	readonly choose: (entity: Mentionable, query: MentionQuery) => void;
	/** What the field offers for an @, if its caller shows that. Its attributes are for the text area. */
	readonly offer: MentionOffer | undefined;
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

/** Gives what stands for a mention of an entity in the stored text. */
function tokenFor(id: string): string {
	return `@[e:${id}]`;
}

/**
 * Gives a stored text as a field shows it.
 *
 * Args:
 *     stored: The text, as it is stored or as the browser has it. Its line breaks become the
 *         ones a text area has, since the characters are counted in what the field holds.
 *     entities: The entities whose titles are known. One that is not among them is shown in
 *         general words, or by the title it was given where the save of the text makes it, or
 *         made it, and still stands for what it did.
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
		if ('text' in part) {
			shown += part.text.replace(/\r\n?/g, '\n');
			continue;
		}
		const { token, title, isMade } =
			'mention' in part
				? { token: tokenFor(part.mention.id), title: part.mention.title, isMade: true }
				: part.newMention;
		const start = shown.length;
		shown += mentionLabel(title);
		mentions.push({ token, start, end: shown.length, isMade });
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

/**
 * What can follow a mention without a space between: a blank, and a mark that closes the mention.
 * Those marks are the ones that end what is typed after an @ (`END` in mention-search.svelte.ts),
 * the ellipsis, and the apostrophe, which is a closing quotation mark too.
 */
const NEEDS_NO_SPACE = /[\s.,;:!?…)\]}"”“»'’]/;

/**
 * Puts a mention in a text in place of what was typed for it, with one space after it unless
 * what follows closes it.
 *
 * Args:
 *     before: The text, with its mentions.
 *     entity: The entity to mention. One that is still to be made is the one that the text
 *         mentions already, if it has one of the same title in the same list.
 *     query: The @ and what was typed after it, whose place it takes. No letter there is a mention.
 *
 * Returns:
 *     The text with the mention, and what to replace in the field to have it show that. A space
 *     that follows already is replaced by the new one, so that the caret comes behind it. Before
 *     a closing mark, a line break or another blank than a space it comes right behind the mention.
 */
export function withMention(
	before: TypedText,
	entity: Mentionable,
	{ at: start, typed }: MentionQuery
): { readonly after: TypedText; readonly replacement: Replacement } {
	const behind = start + 1 + typed.length;
	const next = before.shown[behind] ?? '';
	const hasSpace = next === ' ';
	const end = hasSpace ? behind + 1 : behind;
	const { token, label, isMade } = 'id' in entity ? madeMention(entity) : toMake(before, entity);
	const text = !hasSpace && NEEDS_NO_SPACE.test(next) ? label : `${label} `;
	const longer = text.length - (end - start);
	const following = before.mentions
		.filter((mention) => mention.start >= end)
		.map((each) => ({ ...each, start: each.start + longer, end: each.end + longer }));
	return {
		after: {
			shown: before.shown.slice(0, start) + text + before.shown.slice(end),
			mentions: [
				...before.mentions.filter((mention) => mention.end <= start),
				{ token, start, end: start + label.length, isMade },
				...following
			]
		},
		replacement: { start, end, text }
	};
}

/** A mention that is not in a text yet, with the letters it will show. */
type MentionToPut = Pick<TypedMention, 'token' | 'isMade'> & { readonly label: string };

function madeMention({ id, title }: Pick<Entity, 'id' | 'title'>): MentionToPut {
	return { token: tokenFor(id), label: mentionLabel(title), isMade: true };
}

/** Gives the first mention that the text has of an entity to be made, as it shows there, or a new one. */
function toMake({ shown, mentions }: TypedText, { list, title }: EntityToMake): MentionToPut {
	const same = mentions.find(({ token }) => isNewMentionOf(token, list, title));
	if (!same) return { token: newMention(list, title), label: mentionLabel(title), isMade: false };
	const { token, start, end, isMade } = same;
	return { token, label: shown.slice(start, end), isMade };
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
