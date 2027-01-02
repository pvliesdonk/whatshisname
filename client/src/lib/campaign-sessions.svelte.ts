// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Where the campaign is with its sessions, as the page knows it now, and which one a text
// that is saved now goes into. Whether the user has to say so, and what they said, is
// session-choice.svelte.ts's; looking at the session and starting the next one is the page's.
//
// Everything is worked out as it is asked for, from what was read last, so that it is also
// right after a wait and where nothing follows it.

import type { Session, SessionOfText } from '#lib/api/client.ts';
import type { CampaignContent, NumberedSession } from '#lib/campaign.svelte.ts';
import { SessionChoice, type Renumbered } from '#lib/session-choice.svelte.ts';
import { dateOn } from '#lib/view/dates.ts';

/** How long a text or a first entry waits for the read of the campaign before it starts a session, in milliseconds. A start sent without it still finds the session another user started. */
const READ_BEFORE_START = 5000;

/** The present moment, in a `Date` that nothing changes, so that none of these need be a `SvelteDate`. */
const rightNow = () => new Date();

/** The latest session a start's answer gave, or that there is none, newer than what `content` has. */
interface LatestFromStart {
	/** The campaign as it was read before the answer. */
	readonly content: CampaignContent;
	readonly latest: Session | undefined;
}

/** A campaign's latest session, if it has one, and the number of a session started now, while that is known. */
interface SessionsNow {
	readonly latest: Session | undefined;
	readonly next: number | undefined;
}

/** The campaign that the page has open. */
export interface CampaignOfSessions {
	/** The campaign as it was read last. */
	readonly content: CampaignContent | undefined;
	/** Reads it again. */
	readonly read: () => Promise<void>;
}

/** What the page knows beside the campaign that was read. */
export interface PageNow {
	/** Whether the page shows what was read. It does not before it has opened, nor once the user has logged out. */
	readonly shows: boolean;
	/** Whether it has gone, so that nothing shows what a save that ends after that tells. */
	readonly isGone: boolean;
	/** Whether the login has ended, so that a read could only fail. */
	readonly loginEnded: boolean;
}

/**
 * Tells the campaign's latest session, the number of the next one, which of them a text saved now
 * goes into, and the number that any session has now.
 */
export class CampaignSessions {
	/**
	 * The moment what the page says of the latest session is true at: at most a
	 * minute ago, or when the user returned to it, which can be days later.
	 */
	#now: Date = $state.raw(rightNow());
	/** What a start's answer said of the latest session, until the campaign is read again. */
	#latestFromStart: LatestFromStart | undefined = $state.raw();
	readonly #campaign: CampaignOfSessions;
	readonly #page: () => PageNow;
	/** Which session a new entry goes into, by the user's answer if it has to be asked. */
	readonly #choice: SessionChoice;

