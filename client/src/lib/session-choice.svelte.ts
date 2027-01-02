// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which session a new entry goes into, and the user's answer when that has to
// be asked (docs/design/look.md, Asking a while later). The answer is kept on
// the phone; what is kept, and what becomes of it: docs/design/threat-model.md,
// Assets. What a browser keeps, and how it refuses:
// docs/design/reference/kept-text.md.

import type { Session } from '#lib/api/client.ts';
import { takesEntries } from '#lib/campaign.svelte.ts';

/** How long an answer holds, from the moment it is given: 20 hours (capture flow, section 3). */
const ANSWER_HOLDS = 20 * 60 * 60 * 1000;

/**
 * Where the phone kept an answer until 30 December 2026, which named neither its campaign nor
 * which of the two sessions it was for. Nothing reads it any more: it is only removed.
 */
const KEY_OF_BEFORE = 'whatshisname.session-answer';

/** Where the phone keeps the answer in a campaign: one, so a new one takes the old one's place. */
const keyIn = (campaign: string) => `whatshisname.${campaign}.session-answer`;

/** What decides which session a new entry goes into, as the page knows it now. */
export interface Known {
	/** The id of the campaign, once it is read: the same one each time. */
	readonly campaign: string | undefined;
	/** The id of the user, once the campaign is read. */
	readonly user: string | undefined;
	/** The campaign's latest session, if it has one. */
	readonly latest: Session | undefined;
	/** The number of the session this user can start, if they can and it is known. */
	readonly next: number | undefined;
	readonly now: Date;
}

/** Which session the user chose: "this" is the latest one, "next" the one that is started after it. */
type Choice = 'this' | 'next';

/** The session the user chose, when it has another number than when they were last told it. */
export interface Renumbered {
	readonly choice: Choice;
	/** The number they know it by. */
	readonly before: number;
	/** The number it has now. */
	readonly number: number;
}

/** An answer to the question, and what it holds for. */
interface Answer {
	/** The id of the user who gave it. */
	readonly user: string;
	/** The id of the latest session it was asked about. */
	readonly latest: string;
	/** Which session to write in. This alone decides it: the number can move. */
	readonly choice: Choice;
	/** The number that session had when the user was last told it, to say when it has another. */
	readonly number: number;
	/** The moment it ends, in milliseconds since 1970. */
	readonly until: number;
}

/** Decides which session a new entry goes into, and keeps the user's answer when only they can say. */
export class SessionChoice {
	/** The answer given or taken since the page opened, whether or not it still holds. */
	#answer: Answer | undefined = $state.raw();
	/** What was kept when it was first asked for. Nothing on the screen follows it, and it is filled while a value is derived. */
	#keptAtFirst: { readonly answer: Answer | undefined } | undefined;
	readonly #known: () => Known;
	readonly #storage: () => Storage;

	/**
	 * @param known - What the page knows, asked each time, so that what is read
	 *     here follows it.
	 * @param storage - Gives the browser's storage. It may throw, as may the
	 *     storage: then the answer lasts as long as the page.
	 */
	constructor(known: () => Known, storage: () => Storage) {
		this.#known = known;
		this.#storage = storage;
	}

	/** The number of the session a new entry goes into now; none while the user has yet to say which, or it is not known. */
	get number(): number | undefined {
		const { latest, next, now } = this.#known();
		if (!latest) return next;
		const answer = this.#holding;
		if (answer) return answer.choice === 'this' ? latest.number : next;
		return takesEntries(latest, now) ? latest.number : undefined;
	}

	/** The two sessions to ask the user about; none while there is nothing to ask. */
	get asks(): { latest: Session; next: number } | undefined {
		const { latest, next } = this.#known();
		return latest && next !== undefined && this.number === undefined ? { latest, next } : undefined;
	}

	/** The session the user chose, once it has another number than they know it by. */
	get renumbered(): Renumbered | undefined {
		const { number } = this;
		const answer = this.#holding;
		if (!answer || number === undefined || number === answer.number) return undefined;
		return { choice: answer.choice, before: answer.number, number };
	}

