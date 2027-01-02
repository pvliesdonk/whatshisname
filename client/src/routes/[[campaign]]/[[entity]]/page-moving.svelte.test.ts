// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Moving an entity to another list.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { correct, entry, serving, type Notebook } from '../../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../../tests/support/dialog.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import {
	renameInn,
	renderAt,
	returnToThePage,
	setUp,
	tearDown,
	withJournal
} from '../../../../tests/support/page.ts';
import { notLoggedIn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('moving an entity to another list on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		tearDown();
	});

	const cup = { title: 'The Bitter Cup' };
	const heading = { name: m.move_heading() };
	const listsSheet = () => screen.findByRole<HTMLDialogElement>('dialog', heading);
	const noListsSheet = () =>
		vi.waitFor(() => {
			expect(screen.queryByRole('dialog', heading)).toBeNull();
		});
	/** Chooses it under More, whose menu jsdom cannot open. */
	const chooseMove = async () =>
		fireEvent.click(await screen.findByRole('button', { ...heading, hidden: true }));
	const tapList = async (name: RegExp) =>
		fireEvent.click(within(await listsSheet()).getByRole('button', { name }));
	const refusal = async () =>
		(await within(await listsSheet()).findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
	const saidIn = (panel: HTMLElement) =>
		panel.querySelector('header [aria-live]')?.textContent.trim();
	const openPanel = () => screen.findByRole('article', { name: cup.title });

	/** The page at the inn's address, of a server that holds `notebook`, except where `answer` answers. Gives the body of each move. */
	function openInn(
		notebook: Notebook,
		answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
			undefined
	) {
		const sent: Record<string, unknown>[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'PATCH')
				sent.push((await request.clone().json()) as Record<string, unknown>);
			return (await answer(request)) ?? server(request);
		});
		return { ...renderAt('inn'), sent };
	}
	const moves = (answer: () => Response | Promise<Response> | undefined) => (request: Request) =>
		request.method === 'PATCH' ? answer() : undefined;
	/** An answer to a move that comes when the test says so. */
	function later() {
		const { promise, resolve } = Promise.withResolvers<undefined>();
		return {
			hold: async (request: Request) => {
				if (request.method === 'PATCH') await promise;
				return undefined;
			},
			arrive: () => {
				resolve(undefined);
			}
		};
	}

	it('offers the lists in use, says which one the entity is in, and moves it with one tap, also when nothing can be read after it', async () => {
		let isMoved = false;
		const { sent } = openInn(withJournal(), ({ method, url }) => {
			if (method === 'PATCH') isMoved = true;
			else if (isMoved && url.endsWith('/campaigns')) return new Response(null, { status: 503 });
			return undefined;
		});
		await chooseMove();
		const offered = within(within(await listsSheet()).getByRole('list')).getAllByRole('button');
		expect(offered.map((each) => each.textContent.replace(/\s+/g, ' ').trim())).toEqual([
			'Quests',
			`Places ${m.move_in_now()}`
		]);
		expect(offered.map((each) => each.getAttribute('aria-current'))).toEqual([null, 'true']);

		await tapList(/Quests/);

		await noListsSheet();
		expect(sent).toEqual([{ based_on: 'position-3', list_id: 'quests' }]);
		const panel = await openPanel();
		expect(saidIn(panel)).toBe(m.move_done({ list: 'Quests' }));
		expect(within(panel).getByText('Quests')).toBeTruthy();
		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		// First of the list it is in now.
		const quests = screen.getByRole('list', { name: 'Quests', hidden: true });
		expect(within(quests).getAllByRole('link', { hidden: true })[0]?.textContent).toContain(
			cup.title
		);
		// It is said here alone, where a phone shows it.
		expect(screen.queryByText(m.move_done_title({ ...cup, list: 'Quests' }))).toBeNull();
	});

	it('only closes when the list it is in is tapped, or Cancel, and gives focus back to More', async () => {
		const { sent } = openInn(withJournal());
		for (const name of [/Places/, new RegExp(m.sheet_cancel())]) {
			await chooseMove();
			await tapList(name);
			await noListsSheet();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('button', { name: m.panel_more() }));
			});
		}
		expect(sent).toEqual([]);
		expect(saidIn(await openPanel())).toBe('');
	});

	it('leaves a title that waits to be saved out of it, and says it no longer once Edit is chosen', async () => {
		const { sent } = openInn(withJournal());
		await fireEvent.click(await screen.findByRole('button', { name: m.panel_edit() }));
		const editing = screen.getByRole<HTMLDialogElement>('dialog', { name: m.correct_heading() });
		await fireEvent.input(within(editing).getByRole('textbox', { name: m.correct_title() }), {
			target: { value: 'The Bitter Mug' }
		});
		editing.close();
		await chooseMove();
		await tapList(/Quests/);
		await noListsSheet();
		expect(sent.map((each) => Object.keys(each).toSorted())).toEqual([['based_on', 'list_id']]);
		const panel = await openPanel();
		expect(saidIn(panel)).toBe(m.move_done({ list: 'Quests' }));

		await fireEvent.click(screen.getByRole('button', { name: m.panel_edit() }));

		expect(saidIn(panel)).toBe('');
		expect(screen.getByRole<HTMLInputElement>('textbox', { name: m.correct_title() }).value).toBe(
			'The Bitter Mug'
		);
	});

	it('says that someone moved it meanwhile and where it is, and moves it from there, also when nothing can be read', async () => {
		const notebook = withJournal();
		notebook.lists.push({
			id: 'loot',
			name: 'Loot',
			place: 4,
			has_checkbox: false,
			archived: false
		});
		let isDown = false;
		const { sent } = openInn(notebook, ({ url }) =>
			isDown && url.endsWith('/campaigns') ? new Response(null, { status: 503 }) : undefined
		);
		await chooseMove();
		const sheet = within(await listsSheet());
		correct(notebook, 'inn', { list_id: 'quests' });
		isDown = true;
		await tapList(/Loot/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.move_met({ list: 'Quests' })}`);
		expect(sheet.getByRole('button', { name: /Quests/ }).getAttribute('aria-current')).toBe('true');
		expect(notebook.corrections).toHaveLength(1);

		await tapList(/Loot/);

		await noListsSheet();
		expect(sent).toHaveLength(2);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Loot' }));
	});

	it('says so without a name when it is in a list now that does not show', async () => {
		const notebook = withJournal();
		openInn(notebook);
		await chooseMove();
		correct(notebook, 'inn', { list_id: 'rumours' });

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.move_met_elsewhere()}`);
	});

	it.each([
		[
			'a server that cannot save',
			() => new Response(null, { status: 503 }),
			() => m.server_error({ status: 503 })
		],
		['an ended login', notLoggedIn, () => m.login_ended()]
	])('says why it is not moved for %s, and a tap tries again', async (_, refuse, why) => {
		const { sent } = openInn(withJournal(), moves(refuse));
		await chooseMove();

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${why()}`);
		expect(saidIn(await openPanel())).toBe('');
		if (login.ended) return;
		// Also on the list it seems to be in: the first try may have arrived.
		await tapList(/Places/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(2);
		});
		expect(sent[1]).toMatchObject({ list_id: 'places' });
	});

	it('offers no lists for an entity that is gone, and gives focus to what is left', async () => {
		const notebook = withJournal();
		openInn(notebook);
		await chooseMove();
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.not_saved_no_entity()}`);
		const sheet = await listsSheet();
		const left = within(sheet).getAllByRole('button');
		expect(left.map((each) => each.textContent.trim())).toEqual([m.sheet_cancel()]);
		expect(document.activeElement).toBe(left[0]);
		await screen.findByText(m.entity_not_there());

		await fireEvent.click(within(sheet).getByRole('button'));

		await noListsSheet();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('is held while it is under way, and a second tap does nothing', async () => {
		const answer = later();
		const { sent } = openInn(withJournal(), answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		const sheet = await listsSheet();
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		expect(within(sheet).getByRole('status').textContent.trim()).toBe(m.sheet_saving());

		const isStopped = !sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
		await tapList(/Places/);

		expect(isStopped).toBe(true);
		expect(within(sheet).getByRole('button', { name: m.sheet_cancel() })).toHaveProperty(
			'disabled',
			true
		);
		answer.arrive();
		await noListsSheet();
		expect(sent).toHaveLength(1);
	});

	it.each([
		['worked', () => undefined, () => m.move_done_title({ ...cup, list: 'Quests' })],
		[
			'failed',
			() => new Response(null, { status: 503 }),
			() => `${m.move_failed(cup)} ${m.server_error({ status: 503 })}`
		]
	])(
		'says on the main screen that it %s when Back closed the sheet meanwhile',
		async (_, end, said) => {
			const answer = later();
			const { rerender, sent } = openInn(withJournal(), async (request) => {
				await answer.hold(request);
				return request.method === 'PATCH' ? end() : undefined;
			});
			await chooseMove();
			await tapList(/Quests/);
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			leaveFor(undefined);
			await rerender({ params: inSaltRoad() });
			await noListsSheet();

			answer.arrive();

			const line = await screen.findByText(said());
			expect(line.closest('[aria-live]')).toBeTruthy();
		}
	);

	it('says it on the main screen by the title the entity has now, also when nothing can be read after it', async () => {
		const notebook = withJournal();
		const answer = later();
		let isDown = false;
		const { rerender, sent } = openInn(notebook, async (request) => {
			if (isDown && request.method === 'GET') return new Response(null, { status: 503 });
			await answer.hold(request);
			return undefined;
		});
		await chooseMove();
		await tapList(/Quests/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		leaveFor(undefined);
		await rerender({ params: inSaltRoad() });
		await noListsSheet();
		renameInn(notebook, 'The Bitter Mug');
		isDown = true;

		answer.arrive();

		await screen.findByText(m.move_done_title({ title: 'The Bitter Mug', list: 'Quests' }));
	});

	it('says on the main screen that it failed once a read finds the entity gone', async () => {
		const notebook = withJournal();
		const answer = later();
		const { sent } = openInn(notebook, answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		// As a phone's Back can, twice in a row.
		(await listsSheet()).close();
		await noListsSheet();
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

		answer.arrive();

		// The address still names the entity, but there is no panel to say it.
		await screen.findByText(m.entity_not_there());
		expect(screen.getByText(`${m.move_failed(cup)} ${m.not_saved_no_entity()}`)).toBeTruthy();
	});

	it('is said no longer once Move is chosen again, nor on the main screen after Back', async () => {
		const { rerender } = openInn(withJournal());
		const move = async (list: RegExp) => {
			await chooseMove();
			expect(saidIn(await openPanel())).toBe('');
			await tapList(list);
			await noListsSheet();
		};
		await move(/Quests/);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Quests' }));
		await move(/Places/);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Places' }));

		leaveFor(undefined);
		await rerender({ params: inSaltRoad() });

		expect(screen.queryByText(m.move_done_title({ ...cup, list: 'Places' }))).toBeNull();
	});

	it('is read from the server as Back closes the sheet after a try without an answer, which may have arrived', async () => {
		const notebook = withJournal();
		const { rerender } = openInn(
			notebook,
			moves(() => {
				correct(notebook, 'inn', { list_id: 'quests' });
				return Promise.reject(new TypeError());
			})
		);
		await chooseMove();
		await tapList(/Quests/);
		expect(await refusal()).toContain(m.server_unreachable());

		leaveFor(undefined);
		await rerender({ params: inSaltRoad() });

		await noListsSheet();
		await within(screen.getByRole('list', { name: 'Quests' })).findByRole('link', { name: /Cup/ });
	});

	it('is read from the server once the sheet is cancelled after such a try', async () => {
		const notebook = withJournal();
		openInn(
			notebook,
			moves(() => {
				correct(notebook, 'inn', { list_id: 'quests' });
				return Promise.reject(new TypeError());
			})
		);
		await chooseMove();
		await tapList(/Quests/);
		expect(await refusal()).toContain(m.server_unreachable());

		await tapList(new RegExp(m.sheet_cancel()));

		await noListsSheet();
		await within(await openPanel()).findByText('Quests');
	});

	it('has the open journal read again too', async () => {
		const notebook = withJournal();
		openInn(notebook);
		const panel = within(await openPanel());
		await panel.findByText('Open again.');
		await chooseMove();
		notebook.journals['inn']?.push(entry(3, 'Sold.'));

		await tapList(/Quests/);

		expect(await panel.findByText('Sold.')).toBeTruthy();
	});

	it('opens again on a move that is under way, and closes when that worked', async () => {
		const answer = later();
		const { sent } = openInn(withJournal(), answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		// As a phone's Back can, twice in a row.
		(await listsSheet()).close();
		await noListsSheet();

		await chooseMove();
		expect(
			within(await listsSheet())
				.getByRole('status')
				.textContent.trim()
		).toBe(m.sheet_saving());
		answer.arrive();

		await noListsSheet();
		expect(sent).toHaveLength(1);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Quests' }));
	});

	it('neither shows nor says anything of it to another user', async () => {
		const notebook = withJournal();
		const answer = later();
		const { sent } = openInn(notebook, answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};
		notebook.members = notebook.members.map((each) =>
			each.id === 'joost' ? { ...each, user_id: 'user-joost' } : each
		);

		returnToThePage();
		await noListsSheet();
		answer.arrive();
		await vi.waitFor(() => {
			expect(notebook.corrections).toHaveLength(1);
		});
		await tick();

		expect(saidIn(await openPanel())).toBe('');
	});
});
