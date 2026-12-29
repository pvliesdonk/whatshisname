// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionMovedOn } from '../../tests/support/problems.ts';
import { createApi, type Session, type SessionToStart } from './api/client.ts';
import { SessionStart } from './session-start.svelte.ts';

const third: Session = {
	id: 'third',
	number: 3,
	date: '2026-12-23',
	title: null,
	asks_from: '2026-12-24T15:30:00.000Z'
};
const fourth: Session = { ...third, id: 'fourth', number: 4, date: '2026-12-31' };

/** An API whose server gives these answers in turn, and what each start held. */
function answeringInTurn(...answers: (() => Response | Promise<Response>)[]) {
	const sent: SessionToStart[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			sent.push((await request.json()) as SessionToStart);
			const answer = answers[sent.length - 1];
			if (!answer) throw new Error('one request more than the test expects');
			return answer();
		}
	});
	return { api, sent };
}

const lost = () => Promise.reject(new TypeError('connection lost'));
const busy = () =>
	Response.json(
		{ type: 'about:blank', title: 'Service Unavailable', status: 503 },
		{ status: 503 }
	);
const started = () => Response.json({ position: 'p', data: fourth }, { status: 201 });
const wasThere = () => Response.json({ position: 'p', data: fourth });

describe('the start of a session', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		// Local time, a minute before the date changes.
		vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("sends what it follows and the phone's own date, and gives the session it started", async () => {
		const { api, sent } = answeringInTurn(started);
		const start = new SessionStart('third', 4);

		expect(await start.send(api, 'salt-road')).toEqual({ latest: fourth });

		expect(sent).toEqual([{ follows: 'third', date: '2026-12-31' }]);
		expect([start.saving, start.problem, start.settled]).toEqual([false, undefined, false]);
	});

	it.each([
		['no answer', lost, { reason: 'unreachable' }],
		['a 503', busy, { reason: 'status', status: 503 }]
	])('sends the very same start again after %s, also past midnight', async (_, answer, problem) => {
		const { api, sent } = answeringInTurn(answer, started);
		const start = new SessionStart(null, 1);

		expect(await start.send(api, 'salt-road')).toBeUndefined();
		expect(start.problem).toMatchObject(problem);
		expect(start.settled).toBe(false);
		vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
		await start.send(api, 'salt-road');

		expect(sent).toEqual([
			{ follows: null, date: '2026-12-31' },
			{ follows: null, date: '2026-12-31' }
		]);
		expect(start.problem).toBeUndefined();
	});

	it('is settled by a session that was there already, and keeps which', async () => {
		const { api } = answeringInTurn(wasThere);
		const start = new SessionStart('third', 4);

		expect(await start.send(api, 'salt-road')).toEqual({ latest: fourth });

		expect(start.found).toEqual(fourth);
		expect(start.settled).toBe(true);
	});

	it.each([
		['the latest session', fourth, { latest: fourth }],
		['that there is none', null, { latest: undefined }]
	])('is settled by a refusal, and gives %s', async (_, latest, told) => {
		const { api } = answeringInTurn(() => sessionMovedOn(latest));
		const start = new SessionStart('second', 3);

		expect(await start.send(api, 'salt-road')).toEqual(told);

		expect(start.found).toBeUndefined();
		expect(start.settled).toBe(true);
	});

	it('is sent once when it is confirmed twice at a time', async () => {
		const answer = Promise.withResolvers<Response>();
		const { api, sent } = answeringInTurn(() => answer.promise);
		const start = new SessionStart('third', 4);

		const first = start.send(api, 'salt-road');
		expect(start.saving).toBe(true);
		expect(await start.send(api, 'salt-road')).toBeUndefined();
		answer.resolve(started());

		expect(await first).toEqual({ latest: fourth });
		expect(sent).toHaveLength(1);
	});
});
