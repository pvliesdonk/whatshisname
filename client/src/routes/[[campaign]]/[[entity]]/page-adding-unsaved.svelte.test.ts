// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What is typed in the sheet that adds an entity and not saved: where it waits, and who sees it.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	afterTwoSessions,
	losingFirstAnswer,
	saltRoad,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor, navigation } from '../../../../tests/support/navigation.ts';
import {
	answered,
	bothTexts,
	closeChoice,
	loadAt,
	noChoice,
	notSaved,
	renameInn,
	renderAt,
	renderWith,
	returnToThePage,
	savedVersion,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	list,
	press,
	setUpAdding,
	sheet,
	tapPlus,
	tearDownAdding,
	title,
	typeCup,
	typeOldMill
} from '../../../../tests/support/page-adding.ts';
import { notLoggedIn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('adding an entity on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpAdding);
	afterEach(tearDownAdding);

	describe('what is typed in the sheet and not saved', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		const cup = { title: 'The Bitter Cup' };
		const oldMill = m.entity_not_saved({ title: 'The Old Mill' });
		const value = (name: string) =>
			screen.getByRole<HTMLTextAreaElement>('textbox', { name }).value;
		const type = (name: string, text: string) =>
			fireEvent.input(screen.getByRole('textbox', { name }), { target: { value: text } });
		const alert = async () =>
			(await within(screen.getByRole('dialog')).findByRole('alert')).textContent
				.replace(/\s+/g, ' ')
				.trim();

		/** Has the page ask a server that holds `notebook`, except where `answer` answers. Gives the body of each save. */
		function ask(
			notebook: Notebook,
			answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
				undefined
		) {
			const sent: Record<string, unknown>[] = [];
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method === 'POST')
					sent.push((await request.clone().json()) as Record<string, unknown>);
				return (await answer(request)) ?? server(request);
			});
			return sent;
		}
		const lostSaves = (request: Request) =>
			request.method === 'POST' ? Promise.reject(new TypeError()) : undefined;
		/** The sheet open on the Old Mill, in Places, with a first entry. */
		async function typeAll(first = 'Empty.'): Promise<void> {
			await typeOldMill();
			await fireEvent.change(list(), { target: { value: 'places' } });
			await type(m.sheet_first_entry(), first);
		}
		/** The sheet turned into writing on the inn. */
		async function typeOnInn(): Promise<void> {
			await typeCup();
			await fireEvent.click(
				within(screen.getByRole('dialog')).getByRole('button', { name: /Cup/ })
			);
			await type(m.bar_label(), 'Dark by nine.');
		}
		/** The page loaded afresh, on what the browser keeps: the sheet opens by itself with something typed in it. */
		async function loadAgain(entity?: string): Promise<void> {
			cleanup();
			if (entity === undefined) renderWith(answered);
			else renderAt(entity);
			await screen.findByRole('dialog');
		}
		/** What Esc, or a tap beside the sheet, comes down to. */
		const closeSheet = () => {
			screen.getByRole<HTMLDialogElement>('dialog').close();
		};

		it('is open again in a page loaded afresh, with all that was typed', async () => {
			ask(afterTwoSessions());
			await typeAll();

			await loadAgain();

			expect(title()).toHaveProperty('value', 'The Old Mill');
			expect(list()).toHaveProperty('value', 'places');
			expect(value(m.sheet_first_entry())).toBe('Empty.');
			// It was never sent.
			expect(screen.queryByRole('alert')).toBeNull();
			expect(screen.getByRole('button', { name: m.sheet_add() })).toBeTruthy();
			expect(screen.queryByText(oldMill)).toBeNull();
		});

		it.each([
			['a first entry', m.sheet_first_entry, () => typeAll('Ask @[e:ferryman].')],
			[
				'a text for a match',
				m.bar_label,
				async () => {
					await typeOnInn();
					await type(m.bar_label(), 'Ask @[e:ferryman].');
				}
			]
		])(
			'shows a mention that was kept as it is stored by its title, in %s',
			async (_, label, typeIt) => {
				const sent = ask(afterTwoSessions());
				await typeIt();
				await loadAgain();
				expect(value(label())).toBe('Ask @Find the ferryman.');

				await type(label(), 'Ask @Find the ferryman!');
				await fireEvent.click(screen.getByRole('button', { name: m.sheet_add() }));

				await vi.waitFor(() => {
					expect(JSON.stringify(sent)).toContain('"Ask @[e:ferryman]!"');
				});
			}
		);

		it('is named on the lists, which have the focus, once the sheet that opened by itself is closed', async () => {
			ask(afterTwoSessions());
			await typeAll();
			await loadAgain();

			closeSheet();

			expect(await screen.findByText(oldMill)).toBeTruthy();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
			// Nor does coming back to the page open it.
			returnToThePage();
			await tick();
			expect(screen.queryByRole('dialog')).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', 'The Old Mill');
		});

		it('gives the lists the focus once the sheet that opened by itself has saved it', async () => {
			ask(afterTwoSessions());
			await typeAll();
			await loadAgain();

			await fireEvent.click(screen.getByRole('button', { name: m.sheet_add() }));

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
		});

		it('is open again over the panel it was opened beside, whose focus it takes and gives back', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			await loadAgain('ferryman');

			expect(title()).toHaveProperty('value', 'cup');
			closeSheet();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('article'));
			});
		});

		it('is open again at the address of an entity that is not there, where it was opened', async () => {
			ask(withJournal());
			await typeCup('gone');

			await loadAgain('gone');

			expect(title()).toHaveProperty('value', 'cup');
		});

		it('is open again over that panel in a new tab too, which goes there first, as often as it is typed in', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			for (const typed of ['The Cup Ferry', 'The Ferry']) {
				navigation.goto.mockClear();
				loadAt();

				await screen.findByRole('dialog');
				expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/ferryman');
				await type(m.sheet_title(), typed);
				closeSheet();
				expect(await screen.findByRole('article', { name: 'Find the ferryman' })).toBeTruthy();
			}
		});

		it('is open again over the lists in a new tab once the entity it was opened beside is gone', async () => {
			const notebook = withJournal();
			ask(notebook);
			await typeCup('ferryman');
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'ferryman');

			loadAt();

			expect(await screen.findByRole('dialog')).toBeTruthy();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it('is open again over the lists in a new tab that cannot go to that panel', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			loadAt();
			navigation.goto.mockRejectedValue(new Error('no such page'));

			expect(await screen.findByRole('dialog')).toBeTruthy();
			expect(screen.queryByRole('article')).toBeNull();
		});

		it('stays closed in a new tab that the user led to another entity meanwhile', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			loadAt(undefined, 'inn');

			expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
			expect(await screen.findByText(m.entity_not_saved({ title: 'cup' }))).toBeTruthy();
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it("leaves the panel of another entity alone, whose address may be a link's", async () => {
			ask(withJournal());
			await typeAll();
			cleanup();

			renderAt('inn');

			expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
			expect(await screen.findByText(oldMill)).toBeTruthy();
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('is named without a title too', async () => {
			ask(afterTwoSessions());
			await typeAll();
			await type(m.sheet_title(), '');
			await loadAgain();

			closeSheet();

			expect(await screen.findByText(m.first_entry_not_saved())).toBeTruthy();
		});

		it('is sent once more as the same after that, for its own session, when an answer never came', async () => {
			const notebook = afterTwoSessions();
			const first = ask(notebook, lostSaves);
			await typeAll();
			await press(m.sheet_add());
			await screen.findByRole('alert');
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));

			const second = ask(notebook);
			await loadAgain();
			expect(await alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			// Nor is it asked which session, a week later.
			expect(screen.getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			await press(m.sheet_retry());

			await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }), {
				exact: false
			});
			expect(second).toEqual(first);
			expect(localStorage).toHaveLength(0);
		});

		it('is there again as writing on the entity it was for, which can still be left', async () => {
			ask(withJournal());
			await typeOnInn();

			await loadAgain();

			expect(screen.getByRole('dialog', { name: m.sheet_heading_write_on(cup) })).toBeTruthy();
			expect(value(m.bar_label())).toBe('Dark by nine.');
			await press(m.sheet_add_instead());
			expect(value(m.sheet_title())).toBe('cup');
			expect(value(m.sheet_first_entry())).toBe('Dark by nine.');
		});

		it.each([
			['a new entity', oldMill, typeAll],
			['a text for an entity that matches', m.sheet_text_not_saved(cup), typeOnInn]
		])(
			'says of %s that it is not saved on coming back from logging in again',
			async (_, line, typeIt) => {
				let ended = false;
				const sent = ask(withJournal(), () => (ended ? notLoggedIn() : undefined));
				await typeIt();
				ended = true;
				await press(m.sheet_add());
				expect(await alert()).toBe(notSaved(m.login_ended()));

				ended = false;
				login.ended = false;
				await loadAgain();

				expect(await alert()).toBe(notSaved(m.not_saved_unconfirmed()));
				await press(m.sheet_retry());
				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent).toHaveLength(1);
				expect(screen.queryByText(line)).toBeNull();
			}
		);

		describe('once an earlier try turns out to have added an entity', () => {
			/** The Old Mill, added by a try whose answer was lost, and changed since to the Older Mill; gives what is sent. */
			async function changeAfterLoss(notebook = afterTwoSessions(), first?: string) {
				const server = losingFirstAnswer(notebook);
				const sent = ask(notebook, (request) =>
					request.method === 'POST' ? server(request) : undefined
				);
				await typeAll(first);
				await press(m.sheet_add());
				await alert();
				await fireEvent.input(title(), { target: { value: 'The Older Mill' } });
				// Its name says that it is the same request, though what it holds was changed.
				await press(m.sheet_retry());
				await bothTexts();
				return sent;
			}
			const typedVersion = async () =>
				(await bothTexts()).getByRole('group', { name: m.both_yours() }).textContent;

			it('shows both with their list and first entry, also in a page loaded afresh', async () => {
				const notebook = afterTwoSessions();
				await changeAfterLoss(notebook);
				const check = async () => {
					const saved = await savedVersion(m.both_in_notebook());
					for (const part of ['The Old Mill', 'Places', 'Empty.']) expect(saved).toContain(part);
					expect(await typedVersion()).toContain('The Older Mill');
				};
				await check();

				cleanup();
				ask(notebook);
				renderWith(answered);

				await check();
			});

			it('shows a mention in either first entry by its title', async () => {
				await changeAfterLoss(undefined, 'Ask @[e:ferryman].');

				for (const version of [await savedVersion(m.both_in_notebook()), await typedVersion()])
					expect(version).toContain('Ask Find the ferryman.');
			});

			it('adds another entity when the user chooses that', async () => {
				const sent = await changeAfterLoss();

				await press(m.both_add_entity());

				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent[2]).toMatchObject({ title: 'The Older Mill', first_entry: { text: 'Empty.' } });
				expect(sent[2]?.['request_id']).not.toBe(sent[0]?.['request_id']);
				expect(Object.keys(localStorage)).toEqual([]);
			});

			it('adds nothing more and starts afresh when the user throws theirs away', async () => {
				const sent = await changeAfterLoss();

				await press(m.both_leave());

				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent).toHaveLength(2);
				expect(Object.keys(localStorage)).toEqual([]);
				await tapPlus();
				expect(title()).toHaveProperty('value', '');
			});

			it('leaves what is typed in the panel beside it when the user throws theirs away', async () => {
				const notebook = withJournal();
				const server = losingFirstAnswer(notebook);
				ask(notebook, (request) => (request.method === 'POST' ? server(request) : undefined));
				renderAt('inn');
				await screen.findByRole('textbox', { name: m.bar_label() });
				await type(m.bar_label(), 'Dark by nine.');
				await tapPlus();
				await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
				await press(m.sheet_add());
				await alert();
				await fireEvent.input(title(), { target: { value: 'The Older Mill' } });
				await press(m.sheet_retry());
				await bothTexts();

				await press(m.both_leave());

				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(value(m.bar_label())).toBe('Dark by nine.');
			});

			it('still shows both when the browser goes back to the lists, where the sheet stays open', async () => {
				const notebook = withJournal();
				const server = losingFirstAnswer(notebook);
				ask(notebook, (request) => (request.method === 'POST' ? server(request) : undefined));
				const page = renderAt('inn');
				await tapPlus();
				await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
				await press(m.sheet_add());
				await alert();
				await fireEvent.input(title(), { target: { value: 'The Older Mill' } });
				await press(m.sheet_retry());
				await bothTexts();

				leaveFor();
				await page.rerender({ params: inSaltRoad() });

				expect(noChoice()).not.toBeNull();
			});

			it('does not open the choice by itself for what another tab learnt since the page was loaded', async () => {
				ask(afterTwoSessions());
				await typeAll();
				await loadAgain();
				vi.spyOn(document, 'hasFocus').mockReturnValue(false);
				const key = localStorage.key(0) ?? '';
				const kept = JSON.parse(localStorage.getItem(key) ?? '') as Record<string, unknown>;
				const newValue = JSON.stringify({ ...kept, arrived: 'The Old Mill' });
				localStorage.setItem(key, newValue);

				window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

				expect(await alert()).toBe(notSaved(m.not_saved_before({ title: 'The Old Mill' })));
				expect(noChoice()).toBeNull();
			});

			it('adds no entity without a title, which only its own sheet can give it', async () => {
				await changeAfterLoss();
				await closeChoice();
				await fireEvent.input(title(), { target: { value: ' ' } });

				await loadAgain();

				const add = (await bothTexts()).getByRole('button', { name: m.both_add_entity() });
				expect(add).toHaveProperty('disabled', true);
			});

			it('goes back to the sheet on Esc, where everything can still be changed', async () => {
				await changeAfterLoss();

				await closeChoice();

				expect(await alert()).toBe(notSaved(m.not_saved_before({ title: 'The Old Mill' })));
				await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
				await press(m.sheet_add());
				expect((await bothTexts()).getByText(m.both_same())).toBeTruthy();
				expect(screen.queryByRole('button', { name: m.both_add_entity() })).toBeNull();
			});
		});

		it('is thrown away for good on Cancel', async () => {
			ask(afterTwoSessions());
			await typeAll();

			await press(m.sheet_cancel());

			expect(localStorage).toHaveLength(0);
			cleanup();
			renderWith(answered);
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
		});

		it('is hidden from another user who logs in, sheet and all, and is there again for its own', async () => {
			const notebook = afterTwoSessions();
			const { user, members } = notebook;
			ask(notebook);
			await typeAll();
			notebook.user = {
				id: 'user-joost',
				name: 'Joost',
				subject: 'subject-j',
				preferred_username: 'joost',
				is_admin: false,
				notebook_has_admin: false
			};
			notebook.members = [
				{ id: 'joost', name: 'Joost', user_id: 'user-joost', waits_for: null, archived: false }
			];

			returnToThePage();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(screen.queryByText(oldMill)).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
			await type(m.sheet_title(), 'The Ferry');
			(sheet() as HTMLDialogElement).close();
			Object.assign(notebook, { user, members });
			returnToThePage();
			expect(await screen.findByText(oldMill)).toBeTruthy();
			expect(localStorage).toHaveLength(2);
		});

		it('is not sent, and says why, when another tab logged in as someone else', async () => {
			const notebook = afterTwoSessions();
			const sent = ask(notebook);
			await typeAll();
			notebook.user = {
				id: 'user-joost',
				name: 'Joost',
				subject: 'subject-j',
				preferred_username: 'joost',
				is_admin: false,
				notebook_has_admin: false
			};

			await press(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_another_user()));
			expect(sent).toEqual([]);
			expect(title()).toHaveProperty('value', 'The Old Mill');
		});

		it('is sent on Retry, on an entity that matches too, when the server could not be asked who is logged in', async () => {
			let out = false;
			const sent = ask(withJournal(), ({ url }) =>
				out && url.endsWith('/api/me') ? Promise.reject(new TypeError()) : undefined
			);
			await typeOnInn();
			out = true;
			await press(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.server_unreachable()));
			expect(sent).toEqual([]);

			out = false;
			await press(m.sheet_retry());

			expect(await screen.findByText(m.text_added({ ...cup, number: 2 }))).toBeTruthy();
		});

		it('leaves the screen when the user logs out, and stays in the browser', async () => {
			ask(afterTwoSessions());
			await typeAll();

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('dialog')).toBeNull();
			expect(screen.queryByText(oldMill)).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('no longer says to the next user what the one before added', async () => {
			const notebook = afterTwoSessions();
			ask(notebook);
			await typeOldMill();
			await press(m.sheet_add());
			await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
			// Joost is not part of the campaign.
			notebook.user = {
				id: 'user-joost',
				name: 'Joost',
				subject: 'subject-j',
				preferred_username: 'joost',
				is_admin: false,
				notebook_has_admin: false
			};
			notebook.campaigns = [];

			returnToThePage();

			await screen.findByText(m.in_no_campaign());
			expect(
				screen.queryByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
			).toBeNull();
		});

		it.each([
			['an entity', () => typeAll(), /Added “The Old Mill”/],
			['a text for another one', () => typeOnInn(), /Added to the journal/]
		])(
			'says nothing to the next user of %s that was still being saved, and leaves their sheet open',
			async (_, typed, said) => {
				const notebook = withJournal();
				const answer = Promise.withResolvers<undefined>();
				const sent = ask(notebook, ({ method }) =>
					method === 'POST' ? answer.promise : undefined
				);
				await typed();
				await press(m.sheet_add());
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
				notebook.members = [
					{ id: 'joost', name: 'Joost', user_id: 'user-joost', waits_for: null, archived: false }
				];
				returnToThePage();
				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				await tapPlus();

				answer.resolve(undefined);

				await vi.waitFor(() => {
					expect(localStorage).toHaveLength(0);
				});
				await tick();
				expect(screen.queryByText(said)).toBeNull();
				expect(sheet()).toBeTruthy();
			}
		);

		it('waits for another list when its own is gone, with all that was typed', async () => {
			const notebook = afterTwoSessions();
			ask(notebook);
			await typeAll();
			notebook.lists = notebook.lists.filter(({ id }) => id !== 'places');

			await loadAgain();

			expect(list()).toHaveProperty('value', '');
			expect(value(m.sheet_first_entry())).toBe('Empty.');
			expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);
		});

		it('can go into a new entity once the one it was for is gone', async () => {
			const notebook = withJournal();
			const sent = ask(notebook);
			await typeOnInn();
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

			await loadAgain();
			await press(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_match_gone(cup)));
			await press(m.sheet_add_instead());
			await press(m.sheet_add());

			await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
			expect(sent[1]).toMatchObject({ first_entry: { text: 'Dark by nine.' } });
		});

		it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
			vi.stubGlobal('localStorage', undefined);
			let down = true;
			ask(saltRoad(), ({ method }) =>
				method === 'POST' && down ? new Response(null, { status: 503 }) : undefined
			);

			await typeOldMill();

			expect(within(screen.getByRole('dialog')).getByText(m.text_not_kept())).toBeTruthy();
			await press(m.sheet_add());
			// Nor does it say here that the text is kept.
			expect(await alert()).toBe(`${m.sheet_not_saved()} ${m.server_error({ status: 503 })}`);
			down = false;
			await press(m.sheet_retry());
			expect(
				await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
			).toBeTruthy();
		});

		it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
			let silent = false;
			ask(afterTwoSessions(), () => (silent ? new Promise(() => undefined) : undefined));
			await typeAll();
			const key = localStorage.key(0) ?? '';
			localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('Empty.', 'Empty now.'));
			silent = true;

			returnToThePage();
			flushSync();

			expect(value(m.sheet_first_entry())).toBe('Empty now.');
		});

		it.each([
			['an entity', () => typeAll()],
			['a text for another one', () => typeOnInn()]
		])(
			'shows what another tab saved, and sends nothing, when that was %s and came first',
			async (_, typed) => {
				const notebook = withJournal();
				let saves = false;
				const sent = ask(notebook, ({ url }) => {
					if (!saves || !url.endsWith('/api/me')) return undefined;
					saves = false;
					renameInn(notebook, 'The Sweet Cup');
					const key = localStorage.key(0) ?? '';
					localStorage.removeItem(key);
					window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
					return undefined;
				});
				await typed();
				vi.spyOn(document, 'hasFocus').mockReturnValue(false);
				saves = true;

				await press(m.sheet_add());

				// The campaign is read again.
				expect(await screen.findByText('The Sweet Cup')).toBeTruthy();
				expect(sent).toEqual([]);
				expect(title()).toHaveProperty('value', '');
				expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull();
				expect(screen.getByRole('button', { name: m.sheet_add() })).toBeTruthy();
			}
		);

		it('follows what another tab types, and that it was saved there', async () => {
			ask(afterTwoSessions());
			await typeAll();
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			const key = localStorage.key(0) ?? '';
			const newValue = (localStorage.getItem(key) ?? '').replace('Empty.', 'Empty now.');
			localStorage.setItem(key, newValue);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(() => {
				expect(value(m.sheet_first_entry())).toBe('Empty now.');
			});
			localStorage.removeItem(key);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
			await vi.waitFor(() => {
				expect(value(m.sheet_first_entry())).toBe('');
			});
			(sheet() as HTMLDialogElement).close();
			expect(screen.queryByText(oldMill)).toBeNull();
		});
	});
});
