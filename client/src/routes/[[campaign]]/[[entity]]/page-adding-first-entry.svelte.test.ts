// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The first entry in the sheet that adds an entity.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddedEntity } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	addSession,
	afterTwoSessions,
	renumber,
	saltRoad,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { notSaved, returnToThePage } from '../../../../tests/support/page.ts';
import {
	goingDown,
	press,
	setUpAdding,
	sheet,
	tapPlus,
	tearDownAdding,
	title,
	typeOldMill
} from '../../../../tests/support/page-adding.ts';
import { noSuchSession, sessionMovedOn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('adding an entity on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpAdding);
	afterEach(tearDownAdding);

	describe('with a first entry', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		/** A new entry asks. */
		const aWeekLater = () => vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
		const entryField = () =>
			screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.sheet_first_entry() });
		const inSheet = () => within(screen.getByRole('dialog', { name: m.sheet_heading() }));
		const alert = async () =>
			(await inSheet().findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
		/** What the page says of the entity just added, once it does. */
		const said = async () =>
			(await screen.findByText(/^\s*Added “The Old Mill”/)).textContent.replace(/\s+/g, ' ').trim();
		const addedIn = (words: string) =>
			`${m.entity_added({ title: 'The Old Mill', list: 'Quests' })} ${words}`;

		/**
		 * The page of a server that holds `notebook`, with the sheet open on the Old Mill
		 * and its first entry; `answer` comes in place of the server's to a save. Gives
		 * what the server is sent.
		 */
		async function write(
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
			await typeOldMill();
			await fireEvent.input(entryField(), { target: { value: 'Empty.' } });
			return sent;
		}
		/** Answers the first save with this, and leaves the later ones to the server. */
		function onlyFirst(answer: () => Response): () => Response | undefined {
			let first = true;
			return () => {
				if (!first) return undefined;
				first = false;
				return answer();
			};
		}

		it('saves both for the session it names, and says and shows where the entry went', async () => {
			const notebook = afterTwoSessions();
			const sent = await write(notebook);
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 2 })));
			expect(sent).toMatchObject([{ first_entry: { text: 'Empty.', session_id: 'second' } }]);
			const row = await screen.findByRole('link', { name: /The Old Mill/ });
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			await tapPlus();
			expect(entryField().value).toBe('');
		});

		it('names that session by its new number once the sessions get other ones', async () => {
			const notebook = afterTwoSessions();
			await write(notebook);
			await press(m.sheet_add());
			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 2 })));
			renumber(notebook, 4);

			returnToThePage();

			await vi.waitFor(async () => {
				expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 5 })));
			});
		});

		it('names no session for a first entry that was removed after an earlier try did arrive', async () => {
			const notebook = afterTwoSessions();
			const [, session] = notebook.sessions;
			if (!session) throw new Error('there is no second session');
			const entity = {
				id: 'mill',
				list_id: 'quests',
				title: 'The Old Mill',
				summary: '',
				parent_id: null,
				latest_session_number: null
			};
			const answers = [
				() => new Response(null, { status: 503 }),
				() => {
					notebook.entities = [entity, ...notebook.entities];
					const body: AddedEntity = {
						position: 'a-position',
						data: { ...entity, journal: [] },
						session,
						session_started: false
					};
					return Response.json(body);
				}
			];
			await write(notebook, () => answers.shift()?.());
			await press(m.sheet_add());
			await alert();

			await press(m.sheet_retry());

			expect(await said()).toBe(addedIn(m.entity_added_entry_removed()));
		});

		it('starts the first session with it, without asking, and shows that also when nothing can be read after it', async () => {
			const notebook = saltRoad();
			let down = false;
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (down && request.method === 'GET') return new Response(null, { status: 503 });
				const response = await server(request);
				if (request.method === 'POST') down = true;
				return response;
			});
			await typeOldMill();
			await fireEvent.input(entryField(), { target: { value: 'Empty.' } });
			expect(inSheet().getByText(m.sheet_session({ number: 1 }))).toBeTruthy();

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 1 })));
			expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
			expect(notebook.sessions).toHaveLength(1);
		});

		it('asks a while later, and starts the next session once told to', async () => {
			aWeekLater();
			const sent = await write(afterTwoSessions());
			expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);

			await press(m.session_start({ number: 3 }));
			expect(inSheet().getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 3 })));
			expect(sent).toMatchObject([
				{ first_entry: { start: { follows: 'second', date: '2026-12-30' } } }
			]);
		});

		it('adds to the session another user started since the campaign was read', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			const sent = await write(notebook);
			await press(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');

			await press(m.sheet_add());

			await said();
			expect(sent).toMatchObject([{ first_entry: { session_id: 'started-3' } }]);
			expect(notebook.sessions).toHaveLength(3);
		});

		it('says so when another user started that session while it was on its way', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			await write(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			await press(m.session_start({ number: 3 }));

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry_was_there({ number: 3 })));
		});

		it('keeps a first entry whose start finds a session that is over, and asks which it goes into', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			let first = true;
			const sent = await write(notebook, () => {
				// Started by another user last week, after what this page read.
				if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
				first = false;
				return undefined;
			});
			await press(m.session_start({ number: 3 }));

			await press(m.sheet_add());

			const add = await inSheet().findByRole('button', { name: m.session_add({ number: 3 }) });
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			expect(entryField().value).toBe('Empty.');
			add.focus();
			await fireEvent.click(add);
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(document.activeElement).toBe(entryField());
			await press(m.sheet_add());
			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 3 })));
			expect(sent[1]).toMatchObject({
				request_id: sent[0]?.['request_id'],
				first_entry: { session_id: 'started-3' }
			});
		});

		it('asks in a sheet that stays open past the moment, and sends nothing before the answer', async () => {
			const sent = await write(afterTwoSessions());
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

			await press(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			expect(entryField().value).toBe('Empty.');
			await press(m.session_add({ number: 2 }));
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(sent).toEqual([]);
		});

		it.each([
			['the campaign has moved on', true],
			['its session is gone', false]
		])('names the session it goes into now when %s', async (_, moved) => {
			const notebook = afterTwoSessions();
			const sent = await write(
				notebook,
				onlyFirst(() => {
					const latest = addSession(notebook, '2026-12-23');
					return moved ? sessionMovedOn(latest) : noSuchSession();
				})
			);

			await press(m.sheet_add());

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_entry_moved_on({ number: 3 })));
			});
			expect(inSheet().getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
			await press(m.sheet_add());
			await said();
			expect(sent[1]).toMatchObject({
				request_id: sent[0]?.['request_id'],
				first_entry: { session_id: 'started-3' }
			});
		});

		it('names that session also when nothing can be read after the refusal', async () => {
			const notebook = afterTwoSessions();
			let isDown = false;
			const refuse = () => {
				isDown = true;
				return sessionMovedOn(addSession(notebook, '2026-12-23'));
			};
			await write(
				notebook,
				refuse,
				goingDown(notebook, () => isDown)
			);

			await press(m.sheet_add());

			await screen.findByText(m.campaign_behind(), { exact: false });
			expect(await alert()).toBe(notSaved(m.not_saved_entry_moved_on({ number: 3 })));
		});

		it('sends the same again on Retry a while later, and asks nothing about it', async () => {
			const sent = await write(
				afterTwoSessions(),
				onlyFirst(() => new Response(null, { status: 503 }))
			);
			await press(m.sheet_add());
			await alert();

			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			await press(m.sheet_retry());

			await said();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('names no session on Retry of a start once another session is the latest', async () => {
			const notebook = saltRoad();
			await write(notebook, () => new Response(null, { status: 503 }));
			await press(m.sheet_add());
			await alert();
			expect(inSheet().getByText(m.sheet_session({ number: 1 }))).toBeTruthy();
			addSession(notebook, '2026-12-23');

			returnToThePage();

			await screen.findByRole('button', { name: m.session_name({ number: 1 }), hidden: true });
			expect(inSheet().queryByText(/^Goes into/)).toBeNull();
		});

		it('brings it back with ＋ after the sheet closed without Cancel, also without a title', async () => {
			await write(afterTwoSessions());
			await fireEvent.input(title(), { target: { value: '' } });
			(sheet() as HTMLDialogElement).close();
			await vi.waitFor(() => {
				expect(sheet()).toBeNull();
			});

			await tapPlus();

			expect(entryField().value).toBe('Empty.');
			await press(m.sheet_cancel());
			await tapPlus();
			expect(entryField().value).toBe('');
		});
	});
});
