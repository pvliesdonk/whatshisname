// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the screens of a campaign share. It stands above them, in the layout of their routes
// (src/routes/[[campaign]]/+layout.svelte), so that it outlasts each of them.

import { createContext } from 'svelte';
import type { Api } from '#lib/api/client.ts';
import type { CampaignReader } from '#lib/campaign.svelte.ts';
import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';

/** What the screens share: the same ones for as long as that layout is there. */
export interface CampaignScreens {
	/** The server, for what is asked outside a campaign. */
	readonly api: Api;
	/** Reads the campaign that is open, which can turn out to be another one. */
	readonly reader: CampaignReader;
	/** What each user typed and has not saved, in each campaign, also in an earlier page. */
	readonly kept: KeptCampaigns;
}

/** The layout sets it, and the route of each screen takes it. */
export const [campaignScreens, setCampaignScreens] = createContext<CampaignScreens>();
