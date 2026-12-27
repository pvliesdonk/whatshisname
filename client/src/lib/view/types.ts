// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The shapes the screens take as input where the API's own do not do: an entry as
// the panel shows it, which entry.ts makes from the API's, and the sample campaign's
// sessions, whose shape the API's own sessions fit too. A list and an entity come in
// the API's own types (#lib/api/client.ts). What all of these carry that is worked out,
// such as a session's number or who wrote an entry, the server works out; the client
// works out nothing from them, so a second interface built beside this one can rely on
// the same answers (the look's design page, section 10).

import type { Entity, List } from '#lib/api/client.ts';

/** A session as a screen names it: its number, its date and its title if it has one. */
export interface SessionView {
	readonly number: number;
	/**
	 * The date as YYYY-MM-DD: a calendar date, the starting phone's, with no time
	 * and no time zone. A screen shows it in the phone's own format, never through
	 * `new Date(date)`, which reads it as midnight UTC.
	 */
	readonly date: string;
	/** Absent or null for none: the API gives null. */
	readonly title?: string | null;
}

/**
 * A piece of an entry's text: plain text, a mention of an entity by identity, shown with
 * its current title, or a mention in the user's own text of an entity that the save of that
 * text makes. A text part may hold line breaks; a blank line (`\n\n`) separates paragraphs.
 */
export type EntryPart =
	| { readonly text: string }
	| { readonly mention: { readonly id: string; readonly title: string } }
	| { readonly newMention: NewMentionPart };

/** A mention that the browser's text has a token for (#lib/new-mentions.ts), as a screen shows it. */
interface NewMentionPart {
	/** The token, letter for letter as the text has it. */
	readonly token: string;
	readonly title: string;
	/** Whether an earlier try made the entity already. */
	readonly isMade: boolean;
}

/** One entry as the panel shows it: its session, the members who wrote it, and its text. */
export interface EntryView {
	readonly session: number;
	readonly writtenBy: readonly string[];
	readonly parts: readonly EntryPart[];
}

/** A campaign as the sample gives it: its sessions, its lists, its entities and their journals. */
export interface CampaignView {
	readonly name: string;
	readonly sessions: readonly SessionView[];
	/**
	 * The number of the session a new entry goes into, as the server works it out
	 * (capture flow, section 3): the latest session's, less than 20 hours after it
	 * started; absent when a new entry would start a session.
	 */
	readonly entrySession?: number;
	/**
	 * The number of the latest session when a new entry asks whether it still
	 * goes into it: from 20 hours after that session started, as the server works
	 * it out (capture flow, section 3). Absent otherwise, and always when
	 * entrySession is present.
	 */
	readonly askSession?: number;
	/**
	 * The number a session started now gets, as the server works it out: the
	 * one after the latest, or the campaign's first for one with none. The API
	 * gives it as the campaign's next_session_number.
	 */
	readonly nextSession: number;
	/** In the campaign's order, as the API gives them. */
	readonly lists: readonly List[];
	/** Of all lists together, most recently changed first, as the API gives them. */
	readonly entities: readonly Entity[];
	/** By an entity's id, its journal's entries in session order; none for an entity without one. */
	readonly journals: Readonly<Record<string, readonly EntryView[]>>;
}
