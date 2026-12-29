// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the page reads and shows, at which address, and where focus goes. Each part of the page has a
// file of its own beside this one, page-<part>.svelte.test.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { saltRoad, serving, type Notebook } from '../../../tests/support/campaign.ts';
import { arrive, leaveFor, navigation, state } from '../../../tests/support/navigation.ts';
import {
	answered,
	countingReads,
	failingAtWill,
	renameInn,
	renderAt,
	renderWith,
	returnToThePage,
	setUp,
	tearDown,
	withJournal
} from '../../../tests/support/page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

describe('the page', { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUp();
		vi.stubGlobal('fetch', serving(saltRoad()));
	});
	afterEach(tearDown);

	it("is headed by the notebook's name until the campaign is read, and then by the campaign's", async () => {
		renderWith(answered);

		const heading = screen.getByRole('heading', { level: 1 });
		expect(heading.textContent).toBe('Whatshisname');
		await vi.waitFor(() => {
			expect(heading.textContent).toBe('The Salt Road');
		});
	});

	it("opens on the campaign's first list, with its lists in use as tabs", async () => {
		renderWith(answered);

		const tabs = await screen.findAllByRole('radio');
		expect(tabs.map((tab) => tab.getAttribute('value'))).toEqual(['quests', 'places']);
		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		const quests = within(screen.getByRole('list', { name: 'Quests' }));
		expect(quests.getAllByRole('listitem').map((row) => row.textContent.trim())).toEqual([
			'Find the ferryman'
		]);
	});

	it("links each row to its entity's address", async () => {
		renderWith(answered);

		const row = await screen.findByRole('link', { name: 'Find the ferryman' });
		expect(row.getAttribute('href')).toBe('#/ferryman');
	});

	it("shows the entity its address names in a panel: its list's name, title and summary", async () => {
		renderAt('inn');

		const panel = within(await screen.findByRole('article', { name: 'The Bitter Cup' }));
		expect(panel.getByText('Places')).toBeTruthy();
		expect(panel.getByText('The only inn.')).toBeTruthy();
		// Its row is marked, in the list that came into view with it.
		expect(document.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('#/inn');
	});

	it('tells a user without a member that they are not in the roster, with their subject', async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderWith(answered);

		const line = within(await screen.findByRole('complementary', { name: m.not_in_roster() }));
		expect(line.getByText('subject-z')).toBeTruthy();
		// In place of ＋, which would add nothing.
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
	});

	it('says it beside an open panel too, out of the main screen a phone hides', async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderAt('inn');

		await screen.findByRole('article');
		const line = screen.getByRole('complementary', { name: m.not_in_roster() });
		expect(line.closest('[inert]')).toBeNull();
	});

	it('says nothing of the roster to a member', async () => {
		renderWith(answered);

		await screen.findByText('Find the ferryman');
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	// What cannot be read, the user or the members, makes no difference here: campaign.test.ts has each.
	it('does not call a user missing from the roster while the members are being read, or when that fails', async () => {
		const members = '/api/campaigns/salt-road/members';
		const held = Promise.withResolvers<undefined>();
		const server = serving({ ...saltRoad(), members: [] }, (path) =>
			path === members ? new Response(null, { status: 503 }) : undefined
		);
		const reached = vi.fn();
		vi.stubGlobal('fetch', async (request: Request) => {
			if (new URL(request.url).pathname === members) {
				reached();
				await held.promise;
			}
			return server(request);
		});
		renderWith(answered);

		await vi.waitFor(() => {
			expect(reached).toHaveBeenCalled();
		});
		expect(screen.queryByText(m.not_in_roster())).toBeNull();

		held.resolve(undefined);
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	it('goes on saying it when the campaign cannot be read again, with what was last read', async () => {
		const server = failingAtWill({ ...saltRoad(), members: [] });
		renderWith(answered);
		await screen.findByText('subject-z');
		server.down = true;

		returnToThePage();

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByText('Find the ferryman')).toBeTruthy();
		expect(screen.getByText('subject-z')).toBeTruthy();
	});

	it('stops saying it once a read finds the user added, and gives the focus of Copy to the lists', async () => {
		const notebook = saltRoad();
		const { members } = notebook;
		notebook.members = [];
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		(await screen.findByRole('button', { name: m.not_in_roster_copy_label() })).focus();
		notebook.members = members;

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByText(m.not_in_roster())).toBeNull();
		});
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it.each([
		['ends on its own', false],
		['is ended by logging out', true]
	])("takes the user's subject off the screen when the login %s", async (_, loggedOut) => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderWith(answered);
		await screen.findByText('subject-z');

		login.ended = true;
		login.loggedOut = loggedOut;
		flushSync();

		expect(screen.queryByText('subject-z')).toBeNull();
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	it('tells a user who is part of no campaign whom to ask, in place of the lists', async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), campaigns: [] }));
		renderWith(answered);

		const main = within(screen.getByRole('main'));
		const told = within(await main.findByRole('region', { name: m.in_no_campaign() }));
		expect(told.getByText('subject-z')).toBeTruthy();
		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(m.app_title());
		expect(screen.getByRole('button', { name: m.menu() })).toBeTruthy();
		for (const absent of [m.campaign_reading(), m.not_in_roster()])
			expect(screen.queryByText(absent)).toBeNull();
		expect(screen.queryByRole('radio')).toBeNull();
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
	});

	it("tells them the same at an entity's address, and nothing of that entity", async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), campaigns: [] }));
		renderAt('inn');

		await screen.findByRole('region', { name: m.in_no_campaign() });
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.queryByRole('article')).toBeNull();
	});

	it('goes on telling them when that cannot be read again, and says so with Try again', async () => {
		const server = failingAtWill({ ...saltRoad(), campaigns: [] });
		renderWith(answered);
		await screen.findByText('subject-z');
		server.down = true;

		returnToThePage();

		const failed = await screen.findByRole('alert');
		expect(failed.textContent).toBe(`${m.campaign_not_read()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByText('subject-z')).toBeTruthy();
		server.down = false;

		await fireEvent.click(screen.getByRole('button', { name: m.campaign_try_again() }));
		// Until the answer comes, which says that the button did something.
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByRole('alert')).toBeNull();
		expect(screen.getByText('subject-z')).toBeTruthy();

		await vi.waitFor(() => {
			expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		});
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
		expect(screen.getByText('subject-z')).toBeTruthy();
	});

	it('opens the campaign once a read finds the user in one, and gives the focus of Copy to the lists', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		notebook.campaigns = [];
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		(await screen.findByRole('button', { name: m.not_in_roster_copy_label() })).focus();
		notebook.campaigns = campaigns;

		returnToThePage();

		await screen.findByText('Find the ferryman');
		expect(screen.queryByText(m.in_no_campaign())).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('takes the campaign off the screen once a read finds the user in none, and gives the focus to the page', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		(await screen.findByRole('link', { name: 'Find the ferryman' })).focus();
		notebook.campaigns = [];

		returnToThePage();

		await screen.findByRole('region', { name: m.in_no_campaign() });
		expect(screen.queryByText('Find the ferryman')).toBeNull();
		expect(screen.queryByText('The Salt Road')).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it.each([
		['ends on its own', false],
		['is ended by logging out', true]
	])(
		'takes the subject of a user in no campaign off too when the login %s',
		async (_, loggedOut) => {
			vi.stubGlobal('fetch', serving({ ...saltRoad(), campaigns: [] }));
			renderWith(answered);
			await screen.findByText('subject-z');

			login.ended = true;
			login.loggedOut = loggedOut;
			flushSync();

			expect(screen.queryByText('subject-z')).toBeNull();
			expect(screen.queryByText(m.in_no_campaign())).toBeNull();
		}
	);

	it('offers nothing in the panel that it cannot do yet, nor Edit and writing to a user without a member', async () => {
		vi.stubGlobal('fetch', serving({ ...withJournal(), members: [] }));
		renderAt('inn');

		const panel = within(await screen.findByRole('article'));
		await panel.findByText('Closed for the flood.');
		expect(panel.getAllByRole('button').map((each) => each.getAttribute('aria-label'))).toEqual([
			m.panel_back({ list: 'Places' })
		]);
		expect(panel.queryByRole('textbox')).toBeNull();
	});

	it("goes from the panel's Back to the campaign's lists", async () => {
		renderAt('inn');

		await fireEvent.click(
			await screen.findByRole('button', { name: m.panel_back({ list: 'Places' }) })
		);

		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/', { replace: true });
	});

	it('gives focus back to the row of the panel it leaves', async () => {
		renderWith(answered);
		const row = await screen.findByRole('link', { name: 'Find the ferryman' });

		arrive({ from: { ...state.page, params: { entity: 'ferryman' } }, type: 'popstate' });

		expect(document.activeElement).toBe(row);
	});

	it.each([
		['no entity', 'nobody'],
		['an entity in an archived list', 'well']
	])('says so over the lists when its address names %s', async (_, entity) => {
		renderAt(entity);

		expect(await screen.findByText(m.entity_not_there())).toBeTruthy();
		expect(screen.getByRole('link', { name: 'Find the ferryman' })).toBeTruthy();
		expect(screen.queryByRole('article')).toBeNull();
	});

	it('says it is reading the campaign until the server answers, and not that an entity is not there', () => {
		vi.stubGlobal('fetch', () => new Promise(() => undefined));
		renderAt('inn');

		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	// Each reason has its words where the menu says why there is no version.
	it('says the campaign could not be read, and why, and not that an entity is not there', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new TypeError('refused')));
		renderAt('inn');

		const alert = await screen.findByRole('alert');
		expect(alert.textContent).toContain(`${m.campaign_not_read()} ${m.server_unreachable()}`);
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
	});

	it('reads the campaign again when asked to try again, and puts focus where it then shows', async () => {
		let down = true;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		renderWith(answered);
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		down = false;
		again.focus();

		await fireEvent.click(again);

		expect(await screen.findByText('Find the ferryman')).toBeTruthy();
		expect(screen.queryByRole('alert')).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('keeps Try again and its focus while it reads and when that fails too, which it says anew', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new TypeError('refused')));
		renderWith(answered);
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		const firstAlert = screen.getByRole('alert');
		again.focus();

		await fireEvent.click(again);

		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByRole('alert')).toBeNull();
		expect(document.activeElement).toBe(again);
		// A new alert, not the old one: that is what a screen reader announces.
		expect(await screen.findByRole('alert')).not.toBe(firstAlert);
		expect(document.activeElement).toBe(again);
	});

	it('shows what others wrote when the user returns to the page', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		const panel = await screen.findByRole('article', { name: 'The Bitter Cup' });
		renameInn(notebook, 'The Sweet Cup');

		returnToThePage();

		// In the same panel, which keeps its focus.
		expect(await screen.findByRole('article', { name: 'The Sweet Cup' })).toBe(panel);
		expect(document.activeElement).toBe(panel);
	});

	it('reads the campaign once as it opens, and again when an entity is opened', async () => {
		const reads = countingReads(saltRoad());
		const { rerender } = renderAt('inn');
		arrive({ from: null, type: 'enter' });
		await screen.findByRole('article');
		expect(reads()).toBe(1);

		leaveFor();
		await rerender({ params: {} });
		arrive({ from: { ...state.page, params: { entity: 'inn' } }, type: 'popstate', delta: -1 });
		expect(reads()).toBe(1);

		leaveFor('ferryman');
		await rerender({ params: { entity: 'ferryman' } });
		arrive({ from: state.page, type: 'link' });
		expect(reads()).toBe(2);
	});

	it('reads nothing once the login has ended', async () => {
		const reads = countingReads(saltRoad());
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		login.ended = true;
		flushSync();

		returnToThePage();
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		arrive({ from: state.page, type: 'link' });

		expect(reads()).toBe(1);
		// What was read before still opens.
		expect(screen.getByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
	});

	it('says what may be missing when it cannot be read again, over what it goes on showing', async () => {
		const server = failingAtWill();
		renderWith(answered);
		await screen.findByText('Find the ferryman');
		server.down = true;

		returnToThePage();

		const said = await screen.findByText(
			`${m.campaign_behind()} ${m.server_error({ status: 503 })}`
		);
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(screen.getByText('Find the ferryman')).toBeTruthy();
		expect(screen.queryByText(m.campaign_not_read())).toBeNull();
	});

	it('takes that away once a read succeeds, and gives the open panel the focus of Try again', async () => {
		const server = failingAtWill();
		renderAt('inn');
		const panel = await screen.findByRole('article');
		server.down = true;
		returnToThePage();
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		server.down = false;
		again.focus();

		await fireEvent.click(again);

		// Both stay while it reads.
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(document.activeElement).toBe(again);
		await vi.waitFor(() => {
			expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		});
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(panel);
		});
	});

	it.each([
		['its entity', (notebook: Notebook) => (notebook.entities = [])],
		[
			"its entity's list",
			(notebook: Notebook) =>
				(notebook.lists = notebook.lists.filter((list) => list.id !== 'places'))
		]
	])(
		'closes the panel when %s is gone, says so, and moves its focus to the lists',
		async (_, take) => {
			const notebook = saltRoad();
			vi.stubGlobal('fetch', serving(notebook));
			renderAt('inn');
			(await screen.findByRole('button', { name: m.panel_back({ list: 'Places' }) })).focus();
			take(notebook);

			returnToThePage();

			expect(await screen.findByText(m.entity_not_there())).toBeTruthy();
			expect(screen.queryByRole('article')).toBeNull();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
		}
	);

	it('leaves focus alone when a read takes away nothing that had it', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		await screen.findByText('Find the ferryman');
		expect(document.activeElement).toBe(document.body);
		notebook.entities = [];

		returnToThePage();

		expect(await screen.findByText(m.list_empty({ list: 'Quests' }))).toBeTruthy();
		expect(document.activeElement).toBe(document.body);
	});

	it('takes the campaign off the screen once someone has logged out', async () => {
		renderWith(answered);
		await screen.findByText('Find the ferryman');

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByText('Find the ferryman')).toBeNull();
		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(m.app_title());
	});

	it('takes the panel off the screen once someone has logged out, and does not call it missing', async () => {
		renderAt('inn');
		await screen.findByRole('article');

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByText('The Bitter Cup')).toBeNull();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
	});

	it('keeps the campaign on the screen when the login ends on its own', async () => {
		renderWith(answered);
		await screen.findByText('Find the ferryman');

		login.ended = true;
		flushSync();

		expect(screen.getByText('Find the ferryman')).toBeTruthy();
	});
});
