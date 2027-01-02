// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The sheet that adds an entity: saving a title, the lists after it, and what matches the title. A
// first entry, writing on a match and what is kept have files of their own.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	addSession,
	saltRoad,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { arrive, inSaltRoad, leaveFor, state } from '../../../../tests/support/navigation.ts';
import {
	answered,
	closeChoice,
	notSaved,
	renderAt,
	renderWith,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	list,
	matches,
	press,
	setUpAdding,
	sheet,
	tapPlus,
	tearDownAdding,
	title,
	typeCup,
	typeOldMill
} from '../../../../tests/support/page-adding.ts';
import { noSuchList, notLoggedIn, savedBefore } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('adding an entity on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpAdding);
	afterEach(tearDownAdding);

	/** The titles of the rows highlighted as just added. */
	const added = () =>
		[...document.querySelectorAll('[data-added]')].map((row) => row.textContent.trim());

	/** Answers a request to add an entity with `answer`, while it gives one. */
	function answeringAdd(notebook: Notebook, answer: () => Response | undefined): void {
		vi.stubGlobal(
			'fetch',
			serving(notebook, (_, request) => (request.method === 'POST' ? answer() : undefined))
		);
	}

	it('closes the sheet once the server has it, shows it on top of its list and says so', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();

		await press(m.sheet_add());

		const rows = within(screen.getByRole('list', { name: 'Quests' }));
		await vi.waitFor(() => {
			expect(rows.getAllByRole('listitem').map((row) => row.textContent.trim())).toEqual([
				'The Old Mill',
				'Find the ferryman'
			]);
		});
		expect(sheet()).toBeNull();
		const said = screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
	});

	it('starts afresh for the next entity, on the list in view, and no longer says the last was added', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		await press(m.sheet_add());
		await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }));
		// Its row comes with the read after it, and brings its list into view.
		await screen.findByRole('link', { name: 'The Old Mill' });
		expect(added()).toEqual(['The Old Mill']);

		await tapPlus();

		expect(title()).toHaveProperty('value', '');
		expect(list()).toHaveProperty('value', 'places');
		expect(added()).toEqual([]);
		expect(
			screen.queryByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }))
		).toBeNull();
	});

	it('closes the sheet when the browser goes to an entity, and keeps the title for ＋, with what matches it', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		const { rerender } = await typeCup();

		leaveFor('inn');
		await rerender({ params: inSaltRoad('inn') });

		expect(sheet()).toBeNull();
		expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();

		await rerender({ params: inSaltRoad() });
		await tapPlus();
		expect(title()).toHaveProperty('value', 'cup');
		await vi.waitFor(() => {
			expect(matches()).toEqual([expect.stringContaining('The Bitter Cup')]);
		});
	});

	it('says that it reads, and not that there is no entity, until a read has looked for one another user added', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		let holds = false;
		vi.stubGlobal('fetch', async (request: Request) => {
			if (holds && request.url.endsWith('/entities')) await held.promise;
			return server(request);
		});
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		notebook.entities = [
			{
				id: 'cupboard',
				list_id: 'places',
				title: 'The Cupboard',
				summary: '',
				parent_id: null,
				latest_session_number: null
			},
			...notebook.entities
		];
		holds = true;

		leaveFor('cupboard');
		await rerender({ params: inSaltRoad('cupboard') });

		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		held.resolve(undefined);
		expect(await screen.findByRole('article', { name: 'The Cupboard' })).toBeTruthy();
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
	});

	it('does not say that there is no entity when the read that looked for it failed', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		down = true;

		leaveFor('cupboard');
		await rerender({ params: inSaltRoad('cupboard') });

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
	});

	it('adds the entity all the same when what matches cannot be read, and says nothing of that', async () => {
		const failed = vi.fn(() => new Response(null, { status: 503 }));
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (path) => (path.endsWith('/title_matches') ? failed() : undefined))
		);
		await typeOldMill();
		await vi.waitFor(() => {
			expect(failed).toHaveBeenCalled();
		});
		expect(screen.queryByRole('alert')).toBeNull();

		await press(m.sheet_add());

		expect(await screen.findByRole('link', { name: 'The Old Mill' })).toBeTruthy();
	});

	it('shows no matches while it saves nor after that failed', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method !== 'POST') return server(request);
			await answer.promise;
			return new Response(null, { status: 503 });
		});
		await typeCup();

		await press(m.sheet_add());
		expect(matches()).toEqual([]);

		answer.resolve(undefined);
		await screen.findByRole('alert');
		expect(matches()).toEqual([]);
	});

	it('asks for no matches once the login has ended', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeCup();

		login.ended = true;
		flushSync();

		expect(matches()).toEqual([]);
	});

	it('stops saying that it was added when the user opens an entity', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		const { rerender } = renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		await press(m.sheet_add());
		const said = await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
		leaveFor('inn');
		await rerender({ params: inSaltRoad('inn') });
		arrive({ from: state.page, type: 'link' });
		flushSync();

		expect(said.isConnected).toBe(false);
	});

	it('keeps saying that it was added when the user writes in the open panel, and after Back', async () => {
		// A session that no entry asks about.
		const notebook = withJournal();
		addSession(notebook, '2026-12-30');
		vi.stubGlobal('fetch', serving(notebook));
		const { rerender } = renderAt('inn');
		const panel = within(await screen.findByRole('article', { name: 'The Bitter Cup' }));
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		await press(m.sheet_add());
		const said = await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }));
		await fireEvent.input(panel.getByRole('textbox', { name: m.bar_label() }), {
			target: { value: 'Dark by nine.' }
		});

		await press(m.bar_send());
		await panel.findByText(/Dark by nine\./);
		expect(said.isConnected).toBe(true);
		leaveFor(undefined);
		await rerender({ params: inSaltRoad() });

		expect(said.isConnected).toBe(true);
	});

	it('keeps saying that it was added when the campaign cannot be read after it', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (_, request) => {
				if (request.method === 'POST') down = true;
				else if (down) return new Response(null, { status: 503 });
				return undefined;
			})
		);
		await typeOldMill();

		await press(m.sheet_add());

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(
			screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
		).toBeTruthy();
		expect(sheet()).toBeNull();
	});

	it('shows its row once Try again has read the campaign after all', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (_, request) => {
				if (request.method === 'POST') down = true;
				else if (down) return new Response(null, { status: 503 });
				return undefined;
			})
		);
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		await press(m.sheet_add());
		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		const said = screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }));

		down = false;
		await press(m.campaign_try_again());

		await vi.waitFor(() => {
			expect(added()).toEqual(['The Old Mill']);
		});
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
		// The same line as before, so that it is not announced a second time.
		expect(said.isConnected).toBe(true);
	});

	it('leaves the list chosen while the sheet was closed on a save under way', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') await answer.promise;
			return server(request);
		});
		await typeOldMill();
		await press(m.sheet_add());
		// As a phone's Back does, twice in a row.
		(sheet() as HTMLDialogElement).close();
		await fireEvent.click(screen.getByRole('radio', { name: 'Places' }));

		answer.resolve(undefined);

		await vi.waitFor(() => {
			expect(added()).toEqual(['The Old Mill']);
		});
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
	});

	it('stays open with the text when it cannot be saved, says why, and saves it on Retry', async () => {
		let down = true;
		answeringAdd(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined));
		await typeOldMill();

		await press(m.sheet_add());
		expect((await screen.findByRole('alert')).textContent.trim()).toBe(
			notSaved(m.server_error({ status: 503 }))
		);
		expect(title()).toHaveProperty('value', 'The Old Mill');

		down = false;
		await press(m.sheet_retry());
		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});
	});

	it.each([
		['the login has ended', notLoggedIn, m.login_ended(), m.sheet_retry()],
		['the list is gone', noSuchList, m.not_saved_no_list(), m.sheet_add()],
		[
			'an earlier try had arrived',
			() =>
				savedBefore({
					id: 'mill',
					list_id: 'quests',
					title: 'The Mill',
					summary: '',
					parent_id: null,
					latest_session_number: null,
					journal: []
				}),
			m.not_saved_before({ title: 'The Mill' }),
			m.sheet_add()
		]
	])(
		'says in the sheet that it is not saved when %s, and what to do',
		async (_, answer, words, action) => {
			answeringAdd(saltRoad(), answer);
			await typeOldMill();

			await press(m.sheet_add());

			// What an earlier try saved is first shown beside what is typed.
			if (words === m.not_saved_before({ title: 'The Mill' })) {
				await closeChoice();
			}
			const alert = await screen.findByRole('alert');
			expect(alert.textContent.trim()).toBe(notSaved(words));
			expect(screen.getByRole('button', { name: action })).toBeTruthy();
			expect(title()).toHaveProperty('value', 'The Old Mill');
		}
	);

	it('says which mention in the first entry is plain text once two entities fit it', async () => {
		const notebook = saltRoad();
		const dam = {
			list_id: 'places',
			title: 'The Dam',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};
		notebook.entities.push({ ...dam, id: 'one' }, { ...dam, id: 'other' });
		const mill = { ...dam, id: 'mill', list_id: 'quests', title: 'The Mill', journal: [] };
		answeringAdd(notebook, () => savedBefore(mill));
		await typeOldMill();
		const first = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.sheet_first_entry() });
		await fireEvent.input(first, {
			target: { value: `Near ${newMention('places', 'The Dam')}.` }
		});

		await press(m.sheet_add());
		await closeChoice();

		expect((await screen.findByRole('alert')).textContent.trim()).toBe(
			notSaved(
				`${m.not_saved_before({ title: 'The Mill' })} ${m.mention_unlinked({ title: 'The Dam' })}`
			)
		);
		expect(first.value).toBe('Near @The Dam.');
	});

	it('reads the campaign again when a refusal says that it changed, and asks for another list', async () => {
		const notebook = saltRoad();
		answeringAdd(notebook, noSuchList);
		await typeOldMill();
		notebook.lists = notebook.lists.filter(({ id }) => id !== 'quests');

		await press(m.sheet_add());

		await vi.waitFor(() => {
			expect(list()).toHaveProperty('value', '');
		});
		expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);
	});

	it('brings the text and its list back with ＋ after the sheet closed without Cancel', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		// What Esc or a tap beside it comes down to.
		(sheet() as HTMLDialogElement).close();
		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});

		await tapPlus();

		expect(title()).toHaveProperty('value', 'The Old Mill');
		expect(list()).toHaveProperty('value', 'places');
	});

	it('throws the text away on Cancel', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();

		await press(m.sheet_cancel());
		await tapPlus();

		expect(title()).toHaveProperty('value', '');
	});

	it('shows on Cancel what a save that seemed to fail added after all', async () => {
		const notebook = saltRoad();
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			const response = await server(request);
			if (request.method === 'POST') throw new TypeError('connection lost');
			return response;
		});
		await typeOldMill();
		await press(m.sheet_add());
		await screen.findByRole('alert');

		await press(m.sheet_cancel());

		expect(await screen.findByRole('link', { name: 'The Old Mill' })).toBeTruthy();
	});

	it('says that it is not saved while the sheet is closed on a failed save', async () => {
		answeringAdd(saltRoad(), () => new Response(null, { status: 503 }));
		await typeOldMill();
		await press(m.sheet_add());
		await screen.findByRole('alert');
		(sheet() as HTMLDialogElement).close();

		expect(await screen.findByText(m.entity_not_saved({ title: 'The Old Mill' }))).toBeTruthy();
		await tapPlus();
		expect(screen.getByRole('alert')).toBeTruthy();
		expect(screen.queryByText(m.entity_not_saved({ title: 'The Old Mill' }))).toBeNull();
	});

	it('goes on with a save under way when the sheet is closed and opened again, and then closes', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') await answer.promise;
			return server(request);
		});
		await typeOldMill();
		await press(m.sheet_add());
		// A phone's Back, twice in a row, closes a dialog whatever the page does.
		(sheet() as HTMLDialogElement).close();
		await tapPlus();
		expect(screen.getByText(m.sheet_saving())).toBeTruthy();

		answer.resolve(undefined);

		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});
		expect(
			screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
		).toBeTruthy();
	});

	it('still brings the text back once the login has ended by itself', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		(sheet() as HTMLDialogElement).close();
		login.ended = true;
		flushSync();

		await tapPlus();

		expect(title()).toHaveProperty('value', 'The Old Mill');
	});
});
