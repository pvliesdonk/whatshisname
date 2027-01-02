// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's roster and its setup in the layout, with their sheets, for the tests of what changes
// on them (page.ts has the rest). A test file that uses it puts `$app/navigation` and `$app/state`
// in place itself.

import { cleanup, render, screen, within } from '@testing-library/svelte';
import { expect, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { leaveForLowTide, saltRoad, serving, type Notebook } from './campaign.ts';
import { inSaltRoad, leaveForAddress, navigation, state, type Place } from './navigation.ts';
import Page from './PageInLayout.svelte';
import { answered, zoe } from './page.ts';

/** One of the Salt Road's screens in a page loaded now, on this server. Until `held` settles no change reaches that. */
function openScreen(part: 'roster' | 'setup', server: ReturnType<typeof serving>) {
	cleanup();
	const wait: { held?: Promise<undefined> } = {};
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method !== 'GET') await wait.held;
		return server(request);
	});
	state.page = { route: { id: `/[[campaign]]/${part}` }, params: inSaltRoad() };
	const props = {
		data: { version: answered, me: zoe },
		params: inSaltRoad(),
		isOnRoster: part === 'roster',
		isOnSetup: part === 'setup'
	};
	return { ...render(Page, { props }), wait };
}

/** The Salt Road's roster, as `openScreen` has it. */
export const openRoster = (notebook: Notebook, server = serving(notebook)) =>
	openScreen('roster', server);

/** The Salt Road's setup, as `openScreen` has it. */
export const openSetup = (notebook: Notebook, server = serving(notebook)) =>
	openScreen('setup', server);

/** Low Tide, which has the user as a member too. */
export function lowTide(): Notebook {
	const notebook = saltRoad();
	leaveForLowTide(notebook);
	return notebook;
}

/** Everything that the page says from now on, each time that anything on it changes. */
export function hearing(): () => string {
	const heard = [document.body.textContent];
	new MutationObserver(() => heard.push(document.body.textContent)).observe(document.body, {
		childList: true,
		characterData: true,
		subtree: true
	});
	return () => heard.join('\n');
}

/** The roster on this server, whose navigations go where they lead, for a user who leaves the campaign. */
export function openToLeave(notebook: Notebook, server = serving(notebook)) {
	const page = openRoster(notebook, server);
	const goTo = async (params: Place['params'], isOnRoster = false, type = 'popstate') => {
		leaveForAddress(params, type);
		await page.rerender({ params, isOnRoster });
	};
	navigation.goto.mockImplementation(async (...[to]: unknown[]) => {
		// SvelteKit's too changes the page only later.
		await Promise.resolve();
		const [, campaign] = String(to).split('/');
		await goTo(campaign ? { campaign } : {}, false, 'goto');
	});
	return { ...page, goTo };
}

export const noSheet = () => {
	expect(screen.queryByRole('dialog')).toBeNull();
};

/** The sheet with this name: its field for a name, a member's unless told otherwise, what it says, and its buttons. */
export function sheetNamed(name: string, field = m.member_name()) {
	const sheet = () => within(screen.getByRole('dialog', { name }));
	const says = async (why: string) => {
		const alert = await sheet().findByRole('alert');
		expect(alert.textContent.replace(/\s+/g, ' ').trim()).toBe(why);
	};
	return {
		sheet,
		nameField: () => sheet().getByRole<HTMLInputElement>('textbox', { name: field }),
		button: (action: string) => sheet().getByRole<HTMLButtonElement>('button', { name: action }),
		says
	};
}

const rows = () =>
	screen
		.getAllByRole('listitem', { hidden: true })
		.map((row) => row.textContent.replace(/·.*/s, '').trim());

/** Waits until the roster has these members. */
export const showsMembers = (...names: string[]) =>
	vi.waitFor(() => {
		expect(rows()).toEqual(names);
	});
