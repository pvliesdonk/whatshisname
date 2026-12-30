// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What stays of the places to type in once a read finds the campaign archived: where something is
// typed the field stays with it, and says why it is not saved, until the user leaves it. The sheets
// hold that themselves, so here is only which text the open panel's bar goes on showing, and the
// words for all of them.

import type { UnsavedText } from '#lib/journal.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

/** Something typed, as far as what to say of it goes by that. */
export interface TypedNow {
	readonly isBlank: boolean;
	readonly saving: boolean;
	/** Whether to say that the browser keeps it, where the place it is typed in does not. */
	readonly saysKept?: boolean | undefined;
}

/** Holds which text the bar of the open panel goes on showing in an archived campaign. */
export class StaysOpen {
	/** The one that shows, also while the campaign is in use, so that it is there when a read finds it archived. */
	#text: UnsavedText | undefined = $state.raw();

	/** Gives what the bar shows of the text of the open panel: in an archived campaign only one that it showed before. */
	shown(text: UnsavedText | undefined, isArchived: boolean): UnsavedText | undefined {
		return isArchived && text !== this.#text ? undefined : text;
	}

	/**
	 * Take note of the text of the open panel. To be called after each read, and each time another
	 * panel opens or it closes: the user has then left what was typed there, which does not come
	 * back before the campaign is in use again. One with nothing typed in it goes at a read.
	 */
	look(text: UnsavedText | undefined, isArchived: boolean): void {
		const shown = this.shown(text, isArchived);
		this.#text = isArchived && shown?.isBlank ? undefined : shown;
	}
}

/**
 * Why something typed is not saved while its campaign is archived: that it is, and what else there
 * is to say, as of a last try that did not reach the server.
 *
 * @param why - That else, which has the first already when the server refused it for that.
 */
export function whyInArchived(typed: TypedNow, why: string | undefined): string | undefined {
	if (typed.isBlank || typed.saving) return why;
	const archived = m.not_saved_archived();
	if (why?.includes(archived)) return why;
	return `${archived} ${why ?? (typed.saysKept ? m.text_kept() : '')}`.trim();
}
