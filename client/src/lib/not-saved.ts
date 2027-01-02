// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The words for a call that failed and for what is typed and not saved, where more than one
// place says them: the page, the top bar's menu, the panel's bar and the sheets. What only one of
// them says is with it.
// Each function goes by what it is given alone, so its caller tells which session a new entry
// goes into now.

import type { Failure } from '#lib/api/client.ts';
import type { TextProblem, UnsavedText } from '#lib/journal.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

/** What to say of a call that failed; nothing of an ended login, which the layout says. */
export function whyFailed(failure: Failure): string | undefined {
	switch (failure.reason) {
		case 'login-ended':
			return undefined;
		case 'campaign-archived':
			return m.not_saved_archived();
		case 'status':
			return m.server_error({ status: failure.status });
		case 'unreadable':
			return m.server_unreadable();
		case 'unreachable':
			return m.server_unreachable();
	}
}

/** What to say of anything that is not saved, or that only an admin may read, unless the place where it is made has words of its own for the reason. */
export function whyRefused(
	problem:
		| Failure
		| {
				readonly reason:
					'another-user' | 'not-an-admin' | 'no-such-entity' | 'no-such-list' | 'no-such-mention';
		  }
): string | undefined {
	switch (problem.reason) {
		case 'login-ended':
			return m.login_ended();
		case 'another-user':
			return m.not_saved_another_user();
		case 'not-an-admin':
			return m.only_an_admin();
		case 'no-such-entity':
			return m.not_saved_no_entity();
		case 'no-such-list':
			return m.not_saved_no_list();
		case 'no-such-mention':
			return m.not_saved_no_mention();
		default:
			return whyFailed(problem);
	}
}

/**
 * What to say of a text that is not added to a journal, unless the place where it is typed has words of its own.
 *
 * @param session - The number of the session a new entry goes into now, as for `whichSession`.
 */
export function whyNotAdded(problem: TextProblem, session: number | undefined): string | undefined {
	switch (problem.reason) {
		case 'saved-before':
			return m.not_saved_text_before();
		case 'saved-and-removed':
			return m.not_saved_text_removed();
		case 'no-such-list':
			return m.not_saved_no_mention_list();
		case 'session-moved-on':
		case 'no-such-session':
		case 'which-session':
			return whichSession(session, m.not_saved_moved_on);
		default:
			return whyRefused(problem);
	}
}

/**
 * What to say once the session of a text is not the one it can go into: which one is now, or
 * that the user has to say it.
 *
 * @param session - The number of the session a new entry goes into now; none while the user has
 *     yet to say which, or it is not known.
 * @param movedOn - The words for the session it is now, where the text is typed.
 */
export function whichSession(
	session: number | undefined,
	movedOn: (into: { number: number }) => string
): string {
	if (session === undefined) return m.not_saved_which_session();
	return movedOn({ number: session });
}

/** Why something typed is not saved, if there is a reason, and which mentions in it are plain letters since. */
export function withUnlinked(
	why: string | undefined,
	{ unlinked }: Pick<UnsavedText, 'unlinked'>
): string | undefined {
	const said = unlinked.map((title) => m.mention_unlinked({ title }));
	return [why, ...said].filter(Boolean).join(' ') || undefined;
}
