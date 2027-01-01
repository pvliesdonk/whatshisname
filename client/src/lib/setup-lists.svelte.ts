// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup knows and does of the campaign's lists: the sheets that add one and correct
// one, moving one, archiving one and bringing one back, and whether anything of them is being saved.
// The sheets wait for the last three and for archiving the campaign, and not for each other; those
// three wait for each other, for that and for a save of either sheet. The lists
// themselves are SetupLists.svelte's, and their sheets SetupListSheets.svelte's, which stand apart
// on the screen. What each sheet does is add-list.svelte.ts's and correct-list.svelte.ts's.

import { AddListState } from '#lib/add-list.svelte.ts';
import type { Api, List } from '#lib/api/client.ts';
import type { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
import type { ArchiveList } from '#lib/archive-list.svelte.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import type { Question } from '#lib/choose-user.svelte.ts';
import { CorrectListState } from '#lib/correct-list.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone, SaidOfArchivedList } from '#lib/last-done.svelte.ts';
import type { MoveList } from '#lib/move-list.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { LONGEST_PAUSE } from '#lib/view/double-tap.ts';

/** What the screen does to the campaign and its lists without typing anything. */
export interface SetupActions {
	/** Archives the campaign. */
	readonly archiving: Pick<ArchiveCampaign, 'saving' | 'forget'>;
	/** Moves a list. */
	readonly moving: Pick<MoveList, 'saving' | 'move' | 'look'>;
	/** Archives a list and brings one back. */
	readonly archivingList: Pick<ArchiveList, 'saving' | 'send'>;
}

/** Archiving the list that the open sheet is of, as the sheet has it. */
export interface ArchiveInSheet {
	/** Whether that is under way. */
	readonly saving: boolean;
	/** Whether it cannot be chosen now: something else is being saved, or it is the last list in use. */
	readonly waits: boolean;
	/** Whether it is the last list in use, which cannot be archived. */
	readonly isLast: boolean;
	/** Why the last try did not archive it, in the user's words, if it did not. */
	readonly whyNot: string | undefined;
	/** What is asked once more before it is done. */
	readonly question: Question;
}

/** Holds the sheets of the lists, moves a list, archives one and brings one back. The user has one open at a time, since each is a modal dialog; nothing here sees to that. */
export class SetupListsState {
	/** The sheet that adds a list. */
	readonly adding: AddListState;
	/** The sheet that corrects a list. */
	readonly correcting: CorrectListState;
	/** The sheet that adds a list as it is on the page, while it is there. SetupListSheets.svelte sets it. */
	addSheet: { close: () => void } | undefined = $state.raw();
	/** The sheet that corrects a list, in the same way. */
	correctSheet: { close: () => void; takeFocus: () => void } | undefined = $state.raw();

	readonly #lastDone: Pick<LastDone, 'forget' | 'ofArchivedList'>;
	/** What the screen knows, as a sheet has it. */
	readonly #page: Pick<ScreenSheetPage, 'content'>;
	readonly #archiving: SetupActions['archiving'];
	readonly #moving: SetupActions['moving'];
	readonly #archivingList: SetupActions['archivingList'];
	/** Whether the rows were put elsewhere, or a button that does nothing was tapped, so recently that the next tap can be meant for what stood there before, or be dropped (`rest`). */
	#isResting = $state(false);
	#rest: ReturnType<typeof setTimeout> | undefined;

	/**
	 * @param api - The server that a change is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says which list was added, and what became of archiving one.
	 * @param actions - What archives the campaign, moves a list, archives one and brings one back.
	 * @param sheetPage - Gives what the screen knows and does for a sheet, which `opened` gives while it is there.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget' | 'ofArchivedList' | 'sayListAdded'>,
		{ archiving, moving, archivingList }: SetupActions,
		sheetPage: (opened: () => { close: () => void } | undefined) => ScreenSheetPage
	) {
		this.#lastDone = lastDone;
		this.#page = sheetPage(() => undefined);
		this.#archiving = archiving;
		this.#moving = moving;
		this.#archivingList = archivingList;
		this.adding = new AddListState(
			api,
			kept,
			lastDone,
			sheetPage(() => this.addSheet)
		);
		this.correcting = new CorrectListState(
			api,
			kept,
			lastDone,
			sheetPage(() => this.correctSheet)
		);
	}

	/** Whether anything of the lists is being saved, a move, archiving one and bringing one back too, also once its sheet has closed. Archiving the campaign waits for it. */
	get saving(): boolean {
		return (
			this.adding.saving ||
			this.correcting.saving ||
			this.moved !== undefined ||
			this.switching !== undefined
		);
	}

	/** The id of the list that is being moved, if one is. */
	get moved(): string | undefined {
		return this.#moving.saving;
	}

	/** The id of the list that is being archived or brought back, if one is. */
	get switching(): string | undefined {
		return this.#archivingList.saving;
	}

	/** Whether the sheets wait for the campaign to be archived or brought back, or for a list to be moved, archived or brought back, and none opens until then. */
	get waits(): boolean {
		return this.#archiving.saving || this.moved !== undefined || this.switching !== undefined;
	}

	/** Whether no list can be archived or brought back now: something else is being saved. */
	get switchesWait(): boolean {
		return this.#archiving.saving || this.saving;
	}

	/** Whether no list can be moved now: something else is being saved, or the rows have just changed (`rest`). */
	get movesWait(): boolean {
		return this.switchesWait || this.#isResting;
	}

	/**
	 * Move a list one place up or down, unless that waits.
	 *
	 * @returns Settles once the move has ended, and the read after it.
	 */
	async move(list: List, by: -1 | 1): Promise<void> {
		if (this.movesWait) return;
		this.#archiving.forget();
		await this.#moving.move(list, by);
	}

	/**
	 * Bring an archived list back, last of those in use, unless that waits.
	 *
	 * @returns Settles once the try has ended, and the read after it.
	 */
	async bringBack(list: List): Promise<void> {
		if (this.switchesWait) return;
		this.#archiving.forget();
		await this.#archivingList.send(list, false);
	}

	/** What is said of archiving the list that the open sheet is of: that it was done, or why not. */
	get saidInSheet(): SaidOfArchivedList | undefined {
		const said = this.#lastDone.ofArchivedList;
		return said?.list === this.correcting.inSheet?.list ? said : undefined;
	}

	/** Archiving the list that the open sheet is of; none once that list or the campaign is archived. */
	get archive(): ArchiveInSheet | undefined {
		const { campaign, lists } = this.#page.content;
		const list = this.#listInSheet;
		if (!list || campaign.archived) return undefined;
		const isLast = lists.data.length === 1;
		const said = this.saidInSheet;
		const whyNot = said && !said.isDone ? said.words : undefined;
		return {
			saving: this.switching === list.id,
			waits: this.switchesWait || isLast,
			isLast,
			// Whatever it was, this is why it cannot be done now.
			whyNot: whyNot && isLast ? m.list_last_in_use() : whyNot,
			question: {
				heading: m.list_archive_question({ name: list.name }),
				about: [m.list_archive_about({ name: list.name }), this.#whatOfTyped]
					.filter(Boolean)
					.join(' ')
			}
		};
	}

	/**
	 * Archive the list that the open sheet is of, unless that waits or it is the last one in use. What
	 * is typed in the sheet is not sent, and stays for when the list is in use again.
	 *
	 * @returns Settles once the try has ended, and the read after it.
	 */
	async archiveInSheet(): Promise<void> {
		const list = this.#listInSheet;
		if (!list || !this.archive || this.archive.waits) return;
		this.#archiving.forget();
		await this.#archivingList.send(list, true);
	}

	/** Stop saying why the list that the open sheet is of was not archived, as the user goes on. */
	forgetWhyNotArchived(): void {
		if (this.saidInSheet?.isDone === false) this.#lastDone.forget();
	}

	/**
	 * Have moves wait for as long as a second tap can take to come: the rows have changed, and the
	 * next tap at the same spot would move another list. The screen drops such a tap by itself
	 * (view/double-tap.ts), also one that follows a tap which did nothing, so that one is to call this
	 * too: no button that looks as if it works then ignores a tap.
	 */
	rest(): void {
		clearTimeout(this.#rest);
		this.#isResting = true;
		this.#rest = setTimeout(() => {
			this.#isResting = false;
		}, LONGEST_PAUSE);
	}

	/** Whether one of the sheets is open. */
	get isTyping(): boolean {
		return (this.adding.inSheet ?? this.correcting.inSheet) !== undefined;
	}

	/** Open the sheet that adds a list, unless the lists wait. */
	add(): void {
		this.#open(() => {
			this.adding.open();
		});
	}

	/** Open the sheet that corrects this list, unless the lists wait. */
	correct(list: List): void {
		this.#open(() => {
			this.correcting.open(list);
		});
	}

	/**
	 * Take note that the campaign was read again: a sheet with nothing typed or corrected in it goes
	 * once the campaign is archived, or its list is, and what is said of a move once it is not true.
	 *
	 * @returns Whether a sheet went.
	 */
	look(): boolean {
		this.#moving.look();
		// Each of them, whatever the other says.
		return [this.adding.look(), this.correcting.look()].some(Boolean);
	}

	/** The list that the open sheet is of, as it was last read, while it is in use. */
	get #listInSheet(): List | undefined {
		const id = this.correcting.inSheet?.list;
		return this.#page.content.lists.data.find((each) => each.id === id);
	}

	/** What becomes of what is corrected in the open sheet once its list is archived, if anything is. */
	get #whatOfTyped(): string | undefined {
		const typed = this.correcting.inSheet?.typed;
		if (!typed || typed.isBlank) return undefined;
		const words = m.list_archive_typed();
		return typed.kept === false ? `${words} ${m.text_not_kept()}` : words;
	}

	#open(open: () => void): void {
		if (this.waits) return;
		this.#archiving.forget();
		open();
	}
}
