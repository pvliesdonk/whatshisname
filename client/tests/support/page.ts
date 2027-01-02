// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The main page (src/routes/[[campaign]]/[[entity]]/+page.svelte, with src/lib/CampaignPage.svelte in it, in
// the layout of its route) in jsdom, for its tests: the set-up and the clean-up of each, how to come to
// it, and what more than one of their files does there. Each file puts SvelteKit's router in place itself
// (navigation.ts).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { expect, vi } from 'vitest';
import type { Answer, User, VersionInfo } from '#lib/api/client.ts';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { afterTwoSessions, entry, saltRoad, serving, type Notebook } from './campaign.ts';
import { mediaQueries } from './media.ts';
import {
	inSaltRoad,
	leaveForAddress,
	navigation,
	resetNavigation,
	type Place
} from './navigation.ts';
import Page from './PageInLayout.svelte';
import { FakeResizeObserver } from './resize.ts';

export const zoe = Promise.resolve<Answer<User>>({
	ok: true,
	value: {
		id: '0193e0a0-0000-7000-8000-000000000001',
		name: 'Zoë',
		subject: 'subject-z',
		preferred_username: 'zoe',
		is_admin: false,
		notebook_has_admin: false
	}
});

/** The page with these answers to who is logged in and to the server's version, at an address: the Salt Road's lists unless told otherwise. */
export function renderWith(
	version: Promise<Answer<VersionInfo>>,
	me: Promise<Answer<User>> = zoe,
	params: Place['params'] = inSaltRoad()
) {
	// The page reads only its own data; the rest of PageProps is SvelteKit's.
	return render(Page, { props: { data: { version, me }, params } });
}

/** The page at the address of an entity of the Salt Road, #/salt-road/<its id>. */
export function renderAt(entity: string) {
	return renderWith(answered, zoe, inSaltRoad(entity));
}

/** The server's version, once it has answered. */
export const answered = Promise.resolve<Answer<VersionInfo>>({
	ok: true,
	value: { name: 'Whatshisname', version: '1.2.3' }
});

/** The page loaded afresh at an address, whose own navigations go where they lead, or to `instead`. */
export function openAt(params: Place['params'], instead?: Place['params']) {
	cleanup();
	const page = renderWith(answered, undefined, params);
	navigation.goto.mockImplementation(async (...[to]: unknown[]) => {
		// SvelteKit's too changes the page only later.
		await Promise.resolve();
		const [, campaign = '', entity] = String(to).split('/');
		const next = instead ?? { campaign, ...(entity !== undefined && { entity }) };
		leaveForAddress(next, 'goto');
		await page.rerender({ params: next });
	});
	return page;
}

/** The same at an address in the Salt Road: that of an entity, or its lists'. */
export function loadAt(entity?: string, instead?: string) {
	return openAt(inSaltRoad(entity), instead === undefined ? undefined : inSaltRoad(instead));
}

/** Gives the page what it needs of the browser and jsdom has not got, and an API's address. */
export function setUp(): void {
	resetNavigation('/[[campaign]]/[[entity]]');
	// m3-svelte's tabs move their indicator with element.animate, which jsdom has not got.
	Element.prototype.animate = vi.fn();
	// Nor does it scroll, or have media queries: the window is a phone's.
	Element.prototype.scrollTo = vi.fn();
	vi.stubGlobal('matchMedia', mediaQueries());
	// Nor does it tell of an element's size.
	vi.stubGlobal('ResizeObserver', FakeResizeObserver);
	vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
}

/** Takes the page off the screen, and all that `setUp` and the test put in place away. */
export function tearDown(): void {
	// First, so that no page left on the screen follows what is taken away below.
	cleanup();
	// @ts-expect-error -- jsdom's Element has no animate of its own; the stub goes with the test.
	delete Element.prototype.animate;
	// @ts-expect-error -- nor a scrollTo that scrolls; the stub goes with the test.
	delete Element.prototype.scrollTo;
	login.ended = false;
	login.loggedOut = false;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	// What a page keeps outlasts it, as the answer about the session does.
	localStorage.clear();
}

/** The keys of what the browser keeps, but for which campaign was open last, which every page keeps that read one. */
export const keptKeys = () =>
	Object.keys(localStorage).filter((key) => !key.startsWith('whatshisname.last-campaign.'));

/** What an alert says of a text that is not saved, and that the browser keeps. */
export const notSaved = (why: string) => `${m.sheet_not_saved()} ${why} ${m.text_kept()}`;

/** The sheet with what an earlier try saved and what was typed since, once it is there to choose in. */
export const bothTexts = async () =>
	within(await screen.findByRole('dialog', { name: m.both_heading() }));
/** That sheet, or null while it is not there. */
export const noChoice = () => screen.queryByRole('dialog', { name: m.both_heading() });
/** The version that is saved, as the sheet shows it. */
export const savedVersion = async (label: string) =>
	(await bothTexts()).getByRole('group', { name: label }).textContent;
/** What Esc, or a tap beside that sheet, comes down to. */
export const closeChoice = async () => {
	await bothTexts();
	screen.getByRole<HTMLDialogElement>('dialog', { name: m.both_heading() }).close();
	await vi.waitFor(() => {
		expect(noChoice()).toBeNull();
	});
};

/**
 * Chooses Edit in the open panel, and there what to change, by what its button is called: the title
 * and the summary unless told otherwise. Waits for the sheet, which has the same name.
 */
export async function chooseToChange(name: string = m.correct_heading()) {
	await fireEvent.click(await screen.findByRole('button', { name: m.panel_edit() }));
	await fireEvent.click(await screen.findByRole('button', { name }));
	return screen.findByRole<HTMLDialogElement>('dialog', { name });
}

/** Lets everything run that waits for nothing but its turn, as a read whose answers are there. */
export const settled = () => new Promise((resolve) => setTimeout(resolve));

/** The browser shows the page again, as when a phone comes back to it. */
export function returnToThePage(): void {
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
	document.dispatchEvent(new Event('visibilitychange'));
}

/** The campaign with a journal of two entries at the inn; the ferryman has none. */
export function withJournal(): Notebook {
	return {
		...afterTwoSessions(),
		journals: {
			inn: [
				{ ...entry(1, 'Closed for the flood.'), session_id: 'first' },
				{ ...entry(2, 'Open again.', ['Zoë', null]), session_id: 'second' }
			]
		}
	};
}

/** Another user gives the inn another title. */
export function renameInn(notebook: Notebook, title: string): void {
	notebook.entities = notebook.entities.map((entity) =>
		entity.id === 'inn' ? { ...entity, title } : entity
	);
}

/** Serve the campaign, and tell how many times it was read. */
export function countingReads(notebook: Notebook): () => number {
	let reads = 0;
	vi.stubGlobal(
		'fetch',
		serving(notebook, (path) => {
			if (path === '/api/campaigns') reads += 1;
			return undefined;
		})
	);
	return () => reads;
}

/** Serve a campaign, except while the server is down. */
export function failingAtWill(notebook = saltRoad()): { down: boolean } {
	const server = { down: false };
	vi.stubGlobal(
		'fetch',
		serving(notebook, () => (server.down ? new Response(null, { status: 503 }) : undefined))
	);
	return server;
}
