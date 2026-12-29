// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// An entity that is being added and is not saved yet, with its first entry, or
// the text for an entity that is there already, which the user chose to write on
// instead. It is kept apart from the sheet it is typed in, which goes from the
// page when it closes, and in the browser until the server has it
// (`kept-texts.svelte.ts`).

import {
	addEntity,
	type AddedEntity,
	type AddedText,
	type AddEntityFailure,
	type Answer,
	type Api,
	type Entity,
	type EntityToAdd,
	type EntityWithJournal,
	type Session,
	type SessionOfText
} from '#lib/api/client.ts';
import {
	arrivedAmong,
	findMade,
	isAboutSession,
	isSameRequest,
	isSameText,
	isSessionRefused,
	notTheirs,
	UnsavedText,
	type TextAsTyped
} from '#lib/journal.svelte.ts';
import { unlinkedIn, withMade, type Made } from '#lib/new-mentions.ts';

/**
 * Why an entity is not saved: its save failed, the user has yet to say which session
 * its first entry goes into, or someone else than who typed it is logged in now.
 */
export type EntityProblem =
	AddEntityFailure | { reason: 'which-session' } | { reason: 'another-user' };

/** An entity the server has now. */
export interface SavedEntity {
	readonly entity: Entity;
	/** The session its first entry went into; null when it has none. */
	readonly session: Session | null;
	/** Whether that session was to be started and had been already. */
	readonly wasThere: boolean;
	/** Whether its first entry is gone: an earlier try had added both, and that entry was removed before this one came. */
	readonly entryRemoved: boolean;
}

/** What the sheet shows of an entity that is in the notebook already. */
export type Match = Pick<Entity, 'id' | 'title' | 'list_id' | 'latest_session_number'>;

/** An entity that is in the notebook already, and what is typed to add to its journal. */
export interface WritingOn {
	readonly entity: Match;
	readonly text: UnsavedText;
}

/** What one try sent of an entity, in the user's words; the entry is empty for none. */
export interface EntityContent {
	readonly title: string;
	/** The id of the list. */
	readonly list: string;
	readonly entry: string;
}

/** What someone has to choose about once an earlier try did add an entity: to add what is typed as another one, or to leave it. */
export interface EntityChoice {
	/** The title of what that try added. */
	readonly title: string;
	/** All that it added; `undefined` when that is not known. */
	readonly saved: EntityContent | undefined;
	/** Whether just that is typed, so that there is nothing left to add. */
	readonly isSame: boolean;
}

/** What the sheet needs to go on after the page is gone, without anything being saved twice. */
export interface EntityAsTyped {
	readonly title: string;
	/** The id of the list. */
	readonly list: string;
	readonly entry: string;
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** What was sent and may have arrived, if anything was. */
	readonly sent?: EntityToAdd | undefined;
	/** Whether a save was tried and no answer said that it was done. A value kept before this was has only `sent`. */
	readonly tried?: boolean | undefined;
	/** The title of the entity that an earlier try did add, with other content, if one did. */
	readonly arrived?: string | undefined;
	/** All that was sent with this `requestId`: any one of these may have arrived. A value kept before this was has only `sent`. */
	readonly sentContents?: readonly EntityContent[] | undefined;
	/** What that earlier try did add, where that is known. */
	readonly arrivedContent?: EntityContent | undefined;
	/** Whether the user chose to add this as another entity, after that try. */
	readonly chosen?: boolean | undefined;
	/** The moment of the last input, in the text for another entity too, in milliseconds since 1970. */
	readonly typedAt: number;
	/** The id in the page's address as the sheet was opened, of the entity whose panel stood beside it; none on the lists alone. */
	readonly beside?: string | undefined;
	/** The entity to write on in place of adding this one, and the text for it. */
	readonly writingOn?: { readonly entity: Match; readonly text: TextAsTyped } | undefined;
}

/** Keeps what one user typed in the sheet over the end of the page (`kept-texts.svelte.ts`). */
export interface EntityKeeper {
	/** The id of the user who typed it. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it is empty. Gives whether that worked; `undefined` when empty. */
	keep: (typed: EntityAsTyped) => boolean | undefined;
	/** What another tab kept since it was last kept or read here, if anything. */
	news: () => EntityAsTyped | undefined;
	/** The same, which goes on being news. */
	peek: () => EntityAsTyped | undefined;
	/** Keep nothing any more. */
	remove: () => void;
}

