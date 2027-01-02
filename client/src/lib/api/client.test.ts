// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
	campaignArchived,
	changedSince,
	noSuchCampaign,
	noSuchEntity,
	noSuchEntry,
	memberIsLinked,
	noSuchMember,
	noSuchUser,
	userHasAMember,
	usernameWaitedFor,
	lastListInUse,
	listNameTaken,
	noSuchList,
	noSuchPlace,
	noSuchMention,
	noSuchSession,
	notAnAdmin,
	notLoggedIn,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../../tests/support/problems.ts';
import {
	afterTwoSessions,
	entry,
	POSITIONS,
	saltRoad,
	serving
} from '../../../tests/support/campaign.ts';
import {
	SAVE_TIMEOUT,
	type Api,
	type CampaignToMake,
	type EntityToAdd,
	type User,
	addEntity,
	addList,
	addMember,
	addText,
	archiveOrBringBack,
	correctCampaign,
	correctEntity,
	correctEntry,
	archiveOrBringBackList,
	correctList,
	correctMember,
	createApi,
	linkMember,
	makeCampaign,
	moveList,
	stopWaiting,
	unlinkMember,
	waitForUsername,
	logOut,
	readCampaigns,
	readCurrentUser,
	readEntities,
	readEntity,
	readEveryCampaign,
	readEveryUser,
	readLists,
	readMembers,
	readSessions,
	readTitleMatches,
	readUserByUsername,
	readUsersToLink,
	readVersion,
	startSession,
	type EntryToCorrect,
	type Session
} from './client.ts';
import { newMention } from '#lib/new-mentions.ts';

const BASE = 'http://api.test';

const zoe: User = {
	id: '0193e0a0-0000-7000-8000-000000000001',
	name: 'Zoë',
	subject: 'subject-z',
	preferred_username: 'zoe',
	is_admin: false,
	notebook_has_admin: false
};

/** A fetch that answers every request with one response, and keeps the requests it was given. */
function answering(response: () => Response) {
	const requests: Request[] = [];
	const fetch = (request: Request) => {
		requests.push(request);
		return Promise.resolve(response());
	};
	return { fetch, requests };
}

describe('readVersion', { tags: ['small'] }, () => {
	it('asks the version route at the base address', async () => {
		const server = answering(() => Response.json({ name: 'Whatshisname', version: '1.2.3' }));

		await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(server.requests.map((request) => [request.method, request.url])).toEqual([
			['GET', 'http://api.test/api/version']
		]);
	});

	it("gives the server's answer", async () => {
		const server = answering(() => Response.json({ name: 'Whatshisname', version: '1.2.3' }));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: true, value: { name: 'Whatshisname', version: '1.2.3' } });
	});

	it('names the status when the server answers with an error', async () => {
		const server = answering(() => Response.json({ title: 'Not Found' }, { status: 404 }));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'status', status: 404 });
	});

	it('names the status of an error whose body is not JSON', async () => {
		const server = answering(() => new Response('Bad Gateway', { status: 502 }));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'status', status: 502 });
	});

	it('says the server could not be reached when the request fails', async () => {
		const fetch = () => Promise.reject(new TypeError('fetch failed'));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch }));

		expect(answer).toEqual({ ok: false, reason: 'unreachable' });
	});

	it('says the answer was unreadable when a success is not JSON', async () => {
		// What the page gets when /api reaches the client's own fallback page.
		const server = answering(() => new Response('<!doctype html>', { status: 200 }));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'unreadable' });
	});

	it('says the answer was unreadable when a success is empty', async () => {
		const server = answering(() => new Response(null, { status: 204 }));

		const answer = await readVersion(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'unreadable' });
	});
});

describe('readCurrentUser', { tags: ['small'] }, () => {
	// Its failures are told apart as readVersion's are: both go through one helper.
	it('asks who is logged in at the base address and gives who that is', async () => {
		const server = answering(() => Response.json(zoe));

		const answer = await readCurrentUser(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(server.requests.map((request) => [request.method, request.url])).toEqual([
			['GET', 'http://api.test/api/me']
		]);
		expect(answer).toEqual({ ok: true, value: zoe });
	});

	it('says the login has ended when the server says nobody is logged in', async () => {
		const server = answering(notLoggedIn);

		const answer = await readCurrentUser(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'login-ended' });
	});
});

describe('the reads of a campaign', { tags: ['small'] }, () => {
	// Their failures are told apart as readVersion's are: all go through one helper.
	it('give what the server has, whole and in its order, with its position', async () => {
		const journal = [entry(1, 'Closed.'), entry(2, 'Open again.')];
		const notebook = { ...afterTwoSessions(), journals: { inn: journal } };
		const api = createApi({ baseUrl: BASE, fetch: serving(notebook) });

		const answers = [
			await readCampaigns(api),
			await readLists(api, 'salt-road'),
			await readEntities(api, 'salt-road'),
			await readMembers(api, 'salt-road'),
			await readSessions(api, 'salt-road'),
			await readEntity(api, 'salt-road', 'inn')
		];

		expect(answers).toEqual([
			{ ok: true, value: { position: POSITIONS.campaigns, data: notebook.campaigns } },
			{ ok: true, value: { position: POSITIONS.lists, data: notebook.lists } },
			{ ok: true, value: { position: POSITIONS.entities, data: notebook.entities } },
			{ ok: true, value: { position: POSITIONS.members, data: notebook.members } },
			{ ok: true, value: { position: POSITIONS.sessions, data: notebook.sessions } },
			{
				ok: true,
				value: { position: POSITIONS.entity, data: { ...notebook.entities[0], journal } }
			}
		]);
	});
});

