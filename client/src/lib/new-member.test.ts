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
	SANNE
} from '../../tests/support/adding-members.ts';
import {
	link,
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived
} from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { UnsavedMember, type ChosenUser } from './new-member.svelte.ts';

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
});
