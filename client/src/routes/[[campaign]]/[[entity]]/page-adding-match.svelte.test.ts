// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Writing on an entity that matches the title, in the sheet that adds one.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	addSession,
	entry,
	saltRoad,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import {
	bothTexts,
	closeChoice,
	loadAt,
	notSaved,
	renameInn,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	goingDown,
	press,
	setUpAdding,
	tapPlus,
	tearDownAdding,
	title,
	typeCup
} from '../../../../tests/support/page-adding.ts';
import {
	noSuchEntity,
	notLoggedIn,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('adding an entity on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpAdding);
	afterEach(tearDownAdding);

	describe('writing on an entity that matches', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		const turned = () =>
			screen.queryByRole<HTMLDialogElement>('dialog', {
				name: m.sheet_heading_write_on({ title: 'The Bitter Cup' })
			});
		const inSheet = () => within(turned() as HTMLElement);
		const sheetField = () =>
			inSheet().getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
		const pressIn = (name: string) => fireEvent.click(inSheet().getByRole('button', { name }));
		const alert = async () =>
			(await inSheet().findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
		const wroteIn = (number: number) => m.text_added({ title: 'The Bitter Cup', number });
		const leftInSheet = m.sheet_text_not_saved({ title: 'The Bitter Cup' });

		/**
		 * The page of a server that holds `notebook`, whose sheet was turned into writing
		 * on the inn, with a text; `answer` comes in place of the server's to a save.
		 * Gives the address and the body of each save.
		 */
		async function write(
			notebook: Notebook,
			answer: () => Response | undefined | Promise<Response> = () => undefined,
			entity?: string,
			server = serving(notebook)
		) {
			const sent: { to: string | undefined; body: Record<string, unknown> }[] = [];
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method !== 'POST') return server(request);
				const body = (await request.clone().json()) as Record<string, unknown>;
				sent.push({ to: request.url.split('/salt-road/')[1], body });
				return (await answer()) ?? server(request);
			});
			await typeCup(entity);
			await pressMatch();
			await fireEvent.input(sheetField(), { target: { value: 'Dark by nine.' } });
			return sent;
		}
		const pressMatch = () =>
			fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Cup/ }));
		const unavailable = () => new Response(null, { status: 503 });
		/** Answers the first save with this, and leaves the later ones to the server. */
		function onlyFirst(answer: () => Response): () => Response | undefined {
			let first = true;
			return () => {
				if (!first) return undefined;
				first = false;
				return answer();
			};
		}
		/** What Esc, or a tap beside the sheet, comes down to. */
		async function closeSheet(): Promise<void> {
			turned()?.close();
			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
		}

		it('adds the text to its journal and no entity, says where it went, and starts afresh on ＋', async () => {
			const notebook = withJournal();
			const sent = await write(notebook);
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();

			await pressIn(m.sheet_add());

			const said = await screen.findByText(wroteIn(2));
			expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
			expect(turned()).toBeNull();
			expect(sent).toMatchObject([
				{ to: 'entities/inn/journal/append', body: { text: 'Dark by nine.', session_id: 'second' } }
			]);
			expect(notebook.entities).toHaveLength(3);
			const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
			await vi.waitFor(() => {
				expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			});
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
			expect(screen.queryByText(wroteIn(2))).toBeNull();
		});

		it("shows the text in its open panel's journal, and leaves the text typed in that panel alone", async () => {
			const sent = await write(withJournal(), undefined, 'inn');
			await closeSheet();
			const panel = within(screen.getByRole('article', { name: 'The Bitter Cup' }));
			const bar = () => panel.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar(), { target: { value: 'Its roof leaks.' } });
			await tapPlus();

			await pressIn(m.sheet_add());

			expect(await panel.findByText(/Dark by nine\./)).toBeTruthy();
			expect(bar().value).toBe('Its roof leaks.');
			expect(sent).toHaveLength(1);
		});

		it('shows the text there, and the session it started, also when nothing can be read after it', async () => {
			const notebook = saltRoad();
			let isDown = false;
			const answer = () => {
				isDown = true;
				return undefined;
			};
			await write(
				notebook,
				answer,
				'inn',
				goingDown(notebook, () => isDown)
			);

			await pressIn(m.sheet_add());

			await screen.findByText(m.campaign_behind(), { exact: false });
			const panel = within(screen.getByRole('article', { name: 'The Bitter Cup' }));
			expect(panel.getByText('Dark by nine.')).toBeTruthy();
			expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
		});

		it('adds to the session another user started since the campaign was read', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			const notebook = withJournal();
			const sent = await write(notebook);
			await pressIn(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');

			await pressIn(m.sheet_add());

			expect(await screen.findByText(wroteIn(3))).toBeTruthy();
			expect(sent).toMatchObject([{ body: { session_id: 'started-3' } }]);
		});

		it('says so when another user started that session while the text was on its way', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			const notebook = withJournal();
			const sent = await write(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			expect(inSheet().getByRole('button', { name: m.sheet_add() })).toHaveProperty(
				'disabled',
				true
			);
			await pressIn(m.session_start({ number: 3 }));

			await pressIn(m.sheet_add());

			expect(
				await screen.findByText(m.text_added_was_there({ title: 'The Bitter Cup', number: 3 }))
			).toBeTruthy();
			expect(sent).toMatchObject([{ body: { start: { follows: 'second' } } }]);
		});

		it('asks in a sheet that stays open past the moment, and sends nothing before the answer', async () => {
			const sent = await write(withJournal());
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

			await pressIn(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			await pressIn(m.session_add({ number: 2 }));
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(sent).toEqual([]);
		});

		it('says once that it is not saved, keeps it for ＋ with its entity, and sends the same on Retry a while later', async () => {
			const sent = await write(withJournal(), onlyFirst(unavailable));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.server_error({ status: 503 })));
			// It may have arrived: as a first entry it would then be in the notebook twice.
			expect(inSheet().getByRole('button', { name: m.sheet_add_instead() })).toHaveProperty(
				'disabled',
				true
			);
			await closeSheet();
			expect(screen.getByText(leftInSheet)).toBeTruthy();
			expect(screen.queryByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeNull();
			expect(screen.queryByText(m.entity_not_saved({ title: 'cup' }))).toBeNull();

			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			await tapPlus();

			expect(screen.queryByText(leftInSheet)).toBeNull();
			expect(sheetField().value).toBe('Dark by nine.');
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			await pressIn(m.sheet_retry());
			expect(await screen.findByText(wroteIn(2))).toBeTruthy();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('says that the text is kept when the login has ended', async () => {
			await write(withJournal(), onlyFirst(notLoggedIn));

			await pressIn(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.login_ended()));
		});

		it('goes on saying it while a text in the panel is saved', async () => {
			const answers = [unavailable, () => new Promise<Response>(() => undefined)];
			await write(withJournal(), () => answers.shift()?.(), 'inn');
			await pressIn(m.sheet_add());
			const failed = await alert();
			await closeSheet();
			const panel = within(screen.getByRole('article', { name: 'The Bitter Cup' }));
			await fireEvent.input(panel.getByRole('textbox', { name: m.bar_label() }), {
				target: { value: 'Its roof leaks.' }
			});
			await fireEvent.click(panel.getByRole('button', { name: m.bar_send() }));
			await panel.findByText(m.sheet_saving());

			await tapPlus();

			expect(await alert()).toBe(failed);
		});

		it('names the entity by the title that a read finds after the refusal', async () => {
			const notebook = withJournal();
			await write(notebook, () => {
				renameInn(notebook, 'The Sweet Cup');
				return savedAndRemoved();
			});

			await pressIn(m.sheet_add());

			const renamed = notSaved(m.not_saved_match_removed({ title: 'The Sweet Cup' }));
			await vi.waitFor(() => {
				const said = screen.getByRole('alert').textContent.replace(/\s+/g, ' ').trim();
				expect(said).toBe(renamed);
			});
		});

		it('names the entity by that title where the user chooses between two texts too', async () => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			await write(notebook, () => {
				renameInn(notebook, 'The Sweet Cup');
				return savedBefore({ ...inn, journal: [entry(2, 'Dark.')] });
			});

			await pressIn(m.sheet_add());

			const about = m.both_about_text({ title: 'The Sweet Cup' });
			expect(await screen.findByText(about)).toBeTruthy();
		});

		it('says that the entity is gone, and lets the text go into a new one', async () => {
			const sent = await write(withJournal(), onlyFirst(noSuchEntity));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_match_gone({ title: 'The Bitter Cup' })));

			await pressIn(m.sheet_add_instead());
			await press(m.sheet_add());

			await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
			expect(sent[1]).toMatchObject({
				to: 'entities',
				body: { title: 'cup', first_entry: { text: 'Dark by nine.' } }
			});
		});

		it('names the journal that an earlier try did arrive in', async () => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			await write(notebook, () => savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }));

			await pressIn(m.sheet_add());

			await closeChoice();
			expect(await alert()).toBe(notSaved(m.not_saved_match_before({ title: 'The Bitter Cup' })));
			expect(sheetField().value).toBe('Dark by nine.');
			// As a first entry it could be in the notebook twice.
			expect(inSheet().getByRole('button', { name: m.sheet_add_instead() })).toHaveProperty(
				'disabled',
				true
			);
		});

		it.each([
			['adds the text there too', m.both_add_text(), 2],
			['adds nothing more', m.both_leave(), 1]
		])('lets the user choose then, and %s', async (_, choice, saves) => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			const sent = await write(
				notebook,
				onlyFirst(() => savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }))
			);
			await pressIn(m.sheet_add());
			expect((await bothTexts()).getByText(m.both_about_text({ title: inn.title }))).toBeTruthy();
			// Said once: not in the sheet behind it too.
			expect(screen.queryByRole('alert', { hidden: true })).toBeNull();

			await press(choice);

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(sent).toHaveLength(saves);
			expect(sent.every(({ to }) => to === 'entities/inn/journal/append')).toBe(true);
			expect(Object.keys(localStorage)).toEqual([]);
			expect(screen.queryByText(leftInSheet)).toBeNull();
		});

		it('names the session it goes into now when the campaign has moved on, and adds it there', async () => {
			const notebook = withJournal();
			const sent = await write(
				notebook,
				onlyFirst(() => sessionMovedOn(addSession(notebook, '2026-12-23')))
			);

			await pressIn(m.sheet_add());

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_match_moved_on({ number: 3 })));
			});
			await pressIn(m.sheet_add());
			expect(await screen.findByText(wroteIn(3))).toBeTruthy();
			expect(sent[1]).toMatchObject({ body: { session_id: 'started-3' } });
		});

		it('names that session also when nothing can be read after the refusal', async () => {
			const notebook = withJournal();
			let isDown = false;
			const refuse = () => {
				isDown = true;
				return sessionMovedOn(addSession(notebook, '2026-12-23'));
			};
			await write(
				notebook,
				refuse,
				undefined,
				goingDown(notebook, () => isDown)
			);

			await pressIn(m.sheet_add());

			await screen.findByText(m.campaign_behind(), { exact: false });
			expect(await alert()).toBe(notSaved(m.not_saved_match_moved_on({ number: 3 })));
		});

		it('keeps a text whose start finds a session that is over, and only asks until that is answered', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			const notebook = withJournal();
			let first = true;
			const sent = await write(notebook, () => {
				// Started by another user last week, after what this page read.
				if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
				first = false;
				return undefined;
			});
			await pressIn(m.session_start({ number: 3 }));

			await pressIn(m.sheet_add());

			const add = await inSheet().findByRole('button', { name: m.session_add({ number: 3 }) });
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			add.focus();
			await fireEvent.click(add);
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(document.activeElement).toBe(sheetField());
			await pressIn(m.sheet_add());
			expect(await screen.findByText(wroteIn(3))).toBeTruthy();
			expect(sent[1]?.body).toMatchObject({
				text: 'Dark by nine.',
				session_id: 'started-3',
				request_id: sent[0]?.body['request_id']
			});
		});

		describe('whose entry was removed after an earlier try did arrive', () => {
			/** The sheet once it has said it. Gives what the server was sent. */
			async function removedSince() {
				const answers = [unavailable, savedAndRemoved];
				const sent = await write(withJournal(), () => answers.shift()?.());
				await pressIn(m.sheet_add());
				await alert();
				await pressIn(m.sheet_retry());
				await vi.waitFor(async () => {
					expect(await alert()).toBe(
						notSaved(m.not_saved_match_removed({ title: 'The Bitter Cup' }))
					);
				});
				expect(sheetField().value).toBe('Dark by nine.');
				return sent;
			}

			it('says so, also in a page loaded afresh, and adds the text there as another request', async () => {
				const sent = await removedSince();
				loadAt();
				await vi.waitFor(() => {
					expect(turned()).toBeTruthy();
				});

				expect(await alert()).toBe(
					notSaved(m.not_saved_match_removed({ title: 'The Bitter Cup' }))
				);
				expect(sent).toHaveLength(2);
				await pressIn(m.sheet_add());

				expect(await screen.findByText(wroteIn(2))).toBeTruthy();
				expect(sent[2]).toMatchObject({
					to: 'entities/inn/journal/append',
					body: { text: 'Dark by nine.' }
				});
				expect(sent[2]?.body['request_id']).not.toBe(sent[0]?.body['request_id']);
			});

			it('lets the text go into a new entity, since it is in no journal', async () => {
				const sent = await removedSince();

				await pressIn(m.sheet_add_instead());
				await press(m.sheet_add());

				await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
				expect(sent[2]).toMatchObject({
					to: 'entities',
					body: { first_entry: { text: 'Dark by nine.' } }
				});
			});
		});

		it('names the session it goes into once a read finds the one another user started, after it asked which', async () => {
			const notebook = withJournal();
			const sent = await write(notebook);
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));

			addSession(notebook, '2026-12-24');
			returnToThePage();

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_match_moved_on({ number: 3 })));
			});
			expect(sent).toEqual([]);
		});

		it.each([
			['after the text was saved', () => undefined, () => screen.findByText(wroteIn(2))],
			['while the sheet says that it is not saved', unavailable, alert],
			[
				'while the page says that it is not saved',
				unavailable,
				async () => {
					await alert();
					await closeSheet();
				}
			]
		])('takes the entity off the screen when the user logs out %s', async (_, answer, settled) => {
			await write(withJournal(), answer);
			await pressIn(m.sheet_add());
			await settled();
			expect(document.body.textContent).toContain('The Bitter Cup');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(document.body.textContent).not.toContain('The Bitter Cup');
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('throws the text and the title away on Cancel, and shows what a save that seemed to fail added', async () => {
			const notebook = withJournal();
			await write(notebook, unavailable);
			await pressIn(m.sheet_add());
			await alert();
			notebook.entities = notebook.entities.map((each) => ({ ...each, latest_session_number: 2 }));

			await pressIn(m.sheet_cancel());

			const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
			await vi.waitFor(() => {
				expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			});
			expect(screen.queryByText(leftInSheet)).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
		});
	});
});
