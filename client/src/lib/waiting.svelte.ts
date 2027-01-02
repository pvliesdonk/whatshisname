// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What this user typed and has not saved, where it does not show by itself: what the main screen
// says of it, and what stands above the open journal. What is kept, and for how long, is
// kept-texts.svelte.ts's.

import type { AddSheetState } from '#lib/add-sheet.svelte.ts';
import type { Entity } from '#lib/api/client.ts';
import type { NumberedSession } from '#lib/campaign.svelte.ts';
import type { CorrectSheetState } from '#lib/correct-sheet.svelte.ts';
import type { JournalReader } from '#lib/journal.svelte.ts';
import type { KeptHere, LeftIn } from '#lib/kept-campaigns.svelte.ts';
import { sessionOf, type KeptEntryCorrections } from '#lib/kept-texts.svelte.ts';
import type { AnyWaiting } from '#lib/kept-typed.ts';
import { UnsavedEntity } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { hasPanel, titleNow, type ShownCampaign } from '#lib/shown-campaign.svelte.ts';
import { typedText } from '#lib/view/typed-mentions.ts';

/** Where all that is typed in the campaign is kept until it is saved, and what else is left over. */
type Kept = Omit<KeptHere, 'lastOf'>;

/** The campaign that the page has open. */
export interface CampaignOfWaiting {
	/** As the page shows it, which says who is logged in. */
	readonly shown: Pick<ShownCampaign, 'content'>;
	/** Gives the number that a session has now, as far as the page knows. */
	readonly numberNow: (session: NumberedSession) => number;
}

/** The sheets that something typed shows in while they are open. */
export interface TypingSheets {
	readonly add: Pick<AddSheetState, 'inSheet'>;
	readonly correct: Pick<CorrectSheetState, 'inSheet'>;
}

/** The panel that is open, as it is now. */
export interface OpenPanel {
	/** The id of its entity; none while no panel is open. */
	readonly entity: string | undefined;
	readonly journal: Pick<JournalReader, 'entries' | 'failed'> | undefined;
	/** Whether its entries can be chosen to correct. */
	readonly correctsEntries: boolean;
}

/** Who the user is while the page has no campaign to show: they are part of none, or all of theirs are archived and none is open. */
export interface InNoCampaign {
	/** The user's id; none while a campaign shows, or it is not known. */
	readonly user: string | undefined;
	/** The entities of the campaign that they were put out of, as far as the page knew them. */
	readonly entities: readonly Entity[];
}

/** What to say of something that comes back where it was typed. */
export interface NotSaved {
	/** Its own among all that waits. */
	readonly id: string;
	readonly words: string;
}

/**
 * Something typed that no panel or sheet can show: its entity is gone, or the campaign is, or it
 * names no campaign and has none to go to, or its place there is taken.
 */
export interface LeftOver {
	/** Its own among all that waits. */
	readonly id: string;
	/** What to say of it. */
	readonly about: string;
	/** What was typed. */
	readonly words: string;
	/** Throws it away. */
	readonly empty: () => void;
}

/** What to say of what is left over: its entity is gone, or the campaign is. */
const ABOUT_GONE = {
	text: m.text_left_over,
	correction: m.correction_left_over,
	entry: m.entry_correction_left_over
};

/**
 * What to say of it when it names no campaign: its entity can be in one that the user is not part
 * of any more, or in this one, with something typed about it already.
 */
const ABOUT_UNNAMED = {
	text: m.text_unplaced,
	correction: m.correction_unplaced,
	entry: m.entry_correction_unplaced
};

/** Something typed, and whether it is on its way. */
interface WithSaving {
	readonly text: { readonly saving: boolean };
}

/** What is not on its way. */
function notSaving<Each extends WithSaving>(waiting: readonly Each[]): readonly Each[] {
	return waiting.filter(({ text }) => !text.saving);
}

/**
 * Gives what is typed and not saved, apart from what is on its way or shows where it was typed.
 * Of an archived campaign it gives nothing: nothing can be done with it there until that is
 * brought back. What names no campaign is no part of that one, and is left over in it too.
 */
