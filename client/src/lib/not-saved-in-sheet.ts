// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the sheet of ＋ says of what it holds and is not saved: a new entity, or a text for one that
// is there. The words that it shares with other places are not-saved.ts's.

import type { TextProblem } from '#lib/journal.svelte.ts';
import type { EntityProblem, UnsavedEntity, WritingOn } from '#lib/new-entity.svelte.ts';
import { whichSession, whyNotAdded, whyRefused, withUnlinked } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';

/**
 * Why what the sheet holds is not saved, if a save failed, also in an earlier page, or an earlier
 * try arrived; which mentions in it are plain letters since, and that it is kept, for as long as
 * the browser does.
 *
 * @param titleOf - Gives the title that an entity has now.
 * @param session - The number of the session a new entry goes into now, as for `whichSession`.
 */
export function whyNotSavedInSheet(
	entity: UnsavedEntity,
	titleOf: (entity: WritingOn['entity']) => string,
	session: number | undefined
): string | undefined {
	const { toSave, writingOn } = entity;
	if (toSave.saving) return undefined;
	const refused = writingOn
		? whyNotWritten(writingOn, titleOf(writingOn.entity), session)
		: whyEntityNotAdded(entity, session);
	const why = withUnlinked(refused, toSave);
	return why && entity.kept ? `${why} ${m.text_kept()}` : why;
}

/** Why a new entity is not added. */
function whyEntityNotAdded(
	{ problem, choice, tried }: UnsavedEntity,
	session: number | undefined
): string | undefined {
	if (problem) return whyEntityRefused(problem, session);
	// Also of a try from an earlier page.
	if (choice) return m.not_saved_before({ title: choice.title });
	return tried ? m.not_saved_unconfirmed() : undefined;
}

function whyEntityRefused(problem: EntityProblem, session: number | undefined): string | undefined {
	switch (problem.reason) {
		case 'saved-before':
			return m.not_saved_before({ title: problem.saved.title });
		case 'saved-elsewhere':
			return m.not_saved_elsewhere();
		case 'session-moved-on':
		case 'no-such-session':
		case 'which-session':
			return whichSession(session, m.not_saved_entry_moved_on);
		default:
			return whyRefused(problem);
	}
}

/** Why a text for an entity that is there is not added to its journal. */
function whyNotWritten(
	{ text }: WritingOn,
	title: string,
	session: number | undefined
): string | undefined {
	if (text.problem) return whyTextRefused(text.problem, title, session);
	if (text.isBlank) return undefined;
	if (text.choice) return m.not_saved_match_before({ title });
	if (text.removed) return m.not_saved_match_removed({ title });
	return text.tried ? m.not_saved_unconfirmed() : undefined;
}

function whyTextRefused(
	problem: TextProblem,
	title: string,
	session: number | undefined
): string | undefined {
	switch (problem.reason) {
		case 'no-such-entity':
			return m.not_saved_match_gone({ title });
		case 'saved-before':
			return m.not_saved_match_before({ title });
		case 'saved-and-removed':
			return m.not_saved_match_removed({ title });
		case 'session-moved-on':
		case 'no-such-session':
		case 'which-session':
			return whichSession(session, m.not_saved_match_moved_on);
		default:
			return whyNotAdded(problem, session);
	}
}
