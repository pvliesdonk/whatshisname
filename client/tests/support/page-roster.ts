// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign's roster in the layout, with its sheets, for the tests of what changes on it (page.ts
// has the rest). A test file that uses it puts `$app/navigation` and `$app/state` in place itself.

import { cleanup, render, screen, within } from '@testing-library/svelte';
import { expect, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { serving, type Notebook } from './campaign.ts';
import { inSaltRoad, state } from './navigation.ts';
import Page from './PageInLayout.svelte';
import { answered, zoe } from './page.ts';

/** The Salt Road's roster in a page loaded now, on this server. Until `held` settles no change reaches that. */
export function openRoster(notebook: Notebook, server = serving(notebook)) {
	cleanup();
	const wait: { held?: Promise<undefined> } = {};
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method !== 'GET') await wait.held;
		return server(request);
	});
	state.page = { route: { id: '/[[campaign]]/roster' }, params: inSaltRoad() };
	const props = { data: { version: answered, me: zoe }, params: inSaltRoad(), isOnRoster: true };
	return { ...render(Page, { props }), wait };
}

export const noSheet = () => {
	expect(screen.queryByRole('dialog')).toBeNull();
};

/** The sheet with this name: its field, what it says, and its buttons. */
export function sheetNamed(name: string) {
	const sheet = () => within(screen.getByRole('dialog', { name }));
	const says = async (why: string) => {
		const alert = await sheet().findByRole('alert');
		expect(alert.textContent.replace(/\s+/g, ' ').trim()).toBe(why);
	};
	return {
		sheet,
		nameField: () => sheet().getByRole<HTMLInputElement>('textbox', { name: m.member_name() }),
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
