// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Where the notebook opens: on what the user typed last and did not save, if that can be shown, and
// otherwise at its address. The page goes there, and gives the focus. What is typed, and where last,
// is kept-typed.ts's.

import type { CampaignContent } from '#lib/campaign.svelte.ts';
import type { KeptHere } from '#lib/kept-campaigns.svelte.ts';
import type { KeptEntryCorrections, TypedIn } from '#lib/kept-texts.svelte.ts';
import { hasPanel } from '#lib/shown-campaign.svelte.ts';

/** Where the page is, each time it is asked. */
export interface OpeningAt {
	/** The id of the entity that the address names; none on the lists. */
	readonly entity: string | undefined;
	/** The id of the user whose campaign the page shows, once it does. */
	readonly user: string | undefined;
	readonly loggedOut: boolean;
	/** Whether the page opens with this campaign, and not in the place of another, nor when the user comes back to it. */
	readonly isFirst: boolean;
}

/** What is typed in the campaign and not saved, as far as the page opens on it. */
type KeptToOpen = Pick<KeptHere, 'lastOf' | 'entries'>;

/** What the page does as it opens. */
export interface OpeningPage {
	/** Goes to the panel of an entity, in the history after the lists. It may fail. */
	readonly goTo: (entity: string) => Promise<void>;
	/** Waits until what changed is on the screen. */
	readonly shown: () => Promise<void>;
	/** Opens the sheet of ＋, for this list. */
	readonly openSheet: (list: string) => void;
	/** Opens the sheet that corrects an entry, on what was typed there. */
	readonly correctEntry: (typed: ReturnType<KeptEntryCorrections['waitingOf']>[number]) => void;
	/** Opens the sheet that corrects the entity of the open panel. */
	readonly correctEntity: () => void;
	/** Gives focus to the field of the open panel. */
	readonly focusField: () => void;
	/** Opens the sheet with both versions, if there is something to choose about what is in front by then. */
	readonly choose: () => void;
}

/** The entity whose panel shows with what was typed: its own, or the one the sheet was opened beside. */
const panelOf = (typed: TypedIn) => ('sheet' in typed ? typed.sheet.beside : typed.entity);

/** Opens the page once, where the user goes on, and says from when it is there. */
export class Opening {
	readonly #kept: KeptToOpen;
	readonly #at: OpeningAt;
	readonly #page: OpeningPage;
	#hasOpened = $state(false);
	/** Whether it has begun to go there, which it does once. */
	#opens = false;

	/**
	 * @param kept - What is typed in the campaign and not saved.
	 * @param at - Where the page is.
	 * @param page - What the page does.
	 */
	constructor(kept: KeptToOpen, at: OpeningAt, page: OpeningPage) {
		this.#kept = kept;
		this.#at = at;
		this.#page = page;
	}

	/** Whether the page is where it opens, which it knows once it has read the campaign. */
	get hasOpened(): boolean {
		return this.#hasOpened;
	}

	/**
	 * Opens the page where the user goes on, with what was typed in its field or its sheet. To be
	 * called each time the campaign was read, after what is kept was taken up: it does so once.
	 */
	async goOn(read: CampaignContent): Promise<void> {
		if (this.#opens) return;
		this.#opens = true;
		const typed = this.#whereToGoOn(read);
		const entity = typed && panelOf(typed);
		// In the history after the lists, so that Back leads to them. If it fails, the
		// lists show, which name the text, or have the sheet over them.
		if (entity !== undefined && this.#at.entity === undefined && hasPanel(read, entity))
			await this.#page.goTo(entity).catch(() => undefined);
		// Asked again, since the browser's Back or Forward may have led elsewhere meanwhile.
		const last = this.#whereToGoOn(read);
		this.#hasOpened = true;
		if (!last) return;
		if ('sheet' in last) this.#page.openSheet(last.sheet.list);
		await this.#page.shown();
		if ('entity' in last && this.#at.entity === last.entity) this.#goOnAbout(last);
		this.#page.choose();
	}

	/**
	 * Where the user goes on: where they typed last, if that can be shown. An address that
	 * names an entity stays, so that a link leads where it says; what was typed elsewhere
	 * then waits there. So does a text whose entity is gone: the lists show it. In the place of
	 * another campaign nothing opens by itself, since nobody asked for it, nor when the user
	 * comes back from another screen, nor in an archived campaign, where nothing can be saved.
	 */
	#whereToGoOn(read: CampaignContent): TypedIn | undefined {
		const { entity, isFirst, loggedOut } = this.#at;
		const last = isFirst && !loggedOut ? this.#kept.lastOf(read.user.id) : undefined;
		if (!last || read.campaign.archived) return undefined;
		if (entity !== undefined && entity !== panelOf(last)) return undefined;
		return 'sheet' in last || hasPanel(read, last.entity) ? last : undefined;
	}

	/** Goes on in the open panel: in its field, or in the sheet that corrects its entity or an entry. */
	#goOnAbout({ corrects, entry }: Extract<TypedIn, { entity: string }>): void {
		const { user } = this.#at;
		const waiting = user === undefined ? [] : this.#kept.entries.waitingOf(user);
		const corrected = waiting.find((each) => each.entry === entry);
		if (corrected) this.#page.correctEntry(corrected);
		else if (corrects) this.#page.correctEntity();
		else this.#page.focusField();
	}
}