/** After these what was sent last is not saved, and is out of date, so it is not sent again as it was. */
const NOT_AGAIN: ReadonlySet<EntityProblem['reason']> = new Set<EntityProblem['reason']>([
	'saved-before',
	'saved-elsewhere',
	'session-moved-on',
	'no-such-session',
	'no-such-mention'
]);

/** After these what is sent next is another request: another entity, or one with another first entry or for another list, session or user. */
const ANOTHER_REQUEST: ReadonlySet<EntityProblem['reason']> = new Set<EntityProblem['reason']>([
	...NOT_AGAIN,
	'no-such-list',
	'which-session',
	'another-user'
]);

/** A text as another tab kept it, with what that may not have heard yet of the tries of this one. */
function withTriesOf(typed: TextAsTyped, own: TextAsTyped | undefined): TextAsTyped {
	const sent = typed.sent ?? own?.sent;
	// As for a text by itself: once it is emptied and none of it was sent, no try of it counts.
	if (typed.text.trim() === '' && !sent && !typed.arrived) return { ...typed, tried: undefined };
	return { ...typed, sent, tried: typed.tried ?? typed.sent?.text ?? own?.tried };
}

/** What a request to add an entity says, in the user's words. */
function contentOf({ title, list_id, first_entry }: EntityToAdd): EntityContent {
	return { title, list: list_id, entry: first_entry?.text ?? '' };
}

function isSameContent(one: EntityContent, other: EntityContent | undefined): boolean {
	return (
		one.list === other?.list &&
		isSameText(one.title, other.title) &&
		isSameText(one.entry, other.entry)
	);
}

/** Every content once, in the order they came in. */
function withContents(
	contents: readonly EntityContent[],
	more: readonly EntityContent[]
): readonly EntityContent[] {
	return more.reduce<readonly EntityContent[]>(
		(all, content) =>
			all.some((each) => JSON.stringify(each) === JSON.stringify(content))
				? all
				: [...all, content],
		contents
	);
}

/** Why an entity is not saved, with what is known by then of an earlier try. */
interface Refusal {
	readonly problem: EntityProblem;
	/** What that try added, where that is known. */
	readonly arrived?: EntityContent | undefined;
	/** What became of the entities that the first entry was to make; `undefined` when no journal tells. */
	readonly made?: Made | undefined;
}

/** Which of the contents sent with one `request_id` the server added, as for a text: it does not say. */
function contentAmong(
	contents: readonly EntityContent[],
	saved: EntityWithJournal
): Pick<Refusal, 'arrived' | 'made'> {
	const alike = contents.filter(
		({ title, list }) => title === saved.title && list === saved.list_id
	);
	const entry = arrivedAmong(
		alike.map((each) => each.entry).filter((text) => text !== ''),
		saved.journal
	);
	// Without an entry of it in the journal, it can only be one that was sent without.
	const arrived = alike.find((each) => each.entry === (entry?.text ?? ''));
	if (!arrived || !entry) return { arrived };
	return { arrived: { ...arrived, entry: withMade(entry.text, entry.made) }, made: entry.made };
}

/** What the server has now, by its answer to a request. */
function savedBy(
	{ first_entry }: EntityToAdd,
	{ data, session, session_started }: AddedEntity
): SavedEntity {
	const starts = first_entry !== undefined && 'start' in first_entry;
	return {
		entity: data,
		session,
		wasThere: starts && !session_started,
		entryRemoved: session !== null && !data.journal.some((each) => each.session_id === session.id)
	};
}

/** What is typed of an entity to add, and what became of saving it. */
export class UnsavedEntity {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save failed; none before one, while one is under way and after one that did not. */
	problem: EntityProblem | undefined = $state.raw();
	/** Whether the browser keeps all of it as it is now, or refused to; `undefined` with nothing typed or without a keeper. */
	kept: boolean | undefined = $state();
	/** As in an `UnsavedText`, for the first entry. */
	unlinked: readonly string[] = $state.raw([]);
	/** Where the sheet was opened (`EntityAsTyped`), kept with the next input. */
	beside: string | undefined;

