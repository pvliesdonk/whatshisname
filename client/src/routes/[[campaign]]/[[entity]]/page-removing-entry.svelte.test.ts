// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Removing an entry, by emptying its text.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { correctText, entry, renumber } from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import { keptKeys, loadAt, returnToThePage, withJournal } from '../../../../tests/support/page.ts';
import {
	bothOf,
	chooseCorrect,
	chooseText,
	cup,
	entrySheet,
	entryText,
	entryVersions,
	losing,
	named,
	noEntrySheet,
	noEntryVersions,
	secondEntry,
	openJournal,
	patches,
	pressThere,
	refused,
	setUpCorrectingEntry,
	showsText,
	tearDownCorrectingEntry,
	textOf,
	typeEntry
} from '../../../../tests/support/page-correcting-entry.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('correcting an entry on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpCorrectingEntry);
	afterEach(tearDownCorrectingEntry);

	const notChosen = (said: string) => `${m.sheet_not_saved()} ${said} ${m.correct_choose()}`;

	describe('whose text is emptied', () => {
		const question = { name: m.remove_entry_question() };
		const asked = () => screen.findByRole<HTMLDialogElement>('dialog', question);
		const notAsked = () => screen.queryByRole('dialog', question);
		const answer = async (name: string) =>
			fireEvent.click(within(await asked()).getByRole('button', { name }));
		/** What the panel's bar says, politely. */
		const said = async () =>
			(await screen.findByRole('article', { name: cup.title }))
				.querySelector('header [aria-live]')
				?.textContent.trim();
		const gone = m.entry_removed({ number: 2 });

		/** The page with the second session's entry emptied, and Save chosen. */
		async function emptyIt(...[notebook, answers]: Parameters<typeof openJournal>) {
			const page = openJournal(notebook, answers);
			await chooseCorrect();
			await typeEntry('');
			await pressThere(m.correct_save());
			return page;
		}

		it.each(['', ' \n'])('is removed after one question, once it is %j', async (blank) => {
			const notebook = withJournal();
			const { sent } = openJournal(notebook);
			await chooseCorrect();
			await typeEntry(blank);
			await pressThere(m.correct_save());
			expect((await asked()).textContent).toContain(m.remove_entry_about({ number: 2 }));
			expect(document.activeElement?.textContent.trim()).toBe(m.sheet_cancel());
			expect(sent).toEqual([]);

			await answer(m.remove_entry());

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(sent).toEqual([{ based_on: 'position-9', text: '' }]);
			expect(textOf(notebook)).toBeUndefined();
			expect(screen.queryByText('Open again.')).toBeNull();
			expect(secondEntry()).toBeNull();
			expect(await said()).toBe(gone);
			// A browser's dialog gives it back to Edit; where nothing has it, as here, the panel does.
			expect(document.activeElement).toBe(screen.getByRole('article'));
			expect(keptKeys()).toHaveLength(0);
			// Until the user goes on, also when they then change nothing.
			await fireEvent.click(screen.getByRole('button', { name: m.panel_edit() }));
			await fireEvent.click(screen.getByRole('button', { name: m.panel_edit_stop() }));
			expect(await said()).toBe('');
		});

		it('is said to be of its session by the new number of that, once the sessions get other ones', async () => {
			const notebook = withJournal();
			await emptyIt(notebook);
			await answer(m.remove_entry());
			await vi.waitFor(async () => {
				expect(await said()).toBe(gone);
			});
			renumber(notebook, 4);

			returnToThePage();

			await vi.waitFor(async () => {
				expect(await said()).toBe(m.entry_removed({ number: 5 }));
			});
		});

		it('leaves an empty journal that says so when it was the last one, also when nothing can be read after it', async () => {
			const notebook = withJournal();
			notebook.journals['inn'] = [entry(2, 'Open again.', ['Zoë'])];
			let isRemoved = false;
			await emptyIt(notebook, ({ method, url }) => {
				if (method === 'PATCH') isRemoved = true;
				else if (isRemoved && !url.endsWith('/me')) return new Response(null, { status: 503 });
				return undefined;
			});

			await answer(m.remove_entry());

			expect(await screen.findByText(m.panel_no_entries())).toBeTruthy();
			expect(await said()).toBe(gone);
		});

		it('goes back to the empty field on Cancel, and asks again', async () => {
			const { sent } = await emptyIt(withJournal());

			await answer(m.sheet_cancel());

			expect((await entryText()).value).toBe('');
			await vi.waitFor(async () => {
				expect(document.activeElement).toBe(await entryText());
			});
			await pressThere(m.correct_save());
			expect(await asked()).toBeTruthy();
			expect(sent).toEqual([]);
		});

		it.each([
			['Back', true],
			['Esc', false]
		])('is not removed when %s closes the question, and waits', async (_, isBack) => {
			const notebook = withJournal();
			const page = await emptyIt(notebook);

			if (isBack) {
				leaveFor();
				await page.rerender({ params: inSaltRoad() });
			} else (await asked()).close();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(page.sent).toEqual([]);
			expect(textOf(notebook)).toBe('Open again.');
			expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
			if (isBack) await page.rerender({ params: inSaltRoad('inn') });
			await chooseCorrect();
			expect((await entryText()).value).toBe('');
			await pressThere(m.correct_save());
			expect(await asked()).toBeTruthy();
		});

		it('asks nothing more after a try whose answer was lost, and is removed by the next', async () => {
			const notebook = withJournal();
			let isFirst = true;
			const { sent } = await emptyIt(notebook, ({ method }) => {
				if (method !== 'PATCH' || !isFirst) return undefined;
				isFirst = false;
				correctText(notebook, 'entry-2', '');
				return losing();
			});
			await answer(m.remove_entry());
			// Nothing is said of a text that is kept: there is none.
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.server_unreachable()}`);
			expect(notAsked()).toBeNull();

			await pressThere(m.sheet_retry());

			expect(notAsked()).toBeNull();
			expect(within(await entrySheet()).getByText(m.sheet_saving())).toBeTruthy();
			await noEntrySheet();
			expect(notAsked()).toBeNull();
			expect(await said()).toBe(gone);
			expect(sent).toHaveLength(2);
		});

		it('asks again once there was text in between', async () => {
			await emptyIt(withJournal(), patches(losing));
			await answer(m.remove_entry());
			await refused();
			await typeEntry('Dark by nine.');
			await typeEntry('');

			await pressThere(m.sheet_retry());

			expect(await asked()).toBeTruthy();
		});

		it('asks again in a page loaded afresh after a try that failed', async () => {
			const { sent } = await emptyIt(withJournal(), patches(losing));
			await answer(m.remove_entry());
			await refused();
			loadAt();
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.correct_unconfirmed()}`);
			expect((await entryText()).value).toBe('');

			await pressThere(m.sheet_retry());

			expect(await asked()).toBeTruthy();
			expect(sent).toHaveLength(1);
		});

		describe('while someone else changed it', () => {
			/** The page with a removal that met their text, and both versions. */
			async function refuseRemoval(...[notebook, answers]: Parameters<typeof openJournal>) {
				const page = await emptyIt(notebook, answers);
				correctText(notebook, 'entry-2', 'Sold.');
				await answer(m.remove_entry());
				await entryVersions();
				return page;
			}

			it('is not removed, and is by the button that says so, which nothing asks after', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				const versions = await entryVersions();
				expect(bothOf(versions)).toEqual(['Sold.', '']);
				expect(within(versions).getByText(m.versions_entry_removing_about())).toBeTruthy();
				expect(within(versions).queryByRole('button', { name: m.versions_save() })).toBeNull();
				const remove = within(versions).getByRole('button', { name: m.versions_entry_remove() });
				expect(remove).toHaveProperty('disabled', false);
				expect(textOf(notebook)).toBe('Sold.');

				await chooseText(m.versions_entry_remove());

				expect(notAsked()).toBeNull();
				await noEntrySheet();
				await noEntryVersions();
				expect(notAsked()).toBeNull();
				expect(textOf(notebook)).toBeUndefined();
				expect(await said()).toBe(gone);
				expect(document.activeElement).toBe(screen.getByRole('article'));
				expect(keptKeys()).toHaveLength(0);
			});

			it('stays as they made it when the user chooses that', async () => {
				const notebook = withJournal();
				const { sent } = await refuseRemoval(notebook);

				await chooseText(m.versions_leave());

				await noEntrySheet();
				await showsText('Sold.');
				expect(sent).toHaveLength(1);
				expect(await said()).toBe('');
				expect(keptKeys()).toHaveLength(0);
			});

			it('can have a text after all, which is then saved', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				const versions = await entryVersions();
				const field = within(versions).getByRole('textbox', { name: m.both_yours() });

				await fireEvent.input(field, { target: { value: 'Sold to Joost.' } });

				expect(within(versions).getByText(m.versions_entry_about())).toBeTruthy();
				await chooseText(m.versions_save());
				await noEntrySheet();
				expect(textOf(notebook)).toBe('Sold to Joost.');
			});

			it('has the choice again on Save in a page loaded afresh, and no question before it', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				loadAt();
				(await entryVersions()).close();
				await noEntryVersions();
				expect(await refused()).toBe(notChosen(m.correct_entry_changed()));
				// A removal based on what the user began from would go through again.
				correctText(notebook, 'entry-2', 'Open again.');

				await pressThere(m.correct_save());

				await entryVersions();
				expect(notAsked()).toBeNull();
				await tick();
				expect(textOf(notebook)).toBe('Open again.');
				await chooseText(m.versions_entry_remove());
				await vi.waitFor(async () => {
					expect(bothOf(await entryVersions())).toEqual(['Open again.', '']);
				});
				expect(textOf(notebook)).toBe('Open again.');
			});

			it('asks nothing more after a chosen removal whose answer was lost, in a page loaded afresh', async () => {
				const notebook = withJournal();
				let isLost = false;
				await refuseRemoval(notebook, ({ method }) =>
					isLost && method === 'PATCH' ? losing() : undefined
				);
				loadAt();
				await entryVersions();
				isLost = true;
				await chooseText(m.versions_entry_remove());
				expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.server_unreachable()}`);
				isLost = false;

				await pressThere(m.sheet_retry());

				expect(notAsked()).toBeNull();
				await noEntrySheet();
				expect(textOf(notebook)).toBeUndefined();
			});
		});

		it('is as removed when someone else did that already', async () => {
			const notebook = withJournal();
			await emptyIt(notebook);
			correctText(notebook, 'entry-2', '');

			await answer(m.remove_entry());

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(await said()).toBe(gone);
			expect(keptKeys()).toHaveLength(0);
		});

		it('is not removed when another tab typed on in it, whose text shows', async () => {
			const { sent } = await emptyIt(withJournal());
			await asked();
			const key = keptKeys()[0] ?? '';
			const kept = JSON.parse(localStorage.getItem(key) ?? '') as object;
			localStorage.setItem(key, JSON.stringify({ ...kept, words: { text: 'Dark by eight.' } }));

			await answer(m.remove_entry());

			expect((await entryText()).value).toBe('Dark by eight.');
			expect(notAsked()).toBeNull();
			expect(sent).toEqual([]);
		});

		it('says that it is being removed, once however often Remove is chosen', async () => {
			const removing = Promise.withResolvers<Response>();
			const { sent } = await emptyIt(
				withJournal(),
				patches(() => removing.promise as Promise<never>)
			);
			await answer(m.remove_entry());
			await answer(m.remove_entry());

			expect(
				within(await asked())
					.getByRole('status')
					.textContent.trim()
			).toBe(m.sheet_saving());
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			removing.resolve(new Response(null, { status: 503 }));
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.server_error({ status: 503 })}`);
			expect(sent).toHaveLength(1);
		});

		it("is not said to be removed in another entity's panel, opened while it was", async () => {
			const arriving = Promise.withResolvers<undefined>();
			const page = await emptyIt(withJournal(), ({ method }) =>
				method === 'PATCH' ? arriving.promise : undefined
			);
			await answer(m.remove_entry());
			leaveFor();
			await page.rerender({ params: inSaltRoad() });
			await page.rerender({ params: inSaltRoad('ferryman') });
			const other = await screen.findByRole('article', { name: 'Find the ferryman' });

			arriving.resolve(undefined);

			await vi.waitFor(() => {
				expect(keptKeys()).toHaveLength(0);
			});
			await tick();
			expect(other.textContent).not.toContain(gone);
		});

		it('leaves a text in the bar for the same entry, which then makes it anew', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar, { target: { value: 'The beer is flat.' } });
			await chooseCorrect();
			await typeEntry('');
			await pressThere(m.correct_save());
			await answer(m.remove_entry());
			await vi.waitFor(() => {
				expect(textOf(notebook)).toBeUndefined();
			});
			expect(await said()).toBe(gone);
			expect(bar.value).toBe('The beer is flat.');

			await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('The beer is flat.');
			expect(await said()).toBe('');
		});
	});
});
