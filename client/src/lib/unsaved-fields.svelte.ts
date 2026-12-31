// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What holds for every correction that a user types and that is not saved yet, whatever
// the fields: a lost answer, a refusal for what someone else changed meanwhile, and
// another tab. What differs between them is with each: `correction.svelte.ts` for an
// entity's title and summary, `entry-correction.svelte.ts` for an entry's text,
// `member-correction.svelte.ts` for a member's name, `campaign-correction.svelte.ts` for a
// campaign's name and the number of its first session, and `list-correction.svelte.ts` for a
// list's name and whether it has a checkbox.

import type {
	Answer,
	Api,
	CorrectCampaignFailure,
	CorrectEntityFailure,
	CorrectEntryFailure,
	CorrectListFailure,
	CorrectMemberFailure,
	EntityWithJournal,
	Read
} from '#lib/api/client.ts';
import { notTheirs } from '#lib/journal.svelte.ts';

/** Every field that can be corrected, as it is or as someone types it. */
type Words<Name extends string> = Readonly<Record<Name, string>>;

/** Some of the fields that can be corrected. */
type Fields<Name extends string> = Partial<Words<Name>>;

/**
 * What a user corrects: each field as they last read it, and the `position` of the first
 * of those reads. Of a field that was changed after that, what they read is what they
 * chose about (`choose`).
 */
export type Start<Name extends string> = Words<Name> & { readonly position: string };

/** Which fields were changed by someone else meanwhile, each as it is now, and up to which change that is true. */
interface ChangedMeanwhile<Name extends string> {
	readonly position: string;
	readonly now: Fields<Name>;
}

/** Two versions of each field that was changed meanwhile, for the user to choose from. */
export interface FieldsChoice<Name extends string> {
	/** What the notebook has now. */
	readonly theirs: Fields<Name>;
	/** What the user typed. */
	readonly mine: Fields<Name>;
	/** What else they corrected, which a save sends whichever they choose. */
	readonly besides: Fields<Name>;
}

/** Every reason why the server may not save a correction. */
type Reason = (
	| CorrectCampaignFailure
	| CorrectEntityFailure
	| CorrectEntryFailure
	| CorrectListFailure
	| CorrectMemberFailure
)['reason'];

/** That the campaign does not have (any more) what is to be corrected, an entity that the text mentions, or the list of one to add with it. For a list, what is to be corrected is the list. */
type Gone =
	'no-such-entity' | 'no-such-entry' | 'no-such-list' | 'no-such-member' | 'no-such-mention';

/** That another list has the name, which is `list`: only a list's correction is refused so. */
type NameTaken = Extract<CorrectListFailure, { reason: 'list-name-taken' }>;

/** Why a correction that was sent is not saved, but for a field that was changed meanwhile. */
type SentProblem<Missing extends Gone, Taken extends NameTaken = never> =
	| Taken
	| Exclude<CorrectEntityFailure, { reason: Gone | 'changed-since' }>
	// One for each reason, so that a check of the reason leaves the others.
	| { [Each in Missing]: { readonly reason: Each } }[Missing];

/** Why a correction is not saved, but for a field that was changed meanwhile, which is in `changed`. */
type FieldsProblem<Missing extends Gone, Taken extends NameTaken = never> =
	SentProblem<Missing, Taken> | { readonly reason: 'another-user' };

/** That a field was changed meanwhile, as the server refuses it. */
type ChangedSince<Name extends string> = {
	readonly reason: 'changed-since';
	/** Whether the user knows what is there now, where its words do not tell: an earlier try is known to have arrived. */
	readonly isKnown?: boolean | undefined;
} & ChangedMeanwhile<Name>;

/** What the server answers to a correction: with `Corrected`, what it corrected or what that is in. */
export type SentAnswer<
	Name extends string,
	Missing extends Gone,
	Corrected = EntityWithJournal,
	Taken extends NameTaken = never
> = Answer<Read<Corrected>, SentProblem<Missing, Taken> | ChangedSince<Name>>;

