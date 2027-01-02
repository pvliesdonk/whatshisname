// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The journal of the entity whose panel is open, as the server last gave it, and
// the text that is written for it and not saved yet. Both are kept apart from the
// panel, which goes from the page while a save can still be under way.

import {
	addText,
	readCurrentUser,
	readEntities,
	readEntity,
	SAVE_TIMEOUT,
	type AddedText,
	type AddTextFailure,
	type Answer,
	type Api,
	type Entry,
	type Failure,
	type SessionOfText,
	type TextToAdd
} from '#lib/api/client.ts';
import type { NumberedSession } from '#lib/campaign.svelte.ts';
import {
	madeAmong,
	madeBy,
	madeIn,
	makesEntities,
	unlinkedIn,
	withMade,
	type Made,
	type StoredText
} from '#lib/new-mentions.ts';

/**
 * Reads one entity's journal, and holds what the last read gave. Another entity
 * gets a reader of its own, so an answer that comes late never shows in the
 * wrong panel.
 */
export class JournalReader {
	/** What the last answer had; none until a read has succeeded, and a read that fails leaves it. */
	#journal:
		{ readonly entries: readonly Entry[]; readonly position: string | undefined } | undefined =
		$state.raw();
	/** Why the last read failed; none while one is under way or after one that did not. */
	failure: Failure | undefined = $state.raw();
	/** Whether the last read to end failed, which stays so while the next one is under way. */
	failed: boolean = $state(false);

	readonly #api: Api;
	readonly #campaign: string;
	readonly #entity: string;
	/** How many reads were asked for: the number of the latest. */
	#asked = 0;

	constructor(api: Api, campaign: string, entity: string) {
		this.#api = api;
		this.#campaign = campaign;
		this.#entity = entity;
	}

	/** The entries in the order of their sessions, once they are known. */
	get entries(): readonly Entry[] | undefined {
		return this.#journal?.entries;
	}

	/** The position up to which the entries are true, for a correction of one of them to start from. */
	get position(): string | undefined {
		return this.#journal?.position;
	}

