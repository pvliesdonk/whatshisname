// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of the member that is being added. What holds for every kept text is in
// kept-texts.test.ts, and what a save does in new-member.test.ts; here is what goes on over
// the end of a page, and beside another tab.

import { afterEach, describe, expect, it } from 'vitest';
import { askingToAdd, namesIn } from '../../tests/support/adding-members.ts';
import {
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving
} from '../../tests/support/campaign.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { KeptMembers } from './kept-texts.svelte.ts';
import { KeptTyped } from './kept-typed.ts';

const KEY = 'whatshisname.salt-road.member.user-zoe.new';
const REQUEST = '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e';

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (from: () => Storage = () => sessionStorage) => new KeptMembers(from, 'salt-road');
/** The member that Zoë types in a page. */
const memberOf = (page: KeptMembers) => page.ofUser('user-zoe');
/** Types a name in a page, and gives the member. */
function typeIn(page: KeptMembers, name: string) {
	const member = memberOf(page);
	member.name = name;
	return member;
}
const kept = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as unknown;

afterEach(() => {
	sessionStorage.clear();
});

describe('KeptMembers', { tags: ['small'] }, () => {
	it('gives a page loaded later the name, and nobody else', () => {
		const member = typeIn(loaded(), 'Noor');
		expect(member.kept).toBe(true);

		const later = loaded();

		expect(memberOf(later).name).toBe('Noor');
		expect(later.ofUser('user-joost').isBlank).toBe(true);
		expect(new KeptMembers(() => sessionStorage, 'low-tide').ofUser('user-zoe').isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it('adds the member once when the page was loaded again before the answer', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
		await typeIn(loaded(), 'Noor').save(api, 'salt-road');

		const member = memberOf(loaded());
		expect([member.tried, member.retries]).toEqual([true, true]);
		await member.save(api, 'salt-road');

		expect(sent[1]).toEqual(sent[0]);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		expect(sessionStorage).toHaveLength(0);
	});

	it('keeps the request before it goes', async () => {
		const server = serving(saltRoad());
		let atSending: unknown;
		const { api } = askingToAdd((request) => {
			if (request.method === 'POST') atSending = kept();
			return server(request);
		});

		await typeIn(loaded(), 'Noor').save(api, 'salt-road');

		expect(atSending).toMatchObject({ name: 'Noor', tried: true, sent: true });
	});

	it('still knows in a later page which name an earlier try added', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
		const member = typeIn(loaded(), 'Noor');
		await member.save(api, 'salt-road');
		member.name = 'Nour';
		await member.save(api, 'salt-road');

		const later = memberOf(loaded());

		expect([later.name, later.arrived, later.retries]).toEqual(['Nour', 'Noor', false]);
		await later.save(api, 'salt-road');
		expect(sent[2]?.request_id).not.toBe(sent[0]?.request_id);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor', 'Nour']);
	});

	it('sends nothing as someone else, keeps it for who typed it, and says so until they are back', async () => {
		const notebook = saltRoad();
		logInAsJoost(notebook);
		const { api, sent } = askingToAdd(serving(notebook));
		const page = loaded();
		const member = typeIn(page, 'Noor');

		await member.save(api, 'salt-road');

		expect(sent).toEqual([]);
		expect([member.problem?.reason, member.retries]).toEqual(['another-user', false]);
		expect(kept()).toMatchObject({ name: 'Noor' });
		page.refresh('user-zoe');
		expect(member.problem).toBeUndefined();
	});

	it('leaves nothing once it is thrown away or emptied', () => {
		const page = loaded();
		typeIn(page, 'Noor').discard();
		expect(sessionStorage).toHaveLength(0);
		expect(memberOf(page).isBlank).toBe(true);

		typeIn(page, 'Noor').name = ' ';

		expect(sessionStorage).toHaveLength(0);
	});

	it('sends the same request for a name that is emptied after a lost answer and typed again', async () => {
		const notebook = saltRoad();
		const { api } = askingToAdd(losingFirstAnswer(notebook));
		const page = loaded();
		const member = typeIn(page, 'Noor');
		await member.save(api, 'salt-road');
		member.name = '';

		await typeIn(page, 'Noor').save(api, 'salt-road');

		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
	});

	it.each([
		['refuses', refused],
		['has no room', () => full(sessionStorage)]
	])('lasts as long as the page in a browser that %s, and says so', async (_, from) => {
		const notebook = saltRoad();
		const page = loaded(from);
		const member = typeIn(page, 'Noor');

		expect(member.kept).toBe(false);
		expect(memberOf(page)).toBe(member);
		await member.save(askingToAdd(serving(notebook)).api, 'salt-road');
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
	});

	describe('with another tab', () => {
		it('sends nothing when the name was changed there, and shows that', async () => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = typeIn(loaded(), 'Noor');
			typeIn(loaded(), 'Nour');

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(sent).toEqual([]);
			expect([member.name, member.saving, member.problem]).toEqual(['Nour', false, undefined]);
		});

		it('counts what is typed there as never tried while this one asked who is logged in', async () => {
			const member = typeIn(loaded(), 'Noor');
			// That tab was opened on the same name before this one tried to save it.
			const { requestId } = kept() as { requestId: string };
			const server = serving(saltRoad());
			const { api, sent } = askingToAdd((request) => {
				sessionStorage.setItem(KEY, JSON.stringify({ title: '', name: 'Nour', requestId }));
				return server(request);
			});

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(sent).toEqual([]);
			expect([member.name, member.tried, member.retries]).toEqual(['Nour', false, false]);
		});

		it('has a later page know of a try that got no answer, also when a tab that had not heard of it wrote meanwhile', async () => {
			const member = typeIn(loaded(), 'Noor');
			const { requestId } = kept() as { requestId: string };
			const server = losingFirstAnswer(saltRoad());
			const { api } = askingToAdd((request) => {
				if (request.method === 'POST')
					sessionStorage.setItem(KEY, JSON.stringify({ title: '', name: 'Nour', requestId }));
				return server(request);
			});

			await member.save(api, 'salt-road');

			const later = memberOf(loaded());
			expect([later.name, later.tried, later.mayHaveArrived]).toEqual(['Nour', true, true]);
		});

		it('sends nothing once it was thrown away there while this one asked who is logged in', async () => {
			const window = new FakeWindow();
			const page = loaded();
			page.followTabs(window as unknown as Window);
			const member = typeIn(page, 'Noor');
			const server = serving(saltRoad());
			const { api, sent } = askingToAdd((request) => {
				memberOf(loaded()).discard();
				window.tell(KEY, null);
				return server(request);
			});

			await member.save(api, 'salt-road');

			expect(sent).toEqual([]);
			expect(member.isBlank).toBe(true);
		});

		it('says nothing here of a refusal of what was thrown away there meanwhile', async () => {
			const window = new FakeWindow();
			const page = loaded();
			page.followTabs(window as unknown as Window);
			const member = typeIn(page, 'Noor');
			const server = serving(saltRoad());
			const { api } = askingToAdd((request) => {
				if (request.method !== 'POST') return server(request);
				memberOf(loaded()).discard();
				window.tell(KEY, null);
				return Promise.reject(new TypeError('connection lost'));
			});

			await member.save(api, 'salt-road');

			expect([member.isBlank, member.problem]).toEqual([true, undefined]);
			expect(sessionStorage).toHaveLength(0);
		});

		it('remembers that it tried when the name is changed there by a tab that had not heard of it', async () => {
			const page = loaded();
			const member = typeIn(page, 'Noor');
			await member.save(askingToAdd(losingFirstAnswer(saltRoad())).api, 'salt-road');

			const { requestId } = kept() as { requestId: string };
			sessionStorage.setItem(KEY, JSON.stringify({ title: '', name: 'Nour', requestId }));
			page.showAgain('user-zoe');

			expect([member.name, member.tried]).toEqual(['Nour', true]);
		});
	});

	it.each([
		['one of its own shape', {}, 'Noor'],
		['one that was tried', { tried: true, sent: true, arrived: 'Nour' }, 'Noor'],
		['a blank name', { name: ' ' }, ''],
		['a name that is no text', { name: 7 }, ''],
		['a request_id that the server refuses for good', { requestId: 'mine' }, ''],
		['another kind of try', { tried: 'yes' }, ''],
		['another kind of request', { sent: 'yes' }, ''],
		['an earlier name that is no text', { arrived: 7 }, '']
	])('takes back only what has its own shape: %s', (_, part, name) => {
		sessionStorage.setItem(
			KEY,
			JSON.stringify({ title: '', name: 'Noor', requestId: REQUEST, ...part })
		);

		expect(memberOf(loaded()).name).toBe(name);
		expect(sessionStorage).toHaveLength(name ? 1 : 0);
	});

	it('is no place where the campaign opens by itself', () => {
		const page = new KeptTyped(() => sessionStorage, 'salt-road');
		page.members.ofUser('user-zoe').name = 'Noor';

		expect(page.lastOf('user-zoe')).toBeUndefined();
		expect(page.hasAnyOf('user-zoe')).toBe(true);
	});
});
