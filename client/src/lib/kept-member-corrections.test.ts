// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a member's name, as it is saved and as it is kept. What holds for every
// correction is in correction.test.ts and kept-corrections.test.ts, and for every kept text in
// kept-texts.test.ts; here is that a member's goes the same way, to the member and by their name.

import { afterEach, describe, expect, it } from 'vitest';
import { namesIn } from '../../tests/support/adding-members.ts';
import {
	POSITIONS,
	logInAsJoost,
	rename,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchMember } from '../../tests/support/problems.ts';
import { createApi } from './api/client.ts';
import { KeptMemberCorrections } from './kept-texts.svelte.ts';
import { KeptTyped } from './kept-typed.ts';
import type { UnsavedMemberCorrection } from './member-correction.svelte.ts';

const KEY = 'whatshisname.salt-road.rename.user-zoe.joost';
const place = { user: 'user-zoe', member: 'joost', title: 'Joost' };
const start = { position: POSITIONS.members, name: 'Joost' };

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = () => new KeptMemberCorrections(() => sessionStorage, 'salt-road');
/** What Zoë finds as she opens Joost's name in a page. */
function open(page = loaded()): UnsavedMemberCorrection {
	const correction = page.of(place);
	correction.begin(start);
	return correction;
}
/** Types a name for Joost, and gives the correction. */
function typeName(name: string): UnsavedMemberCorrection {
	const correction = open();
	correction.name = name;
	return correction;
}

/** What saves a correction on a server, with each that was sent there; the answers to the first few are lost. */
function asking(server: (request: Request) => Promise<Response>, lost = 0) {
	const sent: unknown[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method === 'GET') return server(request);
			sent.push(await request.clone().json());
			const answer = await server(request);
			if (sent.length <= lost) throw new TypeError('connection lost');
			return answer;
		}
	});
	const save = (correction: UnsavedMemberCorrection) => correction.save(api, 'salt-road', 'joost');
	return { sent, save };
}
const to = (notebook: Notebook, lost?: number) => asking(serving(notebook), lost);

afterEach(() => {
	sessionStorage.clear();
});

describe("the correction of a member's name", { tags: ['small'] }, () => {
	it('sends the name as it was typed, gives the member, and leaves nothing', async () => {
		const { sent, save } = to(saltRoad());
		const correction = typeName('Joost H. ');

		const saved = await save(correction);

		expect(sent).toEqual([{ based_on: POSITIONS.members, name: 'Joost H. ' }]);
		expect(saved?.data).toMatchObject({ id: 'joost', name: 'Joost H. ' });
		expect([correction.isBlank, correction.name]).toEqual([true, 'Joost H. ']);
		expect(sessionStorage).toHaveLength(0);
	});

	it('sends nothing for blanks, which are kept until the name is taken back', async () => {
		const { sent, save } = to(saltRoad());
		const correction = typeName(' ');

		expect(await save(correction)).toBeUndefined();

		expect([sent, correction.isComplete]).toEqual([[], false]);
		expect(open().name).toBe(' ');
		correction.name = 'Joost';
		expect(sessionStorage).toHaveLength(0);
	});

	it('gives a page loaded later the name, for that member and that user alone', () => {
		typeName('Joost H.');

		const later = loaded();
		later.refresh('user-zoe');

		expect(open(later).name).toBe('Joost H.');
		expect(later.waitingOf('user-zoe')).toMatchObject([place]);
		expect(later.of({ ...place, member: 'zoe' }).isBlank).toBe(true);
		expect(later.of({ ...place, user: 'user-joost' }).isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it('overwrites nobody, and saves the version that the user chooses, also after a reload', async () => {
		const notebook = saltRoad();
		rename(notebook, 'joost', 'Joost van D.');
		const { save } = to(notebook);

		await save(typeName('Joost H.'));

		expect(namesIn(notebook)).toEqual(['Joost van D.', 'Zoë']);
		const later = open();
		expect(later.choice).toEqual({
			theirs: { name: 'Joost van D.' },
			mine: { name: 'Joost H.' },
			besides: {}
		});
		later.choose('mine');
		await save(later);
		expect(namesIn(notebook)).toEqual(['Joost H.', 'Zoë']);
	});

	it('knows an earlier try for its own when that did arrive and something else was typed since', async () => {
		const notebook = saltRoad();
		const { save } = to(notebook, 1);
		await save(typeName('Joost H.'));
		expect(namesIn(notebook)).toEqual(['Joost H.', 'Zoë']);

		const later = open();
		expect([later.tried, later.retries]).toEqual([true, true]);
		later.name = 'Joost Hartman';
		await save(later);

		expect(namesIn(notebook)).toEqual(['Joost Hartman', 'Zoë']);
	});

	it('sends nothing as someone else', async () => {
		const notebook = saltRoad();
		logInAsJoost(notebook);
		const { sent, save } = to(notebook);
		const correction = typeName('Joost H.');

		await save(correction);

		expect(sent).toEqual([]);
		expect(correction.problem?.reason).toBe('another-user');
	});

	it('counts a try for a member who is not there as one that saved nothing', async () => {
		const { save } = asking((request) =>
			request.method === 'PATCH' ? Promise.resolve(noSuchMember()) : serving(saltRoad())(request)
		);
		const correction = typeName('Joost H.');

		await save(correction);

		expect(correction.problem?.reason).toBe('no-such-member');
		expect(correction.mayHaveArrived).toBe(false);
	});

	it.each([
		['one of its own shape', {}, 1],
		["another kind's fields", { words: { title: 'Joost H.' } }, 0],
		['no name to begin from', { start: { position: 'p' } }, 0]
	])('takes back only what has its own shape: %s', (_, part, count) => {
		const good = { title: 'Joost', words: { name: 'Joost H.' }, start, typedAt: 1 };
		sessionStorage.setItem(KEY, JSON.stringify({ ...good, ...part }));
		const page = loaded();

		page.refresh('user-zoe');

		expect(page.waitingOf('user-zoe')).toHaveLength(count);
		expect(sessionStorage).toHaveLength(count);
	});

	it('is no place where the campaign opens by itself', () => {
		typeName('Joost H.');
		const page = new KeptTyped(() => sessionStorage, 'salt-road');

		page.refresh('user-zoe');

		expect(page.lastOf('user-zoe')).toBeUndefined();
		expect(page.hasAnyOf('user-zoe')).toBe(true);
	});
});