describe('readEveryCampaign', { tags: ['small'] }, () => {
	const readingFrom = (fetch: (request: Request) => Promise<Response>) =>
		readEveryCampaign(createApi({ baseUrl: BASE, fetch }));

	it('asks the address that only an admin may ask, and gives every campaign in the order given', async () => {
		const body = {
			position: 'p',
			data: [
				{ id: 'salt-road', name: 'The Salt Road', archived: false, members: 2, linked_members: 1 },
				{ id: 'low-tide', name: 'Low Tide', archived: true, members: 0, linked_members: 0 }
			]
		};
		const server = answering(() => Response.json(body));

		const answer = await readingFrom(server.fetch);

		expect(server.requests.map((request) => [request.method, request.url])).toEqual([
			['GET', 'http://api.test/api/admin/campaigns']
		]);
		expect(answer).toEqual({ ok: true, value: body });
	});

	it.each([
		['the server, since the user is no admin', notAnAdmin, { reason: 'not-an-admin' }],
		[
			'something in front of it',
			() => new Response('', { status: 403 }),
			{ reason: 'status', status: 403 }
		]
	])('tells a 403 of %s', async (_, response, failure) => {
		expect(await readingFrom(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await readingFrom(answering(notAnAdmin).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('readTitleMatches', { tags: ['small'] }, () => {
	it('asks for the text as it was typed, in the campaign, and gives what matches in the order given', async () => {
		const body = { position: 'p', data: saltRoad().entities };
		const server = answering(() => Response.json(body));

		const answer = await readTitleMatches(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			"Miller's & co ",
			new AbortController().signal
		);

		const { pathname, searchParams } = new URL(server.requests[0]?.url ?? '');
		expect(pathname).toBe('/api/campaigns/salt-road/title_matches');
		expect([...searchParams]).toEqual([['typed', "Miller's & co "]]);
		expect(answer).toEqual({ ok: true, value: body });
	});

	it('gives the request up when it is told to', async () => {
		const server = answering(() => Response.json({}));
		const wanted = new AbortController();
		await readTitleMatches(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			'old',
			wanted.signal
		);

		wanted.abort();

		expect(server.requests[0]?.signal.aborted).toBe(true);
	});
});

describe('the reads of the users to link', { tags: ['small'] }, () => {
	const body = {
		position: 'p',
		data: [{ id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne', member: null }]
	};

	it.each([
		['readUsersToLink', readUsersToLink, []],
		[
			'readUserByUsername',
			(api: Api, campaign: string, signal: AbortSignal) =>
				readUserByUsername(api, campaign, ' Sanne&co', signal),
			[['preferred_username', ' Sanne&co']]
		]
	] as const)(
		'%s asks in the campaign, gives the users, and gives the request up when told to',
		async (_, readUsers, query) => {
			const server = answering(() => Response.json(body));
			const wanted = new AbortController();
			const api = createApi({ baseUrl: BASE, fetch: server.fetch });

			const answer = await readUsers(api, 'salt-road', wanted.signal);

			const { pathname, searchParams } = new URL(server.requests[0]?.url ?? '');
			expect(pathname).toBe('/api/campaigns/salt-road/users');
			expect([...searchParams]).toEqual(query);
			expect(answer).toEqual({ ok: true, value: body });
			wanted.abort();
			expect(server.requests[0]?.signal.aborted).toBe(true);
		}
	);
});

describe('readEveryUser', { tags: ['small'] }, () => {
	const readingFrom = (fetch: (request: Request) => Promise<Response>, signal: AbortSignal) =>
		readEveryUser(createApi({ baseUrl: BASE, fetch }), signal);

	it('asks the address that only an admin may ask, gives the users, and gives the request up when told to', async () => {
		const body = {
			position: 'p',
			data: [{ id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne' }]
		};
		const server = answering(() => Response.json(body));
		const wanted = new AbortController();

		const answer = await readingFrom(server.fetch, wanted.signal);

		expect(server.requests.map((request) => [request.method, request.url])).toEqual([
			['GET', 'http://api.test/api/admin/users']
		]);
		expect(answer).toEqual({ ok: true, value: body });
		wanted.abort();
		expect(server.requests[0]?.signal.aborted).toBe(true);
	});

	it('tells that the user is no admin', async () => {
		const answer = await readingFrom(answering(notAnAdmin).fetch, new AbortController().signal);

		expect(answer).toEqual({ ok: false, reason: 'not-an-admin' });
	});
});

describe('createApi with onLoginEnded', { tags: ['small'] }, () => {
	function counting() {
		const calls = { count: 0 };
		return { calls, onLoginEnded: () => (calls.count += 1) };
	}

	it('is told when any call finds nobody logged in', async () => {
		const { calls, onLoginEnded } = counting();
		const server = answering(notLoggedIn);
		const api = createApi({ baseUrl: BASE, fetch: server.fetch, onLoginEnded });

		const answers = [await readVersion(api), await readCurrentUser(api)];

		expect(calls.count).toBe(2);
		// Watching the answers leaves each call its own to read.
		const ended = { ok: false, reason: 'login-ended' };
		expect(answers).toEqual([ended, ended]);
	});

	it('is not told about any other answer', async () => {
		const { calls, onLoginEnded } = counting();
		const api = (status: number) =>
			createApi({
				baseUrl: BASE,
				fetch: answering(() => Response.json({}, { status })).fetch,
				onLoginEnded
			});

		for (const status of [200, 403, 500]) await readVersion(api(status));

		expect(calls.count).toBe(0);
	});

	// A proxy in front can refuse with a 401 of its own (docs/design/login.md, Telling the client).
	it.each<[string, BodyInit | null, Record<string, string>]>([
		['has no body', null, {}],
		['says its body is empty', '', { 'Content-Length': '0' }],
		['is a page', '<a href="https://auth.test">Unauthorized</a>', { 'Content-Type': 'text/html' }],
		['is JSON without members', 'null', { 'Content-Type': 'application/json' }],
		[
			'is a problem of another type',
			'{"type":"about:blank","title":"Unauthorized","status":401}',
			{ 'Content-Type': 'application/problem+json' }
		]
	])(
		'takes a 401 that %s for an error status, not for an ended login',
		async (_, body, headers) => {
			const { calls, onLoginEnded } = counting();
			const server = answering(() => new Response(body, { status: 401, headers }));

			const answer = await readCurrentUser(
				createApi({ baseUrl: BASE, fetch: server.fetch, onLoginEnded })
			);

			expect(answer).toEqual({ ok: false, reason: 'status', status: 401 });
			expect(calls.count).toBe(0);
		}
	);
});

describe('createApi with onCampaignGone', { tags: ['small'] }, () => {
	/** How many times it is told, of a read and a save that a server answers so. */
	async function timesTold(response: () => Response): Promise<number> {
		let count = 0;
		const api = createApi({
			baseUrl: BASE,
			fetch: answering(response).fetch,
			onCampaignGone: () => (count += 1)
		});
		await readLists(api, 'salt-road');
		await addEntity(api, 'salt-road', {
			title: 'The Old Mill',
			summary: '',
			list_id: 'places',
			request_id: 'a-request'
		});
		return count;
	}

	it('is told when any call finds that the campaign is not there', async () => {
		expect(await timesTold(noSuchCampaign)).toBe(2);
	});

	it.each<[string, () => Response]>([
		['a list in it that is not there', noSuchList],
		['an address that something in front does not know', () => new Response('', { status: 404 })],
		['an ended login', notLoggedIn],
		['an answer', () => Response.json({ position: 'p', data: [] })]
	])('is not told about %s', async (_, response) => {
		expect(await timesTold(response)).toBe(0);
	});
});

describe('createApi with onCampaignArchived', { tags: ['small'] }, () => {
	/** What a save that a server answers so gives, and how many times the caller is told. */
	async function saving(response: () => Response) {
		let told = 0;
		const api = createApi({
			baseUrl: BASE,
			fetch: answering(response).fetch,
			onCampaignArchived: () => (told += 1)
		});
		const answer = await correctEntity(api, 'salt-road', 'inn', {
			based_on: 'p',
			title: 'The Mug'
		});
		return { answer, told };
	}

	it('is told when a change is refused since the campaign is archived, which the call names', async () => {
		expect(await saving(campaignArchived)).toEqual({
			answer: { ok: false, reason: 'campaign-archived' },
			told: 1
		});
	});

	it.each<[string, () => Response]>([
		['another refusal', () => changedSince('p', { title: 'The Jug' })],
		['a 409 of something in front', () => new Response('', { status: 409 })]
	])('is not told about %s', async (_, response) => {
		expect((await saving(response)).told).toBe(0);
	});
});

describe('createApi', { tags: ['small'] }, () => {
	it("marks every call as the notebook's own, which the server asks of a call that changes something", async () => {
		const server = answering(() => Response.json(zoe));

		await readCurrentUser(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(server.requests.map((request) => request.headers.get('X-Requested-With'))).toEqual([
			'whatshisname'
		]);
	});
});

describe('logOut', { tags: ['small'] }, () => {
	it('asks the server to end the login session, as the page', async () => {
		const server = answering(() => new Response(null, { status: 204 }));

		const answer = await logOut(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: true, value: null });
		expect(
			server.requests.map((request) => [
				request.method,
				request.url,
				request.headers.get('X-Requested-With')
			])
		).toEqual([['POST', 'http://api.test/api/logout', 'whatshisname']]);
	});

	it('names the status when this login has no logout', async () => {
		const server = answering(() => Response.json({ detail: 'x' }, { status: 404 }));

		const answer = await logOut(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'status', status: 404 });
	});

	it('says the login has ended when the server says nobody is logged in', async () => {
		const server = answering(notLoggedIn);

		const answer = await logOut(createApi({ baseUrl: BASE, fetch: server.fetch }));

		expect(answer).toEqual({ ok: false, reason: 'login-ended' });
	});

	it('says the server was unreachable when the request fails', async () => {
		const fetch = () => Promise.reject(new TypeError('Failed to fetch'));

		const answer = await logOut(createApi({ baseUrl: BASE, fetch }));

		expect(answer).toEqual({ ok: false, reason: 'unreachable' });
	});
});

describe('addEntity', { tags: ['small'] }, () => {
	const toAdd: EntityToAdd = {
		request_id: '0193e0a0-0000-4000-8000-000000000009',
		list_id: 'places',
		title: 'The Old Mill',
		summary: '',
		first_entry: { text: 'Empty.', session_id: 'session-3' }
	};

	it('posts the entity with its first entry to the campaign, marked as sent by the page', async () => {
		const server = answering(() => Response.json({ position: 'p', data: {} }, { status: 201 }));

		await addEntity(createApi({ baseUrl: BASE, fetch: server.fetch }), 'salt-road', toAdd);

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'POST',
			'http://api.test/api/campaigns/salt-road/entities'
		]);
		expect(request?.headers.get('X-Requested-With')).toBe('whatshisname');
		expect(await request?.json()).toEqual(toAdd);
	});

	it('names the entities that the first entry is to make beside its text, and sends no token', async () => {
		const server = answering(() => Response.json({ position: 'p', data: {} }, { status: 201 }));
		const text = `Near ${newMention('places', 'The Dam')}.`;

		await addEntity(createApi({ baseUrl: BASE, fetch: server.fetch }), 'salt-road', {
			...toAdd,
			first_entry: { text, session_id: 'session-3' }
		});

		expect(await server.requests[0]?.json()).toEqual({
			...toAdd,
			first_entry: {
				text: 'Near @[new:1].',
				session_id: 'session-3',
				new_entities: [{ key: '1', list_id: 'places', title: 'The Dam' }]
			}
		});
	});

	it('gives the entity as the server has it, with where its first entry went', async () => {
		const body = {
			position: 'p',
			data: { id: 'old-mill', title: 'The Old Mill', journal: [] },
			session: { id: 'session-3', number: 3 },
			session_started: true
		};
		const server = answering(() => Response.json(body, { status: 201 }));

		const answer = await addEntity(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			toAdd
		);

		expect(answer).toEqual({ ok: true, value: body });
	});

	const earlier = {
		id: 'mill',
		list_id: 'places',
		title: 'The Mill',
		summary: '',
		parent_id: null,
		latest_session_number: null,
		journal: []
	};
	it.each([
		['the campaign has no such list', noSuchList, { reason: 'no-such-list' }],
		['the campaign has no such session', noSuchSession, { reason: 'no-such-session' }],
		[
			'the text mentions what the campaign does not have',
			noSuchMention,
			{ reason: 'no-such-mention' }
		],
		[
			'the campaign has moved on',
			() => sessionMovedOn(null),
			{ reason: 'session-moved-on', latest: null }
		],
		[
			'an earlier try with other content was saved',
			() => savedBefore(earlier),
			{ reason: 'saved-before', position: 'a-position', saved: earlier }
		],
		[
			'an earlier try was saved in a campaign that the user is not part of',
			() => savedBefore(null),
			{ reason: 'saved-elsewhere' }
		],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		['the campaign itself is not there', noSuchCampaign, { reason: 'status', status: 404 }],
		[
			'something in front of the server knows no such address',
			() => new Response('Not Found', { status: 404 }),
			{ reason: 'status', status: 404 }
		],
		[
			'the server cannot save right now',
			() => Response.json({ type: 'about:blank', title: '', status: 503 }, { status: 503 }),
			{ reason: 'status', status: 503 }
		]
	])('says when %s', async (_, response, failure) => {
		const server = answering(response);

		const answer = await addEntity(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			toAdd
		);

		expect(answer).toEqual({ ok: false, ...failure });
	});

	it('gives up on a server that never answers', async () => {
		const clock = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
		const fetch = (request: Request) =>
			new Promise<Response>((_, reject) => {
				request.signal.addEventListener('abort', () => {
					reject(request.signal.reason as Error);
				});
			});

		const answer = addEntity(createApi({ baseUrl: BASE, fetch }), 'salt-road', toAdd);
		clock.abort(new DOMException('signal timed out', 'TimeoutError'));

		expect(await answer).toEqual({ ok: false, reason: 'unreachable' });
		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('addList', { tags: ['small'] }, () => {
	const toAdd = {
		request_id: '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e',
		name: ' Omens',
		has_checkbox: false
	};
	const omens = {
		id: 'omens',
		name: 'Omens',
		place: 4,
		has_checkbox: true,
		has_nesting: false,
		archived: false
	};
	const add = (fetch: (request: Request) => Promise<Response>) =>
		addList(createApi({ baseUrl: BASE, fetch }), 'salt-road', toAdd);

	it.each([201, 200])(
		'posts the name as it is with the checkbox, and gives the list of a %i',
		async (status) => {
			const value = { position: 'p', data: omens };
			const server = answering(() => Response.json(value, { status }));

			expect(await add(server.fetch)).toEqual({ ok: true, value });

			const [request] = server.requests;
			expect([request?.method, request?.url]).toEqual([
				'POST',
				'http://api.test/api/campaigns/salt-road/lists'
			]);
			expect(await request?.json()).toEqual(toAdd);
		}
	);

	it.each([
		[
			'another list in use has the name',
			() => listNameTaken(omens),
			{ reason: 'list-name-taken', list: omens }
		],
		[
			'an earlier try with other content was saved',
			() => savedBefore(omens),
			{ reason: 'saved-before', saved: omens }
		],
		[
			'an earlier try saved something else, or elsewhere',
			() => savedBefore(null),
			{ reason: 'saved-elsewhere' }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await add(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await add(answering(() => Response.json({ position: 'p', data: omens })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('addMember', { tags: ['small'] }, () => {
	const toAdd = { request_id: '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e', name: ' Noor' };
	const noor = { id: 'noor', name: 'Noor', user_id: null, waits_for: null, archived: false };
	const add = (fetch: (request: Request) => Promise<Response>) =>
		addMember(createApi({ baseUrl: BASE, fetch }), 'salt-road', toAdd);

	it.each([201, 200])(
		'posts the name as it is, and gives the member of a %i, telling one who was there already',
		async (status) => {
			const body = { position: 'p', data: noor };
			const server = answering(() => Response.json(body, { status }));

			const value = { ...body, wasThere: status === 200 };
			expect(await add(server.fetch)).toEqual({ ok: true, value });

			const [request] = server.requests;
			expect([request?.method, request?.url]).toEqual([
				'POST',
				'http://api.test/api/campaigns/salt-road/members'
			]);
			expect(await request?.json()).toEqual(toAdd);
		}
	);

	it.each([
		['user', { user_id: 'user-s' }],
		['username to wait for', { waits_for: 'SanneVos' }]
	])('posts the %s with the name', async (_, link) => {
		const withLink = { ...toAdd, ...link };
		const server = answering(() => Response.json({ position: 'p', data: noor }, { status: 201 }));

		await addMember(createApi({ baseUrl: BASE, fetch: server.fetch }), 'salt-road', withLink);

		expect(await server.requests[0]?.json()).toEqual(withLink);
	});

	it.each([
		['the notebook has no such user', noSuchUser, { reason: 'no-such-user' }],
		[
			'the user has a member there',
			() => userHasAMember(noor),
			{ reason: 'user-has-a-member', member: noor }
		],
		[
			'another member there waits for the username',
			() => usernameWaitedFor(noor),
			{ reason: 'username-waited-for', member: noor }
		],
		[
			'an earlier try with another name was saved',
			() => savedBefore(noor),
			{ reason: 'saved-before', saved: noor }
		],
		[
			'an earlier try saved something else, or elsewhere',
			() => savedBefore(null),
			{ reason: 'saved-elsewhere' }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await add(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await add(answering(() => Response.json({ position: 'p', data: noor })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('makeCampaign', { tags: ['small'] }, () => {
	const toMake = {
		request_id: '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e',
		name: ' Low Tide',
		first_member: { name: 'Sanne ', user_id: 'user-s' }
	};
	const lowTide = {
		id: 'low-tide',
		name: ' Low Tide',
		archived: false,
		first_session_number: 1,
		next_session_number: 1
	};
	const make = (
		fetch: (request: Request) => Promise<Response>,
		campaign: CampaignToMake = toMake
	) => makeCampaign(createApi({ baseUrl: BASE, fetch }), campaign);

	it.each([
		['a user, and gives the campaign of a 201', toMake, 201],
		[
			'a username to wait for, and gives the campaign of a 200',
			{ ...toMake, first_member: { name: 'Sanne', waits_for: 'SanneVos' } },
			200
		]
	])('posts the names as they are with %s', async (_, campaign, status) => {
		const body = { position: 'p', data: lowTide };
		const server = answering(() => Response.json(body, { status }));

		expect(await make(server.fetch, campaign)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual(['POST', 'http://api.test/api/campaigns']);
		expect(await request?.json()).toEqual(campaign);
	});

	it.each([
		['the user is no admin', notAnAdmin, { reason: 'not-an-admin' }],
		[
			'something in front of the server refuses',
			() => new Response('', { status: 403 }),
			{ reason: 'status', status: 403 }
		],
		['the notebook has no such user', noSuchUser, { reason: 'no-such-user' }],
		[
			'an earlier try with something else was saved',
			() => savedBefore(lowTide),
			{ reason: 'saved-before', saved: lowTide }
		],
		[
			'an earlier try made one that the user is not part of',
			() => savedBefore(null),
			{ reason: 'saved-before', saved: null }
		]
	])('says when %s', async (_, response, failure) => {
		expect(await make(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await make(answering(() => Response.json({ position: 'p', data: lowTide })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('correctList', { tags: ['small'] }, () => {
	const toCorrect = { based_on: 'p', name: ' Omens', has_checkbox: false };
	const omens = {
		id: 'omens',
		name: ' Omens',
		place: 4,
		has_checkbox: false,
		has_nesting: false,
		archived: false
	};
	const correct = (fetch: (request: Request) => Promise<Response>) =>
		correctList(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'omens', toCorrect);

	it('patches the fields as they are, and gives the list as it is then', async () => {
		const body = { position: 'q', data: omens };
		const server = answering(() => Response.json(body));

		expect(await correct(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/lists/omens'
		]);
		expect(await request?.json()).toEqual(toCorrect);
	});

	it.each([
		['the campaign has no such list', noSuchList, { reason: 'no-such-list' }],
		[
			'another list in use has the name',
			() => listNameTaken(omens),
			{ reason: 'list-name-taken', list: omens }
		],
		[
			'someone changed a field meanwhile',
			() => changedSince('q', { has_checkbox: true }),
			{ reason: 'changed-since', position: 'q', now: { has_checkbox: true } }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await correct(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await correct(answering(() => Response.json({ position: 'q', data: omens })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('moveList', { tags: ['small'] }, () => {
	const move = (response: () => Response) => {
		const server = answering(response);
		const api = createApi({ baseUrl: BASE, fetch: server.fetch });
		const toMove = { based_on: 'p', place: 2 };
		return { ...server, answer: moveList(api, 'salt-road', 'omens', toMove) };
	};
	const omens = {
		id: 'omens',
		name: 'Omens',
		place: 2,
		has_checkbox: false,
		has_nesting: false,
		archived: false
	};

	it('patches the place alone, and gives the list as it is then', async () => {
		const body = { position: 'q', data: omens };
		const { answer, requests } = move(() => Response.json(body));

		expect(await answer).toEqual({ ok: true, value: body });

		const [request] = requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/lists/omens'
		]);
		expect(await request?.json()).toEqual({ based_on: 'p', place: 2 });
	});

	/** A request that the server does not take, for this reason of its own. */
	const invalid = (place: string[]) => () =>
		Response.json(
			{
				type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request',
				title: "The request does not fit the API's description",
				status: 422,
				errors: [{ place, kind: 'value_error' }]
			},
			{ status: 422 }
		);

	it.each([
		['the campaign has no such list', noSuchList, { reason: 'no-such-list' }],
		[
			'someone moved it meanwhile',
			() => changedSince('q', { place: 3 }),
			{ reason: 'changed-since' }
		],
		['it cannot have the place', noSuchPlace, { reason: 'no-such-place' }],
		[
			'the server does not take the position',
			invalid(['body', 'based_on']),
			{ reason: 'status', status: 422 }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await move(response).answer).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await move(() => Response.json({ position: 'q', data: omens })).answer;

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('archiveOrBringBackList', { tags: ['small'] }, () => {
	const send = (response: () => Response) => {
		const server = answering(response);
		const api = createApi({ baseUrl: BASE, fetch: server.fetch });
		const asked = { based_on: 'p', archived: true };
		return { ...server, answer: archiveOrBringBackList(api, 'salt-road', 'omens', asked) };
	};
	const omens = {
		id: 'omens',
		name: 'Omens',
		place: 4,
		has_checkbox: false,
		has_nesting: false,
		archived: true
	};
	const other = { ...omens, id: 'signs', place: 1, archived: false };

	it('patches whether it is archived alone, and gives the list as it is then', async () => {
		const body = { position: 'q', data: omens };
		const { answer, requests } = send(() => Response.json(body));

		expect(await answer).toEqual({ ok: true, value: body });

		const [request] = requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/lists/omens'
		]);
		expect(await request?.json()).toEqual({ based_on: 'p', archived: true });
	});

	it.each([
		['it is the last list in use', lastListInUse, { reason: 'last-list-in-use' }],
		[
			'another has its name',
			() => listNameTaken(other),
			{ reason: 'list-name-taken', list: other }
		],
		[
			'someone did the same and undid it',
			() => changedSince('q', { archived: false }),
			{ reason: 'changed-since', position: 'q', now: { archived: false } }
		],
		['the campaign has no such list', noSuchList, { reason: 'no-such-list' }],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }]
	])('says when %s', async (_, response, failure) => {
		expect(await send(response).answer).toEqual({ ok: false, ...failure });
	});
});

describe('correctMember', { tags: ['small'] }, () => {
	const toCorrect = { based_on: 'p', name: ' Noor' };
	const noor = { id: 'noor', name: ' Noor', user_id: null, waits_for: null, archived: false };
	const correct = (fetch: (request: Request) => Promise<Response>) =>
		correctMember(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'noor', toCorrect);

	it('patches the name as it is, and gives the member as they are then', async () => {
		const body = { position: 'q', data: noor };
		const server = answering(() => Response.json(body));

		expect(await correct(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/members/noor'
		]);
		expect(await request?.json()).toEqual(toCorrect);
	});

	it.each([
		['the campaign has no such member', noSuchMember, { reason: 'no-such-member' }],
		[
			'someone changed the name meanwhile',
			() => changedSince('q', { name: 'Nour' }),
			{ reason: 'changed-since', position: 'q', now: { name: 'Nour' } }
		],
		[
			'someone brought them back meanwhile',
			() => changedSince('q', { archived: false }),
			{ reason: 'changed-since', position: 'q', now: { archived: false } }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await correct(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await correct(answering(() => Response.json({ position: 'q', data: noor })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('linkMember', { tags: ['small'] }, () => {
	const sanne = { id: 'sanne', name: 'Sanne', user_id: 'user-s', waits_for: null, archived: false };
	const toLink = { based_on: 'p', user_id: 'user-s' };
	const linkSanne = (fetch: (request: Request) => Promise<Response>) =>
		linkMember(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'sanne', toLink);

	it('patches the user alone, and gives the member as they are then', async () => {
		const body = { position: 'q', data: sanne };
		const server = answering(() => Response.json(body));

		expect(await linkSanne(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/members/sanne'
		]);
		expect(await request?.json()).toEqual(toLink);
	});

	const now = (user_id: string | null, waits_for: string | null) => ({
		reason: 'changed-since',
		position: 'q',
		now: { user_id, waits_for }
	});
	it.each([
		['the campaign has no such member', noSuchMember, { reason: 'no-such-member' }],
		['the notebook has no such user', noSuchUser, { reason: 'no-such-user' }],
		[
			'the user has a member there',
			() => userHasAMember(sanne),
			{ reason: 'user-has-a-member', member: sanne }
		],
		['the member is linked', memberIsLinked, { reason: 'member-is-linked' }],
		[
			'someone else was linked meanwhile',
			() => changedSince('q', { user_id: 'user-b' }),
			now('user-b', null)
		],
		[
			'someone was linked and unlinked meanwhile',
			() => changedSince('q', { user_id: null }),
			now(null, null)
		],
		[
			'someone had them wait meanwhile',
			() => changedSince('q', { waits_for: 'noor' }),
			now(null, 'noor')
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await linkSanne(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});
});

describe('unlinkMember', { tags: ['small'] }, () => {
	const unlinkSanne = (fetch: (request: Request) => Promise<Response>) =>
		unlinkMember(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'sanne', 'p');

	it('patches the user alone, with null, and gives the member as they are then', async () => {
		const data = { id: 'sanne', name: 'Sanne', user_id: null, waits_for: 'noor', archived: false };
		const body = { position: 'q', data };
		const server = answering(() => Response.json(body));

		expect(await unlinkSanne(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/members/sanne'
		]);
		expect(await request?.json()).toEqual({ based_on: 'p', user_id: null });
	});

	it('says whom the member is linked to when that changed meanwhile', async () => {
		const server = answering(() => changedSince('q', { user_id: 'user-b' }));

		expect(await unlinkSanne(server.fetch)).toEqual({
			ok: false,
			reason: 'changed-since',
			position: 'q',
			now: { user_id: 'user-b', waits_for: null }
		});
	});
});

describe('waitForUsername', { tags: ['small'] }, () => {
	const sanne = { id: 'sanne', name: 'Sanne', user_id: null, waits_for: 'noor', archived: false };
	const toWait = { based_on: 'p', waits_for: 'noor' };
	const haveSanneWait = (fetch: (request: Request) => Promise<Response>) =>
		waitForUsername(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'sanne', toWait);

	it('patches the username alone, and gives the member as they are then', async () => {
		const body = { position: 'q', data: sanne };
		const server = answering(() => Response.json(body));

		expect(await haveSanneWait(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/members/sanne'
		]);
		expect(await request?.json()).toEqual(toWait);
	});

	it('says who waits for the username already', async () => {
		const mei = { ...sanne, id: 'mei', name: 'Mei', archived: true };

		expect(await haveSanneWait(answering(() => usernameWaitedFor(mei)).fetch)).toEqual({
			ok: false,
			reason: 'username-waited-for',
			member: mei
		});
	});
});

describe('stopWaiting', { tags: ['small'] }, () => {
	it('patches the username alone, with null, and gives the member as they are then', async () => {
		const data = { id: 'sanne', name: 'Sanne', user_id: null, waits_for: null, archived: false };
		const body = { position: 'q', data };
		const server = answering(() => Response.json(body));
		const api = createApi({ baseUrl: BASE, fetch: server.fetch });

		expect(await stopWaiting(api, 'salt-road', 'sanne', 'p')).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/members/sanne'
		]);
		expect(await request?.json()).toEqual({ based_on: 'p', waits_for: null });
	});
});

describe('startSession', { tags: ['small'] }, () => {
	const fourth: Session = {
		id: 'fourth',
		number: 4,
		date: '2026-12-25',
		title: null,
		asks_from: '2026-12-26T15:00:00.000Z'
	};

	it('posts what it follows, null for none too, and the date, marked as sent by the page', async () => {
		const server = answering(() => Response.json({ position: 'p', data: fourth }, { status: 201 }));
		const start = { follows: null, date: '2026-12-25' };

		await startSession(createApi({ baseUrl: BASE, fetch: server.fetch }), 'salt-road', start);

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'POST',
			'http://api.test/api/campaigns/salt-road/sessions/start'
		]);
		expect(request?.headers.get('X-Requested-With')).toBe('whatshisname');
		expect(await request?.json()).toEqual(start);
	});

	it.each([
		['one that this start made', 201, false],
		['one that was there already', 200, true]
	])('gives the session, and tells %s', async (_, status, wasThere) => {
		const server = answering(() => Response.json({ position: 'p', data: fourth }, { status }));

		const answer = await startSession(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			{ follows: 'third', date: '2026-12-25' }
		);

		expect(answer).toEqual({ ok: true, value: { session: fourth, wasThere } });
	});

	it.each([
		[
			'the campaign has gone on',
			() => sessionMovedOn(fourth),
			{ reason: 'session-moved-on', latest: fourth }
		],
		[
			'the campaign has no session any more',
			() => sessionMovedOn(null),
			{ reason: 'session-moved-on', latest: null }
		],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		[
			'the server cannot save right now',
			() => Response.json({ type: 'about:blank', title: '', status: 503 }, { status: 503 }),
			{ reason: 'status', status: 503 }
		]
	])('says when %s', async (_, response, failure) => {
		const server = answering(response);

		const answer = await startSession(
			createApi({ baseUrl: BASE, fetch: server.fetch }),
			'salt-road',
			{ follows: 'third', date: '2026-12-25' }
		);

		expect(answer).toEqual({ ok: false, ...failure });
	});

	it('gives up on a server that never answers', async () => {
		const clock = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
		const fetch = (request: Request) =>
			new Promise<Response>((_, reject) => {
				request.signal.addEventListener('abort', () => {
					reject(request.signal.reason as Error);
				});
			});

		const answer = startSession(createApi({ baseUrl: BASE, fetch }), 'salt-road', {
			follows: null,
			date: '2026-12-25'
		});
		clock.abort(new DOMException('signal timed out', 'TimeoutError'));

		expect(await answer).toEqual({ ok: false, reason: 'unreachable' });
		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});

describe('addText', { tags: ['small'] }, () => {
	const session: Session = {
		id: 'fourth',
		number: 4,
		date: '2026-12-25',
		title: null,
		asks_from: '2026-12-26T15:00:00.000Z'
	};
	const mill = {
		id: 'mill',
		list_id: 'places',
		title: 'The Mill',
		summary: '',
		parent_id: null,
		latest_session_number: 4,
		journal: []
	};
	const toAdd = { request_id: 'r', text: 'Closed.\nAgain.', session_id: 'fourth' };
	const append = (fetch: (request: Request) => Promise<Response>, text = toAdd.text) =>
		addText(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'mill', { ...toAdd, text });

	it("posts the text to the entity's journal and gives the answer, with where it went", async () => {
		const body = { position: 'p', data: mill, session, session_started: false };
		const server = answering(() => Response.json(body, { status: 201 }));

		expect(await append(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'POST',
			'http://api.test/api/campaigns/salt-road/entities/mill/journal/append'
		]);
		expect(await request?.json()).toEqual(toAdd);
	});

	it('names the entities that the text is to make beside it, and sends no token', async () => {
		const server = answering(() => new Response(null, { status: 503 }));

		await append(server.fetch, `Near ${newMention('places', 'The Dam')}.`);

		expect(await server.requests[0]?.json()).toEqual({
			...toAdd,
			text: 'Near @[new:1].',
			new_entities: [{ key: '1', list_id: 'places', title: 'The Dam' }]
		});
	});

	it.each([
		['the campaign has no such entity', noSuchEntity, { reason: 'no-such-entity' }],
		['the campaign has no list for an entity to make', noSuchList, { reason: 'no-such-list' }],
		['the campaign has no such session', noSuchSession, { reason: 'no-such-session' }],
		[
			'the text mentions what the campaign does not have',
			noSuchMention,
			{ reason: 'no-such-mention' }
		],
		[
			'nobody can tell which session its start means',
			() => sessionMovedOn(session),
			{ reason: 'session-moved-on', latest: session }
		],
		[
			'an earlier try with other content was saved',
			() => savedBefore(mill),
			{ reason: 'saved-before', position: 'a-position', saved: mill }
		],
		[
			'its entity is in a campaign that the user is not part of',
			() => savedBefore(null),
			{ reason: 'no-such-entity' }
		],
		['the text was saved and removed since', savedAndRemoved, { reason: 'saved-and-removed' }],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		[
			'something in front of the server knows no such address',
			() => new Response('Not Found', { status: 404 }),
			{ reason: 'status', status: 404 }
		]
	])('says when %s', async (_, response, failure) => {
		expect(await append(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('gives up on a server that never answers', async () => {
		const clock = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);

		const answer = append(
			(request) =>
				new Promise((_, reject) => {
					request.signal.addEventListener('abort', () => {
						reject(request.signal.reason as Error);
					});
				})
		);
		clock.abort(new DOMException('signal timed out', 'TimeoutError'));

		expect(await answer).toEqual({ ok: false, reason: 'unreachable' });
		timeout.mockRestore();
	});
});

describe('correctEntry', { tags: ['small'] }, () => {
	const toCorrect: EntryToCorrect = { based_on: 'p', text: 'The inn burned down.' };
	const inn = {
		id: 'inn',
		list_id: 'places',
		title: 'The Bitter Cup',
		summary: '',
		parent_id: null,
		latest_session_number: null,
		journal: []
	};
	const correct = (fetch: (request: Request) => Promise<Response>, correction = toCorrect) =>
		correctEntry(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'entry-3', correction);

	it('patches the entry with its whole text, and gives the entity whose journal it is in', async () => {
		const body = { position: 'q', data: { id: 'inn', journal: [] } };
		const server = answering(() => Response.json(body));

		expect(await correct(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/entries/entry-3'
		]);
		expect(await request?.json()).toEqual(toCorrect);
	});

	it('names the entities that the text is to make beside it, and sends no token', async () => {
		const server = answering(() => new Response(null, { status: 503 }));
		const text = `Near ${newMention('places', 'The Dam')}.`;

		await correct(server.fetch, { ...toCorrect, text, request_id: 'r' });

		expect(await server.requests[0]?.json()).toEqual({
			based_on: 'p',
			text: 'Near @[new:1].',
			new_entities: [{ key: '1', list_id: 'places', title: 'The Dam' }],
			request_id: 'r'
		});
	});

	it('leaves out the request_id of a text that makes nothing, as the server wants it', async () => {
		const server = answering(() => new Response(null, { status: 503 }));

		await correct(server.fetch, { ...toCorrect, request_id: 'r' });

		expect(await server.requests[0]?.json()).toEqual(toCorrect);
	});

	it.each([
		['the campaign has no such entry', noSuchEntry, { reason: 'no-such-entry' }],
		['the campaign has no list for an entity to make', noSuchList, { reason: 'no-such-list' }],
		[
			'an earlier correction with other content was saved',
			() => savedBefore(inn),
			{ reason: 'saved-before', position: 'a-position', saved: inn }
		],
		['it was saved, and its entry removed since', savedAndRemoved, { reason: 'saved-and-removed' }],
		[
			'the text mentions what the campaign does not have',
			noSuchMention,
			{ reason: 'no-such-mention' }
		],
		[
			'someone removed the entry meanwhile',
			() => changedSince('q', { text: '', mentioned_entities: [] }),
			{ reason: 'changed-since', position: 'q', now: { text: '', mentioned_entities: [] } }
		],
		[
			'the entry is in a campaign that the user is not part of',
			() => savedBefore(null),
			{ reason: 'no-such-entry' }
		],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		[
			'something in front of the server knows no such address',
			() => new Response('Not Found', { status: 404 }),
			{ reason: 'status', status: 404 }
		]
	])('says when %s', async (_, response, failure) => {
		expect(await correct(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});
});

describe('correctEntity', { tags: ['small'] }, () => {
	const toCorrect = { based_on: 'p', title: 'The Bitter Mug' };
	const correct = (fetch: (request: Request) => Promise<Response>) =>
		correctEntity(createApi({ baseUrl: BASE, fetch }), 'salt-road', 'inn', toCorrect);

	it('patches only the fields to correct, and gives the entity as it is then', async () => {
		const body = { position: 'q', data: { id: 'inn', title: 'The Bitter Mug', journal: [] } };
		const server = answering(() => Response.json(body));

		expect(await correct(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road/entities/inn'
		]);
		expect(await request?.json()).toEqual(toCorrect);
	});

	it.each([
		['the campaign has no such entity', noSuchEntity, { reason: 'no-such-entity' }],
		[
			'someone changed a field meanwhile',
			() => changedSince('q', { title: 'The Better Cup' }),
			{ reason: 'changed-since', position: 'q', now: { title: 'The Better Cup' } }
		],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		[
			'something in front of the server knows no such address',
			() => new Response('Not Found', { status: 404 }),
			{ reason: 'status', status: 404 }
		]
	])('says when %s', async (_, response, failure) => {
		expect(await correct(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('gives up on a server that never answers', async () => {
		const clock = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);

		const answer = correct(
			(request) =>
				new Promise((_, reject) => {
					request.signal.addEventListener('abort', () => {
						reject(request.signal.reason as Error);
					});
				})
		);
		clock.abort(new DOMException('signal timed out', 'TimeoutError'));

		expect(await answer).toEqual({ ok: false, reason: 'unreachable' });
		timeout.mockRestore();
	});
});

describe('archiveOrBringBack', { tags: ['small'] }, () => {
	const toArchive = { based_on: 'p', archived: true };
	const send = (fetch: (request: Request) => Promise<Response>) =>
		archiveOrBringBack(createApi({ baseUrl: BASE, fetch }), 'salt-road', toArchive);

	it('patches that alone, based on the read, and gives the campaign as it is then', async () => {
		const body = { position: 'q', data: { id: 'salt-road', archived: true } };
		const server = answering(() => Response.json(body));

		expect(await send(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road'
		]);
		expect(await request?.json()).toEqual(toArchive);
	});

	it.each([
		[
			'it was changed meanwhile',
			() => changedSince('q', { archived: false }),
			{ reason: 'changed-since', position: 'q', now: { archived: false } }
		],
		['it is archived already', campaignArchived, { reason: 'campaign-archived' }],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await send(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});
});

describe('correctCampaign', { tags: ['small'] }, () => {
	const toCorrect = { based_on: 'p', name: ' The Salt Way', first_session_number: 0 };
	const correct = (fetch: (request: Request) => Promise<Response>) =>
		correctCampaign(createApi({ baseUrl: BASE, fetch }), 'salt-road', toCorrect);

	it('patches the fields as they are, and gives the campaign as it is then', async () => {
		const body = { position: 'q', data: { id: 'salt-road', name: ' The Salt Way' } };
		const server = answering(() => Response.json(body));

		expect(await correct(server.fetch)).toEqual({ ok: true, value: body });

		const [request] = server.requests;
		expect([request?.method, request?.url]).toEqual([
			'PATCH',
			'http://api.test/api/campaigns/salt-road'
		]);
		expect(await request?.json()).toEqual(toCorrect);
	});

	it.each([
		[
			'someone changed a field meanwhile',
			() => changedSince('q', { first_session_number: 4 }),
			{ reason: 'changed-since', position: 'q', now: { first_session_number: 4 } }
		],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }],
		['the user was put out', noSuchCampaign, { reason: 'status', status: 404 }]
	])('says when %s', async (_, response, failure) => {
		expect(await correct(answering(response).fetch)).toEqual({ ok: false, ...failure });
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await correct(answering(() => Response.json({ position: 'q', data: {} })).fetch);

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});
});
