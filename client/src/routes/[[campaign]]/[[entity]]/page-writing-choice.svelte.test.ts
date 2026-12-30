// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Choosing between a text in the panel's bar and what an earlier try of it added.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry, losingFirstAnswer, type Notebook } from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import {
	bothTexts,
	closeChoice,
	noChoice,
	notSaved,
	savedVersion,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	alert,
	field,
	journal,
	open,
	press,
	setUpWriting,
	state,
	tearDownWriting,
	write
} from '../../../../tests/support/page-writing.ts';
import { savedBefore } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	describe('once an earlier try turns out to have arrived', () => {
		/**
		 * The inn's panel after a save of `first` whose answer was lost though the server had it,
		 * and one of `changed`; gives what the server is sent, and what it holds.
		 */
		async function changeAfterLoss(first = 'Dark by nine.', changed = 'Dark by ten.') {
			const notebook = withJournal();
			const page = open(notebook, undefined, losingFirstAnswer(notebook));
			await write(first);
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			await write(changed);
			return { ...page, notebook };
		}
		const yours = async () =>
			(await bothTexts()).getByRole<HTMLTextAreaElement>('textbox', { name: m.both_yours() });
		const inJournal = (notebook: Notebook) => notebook.journals['inn']?.at(-1)?.text;

		it('shows both texts by itself, says so once, and has thrown nothing away', async () => {
			await changeAfterLoss();

			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			expect((await yours()).value).toBe('Dark by ten.');
			const said = (await bothTexts()).getByText(m.both_about_text({ title: 'The Bitter Cup' }));
			expect(document.activeElement).toBe(said);
			expect(journal().getByText('Dark by nine.')).toBeTruthy();
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect((await field()).value).toBe('Dark by ten.');
		});

		it('shows a mention in the text that arrived by its title', async () => {
			await changeAfterLoss('Ask @[e:ferryman].');

			expect(await savedVersion(m.both_in_journal())).toContain('Ask Find the ferryman.');
		});

		it('shows a mention in what is typed by its title, and adds it as one', async () => {
			const { notebook } = await changeAfterLoss('Dark by nine.', 'Ask @[e:ferryman].');
			expect((await yours()).value).toBe('Ask @Find the ferryman.');

			await fireEvent.input(await yours(), { target: { value: 'Ask @Find the ferryman!' } });
			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(inJournal(notebook)).toMatch(/\n\nAsk @\[e:ferryman\]!$/);
			});
		});

		it('adds what is typed too when the user chooses that, as they changed it there', async () => {
			const { notebook, sent } = await changeAfterLoss();
			await fireEvent.input(await yours(), { target: { value: 'By ten, rather.' } });

			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(noChoice()).toBeNull();
			expect(inJournal(notebook)).toMatch(/Dark by nine\.\n\nBy ten, rather\.$/);
			expect(sent).toHaveLength(3);
			expect((await field()).value).toBe('');
		});

		it('throws what is typed away when the user chooses that, and sends nothing', async () => {
			const { sent } = await changeAfterLoss();
			await bothTexts();

			await press(m.both_leave());

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			expect(noChoice()).toBeNull();
			expect(sent).toHaveLength(2);
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect(Object.keys(localStorage)).toEqual([]);
			expect(document.activeElement).toBe(await field());
		});

		it('keeps the text when the sheet is only closed, and sends nothing before the user chose', async () => {
			const { sent } = await changeAfterLoss();

			await closeChoice();

			expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			expect((await field()).value).toBe('Dark by ten.');
			await press(m.bar_send());
			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			expect(sent).toHaveLength(2);
		});

		it('has nothing to choose once the text is changed back, and is done with it', async () => {
			const { sent } = await changeAfterLoss();

			await fireEvent.input(await yours(), { target: { value: 'Dark by nine. ' } });

			expect((await bothTexts()).getByText(m.both_same())).toBeTruthy();
			expect(screen.queryByRole('button', { name: m.both_add_text() })).toBeNull();
			await press(m.both_done());
			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			expect(sent).toHaveLength(2);
		});

		it('is there again by itself in a page loaded afresh, and a save goes on from it', async () => {
			const { notebook } = await changeAfterLoss();
			await bothTexts();
			cleanup();
			const { sent } = open(notebook);

			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toMatchObject([{ text: 'Dark by ten.' }]);
		});

		it('does not claim words that a build before this one did not keep', async () => {
			const typed = {
				title: 'The Bitter Cup',
				text: 'Dark by ten.',
				requestId: crypto.randomUUID(),
				arrived: true,
				typedAt: 1
			};
			const notebook = withJournal();
			localStorage.setItem(`whatshisname.text.${notebook.user.id}.inn`, JSON.stringify(typed));
			open(notebook);

			expect(await savedVersion(m.both_in_journal())).toContain(m.both_text_not_known());
			expect((await yours()).value).toBe('Dark by ten.');
		});

		it('opens by itself again when what was added there turns out to meet an earlier try too', async () => {
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			open(notebook, () => savedBefore({ ...inn, journal: [entry(2, 'Dark by nine.')] }));
			await write('Dark by ten.');
			await bothTexts();

			await press(m.both_add_text());

			expect(await bothTexts()).toBeTruthy();
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('opens by itself too when send was tapped twice', async () => {
			const held = Promise.withResolvers<Response>();
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			open(notebook, () => held.promise);
			await write('Dark by ten.');
			await press(m.bar_send());

			held.resolve(savedBefore({ ...inn, journal: [entry(2, 'Dark by nine.')] }));

			expect(await bothTexts()).toBeTruthy();
		});

		it('does not open by itself for what another tab learnt since this page was loaded', async () => {
			const notebook = withJournal();
			const key = `whatshisname.salt-road.text.${notebook.user.id}.inn`;
			const typed = {
				title: 'The Bitter Cup',
				text: 'Dark by ten.',
				requestId: crypto.randomUUID(),
				arrived: false,
				typedAt: 1
			};
			localStorage.setItem(key, JSON.stringify(typed));
			open(notebook);
			expect((await field()).value).toBe('Dark by ten.');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);

			const newValue = JSON.stringify({ ...typed, arrived: true });
			localStorage.setItem(key, newValue);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			});
			expect(noChoice()).toBeNull();
		});

		it('goes from the screen when another tab chose, and does not come back by itself', async () => {
			await changeAfterLoss();
			await bothTexts();
			const [key = ''] = Object.keys(localStorage);
			const kept = localStorage.getItem(key) ?? '';
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);

			localStorage.removeItem(key);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

			await vi.waitFor(() => {
				expect(noChoice()).toBeNull();
			});
			expect((await field()).value).toBe('');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			// That tab has something to choose about once more.
			localStorage.setItem(key, kept);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue: kept }));
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			});
			expect(noChoice()).toBeNull();
		});

		it('shows to nobody once the user has logged out', async () => {
			await changeAfterLoss();
			await bothTexts();

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(noChoice()).toBeNull();
		});

		it('does not open over the panel of another entity, and waits in its own', async () => {
			const held = Promise.withResolvers<Response>();
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			const { rerender } = open(notebook, () => held.promise);
			await write('Dark by ten.');
			leaveFor('ferryman');
			await rerender({ params: inSaltRoad('ferryman') });

			held.resolve(savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }));

			await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
			expect(noChoice()).toBeNull();
			leaveFor('inn');
			await rerender({ params: inSaltRoad('inn') });
			await field();
			expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			expect(noChoice()).toBeNull();
		});

		it('does not open by itself for a save that the user left and came back to', async () => {
			const held = Promise.withResolvers<Response>();
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			const { rerender } = open(notebook, () => held.promise);
			await write('Dark by ten.');
			for (const entity of ['ferryman', 'inn']) {
				leaveFor(entity);
				await rerender({ params: inSaltRoad(entity) });
			}
			expect((await field()).value).toBe('Dark by ten.');

			held.resolve(savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }));

			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			});
			expect(noChoice()).toBeNull();
		});
	});
});
