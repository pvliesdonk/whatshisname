// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the sheet that corrects an entity or an entry says of a correction that is not saved. The
// words that it shares with other places are not-saved.ts's.

import type { EntityFields } from '#lib/api/client.ts';
import type { UnsavedCorrection } from '#lib/correction.svelte.ts';
import type { UnsavedEntryCorrection } from '#lib/entry-correction.svelte.ts';
import { whyRefused, withUnlinked } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/** What is typed to correct an entity or an entry. */
export type TypedCorrection = UnsavedCorrection | UnsavedEntryCorrection;

/** What to say of fields that were changed since the user began to correct them, each as it is now. */
function whatChanged({ title, summary, text }: EntityFields & { text?: string }): string {
	if (text !== undefined)
		return text === '' ? m.correct_entry_removed() : m.correct_entry_changed();
	const said = [
		title !== undefined && m.correct_title_changed({ title }),
		summary === '' && m.correct_summary_emptied(),
		summary && m.correct_summary_changed({ summary })
	];
	return said.filter(Boolean).join(' ');
}

/** What to say of a change by someone else that a correction met. */
function whatCameBefore({ changed, choice }: TypedCorrection): string | undefined {
	if (!changed) return undefined;
	const said = whatChanged(changed.now);
	return choice ? `${said} ${m.correct_choose()}` : said;
}

/** What to say of a refusal, or of a server that did not answer. */
function wordsFor(problem: NonNullable<TypedCorrection['problem']>): string | undefined {
	if (problem.reason === 'no-such-entry') return m.not_saved_no_entry();
	// The user chose no list here: it is that of an entity that the text is to make.
	if (problem.reason === 'no-such-list') return m.not_saved_no_mention_list();
	return whyRefused(problem);
}

/** Why the last save saved nothing, if it did not, also in an earlier page. */
function whyNotConfirmed(typed: TypedCorrection): string | undefined {
	if (typed.changed) return whatCameBefore(typed);
	if (typed.problem) return wordsFor(typed.problem);
	return typed.tried ? m.correct_unconfirmed() : undefined;
}

/**
 * Why a correction is not saved, if a save failed, which mentions in it are plain letters since,
 * and that the text is kept, for as long as the browser does.
 */
export function whyNotCorrected(typed: TypedCorrection): string | undefined {
	if (typed.saving) return undefined;
	const refused = whyNotConfirmed(typed);
	const why = 'unlinked' in typed ? withUnlinked(refused, typed) : refused;
	// Of an entry that is to be removed there is no text.
	const hasText = !('removes' in typed && typed.removes);
	return why && typed.kept && hasText ? `${why} ${m.text_kept()}` : why;
}