	/** Take the user's answer, the number of one of the two sessions as they are now, for whatever is written next, and keep it. */
	answer(number: number): void {
		const { campaign, user, latest, next } = this.#known();
		if (campaign === undefined || user === undefined || !latest) return;
		if (number !== latest.number && number !== next) return;
		const choice = number === latest.number ? 'this' : 'next';
		const until = Date.now() + ANSWER_HOLDS;
		this.#keep(campaign, { user, latest: latest.id, choice, number, until });
	}

	/** Take note that the user knows the number that the session they chose has now. The answer ends when it did. */
	settleNumber(): void {
		const { campaign } = this.#known();
		const { renumbered } = this;
		const answer = this.#holding;
		if (campaign === undefined || !renumbered || !answer) return;
		const settled = { ...answer, number: renumbered.number };
		// What another tab kept since is a later answer: that one stays.
		const kept = this.#kept(campaign);
		if (!kept || isSameAnswer(kept, answer)) this.#keep(campaign, settled);
		else this.#answer = settled;
	}

	/**
	 * Take the answer that is kept, which another tab may have given, or remove it
	 * when it does not hold any more. To be called once the campaign was read:
	 * before that, nobody knows whether it holds.
	 */
	refresh(): void {
		this.#forget(KEY_OF_BEFORE);
		const { campaign } = this.#known();
		if (campaign === undefined) return;
		const kept = this.#kept(campaign);
		if (!kept) return;
		if (this.#holds(kept)) this.#answer = kept;
		else this.#forget(keyIn(campaign));
	}

	/**
	 * The answer that counts now, if there is one. What is kept is read as soon as the campaign is
	 * known, and not only by `refresh`, so that the question never shows first.
	 */
	get #holding(): Answer | undefined {
		const { campaign } = this.#known();
		if (campaign === undefined) return undefined;
		const answer = this.#answer ?? (this.#keptAtFirst ??= { answer: this.#kept(campaign) }).answer;
		return answer && this.#holds(answer) ? answer : undefined;
	}

	/** Whether an answer is this user's, about the present latest session, and not too old. */
	#holds({ user, latest, until }: Answer): boolean {
		const known = this.#known();
		return user === known.user && latest === known.latest?.id && known.now.getTime() < until;
	}

	#keep(campaign: string, answer: Answer): void {
		this.#answer = answer;
		this.#try((storage) => {
			storage.setItem(keyIn(campaign), JSON.stringify(answer));
		});
	}

	/** The answer the phone has in a campaign, unless there is none to trust, which is then removed. */
	#kept(campaign: string): Answer | undefined {
		const key = keyIn(campaign);
		const text = this.#try((storage) => storage.getItem(key));
		if (typeof text !== 'string') return undefined;
		const answer = parsed(text);
		// One that ends later than an answer given now is no answer of this page's,
		// or the phone's clock was set back: it could hold for longer than it may.
		const left = answer ? answer.until - Date.now() : 0;
		if (left > 0 && left <= ANSWER_HOLDS) return answer;
		this.#forget(key);
		return undefined;
	}

	#forget(key: string): void {
		this.#try((storage) => {
			storage.removeItem(key);
		});
	}

	/** Does something with the storage; `undefined` from a browser that refuses, after which the page asks again. */
	#try<Result>(use: (storage: Storage) => Result): Result | undefined {
		try {
			return use(this.#storage());
		} catch {
			return undefined;
		}
	}
}

/** Whether two are one answer, whatever number the user knows its session by. */
const isSameAnswer = (one: Answer, other: Answer) =>
	one.user === other.user && one.choice === other.choice && one.until === other.until;

/** The answer a text from the storage holds, or `undefined` when it holds something else. */
function parsed(text: string): Answer | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	return isAnswer(value) ? value : undefined;
}

function isAnswer(value: unknown): value is Answer {
	if (typeof value !== 'object' || value === null) return false;
	const { user, latest, choice, number, until } = value as Record<string, unknown>;
	return (
		typeof user === 'string' &&
		typeof latest === 'string' &&
		(choice === 'this' || choice === 'next') &&
		Number.isSafeInteger(number) &&
		Number.isSafeInteger(until)
	);
}
