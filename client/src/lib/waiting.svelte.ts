// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What this user typed and has not saved, where it does not show by itself: what the main screen
// says of it, and what stands above the open journal. What is kept, and for how long, is
// kept-texts.svelte.ts's.

import type { AddSheetState } from '#lib/add-sheet.svelte.ts';
import type { Entity } from '#lib/api/client.ts';
import type { CorrectSheetState } from '#lib/correct-sheet.svelte.ts';
import type { JournalReader } from '#lib/journal.svelte.ts';
import type { KeptEntryCorrections } from '#lib/kept-texts.svelte.ts';
import type { KeptTyped } from '#lib/kept-typed.ts';
import { m } from '#lib/paraglide/messages.js';
import { hasPanel, titleNow, type ShownCampaign } from '#lib/shown-campaign.svelte.ts';
import { typedText } from '#lib/view/typed-mentions.ts';

/** Where all that is typed is kept until it is saved. */
type KeptStores = Pick<KeptTyped, 'texts' | 'sheets' | 'entities' | 'entries'>;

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
	/** Whether its entries have Correct. */
	readonly correctsEntries: boolean;
}

/** Who the user is while they are part of no campaign, so that there is none to show. */
export interface InNoCampaign {
	/** The user's id; none while they are in a campaign, or it is not known. */
	readonly user: string | undefined;
	/** The entities of the campaign they were part of, as far as the page knew them. */
	readonly entities: readonly Entity[];
}

/** What to say of something that comes back where it was typed. */
export interface NotSaved {
	/** Its own among all that waits. */
	readonly id: string;
	readonly words: string;
}

/** Something typed that no panel or sheet can show: its entity is gone, or the campaign is. */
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

/** Gives what is typed and not saved, apart from what is on its way or shows where it was typed. */
export class Waiting {
	readonly #campaign: ShownCampaign;
	readonly #kept: KeptStores;
	readonly #sheets: TypingSheets;
	readonly #panel: OpenPanel;
	readonly #inNone: InNoCampaign;

	/**
	 * @param campaign - The campaign as the page shows it, which says who is logged in.
	 * @param kept - Where what is typed is kept.
	 * @param sheets - The sheets it is typed in.
	 * @param panel - The panel that is open.
	 * @param inNone - Who is logged in when there is no campaign to say so.
	 */
	constructor(
		campaign: ShownCampaign,
		kept: KeptStores,
		sheets: TypingSheets,
		panel: OpenPanel,
		inNone: InNoCampaign
	) {
		this.#campaign = campaign;
		this.#kept = kept;
		this.#sheets = sheets;
		this.#panel = panel;
		this.#inNone = inNone;
	}

	/** What to say of each text, correction and corrected entry whose entity's panel has it. */
	get notSaved(): readonly NotSaved[] {
		const { content } = this.#campaign;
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

	/** What was typed about each entity that is gone; without a campaign, all that was typed. */
	get leftOver(): readonly LeftOver[] {
		const { content } = this.#campaign;
		const isGone = ({ entity }: { readonly entity: string }) => !hasPanel(content, entity);
		return [
			...this.#texts.filter(isGone).map(({ entity, title, text }) => ({
				id: `text-${entity}`,
				about: m.text_left_over({ title }),
				words: this.#withTitles(text.text),
				empty: () => {
					text.text = '';
				}
			})),
			...this.#corrections.filter(isGone).map(({ entity, title, text }) => ({
				id: `correction-${entity}`,
				about: m.correction_left_over({ title }),
				words: `${text.title}\n${text.summary}`.trim(),
				empty: () => {
					text.discard();
				}
			})),
			...this.#entries.filter(isGone).map(({ entry, title, session, text }) => ({
				id: `entry-${entry}`,
				about: m.entry_correction_left_over({ title, number: session }),
				words: this.#withTitles(text.text),
				empty: () => {
					text.discard();
				}
			})),
			...this.#leftOfSheet
		];
	}

	/** What the sheet of ＋ holds, while there is no campaign and so no ＋ to bring it back. */
	get #leftOfSheet(): readonly LeftOver[] {
		const { user } = this.#inNone;
		const typed = user === undefined ? undefined : this.#kept.sheets.waitingFor(user);
		if (user === undefined || !typed || typed.toSave.saving) return [];
		const { writingOn } = typed;
		if (writingOn && !typed.hasText) return [];
		return [
			{
				id: 'sheet',
				about: writingOn
					? m.text_left_over({ title: writingOn.entity.title })
					: m.sheet_left_over(),
				words: this.#withTitles(
					writingOn ? writingOn.text.text : `${typed.title}\n${typed.entry}`.trim()
				),
				empty: () => {
					typed.discard();
					this.#kept.sheets.letGoOf(user);
				}
			}
		];
	}

	/** What to say of what waits for ＋ while its sheet is closed. */
	get leftInSheet(): string | undefined {
		const { content } = this.#campaign;
		const unsaved = content && this.#kept.sheets.waitingFor(content.user.id);
		if (!unsaved || this.#sheets.add.inSheet || unsaved.toSave.saving) return undefined;
		const { writingOn, title, hasText } = unsaved;
		if (writingOn)
			return hasText
				? m.sheet_text_not_saved({ title: titleNow(content, writingOn.entity) })
				: undefined;
		return title.trim() === '' ? m.first_entry_not_saved() : m.entity_not_saved({ title });
	}

	/**
	 * The corrected entries of the open journal without a Correct to go on by: their entry was
	 * removed, the journal cannot be read, or the user has no member any more. One stays while
	 * it is in the open sheet, so that focus can go back to it.
	 */
	get withoutCorrect(): ReturnType<KeptEntryCorrections['waitingOf']> {
		const { entity: open, journal, correctsEntries } = this.#panel;
		return this.#keptEntries.filter(({ entity, entry, text }) => {
			if (entity !== open || (text.saving && text !== this.#inCorrectSheet)) return false;
			if (!journal?.entries) return journal?.failed ?? false;
			return !correctsEntries || !journal.entries.some(({ id }) => id === entry);
		});
	}

	/** Whether a correction of the open panel's entity waits. */
	get hasCorrection(): boolean {
		return this.#corrections.some(({ entity }) => entity === this.#panel.entity);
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
		if (user === undefined) return [];
		return this.#kept.entities
			.waitingOf(user)
			.filter(({ text }) => !text.saving && text !== this.#inCorrectSheet);
	}

	get #keptEntries() {
		const user = this.#user;
		return user === undefined ? [] : this.#kept.entries.waitingOf(user);
	}

	/** The corrections of entries, apart from the one in the open sheet. */
	get #entries() {
		return this.#keptEntries.filter(({ text }) => !text.saving && text !== this.#inCorrectSheet);
	}

	/** A text with the titles of the entities it mentions, in place of how a mention is stored. */
	#withTitles(stored: string): string {
		return typedText(stored, this.#campaign.content?.entities.data ?? this.#inNone.entities).shown;
	}
}
