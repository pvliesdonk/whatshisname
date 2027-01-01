// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { noSuchCampaign, notLoggedIn } from '../../tests/support/problems.ts';
import { AnyRoster } from './any-roster.svelte.ts';
import { createApi, SAVE_TIMEOUT, type Member } from './api/client.ts';

const bram: Member = {
	id: 'bram',
	name: 'Bram',
	user_id: null,
	waits_for: null,
	archived: false
};
const before = { position: 'position-1', data: [bram] };
const after = { position: 'position-2', data: [{ ...bram, name: 'Mei' }] };

const down = () => new Response(null, { status: 503 });

/**
 * The roster of Ember Coast, from a server that gives these answers one after the other, each once
 * `give` lets it. `told` has what was known each time that the server gave it to the user no more.
 */
function readingInTurn(...answers: (() => Response)[]) {
	const turns = answers.map((answer) => ({ answer, held: Promise.withResolvers<undefined>() }));
	const told: unknown[] = [];
	const asked: string[] = [];
	const fetch = async ({ url }: Request) => {
		const turn = turns[asked.length];
		asked.push(new URL(url).pathname);
		if (!turn) throw new Error('the server was asked more than the test expects');
		await turn.held.promise;
		return turn.answer();
	};
	const roster: AnyRoster = new AnyRoster(
		createApi({ baseUrl: 'http://api.test', fetch }),
		'ember-coast',
		() => told.push([roster.members, roster.reading])
	);
	const give = (turn: number) => turns[turn]?.held.resolve(undefined);
	/** Reads, with the answer there at once. */
	const readNow = () => {
		give(asked.length);
		return roster.read();
	};
	return { asked, give, readNow, roster, told };
}

describe('AnyRoster', { tags: ['small'] }, () => {
	it('has the members of its campaign, and is reading until then', async () => {
		const { asked, give, roster } = readingInTurn(() => Response.json(before));
		expect([roster.members, roster.reading]).toEqual([undefined, false]);

		const reading = roster.read();
		expect(roster.reading).toBe(true);
		give(0);
		await reading;

		expect([roster.members, roster.reading, roster.failure]).toEqual([before, false, undefined]);
		expect(asked).toEqual(['/api/campaigns/ember-coast/members']);
	});

	it.each([
		['the server is down', down, { reason: 'status', status: 503 }],
		['the login ended', notLoggedIn, { reason: 'login-ended' }]
	])('keeps what it read when %s, and says why', async (_, response, failure) => {
		const { readNow, roster, told } = readingInTurn(() => Response.json(before), response);
		await readNow();

		await readNow();

		expect(roster.members).toEqual(before);
		expect(roster.failure).toMatchObject(failure);
		expect(roster.reading).toBe(false);
		expect(told).toEqual([]);
	});

	it('waits no longer than a save may take', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout');

		await readingInTurn(() => Response.json(before)).readNow();

		expect(timeout).toHaveBeenCalledExactlyOnceWith(SAVE_TIMEOUT);
		timeout.mockRestore();
	});

	it('says why the last read failed until the next one ended', async () => {
		const { give, readNow, roster } = readingInTurn(down, () => Response.json(after));
		await readNow();

		const reading = roster.read();
		expect(roster.failure).toMatchObject({ reason: 'status' });
		give(1);
		await reading;

		expect([roster.members, roster.failure]).toEqual([after, undefined]);
	});

	it('lets go of what it read once the server gives it to the user no more, and only then tells', async () => {
		const { readNow, roster, told } = readingInTurn(() => Response.json(before), noSuchCampaign);
		await readNow();

		await readNow();

		expect(roster.members).toBeUndefined();
		expect(told).toEqual([[undefined, false]]);
	});

	it.each([
		['what it gave', () => Response.json(before)],
		['that it failed', down],
		['that there was no such campaign', noSuchCampaign]
	])('passes over %s when a read answers after one asked for later', async (_, late) => {
		const { give, roster, told } = readingInTurn(late, () => Response.json(after));
		const first = roster.read();
		const second = roster.read();

		give(1);
		await second;
		give(0);
		await first;

		expect([roster.members, roster.failure, roster.reading]).toEqual([after, undefined, false]);
		expect(told).toEqual([]);
	});
});
