// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a list and bringing one back, without a screen, against a server that refuses as the
// real one does.

import { describe, expect, it } from 'vitest';
import {
	bringListBack,
	changeList,
	logInAsJoost,
	putListAway,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { notLoggedIn } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { ArchiveList } from './archive-list.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

const idOf = (name: string) => name.toLowerCase();

/** The Salt Road with Quests and Places in use, and Loot and Omens archived. */
function notebookOf(): Notebook {
	const lists = ['Quests', 'Places', 'Loot', 'Omens'].map((name, at) => ({
		id: idOf(name),
		name,
		place: at + 1,
		has_checkbox: false,
		has_nesting: false,
		archived: at > 1
	}));
	return { ...saltRoad(), lists };
}

/** The lists as the page read them; from then on `instead` comes before the server. */
async function openLists(notebook = notebookOf()) {
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: unknown[] = [];
	const { api, reader } = await readCampaign(async (request) => {
		if (request.method === 'PATCH') sent.push(await request.clone().json());
		return (await net.instead(request)) ?? server(request);
	});
	const lastDone = new LastDone(() => reader.open.content);
	const archiving = new ArchiveList(api, lastDone, {
		get content() {
			return reader.open.content;
		},
		read: () => reader.read()
	});
	const send = (name: string, archived: boolean) =>
		archiving.send({ id: idOf(name), name }, archived);
	return {
		notebook,
		net,
		sent,
		reader,
		lastDone,
		archiving,
		archive: (name: string) => send(name, true),
		bringBack: (name: string) => send(name, false),
		inUse: () => reader.open.content?.lists.data.map(({ name }) => name),
		archived: () => reader.open.content?.archivedLists.map(({ name }) => name),
		says: () => lastDone.ofArchivedList
	};
}

/** What is said of a list that is as the user asked. */
const done = (name: string, words: string) => ({ list: idOf(name), words, isDone: true });
/** What is said of one that is not. */
const notDone = (name: string, words: string) => ({ list: idOf(name), words, isDone: false });
const isArchived = (name: string) => done(name, m.list_archived_done({ name }));
const isBack = (name: string) => done(name, m.list_brought_back({ name }));
/** That the lists were changed, and that this one is in use, or archived. */
const butInUse = (name: string) =>
	notDone(name, `${m.list_moved_meanwhile()} ${m.list_in_use({ name })}`);
const butArchived = (name: string) =>
	notDone(
		name,
		`${m.list_moved_meanwhile()} ${m.list_archived({ name, heading: m.campaign_lists_archived() })}`
	);

const lost = () => Promise.reject(new TypeError('connection lost'));
const outOfOrder = () => new Response(null, { status: 503 });
/** Fails every read of the campaign. Who is logged in is still told. */
const readsFail: Instead = ({ method, url }) =>
	method === 'GET' && !url.endsWith('/api/me') ? outOfOrder() : undefined;
/** Says that someone else is logged in, as when another tab did so. */
const asJoost: Instead = ({ url }) =>
	url.endsWith('/api/me') ? Response.json({ ...saltRoad().user, id: 'user-joost' }) : undefined;
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;

describe('archiving a list and bringing one back', { tags: ['small'] }, () => {
	it('archives it by what the user saw, and says so', async () => {
		const page = await openLists();
		const position = page.reader.open.content?.lists.position;

		await page.archive('Quests');

		expect(page.sent).toEqual([{ based_on: position, archived: true }]);
		expect([page.inUse(), page.archived()]).toEqual([['Places'], ['Quests', 'Loot', 'Omens']]);
		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('brings it back after those in use by what the user saw, and says so', async () => {
		const page = await openLists();
		const position = page.reader.open.content?.lists.position;

		await page.bringBack('Omens');

		expect(page.sent).toEqual([{ based_on: position, archived: false }]);
		expect([page.inUse(), page.archived()]).toEqual([['Quests', 'Places', 'Omens'], ['Loot']]);
		expect(page.says()).toEqual(isBack('Omens'));
	});

	it('says it by the name that the server has, also while nothing can be read after it', async () => {
		const page = await openLists();
		changeList(page.notebook, 'quests', { name: 'Tasks' });
		page.net.instead = readsFail;

		await page.archive('Quests');

		expect(page.inUse()).toEqual(['Quests', 'Places']);
		expect(page.says()).toEqual({ ...isArchived('Tasks'), list: 'quests' });
	});

	it('says it also when a read from before it ended while it was under way', async () => {
		const page = await openLists();
		page.net.instead = async (request) => {
			if (request.method !== 'PATCH') return undefined;
			await page.reader.read();
			page.net.instead = readsFail;
			return undefined;
		};

		await page.archive('Quests');

		expect(page.inUse()).toEqual(['Quests', 'Places']);
		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('can be asked again while the screen still shows the list where it was', async () => {
		const page = await openLists();
		page.net.instead = readsFail;
		await page.archive('Quests');

		await page.archive('Quests');

		expect(page.sent).toHaveLength(2);
		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('asks for one at a time, either way', async () => {
		const page = await openLists();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		page.net.instead = onPatch(() => promise);

		const tries = [page.archive('Quests'), page.bringBack('Loot')];

		expect(page.archiving.saving).toBe('quests');
		resolve(undefined);
		await Promise.all(tries);
		expect(page.archiving.saving).toBeUndefined();
		expect(page.sent).toHaveLength(1);
	});

	it('takes away what was said before as it begins', async () => {
		const page = await openLists();
		page.lastDone.sayListAdded('Ships');

		const ended = page.archive('Quests');

		expect(page.lastDone.ofList).toBeUndefined();
		await ended;
	});

	it('says nothing any more once the user went on', async () => {
		const page = await openLists();
		await page.archive('Quests');

		page.lastDone.forget();
		await page.reader.read();

		expect(page.says()).toBeUndefined();
	});
});

describe('what it meets that others did', { tags: ['small'] }, () => {
	it('is no failure when the list was archived already', async () => {
		const page = await openLists();
		putListAway(page.notebook, 'quests');

		await page.archive('Quests');

		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('is no failure when the list was brought back already', async () => {
		const page = await openLists();
		bringListBack(page.notebook, 'loot');

		await page.bringBack('Loot');

		expect(page.says()).toEqual(isBack('Loot'));
	});

	it('is that the list to archive was archived and brought back', async () => {
		const page = await openLists();
		putListAway(page.notebook, 'quests');
		bringListBack(page.notebook, 'quests');

		await page.archive('Quests');
		expect(page.says()).toEqual(butInUse('Quests'));
		await page.archive('Quests');

		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('is that the list to bring back was brought back and archived', async () => {
		const page = await openLists();
		bringListBack(page.notebook, 'loot');
		putListAway(page.notebook, 'loot');

		await page.bringBack('Loot');
		expect(page.says()).toEqual(butArchived('Loot'));
		await page.bringBack('Loot');

		expect(page.says()).toEqual(isBack('Loot'));
	});

	it('is that the lists were changed, and no more, while the campaign cannot be read', async () => {
		const page = await openLists();
		putListAway(page.notebook, 'quests');
		bringListBack(page.notebook, 'quests');
		page.net.instead = readsFail;

		await page.archive('Quests');

		expect(page.says()).toEqual(notDone('Quests', m.list_moved_meanwhile()));
	});

	it('is that someone undid it before the campaign was read', async () => {
		const page = await openLists();
		page.net.instead = ({ method, url }) => {
			if (method === 'GET' && url.endsWith('/lists')) bringListBack(page.notebook, 'quests');
			return undefined;
		};

		await page.archive('Quests');

		expect(page.says()).toEqual(butInUse('Quests'));
	});

	it('is that the campaign does not have the list, by the answer and by the read', async () => {
		const page = await openLists();
		page.notebook.lists = page.notebook.lists.filter(({ id }) => id !== 'loot');
		page.net.instead = readsFail;

		await page.bringBack('Loot');
		expect(page.says()).toEqual(notDone('Loot', m.list_gone({ name: 'Loot' })));
		page.net.instead = () => undefined;
		await page.reader.read();

		expect(page.archived()).toEqual(['Omens']);
		expect(page.says()).toEqual(notDone('Loot', m.list_gone({ name: 'Loot' })));
	});

	it('is where the list is once a read finds it after all', async () => {
		const page = await openLists();
		const { lists } = page.notebook;
		page.notebook.lists = lists.filter(({ id }) => id !== 'loot');
		page.net.instead = readsFail;
		await page.bringBack('Loot');
		page.notebook.lists = lists;
		page.net.instead = () => undefined;

		await page.reader.read();

		expect(page.says()).toEqual(butArchived('Loot'));
	});

	it('is that the campaign was archived, until the screen shows that', async () => {
		const page = await openLists();
		setArchived(page.notebook, true);

		await page.archive('Quests');
		expect(page.says()).toEqual(notDone('Quests', m.not_saved_archived()));
		await page.reader.read();

		expect(page.says()).toBeUndefined();
	});

	it('is that nothing is said of a try that failed once the campaign is archived', async () => {
		const page = await openLists();
		changeList(page.notebook, 'places', { name: 'Loot' });
		await page.bringBack('Loot');
		expect(page.says()).toEqual(notDone('Loot', m.list_name_in_use({ name: 'Loot' })));
		setArchived(page.notebook, true);

		await page.reader.read();

		expect(page.says()).toBeUndefined();
	});

	it('is that what was done is still said once the campaign is archived', async () => {
		const page = await openLists();
		await page.archive('Quests');
		setArchived(page.notebook, true);

		await page.reader.read();

		expect(page.says()).toEqual(isArchived('Quests'));
	});
});

describe('a name that another list in use has', { tags: ['small'] }, () => {
	/** Tries to bring Loot back while Places has its name, in capitals, which the page does not know. */
	async function afterTry(instead: Instead = () => undefined) {
		const page = await openLists();
		changeList(page.notebook, 'places', { name: 'LOOT' });
		page.net.instead = instead;
		await page.bringBack('Loot');
		page.net.instead = () => undefined;
		return page;
	}
	const isTaken = (name: string) => notDone('Loot', m.list_name_in_use({ name }));

	it('keeps an archived one from coming back, and is said as that list has it', async () => {
		const page = await afterTry();

		expect(page.archived()).toEqual(['Loot', 'Omens']);
		expect(page.says()).toEqual(isTaken('LOOT'));
	});

	it('is said by the answer alone while the campaign cannot be read', async () => {
		const page = await afterTry(readsFail);

		expect(page.inUse()).toEqual(['Quests', 'Places']);
		expect(page.says()).toEqual(isTaken('LOOT'));
	});

	it('is said no more once a read finds that the other list has another', async () => {
		const page = await afterTry();
		changeList(page.notebook, 'places', { name: 'Ports' });

		await page.reader.read();

		expect(page.says()).toEqual(butArchived('Loot'));
		await page.bringBack('Loot');
		expect(page.says()).toEqual(isBack('Loot'));
	});

	it('is no matter to a list that is archived', async () => {
		const page = await openLists();
		changeList(page.notebook, 'loot', { name: 'Quests' });

		await page.archive('Quests');

		expect(page.says()).toEqual(isArchived('Quests'));
	});
});

describe('the last list in use', { tags: ['small'] }, () => {
	/** Tries to archive Quests, which is the last in use since Places was archived, which the page does not know. */
	async function afterTry(instead: Instead = () => undefined) {
		const page = await openLists();
		putListAway(page.notebook, 'places');
		page.net.instead = instead;
		await page.archive('Quests');
		page.net.instead = () => undefined;
		return page;
	}
	const isLast = notDone('Quests', m.list_last_in_use());

	it('is not archived, and is said to be the last', async () => {
		const page = await afterTry();

		expect(page.inUse()).toEqual(['Quests']);
		expect(page.says()).toEqual(isLast);
	});

	it('is said to be that by the answer alone while the campaign cannot be read', async () => {
		const page = await afterTry(readsFail);

		expect(page.inUse()).toEqual(['Quests', 'Places']);
		expect(page.says()).toEqual(isLast);
	});

	it('is said to be that no more once a read finds another in use', async () => {
		const page = await afterTry();
		bringListBack(page.notebook, 'loot');

		await page.reader.read();

		expect(page.says()).toEqual(butInUse('Quests'));
		await page.archive('Quests');
		expect(page.says()).toEqual(isArchived('Quests'));
	});
});

describe('a try that fails', { tags: ['small'] }, () => {
	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(outOfOrder), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended],
		['another login', asJoost, m.not_saved_another_user]
	])('says why after %s, and can be made again', async (_, instead, why) => {
		const page = await openLists();
		page.net.instead = instead;

		await page.bringBack('Loot');

		expect(page.archived()).toEqual(['Loot', 'Omens']);
		expect(page.says()).toEqual(notDone('Loot', why()));
		page.net.instead = () => undefined;
		await page.bringBack('Loot');
		expect(page.says()).toEqual(isBack('Loot'));
	});

	it('did arrive when a read finds the list as it was to be', async () => {
		const page = await openLists();
		page.net.instead = onPatch(() => {
			putListAway(page.notebook, 'quests');
			return lost();
		});

		await page.archive('Quests');

		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it('did arrive too when a read had found that before the answer was given up', async () => {
		const page = await openLists();
		page.net.instead = async (request) => {
			if (request.method !== 'PATCH') return undefined;
			putListAway(page.notebook, 'quests');
			await page.reader.read();
			page.net.instead = readsFail;
			return lost();
		};

		await page.archive('Quests');

		expect(page.says()).toEqual(isArchived('Quests'));
	});

	it.each<[string, Instead, () => string]>([
		['an ended login', () => notLoggedIn(), m.login_ended],
		['another login', asJoost, m.not_saved_another_user]
	])('says %s until a read succeeds', async (_, instead, why) => {
		const page = await openLists();
		page.net.instead = instead;
		await page.archive('Quests');
		expect(page.says()).toEqual(notDone('Quests', why()));
		page.net.instead = () => undefined;

		await page.reader.read();

		expect(page.says()).toBeUndefined();
	});

	it('is not sent for someone else who is logged in by then', async () => {
		const page = await openLists();
		logInAsJoost(page.notebook);

		await page.archive('Quests');

		expect(page.sent).toEqual([]);
		expect(page.says()).toEqual(notDone('Quests', m.not_saved_another_user()));
	});

	it('says nothing to another user whom the read after it finds', async () => {
		const page = await openLists();
		page.net.instead = onPatch(() => {
			logInAsJoost(page.notebook);
			return undefined;
		});

		await page.archive('Quests');

		expect(page.says()).toBeUndefined();
	});
});
