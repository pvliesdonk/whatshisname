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
 * Where the phone kept the answer until 30 December 2026: one for the whole notebook, which did not
 * name its campaign (#732). A tab that still runs a build of before goes on doing so.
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

/** An answer to the question, and what it holds for. */
interface Answer {
	/** The id of the user who gave it. */
	readonly user: string;
	/** The id of the latest session it was asked about. */
	readonly latest: string;
	/** The number of the session to write in: that one's, or the next one's. */
	readonly number: number;
	/** The moment it ends, in milliseconds since 1970. */
	readonly until: number;
}

/** Decides which session a new entry goes into, and keeps the user's answer when only they can say. */
export class SessionChoice {
	/** The answers given or taken since the page opened, the last one first, whether or not they still hold. */
	#answers: readonly Answer[] | undefined = $state.raw();
	/** What was kept when it was first asked for. Nothing on the screen follows it, and it is filled while a value is derived. */
	#keptAtFirst: readonly Answer[] | undefined;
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
		const answer = this.#knownAnswers.find((each) => this.#holds(each));
		if (answer) return answer.number;
		return takesEntries(latest, now) ? latest.number : undefined;
	}

	/** The two sessions to ask the user about; none while there is nothing to ask. */
	get asks(): { latest: Session; next: number } | undefined {
		const { latest, next } = this.#known();
		return latest && next !== undefined && this.number === undefined ? { latest, next } : undefined;
	}

	/** Take the user's answer, the number of the session, for whatever is written next, and keep it. */
	answer(number: number): void {
		const { campaign, user, latest } = this.#known();
		if (campaign === undefined || user === undefined || !latest) return;
		const answer = { user, latest: latest.id, number, until: Date.now() + ANSWER_HOLDS };
		this.#answers = [answer];
		this.#try((storage) => {
			storage.setItem(keyIn(campaign), JSON.stringify(answer));
		});
	}

	/**
	 * Take the answer that is kept, which another tab may have given, or remove it
	 * when it does not hold any more. To be called once the campaign was read:
	 * before that, nobody knows whether it holds. One of before that does not hold
	 * can be another campaign's, so that one stays until its moment.
	 */
	refresh(): void {
		const { campaign } = this.#known();
		if (campaign === undefined) return;
		const holding = this.#keptFor(campaign).filter((each) => this.#mayHold(each));
		if (holding.length > 0) this.#answers = holding;
		const own = this.#kept(keyIn(campaign));
		if (own && !this.#mayHold(own)) this.#forget(keyIn(campaign));
	}

	/**
	 * The answers that this page knows of. What is kept is read as soon as the campaign is
	 * known, and not only by `refresh`, so that the question never shows first.
	 */
	get #knownAnswers(): readonly Answer[] {
		if (this.#answers) return this.#answers;
		const { campaign } = this.#known();
		if (campaign === undefined) return [];
		return (this.#keptAtFirst ??= this.#keptFor(campaign));
	}

	/** What the phone keeps that can be an answer in this campaign, the last one given first. */
	#keptFor(campaign: string): readonly Answer[] {
		return [keyIn(campaign), KEY_OF_BEFORE]
			.map((key) => this.#kept(key))
			.filter((answer) => answer !== undefined)
			.sort((one, other) => other.until - one.until);
	}

	/** Whether an answer counts now. */
	#holds(answer: Answer): boolean {
		return this.#applies(answer) && this.#isChoice(answer.number);
	}

	/**
	 * Whether an answer counts now, or may once the next session is known. While that is not
	 * known, as when one was started during the read, nobody can say whether the answer names it.
	 */
	#mayHold(answer: Answer): boolean {
		return (
			this.#applies(answer) && (this.#known().next === undefined || this.#isChoice(answer.number))
		);
	}

	/** Whether an answer is this user's, about the present latest session, and not too old. */
	#applies({ user, latest, until }: Answer): boolean {
		const known = this.#known();
		return user === known.user && latest === known.latest?.id && known.now.getTime() < until;
	}

	/** Whether a number is that of the latest session or of the next one, as far as they are known. */
	#isChoice(number: number): boolean {
		const { latest, next } = this.#known();
		return number === latest?.number || number === next;
	}

	/** The answer the phone has under a key, unless there is none to trust, which is then removed. */
	#kept(key: string): Answer | undefined {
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
	const { user, latest, number, until } = value as Record<string, unknown>;
	return (
		typeof user === 'string' &&
		typeof latest === 'string' &&
		Number.isSafeInteger(number) &&
		Number.isSafeInteger(until)
	);
}
