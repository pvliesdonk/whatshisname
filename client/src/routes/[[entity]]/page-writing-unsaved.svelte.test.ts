// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// A text in the panel's bar that is not saved: where it waits, and who sees it.

import { cleanup, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry, serving } from '../../../tests/support/campaign.ts';
import { leaveFor } from '../../../tests/support/navigation.ts';
import { notSaved, renameInn, returnToThePage, withJournal } from '../../../tests/support/page.ts';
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
import { notLoggedIn } from '../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	describe('a text that is not saved', () => {
		/** The page loaded afresh, on what the browser keeps. */
		const loadAgain = () => {
			cleanup();
			return open(withJournal());
		};

		it('is said not to be saved once the page is loaded afresh after a lost answer, and why no longer', async () => {
			const first = open(withJournal(), () => Promise.reject(new TypeError()));
			await write('Dark by nine.');
			await screen.findByRole('alert');

			const second = loadAgain();

			expect((await field()).value).toBe('Dark by nine.');
			expect(alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(second.sent).toEqual(first.sent);
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('is said not to be saved on coming back from logging in again, and is sent on Retry', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let ended = false;
			const { sent } = open(notebook, undefined, (request) =>
				ended ? Promise.resolve(notLoggedIn()) : server(request)
			);
			await type('Dark by nine.');
			ended = true;
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.login_ended()));
			});

			login.ended = false;
			const back = loadAgain();

			await field();
			expect(alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect([sent.length, back.sent.length]).toEqual([0, 1]);
		});

		it('says nothing of a failure once the page is loaded afresh when it was never sent', async () => {
			open(withJournal());
			await type('Dark by nine.');

			loadAgain();

			expect((await field()).value).toBe('Dark by nine.');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect(screen.getByRole('button', { name: m.bar_send() })).toBeTruthy();
		});

		it('waits in its own field, also when it was never sent, and the lists say so', async () => {
			const { rerender } = open(withJournal());
			await type('Dark by nine.');

			leaveFor('ferryman');
			await rerender({ params: { entity: 'ferryman' } });
			expect((await field()).value).toBe('');
			await type('Gone since spring.');
			leaveFor();
			await rerender({ params: {} });

			expect(screen.getByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeTruthy();
			expect(screen.getByText(m.text_not_saved({ title: 'Find the ferryman' }))).toBeTruthy();
			leaveFor('inn');
			await rerender({ params: { entity: 'inn' } });
			expect((await field()).value).toBe('Dark by nine.');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('is hidden from another user who logs in, and is there again for its own', async () => {
			const notebook = withJournal();
			const { user, members } = notebook;
			open(notebook);
			await type('Dark by nine.');
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
			notebook.members = [{ id: 'joost', name: 'Joost', user_id: 'user-joost', archived: false }];

			returnToThePage();

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			await type('Open late.');
			Object.assign(notebook, { user, members });
			returnToThePage();
			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Dark by nine.');
			});
		});

		it('is not sent, and says why, when another tab logged in as someone else, until the page is read as theirs', async () => {
			const notebook = withJournal();
			const { sent } = open(notebook);
			await type('Dark by nine.');
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_another_user()));
			});
			expect(sent).toEqual([]);
			expect((await field()).value).toBe('Dark by nine.');

			returnToThePage();

			// Joost has no member here.
			expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
			expect(screen.queryByText('Dark by nine.')).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('leaves the screen when the user logs out, and stays in the browser', async () => {
			open(withJournal());
			await type('Dark by nine.');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('textbox', { name: m.bar_label() })).toBeNull();
			expect(screen.queryByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('shows a mention by its title in the bar, writes nothing back by itself, and sends it as one', async () => {
			open(withJournal());
			await type('Ask @[e:ferryman].');
			const kept = JSON.stringify(localStorage);
			cleanup();

			const { sent } = open(withJournal());

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Ask @Find the ferryman.');
			});
			expect(JSON.stringify(localStorage)).toBe(kept);
			await write('Ask @Find the ferryman!');
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			expect(sent[0]).toMatchObject({ text: 'Ask @[e:ferryman]!' });
		});

		it('shows over the lists once its entity is gone, with the titles of its mentions, until it is thrown away', async () => {
			const notebook = withJournal();
			open(notebook);
			await type(`Ask @[e:ferryman] at ${newMention('places', 'The Dam')}.`);
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

			returnToThePage();

			const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
				name: m.text_left_over({ title: 'The Bitter Cup' })
			});
			expect(left.value).toBe('Ask @Find the ferryman at @The Dam.');
			await press(m.text_throw_away());
			expect(screen.queryByText(m.text_left_over({ title: 'The Bitter Cup' }))).toBeNull();
			expect(document.activeElement).toBe(screen.getByRole('main'));
			expect(localStorage).toHaveLength(0);
		});

		it('stays in sight of a user who lost their member before sending it', async () => {
			const notebook = withJournal();
			open(notebook);
			await type('Dark by nine.');
			notebook.members = [];

			returnToThePage();

			expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
			expect((await field()).value).toBe('Dark by nine.');
		});

		it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
			vi.stubGlobal('localStorage', undefined);
			open(withJournal());

			await type('Dark by nine.');

			expect(screen.getByText(m.text_not_kept())).toBeTruthy();
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(screen.queryByText(m.text_not_kept())).toBeNull();
		});

		it('is sent on Retry when the server could not be asked who is logged in', async () => {
			const server = serving(withJournal());
			let lost = false;
			const { sent } = open(withJournal(), undefined, (request) =>
				lost && request.url.endsWith('/api/me') ? Promise.reject(new TypeError()) : server(request)
			);
			await type('Dark by nine.');
			lost = true;
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			expect(sent).toEqual([]);

			lost = false;
			await press(m.sheet_retry());

			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
		});

		it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
			const server = serving(withJournal());
			let silent = false;
			open(withJournal(), undefined, (request) =>
				silent ? new Promise(() => undefined) : server(request)
			);
			await type('Dark');
			const key = localStorage.key(0) ?? '';
			localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('Dark', 'Dark by nine.'));
			silent = true;

			returnToThePage();
			flushSync();

			expect((await field()).value).toBe('Dark by nine.');
		});

		it('is not sent when another tab saved it first, and the campaign and the journal are read again', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let saves = false;
			const { sent } = open(notebook, undefined, (request) => {
				if (saves && request.url.endsWith('/api/me')) {
					saves = false;
					renameInn(notebook, 'The Sweet Cup');
					notebook.journals['inn'] = [entry(2, 'Dark by nine.')];
					const key = localStorage.key(0) ?? '';
					localStorage.removeItem(key);
					window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
				}
				return server(request);
			});
			await type('Dark by nine.');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			saves = true;

			await press(m.bar_send());

			expect(await screen.findByRole('heading', { name: 'The Sweet Cup' })).toBeTruthy();
			expect(await journal().findByText('Dark by nine.')).toBeTruthy();
			expect(sent).toEqual([]);
			expect((await field()).value).toBe('');
		});

		it('leaves what the user types as it is when the campaign is read, whatever another tab types', async () => {
			const notebook = withJournal();
			open(notebook);
			await type('Dark');
			vi.spyOn(document, 'hasFocus').mockReturnValue(true);
			renameInn(notebook, 'The Sweet Cup');

			returnToThePage();
			const key = localStorage.key(0) ?? '';
			const there = (localStorage.getItem(key) ?? '').replace('Dark', 'Dark by nine.');
			localStorage.setItem(key, there);

			expect(await screen.findByRole('heading', { name: 'The Sweet Cup' })).toBeTruthy();
			expect((await field()).value).toBe('Dark');
		});

		it('follows what another tab types', async () => {
			open(withJournal());
			await type('Dark');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			const key = localStorage.key(0) ?? '';
			const newValue = (localStorage.getItem(key) ?? '').replace('Dark', 'Dark by nine.');
			localStorage.setItem(key, newValue);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Dark by nine.');
			});
		});
	});
});
