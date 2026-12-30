// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	afterTwoSessions,
	POSITIONS,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchCampaign } from '../../tests/support/problems.ts';
import { createApi, type Session } from './api/client.ts';
import { CampaignReader, takesEntries } from './campaign.svelte.ts';

function readerOf(fetch: (request: Request) => Promise<Response>): CampaignReader {
	return new CampaignReader(createApi({ baseUrl: 'http://api.test', fetch }));
}

/** Serves a notebook, and gives the addresses that are read, in order. */
function watching(notebook: Notebook, instead?: (path: string) => Response | undefined) {
	const paths: string[] = [];
	const fetch = serving(notebook, (path) => {
		paths.push(path);
		return instead?.(path);
	});
	return { paths, fetch };
}

describe('CampaignReader', { tags: ['small'] }, () => {
	it('gives the campaign with its lists and entities as the server orders them, each with its position', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.content?.campaign).toEqual(notebook.campaigns[0]);
		expect(reader.content?.lists.position).toBe(POSITIONS.lists);
		expect(reader.content?.entities).toEqual({
			position: POSITIONS.entities,
			data: notebook.entities
		});
		expect(reader.failure).toBeUndefined();
	});

	it('leaves archived lists out', async () => {
		const reader = readerOf(serving(saltRoad()));

		await reader.read();

		expect(reader.content?.lists.data.map((list) => list.name)).toEqual(['Quests', 'Places']);
	});

	it('gives the user', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.content?.user).toEqual(notebook.user);
	});

	it("gives the campaign's latest session, and none while it has none", async () => {
		let notebook = saltRoad();
		const reader = readerOf((request) => serving(notebook)(request));
		await reader.read();
		expect(reader.content?.latestSession).toBeUndefined();
		notebook = afterTwoSessions();

		await reader.read();

		expect(reader.content?.latestSession?.number).toBe(2);
	});

	it.each<[string, Notebook['members']]>([
		['the roster is empty', []],
		[
			'no member is linked to the user',
			[
				{ id: 'joost', name: 'Joost', user_id: null, waits_for: null, archived: false },
				{ id: 'sanne', name: 'Sanne', user_id: 'user-sanne', waits_for: null, archived: false }
			]
		],
		[
			// As the server's require_member has it (src/whatshisname/api/campaigns.py).
			"the user's member is archived",
			[{ id: 'zoe', name: 'Zoë', user_id: 'user-zoe', waits_for: null, archived: true }]
		]
	])('gives no campaign, after reading it all once more, when %s', async (_, members) => {
		const { paths, fetch } = watching({ ...saltRoad(), members });
		const reader = readerOf(fetch);

		await reader.read();

		expect(reader.content).toBeUndefined();
		// As when the server says that there is no such campaign.
		expect(reader.failure).toMatchObject({ reason: 'status', status: 404 });
		expect(paths.filter((path) => path === '/api/campaigns')).toHaveLength(2);
	});

	it('reads no third time when the server refuses each part of a campaign that it still lists', async () => {
		const { paths, fetch } = watching(saltRoad(), (path) =>
			path.startsWith('/api/campaigns/') ? noSuchCampaign() : undefined
		);
		const reader = readerOf(fetch);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 404 });
		expect(paths.filter((path) => path === '/api/campaigns')).toHaveLength(2);
	});

	it.each<[string, (path: string) => Response | undefined]>([
		['is refused', (path) => (path.startsWith('/api/campaigns/') ? noSuchCampaign() : undefined)],
		[
			'gives a roster without them',
			(path) => (path.endsWith('/members') ? Response.json({ position: 'p', data: [] }) : undefined)
		]
	])(
		'finds a user in no campaign who is put out in the middle of a read, when the rest of it %s',
		async (_, instead) => {
			const notebook = saltRoad();
			const reader = readerOf(
				serving(notebook, (path) => {
					if (path !== '/api/campaigns') return instead(path);
					// The first list still has it, and the next one does not.
					const listed = notebook.campaigns;
					notebook.campaigns = [];
					return Response.json({ position: 'p', data: listed });
				})
			);

			await reader.read();

			expect(reader.outsider).toEqual(notebook.user);
			expect(reader.content).toBeUndefined();
			expect(reader.failed).toBe(false);
		}
	);

	it('finds the campaign of a user whom another tab logged in during the read', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};
		const reader = readerOf(
			serving(notebook, (path) => {
				if (path !== '/api/me') return undefined;
				const asked = notebook.user;
				notebook.user = user;
				return Response.json(asked);
			})
		);

		await reader.read();

		expect(reader.content?.user).toEqual(user);
		expect(reader.failure).toBeUndefined();
	});

	it.each([
		'/api/campaigns',
		'/api/campaigns/salt-road/lists',
		'/api/campaigns/salt-road/entities',
		'/api/campaigns/salt-road/members',
		'/api/campaigns/salt-road/sessions',
		'/api/me'
	])('says why when %s cannot be read, and gives nothing', async (refused) => {
		const reader = readerOf(
			serving(saltRoad(), (path) =>
				path === refused ? new Response(null, { status: 503 }) : undefined
			)
		);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
		expect(reader.content).toBeUndefined();
	});

	it('gives the user and no campaign when they are part of none', async () => {
		const notebook = { ...saltRoad(), campaigns: [] };
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.outsider).toEqual(notebook.user);
		expect(reader.content).toBeUndefined();
		expect(reader.failed).toBe(false);
		expect(reader.failure).toBeUndefined();
	});

	it('says why when the user who is part of no campaign cannot be read', async () => {
		const reader = readerOf(
			serving({ ...saltRoad(), campaigns: [] }, (path) =>
				path === '/api/me' ? new Response(null, { status: 503 }) : undefined
			)
		);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
		expect(reader.outsider).toBeUndefined();
	});

	it('lets go of the campaign once a read finds none, and of that once a read finds one', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook));
		await reader.read();
		notebook.campaigns = [];

		await reader.read();
		expect(reader.content).toBeUndefined();
		expect(reader.outsider).toEqual(notebook.user);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.content?.campaign.name).toBe('The Salt Road');
		expect(reader.outsider).toBeUndefined();
	});

	it('keeps what it knew of the entities of a campaign that it lets go of, until it has one again', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook));
		await reader.read();
		expect(reader.lostEntities).toEqual([]);
		notebook.campaigns = [];

		await reader.read();
		await reader.read();
		expect(reader.lostEntities).toEqual(notebook.entities);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.lostEntities).toEqual([]);
	});

	it('tells another user nothing of a campaign that it let go of', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		notebook.campaigns = [];
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};

		await reader.read();

		expect(reader.lostEntities).toEqual([]);
	});

	it('goes on giving the user who is part of no campaign when a later read fails', async () => {
		let down = false;
		const reader = readerOf(
			serving({ ...saltRoad(), campaigns: [] }, () =>
				down ? new Response(null, { status: 503 }) : undefined
			)
		);
		await reader.read();
		down = true;

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
		expect(reader.outsider?.subject).toBe('subject-z');
	});

	it('forgets a failure when it reads again, and gives what is there by then', async () => {
		let down = true;
		const notebook = saltRoad();
		const reader = readerOf(
			serving(notebook, () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		await reader.read();
		down = false;

		const reading = reader.read();
		expect(reader.failure).toBeUndefined();
		// Known to have failed until a read succeeds.
		expect(reader.failed).toBe(true);
		await reading;
		expect(reader.failed).toBe(false);

		expect(reader.content?.campaign.name).toBe('The Salt Road');
	});

	it('keeps to the read asked for last when an earlier one answers after it', async () => {
		const held = Promise.withResolvers<undefined>();
		const now = serving(saltRoad());
		const before = serving({ ...saltRoad(), campaigns: [] });
		let calls = 0;
		const reader = readerOf(async (request) => {
			calls += 1;
			if (calls > 1) return now(request);
			await held.promise;
			return before(request);
		});
		const first = reader.read();
		await reader.read();

		held.resolve(undefined);
		await first;

		expect(reader.content?.campaign.name).toBe('The Salt Road');
		expect(reader.failure).toBeUndefined();
	});

	it('is reading until the read asked for last has ended, also when that fails', async () => {
		const last = Promise.withResolvers<undefined>();
		let reads = 0;
		const reader = readerOf(async () => {
			reads += 1;
			if (reads > 1) await last.promise;
			return new Response(null, { status: 503 });
		});
		expect(reader.reading).toBe(false);
		const first = reader.read();
		const second = reader.read();

		await first;
		expect(reader.reading).toBe(true);

		last.resolve(undefined);
		await second;
		expect(reader.reading).toBe(false);
	});

	it('keeps what it read when a later read fails', async () => {
		let down = false;
		const reader = readerOf(
			serving(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		await reader.read();
		down = true;

		await reader.read();

		expect(reader.content?.campaign.name).toBe('The Salt Road');
		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
	});
});

describe('takesEntries', { tags: ['small'] }, () => {
	const latest: Session = {
		id: 'second',
		number: 2,
		date: '2026-12-23',
		title: null,
		asks_from: '2026-12-24T15:30:00.000Z'
	};

	it.each([
		['until the moment from which a new entry asks', '2026-12-24T15:29:59.999Z', true],
		['and no longer at that moment', '2026-12-24T15:30:00.000Z', false]
	])('says that new entries go into the latest session %s', (_, now, takes) => {
		expect(takesEntries(latest, new Date(now))).toBe(takes);
	});

	it('claims nothing of a session the server gives no such moment for', () => {
		expect(takesEntries({ ...latest, asks_from: null }, new Date(0))).toBe(false);
	});
});