	/**
	 * @param campaign - The campaign that is open.
	 * @param page - What the page knows, asked each time, so that what is read here
	 *     follows it.
	 * @param storage - Gives the browser's storage, for the user's answer. It may throw.
	 */
	constructor(campaign: CampaignOfSessions, page: () => PageNow, storage: () => Storage) {
		this.#campaign = campaign;
		this.#page = page;
		this.#choice = new SessionChoice(
			() => ({
				campaign: this.#shown?.campaign.id,
				user: this.#shown?.user.id,
				latest: this.latest,
				next: this.next,
				now: this.#now
			}),
			storage
		);
	}

	/** The moment that the session a new entry goes into is worked out for. */
	get now(): Date {
		return this.#now;
	}

	/** The campaign's latest session, if it has one and it is known. */
	get latest(): Session | undefined {
		return this.#sessions?.latest;
	}

	/** The number of the session that can be started, if it is known. */
	get next(): number | undefined {
		return this.#sessions?.next;
	}

	/** The number of the session a new entry goes into now; none while the user has yet to say which, or it is not known. */
	get forEntry(): number | undefined {
		return this.#choice.number;
	}

	/** The two sessions to ask the user about; none while there is nothing to ask. */
	get asks(): { latest: Session; next: number } | undefined {
		return this.#choice.asks;
	}

	/** The session the user chose for new entries, once it has another number than they know it by. */
	get renumbered(): Renumbered | undefined {
		return this.#choice.renumbered;
	}

	/** Look at the clock: what is asked from now on is true at this moment. */
	lookAtClock(): void {
		this.#now = rightNow();
	}

	/** Take the user's answer, the number of the session, for whatever is written next, and keep it. */
	answer(number: number): void {
		this.#choice.answer(number);
	}

	/** Take the answer that the phone keeps, or remove it when it does not hold any more. To be called once the campaign was read. */
	refresh(): void {
		this.#choice.refresh();
	}

	/** Take this as the campaign's latest session, or that there is none, until the campaign is read again. */
	showLatest(latest: Session | undefined): void {
		const { content } = this.#campaign;
		if (content && !this.#page().isGone) this.#latestFromStart = { content, latest };
	}

	/**
	 * Take the session a text or a first entry went into, which the page names with it, as the latest
	 * one when it started that session or found it started, and with the number it turned out to have.
	 */
	showWritten(session: Session): void {
		// What the page said of the number before this has done its work.
		this.#choice.settleNumber();
		const { latest } = this;
		const isKnown = session.id === latest?.id && session.number === latest.number;
		// One that is over has no `asks_from`.
		if (session.asks_from !== null && !isKnown) this.showLatest(session);
	}

	/**
	 * Which session a text or a first entry saved now goes into, if the user need not say. Before
	 * one is started, the campaign is read again: another user may have started it.
	 */
	async ofText(): Promise<SessionOfText | undefined> {
		this.lookAtClock();
		const starts = this.forEntry !== undefined && this.forEntry !== this.latest?.number;
		if (starts && !this.#page().loginEnded) {
			const waited = new Promise((resolve) => setTimeout(resolve, READ_BEFORE_START));
			await Promise.race([this.#campaign.read(), waited]);
		}
		// Asked for again: the read may have changed them.
		const { forEntry, latest } = this;
		if (forEntry === undefined) return undefined;
		if (latest?.number === forEntry) return { session_id: latest.id };
		return { start: { follows: latest?.id ?? null, date: dateOn(rightNow()) } };
	}

	/** The number of the session that text sent before goes into, unless the campaign has moved on since. */
	numberOf(sent: SessionOfText): number | undefined {
		const { latest } = this;
		if ('start' in sent) return sent.start.follows === (latest?.id ?? null) ? this.next : undefined;
		return sent.session_id === latest?.id ? latest.number : undefined;
	}

	/**
	 * The number that a session has now: every session gets another one once the campaign's first
	 * does. It is the one that it is known by where nothing newer is known of it.
	 */
	numberNow({ id, number }: NumberedSession): number {
		if (id === undefined) return number;
		const { latest } = this;
		if (latest?.id === id) return latest.number;
		return this.#shown?.sessions.find((each) => each.id === id)?.number ?? number;
	}

	/** The campaign as it was read, while the page shows it. */
	get #shown() {
		return this.#page().shows ? this.#campaign.content : undefined;
	}

	get #sessions(): SessionsNow | undefined {
		return this.#shown && sessionsNow(this.#shown, this.#latestFromStart);
	}
}

/**
 * Where a campaign is with its sessions, by the last read or, until the next one,
 * by the answer to a start.
 *
 * The number of a session started now is the server's, read a moment before the
 * sessions. One that the latest session has already, or that was read before a
 * start's answer, is not known any more: nobody is offered session 4 beside
 * session 4 (docs/design/api.md, Resources: `next_session_number`).
 */
function sessionsNow(content: CampaignContent, started?: LatestFromStart): SessionsNow {
	const { campaign, sessions } = content;
	const read = sessions.at(-1);
	if (started?.content === content) {
		const { latest } = started;
		return { latest, next: latest ? undefined : campaign.first_session_number };
	}
	const next = campaign.next_session_number;
	const known = read === undefined || next > read.number;
	return { latest: read, next: known ? next : undefined };
}
