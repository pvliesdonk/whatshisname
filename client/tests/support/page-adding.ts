// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that adds an entity on the main page, for the tests that type in it (page.ts has the rest).

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { expect, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { serving, type Notebook } from './campaign.ts';
import { standInForDialogs } from './dialog.ts';
import { answered, renderAt, renderWith, setUp, tearDown } from './page.ts';

let takeAway: () => void;

/** A page with dialogs. */
export function setUpAdding(): void {
	setUp();
	takeAway = standInForDialogs();
}

/** Takes away the page and what `setUpAdding` put in place. */
export function tearDownAdding(): void {
	cleanup();
	takeAway();
	tearDown();
}

/** The field for the title. */
export const title = () => screen.getByRole('textbox', { name: m.sheet_title() });
/** The choice of the list. */
export const list = () => screen.getByRole('combobox', { name: m.sheet_list() });
/** Chooses the button with this name. */
export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
/** The sheet while it adds an entity, or null while it does not. */
export const sheet = () => screen.queryByRole('dialog', { name: m.sheet_heading() });
/** Opens the sheet, once ＋ is there. */
export const tapPlus = async () =>
	fireEvent.click(await screen.findByRole('button', { name: m.add_entity() }));

/** The page, with the sheet open and the Old Mill typed in it. */
export async function typeOldMill(): Promise<void> {
	renderWith(answered);
	await tapPlus();
	await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
}

/** The words of each entity the sheet offers to write on. */
export const matches = () =>
	within(screen.getByRole('dialog'))
		.queryAllByRole('listitem')
		.map((row) => row.textContent);

/** The page, at its lists or an entity's address, with the sheet open on 'cup', once it shows the inn, which matches. */
export async function typeCup(entity?: string) {
	const page = entity === undefined ? renderWith(answered) : renderAt(entity);
	await tapPlus();
	await fireEvent.input(title(), { target: { value: 'cup' } });
	await vi.waitFor(() => {
		expect(matches()).toEqual([expect.stringContaining('The Bitter Cup')]);
	});
	return page;
}

/** A server that holds `notebook`, of which nothing but the login can be read any more once `isDown` says so. */
export const goingDown = (notebook: Notebook, isDown: () => boolean) =>
	serving(notebook, (path, { method }) =>
		method === 'GET' && !path.endsWith('/me') && isDown()
			? new Response(null, { status: 503 })
			: undefined
	);
