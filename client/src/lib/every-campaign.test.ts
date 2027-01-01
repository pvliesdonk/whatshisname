// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { notAnAdmin, notLoggedIn } from '../../tests/support/problems.ts';
import { createApi, type CampaignForAdmin } from './api/client.ts';
import { EveryCampaign } from './every-campaign.svelte.ts';

const saltRoad: CampaignForAdmin = {
	id: 'salt-road',
	name: 'The Salt Road',
	archived: false,
	members: 2,
	linked_members: 1
};
const before = { position: 'position-1', data: [saltRoad] };
const after = { position: 'position-2', data: [{ ...saltRoad, name: 'Ember Coast' }] };

const down = () => new Response(null, { status: 503 });

/**
 * Every campaign, from a server that gives these answers one after the other, each once `give` lets
 * it. `told` has what was known each time that the user turned out to be no admin.
 */
function readingInTurn(...answers: (() => Response)[]) {
	const turns = answers.map((answer) => ({ answer, held: Promise.withResolvers<undefined>() }));
	const told: unknown[] = [];
	let asked = 0;
	const fetch = async () => {
		const turn = turns[asked];
		asked += 1;
		if (!turn) throw new Error('the server was asked more than the test expects');
		await turn.held.promise;
		return turn.answer();
	};
	const every: EveryCampaign = new EveryCampaign(
		createApi({ baseUrl: 'http://api.test', fetch }),
		() => told.push([every.campaigns, every.reading])
	);
	const give = (turn: number) => turns[turn]?.held.resolve(undefined);
	/** Reads, with the answer there at once. */
	const readNow = () => {
		give(asked);
		return every.read();
	};
	return { every, give, readNow, told };
}

describe('EveryCampaign', { tags: ['small'] }, () => {
	it('has what the server gives, with its position, and is reading until then', async () => {
		const { every, give } = readingInTurn(() => Response.json(before));
		expect([every.campaigns, every.reading]).toEqual([undefined, false]);

		const reading = every.read();
		expect(every.reading).toBe(true);
		give(0);
		await reading;

		expect([every.campaigns, every.reading, every.failure]).toEqual([before, false, undefined]);
	});

	it.each([
		['the server is down', down, { reason: 'status', status: 503 }],
		['the login ended', notLoggedIn, { reason: 'login-ended' }]
	])('keeps what it read when %s, and says why', async (_, response, failure) => {
		const { every, readNow, told } = readingInTurn(() => Response.json(before), response);
		await readNow();

		await readNow();

		expect(every.campaigns).toEqual(before);
		expect(every.failure).toMatchObject(failure);
		expect(every.reading).toBe(false);
		expect(told).toEqual([]);
	});

	it('says why the last read failed until the next one ended', async () => {
		const { every, give, readNow } = readingInTurn(down, () => Response.json(after));
		await readNow();

		const reading = every.read();
		expect(every.failure).toMatchObject({ reason: 'status' });
		give(1);
		await reading;

		expect([every.campaigns, every.failure]).toEqual([after, undefined]);
	});

	it('lets go of what it read once the user is no admin, and only then tells', async () => {
		const { every, readNow, told } = readingInTurn(() => Response.json(before), notAnAdmin);
		await readNow();

		await readNow();

		expect(every.campaigns).toBeUndefined();
		expect(every.failure).toMatchObject({ reason: 'not-an-admin' });
		expect(told).toEqual([[undefined, false]]);
	});

	it.each([
		['what it gave', () => Response.json(before)],
		['that it failed', down],
		['that the user was no admin', notAnAdmin]
	])('passes over %s when a read answers after one asked for later', async (_, late) => {
		const { every, give, told } = readingInTurn(late, () => Response.json(after));
		const first = every.read();
		const second = every.read();

		give(1);
		await second;
		give(0);
		await first;

		expect([every.campaigns, every.failure, every.reading]).toEqual([after, undefined, false]);
		expect(told).toEqual([]);
	});

	it('gives nothing back to a user who is no admin by an earlier read that answers later', async () => {
		const { every, give, told } = readingInTurn(() => Response.json(before), notAnAdmin);
		const asAdmin = every.read();
		const asAnother = every.read();

		give(1);
		await asAnother;
		give(0);
		await asAdmin;

		expect(every.campaigns).toBeUndefined();
		expect(told).toHaveLength(1);
	});

	it('goes on reading while the read asked for last is under way', async () => {
		const { every, give } = readingInTurn(
			() => Response.json(before),
			() => Response.json(after)
		);
		const first = every.read();
		const second = every.read();

		give(0);
		await first;
		expect([every.campaigns, every.reading]).toEqual([undefined, true]);
		give(1);
		await second;

		expect([every.campaigns, every.reading]).toEqual([after, false]);
	});

	it('has a campaign archived as the server said, apart from the position of the read, until it is read again', async () => {
		const other = { ...saltRoad, id: 'ember-coast' };
		const { every, readNow } = readingInTurn(
			() => Response.json({ ...before, data: [saltRoad, other] }),
			down,
			() => Response.json(after)
		);
		await readNow();

		every.showArchived('salt-road', { archived: true, position: 'position-5' });
		await readNow();

		expect(every.campaigns).toEqual({
			position: 'position-1',
			data: [{ ...saltRoad, archived: true, archivedPosition: 'position-5' }, other]
		});
		await readNow();
		expect(every.campaigns).toEqual(after);
	});

	it('shows nothing of a campaign before any was read', () => {
		const { every } = readingInTurn();

		every.showArchived('salt-road', { archived: true });

		expect(every.campaigns).toBeUndefined();
	});
});
