// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of the list that is being added. What holds for every kept text is in
// kept-texts.test.ts, and what a save does in new-list.test.ts; here is what goes on over the end
// of a page, and beside another tab.

import { afterEach, describe, expect, it } from 'vitest';
import { askingToAddList, listNamesIn } from '../../tests/support/adding-lists.ts';
import {
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving
} from '../../tests/support/campaign.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { KeptLists } from './kept-texts.svelte.ts';
import { KeptTyped } from './kept-typed.ts';

const KEY = 'whatshisname.salt-road.list.user-zoe.new';
const REQUEST = '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e';

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (from: () => Storage = () => sessionStorage) => new KeptLists(from, 'salt-road');
/** The list that Zoë types in a page. */
const listOf = (page: KeptLists) => page.ofUser('user-zoe');
/** Types a name in a page, sets the checkbox if it is given, and gives the list. */
function typeIn(page: KeptLists, name: string, hasCheckbox?: boolean) {
	const list = listOf(page);
	list.name = name;
	if (hasCheckbox !== undefined) list.hasCheckbox = hasCheckbox;
	return list;
}
const kept = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as unknown;
/** Keeps what a tab writes that was opened on the same list before this one tried to save it. */
function writeUnheard(name: string, requestId: string) {
	sessionStorage.setItem(KEY, JSON.stringify({ title: '', name, hasCheckbox: false, requestId }));
}
const requestKept = () => (kept() as { requestId: string }).requestId;

afterEach(() => {
	sessionStorage.clear();
});

