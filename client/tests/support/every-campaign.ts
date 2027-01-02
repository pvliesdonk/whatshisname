// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The screen with every campaign of the notebook, and with one of them, in the layout of its route in
// jsdom, for its tests. Each file puts SvelteKit's router in place itself (navigation.ts).

import { cleanup, render } from '@testing-library/svelte';
import { vi } from 'vitest';
import type { CampaignForAdmin } from '#lib/api/client.ts';
import { saltRoad, serving } from './campaign.ts';
import { arrive, leaveForAddress, navigation, state, type Place } from './navigation.ts';
import { answered, zoe } from './page.ts';
import Page from './PageInLayout.svelte';

/** The route of the campaign's page. */
export const PAGE = '/[[campaign]]/[[entity]]';
/** The route of every campaign, and of one of them. */
export const CAMPAIGNS = '/[[campaign]]/campaigns/[[shown]]';
/** The route of a campaign's setup, to go to from there. */
export const SETUP = '/[[campaign]]/setup';
/** The read of every campaign, as `openAt` keeps it. */
export const ALL = 'GET /api/admin/campaigns';

/** A campaign that the admin is not part of. */
export const other = (name: string, more: Partial<CampaignForAdmin> = {}): CampaignForAdmin => ({
	id: name,
	name,
	archived: false,
	members: 5,
	linked_members: 3,
	...more
});

/** The Salt Road for an admin who is part of it. */
export function forAdmin(...others: CampaignForAdmin[]) {
	const notebook = saltRoad();
	notebook.user = { ...notebook.user, is_admin: true, notebook_has_admin: true };
	notebook.othersCampaigns = others;
	return notebook;
}

/**
 * The notebook loaded at an address, that of every campaign unless told otherwise. `instead` gives
 * the answer to a request, by its method and path or by itself, in the server's place; `asked` has all of them.
 * `goto` leads to one campaign of them all, and anywhere else nowhere: the tests of Back look at what it was asked.
 */
export function openAt(
	notebook = forAdmin(),
	params: Place['params'] = {},
	route = CAMPAIGNS,
	instead: (
		name: string,
		request: Request
	) => Response | Promise<Response | undefined> | undefined = () => undefined
) {
	cleanup();
	const asked: string[] = [];
	const server = serving(notebook);
	vi.stubGlobal('fetch', async (request: Request) => {
		const name = `${request.method} ${new URL(request.url).pathname}`;
		asked.push(name);
		return (await instead(name, request)) ?? server(request);
	});
	state.page = { route: { id: route }, params };
	const props = { data: { version: answered, me: zoe }, params };
	const page = render(Page, { props: { ...props, isOnCampaigns: route === CAMPAIGNS } });
	/** Goes to another address, as SvelteKit does. */
	const stepTo = async (
		to: { params: Place['params']; route: string },
		by: { type: string; delta?: number } = { type: 'link' }
	) => {
		const from = state.page;
		leaveForAddress(to.params, by.type);
		state.page = { route: { id: to.route }, params: to.params };
		await page.rerender({
			params: to.params,
			isOnCampaigns: to.route === CAMPAIGNS,
			isOnSetup: to.route === SETUP
		});
		arrive({ from, ...by });
	};
	navigation.goto.mockImplementation(async (...[to]: unknown[]) => {
		const [, campaigns, shown] = String(to).split('/');
		// SvelteKit's too changes the page only later.
		await Promise.resolve();
		if (campaigns === 'campaigns' && shown)
			await stepTo({ params: { shown }, route: CAMPAIGNS }, { type: 'goto' });
	});
	const timesAsked = (name: string) => asked.filter((each) => each === name).length;
	return { asked, container: page.container, notebook, stepTo, timesAsked };
}