	#title = $state('');
	#list: string;
	#entry = $state('');
	#writingOn: WritingOn | undefined = $state.raw();
	/** What to keep of the text for the entity that is written on. */
	#text: TextAsTyped | undefined;
	/** Whether that text is being saved. */
	#writing = false;
	#typedAt = 0;
	/**
	 * What the server recognises a repeat by, so that a second try after a lost
	 * answer adds nothing twice. It stays when the text is edited
	 * (docs/design/api.md, Adding: `request_id`).
	 */
	#requestId: string = crypto.randomUUID();
	/** What was sent and may have arrived, which a next try of the same text sends again, its session included. */
	#sent: EntityToAdd | undefined = $state.raw();
	/** Whether a save was tried and no answer said that it was done, also when it never left the page. */
	#tried = $state(false);
	/** The title of what an earlier try did add, with other content: that entity is in the notebook, whatever becomes of a next try. */
	#arrived: string | undefined = $state();
	/** All that it added, where that is known. */
	#arrivedContent: EntityContent | undefined = $state.raw();
	/** Whether the user chose to add this as another entity, after that try. */
	#chosen = $state(false);
	/** All that was sent with this `request_id`, any one of which may have arrived. */
	#sentContents: readonly EntityContent[] = [];
	readonly #keeper: EntityKeeper | undefined;

	/**
	 * @param list - The id of the list to start on.
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(list: string, keeper?: EntityKeeper, typed?: EntityAsTyped) {
		this.#list = $state(list);
		this.#keeper = keeper;
		if (typed) this.take(typed);
	}

	/** The title, as it is typed. */
	get title(): string {
		return this.#title;
	}

	set title(title: string) {
		this.#title = title;
		this.#keepInput();
	}

	/** The id of the list it goes into. */
	get list(): string {
		return this.#list;
	}

	set list(list: string) {
		this.#list = list;
		this.#keepInput();
	}

	/** The first entry, as it is typed; blank for none. */
	get entry(): string {
		return this.#entry;
	}

	set entry(entry: string) {
		this.#entry = entry;
		this.#keepInput();
	}

	/** The moment of the last input, in the text for another entity too, in milliseconds since 1970. */
	get typedAt(): number {
		return this.#typedAt;
	}

	/** The entity to write on in place of adding this one, once the user chose one that matches. */
	get writingOn(): WritingOn | undefined {
		return this.#writingOn;
	}

	/** Whether nothing is typed: blanks are nothing, and a list alone is not either. */
	get isBlank(): boolean {
		return this.#title.trim() === '' && !this.hasText;
	}

	/** Whether a try to add this entity arrived or may have, so that it may be in the notebook already. */
	get mayHaveArrived(): boolean {
		return this.#sent !== undefined || this.#arrived !== undefined;
	}

