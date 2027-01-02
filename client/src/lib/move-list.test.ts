// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Moving a list among the lists in use, against a server that refuses as the real one does.

import { describe, expect, it } from 'vitest';
import {
	changeList,
	logInAsJoost,
	putList,
	putListAway,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { notLoggedIn } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { LastDone } from './last-done.svelte.ts';
import { MoveList } from './move-list.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

const ALL = ['Quests', 'Places', 'Loot', 'Omens'];
const idOf = (name: string) => name.toLowerCase();

/** The Salt Road with these lists in use, and none archived. */
const notebookWith = (names: readonly string[]): Notebook => ({
	...saltRoad(),
	lists: names.map((name, at) => ({
		id: idOf(name),
		name,
		place: at + 1,
		has_checkbox: false,
		has_nesting: false,
		archived: false
	}))
});

/** The lists as the page read them; from then on `instead` comes before the server. */
async function openWith(names: readonly string[] = ALL) {
	const notebook = notebookWith(names);
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: { based_on: string; place: number }[] = [];
	const { api, reader } = await readCampaign(async (request) => {
		if (request.method === 'PATCH')
			sent.push((await request.clone().json()) as (typeof sent)[number]);
		return (await net.instead(request)) ?? server(request);
	});
	const lastDone = new LastDone(() => reader.open.content);
	const moving = new MoveList(api, lastDone, {
		get content() {
			return reader.open.content;
		},
		show: (campaign, list, said) => {
			reader.showPlace(campaign, list, said);
		},
		read: () => reader.read()
	});
	const move = (name: string, by: -1 | 1) => moving.move({ id: idOf(name), name }, by);
	return {
		notebook,
		net,
		sent,
		reader,
		lastDone,
		moving,
		up: (name: string) => move(name, -1),
		down: (name: string) => move(name, 1),
		order: () => reader.open.content?.lists.data.map(({ name }) => name),
		says: () => lastDone.ofMovedList?.words,
		placeSaid: () => lastDone.ofMovedList?.place
	};
}

const isAt = (name: string, place: number, count = 4) =>
	m.list_moved({ name, where: m.list_place({ place, count }) });
const isArchived = (name: string) =>
	m.list_archived({ name, heading: m.campaign_lists_archived() });
const lost = () => Promise.reject(new TypeError('connection lost'));
const outOfOrder = () => new Response(null, { status: 503 });
/** Moves as asked, and fails every read of the campaign. Who is logged in is still told. */
const readsFail: Instead = ({ method, url }) =>
	method === 'GET' && !url.endsWith('/api/me') ? outOfOrder() : undefined;
/** Says that someone else is logged in, as when another tab did so. */
const asJoost: Instead = ({ url }) =>
	url.endsWith('/api/me') ? Response.json({ ...saltRoad().user, id: 'user-joost' }) : undefined;
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;

describe('moving a list', { tags: ['small'] }, () => {
	it('sends the next place with the read the user saw, and says where the list is then', async () => {
		const page = await openWith();
		const position = page.reader.open.content?.lists.position;

		await page.down('Quests');

		expect(page.sent).toEqual([{ based_on: position, place: 2 }]);
		expect(page.order()).toEqual(['Places', 'Quests', 'Loot', 'Omens']);
		expect(page.lastDone.ofMovedList).toMatchObject({
			list: 'quests',
			words: isAt('Quests', 2),
			place: m.list_place({ place: 2, count: 4 })
		});

		await page.up('Omens');

		expect(page.order()).toEqual(['Places', 'Quests', 'Omens', 'Loot']);
		expect(page.says()).toBe(isAt('Omens', 3));
	});

	it('shows and says the new place before the campaign is read again', async () => {
		const page = await openWith();
		const read = Promise.withResolvers<undefined>();
		const reading = Promise.withResolvers<undefined>();
		let isMoved = false;
		page.net.instead = ({ method }) => {
			if (method === 'PATCH') isMoved = true;
			if (!isMoved || method !== 'GET') return undefined;
			reading.resolve(undefined);
			return read.promise;
		};

		const moved = page.down('Quests');
		await reading.promise;

		expect(page.order()).toEqual(['Places', 'Quests', 'Loot', 'Omens']);
		expect(page.says()).toBe(isAt('Quests', 2));
		expect(page.moving.saving).toBeUndefined();
		read.resolve(undefined);
		await moved;
		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it('goes on from what the server said while nothing can be read after it', async () => {
		const page = await openWith();
		page.net.instead = readsFail;

		await page.down('Quests');
		await page.down('Quests');

		expect(page.reader.failed).toBe(true);
		expect(page.order()).toEqual(['Places', 'Loot', 'Quests', 'Omens']);
		expect(page.says()).toBe(isAt('Quests', 3));
	});

	it('is the same when someone else corrected its name or moved other lists', async () => {
		const page = await openWith();
		changeList(page.notebook, 'loot', { name: 'Treasure' });
		putList(page.notebook, 'places', 1);

		await page.down('Loot');

		expect(page.order()).toEqual(['Places', 'Quests', 'Omens', 'Treasure']);
		expect(page.says()).toBe(isAt('Treasure', 4));
	});

	it('sends one move at a time', async () => {
		const page = await openWith();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		page.net.instead = onPatch(() => promise);

		const tries = [page.down('Quests'), page.up('Omens')];

		expect(page.moving.saving).toBe('quests');
		resolve(undefined);
		await Promise.all(tries);
		expect(page.sent).toHaveLength(1);
		expect(page.moving.saving).toBeUndefined();
	});

	it('sends nothing for a list that has no such place, or that is not there', async () => {
		const page = await openWith(['Quests', 'Places']);

		await page.up('Quests');
		await page.down('Places');
		await page.down('Ships');

		expect(page.sent).toEqual([]);
		expect(page.says()).toBeUndefined();
	});

	it('sends nothing for the lists of an archived campaign', async () => {
		const page = await openWith();
		setArchived(page.notebook, true);
		await page.reader.read();

		await page.down('Quests');

		expect(page.sent).toEqual([]);
	});

	it('says nothing any more once the user went on before the read ended', async () => {
		const page = await openWith();
		page.net.instead = ({ method, url }) => {
			if (method === 'GET' && url.endsWith('/lists')) page.lastDone.forget();
			return undefined;
		};

		await page.down('Quests');

		expect(page.order()).toEqual(['Places', 'Quests', 'Loot', 'Omens']);
		expect(page.says()).toBeUndefined();
	});
});

describe('a move that meets what others did', { tags: ['small'] }, () => {
	it('says that the lists were changed and where the list is, and can be tried again', async () => {
		const page = await openWith();
		putList(page.notebook, 'quests', 3);

		await page.down('Quests');

		expect(page.order()).toEqual(['Places', 'Loot', 'Quests', 'Omens']);
		expect(page.says()).toBe(`${m.list_moved_meanwhile()} ${isAt('Quests', 3)}`);
		expect(page.placeSaid()).toBeUndefined();

		await page.down('Quests');

		expect(page.says()).toBe(isAt('Quests', 4));
	});

	it('says so also to a user who went on before the read ended', async () => {
		const page = await openWith();
		putList(page.notebook, 'quests', 3);
		page.net.instead = ({ method, url }) => {
			if (method === 'GET' && url.endsWith('/lists')) page.lastDone.forget();
			return undefined;
		};

		await page.down('Quests');

		expect(page.says()).toBe(`${m.list_moved_meanwhile()} ${isAt('Quests', 3)}`);
	});

	it('says no place while the campaign cannot be read', async () => {
		const page = await openWith();
		putList(page.notebook, 'quests', 3);
		page.net.instead = readsFail;

		await page.down('Quests');

		expect(page.order()).toEqual(ALL);
		expect(page.says()).toBe(m.list_moved_meanwhile());
	});

	it('says the same when there is no such place any more', async () => {
		const page = await openWith(['Quests', 'Places']);
		putListAway(page.notebook, 'places');

		await page.down('Quests');

		expect(page.order()).toEqual(['Quests']);
		expect(page.says()).toBe(`${m.list_moved_meanwhile()} ${isAt('Quests', 1, 1)}`);
	});

	it('is no failure when someone else moved it to that place already', async () => {
		const page = await openWith();
		putList(page.notebook, 'quests', 2);

		await page.down('Quests');

		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it.each<[string, string, 'up' | 'down']>([
		['has another place by that', 'Quests', 'down'],
		['was the last and keeps its place', 'Omens', 'up'],
		['has the place it was to get by that', 'Loot', 'down']
	])(
		'says that the list is archived, and where it is, when it was archived and %s',
		async (_, name, way) => {
			const page = await openWith();
			putListAway(page.notebook, idOf(name));

			await page[way](name);

			expect(page.sent).toHaveLength(1);
			expect(page.says()).toBe(isArchived(name));
			expect(page.placeSaid()).toBeUndefined();
		}
	);

	it('says that the list is not in use by the answer alone, and where it is once the campaign is read', async () => {
		const page = await openWith();
		putListAway(page.notebook, 'loot');
		page.net.instead = readsFail;

		await page.down('Loot');

		expect(page.order()).toEqual(ALL);
		expect(page.says()).toBe(m.list_gone({ name: 'Loot' }));
		page.net.instead = () => undefined;
		await page.reader.read();
		page.moving.look();
		expect(page.says()).toBe(isArchived('Loot'));
	});

	it('says where the list is once the campaign is read, when it is in use again by then', async () => {
		const page = await openWith();
		const { lists } = page.notebook;
		putListAway(page.notebook, 'loot');
		page.net.instead = readsFail;
		await page.down('Loot');
		page.notebook.lists = lists;
		page.net.instead = () => undefined;

		await page.reader.read();
		page.moving.look();

		expect(page.says()).toBe(`${m.list_moved_meanwhile()} ${isAt('Loot', 3)}`);
	});

	it('says only that the list is not in use when the campaign does not have it at all', async () => {
		const page = await openWith();
		page.notebook.lists = page.notebook.lists.filter(({ id }) => id !== 'loot');

		await page.down('Loot');

		expect(page.order()).toEqual(['Quests', 'Places', 'Omens']);
		expect(page.says()).toBe(m.list_gone({ name: 'Loot' }));
	});

	it('says by the name it has now that the list is archived', async () => {
		const page = await openWith();
		changeList(page.notebook, 'loot', { name: 'Treasure' });
		putListAway(page.notebook, 'loot');

		await page.down('Loot');

		expect(page.says()).toBe(isArchived('Treasure'));
	});

	it('says that the campaign was archived until the screen shows that', async () => {
		const page = await openWith();
		setArchived(page.notebook, true);

		await page.down('Quests');
		expect(page.says()).toBe(m.not_saved_archived());
		await page.reader.read();
		page.moving.look();

		expect(page.says()).toBeUndefined();
	});
});

describe('a move that fails', { tags: ['small'] }, () => {
	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(outOfOrder), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended],
		['another login', asJoost, m.not_saved_another_user]
	])('says why after %s, and can be tried again', async (_, instead, why) => {
		const page = await openWith();
		page.net.instead = instead;

		await page.down('Quests');

		expect(page.order()).toEqual(ALL);
		expect(page.says()).toBe(why());
		page.net.instead = () => undefined;
		await page.down('Quests');
		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it('says where the list is once a read finds that the move did arrive', async () => {
		const page = await openWith();
		page.net.instead = onPatch(() => {
			putList(page.notebook, 'quests', 2);
			return lost();
		});

		await page.down('Quests');

		expect(page.order()).toEqual(['Places', 'Quests', 'Loot', 'Omens']);
		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it('can be sent again when neither the answer nor a read arrived', async () => {
		const page = await openWith();
		page.net.instead = (request) => {
			if (request.method !== 'PATCH') return readsFail(request);
			putList(page.notebook, 'quests', 2);
			return lost();
		};
		await page.down('Quests');
		expect(page.says()).toBe(m.server_unreachable());
		page.net.instead = readsFail;

		await page.down('Quests');

		expect(page.order()).toEqual(['Places', 'Quests', 'Loot', 'Omens']);
		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it('is not sent for someone else who is logged in by then', async () => {
		const page = await openWith();
		logInAsJoost(page.notebook);

		await page.down('Quests');

		expect(page.sent).toEqual([]);
		expect(page.says()).toBe(m.not_saved_another_user());
	});

	it('says nothing to another user whom the read after a lost answer finds', async () => {
		const page = await openWith();
		page.net.instead = onPatch(() => {
			logInAsJoost(page.notebook);
			return lost();
		});

		await page.down('Quests');

		expect(page.says()).toBeUndefined();
	});
});

describe('what a later read makes of a move', { tags: ['small'] }, () => {
	/** A move of Quests one down that got this answer, or was done. */
	async function afterMove(instead: Instead = () => undefined) {
		const page = await openWith();
		page.net.instead = instead;
		await page.down('Quests');
		page.net.instead = () => undefined;
		const readAgain = async () => {
			await page.reader.read();
			page.moving.look();
		};
		return { ...page, readAgain };
	}

	it('is that its place is said for as long as the list has it', async () => {
		const page = await afterMove();
		putList(page.notebook, 'loot', 4);
		await page.readAgain();
		expect(page.says()).toBe(isAt('Quests', 2));
		putList(page.notebook, 'quests', 4);

		await page.readAgain();

		expect(page.says()).toBeUndefined();
	});

	it.each<[string, (notebook: Notebook) => void]>([
		[
			'there are fewer lists',
			(notebook) => {
				putListAway(notebook, 'omens');
			}
		],
		[
			'it has another name',
			(notebook) => {
				changeList(notebook, 'quests', { name: 'Tasks' });
			}
		]
	])('is that its place is said no more once %s', async (_, change) => {
		const page = await afterMove();
		change(page.notebook);

		await page.readAgain();

		expect(page.says()).toBeUndefined();
	});

	it('is that a list is said to be archived until it is in use again', async () => {
		const page = await openWith();
		const { lists } = page.notebook;
		putListAway(page.notebook, 'quests');
		await page.down('Quests');
		expect(page.says()).toBe(isArchived('Quests'));
		page.notebook.lists = lists;

		await page.reader.read();
		page.moving.look();

		expect(page.says()).toBeUndefined();
	});

	it('is that a reason stays until the list is where it was to go', async () => {
		const page = await afterMove(onPatch(outOfOrder));
		await page.readAgain();
		expect(page.says()).toBe(m.server_error({ status: 503 }));
		putList(page.notebook, 'quests', 2);

		await page.readAgain();

		expect(page.says()).toBe(isAt('Quests', 2));
	});

	it('is that nothing is said again once the user went on', async () => {
		const page = await afterMove(onPatch(outOfOrder));
		page.lastDone.forget();
		putList(page.notebook, 'quests', 2);

		await page.readAgain();

		expect(page.says()).toBeUndefined();
	});

	it.each<[string, Instead, () => string]>([
		['an ended login', () => notLoggedIn(), m.login_ended],
		['another login', asJoost, m.not_saved_another_user]
	])('is that %s is said until a read succeeds', async (_, instead, why) => {
		const page = await afterMove(instead);
		page.moving.look();
		expect(page.says()).toBe(why());

		await page.readAgain();

		expect(page.says()).toBeUndefined();
	});
});
