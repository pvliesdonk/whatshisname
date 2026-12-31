// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A connection to a server that loses answers, for tests of what a user goes on with after that.

import { createApi } from '#lib/api/client.ts';

/**
 * An API client of a server, and the body of each request that was to change something there.
 *
 * @param server - What answers, as `serving` does.
 * @param lost - How many of the first of those answers never arrive, though the server did what they say.
 */
export function losingAnswers(server: (request: Request) => Promise<Response>, lost = 0) {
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
	return { api, sent };
}