describe('KeptLists', { tags: ['small'] }, () => {
	it('gives a page loaded later the name and the checkbox, and nobody else', () => {
		const list = typeIn(loaded(), 'Omens', true);
		expect(list.kept).toBe(true);

		const later = loaded();

		expect([listOf(later).name, listOf(later).hasCheckbox]).toEqual(['Omens', true]);
		expect(later.ofUser('user-joost').isBlank).toBe(true);
		expect(new KeptLists(() => sessionStorage, 'low-tide').ofUser('user-zoe').isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it('adds the list once when the page was loaded again before the answer', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(losingFirstAnswer(notebook));
		await typeIn(loaded(), 'Omens', true).save(api, 'salt-road');

		const list = listOf(loaded());
		expect([list.tried, list.retries]).toEqual([true, true]);
		await list.save(api, 'salt-road');

		expect(sent[1]).toEqual(sent[0]);
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
		expect(sessionStorage).toHaveLength(0);
	});

	it('keeps the request before it goes', async () => {
		const server = serving(saltRoad());
		let atSending: unknown;
		const { api } = askingToAddList((request) => {
			if (request.method === 'POST') atSending = kept();
			return server(request);
		});

		await typeIn(loaded(), 'Omens').save(api, 'salt-road');

		expect(atSending).toMatchObject({ name: 'Omens', tried: true, sent: true });
	});

	it('still knows in a later page which name an earlier try added', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(losingFirstAnswer(notebook));
		const list = typeIn(loaded(), 'Omens');
		await list.save(api, 'salt-road');
		list.name = 'Portents';
		await list.save(api, 'salt-road');

		const later = listOf(loaded());

		expect([later.name, later.arrived, later.retries]).toEqual(['Portents', 'Omens', false]);
		await later.save(api, 'salt-road');
		expect(sent[2]?.request_id).not.toBe(sent[0]?.request_id);
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Portents', 'Rumours']);
	});

	it('leaves a later page a refused name as something never tried, under the same request', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(serving(notebook));
		await typeIn(loaded(), 'Quests', true).save(api, 'salt-road');

		const later = listOf(loaded());

		expect([later.name, later.hasCheckbox]).toEqual(['Quests', true]);
		expect([later.tried, later.problem]).toEqual([false, undefined]);
		later.name = 'Old quests';
		await later.save(api, 'salt-road');
		expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
	});

	it('sends nothing as someone else, keeps it for who typed it, and says so until they are back', async () => {
		const notebook = saltRoad();
		logInAsJoost(notebook);
		const { api, sent } = askingToAddList(serving(notebook));
		const page = loaded();
		const list = typeIn(page, 'Omens');

		await list.save(api, 'salt-road');

		expect(sent).toEqual([]);
		expect([list.problem?.reason, list.retries]).toEqual(['another-user', false]);
		expect(kept()).toMatchObject({ name: 'Omens' });
		page.refresh('user-zoe');
		expect(list.problem).toBeUndefined();
	});

	it('leaves nothing once it is thrown away or emptied, also with a checkbox', () => {
		const page = loaded();
		typeIn(page, 'Omens', true).discard();
		expect(sessionStorage).toHaveLength(0);
		expect([listOf(page).isBlank, listOf(page).hasCheckbox]).toEqual([true, false]);

		typeIn(page, 'Omens', true).name = ' ';

		expect(sessionStorage).toHaveLength(0);
	});

	it('sends the same request for a name that is emptied after a lost answer and typed again', async () => {
		const notebook = saltRoad();
		const { api } = askingToAddList(losingFirstAnswer(notebook));
		const page = loaded();
		const list = typeIn(page, 'Omens');
		await list.save(api, 'salt-road');
		list.name = '';

		await typeIn(page, 'Omens').save(api, 'salt-road');

		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
	});

	it.each([
		['refuses', refused],
		['has no room', () => full(sessionStorage)]
	])('lasts as long as the page in a browser that %s, and says so', async (_, from) => {
		const notebook = saltRoad();
		const page = loaded(from);
		const list = typeIn(page, 'Omens');

		expect(list.kept).toBe(false);
		expect(listOf(page)).toBe(list);
		await list.save(askingToAddList(serving(notebook)).api, 'salt-road');
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
	});

	describe('with another tab', () => {
		it.each([
			['name', 'Portents', false],
			['checkbox', 'Omens', true]
		])(
			'sends nothing when the %s was changed there, and shows that',
			async (_, name, hasCheckbox) => {
				const { api, sent } = askingToAddList(serving(saltRoad()));
				const list = typeIn(loaded(), 'Omens');
				typeIn(loaded(), name, hasCheckbox);

				expect(await list.save(api, 'salt-road')).toBeUndefined();

				expect(sent).toEqual([]);
				expect([list.name, list.hasCheckbox]).toEqual([name, hasCheckbox]);
				expect([list.saving, list.problem]).toEqual([false, undefined]);
			}
		);

		it.each([
			['another name', 'Portents', undefined],
			['the same name in other capitals', 'QUESTS', 'list-name-taken']
		])(
			'says that the name is taken, or no more, once %s is typed there',
			async (_, name, reason) => {
				const page = loaded();
				const list = typeIn(page, 'Quests');
				await list.save(askingToAddList(serving(saltRoad())).api, 'salt-road');
				typeIn(loaded(), name);

				page.showAgain('user-zoe');

				expect([list.name, list.problem?.reason]).toEqual([name, reason]);
			}
		);

		it('says nothing of a refused name when another was typed there meanwhile', async () => {
			const list = typeIn(loaded(), 'Quests');
			const server = serving(saltRoad());
			const { api } = askingToAddList((request) => {
				if (request.method === 'POST') typeIn(loaded(), 'Portents');
				return server(request);
			});

			await list.save(api, 'salt-road');

			expect([list.name, list.problem, list.tried]).toEqual(['Portents', undefined, false]);
		});

		it('hears there that the name was refused, and not that a try was not confirmed', async () => {
			const notebook = saltRoad();
			let isDown = true;
			const server = serving(notebook);
			const { api } = askingToAddList((request) =>
				isDown && request.method === 'POST' ? Promise.reject(new TypeError()) : server(request)
			);
			const list = typeIn(loaded(), 'Quests');
			await list.save(api, 'salt-road');
			const page = loaded();
			const there = listOf(page);
			expect(there.tried).toBe(true);
			isDown = false;

			await list.save(api, 'salt-road');
			page.showAgain('user-zoe');

			expect([there.name, there.tried, there.retries]).toEqual(['Quests', false, false]);
		});

		it('counts what is typed there as never tried while this one asked who is logged in', async () => {
			const list = typeIn(loaded(), 'Omens');
			const requestId = requestKept();
			const server = serving(saltRoad());
			const { api, sent } = askingToAddList((request) => {
				writeUnheard('Portents', requestId);
				return server(request);
			});

			expect(await list.save(api, 'salt-road')).toBeUndefined();

			expect(sent).toEqual([]);
			expect([list.name, list.tried, list.retries]).toEqual(['Portents', false, false]);
		});

		it('counts what is typed there as never tried when this one could not send what it had', async () => {
			const notebook = saltRoad();
			logInAsJoost(notebook);
			const list = typeIn(loaded(), 'Omens');
			const requestId = requestKept();
			const server = serving(notebook);
			const { api, sent } = askingToAddList((request) => {
				writeUnheard('Portents', requestId);
				return server(request);
			});

			await list.save(api, 'salt-road');

			expect([sent, list.problem?.reason]).toEqual([[], 'another-user']);
			const later = listOf(loaded());
			expect([later.name, later.tried]).toEqual(['Portents', false]);
		});

		it('has a later page know of a try that got no answer, also when a tab that had not heard of it wrote meanwhile', async () => {
			const list = typeIn(loaded(), 'Omens');
			const requestId = requestKept();
			const server = losingFirstAnswer(saltRoad());
			const { api } = askingToAddList((request) => {
				if (request.method === 'POST') writeUnheard('Portents', requestId);
				return server(request);
			});

			await list.save(api, 'salt-road');

			const later = listOf(loaded());
			expect([later.name, later.tried, later.mayHaveArrived]).toEqual(['Portents', true, true]);
		});

		it('has a later page know of a try after a refusal that got no answer, also when a tab that knew only of the refusal wrote meanwhile', async () => {
			const notebook = saltRoad();
			const list = typeIn(loaded(), 'Quests');
			await list.save(askingToAddList(serving(notebook)).api, 'salt-road');
			list.name = 'Omens';
			const there = listOf(loaded());
			const server = losingFirstAnswer(notebook);
			const { api } = askingToAddList((request) => {
				if (request.method === 'POST') there.name = 'Portents';
				return server(request);
			});

			await list.save(api, 'salt-road');

			const later = listOf(loaded());
			expect([later.name, later.tried]).toEqual(['Portents', true]);
		});

		it('sends nothing once it was thrown away there while this one asked who is logged in', async () => {
			const window = new FakeWindow();
			const page = loaded();
			page.followTabs(window as unknown as Window);
			const list = typeIn(page, 'Omens');
			const server = serving(saltRoad());
			const { api, sent } = askingToAddList((request) => {
				listOf(loaded()).discard();
				window.tell(KEY, null);
				return server(request);
			});

			await list.save(api, 'salt-road');

			expect(sent).toEqual([]);
			expect(list.isBlank).toBe(true);
		});

		it('says nothing here of a refusal of what was thrown away there meanwhile', async () => {
			const window = new FakeWindow();
			const page = loaded();
			page.followTabs(window as unknown as Window);
			const list = typeIn(page, 'Quests');
			const server = serving(saltRoad());
			const { api } = askingToAddList((request) => {
				if (request.method === 'POST') {
					listOf(loaded()).discard();
					window.tell(KEY, null);
				}
				return server(request);
			});

			await list.save(api, 'salt-road');

			expect([list.isBlank, list.problem]).toEqual([true, undefined]);
			expect(sessionStorage).toHaveLength(0);
		});

		it('remembers that it tried when the name is changed there by a tab that had not heard of it', async () => {
			const page = loaded();
			const list = typeIn(page, 'Omens');
			await list.save(askingToAddList(losingFirstAnswer(saltRoad())).api, 'salt-road');

			writeUnheard('Portents', requestKept());
			page.showAgain('user-zoe');

			expect([list.name, list.tried]).toEqual(['Portents', true]);
		});
	});

	it.each([
		['one of its own shape', {}, 'Omens'],
		['one that was tried', { tried: true, sent: true, arrived: 'Portents' }, 'Omens'],
		['a blank name', { name: ' ' }, ''],
		['a name that is no text', { name: 7 }, ''],
		['a checkbox that is neither', { hasCheckbox: 'true' }, ''],
		['no checkbox at all', { hasCheckbox: undefined }, ''],
		['a request_id that the server refuses for good', { requestId: 'mine' }, ''],
		['another kind of try', { tried: 'yes' }, ''],
		['another kind of request', { sent: 'yes' }, ''],
		['an earlier name that is no text', { arrived: 7 }, '']
	])('takes back only what has its own shape: %s', (_, part, name) => {
		const own = { title: '', name: 'Omens', hasCheckbox: true, requestId: REQUEST };
		sessionStorage.setItem(KEY, JSON.stringify({ ...own, ...part }));

		expect(listOf(loaded()).name).toBe(name);
		expect(sessionStorage).toHaveLength(name ? 1 : 0);
	});

	it('is no place where the campaign opens by itself', () => {
		const page = new KeptTyped(() => sessionStorage, 'salt-road');
		page.lists.ofUser('user-zoe').name = 'Omens';

		expect(page.lastOf('user-zoe')).toBeUndefined();
		expect(page.hasAnyOf('user-zoe')).toBe(true);
	});
});
