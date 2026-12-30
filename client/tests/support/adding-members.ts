// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the tests of a member that is being added ask of a server, and what it has then.

import { createApi, type MemberToAdd } from '#lib/api/client.ts';
import type { Notebook } from './campaign.ts';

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

/** The names of a campaign's members, in the order in which they were added. */
export const namesIn = ({ members }: Notebook) => members.map(({ name }) => name);
