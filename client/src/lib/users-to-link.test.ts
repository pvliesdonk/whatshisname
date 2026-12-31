// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving, type Notebook } from '../../tests/support/campaign.ts';
import { createApi } from './api/client.ts';
import { TYPING_PAUSE } from './title-matches.svelte.ts';
import { UsersToLink } from './users-to-link.svelte.ts';

const LIST = 'the list';

/**
 * The users to link of the Salt Road, and what the server was asked: the list, or a username.
 * `answer` can hold up or fail what it is asked, before the notebook answers.
 */
function usersOf(
	notebook: Notebook,
	answer: (asked: string) => Promise<void> = () => Promise.resolve()
) {
	const asked: string[] = [];
	const server = serving(notebook);
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			const what = new URL(request.url).searchParams.get('preferred_username') ?? LIST;
			asked.push(what);
			await answer(what);
			return server(request);
		}
	});
	const users = new UsersToLink(api, 'salt-road');
	const names = () => users.found.map(({ name, preferred_username }) => name ?? preferred_username);
	const type = async (typed: string) => {
		users.typed = typed;
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
	};
	return { users, asked, names, type };
}

const lost = () => Promise.reject(new TypeError('connection lost'));

describe('the users to link', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('are the list with nothing typed, each with the member they are in the campaign', async () => {
		const notebook = saltRoad();
		const { users, asked } = usersOf(notebook);
		expect([users.listed, users.found]).toEqual([undefined, []]);

		await users.read();

		expect(users.found).toEqual([
			{ id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne', member: null },
			{
				id: 'user-zoe',
				name: 'Zoë',
				preferred_username: 'zoe',
				member: notebook.members.find(({ id }) => id === 'zoe')
			}
		]);
		expect(users.listed).toEqual(users.found);
		expect(asked).toEqual([LIST]);
	});

	it.each([
		['a part of a name', 'vos', ['Sanne Vos']],
		['a part of a username', 'ann', ['Sanne Vos', 'anneke']],
		['other capitals, and spaces around it', ' SANNE ', ['Sanne Vos']],
		['no accents where the name has one', 'zoe', ['Zoë']],
		['accents where the name has none', 'sännė', ['Sanne Vos']],
		['a letter that is two in capitals', 'strasse', ['Groß Straße']],
		['the vowels of a script that writes them as marks', 'राम', ['राम']],
		['a part of nobody', 'xyz', []]
	])('are found by %s', async (_, typed, expected) => {
		const notebook = saltRoad();
		notebook.usersToLink.push(
			{ id: 'user-anneke', name: null, preferred_username: 'anneke' },
			{ id: 'user-street', name: 'Groß Straße', preferred_username: null },
			{ id: 'user-ram', name: 'राम', preferred_username: null },
			{ id: 'user-rima', name: 'रीमा', preferred_username: null }
		);
		const { users, names, type } = usersOf(notebook);
		await users.read();

		await type(typed);

		expect(names()).toEqual(expected);
	});

	it('have whoever has the typed text as their exact username after those of the list, once each', async () => {
		const notebook = saltRoad();
		notebook.otherUsers.push({ id: 'user-vos', name: 'Reynard', preferred_username: 'vos' });
		const { users, names, type } = usersOf(notebook);
		await users.read();

		await type('Vos');
		expect(names()).toEqual(['Sanne Vos', 'Reynard']);
		expect(users.unknown).toBeUndefined();

		// Someone links her after the list was read.
		notebook.members = notebook.members.map((each) =>
			each.id === 'joost' ? { ...each, user_id: 'user-sanne' } : each
		);
		await type('sanne');
		expect(users.found.map(({ name, member }) => [name, member?.id])).toEqual([
			['Sanne Vos', 'joost']
		]);
	});

	it('are asked for a username once typing pauses, of the text typed by then, and not for a blank one', async () => {
		const { users, asked, type } = usersOf(saltRoad());

		users.typed = 'mei';
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE - 1);
		users.typed = 'meilin';
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE - 1);
		expect(asked).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);
		expect(asked).toEqual(['meilin']);

		await type('meilin');
		expect(asked).toEqual(['meilin']);
		expect(users.found).toHaveLength(1);
		await type('  ');
		expect(asked).toEqual(['meilin']);
	});

	it('are asked for a username once when a read comes before typing pauses', async () => {
		const { users, asked, names, type } = usersOf(saltRoad());
		users.typed = 'meilin';

		await users.read();
		await type('meilin');

		expect(asked).toEqual([LIST, 'meilin']);
		expect(names()).toEqual(['Mei-Lin']);
	});

	it('have who has a username by the last read, whichever is answered last', async () => {
		const late = Promise.withResolvers<undefined>();
		const waits: Promise<undefined>[] = [late.promise];
		const notebook = saltRoad();
		const { users, names, type } = usersOf(notebook, async (asked) => {
			if (asked === 'meilin') await waits.shift();
		});
		await type('meilin');
		await users.read();
		notebook.otherUsers = [];

		late.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);

		expect(names()).toEqual(['Mei-Lin']);
	});

	it('say that nobody has a username only once the server said so of the text that is typed', async () => {
		const { users, names, type } = usersOf(saltRoad(), (asked) =>
			asked === 'lost' ? lost() : Promise.resolve()
		);
		await users.read();

		users.typed = ' ann ';
		expect(users.unknown).toBeUndefined();
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		// Also where it is a part of the username of someone in the list.
		expect([users.unknown, names()]).toEqual(['ann', ['Sanne Vos']]);

		users.typed = 'anna';
		expect(users.unknown).toBeUndefined();
		await type('lost');
		expect([users.unknown, users.failure]).toEqual([
			undefined,
			{ ok: false, reason: 'unreachable' }
		]);
		await type('');
		expect([users.unknown, users.failure]).toEqual([undefined, undefined]);
	});

	it('say whether the server answered for the text that is typed now, also that it could not', async () => {
		const { users, type } = usersOf(saltRoad(), (asked) =>
			asked === 'lost' ? lost() : Promise.resolve()
		);
		await users.read();
		expect(users.answered).toBe(false);

		await type('sanne');
		expect(users.answered).toBe(true);
		users.typed = 'lost';
		expect(users.answered).toBe(false);
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(users.answered).toBe(true);
	});

	it.each([
		['a newer text', 'sanne', ['Sanne Vos']],
		['an emptied one', '', ['Sanne Vos', 'Zoë']]
	])('are not those of an earlier text whose answer comes after %s', async (_, typed, expected) => {
		const late = Promise.withResolvers<undefined>();
		const { users, names, type } = usersOf(saltRoad(), async (asked) => {
			if (asked === 'meilin') await late.promise;
		});
		await users.read();
		await type('meilin');
		await type(typed);

		late.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);

		expect(names()).toEqual(expected);
	});

	it('are read again each time, with who has the username that is typed', async () => {
		const notebook = saltRoad();
		const { users, asked, names, type } = usersOf(notebook);
		await users.read();
		await type('meilin');
		notebook.members = notebook.members.map((each) =>
			each.id === 'joost' ? { ...each, user_id: 'user-meilin' } : each
		);
		notebook.usersToLink = [{ id: 'user-sanne', name: 'Meilina', preferred_username: 'sanne' }];
		asked.length = 0;

		await users.read();

		expect(asked).toEqual([LIST, 'meilin']);
		expect(names()).toEqual(['Meilina', 'Mei-Lin']);
		expect(users.found.at(-1)?.member?.id).toBe('joost');
	});

	it('are those of the last read, whichever is answered last', async () => {
		const late = Promise.withResolvers<undefined>();
		const waits: Promise<undefined>[] = [late.promise];
		const notebook = saltRoad();
		const { users, names } = usersOf(notebook, async () => {
			await waits.shift();
		});
		const first = users.read();
		await users.read();
		notebook.usersToLink = [];

		late.resolve(undefined);
		await first;

		expect(names()).toEqual(['Sanne Vos', 'Zoë']);
	});

	it('stay as they were read when a next read fails, which says why until one succeeds', async () => {
		let isDown = false;
		const { users, names } = usersOf(saltRoad(), () => (isDown ? lost() : Promise.resolve()));
		await users.read();
		expect(users.failure).toBeUndefined();

		isDown = true;
		await users.read();
		expect(names()).toEqual(['Sanne Vos', 'Zoë']);
		expect(users.failure).toEqual({ ok: false, reason: 'unreachable' });

		isDown = false;
		await users.read();
		expect(users.failure).toBeUndefined();
	});

	it('are found by a username also while the list could not be read, which it still says', async () => {
		const { users, names, type } = usersOf(saltRoad(), (asked) =>
			asked === LIST ? lost() : Promise.resolve()
		);
		await users.read();

		await type('meilin');

		expect(names()).toEqual(['Mei-Lin']);
		expect(users.failure).toEqual({ ok: false, reason: 'unreachable' });
	});

	it('are not read any more once stopped during a read', async () => {
		const late = Promise.withResolvers<undefined>();
		const { users } = usersOf(saltRoad(), () => late.promise);
		const read = users.read();

		users.stop();
		late.resolve(undefined);
		await read;

		expect(users.listed).toBeUndefined();
	});

	it('wait for nothing once stopped, and start over with nothing typed', async () => {
		const late = Promise.withResolvers<undefined>();
		const { users, asked, names, type } = usersOf(saltRoad(), async (what) => {
			if (what === 'meilin') await late.promise;
		});
		await users.read();
		await type('meilin');
		users.stop();
		late.resolve(undefined);
		await vi.advanceTimersByTimeAsync(0);
		expect([users.typed, names()]).toEqual(['', ['Sanne Vos', 'Zoë']]);

		users.typed = 'sanne';
		users.stop();
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		expect(asked).toEqual([LIST, 'meilin']);
	});
});
