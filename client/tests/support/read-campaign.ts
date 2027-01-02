// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign as the main page has it once it was read, without the page, for the small tests of
// the modules that go by it.

import { createApi } from '#lib/api/client.ts';
import { CampaignReader } from '#lib/campaign.svelte.ts';
import { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
import { LastCampaign } from '#lib/last-campaign.ts';
import { ShownCampaign } from '#lib/shown-campaign.svelte.ts';
import { refused } from './storage.ts';

/**
 * Reads the campaign of a server, the Salt Road unless its user is not part of that, and gives
 * what the page makes of it. An archived one too, since the address names it.
 *
 * What the user answers about a session is kept in `sessionStorage`, which Node and jsdom each
 * have in memory; the page has localStorage. A test that is asked about a session clears it.
 *
 * @param fetch - The server, as `serving` gives it.
 */
export async function readCampaign(fetch: (request: Request) => Promise<Response>) {
	const api = createApi({ baseUrl: 'http://api.test', fetch });
	const reader = new CampaignReader(
		api,
		() => ({ campaign: 'salt-road' }),
		new LastCampaign(refused)
	);
	await reader.read();
	const shown = new ShownCampaign(() => reader.open.content);
	const sessions = new CampaignSessions(
		{
			get content() {
				return reader.open.content;
			},
			read: () => reader.read()
		},
		() => ({ shows: true, isGone: false, loginEnded: false }),
		() => sessionStorage
	);
	return { api, reader, shown, sessions };
}
