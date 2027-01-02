// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Which session a text in the panel's bar goes into, and when the page asks.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { addSession, renumber, type Notebook } from '../../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../../tests/support/dialog.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import {
	keptKeys,
	notSaved,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	alert,
	duringSession2,
	field,
	open,
	press,
	setUpWriting,
	state,
	tearDownWriting,
	type,
	write
} from '../../../../tests/support/page-writing.ts';
import { noSuchList, noSuchSession, sessionMovedOn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	/** A new entry asks. */
	const aWeekLater = () => vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
	const asksFor = (number: number) =>
		screen.findByRole('button', { name: m.session_add({ number }) });

	describe('a while after the latest session', () => {
		beforeEach(aWeekLater);

		/** A notebook, and what has another user's session of last week be there as the first text arrives. */
		function withSessionThatIsOver(): [Notebook, () => undefined] {
			const notebook = withJournal();
			let first = true;
			return [
				notebook,
				() => {
					if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
					first = false;
					return undefined;
				}
			];
		}

		it('asks, and adds to that session once told to, in every panel and for 20 hours', async () => {
			const { sent, rerender } = open(withJournal());
			await type('Dark by nine.');
			expect(screen.getByRole<HTMLButtonElement>('button', { name: m.bar_send() }).disabled).toBe(
				true
			);

			await press(m.session_add({ number: 2 }));
			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toMatchObject([{ session_id: 'second' }]);
			leaveFor('ferryman');
			await rerender({ params: inSaltRoad('ferryman') });
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			vi.setSystemTime(new Date(2026, 11, 31, 16, 0));
			vi.advanceTimersByTime(60_000);
			expect(await asksFor(2)).toBeTruthy();
		});

		it('does not ask again once the page is loaded afresh, and starts the session then', async () => {
			const notebook = withJournal();
			const { unmount } = open(notebook);
			await asksFor(2);
			await press(m.session_start({ number: 3 }));
			unmount();

			const { sent } = open(notebook);
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			await write('Dark by nine.');

			await vi.waitFor(() => {
				expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
			});
		});

		it('asks another user who logs in, and forgets the answer of the one before', async () => {
			const notebook = withJournal();
			open(notebook);
			await fireEvent.click(await asksFor(2));
			expect(keptKeys()).toHaveLength(1);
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

			expect(await asksFor(2)).toBeTruthy();
			expect(keptKeys()).toHaveLength(0);
		});

		it('keeps the answer while it is open in a browser that refuses storage', async () => {
			vi.stubGlobal('localStorage', undefined);
			open(withJournal());

			await fireEvent.click(await asksFor(2));

			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));
		});

		it('starts the next session with the text once told to', async () => {
			const { sent } = open(withJournal());
			await type('Dark by nine.');

			await press(m.session_start({ number: 3 }));
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			await press(m.bar_send());

			expect(
				await screen.findByRole('button', { name: m.session_name({ number: 3 }) })
			).toBeTruthy();
			expect(sent).toMatchObject([{ start: { follows: 'second', date: '2026-12-30' } }]);
			expect(state()).toBe(m.bar_added({ number: 3 }));
		});

		it('adds to the session another user started since the campaign was read', async () => {
			const notebook = withJournal();
			const { sent } = open(notebook);
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(sent).toMatchObject([{ session_id: 'started-3' }]);
			});
			expect(sent[0]).not.toHaveProperty('start');
		});

		it('starts the session without reading the campaign again once the login has ended', async () => {
			const notebook = withJournal();
			const { sent } = open(notebook);
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');
			login.ended = true;

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
			});
		});

		it('says so when another user started that session while the text was on its way', async () => {
			const notebook = withJournal();
			open(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added_was_there({ number: 3 }));
			});
		});

		it.each([
			['add to', m.session_add({ number: 3 }), 3, { session_id: 'started-3' }],
			['start', m.session_start({ number: 4 }), 4, { start: { follows: 'started-3' } }]
		])(
			'keeps a text whose start finds a session that is over, and asks which to %s',
			async (_, answer, number, goesInto) => {
				const { sent } = open(...withSessionThatIsOver());
				await type('Dark by nine.');
				await press(m.session_start({ number: 3 }));

				await press(m.bar_send());

				expect(await asksFor(3)).toBeTruthy();
				expect(alert()).toBe(notSaved(m.not_saved_which_session()));
				expect((await field()).value).toBe('Dark by nine.');
				expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
				// As a click or a key does in a browser; the button then goes with the focus on it.
				screen.getByRole('button', { name: answer }).focus();
				await press(answer);
				expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
				expect(document.activeElement).toBe(await field());
				await press(m.bar_send());
				await vi.waitFor(() => {
					expect(state()).toBe(m.bar_added({ number }));
				});
				expect(sent[1]).toMatchObject({ ...goesInto, request_id: sent[0]?.['request_id'] });
			}
		);

		it('goes on saying anything else that is wrong once the question is answered', async () => {
			const why = notSaved(m.not_saved_no_mention_list());
			duringSession2();
			open(withJournal(), () => noSuchList());
			await write('Dark by nine.');
			await vi.waitFor(() => {
				expect(alert()).toBe(why);
			});
			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			await fireEvent.input(await field(), { target: { value: 'Dark by ten.' } });

			await fireEvent.click(await asksFor(2));

			expect(alert()).toBe(why);
		});

		it('does not ask about a text it sends again, which has its session', async () => {
			duringSession2();
			let first = true;
			const { sent } = open(withJournal(), () => {
				if (!first) return undefined;
				first = false;
				return new Response(null, { status: 503 });
			});
			await write('Dark by nine.');
			await within(screen.getByRole('article')).findByRole('alert');

			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			await press(m.sheet_retry());

			expect(await asksFor(2)).toBeTruthy();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('has the session sheet follow the answer', async () => {
			const takeAway = standInForDialogs();
			open(withJournal());
			await fireEvent.click(await asksFor(2));

			await press(m.session_name({ number: 2 }));

			expect(screen.getByText(m.session_takes_entries())).toBeTruthy();
			cleanup();
			takeAway();
		});

		describe('and the sessions get other numbers once the user answered', () => {
			it.each([
				{
					chosen: m.session_add({ number: 2 }),
					first: 0,
					number: 1,
					words: m.bar_renumbered({ before: 2, number: 1 }),
					goesInto: { session_id: 'second' }
				},
				{
					chosen: m.session_start({ number: 3 }),
					first: 2,
					number: 4,
					words: m.bar_next_renumbered({ number: 4 }),
					goesInto: { start: { follows: 'second' } }
				}
			])(
				'goes on with “$chosen” as session $number, asks nothing, and says so until then',
				async ({ chosen, first, number, words, goesInto }) => {
					const notebook = withJournal();
					const { sent } = open(notebook);
					await type('Dark by nine.');
					await press(chosen);
					renumber(notebook, first);

					returnToThePage();

					expect(await screen.findByText(words)).toBeTruthy();
					expect((await field()).placeholder).toBe(m.bar_placeholder({ number }));
					expect(screen.queryByRole('button', { name: m.session_add({ number }) })).toBeNull();
					await press(m.bar_send());
					await vi.waitFor(() => {
						expect(state()).toBe(m.bar_added({ number }));
					});
					expect(sent).toMatchObject([goesInto]);
					expect(screen.queryByText(words)).toBeNull();
				}
			);

			it('says it to a page loaded later, in the sheet that adds an entity too', async () => {
				const notebook = withJournal();
				const { unmount } = open(notebook);
				await fireEvent.click(await asksFor(2));
				unmount();
				renumber(notebook, 4);
				open(notebook);
				expect(await screen.findByText(m.bar_renumbered({ before: 2, number: 5 }))).toBeTruthy();

				const sheet = await openAddSheet();

				const inSheet = await sheet.findByText(m.sheet_session_was({ number: 5, before: 2 }));
				expect(inSheet).toBeTruthy();
			});

			it('says it once the answer to a text is the first to tell', async () => {
				const notebook = withJournal();
				open(notebook);
				await type('Dark by nine.');
				await press(m.session_add({ number: 2 }));
				renumber(notebook, 2);

				await press(m.bar_send());

				expect(await screen.findByText(m.bar_renumbered({ before: 2, number: 3 }))).toBeTruthy();
				expect(state()).toBe(m.bar_added({ number: 3 }));
				expect(screen.getByRole('button', { name: m.session_name({ number: 3 }) })).toBeTruthy();
			});

			it('says it in place of where a text went before, also once it was told', async () => {
				const notebook = withJournal();
				open(notebook);
				await type('Dark by nine.');
				await press(m.session_add({ number: 2 }));
				await press(m.bar_send());
				await vi.waitFor(() => {
					expect(state()).toBe(m.bar_added({ number: 2 }));
				});
				renumber(notebook, 0);

				returnToThePage();

				const told = await screen.findByText(m.bar_renumbered({ before: 2, number: 1 }));
				expect(state()).toBe('');
				const sheet = await openAddSheet();
				await fireEvent.input(sheet.getByRole('textbox', { name: m.sheet_title() }), {
					target: { value: 'The Old Mill' }
				});
				await fireEvent.input(sheet.getByRole('textbox', { name: m.sheet_first_entry() }), {
					target: { value: 'Empty.' }
				});
				await fireEvent.click(sheet.getByRole('button', { name: m.sheet_add() }));
				await vi.waitFor(() => {
					expect(told.textContent.trim()).toBe('');
				});
				expect(state()).toBe('');
			});

			it('asks about a session that another user started since, by its new number', async () => {
				const notebook = withJournal();
				open(notebook);
				await fireEvent.click(await asksFor(2));
				renumber(notebook, 0);
				addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');

				returnToThePage();

				// Its number is the one that the user chose, and it is not the session they chose.
				await vi.waitFor(() => {
					expect(screen.getByRole('button', { name: m.session_start({ number: 3 }) })).toBeTruthy();
				});
				expect(await asksFor(2)).toBeTruthy();
				expect(screen.getByRole('button', { name: m.session_name({ number: 2 }) })).toBeTruthy();
			});
		});

		/** ＋ tapped beside the open panel, and the sheet it opens. */
		async function openAddSheet() {
			await press(m.add_entity());
			return within(screen.getByRole('dialog', { name: m.sheet_heading() }));
		}

		it.each([
			[m.session_add({ number: 2 }), 2, true],
			[m.session_start({ number: 3 }), 3, false]
		])(
			'has the bar and the session sheet follow the answer “%s” given in the sheet that adds an entity',
			async (answer, number, intoLatest) => {
				open(withJournal());
				await asksFor(2);
				const sheet = await openAddSheet();

				await fireEvent.click(sheet.getByRole('button', { name: answer }));

				expect(screen.queryByRole('button', { name: answer })).toBeNull();
				expect(sheet.getByText(m.sheet_session({ number }))).toBeTruthy();
				expect((await field()).placeholder).toBe(m.bar_placeholder({ number }));
				await press(m.sheet_cancel());
				await press(m.session_name({ number: 2 }));
				expect(screen.queryByText(m.session_takes_entries()) !== null).toBe(intoLatest);
			}
		);

		it('has the sheet that adds an entity follow the answer given in the bar', async () => {
			open(withJournal());
			await fireEvent.click(await asksFor(2));

			const sheet = await openAddSheet();

			expect(sheet.getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			expect(sheet.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
		});

		it('asks nowhere once the next session is started from the session sheet', async () => {
			open(withJournal());
			await asksFor(2);
			await press(m.session_name({ number: 2 }));
			const inDialog = (name: string) =>
				fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
			await inDialog(m.session_start({ number: 3 }));
			await inDialog(m.session_start({ number: 3 }));

			await vi.waitFor(async () => {
				expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			});
			expect(screen.queryByRole('dialog')).toBeNull();
			const sheet = await openAddSheet();
			expect(sheet.getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
		});
	});

	it('asks in a panel that stays open past the moment, and sends nothing before the answer', async () => {
		const { sent } = open(withJournal());
		await type('Dark by nine.');
		vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

		await press(m.bar_send());

		expect(await asksFor(2)).toBeTruthy();
		expect(alert()).toBe(notSaved(m.not_saved_which_session()));
		expect((await field()).value).toBe('Dark by nine.');
		await press(m.session_add({ number: 2 }));
		expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		expect(sent).toEqual([]);
	});

	it.each([
		['the campaign has moved on', true],
		['its session is gone', false]
	])('names the session it goes into now when %s', async (_, moved) => {
		const notebook = withJournal();
		let first = true;
		const { sent } = open(notebook, () => {
			if (!first) return undefined;
			first = false;
			const latest = addSession(notebook, '2026-12-23');
			return moved ? sessionMovedOn(latest) : noSuchSession();
		});

		await write('Dark by nine.');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_moved_on({ number: 3 })));
		});
		await press(m.bar_send());
		await vi.waitFor(() => {
			expect(state()).toBe(m.bar_added({ number: 3 }));
		});
		expect(sent[1]).toMatchObject({ session_id: 'started-3', request_id: sent[0]?.['request_id'] });
	});
});