export class Waiting {
	readonly #campaign: CampaignOfWaiting['shown'];
	readonly #numberNow: CampaignOfWaiting['numberNow'];
	readonly #kept: Kept;
	readonly #sheets: TypingSheets;
	readonly #panel: OpenPanel;
	readonly #inNone: InNoCampaign;

	/**
	 * @param campaign - The campaign that is open.
	 * @param kept - Where what is typed is kept.
	 * @param sheets - The sheets it is typed in.
	 * @param panel - The panel that is open.
	 * @param inNone - Who is logged in when there is no campaign to say so.
	 */
	constructor(
		campaign: CampaignOfWaiting,
		kept: Kept,
		sheets: TypingSheets,
		panel: OpenPanel,
		inNone: InNoCampaign
	) {
		this.#campaign = campaign.shown;
		this.#numberNow = campaign.numberNow;
		this.#kept = kept;
		this.#sheets = sheets;
		this.#panel = panel;
		this.#inNone = inNone;
	}

	/** What to say of each text, correction and corrected entry whose entity's panel has it. */
	get notSaved(): readonly NotSaved[] {
		const { content } = this.#campaign;
		if (this.#isArchived) return [];
		const titled = <Typed extends { readonly entity: string }>(typed: readonly Typed[]) =>
			typed
				.filter(({ entity }) => hasPanel(content, entity))
				.map((each) => ({ ...each, title: titleNow(content, { id: each.entity, title: '' }) }));
		return [
			...titled(this.#texts).map(({ entity, title }) => ({
				id: `text-${entity}`,
				words: m.text_not_saved({ title })
			})),
			...titled(this.#corrections).map(({ entity, title }) => ({
				id: `correction-${entity}`,
				words: m.correction_not_saved({ title })
			})),
			...titled(this.#entries).map(({ entry, title, session }) => ({
				id: `entry-${entry}`,
				words: m.entry_correction_not_saved({ title, number: session })
			}))
		];
	}

	/**
	 * What was typed about each entity that is gone, and what names no campaign and has none to go
	 * to; of a user who is part of none, all that was typed.
	 */
	get leftOver(): readonly LeftOver[] {
		const { content } = this.#campaign;
		const beside = this.#kept.leftBeside(content).flatMap((each) => this.#leftIn(each));
		if (!content || this.#isArchived) return beside;
		// What the sheet of ＋ holds comes back with ＋.
		const isLeft = ({ entity, text }: AnyWaiting) =>
			!(text instanceof UnsavedEntity) && !hasPanel(content, entity);
		return [...this.#leftIn({ kept: this.#kept, isLeft }), ...beside];
	}

	/** What is left over of what the user typed in one campaign, or of what names none. */
	#leftIn({ kept, isLeft }: LeftIn): readonly LeftOver[] {
		const user = this.#user;
		if (user === undefined) return [];
		// One entity can have a text in its campaign and one that names none.
		const mark = kept.campaign ?? 'unnamed';
		const about = kept.campaign === undefined ? ABOUT_UNNAMED : ABOUT_GONE;
		return [
			...notSaving(kept.texts.waitingOf(user))
				.filter(isLeft)
				.map(({ entity, title, text }) => ({
					id: `text-${mark}-${entity}`,
					about: about.text({ title }),
					words: this.#withTitles(text.text),
					empty: () => {
						text.text = '';
					}
				})),
			...this.#notInSheet(kept.entities.waitingOf(user))
				.filter(isLeft)
				.map(({ entity, title, text }) => ({
					id: `correction-${mark}-${entity}`,
					about: about.correction({ title }),
					words: `${text.title}\n${text.summary}`.trim(),
					empty: () => {
						text.discard();
					}
				})),
			...this.#notInSheet(this.#entriesIn(kept, user))
				.filter(isLeft)
				.map(({ entry, title, session, text }) => ({
					id: `entry-${mark}-${entry}`,
					about: about.entry({ title, number: session }),
					words: this.#withTitles(text.text),
					empty: () => {
						text.discard();
					}
				})),
			...kept.sheets
				.waitingOf(user)
				.filter(({ text }) => !text.toSave.saving && (!text.writingOn || text.hasText))
				.filter(isLeft)
				.map(({ text: typed }) => ({
					id: `sheet-${mark}`,
					about: typed.writingOn
						? about.text({ title: typed.writingOn.entity.title })
						: m.sheet_left_over(),
					words: this.#withTitles(
						typed.writingOn ? typed.writingOn.text.text : `${typed.title}\n${typed.entry}`.trim()
					),
					empty: () => {
						typed.discard();
						kept.sheets.letGoOf(user);
					}
				}))
		];
	}

	/** What to say of what waits for ＋ while its sheet is closed. */
	get leftInSheet(): string | undefined {
		const { content } = this.#campaign;
		const unsaved = content && this.#kept.sheets.waitingFor(content.user.id);
		if (!unsaved || this.#isArchived || this.#sheets.add.inSheet || unsaved.toSave.saving)
			return undefined;
		const { writingOn, title, hasText } = unsaved;
		if (writingOn)
			return hasText
				? m.sheet_text_not_saved({ title: titleNow(content, writingOn.entity) })
				: undefined;
		return title.trim() === '' ? m.first_entry_not_saved() : m.entity_not_saved({ title });
	}

	/**
	 * The corrected entries of the open journal that cannot be chosen to go on with: their entry was
	 * removed, or the journal cannot be read. One stays while it is in the open sheet, so that
	 * focus can go back to it.
	 */
	get outOfReach(): ReturnType<KeptEntryCorrections['waitingOf']> {
		const { entity: open, journal, correctsEntries } = this.#panel;
		if (this.#isArchived) return [];
		return this.#keptEntries.filter(({ entity, entry, text }) => {
			if (entity !== open || (text.saving && text !== this.#inCorrectSheet)) return false;
			if (!journal?.entries) return journal?.failed ?? false;
			return !correctsEntries || !journal.entries.some(({ id }) => id === entry);
		});
	}

	get #isArchived(): boolean {
		return this.#campaign.content?.campaign.archived ?? false;
	}

	get #user(): string | undefined {
		return this.#campaign.content?.user.id ?? this.#inNone.user;
	}

	get #inCorrectSheet() {
		return this.#sheets.correct.inSheet?.typed;
	}

	/** The texts, apart from the one in the open panel. */
	get #texts() {
		const { content } = this.#campaign;
		const user = this.#user;
		if (user === undefined) return [];
		return this.#kept.texts.waitingOf(user).filter(({ entity, text }) => {
			return !text.saving && !(entity === this.#panel.entity && hasPanel(content, entity));
		});
	}

	/** The corrections of entities, apart from the one in the open sheet. */
	get #corrections() {
		const user = this.#user;
		return user === undefined ? [] : this.#notInSheet(this.#kept.entities.waitingOf(user));
	}

	get #keptEntries() {
		const user = this.#user;
		return user === undefined ? [] : this.#entriesIn(this.#kept, user);
	}

	/** The corrections of entries that the user typed in one campaign, each with the number that its session has now. */
	#entriesIn({ entries }: Pick<Kept, 'entries'>, user: string) {
		return entries
			.waitingOf(user)
			.map((each) => ({ ...each, session: this.#numberNow(sessionOf(each)) }));
	}

	/** The corrections of entries, apart from the one in the open sheet. */
	get #entries() {
		return this.#notInSheet(this.#keptEntries);
	}

	/** Corrections, apart from the one in the open sheet. */
	#notInSheet<Correction extends WithSaving>(corrections: readonly Correction[]) {
		return notSaving(corrections).filter(({ text }) => text !== this.#inCorrectSheet);
	}

	/** A text with the titles of the entities it mentions, in place of how a mention is stored. */
	#withTitles(stored: string): string {
		return typedText(stored, this.#campaign.content?.entities.data ?? this.#inNone.entities).shown;
	}
}
