// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Bringing an archived list back on a campaign's setup, in the layout: what the screen and the
// campaign's page have after it, where the focus goes, what is announced and what waits for it. What
// is said of each way that it can end: src/lib/archive-list.test.ts, and all that waits for what:
// src/lib/setup-lists.test.ts; taps, and what lies where, in a browser:
// client/e2e/setup-bringing-list-back.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { settled } from '../../../../tests/support/page.ts';
import { noSheet, openSetup } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const buttonOf = (name: string) =>
	screen.findByRole('button', { name: m.list_bring_back_name({ name }) });
const pencilOf = (name: string) => screen.findByRole('button', { name: m.list_edit({ name }) });
const inUse = () => screen.getByRole('list', { name: m.campaign_lists() });
const archived = () => screen.queryByRole('list', { name: m.campaign_lists_archived() });
const namesIn = (lists: HTMLElement | null) =>
	lists
		? within(lists)
				.getAllByRole('listitem')
				.map((row) => row.querySelector('p')?.textContent)
		: [];
/** Waits until the setup has these lists in use and these archived ones, in this order. */
const showsLists = (used: string[], put: string[]) =>
	vi.waitFor(() => {
		expect([namesIn(inUse()), namesIn(archived())]).toEqual([used, put]);
	});
const waits = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true';
/** What a screen reader is told, in all of the screen. */
const told = () =>
	[...screen.getByRole('main').querySelectorAll('[aria-live], [role="status"], [role="alert"]')]
		.map(({ textContent }) => textContent.trim())
		.filter(Boolean);
const saysOnly = (words: string) =>
	vi.waitFor(() => {
		expect(told()).toEqual([words]);
	});
const done = m.list_brought_back({ name: 'Rumours' });

/** A server that leaves each try until `release`, which fails once that was called with false, and the reads of the lists after it until `read`. */
function holding(notebook: Notebook) {
	const answered = Promise.withResolvers<boolean>();
	const reads = Promise.withResolvers<undefined>();
	let isTried = false;
	const server = serving(notebook);
	return {
		release: answered.resolve,
		read: () => {
			reads.resolve(undefined);
		},
		server: async (request: Request) => {
			if (!/\/lists(\/|$)/.test(request.url)) return server(request);
			if (request.method === 'GET') {
				if (isTried) await reads.promise;
				return server(request);
			}
			isTried = true;
			return (await answered.promise) ? server(request) : new Response(null, { status: 503 });
		}
	};
}

describe('bringing a list back on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the list last among those in use, says so once, and gives its pencil the focus', async () => {
		openSetup(saltRoad());

		await fireEvent.click(await buttonOf('Rumours'));

		await showsLists(['Quests', 'Places', 'Rumours'], []);
		await saysOnly(done);
		await vi.waitFor(async () => {
			expect(document.activeElement).toBe(await pencilOf('Rumours'));
		});
	});

	it('leaves the focus where the user put it meanwhile', async () => {
		const notebook = saltRoad();
		const { release, read, server } = holding(notebook);
		openSetup(notebook, server);
		const button = await buttonOf('Rumours');
		button.focus();
		await fireEvent.click(button);
		const pencil = await pencilOf('Quests');
		pencil.focus();

		release(true);
		read();

		await showsLists(['Quests', 'Places', 'Rumours'], []);
		await settled();
		expect(document.activeElement).toBe(pencil);
	});

	it('has a list on the main screen again, last, without loading the page again', async () => {
		const { rerender } = openSetup(saltRoad());
		await fireEvent.click(await buttonOf('Rumours'));
		await showsLists(['Quests', 'Places', 'Rumours'], []);

		await rerender({ isOnSetup: false });

		await vi.waitFor(() => {
			const tabs = screen.getAllByRole<HTMLInputElement>('radio');
			expect(tabs.map((tab) => tab.labels?.[0]?.textContent.trim())).toEqual([
				'Quests',
				'Places',
				'Rumours'
			]);
		});
	});

	it('has the campaign’s page read what became of one that ended after the user left', async () => {
		const notebook = saltRoad();
		const { release, read, server } = holding(notebook);
		const { rerender } = openSetup(notebook, server);
		await fireEvent.click(await buttonOf('Rumours'));
		await rerender({ isOnSetup: false });
		await screen.findByRole('radio', { name: 'Quests' });
		await settled();

		release(true);
		read();

		expect(await screen.findByRole('radio', { name: 'Rumours' })).toBeTruthy();
	});

	it('has the other buttons wait until it is answered, and its own row stay until the read after it', async () => {
		const notebook = saltRoad();
		const { release, read, server } = holding(notebook);
		openSetup(notebook, server);
		const button = await buttonOf('Rumours');
		await fireEvent.click(button);
		const others = [
			await pencilOf('Places'),
			await screen.findByRole('button', { name: m.list_move_up({ name: 'Places' }) }),
			await screen.findByRole('button', { name: m.list_add() }),
			await screen.findByRole('button', { name: m.campaign_archive() })
		];
		for (const other of others) {
			expect(waits(other)).toBe(true);
			await fireEvent.click(other);
			noSheet();
		}
		expect(waits(button)).toBe(true);

		release(true);

		await vi.waitFor(() => {
			expect(screen.getByText(done)).toBeTruthy();
		});
		expect([...others, button].map(waits)).toEqual([false, false, false, false, false]);
		expect(namesIn(archived())).toEqual(['Rumours']);
		read();
		await showsLists(['Quests', 'Places', 'Rumours'], []);
	});

	it('says in its row why it was not done, and to a screen reader once, and can be tried again', async () => {
		const notebook = saltRoad();
		const { release, read, server } = holding(notebook);
		openSetup(notebook, server);
		await fireEvent.click(await buttonOf('Rumours'));
		const why = m.server_error({ status: 503 });

		release(false);
		read();

		const row = within(await screen.findByRole('list', { name: m.campaign_lists_archived() }));
		expect(await row.findByText(why)).toBeTruthy();
		await saysOnly(why);
		await settled();
		expect(waits(await buttonOf('Rumours'))).toBe(false);
		await showsLists(['Quests', 'Places'], ['Rumours']);
	});

	it('leaves no words of it once the user goes on', async () => {
		openSetup(saltRoad());
		await fireEvent.click(await buttonOf('Rumours'));
		await showsLists(['Quests', 'Places', 'Rumours'], []);
		await saysOnly(done);

		await fireEvent.click(await pencilOf('Quests'));

		expect(screen.queryByText(done)).toBeNull();
	});

	it('is not offered in an archived campaign, also one that was archived before the try', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		const button = await buttonOf('Rumours');
		setArchived(notebook, true);

		await fireEvent.click(button);

		await screen.findByText(m.campaign_archived());
		expect(
			screen.queryByRole('button', { name: m.list_bring_back_name({ name: 'Rumours' }) })
		).toBeNull();
		await showsLists(['Quests', 'Places'], ['Rumours']);
	});
});
