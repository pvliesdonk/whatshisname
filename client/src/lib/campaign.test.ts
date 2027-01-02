// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	afterTwoSessions,
	leaveForLowTide,
	logInAsJoost,
	withLowTide,
	POSITIONS,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchCampaign } from '../../tests/support/problems.ts';
import { refused } from '../../tests/support/storage.ts';
import type { Address } from './address.ts';
import { createApi, type Session } from './api/client.ts';
import { CampaignReader, readIdsOf, takesEntries } from './campaign.svelte.ts';
import { LastCampaign } from './last-campaign.ts';

function readerOf(
	fetch: (request: Request) => Promise<Response>,
	address: Address = {},
	last = new LastCampaign(refused)
): CampaignReader {
	return new CampaignReader(createApi({ baseUrl: 'http://api.test', fetch }), () => address, last);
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

describe('readIdsOf', { tags: ['small'] }, () => {
	const idsOf = (fetch: (request: Request) => Promise<Response>) =>
		readIdsOf(createApi({ baseUrl: 'http://api.test', fetch }), 'salt-road');

	it('gives what a campaign has, an archived list too', async () => {
		const ids = await idsOf(serving(saltRoad()));

		expect(ids?.toSorted()).toEqual(['ferryman', 'inn', 'places', 'quests', 'rumours', 'well']);
	});

	it.each(['lists', 'entities'])('gives nothing when the %s cannot be read', async (part) => {
		const { fetch } = watching(saltRoad(), (path) =>
			path.endsWith(part) ? noSuchCampaign() : undefined
		);

		expect(await idsOf(fetch)).toBeUndefined();
	});
});

describe('CampaignReader', { tags: ['small'] }, () => {
	it('gives the campaign with its lists and entities as the server orders them, each with its position', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.content?.campaign).toEqual(notebook.campaigns[0]);
		expect(reader.open.content?.lists.position).toBe(POSITIONS.lists);
		expect(reader.open.content?.entities).toEqual({
			position: POSITIONS.entities,
			data: notebook.entities
		});
		expect(reader.failure).toBeUndefined();
	});

	it('gives the archived lists apart from those in use, each in the order the server has', async () => {
		const notebook = saltRoad();
		const [quests, rumours, places] = notebook.lists;
		if (!quests || !rumours || !places) throw new Error('the Salt Road has three lists');
		const songs = { ...rumours, id: 'songs', name: 'Songs', place: 4 };
		notebook.lists = [quests, places, songs, rumours];
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.content?.lists.data).toEqual([quests, places]);
		expect(reader.open.content?.archivedLists).toEqual([songs, rumours]);
	});

	it('gives every campaign of the user, the archived ones too, and opens the one in use', async () => {
		const notebook = saltRoad();
		const [first] = notebook.campaigns;
		if (!first) throw new Error('there is no campaign');
		notebook.campaigns.push({ ...first, id: 'low-tide', archived: true });
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.content?.campaigns).toEqual(notebook.campaigns);
		expect(reader.open.id).toBe('salt-road');
	});

	it('gives up to which change its list of campaigns is true', async () => {
		const reader = readerOf(serving(saltRoad()));

		await reader.read();

		expect(reader.open.content?.campaignsPosition).toBe(POSITIONS.campaigns);
	});

	it('gives every member of the campaign, the archived ones too, and up to which change they are true', async () => {
		const notebook = saltRoad();
		notebook.members.push({
			id: 'ruben',
			name: 'Ruben',
			user_id: null,
			waits_for: null,
			archived: true
		});
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.content?.members).toEqual({
			position: POSITIONS.members,
			data: notebook.members
		});
	});

	it('has a campaign archived or in use as the server said, the open one or another, until the next read', async () => {
		const notebook = withLowTide({ archived: true });
		const reader = readerOf(serving(notebook), { campaign: 'low-tide' });
		await reader.read();
		const isArchived = () => ({
			open: reader.open.content?.campaign.archived,
			ofOpen: reader.open.content?.campaigns.map(({ archived }) => archived),
			ofUser: reader.campaigns.map(({ archived }) => archived)
		});
		expect(isArchived()).toEqual({ open: true, ofOpen: [false, true], ofUser: [false, true] });

		reader.showArchived('low-tide', { archived: false, position: 'q' });
		reader.showArchived('salt-road', { archived: true, position: 'r' });

		expect(isArchived()).toEqual({ open: false, ofOpen: [true, false], ofUser: [true, false] });
		// Only of the open one, and apart from the position that a corrected name starts from.
		expect(reader.open.content).toMatchObject({
			archivedPosition: 'q',
			campaignsPosition: POSITIONS.campaigns
		});
		await reader.read();
		expect(reader.open.content?.archivedPosition).toBeUndefined();
		expect(isArchived()).toEqual({ open: true, ofOpen: [false, true], ofUser: [false, true] });
	});

	it('takes note of a campaign that was brought back before the open one was read', () => {
		const reader = readerOf(serving(saltRoad()));

		reader.showArchived('salt-road', { archived: false });

		expect(reader.open.content).toBeUndefined();
	});

	it('takes note of a list that was moved, apart from the position that a corrected name starts from', async () => {
		const names = ['Quests', 'Places', 'Loot'];
		const lists = names.map((name, at) => ({
			id: name.toLowerCase(),
			name,
			place: at + 1,
			has_checkbox: false,
			has_nesting: false,
			archived: false
		}));
		const reader = readerOf(serving({ ...saltRoad(), lists }));
		const places = () => reader.open.content?.lists.data.map(({ name, place }) => [place, name]);
		// Before anything was read there is nothing to move.
		reader.showPlace('salt-road', 'loot', { place: 1, position: 'q' });
		await reader.read();
		const position = reader.open.content?.lists.position;
		const asRead = [
			[1, 'Quests'],
			[2, 'Places'],
			[3, 'Loot']
		];

		reader.showPlace('low-tide', 'loot', { place: 1, position: 'q' });
		reader.showPlace('salt-road', 'ships', { place: 1, position: 'q' });
		expect(places()).toEqual(asRead);
		expect(reader.open.content?.placesPosition).toBeUndefined();
		reader.showPlace('salt-road', 'loot', { place: 1, position: 'q' });

		expect(places()).toEqual([
			[1, 'Loot'],
			[2, 'Quests'],
			[3, 'Places']
		]);
		expect(reader.open.content).toMatchObject({ placesPosition: 'q', lists: { position } });
		await reader.read();
		expect(places()).toEqual(asRead);
		expect(reader.open.content?.placesPosition).toBeUndefined();
	});

	it('gives the user', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.content?.user).toEqual(notebook.user);
	});

	it('has the user as last read, also while another campaign is opened and after a read that failed', async () => {
		const notebook = withLowTide();
		let down = false;
		const reader = readerOf(
			serving(notebook, () => (down ? new Response(null, { status: 503 }) : undefined)),
			{ campaign: 'salt-road' }
		);
		expect(reader.user).toBeUndefined();
		await reader.read();
		down = true;

		reader.goTo({ campaign: 'low-tide' });
		expect(reader.user).toEqual(notebook.user);
		await reader.read();
		expect(reader.user).toEqual(notebook.user);
		reader.leave('low-tide');
		expect(reader.user).toEqual(notebook.user);
	});

	it.each<[string, () => Notebook]>([
		['part of no campaign', () => ({ ...saltRoad(), campaigns: [] })],
		[
			'whose campaigns are all archived',
			() => {
				const notebook = saltRoad();
				setArchived(notebook, true);
				return notebook;
			}
		]
	])('has the user %s, as an admin once they are one', async (_, notebookOf) => {
		const notebook = notebookOf();
		const reader = readerOf(serving(notebook));
		await reader.read();
		expect(reader.user?.is_admin).toBe(false);
		notebook.user = { ...notebook.user, is_admin: true };

		await reader.read();

		expect(reader.user).toEqual(notebook.user);
	});

	it('has the user whom another tab logged in, in place of the one before', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		logInAsJoost(notebook);

		await reader.read();

		expect(reader.user?.id).toBe('user-joost');
	});

	it("gives the campaign's latest session, and none while it has none", async () => {
		let notebook = saltRoad();
		const reader = readerOf((request) => serving(notebook)(request));
		await reader.read();
		expect(reader.open.content?.sessions).toEqual([]);
		notebook = afterTwoSessions();

		await reader.read();

		expect(reader.open.content?.sessions.map(({ number }) => number)).toEqual([1, 2]);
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

		expect(reader.open.content).toBeUndefined();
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

			expect(reader.open.outsider).toEqual(notebook.user);
			expect(reader.open.content).toBeUndefined();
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

		expect(reader.open.content?.user).toEqual(user);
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
		expect(reader.open.content).toBeUndefined();
	});

	it('gives the user and no campaign when they are part of none', async () => {
		const notebook = { ...saltRoad(), campaigns: [] };
		const reader = readerOf(serving(notebook));

		await reader.read();

		expect(reader.open.outsider).toEqual(notebook.user);
		expect(reader.open.content).toBeUndefined();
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
		expect(reader.open.outsider).toBeUndefined();
	});

	it('lets go of the campaign once a read finds none, and of that once a read finds one', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook));
		await reader.read();
		notebook.campaigns = [];

		await reader.read();
		expect(reader.open.content).toBeUndefined();
		expect(reader.open.outsider).toEqual(notebook.user);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.open.content?.campaign.name).toBe('The Salt Road');
		expect(reader.open.outsider).toBeUndefined();
	});

	it('keeps what it knew of the entities of a campaign that it lets go of, until it has one again', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook));
		await reader.read();
		expect(reader.open.lostEntities).toEqual([]);
		notebook.campaigns = [];

		await reader.read();
		await reader.read();
		expect(reader.open.lostEntities).toEqual(notebook.entities);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.open.lostEntities).toEqual([]);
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

		expect(reader.open.lostEntities).toEqual([]);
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
		expect(reader.open.outsider?.subject).toBe('subject-z');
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

		expect(reader.open.content?.campaign.name).toBe('The Salt Road');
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

		expect(reader.open.content?.campaign.name).toBe('The Salt Road');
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

		expect(reader.open.content?.campaign.name).toBe('The Salt Road');
		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
	});
});

