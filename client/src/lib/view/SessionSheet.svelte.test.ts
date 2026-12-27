// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { createApi, type Session } from '#lib/api/client.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { sessionMovedOn } from '../../../tests/support/problems.ts';
import { SessionStart } from '#lib/session-start.svelte.ts';
import { shownDate } from './dates.ts';
import SessionSheet from './SessionSheet.svelte';
import type { SessionView } from './types.ts';

const third: SessionView = { number: 3, date: '2026-12-05' };

/** What every sheet gets: on session 3 a while later, with no start asked about. */
const given = () => ({
	session: third,
	next: 4,
	follows: 'third',
	start: undefined,
	today: '2026-12-21',
	takesEntries: true,
	onstart: vi.fn(),
	oncancel: vi.fn(),
	onclose: vi.fn()
});

describe('the session sheet', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		takeAway();
	});

	function sheet(
		props: {
			session?: SessionView;
			today?: string;
			takesEntries?: boolean;
			onstart?: () => void;
			onclose?: () => void;
		} = {}
	): HTMLElement {
		render(SessionSheet, { ...given(), ...props });
		return screen.getByRole('dialog', { name: m.session_name({ number: 3 }) });
	}

	it("is named by the session's number and shows its date", () => {
		sheet();

		expect(screen.getByText(shownDate('2026-12-05'))).toBeTruthy();
	});

	it("says today beside a date that is the phone's today, and only then", () => {
		sheet({ today: '2026-12-05' });

		expect(screen.getByText(m.session_date_today({ date: shownDate('2026-12-05') }))).toBeTruthy();
	});

	it('shows the title of a session that has one', () => {
		sheet({ session: { ...third, title: 'Fog over the ferry' } });

		expect(screen.getByText('Fog over the ferry')).toBeTruthy();
	});

	// A title is empty or, as the API gives one that was never set, null.
	it.each([[''], [null]])('shows no title for a session whose title is %j', (title) => {
		const { container } = render(SessionSheet, {
			...given(),
			session: { ...third, title },
			takesEntries: false
		});

		expect(container.ownerDocument.querySelectorAll('dialog p')).toHaveLength(1);
	});

	it('says that new entries go into the session when they do', () => {
		sheet();

		expect(screen.getByText(m.session_takes_entries())).toBeTruthy();
	});

	it('says nothing of new entries when they would not go into it', () => {
		sheet({ takesEntries: false });

		expect(screen.queryByText(m.session_takes_entries())).toBeNull();
	});

	it('closes on Close, and says so', async () => {
		const onclose = vi.fn();
		const dialog = sheet({ onclose });

		await fireEvent.click(screen.getByRole('button', { name: m.session_close() }));

		expect(dialog.hasAttribute('open')).toBe(false);
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('offers no Start when its caller can start none', () => {
		render(SessionSheet, { ...given(), onstart: undefined });

		expect(screen.getAllByRole('button').map((each) => each.textContent.trim())).toEqual([
			m.session_close()
		]);
	});

	it('asks once before it starts the next session, with Cancel focused', async () => {
		sheet();

		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));

		expect(
			screen.getByRole('dialog', { name: m.session_start_question({ number: 4 }) })
		).toBeTruthy();
		expect(screen.getByText(m.session_start_warning({ number: 4 }))).toBeTruthy();
		expect(document.activeElement).toBe(
			screen.getByRole('button', { name: m.session_start_cancel() })
		);
	});

	it('goes back to the session on Cancel, with Start focused again', async () => {
		const onstart = vi.fn();
		const onclose = vi.fn();
		sheet({ onstart, onclose });
		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));

		await fireEvent.click(screen.getByRole('button', { name: m.session_start_cancel() }));

		expect(screen.getByRole('dialog', { name: m.session_name({ number: 3 }) })).toBeTruthy();
		const start = screen.getByRole('button', { name: m.session_start({ number: 4 }) });
		expect(document.activeElement).toBe(start);
		expect(onstart).not.toHaveBeenCalled();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('says the start once it is confirmed, and only then, and leaves closing to its caller', async () => {
		const onstart = vi.fn();
		const onclose = vi.fn();
		const dialog = sheet({ onstart, onclose });
		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));

		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));

		expect(onstart).toHaveBeenCalledOnce();
		expect(dialog.hasAttribute('open')).toBe(true);
		expect(onclose).not.toHaveBeenCalled();
	});

	it('keeps asking about the session it was asked about when a later one comes', async () => {
		const onstart = vi.fn();
		const start = new SessionStart('third', 4);
		const { rerender } = render(SessionSheet, { ...given(), start, onstart });

		await rerender({ session: { number: 4, date: '2026-12-21' }, next: 5, follows: 'fourth' });

		expect(
			screen.getByRole('dialog', { name: m.session_start_question({ number: 4 }) })
		).toBeTruthy();
		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));
		expect(onstart).toHaveBeenCalledExactlyOnceWith(start);
	});

	it('goes back to the session when its caller can no longer start one, with Close focused', async () => {
		const { rerender } = render(SessionSheet, {
			...given(),
			start: new SessionStart('third', 4)
		});
		expect(
			screen.getByRole('dialog', { name: m.session_start_question({ number: 4 }) })
		).toBeTruthy();

		await rerender({ next: undefined, onstart: undefined });

		expect(screen.getByRole('dialog', { name: m.session_name({ number: 3 }) })).toBeTruthy();
		expect(screen.getAllByRole('button')).toEqual([document.activeElement]);
	});

	it('is on its question at once with no session, and Cancel then closes it', async () => {
		const onclose = vi.fn();
		render(SessionSheet, {
			...given(),
			session: undefined,
			next: 1,
			follows: null,
			start: new SessionStart(null, 1),
			takesEntries: false,
			onclose
		});
		expect(
			screen.getByRole('dialog', { name: m.session_start_question({ number: 1 }) })
		).toBeTruthy();

		await fireEvent.click(screen.getByRole('button', { name: m.session_start_cancel() }));

		expect(onclose).toHaveBeenCalledOnce();
	});

	describe('while the start is saved, and after', () => {
		const fourth: Session = {
			id: 'fourth',
			number: 4,
			date: '2026-12-21',
			title: null,
			asks_from: '2026-12-22T15:00:00.000Z'
		};

		/** The sheet with its Start confirmed, while the caller's save waits for `answer`. */
		async function confirmed(notStarted?: string) {
			const answer = Promise.withResolvers<Response>();
			const api = createApi({ baseUrl: 'http://api.test', fetch: () => answer.promise });
			const start = new SessionStart('third', 4);
			const onclose = vi.fn();
			let sending: Promise<unknown> = Promise.resolve();
			const page = render(SessionSheet, {
				...given(),
				start,
				notStarted,
				onstart: (each: SessionStart) => {
					sending = each.send(api, 'salt-road');
				},
				onclose
			});
			const button = screen.getByRole('button', { name: m.session_start({ number: 4 }) });
			button.focus();
			await fireEvent.click(button);
			return {
				...page,
				onclose,
				button,
				settle: async (response: Response) => {
					answer.resolve(response);
					await sending;
					await tick();
				}
			};
		}

		it('says that it saves, and stays open with what cannot be called back', async () => {
			const { button, onclose } = await confirmed();

			expect(screen.getByRole('status').textContent.trim()).toBe(m.sheet_saving());
			expect(screen.getByRole('button', { name: m.session_start_cancel() })).toHaveProperty(
				'disabled',
				true
			);
			expect(document.activeElement).toBe(button);
			expect(button.getAttribute('aria-disabled')).toBe('true');
			const escape = new KeyboardEvent('keydown', {
				key: 'Escape',
				bubbles: true,
				cancelable: true
			});
			button.dispatchEvent(escape);
			expect(escape.defaultPrevented).toBe(true);
			expect(onclose).not.toHaveBeenCalled();
		});

		it('says why it was not saved, and offers Retry in its place', async () => {
			const { button, settle } = await confirmed('The server did not answer.');

			await settle(new Response(null, { status: 502 }));

			expect(screen.getByRole('alert').textContent.replaceAll(/\s+/g, ' ').trim()).toBe(
				`${m.sheet_not_saved()} The server did not answer.`
			);
			expect(screen.getByRole('button', { name: m.sheet_retry() })).toBe(button);
			expect(document.activeElement).toBe(button);
		});

		it('shows a session that was there already, and does not say that it was started now', async () => {
			const { rerender, settle } = await confirmed();

			await settle(Response.json({ position: 'p', data: fourth }));
			await rerender({ session: fourth, next: undefined });

			expect(screen.getByRole('dialog', { name: m.session_name({ number: 4 }) })).toBeTruthy();
			expect(screen.getByRole('alert').textContent).toBe(m.session_was_there({ number: 4 }));
			expect(document.activeElement).toBe(screen.getByRole('button', { name: m.session_close() }));
			expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
		});

		it.each([
			[fourth, m.session_name({ number: 4 }), m.session_moved_on()],
			[null, m.session_none(), m.session_moved_on_none()]
		])(
			'shows what the campaign has now when nothing was started: %j',
			async (latest, name, said) => {
				const { rerender, settle } = await confirmed();

				await settle(sessionMovedOn(latest));
				await rerender({ session: latest ?? undefined });

				expect(screen.getByRole('dialog', { name })).toBeTruthy();
				expect(screen.getByRole('alert').textContent).toBe(said);
			}
		);
	});
});
