// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addSession, afterTwoSessions, serving } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { AfterAdding, type AnsweredPage } from './after-adding.ts';
import type { EntityWithJournal } from './api/client.ts';

const inn: EntityWithJournal = {
	id: 'inn',
	list_id: 'places',
	title: 'The Bitter Cup',
	summary: '',
	parent_id: null,
	latest_session_number: 3,
	journal: []
};
/** A session that another user started, which the page has not read. */
const third = () => addSession(afterTwoSessions(), '2026-12-23');

/**
 * What takes the answers over a campaign that was read with two sessions, its page, and `told`:
 * what that was asked, in order, each with the latest session's number as it was then known.
 */
async function answersOver() {
	const { sessions } = await readCampaign(serving(afterTwoSessions()));
	const told: [string, number | undefined][] = [];
	const page = {
		showJournal: vi.fn<AnsweredPage['showJournal']>(async () => {
			told.push(['shows', sessions.latest?.number]);
			await Promise.resolve();
			told.push(['has shown', sessions.latest?.number]);
		}),
		read: () => {
			told.push(['reads', sessions.latest?.number]);
		}
	};
	return { after: new AfterAdding(sessions, page), page, told, sessions };
}

describe('what an answer to something that was added tells the page', { tags: ['small'] }, () => {
	beforeEach(() => {
		sessionStorage.clear();
	});
	afterEach(() => {
		sessionStorage.clear();
	});

	it('is the session of a text, then the journal, and only then a reason to read', async () => {
		const { after, page, told } = await answersOver();

		await after.showWritten({
			data: inn,
			session: third(),
			session_started: true,
			position: 'position-12'
		});

		expect(told).toEqual([
			['shows', 3],
			['has shown', 3],
			['reads', 3]
		]);
		expect(page.showJournal).toHaveBeenCalledWith(inn, 'position-12');
	});

	it('is the journal that an earlier try is in, before the campaign is read', async () => {
		const { after, page, told } = await answersOver();

		await after.learnFrom({ reason: 'saved-before', saved: inn });

		expect(told.map(([what]) => what)).toEqual(['shows', 'has shown', 'reads']);
		expect(page.showJournal).toHaveBeenCalledWith(inn);
	});

	it.each([
		['the session it has moved on to', third(), 3],
		['that it has no session any more', null, undefined]
	])('is, of a campaign that has moved on, %s', async (_, latest, number) => {
		const { after, told } = await answersOver();

		await after.learnFrom({ reason: 'session-moved-on', latest });

		expect(told).toEqual([['reads', number]]);
	});

	it.each(['saved-and-removed', 'no-such-list', 'no-such-session', 'no-such-mention'] as const)(
		'is that what it shows is out of date, by %s',
		async (reason) => {
			const { after, told } = await answersOver();

			await after.learnFrom({ reason });

			expect(told).toEqual([['reads', 2]]);
		}
	);

	it.each(['another-user', 'no-such-entity', 'which-session', 'unreachable'] as const)(
		'is nothing by %s',
		async (reason) => {
			const { after, told } = await answersOver();

			await after.learnFrom({ reason });

			expect(told).toEqual([]);
		}
	);
});
