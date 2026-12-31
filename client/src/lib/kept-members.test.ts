// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of the member that is being added. What holds for every kept text is in
// kept-texts.test.ts, and what a save does in new-member.test.ts; here is what goes on over
// the end of a page, and beside another tab.

import { afterEach, describe, expect, it } from 'vitest';
import {
	askingToAdd,
	linksIn,
	MEILIN,
	namesIn,
	SANNE,
	waitsIn
} from '../../tests/support/adding-members.ts';
import {
	link,
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving
} from '../../tests/support/campaign.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { KeptMembers } from './kept-texts.svelte.ts';
import { KeptTyped } from './kept-typed.ts';
import type { ChosenUser } from './new-member.svelte.ts';

const KEY = 'whatshisname.salt-road.member.user-zoe.new';
const REQUEST = '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e';

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (from: () => Storage = () => sessionStorage) => new KeptMembers(from, 'salt-road');
/** The member that Zoë types in a page. */
const memberOf = (page: KeptMembers) => page.ofUser('user-zoe');
/** Types a name in a page, with a username to wait for, and gives the member. */
function waitIn(page: KeptMembers, name: string, username: string) {
	const member = typeIn(page, name);
	member.waitFor(username);
	return member;
}
/** Types a name in a page, chooses a user if there is one, and gives the member. */
function typeIn(page: KeptMembers, name: string, user?: ChosenUser) {
	const member = memberOf(page);
	member.name = name;
	if (user) member.user = user;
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

	describe('with a user', () => {
		it('sends the very same request from a page loaded after a lost answer', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			await typeIn(loaded(), 'Sanne', SANNE).save(api, 'salt-road');

			const member = memberOf(loaded());
			member.recognise([MEILIN, SANNE]);
			expect(member.retries).toBe(true);
			await member.save(api, 'salt-road');

			expect(sent[1]).toEqual(sent[0]);
			expect(linksIn(notebook).slice(2)).toEqual([['Sanne', 'user-sanne']]);
			expect(sessionStorage).toHaveLength(0);
		});

		it('keeps the names they were chosen by and nothing else of them, also without a name typed', () => {
			memberOf(loaded()).user = SANNE;

			const later = memberOf(loaded());

			const { id, name, preferred_username } = SANNE;
			expect(kept()).toMatchObject({ name: '' });
			expect((kept() as { user: unknown }).user).toEqual({ id, name, preferred_username });
			expect([later.name, later.user]).toEqual(['', { id, name, preferred_username }]);
			later.user = undefined;
			expect(sessionStorage).toHaveLength(0);
		});

		it('sends nobody whose names are only what the browser kept, and shows those that the server gives', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(serving(notebook));
			const user = { id: 'user-meilin', name: 'Sanne Vos', preferred_username: 'sanne' };
			sessionStorage.setItem(
				KEY,
				JSON.stringify({ title: '', name: 'Sanne', user, requestId: REQUEST })
			);
			const member = memberOf(loaded());

			member.recognise([SANNE]);
			expect([member.isUserKnown, member.isReady]).toEqual([false, false]);
			expect(await member.save(api, 'salt-road')).toBeUndefined();
			expect(sent).toEqual([]);
			member.recognise([SANNE, MEILIN]);

			expect([member.user?.name, member.isUserKnown, member.isReady]).toEqual([
				'Mei-Lin',
				true,
				true
			]);
		});

		it('leaves a later page the name alone once the user was refused, as something never tried', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', 'user-sanne');
			await typeIn(loaded(), 'Sanne', SANNE).save(askingToAdd(serving(notebook)).api, 'salt-road');

			const later = memberOf(loaded());

			expect([later.name, later.user, later.retries]).toEqual(['Sanne', undefined, false]);
		});
	});

	describe('with a username to wait for', () => {
		it('sends the very same request from a page loaded after a lost answer, once it was seen there', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			await waitIn(loaded(), 'Sanne', 'SanneVos').save(api, 'salt-road');

			const member = memberOf(loaded());
			expect([member.waitsFor, member.retries, member.isReady]).toEqual(['SanneVos', true, false]);
			member.see('SanneVos');
			const saved = await member.save(api, 'salt-road');

			expect(saved).toMatchObject({ waitedFor: 'SanneVos', wasThere: true });
			expect(sent[1]).toEqual(sent[0]);
			expect(waitsIn(notebook).slice(2)).toEqual([['Sanne', 'SanneVos']]);
			expect(sessionStorage).toHaveLength(0);
		});

		it('keeps it without a name typed, until nobody is waited for', () => {
			memberOf(loaded()).waitFor('sannevos');

			const later = memberOf(loaded());

			expect(kept()).toMatchObject({ name: '', waitsFor: 'sannevos' });
			expect([later.name, later.waitsFor, later.isBlank]).toEqual(['', 'sannevos', false]);
			later.user = undefined;
			expect(sessionStorage).toHaveLength(0);
		});

		it('keeps no user beside it, and it beside no user', () => {
			const member = typeIn(loaded(), 'Sanne', SANNE);

			member.waitFor('sannevos');
			expect(kept()).not.toHaveProperty('user');
			member.user = SANNE;

			expect(kept()).not.toHaveProperty('waitsFor');
		});

		it('sends none that this page did not show, nor when it showed another', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(serving(notebook));
			sessionStorage.setItem(
				KEY,
				JSON.stringify({ title: '', name: 'Sanne', waitsFor: 'mallory', requestId: REQUEST })
			);
			const member = memberOf(loaded());

			member.see('sannevos');

			expect([member.waitsFor, member.isUsernameSeen, member.isReady]).toEqual([
				'mallory',
				false,
				false
			]);
			expect(await member.save(api, 'salt-road')).toBeUndefined();
			expect(sent).toEqual([]);
		});

		it('leaves a later page the name alone once the username was refused, as something never tried', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', null, 'sannevos');
			await waitIn(loaded(), 'Sanne', 'sannevos').save(
				askingToAdd(serving(notebook)).api,
				'salt-road'
			);

			const later = memberOf(loaded());

			expect([later.name, later.waitsFor, later.retries]).toEqual(['Sanne', undefined, false]);
		});
	});

	describe('with another tab', () => {
		it.each([
			['another username', 'mallory'],
			['the username in other capitals', 'SANNEVOS']
		])('sends nothing when %s was typed there, and has it to be seen', async (_, there) => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = waitIn(loaded(), 'Sanne', 'sannevos');
			memberOf(loaded()).waitFor(there);

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(sent).toEqual([]);
			expect([member.waitsFor, member.isUsernameSeen]).toEqual([there, false]);
		});

		it('takes a username in the place of a user, and a user in the place of a username', () => {
			const page = loaded();
			const member = typeIn(page, 'Sanne', SANNE);
			memberOf(loaded()).waitFor('sannevos');
			page.showAgain('user-zoe');
			expect([member.user, member.waitsFor, member.isReady]).toEqual([
				undefined,
				'sannevos',
				false
			]);

			memberOf(loaded()).user = MEILIN;
			page.showAgain('user-zoe');

			expect([member.user?.id, member.waitsFor, member.isReady]).toEqual([
				'user-meilin',
				undefined,
				false
			]);
		});

		it('still has seen the username when only the name was changed there', () => {
			const page = loaded();
			const member = waitIn(page, 'Sanne', 'sannevos');
			typeIn(loaded(), 'Sanne V.');

			page.showAgain('user-zoe');

			expect([member.name, member.waitsFor, member.isReady]).toEqual([
				'Sanne V.',
				'sannevos',
				true
			]);
		});

		it('leaves a username that was typed there while the one before was refused', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', null, 'sannevos');
			const member = waitIn(loaded(), 'Sanne', 'sannevos');
			const server = serving(notebook);
			const { api } = askingToAdd((request) => {
				if (request.method === 'POST') memberOf(loaded()).waitFor('noor');
				return server(request);
			});

			await member.save(api, 'salt-road');

			expect(member.problem).toMatchObject({ reason: 'username-waited-for', waitsFor: 'sannevos' });
			expect([member.waitsFor, member.isReady]).toEqual(['noor', false]);
		});

		it('sends nothing when someone else was chosen there, and shows them', async () => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = typeIn(loaded(), 'Sanne', SANNE);
			memberOf(loaded()).user = MEILIN;

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(sent).toEqual([]);
			expect([member.user?.id, member.isUserKnown]).toEqual(['user-meilin', false]);
		});

		it('still knows the user when only the name was changed there', () => {
			const page = loaded();
			const member = typeIn(page, 'Sanne', SANNE);
			typeIn(loaded(), 'Sanne V.');

			page.showAgain('user-zoe');

			expect([member.name, member.isReady]).toEqual(['Sanne V.', true]);
		});

		it('leaves someone who was chosen there while the one before was refused', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', 'user-sanne');
			const member = typeIn(loaded(), 'Sanne', SANNE);
			const server = serving(notebook);
			const { api } = askingToAdd((request) => {
				if (request.method === 'POST') memberOf(loaded()).user = MEILIN;
				return server(request);
			});

			await member.save(api, 'salt-road');

			expect(member.problem).toMatchObject({ user: { id: 'user-sanne' } });
			expect(member.user?.id).toBe('user-meilin');
		});

		it('has a later page know of a try after a refusal that got no answer, also when a tab that knew only of the refusal wrote meanwhile', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', 'user-sanne');
			const member = typeIn(loaded(), 'Sanne', SANNE);
			await member.save(askingToAdd(serving(notebook)).api, 'salt-road');
			const there = memberOf(loaded());
			const server = losingFirstAnswer(notebook);
			const { api } = askingToAdd((request) => {
				if (request.method === 'POST') there.name = 'Sanne V.';
				return server(request);
			});

			await member.save(api, 'salt-road');

			const later = memberOf(loaded());
			expect([later.name, later.tried]).toEqual(['Sanne V.', true]);
		});

		it('says no more why a user was refused once someone else is chosen there', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', 'user-sanne');
			const page = loaded();
			const member = typeIn(page, 'Sanne', SANNE);
			await member.save(askingToAdd(serving(notebook)).api, 'salt-road');
			memberOf(loaded()).user = MEILIN;

			page.showAgain('user-zoe');

			expect([member.user?.id, member.problem]).toEqual(['user-meilin', undefined]);
		});

		it('hears there that the user was refused, and not that a try was not confirmed', async () => {
			const notebook = saltRoad();
			let isDown = true;
			const server = serving(notebook);
			const { api } = askingToAdd((request) =>
				isDown && request.method === 'POST' ? Promise.reject(new TypeError()) : server(request)
			);
			const member = typeIn(loaded(), 'Sanne', SANNE);
			await member.save(api, 'salt-road');
			const page = loaded();
			const there = memberOf(page);
			there.recognise([SANNE]);
			await there.save(api, 'salt-road');
			expect([there.problem?.reason, there.tried]).toEqual(['unreachable', true]);
			isDown = false;
			link(notebook, 'joost', 'user-sanne');

			await member.save(api, 'salt-road');
			page.showAgain('user-zoe');

			expect([there.name, there.user]).toEqual(['Sanne', undefined]);
			expect([there.problem, there.retries]).toEqual([undefined, false]);
		});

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

		it('counts what is typed there as never tried when this one could not send what it had', async () => {
			const notebook = saltRoad();
			logInAsJoost(notebook);
			const member = typeIn(loaded(), 'Noor');
			const { requestId } = kept() as { requestId: string };
			const server = serving(notebook);
			const { api, sent } = askingToAdd((request) => {
				sessionStorage.setItem(KEY, JSON.stringify({ title: '', name: 'Nour', requestId }));
				return server(request);
			});

			await member.save(api, 'salt-road');

			expect([sent, member.problem?.reason]).toEqual([[], 'another-user']);
			const later = memberOf(loaded());
			expect([later.name, later.tried]).toEqual(['Nour', false]);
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
		['one with a user', { user: SANNE }, 'Noor'],
		['a user without a name', { user: { ...SANNE, name: null } }, 'Noor'],
		[
			'a user without anything to show them by',
			{ user: { ...SANNE, name: null, preferred_username: ' ' } },
			''
		],
		['a user with a name that is no text', { user: { ...SANNE, name: 7 } }, ''],
		['a user without an id', { user: { ...SANNE, id: undefined } }, ''],
		['a user that is none', { user: null }, ''],
		['one with a username', { waitsFor: 'SanneVos' }, 'Noor'],
		['a username with spaces around it', { waitsFor: 'sanne ' }, ''],
		['a blank username', { waitsFor: '' }, ''],
		['a username that is no text', { waitsFor: 7 }, ''],
		['a username that is none', { waitsFor: null }, ''],
		['a user and a username', { user: SANNE, waitsFor: 'sanne' }, ''],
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
