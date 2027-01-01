// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The roster's screen, and Campaign setup, as their sheets know them, without the screen, for the
// small tests of what those sheets hold and do.

import { vi } from 'vitest';
import { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
import { LastDone } from '#lib/last-done.svelte.ts';
import { readCampaign } from './read-campaign.ts';

/**
 * What a sheet over the Salt Road's roster or its setup gets from a page loaded now, on this server:
 * the API, what the browser keeps, what was done last, and the page itself, which only counts what it
 * is asked. `readAgain` has the page read the campaign once more.
 */
export async function rosterPage(
	server: (request: Request) => Promise<Response>,
	storage: () => Storage
) {
	const { api, reader } = await readCampaign(server);
	const { content } = reader.open;
	if (!content) throw new Error('the campaign was not read');
	const page = { content, read: vi.fn<() => void>(), close: vi.fn<() => void>() };
	const lastDone = new LastDone(() => page.content);
	const kept = new KeptCampaigns(storage, () => Promise.resolve(undefined));
	const readAgain = async () => {
		await reader.read();
		if (reader.open.content) page.content = reader.open.content;
	};
	return { api, kept, lastDone, page, readAgain };
}