	/**
	 * What the user has to choose about, before this is saved: an earlier try did add an
	 * entity, with other content. None once they chose, nor while a save is under way.
	 */
	get choice(): EntityChoice | undefined {
		const title = this.#arrived;
		if (title === undefined || this.#chosen || this.saving) return undefined;
		const saved = this.#arrivedContent;
		const typed = { title: this.#title, list: this.#list, entry: this.#entry };
		return { title, saved, isSame: isSameContent(typed, saved) };
	}

	/**
	 * Choose to add what is typed as another entity, which a save then does.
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
	 * Choose to leave it at what arrived, here or in the journal of the entity that is
	 * written on: all that is typed in the sheet is thrown away.
	 *
	 * @returns As for `addToo`.
	 */
	leave(): boolean {
		if (this.#catchUp()) return false;
		this.discard();
		return true;
	}

	/** Take it that the user has said which session the first entry goes into, as for an `UnsavedText`. */
	settleSession(): void {
		if (!isAboutSession(this.problem)) return;
		this.#catchUp();
		this.#forgetRefused();
		if (isAboutSession(this.problem)) this.problem = undefined;
		this.#keep();
	}

	/** Forgets a try whose session the server refused, as an `UnsavedText` does. */
	#forgetRefused(): void {
		if (isSessionRefused(this.problem) && !this.#sent) this.#tried = false;
	}

	/**
	 * Whether a save was tried and no answer said that it was done, also in an earlier
	 * page: it failed, or the page went before the answer came.
	 */
	get tried(): boolean {
		return this.#tried;
	}

	/** Whether a next try is the same request as one that failed, also one that never left the page. */
	get retries(): boolean {
		if (this.saving) return false;
		if (this.problem) return !ANOTHER_REQUEST.has(this.problem.reason);
		// Without a reason, as in a page loaded since, by what was tried.
		return this.#tried && !this.choice;
	}

	/** Go on from what was kept, by an earlier page or another tab. */
	take(typed: EntityAsTyped): void {
		const isSame = typed.requestId === this.#requestId;
		// Why what was typed before was not saved says nothing of the next.
		if (!isSame) this.problem = undefined;
		this.#title = typed.title;
		this.#list = typed.list;
		this.#takeTries(typed, isSame);
		this.#typedAt = typed.typedAt;
		this.beside = typed.beside;
		this.unlinked = [];
		this.kept = true;
		if (isSame && (this.saving || this.#writing) && this.toSave.mayHaveArrived)
			this.#takeOnItsWay(typed);
		else {
			this.#entry = typed.entry;
			this.#turnTo(typed.writingOn);
		}
	}

	/**
	 * Takes what became of earlier tries. Of the same entity, the other tab may not have heard
	 * yet that this one tried. Before anything was sent, what is typed there was never tried.
	 */
	#takeTries(typed: EntityAsTyped, isSame: boolean): void {
		const { requestId, sent, tried } = typed;
		const before = isSame ? this.#sentContents : [];
		this.#sentContents = withContents(
			before,
			typed.sentContents ?? (sent ? [contentOf(sent)] : [])
		);
		this.#requestId = requestId;
		this.#sent = sent ?? (isSame ? this.#sent : undefined);
		const isTriedHere = isSame && this.#tried && this.#sent !== undefined;
		this.#tried = (tried ?? sent !== undefined) || isTriedHere;
		this.#takeArrived(typed);
	}

	#takeArrived({ sent, arrived, arrivedContent, chosen }: EntityAsTyped): void {
		this.#arrived = arrived;
		this.#arrivedContent = arrivedContent;
		// Whoever sent something after that try chose to, also before there was a choice.
		this.#chosen = chosen ?? (arrived !== undefined && sent !== undefined);
	}

	/** Start afresh, as when another tab saved it or threw it away. The list stays. */
	drop(): void {
		this.#title = '';
		this.#entry = '';
		this.unlinked = [];
		this.#startRequest();
		this.#tried = false;
		this.#turnTo(undefined);
		this.kept = undefined;
		this.problem = undefined;
	}

	/** Has the next save be another request, with nothing known of earlier tries. */
	#startRequest(): void {
		this.#requestId = crypto.randomUUID();
		this.#sent = undefined;
		this.#sentContents = [];
		this.#arrived = undefined;
		this.#arrivedContent = undefined;
		this.#chosen = false;
	}

	/** Keep nothing of it any more, as when the user throws it away. */
	discard(): void {
		this.#keeper?.remove();
	}

	#keepInput(): void {
		this.unlinked = [];
		this.#typedAt = Date.now();
		this.#keep();
	}