/** What became of a save: also that nothing was sent, as it is not the user's who is logged in. */
type FieldsAnswer<
	Name extends string,
	Missing extends Gone,
	Corrected,
	Taken extends NameTaken
> = Answer<Read<Corrected>, FieldsProblem<Missing, Taken> | ChangedSince<Name>>;

/** How the correction of one thing is sent, and read back from the answer. */
interface FieldsRequest<
	Name extends string,
	Missing extends Gone,
	Corrected,
	Taken extends NameTaken
> {
	/** Sends these fields, based on the read with this position. */
	readonly correct: (
		position: string,
		fields: Fields<Name>
	) => Promise<SentAnswer<Name, Missing, Corrected, Taken>>;
	/** Every field as an answer has it. */
	readonly wordsIn: (corrected: Corrected) => Words<Name>;
	/**
	 * What to keep of the request that sends these fields, before it goes, by the position in
	 * the refusal that it goes on from, if any. Without it nothing is added with a correction.
	 */
	readonly toAdd?: (fields: Fields<Name>, refusedAt?: string) => AddingRequest | undefined;
}

/** The request that adds entities with a correction, as it was last sent. */
export interface AddingRequest {
	/** What the server recognises a repeat by. */
	readonly requestId: string;
	/** The position that the last try was based on: only the very same request is a repeat. */
	readonly position: string;
	/** Every text sent with this `requestId`, the last one last: any one of them may have arrived. */
	readonly texts: readonly string[];
}

/** What a correction needs to go on after the page is gone. */
export interface FieldsAsTyped<Name extends string> {
	/** Every field as it is typed, one that is emptied too. */
	readonly words: Words<Name>;
	/** What the user started from. */
	readonly start: Start<Name>;
	/** All that was sent and may have arrived. */
	readonly sent?: readonly Fields<Name>[] | undefined;
	/** Whether a save was tried and no answer said what became of it. */
	readonly tried?: boolean | undefined;
	/** What the last save was refused for. */
	readonly changed?: ChangedMeanwhile<Name> | undefined;
	/** What was sent to add entities with it. A value kept before this was has none. */
	readonly adding?: AddingRequest | undefined;
	/** The moment of the last input, in milliseconds since 1970: what the user typed last. */
	readonly typedAt: number;
}

/** Keeps one user's correction of one thing over the end of the page (`kept-texts.svelte.ts`). */
export interface FieldsKeeper<Name extends string> {
	/** The id of the user who typed it. */
	readonly user: string;
	/** Keep it in place of what was kept, or nothing when it corrects nothing. Gives whether that worked; `undefined` for nothing. */
	keep: (typed: FieldsAsTyped<Name>) => boolean | undefined;
	/** What another tab kept of it since it was last kept or read here, if anything. */
	news: () => FieldsAsTyped<Name> | undefined;
}

/** After these the server has said that it saved nothing, so that nothing of that try can still show up. */
const SAVED_NOTHING: ReadonlySet<Reason> = new Set<Reason>([
	'campaign-archived',
	'changed-since',
	'list-name-taken',
	'login-ended',
	'no-such-entity',
	'no-such-entry',
	'no-such-list',
	'no-such-member',
	'no-such-mention'
]);

/** After these a next save is not the same again: another user's, or one with another text. */
const ANOTHER_REQUEST: ReadonlySet<Reason | 'another-user'> = new Set<Reason | 'another-user'>([
	'another-user',
	'no-such-list',
	'no-such-mention'
]);

/** Two of these as one, once another tab kept the one that is `newer`. */
function withTextsOf(newer: AddingRequest, own: AddingRequest | undefined): AddingRequest {
	if (newer.requestId !== own?.requestId) return newer;
	const others = own.texts.filter((text) => !newer.texts.includes(text));
	return { ...newer, texts: [...others, ...newer.texts] };
}

function hasFields(fields: object): boolean {
	return Object.keys(fields).length > 0;
}

/**
 * What a user types to correct the fields of one thing, and what became of saving it. Each
 * kind of thing has a class of its own, which gives the fields their names, says what can
 * be saved and sends it.
 */
