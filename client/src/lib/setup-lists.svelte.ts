// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup knows and does of the campaign's lists: the sheets that add one and correct
// one, moving one, bringing an archived one back, and whether anything of them is being saved. The
// sheets wait for the last two and for archiving the campaign, and not for each other; a move and
// bringing one back wait for each other, for that and for a save of either sheet. The lists
// themselves are SetupLists.svelte's, and their sheets SetupListSheets.svelte's, which stand apart
// on the screen. What each sheet does is add-list.svelte.ts's and correct-list.svelte.ts's.

import { AddListState } from '#lib/add-list.svelte.ts';
import type { Api, List } from '#lib/api/client.ts';
import type { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
import type { ArchiveList } from '#lib/archive-list.svelte.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import { CorrectListState } from '#lib/correct-list.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import type { MoveList } from '#lib/move-list.svelte.ts';
import { LONGEST_PAUSE } from '#lib/view/double-tap.ts';

/** What the screen does to the campaign and its lists without typing anything. */
export interface SetupActions {
	/** Archives the campaign. */
	readonly archiving: Pick<ArchiveCampaign, 'saving' | 'forget'>;
	/** Moves a list. */
	readonly moving: Pick<MoveList, 'saving' | 'move' | 'look'>;
	/** Brings an archived list back. */
	readonly archivingList: Pick<ArchiveList, 'saving' | 'send'>;
}

/** Holds the sheets of the lists, moves a list and brings one back. The user has one open at a time, since each is a modal dialog; nothing here sees to that. */
export class SetupListsState {
	/** The sheet that adds a list. */
	readonly adding: AddListState;
	/** The sheet that corrects a list. */
	readonly correcting: CorrectListState;
	/** The sheet that adds a list as it is on the page, while it is there. SetupListSheets.svelte sets it. */
	addSheet: { close: () => void } | undefined = $state.raw();
	/** The sheet that corrects a list, in the same way. */
	correctSheet: { close: () => void; takeFocus: () => void } | undefined = $state.raw();

	readonly #archiving: SetupActions['archiving'];
	readonly #moving: SetupActions['moving'];
	readonly #archivingList: SetupActions['archivingList'];
	/** Whether the rows were put elsewhere, or a button that does nothing was tapped, so recently that the next tap can be meant for what stood there before, or be dropped (`rest`). */
	#isResting = $state(false);
	#rest: ReturnType<typeof setTimeout> | undefined;

	/**
	 * @param api - The server that a change is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says which list was added.
	 * @param actions - What archives the campaign, moves a list and brings one back.
	 * @param sheetPage - Gives what the screen knows and does for a sheet, which `opened` gives while it is there.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget' | 'sayListAdded'>,
		{ archiving, moving, archivingList }: SetupActions,
		sheetPage: (opened: () => { close: () => void } | undefined) => ScreenSheetPage
	) {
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

	/** Whether anything of the lists is being saved, a move and bringing one back too, also once its sheet has closed. Archiving the campaign waits for it. */
	get saving(): boolean {
		return (
			this.adding.saving ||
			this.correcting.saving ||
			this.moved !== undefined ||
			this.returning !== undefined
		);
	}

	/** The id of the list that is being moved, if one is. */
	get moved(): string | undefined {
		return this.#moving.saving;
	}

	/** The id of the list that is being brought back, if one is. */
	get returning(): string | undefined {
		return this.#archivingList.saving;
	}

	/** Whether the sheets wait for the campaign to be archived or brought back, or for a list to be moved or brought back, and none opens until then. */
	get waits(): boolean {
		return this.#archiving.saving || this.moved !== undefined || this.returning !== undefined;
	}

	/** Whether no list can be brought back now: something else is being saved. */
	get returnsWait(): boolean {
		return this.#archiving.saving || this.saving;
	}

	/** Whether no list can be moved now: something else is being saved, or the rows have just changed (`rest`). */
	get movesWait(): boolean {
		return this.returnsWait || this.#isResting;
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
		if (this.returnsWait) return;
		this.#archiving.forget();
		await this.#archivingList.send(list, false);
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

	#open(open: () => void): void {
		if (this.waits) return;
		this.#archiving.forget();
		open();
	}
}
