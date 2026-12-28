// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The sheet that shows the latest session and starts the next one.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownDate } from '#lib/view/dates.ts';
import {
	addSession,
	afterTwoSessions,
	entry,
	saltRoad,
	serving,
	type Notebook
} from '../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import {
	answered,
	renderAt,
	renderWith,
	returnToThePage,
	setUp,
	tearDown,
	withJournal
} from '../../../tests/support/page.ts';
import { notAMember, notLoggedIn } from '../../../tests/support/problems.ts';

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

	describe('the latest session', () => {
		let takeAway: () => void;
		beforeEach(() => {
			takeAway = standInForDialogs();
			vi.useFakeTimers({ toFake: ['Date'] });
		});
		afterEach(() => {
			cleanup();
			takeAway();
			vi.useRealTimers();
		});

		/** Opens the latest session's sheet at a moment, and gives what the server holds. */
		async function openSession(
			at: string | Date,
			notebook = afterTwoSessions()
		): Promise<Notebook> {
			vi.stubGlobal('fetch', serving(notebook));
			vi.setSystemTime(at);
			renderWith(answered);
			await fireEvent.click(
				await screen.findByRole('button', { name: m.session_name({ number: 2 }) })
			);
			return notebook;
		}

		it("names the campaign's latest session on the bar, whose button opens its sheet", async () => {
			await openSession('2026-12-24T15:29:00.000Z');

			const sheet = within(screen.getByRole('dialog', { name: m.session_name({ number: 2 }) }));
			expect(sheet.getByText('Fog over the ferry')).toBeTruthy();
			expect(sheet.getByText(shownDate('2026-12-23'))).toBeTruthy();
			expect(sheet.getByText(m.session_takes_entries())).toBeTruthy();

			await fireEvent.click(sheet.getByRole('button', { name: m.session_close() }));
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('shows a user without a member no button while the campaign has no session', async () => {
			vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
			renderWith(answered);

			await screen.findByText('Find the ferryman');
			expect(screen.queryByRole('button', { name: /session/i })).toBeNull();
		});

		it('shows the session to a user without a member too, and no Start', async () => {
			vi.stubGlobal('fetch', serving({ ...afterTwoSessions(), members: [] }));
			renderWith(answered);

			await fireEvent.click(
				await screen.findByRole('button', { name: m.session_name({ number: 2 }) })
			);
			expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
		});

		it('no longer says in an open sheet what stopped being true while the user was away', async () => {
			// Local time, as the phone's date is.
			await openSession(new Date(2026, 11, 23, 20, 0));
			const today = m.session_date_today({ date: shownDate('2026-12-23') });
			expect(screen.getByText(today)).toBeTruthy();
			vi.setSystemTime(new Date(2026, 11, 26, 20, 0));

			returnToThePage();
			flushSync();

			expect(screen.queryByText(today)).toBeNull();
			expect(screen.getByText(shownDate('2026-12-23'))).toBeTruthy();
			expect(screen.queryByText(m.session_takes_entries())).toBeNull();
		});

		it('looks at the clock as the sheet opens, on a page that was read days before', async () => {
			// Local time, as the phone's date is.
			vi.stubGlobal('fetch', serving(afterTwoSessions()));
			vi.setSystemTime(new Date(2026, 11, 23, 20, 0));
			renderWith(answered);
			const button = await screen.findByRole('button', { name: m.session_name({ number: 2 }) });
			vi.setSystemTime(new Date(2026, 11, 26, 20, 0));

			await fireEvent.click(button);

			const sheet = within(screen.getByRole('dialog'));
			expect(sheet.getByText(shownDate('2026-12-23'))).toBeTruthy();
			expect(sheet.queryByText(m.session_takes_entries())).toBeNull();
		});

		it('shows a session another user started at its next read, in the open sheet too', async () => {
			const notebook = await openSession('2026-12-30T20:00:00.000Z');
			notebook.sessions = [
				...notebook.sessions,
				{
					id: 'third',
					number: 3,
					date: '2026-12-30',
					title: null,
					asks_from: '2026-12-31T15:00:00.000Z'
				}
			];

			returnToThePage();

			const sheet = within(
				await screen.findByRole('dialog', { name: m.session_name({ number: 3 }) })
			);
			expect(sheet.getByText(m.session_takes_entries())).toBeTruthy();
			// The dialog hides the page from the accessibility tree in a browser, not in jsdom.
			expect(screen.getByRole('button', { name: m.session_name({ number: 3 }) })).toBeTruthy();
		});

		it('closes the sheet for good when a read finds no session, and gives its focus to the lists', async () => {
			const notebook = afterTwoSessions();
			notebook.members = [];
			await openSession('2026-12-24T12:00:00.000Z', notebook);
			const { sessions } = notebook;
			screen.getByRole('button', { name: m.session_close() }).focus();
			// As after a backup was put back.
			notebook.sessions = [];

			returnToThePage();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
			notebook.sessions = sessions;
			returnToThePage();
			await screen.findByRole('button', { name: m.session_name({ number: 2 }) });
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('takes the session off the screen when the user logs out', async () => {
			await openSession('2026-12-24T12:00:00.000Z');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('dialog')).toBeNull();
			expect(screen.queryByRole('button', { name: /^Session/ })).toBeNull();
		});
	});
});

describe('starting a session on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
		vi.useFakeTimers({ toFake: ['Date'] });
		// Local time, as the phone's date is.
		vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
		tearDown();
	});

	// The dialog hides the page from the accessibility tree in a browser, not in jsdom.
	const inBar = (name: string) => within(screen.getByRole('banner')).findByRole('button', { name });
	const sheet = () => within(screen.getByRole('dialog'));
	const press = (name: string) => fireEvent.click(sheet().getByRole('button', { name }));
	const heading = () => sheet().getByRole('heading').textContent;

	/**
	 * The page of a server that holds `notebook`, with the bar's button tapped and
	 * the question on the screen; and the starts the server is sent.
	 */
	async function ask(
		notebook: Notebook,
		answer: () => Response | undefined | Promise<Response | undefined> = () => undefined
	): Promise<unknown[]> {
		const sent: unknown[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') {
				sent.push(await request.clone().json());
				const instead = await answer();
				if (instead) return instead;
			}
			return server(request);
		});
		renderWith(answered);
		const latest = notebook.sessions.at(-1);
		const next = notebook.campaigns[0]?.next_session_number ?? 0;
		await fireEvent.click(
			await inBar(
				latest ? m.session_name({ number: latest.number }) : m.session_start({ number: next })
			)
		);
		if (latest) await press(m.session_start({ number: next }));
		expect(heading()).toBe(m.session_start_question({ number: next }));
		return sent;
	}

	it("starts the session after the latest one on the phone's date, closes, and shows it", async () => {
		const sent = await ask(afterTwoSessions());

		await press(m.session_start({ number: 3 }));

		await inBar(m.session_name({ number: 3 }));
		expect(sent).toEqual([{ follows: 'second', date: '2026-12-30' }]);
		expect(screen.queryByRole('dialog')).toBeNull();
		// Read again since: the next one is offered by its own number.
		await fireEvent.click(await inBar(m.session_name({ number: 3 })));
		expect(
			await sheet().findByRole('button', { name: m.session_start({ number: 4 }) })
		).toBeTruthy();
		expect(sheet().getByText(m.session_date_today({ date: shownDate('2026-12-30') }))).toBeTruthy();
		expect(sheet().queryByRole('alert')).toBeNull();
	});

	it('starts the first session from the bar of a campaign without one', async () => {
		const sent = await ask(saltRoad());

		await press(m.session_start({ number: 1 }));

		await inBar(m.session_name({ number: 1 }));
		expect(sent).toEqual([{ follows: null, date: '2026-12-30' }]);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('shows the session it started and no number for the next one when the campaign cannot be read after it', async () => {
		let down = false;
		const notebook = afterTwoSessions();
		const server = serving(notebook, () =>
			down ? new Response(null, { status: 503 }) : undefined
		);
		vi.stubGlobal('fetch', async (request: Request) => {
			const response = await server(request);
			if (request.method === 'POST') down = true;
			return response;
		});
		renderWith(answered);
		await fireEvent.click(await inBar(m.session_name({ number: 2 })));
		await press(m.session_start({ number: 3 }));
		await press(m.session_start({ number: 3 }));

		await fireEvent.click(await inBar(m.session_name({ number: 3 })));

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(sheet().queryByRole('button', { name: /^Start/ })).toBeNull();
	});

	it('sends what was asked about when another user started that session meanwhile, and claims nothing', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		addSession(notebook, '2026-12-29');
		returnToThePage();
		await inBar(m.session_name({ number: 3 }));
		expect(heading()).toBe(m.session_start_question({ number: 3 }));

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_was_there({ number: 3 }));
		expect(sent).toEqual([{ follows: 'second', date: '2026-12-30' }]);
		expect(heading()).toBe(m.session_name({ number: 3 }));
		expect(sheet().getByText(shownDate('2026-12-29'))).toBeTruthy();
		expect(
			await sheet().findByRole('button', { name: m.session_start({ number: 4 }) })
		).toBeTruthy();
		expect(notebook.sessions).toHaveLength(3);
	});

	it('shows the latest session when the campaign has moved on, and starts nothing by itself', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		addSession(notebook, '2026-12-29');
		addSession(notebook, '2026-12-30');

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_moved_on());
		expect(heading()).toBe(m.session_name({ number: 4 }));
		const start = await sheet().findByRole('button', { name: m.session_start({ number: 5 }) });
		expect(sent).toHaveLength(1);
		await fireEvent.click(start);
		await press(m.session_start({ number: 5 }));
		await inBar(m.session_name({ number: 5 }));
		expect(sent[1]).toMatchObject({ follows: 'started-4' });
	});

	it('says that there is no session any more, and offers the first', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		// As after a backup was put back.
		notebook.sessions = [];
		notebook.campaigns = saltRoad().campaigns;

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_moved_on_none());
		expect(heading()).toBe(m.session_none());
		await press(m.session_start({ number: 1 }));
		await press(m.session_start({ number: 1 }));
		await inBar(m.session_name({ number: 1 }));
		expect(sent[1]).toEqual({ follows: null, date: '2026-12-30' });
	});

	it.each<[string, () => Response, string]>([
		[
			'the server cannot save right now',
			() => new Response(null, { status: 503 }),
			m.server_error({ status: 503 })
		],
		['the login has ended', notLoggedIn, m.login_ended()],
		['the user has no member any more', notAMember, m.not_saved_not_in_roster()]
	])('says why it was not saved, and sends the same start on Retry: %s', async (_, refuse, why) => {
		let refuses = true;
		const sent = await ask(afterTwoSessions(), () => (refuses ? refuse() : undefined));

		await press(m.session_start({ number: 3 }));

		const alert = await sheet().findByRole('alert');
		expect(alert.textContent.replaceAll(/\s+/g, ' ').trim()).toBe(`${m.sheet_not_saved()} ${why}`);
		refuses = false;
		expect(sent).toHaveLength(1);
		await press(m.sheet_retry());
		await inBar(m.session_name({ number: 3 }));
		expect(sent[1]).toEqual(sent[0]);
	});

	it('reads the campaign again when the answer is that the user has no member, and tells them so', async () => {
		const notebook = afterTwoSessions();
		await ask(notebook, () => {
			notebook.members = [];
			return notAMember();
		});

		await press(m.session_start({ number: 3 }));

		await screen.findByText(m.not_in_roster());
	});

	it('goes back to the session once a read finds that the user has no member', async () => {
		const notebook = afterTwoSessions();
		await ask(notebook);
		notebook.members = [];

		returnToThePage();

		await vi.waitFor(() => {
			expect(heading()).toBe(m.session_name({ number: 2 }));
		});
		expect(sheet().queryByRole('button', { name: /^Start/ })).toBeNull();
	});

	it('reads the open journal again too once a session was started', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		await screen.findByText('Open again.');
		await fireEvent.click(screen.getByRole('button', { name: m.session_name({ number: 2 }) }));
		await press(m.session_start({ number: 3 }));
		notebook.journals = { inn: [entry(3, 'The cellar is dry.')] };

		await press(m.session_start({ number: 3 }));

		expect(await screen.findByText('The cellar is dry.')).toBeTruthy();
	});

	it('takes the question away with the button when the user turns out to have no member', async () => {
		const notebook = saltRoad();
		await ask(notebook);
		notebook.members = [];

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog')).toBeNull();
		});
		notebook.members = saltRoad().members;
		returnToThePage();
		await inBar(m.session_start({ number: 1 }));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('reads the campaign after a failed start is left, which may have arrived after all', async () => {
		const notebook = afterTwoSessions();
		await ask(notebook, () => {
			addSession(notebook, '2026-12-30');
			return new Response(null, { status: 502 });
		});
		await press(m.session_start({ number: 3 }));
		await sheet().findByRole('alert');

		await press(m.session_start_cancel());

		await inBar(m.session_name({ number: 3 }));
		expect(sheet().queryByRole('alert')).toBeNull();
	});

	it('says that a start failed when the sheet went meanwhile, and goes on with it from the bar', async () => {
		const answer = Promise.withResolvers<Response | undefined>();
		let first = true;
		const sent = await ask(afterTwoSessions(), () => {
			if (!first) return undefined;
			first = false;
			return answer.promise;
		});
		await press(m.session_start({ number: 3 }));
		// As Android's second Back closes it.
		screen.getByRole<HTMLDialogElement>('dialog').close();
		flushSync();

		answer.resolve(new Response(null, { status: 503 }));

		await screen.findByText(m.session_start_failed({ number: 3 }));
		expect(screen.queryByRole('dialog')).toBeNull();
		await fireEvent.click(await inBar(m.session_name({ number: 2 })));
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		await press(m.sheet_retry());
		await inBar(m.session_name({ number: 3 }));
		expect(sent[1]).toEqual(sent[0]);
	});

	it('says nothing of a failure when the campaign had moved on and the sheet went meanwhile', async () => {
		const answer = Promise.withResolvers<undefined>();
		const notebook = afterTwoSessions();
		await ask(notebook, async () => {
			await answer.promise;
			return undefined;
		});
		await press(m.session_start({ number: 3 }));
		// As Android's second Back closes it.
		screen.getByRole<HTMLDialogElement>('dialog').close();
		flushSync();
		addSession(notebook, '2026-12-29');
		addSession(notebook, '2026-12-30');

		answer.resolve(undefined);

		const button = await inBar(m.session_name({ number: 4 }));
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		await fireEvent.click(button);
		expect(sheet().getByText(m.session_moved_on())).toBeTruthy();
	});

	it('keeps the sheet open while a start that failed is tried again', async () => {
		const answer = Promise.withResolvers<undefined>();
		let first = true;
		await ask(afterTwoSessions(), async () => {
			if (first) {
				first = false;
				return new Response(null, { status: 503 });
			}
			await answer.promise;
			return undefined;
		});
		await press(m.session_start({ number: 3 }));
		await sheet().findByRole('alert');

		await press(m.sheet_retry());

		expect(sheet().getByText(m.sheet_saving())).toBeTruthy();
		expect(sheet().queryByRole('alert')).toBeNull();
		answer.resolve(undefined);
		await inBar(m.session_name({ number: 3 }));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('leaves nothing that opens or sends later when the user logs out during a start', async () => {
		const answer = Promise.withResolvers<Response>();
		const sent = await ask(afterTwoSessions(), () => answer.promise);
		await press(m.session_start({ number: 3 }));

		login.ended = true;
		login.loggedOut = true;
		flushSync();
		expect(screen.queryByRole('dialog')).toBeNull();
		answer.resolve(notLoggedIn());
		await answer.promise;
		// As if the page went on after a new login.
		login.ended = false;
		login.loggedOut = false;
		returnToThePage();

		await inBar(m.session_name({ number: 2 }));
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		expect(sent).toHaveLength(1);
	});
});