	/**
	 * Read the journal from the server, afresh each time. Of reads that overlap
	 * only the one asked for last counts, whichever is answered last.
	 */
	async read(): Promise<void> {
		this.failure = undefined;
		this.#asked += 1;
		const asked = this.#asked;
		const answer = await readEntity(this.#api, this.#campaign, this.#entity);
		if (asked !== this.#asked) return;
		this.failed = !answer.ok;
		if (!answer.ok) {
			this.failure = answer;
			return;
		}
		const { position, data } = answer.value;
		this.#journal = { entries: data.journal, position };
	}

	/**
	 * Take the entries that the answer to a write gave, which are newer than those of a read
	 * under way. Entries that come without a position keep the older one: a correction that
	 * starts from it can be refused once more than needed, and overwrites nothing.
	 */
	take(entries: readonly Entry[], position = this.position): void {
		this.#asked += 1;
		this.failure = undefined;
		this.failed = false;
		this.#journal = { entries, position };
	}
}

/**
 * Why a text is not saved: its save failed, the user has yet to say which session it
 * goes into, or someone else than who typed it is logged in now.
 */
export type TextProblem = AddTextFailure | { reason: 'which-session' } | { reason: 'another-user' };

/** After these what was sent last is not saved, and is out of date, so it is not sent again as it was. */
const NOT_AGAIN: ReadonlySet<TextProblem['reason']> = new Set<TextProblem['reason']>([
	'saved-before',
	'saved-and-removed',
	'session-moved-on',
	'no-such-session',
	'no-such-list',
	'no-such-mention'
]);

/** After these what is sent next is another request: one with another text, or for another session or user. */
const ANOTHER_REQUEST: ReadonlySet<TextProblem['reason']> = new Set<TextProblem['reason']>([
	...NOT_AGAIN,
	'which-session',
	'another-user'
]);

/**
 * After these the text is not in the notebook: the server looks for a saved request with this
 * `request_id` first, and refuses a session only without one (docs/design/api.md, Adding text
 * to a journal).
 */
const REFUSED_SESSION: ReadonlySet<string> = new Set<TextProblem['reason']>([
	'session-moved-on',
	'no-such-session'
]);

/** Whether the server refused the session of a text or a first entry, so that nothing of it is saved. */
export function isSessionRefused(problem: { readonly reason: string } | undefined): boolean {
	return problem !== undefined && REFUSED_SESSION.has(problem.reason);
}

/** Whether a problem is over once the user has said which session it goes into. */
export function isAboutSession(problem: { readonly reason: string } | undefined): boolean {
	return problem?.reason === 'which-session' || isSessionRefused(problem);
}

/** What a text needs to go on after the page is gone, without being saved twice. */
export interface TextAsTyped {
	readonly text: string;
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** What was sent and may have arrived, if anything was. */
	readonly sent?: TextToAdd | undefined;
	/** The text of the last try, while no answer said that it was saved. A value kept before this was has only `sent`. */
	readonly tried?: string | undefined;
	/** Every text that was sent with this `requestId`: any one of them may have arrived. A value kept before this was has only `sent`. */
	readonly sentTexts?: readonly string[] | undefined;
	/** Whether an earlier try did arrive, with another text. */
	readonly arrived: boolean;
	/** The words of that try, where they are known. */
	readonly arrivedText?: string | undefined;
	/** Whether the user chose to add this text too, after that try. */
	readonly chosen?: boolean | undefined;
	/** Whether an earlier try did arrive, into an entry that was removed since. A value kept before this was has none. */
	readonly removed?: boolean | undefined;
	/** The moment of the last input, in milliseconds since 1970: which text the user typed last. */
	readonly typedAt: number;
}

/** Keeps one user's text about one entity over the end of the page (`kept-texts.svelte.ts`). */
export interface TextKeeper {
	/** The id of the user whose text it is. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it is empty. Gives whether that worked; `undefined` when empty. */
	keep: (typed: TextAsTyped) => boolean | undefined;
	/** What another tab kept of it since it was last kept or read here, if anything. */
	news: () => TextAsTyped | undefined;
}

/** Why what a user typed cannot go as theirs: the server says someone else is logged in, or does not say who. */
export async function notTheirs(
	api: Api,
	user: string
): Promise<({ ok: false } & (Failure | { reason: 'another-user' })) | undefined> {
	const answer = await readCurrentUser(api, AbortSignal.timeout(SAVE_TIMEOUT));
	if (!answer.ok) return answer;
	return answer.value.id === user ? undefined : { ok: false, reason: 'another-user' };
}

/** What someone has to choose about once an earlier try did arrive: to add what is typed too, or to leave it. */
export interface TextChoice {
	/** The words of the try that arrived; `undefined` when they are not known. */
	readonly saved: string | undefined;
	/** Whether just those words are typed, so that there is nothing left to add. */
	readonly isSame: boolean;
}

/** A text that was sent and did arrive, and the entities it made. */
export interface ArrivedText {
	readonly text: string;
	readonly made: Made;
}

/**
 * Which of the texts sent with one `request_id` is in a journal: the server says that one
 * arrived, not which. It adds a text as it was typed, with an empty line between two (docs/design/storage.md),
 * so a shorter one that another begins with is in there too: the longest is the one.
 */
export function arrivedAmong(
	texts: readonly string[],
	journal: readonly StoredText[]
): ArrivedText | undefined {
	return texts
		.flatMap((text) => {
			const made = madeBy(text, journal);
			return made ? [{ text, made }] : [];
		})
		.toSorted((a, b) => b.text.length - a.text.length)[0];
}

/**
 * Ask the server which entities some texts made, of which one arrived and is in no journal
 * as it was sent: without knowing that, a next try would make them again.
 */
export async function findMade(
	api: Api,
	campaign: string,
	texts: readonly string[]
): Promise<Answer<Made>> {
	if (!texts.some(makesEntities)) return { ok: true, value: madeAmong([], []) };
	const answer = await readEntities(api, campaign, AbortSignal.timeout(SAVE_TIMEOUT));
	return answer.ok ? { ok: true, value: madeAmong(texts, answer.value.data) } : answer;
}

/** Why a text is not saved, with what is known by then of an earlier try. */
interface Refusal {
	readonly problem: TextProblem;
	/** What that try added, where that is known. */
	readonly arrived?: ArrivedText | undefined;
	/** What became of the entities that the text was to make. */
	readonly made?: Made;
}

/** What is typed to add to one entity's journal, and what became of saving it. */
export class UnsavedText {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save saved nothing; none before one, while one is under way and after one that did. */
	problem: TextProblem | undefined = $state.raw();
	/** Whether the browser keeps the text as it is now, or refused to; `undefined` without a text or a keeper. */
	kept: boolean | undefined = $state();
	/** Where the last text went, by the number that session had then, until the user goes on typing. */
	added: { readonly session: NumberedSession; readonly wasThere: boolean } | undefined =
		$state.raw();
	/**
	 * The titles of entities that an earlier try made and that nothing tells from others, until
	 * the user goes on: their mentions are plain letters now, since another try would make them again.
	 */
	unlinked: readonly string[] = $state.raw([]);

	/**
	 * What the server recognises a repeat by. It stays when the text is edited,
	 * until a save is confirmed (docs/design/api.md, Adding: `request_id`).
	 */
	#requestId: string = crypto.randomUUID();
	/** What was sent and may have arrived, which a next try of the same text sends again, its session included. */
	#sent: TextToAdd | undefined = $state.raw();
	/** Whether an earlier try did arrive, with another text: that one is in the journal, whatever becomes of a next try. */
	#arrived = $state(false);
	/** The words of that try, where they are known. */
	#arrivedText: string | undefined = $state();
	/** Whether the user chose to add this text too, after that try. */
	#chosen = $state(false);
	/** Whether the text of an earlier request did arrive, into an entry that was removed since. */
	#removed = $state(false);
	/** Every text sent with this `request_id`, of which one may have arrived. */
	#sentTexts: readonly string[] = [];
	#text = $state('');
	#typedAt = 0;
	/** The text of the last try, while no answer said that it was saved, also when it never left the page. */
	#tried: string | undefined = $state();
	readonly #keeper: TextKeeper | undefined;

	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: TextKeeper, typed?: TextAsTyped) {
		this.#keeper = keeper;
		if (typed) this.take(typed);
	}

	/** The text, as it is typed, also while a save is under way. */
	get text(): string {
		return this.#text;
	}

	set text(text: string) {
		this.#text = text;
		this.unlinked = [];
		this.#typedAt = Date.now();
		this.#keep();
	}

	/** The moment of the last input, in milliseconds since 1970: which text the user typed last. */
	get typedAt(): number {
		return this.#typedAt;
	}

	/** Whether there is nothing to save: blanks are nothing. */
	get isBlank(): boolean {
		return this.#text.trim() === '';
	}

	/** Go on from what was kept, by an earlier page or another tab. */
	take(typed: TextAsTyped): void {
		const { text, requestId, sent, tried, typedAt } = typed;
		const isSame = requestId === this.#requestId;
		// Why the text before this one was not saved says nothing of the next.
		if (!isSame) this.problem = undefined;
		// The other tab may not have heard yet that this one tried.
		this.#tried = tried ?? sent?.text ?? (isSame ? this.#tried : undefined);
		this.#text = text;
		this.#requestId = requestId;
		this.#takeSent(typed, isSame);
		this.#typedAt = typedAt;
		this.kept = true;
		this.added = undefined;
		this.unlinked = [];
		this.#settleEmptied();
	}

	/** Takes what was sent and what of it arrived. Of the same text, the other tab may not have heard yet what this one sent. */
	#takeSent(typed: TextAsTyped, isSame: boolean): void {
		const { sent, arrived } = typed;
		const before = isSame ? this.#sentTexts : [];
		this.#sent = sent;
		this.#sentTexts = withAdded(before, typed.sentTexts ?? (sent ? [sent.text] : []));
		this.#arrived = arrived;
		this.#arrivedText = typed.arrivedText;
		// Whoever sent something after that try chose to, also before there was a choice.
		this.#chosen = typed.chosen ?? (arrived && sent !== undefined);
		this.#removed = typed.removed ?? false;
	}

