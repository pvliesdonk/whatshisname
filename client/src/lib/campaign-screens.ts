// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the screens of a campaign share. It stands above them, in the layout of their routes
// (src/routes/[[campaign]]/+layout.svelte), so that it outlasts each of them.

import { createContext } from 'svelte';
import type { Answer, Api, User, VersionInfo } from '#lib/api/client.ts';
import type { CampaignContent, CampaignReader, OpenCampaign } from '#lib/campaign.svelte.ts';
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

/** What the layout asked the server as the notebook opened, which SvelteKit gives to each route under it. */
export interface AskedAtOpening {
	/** Who is logged in. */
	readonly me: Promise<Answer<User>>;
	/** The server's version. */
	readonly version: Promise<Answer<VersionInfo>>;
}

/** What the route of a screen beside the campaign's page gives it (ScreenRoute.svelte). */
export interface ScreenProps {
	/** Reads the campaign. The same one for as long as the screen is there. */
	readonly reader: CampaignReader;
	/** What it read of this campaign. The same one for as long as the screen is there. */
	readonly campaign: OpenCampaign;
	/** The campaign as it was last read. */
	readonly content: CampaignContent;
	/** What each user typed and has not saved, on this screen and elsewhere. */
	readonly kept: KeptCampaigns;
	/** Called when Back is chosen. */
	readonly onback: () => void;
}

/** What such a screen knows and does for a sheet on it, which can ask for less than the whole campaign. */
export interface ScreenSheetPage<Content = CampaignContent> {
	/** The campaign as it was last read: always the same one, for the same user. */
	readonly content: Content;
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there. */
	readonly close: () => void;
}

/** The layout sets it, and the route of each screen takes it. */
export const [campaignScreens, setCampaignScreens] = createContext<CampaignScreens>();
