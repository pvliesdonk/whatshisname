// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A move of an entity to another list, against a server that refuses as the real one does.

import { describe, expect, it } from 'vitest';
import { correct, saltRoad, serving, type Notebook } from '../../tests/support/campaign.ts';
import { noSuchEntity, notLoggedIn } from '../../tests/support/problems.ts';
import { createApi } from './api/client.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import { EntityMove, type EntityPlace } from './move.svelte.ts';

const read = (name: string) => ({ campaign: { name } }) as CampaignContent;

/** The inn of `saltRoad` as the page read it, in a page that can read it again. */
function innInPlaces() {
	const page: { shows: EntityPlace } = {
		shows: { list: 'places', position: 'position-3', content: read('first') }
	};
	const inn = { id: 'inn', title: 'The Bitter Cup' };
	return { page, move: new EntityMove('user-zoe', inn, () => page.shows) };
}

/** A server with this notebook, to whose moves `answer` comes first. Gives what is sent. */
function serverWith(notebook: Notebook, answer: () => Response | undefined = () => undefined) {
	const sent: unknown[] = [];
	const server = serving(notebook, (_, request) =>
		request.method === 'PATCH' ? answer() : undefined
	);
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method === 'PATCH') sent.push(await request.clone().json());
			return server(request);
		}
	});
	return { sent, to: (move: EntityMove, list: string) => move.to(api, 'salt-road', list) };
}

const listOfInn = ({ entities }: Notebook) => entities.find(({ id }) => id === 'inn')?.list_id;

describe('a move of an entity to another list', { tags: ['small'] }, () => {
	it('sends the list alone, based on what the user saw, and gives the entity in it', async () => {
		const notebook = saltRoad();
		const { sent, to } = serverWith(notebook);
		const { move } = innInPlaces();

		const answer = await to(move, 'quests');

		expect(sent).toEqual([{ based_on: 'position-3', list_id: 'quests' }]);
		expect(answer?.data).toMatchObject({ id: 'inn', list_id: 'quests' });
		expect([move.movedTo, move.saving, move.problem, move.met]).toEqual([
			'quests',
			false,
			undefined,
			false
		]);
		expect(listOfInn(notebook)).toBe('quests');
	});

	it('does nothing while another try is under way', async () => {
		const { sent, to } = serverWith(saltRoad());
		const { move } = innInPlaces();
		const first = to(move, 'quests');
		expect(move.saving).toBe(true);

		expect(await to(move, 'rumours')).toBeUndefined();

		await first;
		expect(sent).toHaveLength(1);
	});

	it('knows where someone else moved it meanwhile, and goes on from there when tried again', async () => {
		const notebook = saltRoad();
		const { sent, to } = serverWith(notebook);
		const { move } = innInPlaces();
		correct(notebook, 'inn', { list_id: 'rumours' });

		expect(await to(move, 'quests')).toBeUndefined();

		expect([move.met, move.place.list, move.isIn('rumours')]).toEqual([true, 'rumours', true]);
		expect(move.movedTo).toBeUndefined();
		// Nothing was read since.
		expect(await to(move, 'quests')).toBeDefined();
		expect(sent[1]).toEqual({ based_on: 'position-12-after-1', list_id: 'quests' });
		expect(move.met).toBe(false);
	});

	it('goes by what the page shows once that was read after the refusal', async () => {
		const notebook = saltRoad();
		const { sent, to } = serverWith(notebook);
		const { page, move } = innInPlaces();
		correct(notebook, 'inn', { list_id: 'rumours' });
		await to(move, 'quests');
		correct(notebook, 'inn', { list_id: 'quests' });

		page.shows = { list: 'quests', position: 'position-3-after-2', content: read('second') };

		expect([move.met, move.isIn('quests'), move.isIn('rumours')]).toEqual([true, true, false]);
		await to(move, 'places');
		expect(sent[1]).toEqual({ based_on: 'position-3-after-2', list_id: 'places' });
	});

	it.each([
		['an ended login', notLoggedIn, 'login-ended'],
		['an entity that is gone', noSuchEntity, 'no-such-entity'],
		['another failure', () => new Response(null, { status: 503 }), 'status']
	])('says that it failed for %s, and tries again', async (_, refuse, reason) => {
		let refuses = true;
		const { to } = serverWith(saltRoad(), () => (refuses ? refuse() : undefined));
		const { move } = innInPlaces();

		expect(await to(move, 'quests')).toBeUndefined();

		expect(move.problem?.reason).toBe(reason);
		// The try may have arrived, so the list it seems to be in moves it back.
		expect(move.isIn('places')).toBe(false);
		refuses = false;
		expect(await to(move, 'quests')).toBeDefined();
		expect(move.problem).toBeUndefined();
	});

	it('sends nothing once someone else is logged in', async () => {
		const notebook = saltRoad();
		const { sent, to } = serverWith(notebook);
		const { move } = innInPlaces();
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};

		await to(move, 'quests');

		expect(move.problem?.reason).toBe('another-user');
		expect(sent).toEqual([]);
	});
});