	/** Start afresh, as when another tab saved the text or emptied it. */
	drop(): void {
		// With nothing here to drop, what is said is of a text this page saved itself.
		if (!this.isBlank) this.added = undefined;
		this.#text = '';
		this.unlinked = [];
		this.#startRequest();
		this.#tried = undefined;
		this.kept = undefined;
		this.problem = undefined;
	}

	/** Has the next save be another request, with nothing known of earlier tries. */
	#startRequest(): void {
		this.#requestId = crypto.randomUUID();
		this.#sent = undefined;
		this.#sentTexts = [];
		this.#arrived = false;
		this.#arrivedText = undefined;
		this.#chosen = false;
		this.#removed = false;
	}

	/**
	 * Forgets that a try of a text failed once that is emptied and none of it was sent:
	 * nothing of it can still arrive, so it says nothing of what is typed next. Nor does
	 * an entry that was removed, once its text is emptied here.
	 */
	#settleEmptied(): void {
		if (!this.isBlank || this.#sent || this.#arrived) return;
		this.#tried = undefined;
		this.#removed = false;
		this.problem = undefined;
	}

	#keep(): void {
		this.#settleEmptied();
		this.kept = this.#keeper?.keep({
			text: this.#text,
			requestId: this.#requestId,
			sent: this.#sent,
			tried: this.#tried,
			sentTexts: this.#sentTexts.length > 0 ? this.#sentTexts : undefined,
			arrived: this.#arrived,
			arrivedText: this.#arrivedText,
			chosen: this.#chosen || undefined,
			removed: this.#removed || undefined,
			typedAt: this.#typedAt
		});
	}

	/**
	 * What the user has to choose about, before anything more of it is saved: an earlier
	 * try did arrive, with another text. None once they chose, nor while a save is under way.
	 */
	get choice(): TextChoice | undefined {
		if (!this.#arrived || this.#chosen || this.saving) return undefined;
		return { saved: this.#arrivedText, isSame: isSameText(this.#text, this.#arrivedText) };
	}

	/**
	 * Choose to add what is typed too, which a save then does.
	 *
	 * @returns Whether that holds: not when another tab has made something else of it, which then shows here.
	 */
	addToo(): boolean {
		if (this.#catchUp()) return false;
		this.#chosen = true;
		this.problem = undefined;
		this.#keep();
		return true;
	}

	/**
	 * Choose to leave it at what arrived: what is typed is thrown away.
	 *
	 * @returns As for `addToo`.
	 */
	leave(): boolean {
		if (this.#catchUp()) return false;
		this.drop();
		this.#keep();
		return true;
	}

	/**
	 * Take it that the user has said which session it goes into: a problem with that is over,
	 * and any other stays. The `request_id` stays too, as it does for an edited text.
	 */
	settleSession(): void {
		if (!isAboutSession(this.problem)) return;
		this.#catchUp();
		this.#forgetRefused();
		if (isAboutSession(this.problem)) this.problem = undefined;
		this.#keep();
	}

	/**
	 * Forgets a try whose session the server refused, since that says for certain that it
	 * saved nothing. Not while another tab sent one meanwhile: that one may have arrived.
	 */
	#forgetRefused(): void {
		if (isSessionRefused(this.problem) && !this.#sent) this.#tried = undefined;
	}

	/**
	 * Whether a save was tried and no answer said that it was done, also in an earlier
	 * page: it failed, or the page went before the answer came.
	 */
	get tried(): boolean {
		return this.#tried !== undefined;
	}

	/**
	 * Whether what was last heard of a try is that it did arrive, into an entry that was
	 * removed since, also in an earlier page. The text is in no journal then, and a next
	 * save adds it as a new one.
	 */
	get removed(): boolean {
		return this.#removed && !this.tried;
	}

	/** Whether a next try sends again what was sent before, so that nobody has to say which session it is for. */
	get repeats(): boolean {
		return this.#sent?.text === this.#text;
	}

	/** Whether a next try is of the same text as a try that failed, also one that never left the page. */
	get retries(): boolean {
		if (this.repeats) return true;
		// Without a reason, as in a page loaded since, by what was tried.
		const isAnother = this.problem !== undefined && ANOTHER_REQUEST.has(this.problem.reason);
		return this.#tried === this.#text && !isAnother;
	}

	/** Which session a next try goes into when it sends again what was sent before; `undefined` for any other try. */
	get sentFor(): SessionOfText | undefined {
		return this.repeats ? this.#sent : undefined;
	}

	/** Whether a try that seemed to fail arrived or may have, so that the text may be in the journal already. */
	get mayHaveArrived(): boolean {
		return (this.#arrived || this.#sent !== undefined) && this.problem?.reason !== 'no-such-entity';
	}

	/**
	 * Save it. A failure is kept in `problem`, and what is typed stays. Once it is
	 * saved, only what was typed since is left. While one save is under way,
	 * another does nothing. A text that is kept for a user goes only as theirs: another
	 * tab can have logged in as someone else, so the server is asked first. Each of the
	 * two requests has `SAVE_TIMEOUT`, so without any answer it takes twice that at most,
	 * after what `sessionOfText` takes; and once more where a refusal leaves open which
	 * entities an earlier try made, since the server is then asked for those too.
	 *
	 * @param entity - The id of the entity it is about.
	 * @param sessionOfText - Which session it goes into, asked unless this repeats a
	 *     request; `undefined` when the user has yet to say.
	 * @returns The server's answer, or `undefined` when nothing was saved.
	 */
	async save(
		api: Api,
		campaign: string,
		entity: string,
		sessionOfText: () => Promise<SessionOfText | undefined>
	): Promise<AddedText | undefined> {
		if (this.saving) return undefined;
		this.saving = true;
		this.#forgetRefused();
		this.problem = undefined;
		this.added = undefined;
		this.unlinked = [];
		const id = this.#requestId;
		const request = await this.#request(sessionOfText);
		if (!request) {
			this.saving = false;
			if (id === this.#requestId) this.problem = { reason: 'which-session' };
			return undefined;
		}
		const answer = await this.#send(api, campaign, entity, request);
		// Also of what another tab sent as the same request, which may be what arrived.
		this.#catchUp();
		const refusal = await this.#learn(api, campaign, answer, request);
		this.saving = false;
		this.#catchUp();
		if (refusal) this.#fail(refusal, request);
		if (!answer?.ok) return undefined;
		const { session, session_started } = answer.value;
		this.added = { session, wasThere: 'start' in request && !session_started };
		this.#confirm(request, answer.value.data.journal);
		return answer.value;
	}

	/** Sends a request, unless it cannot go as the user's whose text it is. */
	async #send(api: Api, campaign: string, entity: string, request: TextToAdd) {
		this.#catchUp();
		if (request.request_id !== this.#requestId) return undefined;
		// Kept from here on, so that a page loaded before the answer says that it was not saved.
		this.#tried = request.text;
		this.#keep();
		const refused = this.#keeper && (await notTheirs(api, this.#keeper.user));
		// Nothing went, so nothing counts as sent: a next try works out its session again.
		if (refused) return refused;
		this.#catchUp();
		return this.#keepSent(request) ? addText(api, campaign, entity, request) : undefined;
	}

	/**
	 * Takes what another tab wrote while this one waited, before this one writes over
	 * it: that is newer than what is here, unless the browser refused that. Gives whether there was anything.
	 */
	#catchUp(): boolean {
		const news = this.kept === false ? undefined : this.#keeper?.news();
		if (news) this.take(news);
		return news !== undefined;
	}

	/**
	 * Keeps a request before it goes, so that a page loaded before the answer sends the same again.
	 *
	 * @returns Whether it is to go: not once another tab saved it or threw it away.
	 */
	#keepSent(request: TextToAdd): boolean {
		if (request.request_id !== this.#requestId) return false;
		this.#sent = request;
		this.#sentTexts = withAdded(this.#sentTexts, [request.text]);
		this.#keep();
		return true;
	}

	/** Takes what was saved from the field, unless another tab has gone on to a next text already. */
	#confirm(request: TextToAdd, journal: readonly Entry[]): void {
		if (request.request_id !== this.#requestId) return;
		this.#startRequest();
		this.#tried = undefined;
		// What was added goes from the field, and what was typed after it stays. Of a
		// text changed in the middle meanwhile, everything stays: nothing typed is lost.
		if (this.#text.startsWith(request.text))
			this.#text = this.#text.slice(request.text.length).trimStart();
		this.#settle(madeBy(request.text, journal) ?? madeIn(request.text));
		this.#keep();
	}

	/** The request to send: the last one again for the same text, and otherwise a new one. */
	async #request(
		sessionOfText: () => Promise<SessionOfText | undefined>
	): Promise<TextToAdd | undefined> {
		if (this.repeats) return this.#sent;
		// Both as they are now: another tab can save this text meanwhile and begin a next one.
		const asked = { request_id: this.#requestId, text: this.#text };
		const session = await sessionOfText();
		return session && { ...asked, ...session };
	}

	/** Has what is typed no longer make the entities that are there already. */
	#settle(made: Made): void {
		this.unlinked = unlinkedIn(this.#text, made);
		this.#text = withMade(this.#text, made);
	}

	/**
	 * Finds out what an earlier try made, where a refusal says that one arrived. While the
	 * server does not tell, that try counts as not confirmed, so that a next one asks again.
	 */
	async #learn(
		api: Api,
		campaign: string,
		problem: Answer<AddedText, TextProblem> | undefined,
		{ text }: TextToAdd
	): Promise<Refusal | undefined> {
		if (!problem || problem.ok) return undefined;
		const isRemoved = problem.reason === 'saved-and-removed';
		if (!isRemoved && problem.reason !== 'saved-before') return { problem };
		const arrived = isRemoved ? undefined : arrivedAmong(this.#sentTexts, problem.saved.journal);
		if (arrived) return { problem, arrived, made: arrived.made };
		const found = await findMade(api, campaign, isRemoved ? [text] : this.#sentTexts);
		if (!found.ok) return { problem: found };
		// This very text arrived, so what it was to make was made, also where no entity fits by now.
		return { problem, made: isRemoved ? madeIn(text, found.value) : found.value };
	}

	#fail({ problem, arrived, made }: Refusal, request: TextToAdd): void {
		if (request.request_id !== this.#requestId) return;
		this.problem = problem;
		this.#tried = request.text;
		// The value belongs to what was saved then. The user is told so, and a save
		// they still ask for is of another text.
		if (problem.reason === 'saved-before') {
			this.#startRequest();
			this.#arrived = true;
			this.#arrivedText = arrived && withMade(arrived.text, arrived.made);
			this.#tried = undefined;
		}
		// This one was saved then. It stays, for a user who wants it in the journal all the
		// same: only a new request can add it there (docs/design/errors.md, saved-and-removed).
		if (problem.reason === 'saved-and-removed') {
			this.#startRequest();
			this.#removed = true;
			this.#tried = undefined;
		}
		if (made) this.#settle(made);
		// Not what another tab sent meanwhile: this answer says nothing of that.
		if (NOT_AGAIN.has(problem.reason) && isSameRequest(this.#sent, request)) this.#sent = undefined;
		this.#keep();
	}
}

/** Whether two requests ask just the same, also one that was kept and read back. */
export function isSameRequest(one: object | undefined, other: object): boolean {
	return JSON.stringify(one) === JSON.stringify(other);
}

/** Whether two texts say the same: a blank at an end makes another request, and no other text. */
export function isSameText(text: string, other: string | undefined): boolean {
	return text.trim() === other?.trim();
}

function withAdded(texts: readonly string[], more: readonly string[]): readonly string[] {
	return [...new Set([...texts, ...more])];
}
