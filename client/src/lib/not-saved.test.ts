// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { saltRoad } from '../../tests/support/campaign.ts';
import type { Failure } from './api/client.ts';
import { whichSession, whyFailed, whyNotAdded, whyRefused, withUnlinked } from './not-saved.ts';
import { m } from './paraglide/messages.js';

const inn = saltRoad().entities.find(({ id }) => id === 'inn');
if (!inn) throw new Error('there is no inn');
const saved = { ...inn, journal: [] };

describe('what is said of a call that failed', { tags: ['small'] }, () => {
	it.each<[string, Failure, string | undefined]>([
		['that the server did not answer', { reason: 'unreachable' }, m.server_unreachable()],
		[
			'which error status it answered with',
			{ reason: 'status', status: 503 },
			m.server_error({ status: 503 })
		],
		['that its answer could not be read', { reason: 'unreadable' }, m.server_unreadable()],
		['that the campaign was archived', { reason: 'campaign-archived' }, m.not_saved_archived()],
		['nothing of an ended login, which the layout says', { reason: 'login-ended' }, undefined]
	])('is %s', (_, failure, words) => {
		expect(whyFailed(failure)).toBe(words);
	});
});

describe('what is said of anything that is not saved', { tags: ['small'] }, () => {
	it.each([
		['the login has ended', { reason: 'login-ended' }, m.login_ended()],
		['someone else is logged in', { reason: 'another-user' }, m.not_saved_another_user()],
		['the user is no admin', { reason: 'not-an-admin' }, m.only_an_admin()],
		['the entity is gone', { reason: 'no-such-entity' }, m.not_saved_no_entity()],
		['that list is gone', { reason: 'no-such-list' }, m.not_saved_no_list()],
		['it mentions what is not there', { reason: 'no-such-mention' }, m.not_saved_no_mention()],
		['the call failed', { reason: 'status', status: 503 }, m.server_error({ status: 503 })]
	] as const)('names the reason when %s', (_, problem, words) => {
		expect(whyRefused(problem)).toBe(words);
	});
});

describe('what is said of a text that is not added', { tags: ['small'] }, () => {
	it.each([
		['an earlier try did arrive', { reason: 'saved-before', saved }, m.not_saved_text_before()],
		[
			'the entry of an earlier try was removed',
			{ reason: 'saved-and-removed' },
			m.not_saved_text_removed()
		],
		[
			'the list of an entity to make is gone',
			{ reason: 'no-such-list' },
			m.not_saved_no_mention_list()
		],
		[
			'the reason has the same words anywhere',
			{ reason: 'another-user' },
			m.not_saved_another_user()
		]
	] as const)('names the reason when %s', (_, problem, words) => {
		expect(whyNotAdded(problem, 3)).toBe(words);
	});

	it.each([
		['the campaign has moved on', { reason: 'session-moved-on', latest: null }],
		['its session is gone', { reason: 'no-such-session' }],
		['nobody has said which session', { reason: 'which-session' }]
	] as const)('names the session it goes into now, or asks which, when %s', (_, problem) => {
		expect(whyNotAdded(problem, 3)).toBe(m.not_saved_moved_on({ number: 3 }));
		expect(whyNotAdded(problem, undefined)).toBe(m.not_saved_which_session());
	});
});

describe('what is said of the session a text cannot go into', { tags: ['small'] }, () => {
	it('has the words of the place where it is typed, once it is known which one is now', () => {
		expect(whichSession(4, m.not_saved_entry_moved_on)).toBe(
			m.not_saved_entry_moved_on({ number: 4 })
		);
	});

	it('asks which one, in the same words anywhere, while that is not known', () => {
		expect(whichSession(undefined, m.not_saved_entry_moved_on)).toBe(m.not_saved_which_session());
	});
});

describe('what is said of mentions that are plain letters', { tags: ['small'] }, () => {
	const dam = m.mention_unlinked({ title: 'The Dam' });

	it('stands after the reason, one line for each mention', () => {
		const mill = m.mention_unlinked({ title: 'The Mill' });

		const said = withUnlinked('Because.', { unlinked: ['The Dam', 'The Mill'] });

		expect(said).toBe(`Because. ${dam} ${mill}`);
	});

	it('stands alone without a reason', () => {
		expect(withUnlinked(undefined, { unlinked: ['The Dam'] })).toBe(dam);
	});

	it('is nothing without such a mention', () => {
		expect(withUnlinked('Because.', { unlinked: [] })).toBe('Because.');
		expect(withUnlinked(undefined, { unlinked: [] })).toBeUndefined();
	});
});
