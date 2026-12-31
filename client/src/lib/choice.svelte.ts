// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the user is to choose about, between what the notebook has and what they typed: when the
// sheet with both versions may open, also as a save ends, and when it may not any more. Whether
// it shows depends on where the user is, which the page knows. How it looks is
// view/BothTexts.svelte's, and what it says both-versions.ts's, entry-versions.ts's,
// campaign-versions.ts's, correct-list.svelte.ts's and screen-correction.svelte.ts's.

import type { UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
import type { UnsavedText } from '#lib/journal.svelte.ts';
import type { UnsavedListCorrection } from '#lib/list-correction.svelte.ts';
import type { UnsavedMemberCorrection } from '#lib/member-correction.svelte.ts';
import type { UnsavedEntity } from '#lib/new-entity.svelte.ts';
import type { TypedCorrection } from '#lib/not-corrected.ts';

/** What is typed somewhere, of which there can be two versions to choose from. */
export type Typed =
	| UnsavedText
	| UnsavedEntity
	| TypedCorrection
	| UnsavedMemberCorrection
	| UnsavedCampaignCorrection
	| UnsavedListCorrection;

/**
 * Holds what the sheet with both versions is to open about. It shows only while there is
 * something to choose about that, and the user is where it was typed.
 */
export class ChoiceState {
	#about: Typed | undefined = $state.raw();

	/** What it is to open about, if anything. */
	get about(): Typed | undefined {
		return this.#about;
	}

	/** Open it about what is typed, as soon as there is something to choose. */
	open(typed: Typed): void {
		this.#about = typed;
	}

	/** Open it if there is something to choose by now about what is typed where the user is. */
	openIfAny(typed: Typed | undefined): void {
		if (typed?.choice) this.open(typed);
	}

	/** Have a save open it when that ends in a choice, and not for anything later. */
	async openAfter<Saved>(typed: Typed, save: () => Promise<Saved>): Promise<Saved> {
		this.open(typed);
		const saved = await save();
		// A second tap while a save is under way ends at once, and leaves that one its sheet.
		if (this.#about === typed && !typed.choice) this.stop();
		return saved;
	}

	/** Close it, unless a save is under way that may open it again. */
	stop(): void {
		if (!this.#about?.saving) this.drop();
	}

	/** Close it whatever is under way, as when the user goes elsewhere. */
	drop(): void {
		this.#about = undefined;
	}
}
