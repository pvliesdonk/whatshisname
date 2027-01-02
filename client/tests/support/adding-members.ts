// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the tests of a member that is being added ask of a server, and what it has then.

import { createApi, type MemberToAdd } from '#lib/api/client.ts';
import type { Notebook } from './campaign.ts';

/** Two users who have no member in the Salt Road, as the server gives them. */
export const SANNE = {
	id: 'user-sanne',
	name: 'Sanne Vos',
	preferred_username: 'sanne',
	member: null
};
export const MEILIN = {
	id: 'user-meilin',
	name: 'Mei-Lin',
	preferred_username: 'meilin',
	member: null
};

/** Someone whose username nobody has until they log in for the first time (`logInAs`). */
export const SANNEVOS = { id: 'user-sannevos', name: 'Sanne Vos', preferred_username: 'sannevos' };

/** An API client of a server, and each member that the server was asked to add. */
export function askingToAdd(server: (request: Request) => Promise<Response>) {
	const sent: MemberToAdd[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method === 'POST') sent.push((await request.clone().json()) as MemberToAdd);
			return server(request);
		}
	});
	return { api, sent };
}

/** The names of a campaign's members with the user whom each is linked to, in the order in which they were added. */
export const linksIn = ({ members }: Notebook) =>
	members.map(({ name, user_id }) => [name, user_id]);

/** The names of a campaign's members with the username that each waits for, in the order in which they were added. */
export const waitsIn = ({ members }: Notebook) =>
	members.map(({ name, waits_for }) => [name, waits_for]);

/** The names of a campaign's members, in the order in which they were added. */
export const namesIn = ({ members }: Notebook) => members.map(({ name }) => name);
