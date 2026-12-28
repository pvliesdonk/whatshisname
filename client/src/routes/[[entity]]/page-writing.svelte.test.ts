// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Saving the text in the panel's bar, and what each answer shows. Which session it goes into, the
// choice after an earlier try and a text that waits have files of their own.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry, saltRoad, serving } from '../../../tests/support/campaign.ts';
import { leaveFor } from '../../../tests/support/navigation.ts';
import { notSaved, renderAt, returnToThePage, withJournal } from '../../../tests/support/page.ts';
import {
	alert,
	field,
	journal,
	open,
	press,
	setUpWriting,
	state,
	tearDownWriting,
	type,
	write
} from '../../../tests/support/page-writing.ts';
import {
	noSuchEntity,
	noSuchList,
	noSuchMention,
	notAMember,
	notLoggedIn,
	savedAndRemoved
} from '../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it("adds to tonight's entry, shows it at once, and goes on in the empty field", async () => {
		const { sent } = open(withJournal());
		expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));

		await write('Dark\nby nine.');

		expect(await journal().findByText(/Dark\s+by nine\./)).toBeTruthy();
		expect(journal().getByText('Open again.')).toBeTruthy();
		expect(sent).toMatchObject([{ text: 'Dark\nby nine.', session_id: 'second' }]);
		expect(sent[0]).not.toHaveProperty('start');
		expect((await field()).value).toBe('');
		expect(document.activeElement).toBe(await field());
		expect(state()).toBe(m.bar_added({ number: 2 }));
		// Its row, once the campaign was read again.
		const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
		await vi.waitFor(() => {
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
		});
	});

	it('shows what was added, and the session it started, also when nothing can be read after it', async () => {
		const notebook = saltRoad();
		let down = false;
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (down && request.method === 'GET') return new Response(null, { status: 503 });
			const response = await server(request);
			if (request.method === 'POST') down = true;
			return response;
		});
		renderAt('inn');

		await write('Dark by nine.');

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(journal().getByText('Dark by nine.')).toBeTruthy();
		expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
	});

	it('starts the first session with the first text, without asking', async () => {
		const { sent } = open(saltRoad());
		expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 1 }));

		await write('Closed.');

		expect(await screen.findByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
		expect(sent).toMatchObject([{ text: 'Closed.', start: { follows: null, date: '2026-12-23' } }]);
		expect(sent[0]).not.toHaveProperty('session_id');
		expect(state()).toBe(m.bar_added({ number: 1 }));
	});

	it.each([
		['the server did not answer', () => Promise.reject(new TypeError()), m.server_unreachable()],
		[
			'the server cannot save',
			() => new Response(null, { status: 503 }),
			m.server_error({ status: 503 })
		],
		['the entity is gone', noSuchEntity, m.not_saved_no_entity()],
		['the login has ended', notLoggedIn, m.login_ended()]
	])('keeps the text and says why when %s, and sends the same again', async (_, refusal, why) => {
		let first = true;
		const { sent } = open(withJournal(), () => {
			if (!first) return undefined;
			first = false;
			return refusal();
		});

		await write('Dark by nine.');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(why));
		});
		expect((await field()).value).toBe('Dark by nine.');
		await press(m.sheet_retry());
		await vi.waitFor(() => {
			expect(state()).toBe(m.bar_added({ number: 2 }));
		});
		expect(sent[1]).toEqual(sent[0]);
		expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
	});

	it('says that the text mentions what is not there, keeps it, and reads the campaign again', async () => {
		const notebook = withJournal();
		const server = serving(notebook);
		let isRefused = false;
		let readsSince = 0;
		const refuse = () => {
			isRefused = true;
			return noSuchMention();
		};
		open(notebook, refuse, (request) => {
			if (isRefused && request.url.endsWith('/campaigns')) readsSince += 1;
			return server(request);
		});

		await write('Ask @[e:gone].');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_no_mention()));
		});
		expect((await field()).value).toBe('Ask @[e:gone].');
		await vi.waitFor(() => {
			expect(readsSince).toBeGreaterThan(0);
		});
	});

	it('says that the list of an entity to make is gone, and keeps the text', async () => {
		open(withJournal(), noSuchList);
		const text = `At ${newMention('gone', 'The Dam')}.`;

		await write(text);

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_no_mention_list()));
		});
		expect((await field()).value).toBe(text);
	});

	it('says which mention is plain text once nothing tells what an earlier try made', async () => {
		const answers = [() => Promise.reject(new TypeError()), savedAndRemoved];
		open(withJournal(), () => answers.shift()?.());
		await write(`At ${newMention('places', 'The Dam')}.`);
		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.server_unreachable()));
		});

		await press(m.sheet_retry());

		await vi.waitFor(() => {
			expect(alert()).toBe(
				notSaved(`${m.not_saved_text_removed()} ${m.mention_unlinked({ title: 'The Dam' })}`)
			);
		});
		expect((await field()).value).toBe('At @The Dam.');
		// What is kept has the letters too: a mention would show the same.
		expect(JSON.stringify(localStorage)).toContain('\\"At @The Dam.\\"');
	});

	it('keeps the text in sight of a user who turns out to have no member', async () => {
		const notebook = withJournal();
		open(notebook, () => {
			notebook.members = [];
			return notAMember();
		});

		await write('Dark by nine.');

		expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
		expect(alert()).toBe(notSaved(m.not_saved_not_in_roster()));
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('says on the lists that a text left while it was saved is not, and brings it back', async () => {
		const answer = Promise.withResolvers<Response>();
		const { rerender } = open(withJournal(), () => answer.promise);
		await write('Dark by nine.');
		// Not Retry yet: nothing failed.
		expect(screen.getByRole('button', { name: m.bar_send() })).toBeTruthy();
		leaveFor();
		await rerender({ params: {} });
		const said = m.text_not_saved({ title: 'The Bitter Cup' });
		expect(screen.queryByText(said)).toBeNull();

		answer.reject(new TypeError('connection lost'));

		expect(await screen.findByText(said)).toBeTruthy();
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		expect((await field()).value).toBe('Dark by nine.');
		expect(alert()).toBe(notSaved(m.server_unreachable()));
		expect(screen.queryByText(said)).toBeNull();
	});

	describe('whose entry was removed after an earlier try did arrive', () => {
		/** The first save gets no answer, the second says that, and the server takes any other. */
		function lostThenRemoved() {
			const answers = [() => Promise.reject(new TypeError()), savedAndRemoved];
			return () => answers.shift()?.();
		}
		/** The inn's panel once the page has said it, of a journal without that entry. Gives what the server was sent, and holds. */
		async function removedSince(notebook = withJournal(), server = serving(notebook)) {
			const page = open(notebook, lostThenRemoved(), server);
			await write('Dark by nine.');
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
			});
			return { ...page, notebook };
		}

		it('says so, keeps the text, and adds it as another request once the user sends it', async () => {
			const { notebook, sent } = await removedSince();
			expect((await field()).value).toBe('Dark by nine.');
			expect(sent[1]).toEqual(sent[0]);

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toHaveLength(3);
			expect(sent[2]).toMatchObject({ text: 'Dark by nine.', session_id: 'second' });
			expect(sent[2]?.['request_id']).not.toBe(sent[0]?.['request_id']);
			expect(notebook.journals['inn']?.at(-1)?.text).toContain('Dark by nine.');
			expect((await field()).value).toBe('');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('takes the entry off the screen, which it reads again for', async () => {
			const notebook = withJournal();
			open(notebook, lostThenRemoved());
			await write('Dark by nine.');
			await screen.findByText('Open again.');
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			notebook.journals['inn'] = [entry(1, 'Closed for the flood.')];

			await press(m.sheet_retry());

			await vi.waitFor(() => {
				expect(screen.queryByText('Open again.')).toBeNull();
			});
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
		});

		it('sends nothing by itself: not as the page is shown again, back online, read by Try again or loaded afresh', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let down = false;
			const { sent } = await removedSince(notebook, (request) =>
				down ? Promise.resolve(new Response(null, { status: 503 })) : server(request)
			);

			down = true;
			returnToThePage();
			await fireEvent.click(await screen.findByRole('button', { name: m.campaign_try_again() }));
			down = false;
			window.dispatchEvent(new Event('online'));
			await fireEvent.click(await screen.findByRole('button', { name: m.campaign_try_again() }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.campaign_behind(), { exact: false })).toBeNull();
			});
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));

			cleanup();
			const later = open(notebook);
			expect((await field()).value).toBe('Dark by nine.');
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
			await vi.advanceTimersByTimeAsync(120_000);

			expect(sent).toHaveLength(2);
			expect(later.sent).toEqual([]);
		});

		it('says it no longer once the user empties the field, and keeps nothing', async () => {
			await removedSince();

			await type('');

			await vi.waitFor(() => {
				expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			});
			expect(Object.keys(localStorage)).toEqual([]);
		});
	});

	it("shows an answer that comes late for an entity the user has left in no other's panel", async () => {
		const answer = Promise.withResolvers<undefined>();
		const notebook = withJournal();
		// The ferryman's own journal cannot be read: once read, it would hide the inn's.
		const server = serving(notebook, (path) =>
			path.endsWith('/ferryman') ? new Response(null, { status: 503 }) : undefined
		);
		const { rerender } = open(notebook, () => answer.promise, server);
		await write('Dark by nine.');
		leaveFor('ferryman');
		await rerender({ params: { entity: 'ferryman' } });
		await within(screen.getByRole('article', { name: 'Find the ferryman' })).findByText(
			m.journal_not_read(),
			{ exact: false }
		);

		answer.resolve(undefined);

		// Read again once it was saved, which moves the inn's row.
		const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
		await vi.waitFor(() => {
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
		});
		expect(screen.queryByText('Dark by nine.')).toBeNull();
		expect(state()).toBe('');
		// Back at the inn the bar starts afresh.
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		expect(await journal().findByText('Dark by nine.')).toBeTruthy();
		expect(state()).toBe('');
	});
});