export abstract class UnsavedFields<
	Name extends string,
	Missing extends Gone,
	Corrected = EntityWithJournal,
	Taken extends NameTaken = never
> {
	/** Whether a save is under way. */
	saving: boolean = $state(false);
	/** Why the last save saved nothing, unless that is in `changed`; none before one, while one is under way and after one that did. */
	problem: FieldsProblem<Missing, Taken> | undefined = $state.raw();
	/** Whether the browser keeps it as it is now, or refused to; `undefined` with nothing corrected or without a keeper. */
	kept: boolean | undefined = $state();

	readonly #names: readonly Name[];
	/** Every field as it is typed. */
	#words: Words<Name>;
	#start: Start<Name>;
	/** All that was sent and may have arrived, since nobody can tell a try whose answer is lost from one that never came. */
	#sent: readonly Fields<Name>[] = $state.raw([]);
	#tried = $state(false);
	#changed: ChangedMeanwhile<Name> | undefined = $state.raw();
	#typedAt = 0;
	/** What was sent to add entities with it, until one is known to have arrived. */
	protected adding: AddingRequest | undefined;
	readonly #keeper: FieldsKeeper<Name> | undefined;

	/**
	 * @param names - The fields that can be corrected, in the order in which they are kept and sent.
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(names: readonly Name[], keeper?: FieldsKeeper<Name>, typed?: FieldsAsTyped<Name>) {
		this.#names = names;
		this.#words = $state.raw(this.#wordsFrom(() => ''));
		this.#start = $state.raw({ position: '', ...this.#words });
		this.#keeper = keeper;
		if (typed) this.take(typed);
	}

	/** Every field as it is typed. */
	protected get words(): Words<Name> {
		return this.#words;
	}

	/** The position of the read that the user began from. */
	protected get position(): string {
		return this.#start.position;
	}

	/** Takes what is typed in one field. */
	protected type(name: Name, text: string): void {
		this.#words = this.#wordsFrom((each) => (each === name ? text : this.#words[each]));
		this.#typedAt = Date.now();
		this.#keep();
	}

	/** The moment of the last input, in milliseconds since 1970. */
	get typedAt(): number {
		return this.#typedAt;
	}

	/**
	 * What a save sends: each field that differs from what the user started from. Also one
	 * that is as it was then, once a try with another value may have arrived.
	 */
	get #fields(): Fields<Name> {
		const words = this.#wordsFrom((name) => this.asSent(name, this.#words[name]));
		return this.#fieldsWhere(
			words,
			(name) =>
				words[name] !== this.#start[name] || this.#sent.some((each) => each[name] !== undefined)
		);
	}

	/** Whether a save sends this field. */
	protected corrects(name: Name): boolean {
		return this.#fields[name] !== undefined;
	}

	/** What a save sends for what is typed in a field: the same for two texts that mean the same, as "05" and "5" do for a number. */
	protected asSent(_name: Name, text: string): string {
		return text;
	}

	/** Whether there is nothing to save. What cannot be saved, as an emptied title, is something too. */
	get isBlank(): boolean {
		return !hasFields(this.#fields);
	}

	/** Whether what is typed can be saved. */
	abstract get isComplete(): boolean;

	/** Whether a try that seemed to fail may have arrived. */
	get mayHaveArrived(): boolean {
		return this.#sent.length > 0;
	}

	/** Whether a save was tried and no answer said what became of it, also in an earlier page. Not once the server refused the name, by which nothing arrived, though another tab that was open on it meanwhile can still say so. */
	get tried(): boolean {
		return this.#tried;
	}

	/** Which fields the last save was refused for, also in an earlier page: they were changed by someone else meanwhile. */
	get changed(): ChangedMeanwhile<Name> | undefined {
		return this.#changed;
	}

	/**
	 * What the user has to choose about before a save can go through: what is typed for each
	 * field that was changed meanwhile, or what the notebook has there now. None while it is
	 * being saved or cannot be, nor of a field that is typed as it is now or taken back.
	 */
	get choice(): FieldsChoice<Name> | undefined {
		const now = this.#changed?.now;
		if (!now || this.saving || !this.isComplete) return undefined;
		const fields = this.#fields;
		const theirs = this.#fieldsWhere(
			now,
			(name) => fields[name] !== undefined && fields[name] !== now[name]
		);
		if (!hasFields(theirs)) return undefined;
		return {
			theirs,
			mine: this.#fieldsWhere(fields, (name) => theirs[name] !== undefined),
			besides: this.#fieldsWhere(fields, (name) => now[name] === undefined)
		};
	}

	/**
	 * Choose one version of the fields in `choice`, which a save then goes on with: with the
	 * user's own it replaces what they saw there, and nothing that came after that.
	 *
	 * The start keeps its `position`: a refusal names only what was sent, so of another field
	 * nobody knows yet whether it was changed as well.
	 *
	 * @returns Whether that holds: not when another tab has made something else of it, which then shows here.
	 */
	choose(version: 'mine' | 'theirs'): boolean {
		if (this.#catchUp()) return false;
		const theirs = this.choice?.theirs;
		if (!theirs) return false;
		this.#start = { ...this.#start, ...theirs };
		if (version === 'theirs') this.#words = { ...this.#words, ...theirs };
		this.#changed = undefined;
		this.#keep();
		return true;
	}

	/** Whether `problem` says nothing any more of what is typed now. */
	protected isProblemOver(): boolean {
		return false;
	}

	/** Whether a next save tries the same again, as the same user. */
	get retries(): boolean {
		if (!this.#tried || this.saving) return false;
		return this.problem === undefined || !ANOTHER_REQUEST.has(this.problem.reason);
	}

	/** Correct what the user reads now. What is typed already goes on from what it started from. */
	begin(start: Start<Name>): void {
		if (this.isBlank && !this.saving) this.#restart(start);
	}

	/** Go on from what was kept, by an earlier page or another tab. */
	take(typed: FieldsAsTyped<Name>): void {
		const { words, start, sent = [], tried, changed, adding, typedAt } = typed;
		// Of the same correction the other tab may not have heard yet what this one sent. Before
		// anything was, what is typed there was never tried, whatever was tried here.
		const goesOn = start.position === this.#start.position;
		if (!goesOn) this.problem = undefined;
		this.#words = this.#wordsFrom((name) => words[name]);
		this.#start = start;
		this.#sent = goesOn ? this.#withFields(this.#sent, sent) : sent;
		this.#tried = tried ?? (goesOn && this.#tried && this.mayHaveArrived);
		this.#changed = changed;
		const own = goesOn ? this.adding : undefined;
		this.adding = adding ? withTextsOf(adding, own) : own;
		this.#typedAt = typedAt;
		this.#endProblem();
		this.kept = true;
	}

	/** Correct nothing any more, as when another tab saved it or threw it away. */
	drop(): void {
		this.#restart(this.#start);
	}

	/** Throw away what is typed. */
	discard(): void {
		this.drop();
		this.#keep();
	}

	#restart(start: Start<Name>): void {
		this.#start = start;
		this.#words = this.#wordsFrom((name) => start[name]);
		this.#sent = [];
		this.adding = undefined;
		this.kept = undefined;
		this.#settle();
	}

	/** Says nothing any more of earlier saves. */
	#settle(): void {
		this.#tried = false;
		this.#changed = undefined;
		this.problem = undefined;
	}

	#endProblem(): void {
		if (this.isProblemOver()) this.problem = undefined;
	}

	#keep(): void {
		if (this.isBlank) this.#settle();
		this.#endProblem();
		this.kept = this.#keeper?.keep({
			words: this.#words,
			start: this.#start,
			sent: this.#sent.length > 0 ? this.#sent : undefined,
			tried: this.#tried || undefined,
			changed: this.#changed,
			adding: this.adding,
			typedAt: this.#typedAt
		});
	}

	/**
	 * Save it. A failure is kept in `problem`, or in `changed`, and what is typed stays.
	 * While one save is under way, another does nothing. The server is asked first who is
	 * logged in, as for a text (`UnsavedText`). Nothing is sent when another tab has
	 * typed something else, which then shows here.
	 *
	 * @returns What the server answered, or `undefined` when nothing was saved.
	 */
	protected async saveAs(
		api: Api,
		request: FieldsRequest<Name, Missing, Corrected, Taken>
	): Promise<Read<Corrected> | undefined> {
		if (this.saving || !this.#canGo()) return undefined;
		this.saving = true;
		this.problem = undefined;
		this.#changed = undefined;
		// Kept from here on, so that a page loaded before the answer says that it was not saved.
		this.#tried = true;
		this.#keep();
		const [{ position }, words] = [this.#start, this.#words];
		const answer = await this.#send(api, request, words);
		this.#catchUp();
		this.settleWords();
		this.saving = false;
		// Unless another tab has saved this one and begun another.
		if (answer && this.#start.position === position)
			this.#settleWith(answer, words, request.wordsIn);
		return answer?.ok ? answer.value : undefined;
	}

	/** Whether there is something to send that no other tab has made something else of. */
	#canGo(): boolean {
		return !this.#isChangedElsewhere() && !this.isBlank && this.isComplete;
	}

	/** Sends it, unless it cannot go as the user's who typed it, or is not what is typed any more. */
	async #send(
		api: Api,
		request: FieldsRequest<Name, Missing, Corrected, Taken>,
		words: Words<Name>
	): Promise<FieldsAnswer<Name, Missing, Corrected, Taken> | undefined> {
		const refused = this.#keeper && (await notTheirs(api, this.#keeper.user));
		// Nothing went, so nothing counts as sent.
		if (refused) return refused;
		if (!this.#canGo() || !this.#isSame(words, this.#words)) return undefined;
		const [fields, before] = [this.#fields, this.#sent];
		// Kept before it goes, so that a page loaded before the answer knows it for the user's own.
		this.#sent = this.#withFields(before, [fields]);
		const answer = await this.#replacingKnown(request, fields);
		const wasSent = before.some((each) => this.#isSame(each, fields));
		if (!answer.ok && SAVED_NOTHING.has(answer.reason) && !wasSent)
			this.#sent = this.#sent.filter((each) => !this.#isSame(each, fields));
		return answer;
	}

	/**
	 * Sends a correction, and once more when the user knows what it was refused for: it is
	 * what they started from or chose to replace, or their own, of an earlier try that did
	 * arrive, its answer lost, after which they typed on. The second is based on what the
	 * refusal gave, so that it overwrites nobody who changed the field after that. It does not
	 * go once another tab has saved this correction and begun another.
	 */
	async #replacingKnown(
		request: FieldsRequest<Name, Missing, Corrected, Taken>,
		fields: Fields<Name>
	): Promise<SentAnswer<Name, Missing, Corrected, Taken>> {
		const { position } = this.#start;
		const answer = await this.#go(request, fields);
		if (answer.ok || !('now' in answer)) return answer;
		if (!(answer.isKnown ?? !hasFields(this.#news(answer.now)))) return answer;
		this.#catchUp();
		if (this.#start.position !== position) return answer;
		this.settleWords();
		return this.#go(request, this.#settled(fields), answer.position);
	}

	/**
	 * Sends these fields once, and keeps before that what a repeat of it needs.
	 *
	 * @param refusedAt - The position in the refusal that this goes on from.
	 */
	#go(
		request: FieldsRequest<Name, Missing, Corrected, Taken>,
		fields: Fields<Name>,
		refusedAt?: string
	): Promise<SentAnswer<Name, Missing, Corrected, Taken>> {
		if (request.toAdd) this.adding = request.toAdd(fields, refusedAt);
		this.#keep();
		return request.correct(refusedAt ?? this.#start.position, fields);
	}

	/** A text in which what earlier tries added is not to be added again. */
	protected settled(text: string): string {
		return text;
	}

	/** Has what is typed add nothing again. */
	protected settleWords(): void {
		const words = this.#wordsFrom((name) => this.settled(this.#words[name]));
		// The same words again would count as a change for whatever follows them, as the
		// question whether to remove an entry does.
		if (!this.#isSame(words, this.#words)) this.#words = words;
	}

	#settled(fields: Fields<Name>): Fields<Name> {
		const entries = this.#names.map((name) => [name, fields[name]] as const);
		return Object.fromEntries(
			entries.flatMap(([name, text]) => (text === undefined ? [] : [[name, this.settled(text)]]))
		) as Fields<Name>;
	}

	/** Those that are neither what the user read there last nor sent from here. */
	#news(now: Fields<Name>): Fields<Name> {
		return this.#fieldsWhere(
			now,
			(name) =>
				now[name] !== this.#start[name] && !this.#sent.some((each) => each[name] === now[name])
		);
	}

	#settleWith(
		answer: FieldsAnswer<Name, Missing, Corrected, Taken>,
		words: Words<Name>,
		wordsIn: FieldsRequest<Name, Missing, Corrected, Taken>['wordsIn']
	): void {
		if (answer.ok)
			this.#confirm({ position: answer.value.position, ...wordsIn(answer.value.data) }, words);
		// Nothing is left of it when another tab saved the same or threw it away.
		else if (!this.isBlank) this.#fail(answer);
	}

	#fail(failure: FieldsProblem<Missing, Taken> | ChangedSince<Name>): void {
		if ('now' in failure) {
			const news = this.#news(failure.now);
			const now = hasFields(news) ? news : failure.now;
			this.#changed = { position: failure.position, now };
			this.#tried = false;
			// What came of earlier tries of these is known now: it is not what the notebook has.
			this.#sent = this.#sent
				.map((each) => this.#fieldsWhere(each, (name) => now[name] === undefined))
				.filter(hasFields);
		} else {
			this.problem = failure;
			// The same again is no repeat of one that may have arrived: it is a name to change.
			if (failure.reason === 'list-name-taken') this.#tried = false;
		}
		this.#keep();
	}

	/**
	 * Goes on from what the server has now.
	 *
	 * @param words - Every field when it was sent: what another tab typed since stays.
	 */
	#confirm(saved: Start<Name>, words: Words<Name>): void {
		const typed = this.#words;
		this.#restart(saved);
		this.#words = this.#wordsFrom((name) =>
			typed[name] === this.settled(words[name]) ? saved[name] : typed[name]
		);
		this.#keep();
	}

	/** Takes what another tab wrote, before this one writes over it. Gives whether there was anything. */
	#catchUp(): boolean {
		// What the browser refused is newer than what it has.
		const news = this.kept === false ? undefined : this.#keeper?.news();
		if (news) this.take(news);
		return news !== undefined;
	}

	/** Takes what another tab wrote, and gives whether that is another text. */
	#isChangedElsewhere(): boolean {
		const words = this.#words;
		this.#catchUp();
		return !this.#isSame(words, this.#words);
	}

	#wordsFrom(textOf: (name: Name) => string): Words<Name> {
		return Object.fromEntries(this.#names.map((name) => [name, textOf(name)])) as Words<Name>;
	}

	/** The fields for which `is` holds. */
	#fieldsWhere(fields: Fields<Name>, is: (name: Name) => boolean): Fields<Name> {
		const names = this.#names.filter((name) => fields[name] !== undefined && is(name));
		return Object.fromEntries(names.map((name) => [name, fields[name]])) as Fields<Name>;
	}

	#isSame(one: Fields<Name>, other: Fields<Name>): boolean {
		return this.#names.every((name) => one[name] === other[name]);
	}

	/** Every set of fields once. */
	#withFields(
		all: readonly Fields<Name>[],
		more: readonly Fields<Name>[]
	): readonly Fields<Name>[] {
		return more.reduce<readonly Fields<Name>[]>(
			(sofar, fields) =>
				sofar.some((each) => this.#isSame(each, fields)) ? sofar : [...sofar, fields],
			all
		);
	}
}
