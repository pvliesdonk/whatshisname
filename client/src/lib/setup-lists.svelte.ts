// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup knows and does of the campaign's lists: the sheets that add one and correct
// one, whether anything of them is being saved, and that this and archiving the campaign wait for
// each other. The lists themselves are SetupLists.svelte's, and their sheets SetupListSheets.svelte's,
// which stand apart on the screen. What each sheet does is add-list.svelte.ts's and
// correct-list.svelte.ts's.

import { AddListState } from '#lib/add-list.svelte.ts';
import type { Api, List } from '#lib/api/client.ts';
import type { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
import type { ScreenSheetPage } from '#lib/campaign-screens.ts';
import { CorrectListState } from '#lib/correct-list.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';

/** Holds the sheets of the lists. The user has one open at a time, since each is a modal dialog; nothing here sees to that. */
export class SetupListsState {
	/** The sheet that adds a list. */
	readonly adding: AddListState;
	/** The sheet that corrects a list. */
	readonly correcting: CorrectListState;
	/** The sheet that adds a list as it is on the page, while it is there. SetupListSheets.svelte sets it. */
	addSheet: { close: () => void } | undefined = $state.raw();
	/** The sheet that corrects a list, in the same way. */
	correctSheet: { close: () => void; takeFocus: () => void } | undefined = $state.raw();

	readonly #archiving: Pick<ArchiveCampaign, 'saving' | 'forget'>;

	/**
	 * @param api - The server that a change is sent to.
	 * @param kept - Where what is typed is kept.
	 * @param lastDone - Says which list was added.
	 * @param archiving - Archives the campaign.
	 * @param sheetPage - Gives what the screen knows and does for a sheet, which `opened` gives while it is there.
	 */
	constructor(
		api: Api,
		kept: Pick<KeptCampaigns, 'in'>,
		lastDone: Pick<LastDone, 'forget' | 'sayListAdded'>,
		archiving: Pick<ArchiveCampaign, 'saving' | 'forget'>,
		sheetPage: (opened: () => { close: () => void } | undefined) => ScreenSheetPage
	) {
		this.#archiving = archiving;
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

	/** Whether anything of the lists is being saved, also once its sheet has closed. Archiving the campaign waits for it. */
	get saving(): boolean {
		return this.adding.saving || this.correcting.saving;
	}

	/** Whether the lists wait for the campaign to be archived or brought back, and nothing opens until then. */
	get waits(): boolean {
		return this.#archiving.saving;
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
	 * once the campaign is archived, or its list is.
	 *
	 * @returns Whether a sheet went.
	 */
	look(): boolean {
		// Each of them, whatever the other says.
		return [this.adding.look(), this.correcting.look()].some(Boolean);
	}

	#open(open: () => void): void {
		if (this.waits) return;
		this.#archiving.forget();
		open();
	}
}