describe('the campaign that a CampaignReader has open', { tags: ['small'] }, () => {
	it('is the same one before it is known, once it was read, and after a while in none', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		notebook.campaigns = [];
		const reader = readerOf(serving(notebook));
		const { open } = reader;
		await reader.read();
		expect(reader.open).toBe(open);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.open).toBe(open);
		notebook.campaigns = [];

		await reader.read();
		expect(reader.open).toBe(open);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(reader.open).toBe(open);
		expect(open.isFirst).toBe(true);
	});

	it('is another one once another campaign was read, and the first stays as it was', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		const { open } = reader;
		const { content } = open;
		leaveForLowTide(notebook);

		await reader.read();

		expect(reader.open).not.toBe(open);
		expect(reader.open.isFirst).toBe(false);
		expect(reader.open.content?.campaign.name).toBe('Low Tide');
		expect(open.content).toBe(content);
	});

	it('is another one too when the user was in none between the two', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		const { open } = reader;
		notebook.campaigns = [];
		await reader.read();
		leaveForLowTide(notebook);

		await reader.read();

		expect(reader.open).not.toBe(open);
		expect(reader.open.lostEntities).toEqual([]);
		expect(open.content).toBeUndefined();
	});

	it('is the one the address names, also when that is archived and not the first', async () => {
		const notebook = withLowTide({ archived: true });
		const reader = readerOf(serving(notebook), { campaign: 'low-tide' });

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('low-tide');
		expect(reader.open.isFirst).toBe(true);
	});

	it('is the one that was open last where the address names none, by one more request for who the user is', async () => {
		const { paths, fetch } = watching(withLowTide());
		const last = new LastCampaign(refused);
		last.opened('user-zoe', 'salt-road');
		const address = { campaign: 'gone', entity: 'inn' };
		const reader = readerOf(fetch, address, last);

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('salt-road');
		// So that the page stays with it, and does not go on to the newest.
		expect(reader.leadsElsewhere(address)).toBe(false);
		expect(paths.filter((path) => path === '/api/me')).toHaveLength(2);
	});

	it('is the one the address names without that request, though another was open last', async () => {
		const { paths, fetch } = watching(withLowTide());
		const last = new LastCampaign(refused);
		last.opened('user-zoe', 'low-tide');
		const reader = readerOf(fetch, { campaign: 'salt-road' }, last);

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('salt-road');
		expect(paths.filter((path) => path === '/api/me')).toHaveLength(1);
	});

	it('is the newest in use for a user of whom nothing is known, whatever another one had open', async () => {
		const last = new LastCampaign(refused);
		last.opened('user-joost', 'salt-road');
		const reader = readerOf(serving(withLowTide()), {}, last);

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('low-tide');
		expect(last.of('user-zoe')).toBe('low-tide');
	});

	it('is what was open last from when it was read, and not while it cannot be', async () => {
		let down = true;
		const last = new LastCampaign(refused);
		const fetch = serving(withLowTide(), (path) =>
			down && path.endsWith('/lists') ? new Response(null, { status: 503 }) : undefined
		);
		const reader = readerOf(fetch, { campaign: 'low-tide' }, last);
		await reader.read();
		expect(last.of('user-zoe')).toBeUndefined();
		down = false;

		await reader.read();

		expect(last.of('user-zoe')).toBe('low-tide');
	});

	it('gives way to the newest in use once it is archived, where the address names none', async () => {
		const notebook = withLowTide();
		const last = new LastCampaign(refused);
		last.opened('user-zoe', 'salt-road');
		const reader = readerOf(serving(notebook), {}, last);
		await reader.read();
		notebook.campaigns = notebook.campaigns.map((each) => ({
			...each,
			archived: each.id === 'salt-road'
		}));

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('low-tide');
	});

	it('is none while all are archived and the address names none, whichever was open last', async () => {
		const notebook = withLowTide();
		setArchived(notebook, true);
		const { campaigns, user } = notebook;
		const { paths, fetch } = watching(notebook);
		const last = new LastCampaign(refused);
		last.opened('user-zoe', 'salt-road');
		const reader = readerOf(fetch, { campaign: 'gone', entity: 'inn' }, last);

		await reader.read();

		expect(reader.open.noneInUse).toEqual({ user, campaigns });
		expect(reader.open.content).toBeUndefined();
		expect(reader.open.outsider).toBeUndefined();
		expect(paths).toEqual(['/api/campaigns', '/api/me']);
		// The page stays, but for an address that names one of them.
		expect(reader.leadsElsewhere({})).toBe(false);
		expect(reader.leadsElsewhere({ campaign: 'salt-road' })).toBe(true);
		expect(last.of('user-zoe')).toBe('salt-road');
	});

	it('gives way to none once it is archived too, and stays as it was, where the address does not name it', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		const { open } = reader;
		const { content } = open;
		setArchived(notebook, true);

		await reader.read();

		expect(reader.open).not.toBe(open);
		expect(reader.open).toMatchObject({ id: undefined, isFirst: false });
		expect(open.content).toBe(content);
		expect(reader.leadsElsewhere({ campaign: 'salt-road' })).toBe(true);
	});

	it('is the same one after none was in use, and after the user was part of none', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook));
		const { open } = reader;
		await reader.read();
		notebook.campaigns = [];

		await reader.read();
		expect(open.noneInUse).toBeUndefined();
		expect(open.outsider).toEqual(notebook.user);
		notebook.campaigns = campaigns;

		await reader.read();
		expect(open.outsider).toBeUndefined();
		expect(open.noneInUse?.campaigns).toEqual(campaigns);
		setArchived(notebook, false);

		await reader.read();
		expect(reader.open).toBe(open);
		expect(open.noneInUse).toBeUndefined();
		expect(open.content?.campaign.id).toBe('salt-road');
	});

	it('is archived and gives way to none, still to be read, once the address names none', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		const reader = readerOf(serving(notebook), { campaign: 'salt-road' });
		await reader.read();
		expect(reader.open.content?.campaign.id).toBe('salt-road');
		expect(reader.leadsElsewhere({})).toBe(true);

		reader.goTo({});

		expect(reader.open).toMatchObject({ id: undefined, isFirst: false, content: undefined });
		expect(reader.leadsElsewhere({})).toBe(false);
		// As when a try to bring it back that was under way arrives only now.
		reader.showArchived('salt-road', { archived: false });
		expect(reader.leadsElsewhere({})).toBe(true);
	});

	it('says why when who the user is cannot be read, where that decides which one opens', async () => {
		const reader = readerOf(
			serving(withLowTide(), (path) =>
				path === '/api/me' ? new Response(null, { status: 503 }) : undefined
			)
		);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
	});

	it('is the only one when the address names one the user is not part of, which the server is not asked for', async () => {
		const { paths, fetch } = watching(saltRoad());
		const reader = readerOf(fetch, { campaign: 'low-tide', entity: 'lighthouse' });

		await reader.read();

		expect(reader.open.content?.campaign.id).toBe('salt-road');
		expect(paths.filter((path) => path.includes('low-tide'))).toEqual([]);
	});

	it('is another one, still to be read, once the address leads to another', async () => {
		const reader = readerOf(serving(withLowTide()), { campaign: 'salt-road' });
		await reader.read();
		const { open } = reader;
		expect(reader.leadsElsewhere({ campaign: 'salt-road', entity: 'inn' })).toBe(false);
		expect(reader.leadsElsewhere({ campaign: 'low-tide' })).toBe(true);

		reader.goTo({ campaign: 'low-tide' });

		expect(reader.open).not.toBe(open);
		expect(reader.open).toMatchObject({ id: 'low-tide', isFirst: false, content: undefined });
		expect(open.content?.campaign.id).toBe('salt-road');
		expect(reader.leadsElsewhere({ campaign: 'low-tide' })).toBe(false);
		// Low Tide was not read, so the first is still the one that was open last.
		expect(reader.leadsElsewhere({})).toBe(true);
	});

	it('is read again after a change whose screen went, and another one is not', async () => {
		const { paths, fetch } = watching(withLowTide());
		const reader = readerOf(fetch, { campaign: 'salt-road' });
		await reader.read();
		const readOnce = paths.length;

		await reader.readUnseen('low-tide');

		expect(paths).toHaveLength(readOnce);
		expect(reader.endedUnseen).toBe(0);

		await reader.readUnseen('salt-road');

		expect(paths).toHaveLength(2 * readOnce);
		expect(reader.endedUnseen).toBe(1);
	});

	it('is let go of as the user leaves it, for what the front page leads to, still to be read', async () => {
		const reader = readerOf(serving(withLowTide()), { campaign: 'salt-road' });
		await reader.read();
		reader.startLeaving('salt-road');
		expect(reader.hasLeft('salt-road')).toBe(false);

		reader.leave('salt-road');

		expect(reader.open).toMatchObject({ id: 'low-tide', isFirst: false, content: undefined });
		expect(reader.campaigns.map(({ id }) => id)).toEqual(['low-tide']);
		expect(reader.hasLeft('salt-road')).toBe(true);
		expect([reader.hasLeft('low-tide'), reader.hasLeft(undefined)]).toEqual([false, false]);
		for (const address of [{}, { campaign: 'salt-road' }])
			expect(reader.leadsElsewhere(address)).toBe(false);
	});

	it.each([
		['the user has no other', saltRoad()],
		['the others are archived', withLowTide({ archived: true })]
	])('gives way to none as the user leaves it while %s', async (_, notebook) => {
		const reader = readerOf(serving(notebook), { campaign: 'salt-road' });
		await reader.read();

		reader.leave('salt-road');

		expect(reader.open).toMatchObject({ id: undefined, content: undefined });
		expect(reader.leadsElsewhere({ campaign: 'salt-road' })).toBe(false);
	});

	it('does not come back by a read that began before the user left it', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		let isHeld = false;
		const reader = readerOf(async (request) => {
			const answer = await serving(notebook)(request);
			if (isHeld) await held.promise;
			return answer;
		});
		await reader.read();
		isHeld = true;
		const before = reader.read();

		reader.leave('salt-road');
		held.resolve(undefined);
		await before;

		expect(reader.open.content).toBeUndefined();
		expect(reader.campaigns).toEqual([]);
		expect(reader.reading).toBe(false);
	});

	it('stays when it is another one that the user leaves', async () => {
		const reader = readerOf(serving(withLowTide()), { campaign: 'low-tide' });
		await reader.read();
		const { open } = reader;

		reader.leave('salt-road');

		expect(reader.open).toBe(open);
		expect(reader.hasLeft('salt-road')).toBe(true);
	});

	it('leaves the titles of its entities to a user who is part of none after it, also once a read failed, and to no other', async () => {
		const notebook = saltRoad();
		let isDown = false;
		const reader = readerOf(
			serving(notebook, () => (isDown ? new Response(null, { status: 503 }) : undefined))
		);
		await reader.read();
		notebook.campaigns = [];
		reader.leave('salt-road');
		isDown = true;
		await reader.read();
		isDown = false;

		await reader.read();

		expect(reader.open.outsider?.id).toBe('user-zoe');
		expect(reader.open.lostEntities).toEqual(notebook.entities);
		notebook.user = { ...notebook.user, id: 'user-mei' };
		await reader.read();
		expect(reader.open.lostEntities).toEqual([]);
	});

	it('was left once a read finds so after a try whose answer was lost, until the user is back in it', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		const reader = readerOf(serving(notebook), { campaign: 'salt-road' });
		await reader.read();
		reader.startLeaving('salt-road');

		await reader.read();
		expect(reader.hasLeft('salt-road')).toBe(false);
		notebook.campaigns = [];
		await reader.read();
		expect(reader.hasLeft('salt-road')).toBe(true);
		notebook.campaigns = campaigns;
		await reader.read();

		expect(reader.hasLeft('salt-road')).toBe(false);
		expect(reader.open.content?.campaign.id).toBe('salt-road');
	});

	it('was not left by another user who logs in after that', async () => {
		const notebook = saltRoad();
		const reader = readerOf(serving(notebook));
		await reader.read();
		notebook.campaigns = [];
		reader.leave('salt-road');
		await reader.read();
		expect(reader.hasLeft('salt-road')).toBe(true);
		notebook.user = { ...notebook.user, id: 'user-mei' };

		await reader.read();

		expect(reader.hasLeft('salt-road')).toBe(false);
	});

	it('is the same one, whatever the address names, as long as no campaign of the user is known', () => {
		const reader = readerOf(serving(saltRoad()));

		expect(reader.leadsElsewhere({ campaign: 'low-tide' })).toBe(false);
	});

	it('stays when another campaign cannot be read', async () => {
		const notebook = saltRoad();
		const reader = readerOf(
			serving(notebook, (path) =>
				path === '/api/campaigns/low-tide/lists' ? new Response(null, { status: 503 }) : undefined
			)
		);
		await reader.read();
		const { open } = reader;
		leaveForLowTide(notebook);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
		expect(reader.open).toBe(open);
		expect(open.content?.campaign.name).toBe('The Salt Road');
	});

	// Each read finds a campaign here, so a late one would take the place of the one that is open.
	it('is not the first again when an earlier read of that is answered last', async () => {
		const isAsked = Promise.withResolvers<undefined>();
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const ofSaltRoad = serving(saltRoad());
		const reader = readerOf(async (request) => {
			if (!request.url.includes('/salt-road/')) return serving(notebook)(request);
			isAsked.resolve(undefined);
			await held.promise;
			return ofSaltRoad(request);
		});
		const first = reader.read();
		await isAsked.promise;
		leaveForLowTide(notebook);
		await reader.read();
		const { open } = reader;

		held.resolve(undefined);
		await first;

		expect(reader.open).toBe(open);
		expect(open.content?.campaign.name).toBe('Low Tide');
	});

	// The second list names another campaign, which gets no second try of its own.
	it('is found by one more read of the list, and no third, when both campaigns refuse', async () => {
		const notebook = saltRoad();
		const { paths, fetch } = watching(notebook, (path) => {
			if (!path.startsWith('/api/campaigns/')) return undefined;
			// By the next list the user is in another campaign, which refuses them too.
			leaveForLowTide(notebook);
			return noSuchCampaign();
		});
		const reader = readerOf(fetch);

		await reader.read();

		expect(reader.failure).toMatchObject({ reason: 'status', status: 404 });
		expect(paths.filter((path) => path === '/api/campaigns')).toHaveLength(2);
		expect(paths).toContain('/api/campaigns/low-tide/lists');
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