	/** Keeps everything that is typed in one go. */
	#keep(): void {
		// As for a text: nothing of what is emptied can still arrive when none of it was sent.
		if (this.isBlank && !this.mayHaveArrived) {
			this.#tried = false;
			this.problem = undefined;
		}
		this.kept = this.#keeper?.keep({
			title: this.#title,
			list: this.#list,
			entry: this.#entry,
			requestId: this.#requestId,
			sent: this.#sent,
			tried: this.#tried || undefined,
			arrived: this.#arrived,
			sentContents: this.#sentContents.length > 0 ? this.#sentContents : undefined,
			arrivedContent: this.#arrivedContent,
			chosen: this.#chosen || undefined,
			typedAt: this.#typedAt,
			beside: this.beside,
			writingOn: this.#writingOn &&
				this.#text && { entity: matchOf(this.#writingOn.entity), text: this.#text }
		});
	}

	/**
	 * What was sent stays what it is, whatever another tab made of it meanwhile: only
	 * its words follow. The same text could go to two places otherwise.
	 */
	#takeOnItsWay({ entry, writingOn }: EntityAsTyped): void {
		const words = writingOn?.text.text ?? entry;
		if (!this.#writingOn) this.#entry = words;
		else if (writingOn?.entity.id === this.#writingOn.entity.id) this.#takeText(writingOn.text);
		else if (this.#text) this.#takeText({ ...this.#text, text: words });
	}

	/** Writes on the entity that was kept, or on none. */
	#turnTo(writingOn: EntityAsTyped['writingOn']): void {
		if (writingOn && writingOn.entity.id === this.#writingOn?.entity.id)
			this.#takeText(writingOn.text);
		else {
			this.#writingOn?.text.drop(); // So that a save of it that has not left yet sends nothing.
			this.#text = writingOn?.text;
			this.#writingOn = writingOn && {
				entity: writingOn.entity,
				text: this.#newText(writingOn.text)
			};
		}
	}

	/** Has the text for the entity that is written on go on from what was kept of it. */
	#takeText(typed: TextAsTyped): void {
		const own = typed.requestId === this.#text?.requestId ? this.#text : undefined;
		this.#text = withTriesOf(typed, own);
		this.#writingOn?.text.take(this.#text);
	}

	/** Makes a text for another entity, which is kept as a part of all that is typed here. */
	#newText(typed?: TextAsTyped): UnsavedText {
		const keeper = this.#keeper;
		if (!keeper) return new UnsavedText();
		const text: UnsavedText = new UnsavedText(
			{
				user: keeper.user,
				keep: (now) => this.#keepText(text, now),
				news: () => this.#newsOf(text)
			},
			typed
		);
		return text;
	}

	/** Keeps a text for another entity with the rest, unless another one took its place. */
	#keepText(text: UnsavedText, typed: TextAsTyped): boolean | undefined {
		if (this.#writingOn?.text !== text) return this.kept;
		// Nothing of it is in the journal of an entity that is gone, so it can go elsewhere.
		const isGone = text.problem?.reason === 'no-such-entity';
		this.#text = isGone
			? {
					text: typed.text,
					requestId: typed.requestId,
					tried: typed.tried,
					arrived: false,
					typedAt: typed.typedAt
				}
			: typed;
		this.#typedAt = typed.typedAt;
		this.#keep();
		return this.kept;
	}

	/** Takes what another tab kept, and gives what that has for a text. */
	#newsOf(text: UnsavedText): TextAsTyped | undefined {
		const isNews = this.#writingOn?.text === text && this.#catchUp();
		return isNews && this.#writingOn?.text === text ? this.#text : undefined;
	}

	/** Takes what another tab wrote, before this one writes over it. Gives whether there was anything. */
	#catchUp(): boolean {
		// What the browser refused is newer than what it has.
		const news = this.kept === false ? undefined : this.#keeper?.news();
		if (news) this.take(news);
		return news !== undefined;
	}

	/**
	 * Before a save: whether another tab has made something else of it, such as a text for
	 * another entity. That is taken up then: the same text could go to two places otherwise.
	 */
	#isElsewhere(): boolean {
		const there = this.kept === false ? undefined : this.#keeper?.peek();
		if (!there) return false;
		const isSame = there.requestId === this.#requestId;
		if (isSame && there.writingOn?.entity.id === this.#writingOn?.entity.id) return false;
		return this.#catchUp();
	}

	/** Whether there is a first entry, so that a session is needed. */
	get hasEntry(): boolean {
		return this.#entry.trim() !== '';
	}

	/**
	 * Which session the first entry goes into when a next try sends again what was
	 * sent before, so that nobody has to say it; `undefined` for any other try.
	 */
	get sentFor(): SessionOfText | undefined {
		return this.#repeats ? this.#sent?.first_entry : undefined;
	}

	/** What a save sends now: the text for the entity that is written on, or else this entity. */
	get toSave(): UnsavedText | this {
		return this.writingOn?.text ?? this;
	}

	/** Whether something is typed for a journal, of this entity or of the one that is written on. */
	get hasText(): boolean {
		return this.writingOn ? !this.writingOn.text.isBlank : this.hasEntry;
	}

	/**
	 * Whether the user can still choose to write on an entity that is there
	 * already. Not once a save was tried, unless nothing can have come of it: this
	 * entity may have been added after all, and its first entry would then be on both.
	 */
	get canWriteOn(): boolean {
		return !this.writingOn && !this.saving && !this.problem && !this.mayHaveArrived;
	}

	/** Write on an entity that is there already, with the first entry typed so far as the text for it. */
	writeOn(entity: Match): void {
		if (!this.canWriteOn) return;
		const text = this.#newText();
		const entry = this.#entry;
		this.#entry = '';
		this.#writingOn = { entity, text };
		// Which keeps all of it, once.
		text.text = entry;
	}

	/**
	 * Whether the user can go back to adding this entity. Not while the text is on
	 * its way to the other one, nor once it arrived there or may have: it would then
	 * be on both.
	 */
	get canAddInstead(): boolean {
		const text = this.writingOn?.text;
		return text !== undefined && !text.saving && !text.mayHaveArrived;
	}

	/** Go back to adding this entity, with the title and the list as they were and the text as its first entry. */
	addInstead(): void {
		if (!this.writingOn || !this.canAddInstead) return;
		const { text } = this.writingOn.text;
		this.#turnTo(undefined);
		this.entry = text;
	}

	/** Whether what is typed is what was sent before. */
	get #repeats(): boolean {
		return this.#sent !== undefined && this.#is(this.#sent);
	}

	/** Whether what is typed is just what a request adds. */
	#is({ request_id, title, list_id, first_entry }: EntityToAdd): boolean {
		return (
			!this.#writingOn &&
			request_id === this.#requestId &&
			title === this.#title &&
			list_id === this.#list &&
			(first_entry?.text ?? '') === (this.hasEntry ? this.#entry : '')
		);
	}

	/**
	 * Save it. A failure is kept in `problem`, and the same text can then be saved again.
	 * While one save is under way, another does nothing. The server is asked first who is
	 * logged in, as for an `UnsavedText`. Nothing is sent either when another tab has made
	 * something else of it, also while this one asked, which then shows here.
	 *
	 * @param sessionOfText - Which session the first entry goes into, asked only when
	 *     there is one and this repeats no request; `undefined` when the user has
	 *     yet to say.
	 * @returns What the server has now, or `undefined` when nothing was saved.
	 */
	async save(
		api: Api,
		campaign: string,
		sessionOfText: () => Promise<SessionOfText | undefined>
	): Promise<SavedEntity | undefined> {
		if (this.saving || this.#isElsewhere()) return undefined;
		this.saving = true;
		this.#forgetRefused();
		this.problem = undefined;
		this.unlinked = [];
		const id = this.#requestId;
		const request = await this.#request(sessionOfText);
		if (!request) {
			this.saving = false;
			if (this.#stillAdds(id)) this.problem = { reason: 'which-session' };
			return undefined;
		}
		const answer = await this.#send(api, campaign, request);
		// As for a text: another tab may have sent what arrived.
		this.#catchUp();
		const refusal = await this.#learn(api, campaign, answer);
		this.#catchUp();
		this.saving = false;
		if (refusal) this.#fail(refusal, request);
		if (!answer?.ok) return undefined;
		// Nothing more to say of earlier tries, while the sheet closes.
		this.#tried = false;
		this.#arrived = undefined;
		this.#arrivedContent = undefined;
		this.#chosen = false;
		// What another tab typed since stays there.
		if (this.#is(request)) this.discard();
		return savedBy(request, answer.value);
	}

	/**
	 * Save the text for the entity that is written on. Once it is saved, nothing of
	 * what was typed for a new entity is kept either.
	 *
	 * @param sessionOfText - As for `save`.
	 * @returns The server's answer, or `undefined` when nothing was saved: why is in
	 *     that text's `problem`, but for what another tab did to it.
	 */
	async saveText(
		api: Api,
		campaign: string,
		sessionOfText: () => Promise<SessionOfText | undefined>
	): Promise<AddedText | undefined> {
		if (!this.#writingOn || this.#writing || this.#isElsewhere()) return undefined;
		const { entity, text } = this.#writingOn;
		this.#writing = true;
		const saved = await text.save(api, campaign, entity.id, sessionOfText);
		this.#writing = false;
		// What another tab typed since stays there, and it may have saved the same or begun another.
		if (saved && this.writingOn?.text === text && text.isBlank) this.discard();
		return saved;
	}

	/** Whether this is still the entity of a request: not saved or thrown away by another tab, nor turned. */
	#stillAdds(requestId: string): boolean {
		return requestId === this.#requestId && !this.#writingOn;
	}

	/** Sends a request, unless it cannot go as the user's who typed it, or is not what is here any more. */
	async #send(api: Api, campaign: string, request: EntityToAdd) {
		this.#catchUp();
		if (!this.#stillAdds(request.request_id)) return undefined;
		// Kept from here on, so that a page loaded before the answer says that it was not saved.
		this.#tried = true;
		this.#keep();
		const refused = this.#keeper && (await notTheirs(api, this.#keeper.user));
		if (refused) return refused;
		this.#catchUp();
		if (!this.#stillAdds(request.request_id)) return undefined;
		// Kept before it goes, so that a page loaded before the answer sends the same again.
		this.#sent = request;
		this.#sentContents = withContents(this.#sentContents, [contentOf(request)]);
		this.#keep();
		return addEntity(api, campaign, request);
	}

	/** The request to send: the last one again for the same text, and otherwise a new one. */
	async #request(
		sessionOfText: () => Promise<SessionOfText | undefined>
	): Promise<EntityToAdd | undefined> {
		if (this.#repeats) return this.#sent;
		const entity = {
			request_id: this.#requestId,
			list_id: this.#list,
			title: this.#title,
			summary: ''
		};
		if (!this.hasEntry) return entity;
		const text = this.#entry;
		const session = await sessionOfText();
		return session && { ...entity, first_entry: { text, ...session } };
	}

	/** Finds out what an earlier try added, as an `UnsavedText` does. */
	async #learn(
		api: Api,
		campaign: string,
		problem: Answer<AddedEntity, EntityProblem> | undefined
	): Promise<Refusal | undefined> {
		if (!problem || problem.ok) return undefined;
		if (problem.reason !== 'saved-before') return { problem };
		const { arrived, made } = contentAmong(this.#sentContents, problem.saved);
		if (made) return { problem, arrived, made };
		const texts = this.#sentContents.map(({ entry }) => entry);
		const found = await findMade(api, campaign, texts);
		return found.ok ? { problem, arrived, made: found.value } : { problem: found };
	}

	#fail({ problem, arrived, made }: Refusal, request: EntityToAdd): void {
		if (!this.#stillAdds(request.request_id)) return;
		this.problem = problem;
		this.#tried = true;
		// The value belongs to what was saved then. The user is told so, and a
		// save they still ask for is of another entity.
		if (problem.reason === 'saved-before') {
			this.#startRequest();
			this.#arrived = problem.saved.title;
			this.#arrivedContent = arrived;
			this.#tried = false;
		}
		// There is nothing to choose about: what was saved then cannot be shown.
		if (problem.reason === 'saved-elsewhere') {
			this.#startRequest();
			this.#tried = false;
		}
		if (made) {
			this.unlinked = unlinkedIn(this.#entry, made);
			this.#entry = withMade(this.#entry, made);
		}
		// As for a text: not what another tab sent meanwhile.
		if (NOT_AGAIN.has(problem.reason) && isSameRequest(this.#sent, request)) this.#sent = undefined;
		this.#keep();
	}
}

/** What is kept of an entity to write on: not its summary, which the sheet does not show. */
function matchOf({ id, title, list_id, latest_session_number }: Match): Match {
	return { id, title, list_id, latest_session_number };
}
