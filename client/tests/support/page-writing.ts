// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The bar in the inn's panel on the main page, for the tests that write in it (page.ts has the rest).

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { serving, type Notebook } from './campaign.ts';
import { standInForDialogs } from './dialog.ts';
import { renderAt, setUp, tearDown } from './page.ts';

let takeAway: () => void;

/** A page with dialogs, while a new entry goes into session 2 without a question. */
export function setUpWriting(): void {
	setUp();
	takeAway = standInForDialogs();
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	duringSession2();
}

/** Takes away the page and what `setUpWriting` put in place. */
export function tearDownWriting(): void {
	cleanup();
	takeAway();
	vi.useRealTimers();
	tearDown();
}

/** A new entry goes into session 2 without a question. */
export const duringSession2 = () => vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));

/** The field of the bar, once it is there. */
export const field = () =>
	screen.findByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
/** Has the field hold this text. */
export const type = async (text: string) =>
	fireEvent.input(await field(), { target: { value: text } });
/** Chooses the button with this name. */
export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
/** Types a text and sends it. */
export const write = async (text: string) => {
	await type(text);
	await press(m.bar_send());
};
/** The journal in the panel. */
export const journal = () => within(screen.getByRole('region', { name: m.panel_journal() }));
/** What the panel says politely. */
export const state = () =>
	within(screen.getByRole('article')).getByRole('status').textContent.trim();
/** What the panel says at once. */
export const alert = () =>
	within(screen.getByRole('article')).getByRole('alert').textContent.replace(/\s+/g, ' ').trim();

/**
 * The page at the inn's address, of a server that holds `notebook`; `answer`
 * comes in place of the `server`'s to a text. Gives the texts the server is sent.
 */
export function open(
	notebook: Notebook,
	answer: () => Response | undefined | Promise<Response | undefined> = () => undefined,
	server = serving(notebook)
) {
	const sent: Record<string, unknown>[] = [];
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method === 'POST') {
			sent.push((await request.clone().json()) as Record<string, unknown>);
			const instead = await answer();
			if (instead) return instead;
		}
		return server(request);
	});
	return { ...renderAt('inn'), sent };
}
