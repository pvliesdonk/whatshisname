// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A member that is typed and not saved yet, for as long as the page lasts. What the browser
// keeps of it is in kept-members.test.ts.

import { describe, expect, it } from 'vitest';
import {
	askingToAdd,
	linksIn,
	MEILIN,
	namesIn,
	SANNE,
	SANNEVOS,
	waitsIn
} from '../../tests/support/adding-members.ts';
import {
	link,
	logInAs,
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived
} from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { UnsavedMember, type ChosenUser } from './new-member.svelte.ts';

/** What someone typed as a name, with a username to wait for. */
function waiting(name: string, username: string): UnsavedMember {
	const member = typed(name);
	member.waitFor(username);
	return member;
}

/** What someone typed as a name, and the user they chose, if they did. */
function typed(name: string, user?: ChosenUser): UnsavedMember {
	const member = new UnsavedMember();
	member.name = name;
	if (user) member.user = user;
	return member;
}

describe('UnsavedMember', { tags: ['small'] }, () => {
	it('adds the name as it is typed, and leaves nothing of it', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(serving(notebook));
		const member = typed(' Noor ');

		const saved = await member.save(api, 'salt-road');

		expect(saved?.data.name).toBe(' Noor ');
		expect(sent).toMatchObject([{ name: ' Noor ' }]);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', ' Noor ']);
		expect([member.isBlank, member.tried, member.problem]).toEqual([true, false, undefined]);
	});

	it('adds a next one as another request, also of the same name', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(serving(notebook));
		const member = typed('Noor');
		await member.save(api, 'salt-road');

		member.name = 'Noor';
		await member.save(api, 'salt-road');

		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor', 'Noor']);
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it.each([
		['', true],
		[' \t', true],
		[' N', false]
	])('takes blanks for no name: "%s"', (name, isBlank) => {
		expect(typed(name).isBlank).toBe(isBlank);
	});

	it('says why it failed, keeps what was typed, and adds the member once when it is sent again', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
		const member = typed('Noor');

		expect(await member.save(api, 'salt-road')).toBeUndefined();
		expect(member.problem).toEqual({ ok: false, reason: 'unreachable' });
		expect([member.name, member.tried, member.retries]).toEqual(['Noor', true, true]);

		const saved = await member.save(api, 'salt-road');

		expect(saved?.data.name).toBe('Noor');
		expect(sent[1]).toEqual(sent[0]);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
	});

	it('gives the name that an earlier try added, and adds what is typed since as one more', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
		const member = typed('Noor');
		await member.save(api, 'salt-road');
		member.name = 'Nour';

		expect(await member.save(api, 'salt-road')).toBeUndefined();

		expect(member.problem?.reason).toBe('saved-before');
		expect([member.arrived, member.name]).toEqual(['Noor', 'Nour']);
		expect([member.tried, member.retries, member.mayHaveArrived]).toEqual([false, false, true]);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		await member.save(api, 'salt-road');
		const [first, refused, last] = sent.map(({ request_id }) => request_id);
		expect(refused).toBe(first);
		expect(last).not.toBe(first);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor', 'Nour']);
		expect(member.arrived).toBeUndefined();
	});

	it('sends another request after one that added something it may not know of', async () => {
		const { api, sent } = askingToAdd(() => Promise.resolve(savedBefore(null)));
		const member = typed('Noor');

		await member.save(api, 'salt-road');

		expect(member.problem?.reason).toBe('saved-elsewhere');
		expect([member.name, member.arrived, member.retries]).toEqual(['Noor', undefined, false]);
		await member.save(api, 'salt-road');
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it('is the same request once the campaign is in use again', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(serving(notebook));
		const member = typed('Noor');
		setArchived(notebook, true);

		await member.save(api, 'salt-road');

		expect(member.problem?.reason).toBe('campaign-archived');
		expect([member.name, member.retries]).toEqual(['Noor', true]);
		setArchived(notebook, false);
		await member.save(api, 'salt-road');
		expect(sent[1]).toEqual(sent[0]);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
	});

	it('sends one request while a save is under way', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(serving(notebook));
		const member = typed('Noor');

		const first = member.save(api, 'salt-road');
		expect([member.saving, member.retries]).toEqual([true, false]);
		expect(await member.save(api, 'salt-road')).toBeUndefined();
		await first;

		expect(member.saving).toBe(false);
		expect(sent).toHaveLength(1);
	});

	it('keeps what is typed while it is saved, as one more member', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAdd(serving(notebook));
		const member = typed('Noor');

		const saving = member.save(api, 'salt-road');
		await Promise.resolve();
		member.name = 'Nour';
		expect((await saving)?.data.name).toBe('Noor');

		expect([member.name, member.arrived, member.tried]).toEqual(['Nour', 'Noor', false]);
		await member.save(api, 'salt-road');
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor', 'Nour']);
	});

	it('says nothing any more of what arrived once the name is emptied', async () => {
		const { api } = askingToAdd(losingFirstAnswer(saltRoad()));
		const member = typed('Noor');
		await member.save(api, 'salt-road');
		member.name = 'Nour';
		await member.save(api, 'salt-road');

		member.name = '';

		expect([member.arrived, member.problem]).toEqual([undefined, undefined]);
	});

	describe('with a user', () => {
		it('adds the member with them, and leaves nothing of either', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(serving(notebook));
			const member = typed('Sanne', SANNE);

			const saved = await member.save(api, 'salt-road');

			expect(saved?.data.user_id).toBe('user-sanne');
			expect(sent).toMatchObject([{ name: 'Sanne', user_id: 'user-sanne' }]);
			expect([member.isBlank, member.user]).toEqual([true, undefined]);
		});

		it('sends no user once nobody is chosen again', async () => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = typed('Sanne', SANNE);

			member.user = undefined;
			await member.save(api, 'salt-road');

			expect(Object.keys(sent[0] ?? {}).toSorted()).toEqual(['name', 'request_id']);
		});

		it('is not blank without a name, and is not sent', async () => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = typed(' ', SANNE);

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect([member.isBlank, member.isReady, member.tried]).toEqual([false, false, false]);
			expect(sent).toEqual([]);
		});

		it('adds them once when it is sent again after a lost answer', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			const member = typed('Sanne', SANNE);
			await member.save(api, 'salt-road');
			expect([member.user?.id, member.retries]).toEqual(['user-sanne', true]);

			await member.save(api, 'salt-road');

			expect(sent[1]).toEqual(sent[0]);
			expect(linksIn(notebook).slice(2)).toEqual([['Sanne', 'user-sanne']]);
		});

		it('is another request with someone else, of which an earlier try may have arrived', async () => {
			const notebook = saltRoad();
			const { api } = askingToAdd(losingFirstAnswer(notebook));
			const member = typed('Sanne', SANNE);
			await member.save(api, 'salt-road');
			member.user = MEILIN;

			await member.save(api, 'salt-road');

			expect(member.problem?.reason).toBe('saved-before');
			expect([member.arrived, member.user.id]).toEqual(['Sanne', 'user-meilin']);
			await member.save(api, 'salt-road');
			expect(linksIn(notebook).slice(2)).toEqual([
				['Sanne', 'user-sanne'],
				['Sanne', 'user-meilin']
			]);
		});

		it('lets go of a user whom the member of an earlier try has', async () => {
			const notebook = saltRoad();
			const { api } = askingToAdd(losingFirstAnswer(notebook));
			const member = typed('Sanne', SANNE);
			await member.save(api, 'salt-road');
			member.name = 'Sanne V.';

			await member.save(api, 'salt-road');

			expect([member.arrived, member.name, member.user]).toEqual(['Sanne', 'Sanne V.', undefined]);
		});

		it('keeps the name when the user has a member, and adds that alone only once it is sent again', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', 'user-sanne');
			const { api, sent } = askingToAdd(serving(notebook));
			const member = typed('Sanne', SANNE);

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(member.problem).toMatchObject({
				reason: 'user-has-a-member',
				member: { name: 'Joost' },
				user: { name: 'Sanne Vos' }
			});
			expect([member.name, member.user]).toEqual(['Sanne', undefined]);
			expect([member.tried, member.retries]).toEqual([false, false]);
			expect(sent).toHaveLength(1);
			await member.save(api, 'salt-road');
			expect(sent[1]).toEqual({ request_id: sent[0]?.request_id, name: 'Sanne' });
			expect(linksIn(notebook).at(-1)).toEqual(['Sanne', null]);
		});

		it('adds nobody twice when a try without the user was lost before one with them is refused', async () => {
			const notebook = saltRoad();
			const server = serving(notebook);
			const late: Request[] = [];
			const { api } = askingToAdd((request) => {
				if (request.method !== 'POST' || late.length > 0) return server(request);
				late.push(request);
				return Promise.reject(new TypeError('connection lost'));
			});
			const member = typed('Noor');
			await member.save(api, 'salt-road');
			member.user = SANNE;
			link(notebook, 'joost', 'user-sanne');
			await member.save(api, 'salt-road');
			expect(member.problem?.reason).toBe('user-has-a-member');

			// The first one arrives only now.
			for (const request of late) await server(request);
			await member.save(api, 'salt-road');

			expect(namesIn(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		});

		it('says no more why a user was refused once someone else is chosen', async () => {
			const { api } = askingToAdd(serving(saltRoad()));
			const member = typed('Noor', { ...SANNE, id: 'user-gone' });
			await member.save(api, 'salt-road');
			expect(member.problem).toMatchObject({
				reason: 'no-such-user',
				user: { name: 'Sanne Vos' }
			});

			member.user = MEILIN;

			expect(member.problem).toBeUndefined();
		});

		it('still says why nothing arrived when someone else is chosen', async () => {
			const { api } = askingToAdd(losingFirstAnswer(saltRoad()));
			const member = typed('Sanne', SANNE);
			await member.save(api, 'salt-road');

			member.user = MEILIN;

			expect(member.problem?.reason).toBe('unreachable');
		});
	});

	describe('with a username to wait for', () => {
		it('adds the member who waits for it, without the spaces around it, and leaves nothing of either', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(serving(notebook));
			const member = waiting('Sanne', ' SanneVos ');
			expect([member.waitsFor, member.isUsernameSeen, member.isReady]).toEqual([
				'SanneVos',
				true,
				true
			]);

			const saved = await member.save(api, 'salt-road');

			expect(saved).toMatchObject({
				data: { user_id: null, waits_for: 'SanneVos' },
				waitedFor: 'SanneVos',
				wasThere: false
			});
			expect(sent).toEqual([
				{ request_id: expect.any(String) as string, name: 'Sanne', waits_for: 'SanneVos' }
			]);
			expect([member.isBlank, member.waitsFor]).toEqual([true, undefined]);
		});

		it('never has a user and a username', () => {
			const member = waiting('Sanne', 'sannevos');

			member.user = MEILIN;
			expect([member.user.id, member.waitsFor]).toEqual(['user-meilin', undefined]);
			member.waitFor('sannevos');
			expect([member.user, member.isUserKnown, member.waitsFor]).toEqual([
				undefined,
				false,
				'sannevos'
			]);
			member.user = undefined;

			expect([member.user, member.waitsFor]).toEqual([undefined, undefined]);
		});

		it('takes a blank username for none, and leaves what is there', () => {
			const member = waiting('Sanne', 'sannevos');

			member.waitFor(' ');

			expect(member.waitsFor).toBe('sannevos');
		});

		it('is not blank without a name, and is not sent', async () => {
			const { api, sent } = askingToAdd(serving(saltRoad()));
			const member = waiting(' ', 'sannevos');

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect([member.isBlank, member.isReady, member.tried]).toEqual([false, false, false]);
			expect(sent).toEqual([]);
		});

		it('gives a member who is linked, when somebody logged in with the username meanwhile', async () => {
			const notebook = saltRoad();
			logInAs(notebook, SANNEVOS);

			const saved = await waiting('Sanne', 'SanneVos').save(
				askingToAdd(serving(notebook)).api,
				'salt-road'
			);

			expect(saved).toMatchObject({
				data: { user_id: 'user-sannevos', waits_for: null },
				waitedFor: 'SanneVos',
				wasThere: false
			});
		});

		it('adds them once when it is sent again after a lost answer, and says that they were there', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			const member = waiting('Sanne', 'sannevos');
			await member.save(api, 'salt-road');
			expect([member.waitsFor, member.retries]).toEqual(['sannevos', true]);
			// They log in before the second try, which is still the same request.
			logInAs(notebook, SANNEVOS);

			const saved = await member.save(api, 'salt-road');

			expect(sent[1]).toEqual(sent[0]);
			expect(linksIn(notebook).slice(2)).toEqual([['Sanne', 'user-sannevos']]);
			expect(saved).toMatchObject({ waitedFor: 'sannevos', wasThere: true });
		});

		it('is another request with other capitals, and lets go of the username that the member of the first has', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			const member = waiting('Sanne', 'sannevos');
			await member.save(api, 'salt-road');
			member.waitFor('SanneVos');

			await member.save(api, 'salt-road');

			expect(sent[1]).toEqual({ ...sent[0], waits_for: 'SanneVos' });
			expect(member.problem?.reason).toBe('saved-before');
			expect([member.name, member.arrived, member.waitsFor]).toEqual(['Sanne', 'Sanne', undefined]);
			expect(waitsIn(notebook).slice(2)).toEqual([['Sanne', 'sannevos']]);
		});

		it('is the same request with other spaces around it', async () => {
			const notebook = saltRoad();
			const { api, sent } = askingToAdd(losingFirstAnswer(notebook));
			const member = waiting('Sanne', 'sannevos');
			await member.save(api, 'salt-road');
			member.waitFor(' sannevos ');

			await member.save(api, 'salt-road');

			expect(sent[1]).toEqual(sent[0]);
			expect(waitsIn(notebook).slice(2)).toEqual([['Sanne', 'sannevos']]);
		});

		it('is another request with another username, of which an earlier try may have arrived', async () => {
			const notebook = saltRoad();
			const { api } = askingToAdd(losingFirstAnswer(notebook));
			const member = waiting('Sanne', 'sanevos');
			await member.save(api, 'salt-road');
			member.waitFor('sannevos');

			await member.save(api, 'salt-road');

			expect([member.problem?.reason, member.arrived, member.waitsFor]).toEqual([
				'saved-before',
				'Sanne',
				'sannevos'
			]);
			expect(waitsIn(notebook).slice(2)).toEqual([['Sanne', 'sanevos']]);
		});

		it.each([
			['waits for it', false],
			['is linked to who has it', true]
		])(
			'lets go of the username when the name is typed on while a member is added who %s',
			async (_, hasUser) => {
				const notebook = saltRoad();
				if (hasUser) logInAs(notebook, SANNEVOS);
				const member = waiting('Sanne', 'sannevos');

				const saving = member.save(askingToAdd(serving(notebook)).api, 'salt-road');
				await Promise.resolve();
				member.name = 'Sanne V.';
				await saving;

				expect([member.arrived, member.name, member.waitsFor]).toEqual([
					'Sanne',
					'Sanne V.',
					undefined
				]);
			}
		);

		it('keeps the name when another member waits for the username, and adds that alone only once it is sent again', async () => {
			const notebook = saltRoad();
			link(notebook, 'joost', null, 'SANNEVOS');
			const { api, sent } = askingToAdd(serving(notebook));
			const member = waiting('Sanne', 'sannevos');

			expect(await member.save(api, 'salt-road')).toBeUndefined();

			expect(member.problem).toMatchObject({
				reason: 'username-waited-for',
				member: { name: 'Joost', waits_for: 'SANNEVOS' },
				waitsFor: 'sannevos'
			});
			expect([member.name, member.waitsFor]).toEqual(['Sanne', undefined]);
			expect([member.tried, member.retries]).toEqual([false, false]);
			expect(sent).toHaveLength(1);
			await member.save(api, 'salt-road');
			expect(sent[1]).toEqual({ request_id: sent[0]?.request_id, name: 'Sanne' });
		});

		it('keeps the name when whoever has the username by now has a member', async () => {
			const notebook = saltRoad();
			logInAs(notebook, SANNEVOS);
			link(notebook, 'joost', 'user-sannevos');
			const { api, sent } = askingToAdd(serving(notebook));
			const member = waiting('Sanne', 'sannevos');

			await member.save(api, 'salt-road');

			expect(member.problem).toMatchObject({
				reason: 'user-has-a-member',
				member: { name: 'Joost' },
				user: undefined,
				waitsFor: 'sannevos'
			});
			expect([member.name, member.waitsFor, member.retries]).toEqual(['Sanne', undefined, false]);
			expect(sent).toHaveLength(1);
		});

		it.each([
			[
				'someone is chosen',
				(member: UnsavedMember) => {
					member.user = MEILIN;
				}
			],
			[
				'there is another',
				(member: UnsavedMember) => {
					member.waitFor('noor');
				}
			]
		])('says no more why a username was refused once %s', async (_, change) => {
			const notebook = saltRoad();
			link(notebook, 'joost', null, 'sannevos');
			const member = waiting('Sanne', 'sannevos');
			await member.save(askingToAdd(serving(notebook)).api, 'salt-road');

			change(member);

			expect(member.problem).toBeUndefined();
		});
	});
});
