// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Choosing between the correction of an entry and what someone else made of it.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { correctText, type Notebook } from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import {
	keptKeys,
	loadAt,
	notSaved,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	bothOf,
	chooseCorrect,
	chooseText,
	entrySheet,
	entryText,
	entryVersions,
	goOnButton,
	losing,
	named,
	noEntrySheet,
	noEntryVersions,
	secondEntry,
	openJournal,
	pressThere,
	refused,
	setUpCorrectingEntry,
	showsText,
	tearDownCorrectingEntry,
	textOf,
	typeDark,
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

	describe('that someone else came before', () => {
		/** The page with a text typed for an entry that they gave another meanwhile, saved and refused. */
		async function refuseDark(...[notebook, answer]: Parameters<typeof openJournal>) {
			const page = await typeDark(notebook, answer);
			correctText(notebook, 'entry-2', 'Sold.\nTo Joost.');
			await pressThere(m.correct_save());
			await entryVersions();
			return page;
		}

		it('shows both versions, theirs in the panel too, and says so in the sheet once closed', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const versions = await entryVersions();
			expect(bothOf(versions)).toEqual(['Sold.\nTo Joost.', 'Dark by nine.']);
			expect(document.activeElement).toBe(within(versions).getByText(m.versions_entry_about()));
			expect(screen.queryByRole('alert')).toBeNull();
			await vi.waitFor(() => {
				expect(screen.getByRole('article').textContent).toContain('Sold.');
			});
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');

			versions.close();

			expect(await refused()).toBe(notSaved(`${m.correct_entry_changed()} ${m.correct_choose()}`));
			expect((await entryText()).value).toBe('Dark by nine.');
			await pressThere(m.correct_save());
			await entryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
		});

		it('shows a mention in theirs by its title and not as a link, also in a page loaded afresh', async () => {
			const notebook = withJournal();
			await typeDark(notebook);
			correctText(notebook, 'entry-2', 'Sold by @[e:ferryman]\nat <b>The well</b>, @[e:well].');
			await pressThere(m.correct_save());
			const check = async () => {
				const versions = await entryVersions();
				expect(bothOf(versions)[0]).toBe(
					'Sold by Find the ferryman\nat <b>The well</b>, The well sings.'
				);
				const mention = within(versions).getByText('Find the ferryman');
				expect(mention.classList.contains('mention')).toBe(true);
				expect(within(versions).queryByRole('link')).toBeNull();
			};
			await check();

			loadAt();

			await check();
		});

		it('names an entity in general words that they mention and the page has not read, until it has', async () => {
			const notebook = withJournal();
			let down = false;
			await typeDark(notebook, ({ method }) => {
				if (method === 'PATCH') down = true;
				return down && method === 'GET' ? new Response(null, { status: 503 }) : undefined;
			});
			const id = '019b2a00-0000-7000-8000-0000000000ef';
			notebook.entities.push({
				id,
				list_id: 'quests',
				title: 'The ferry',
				summary: '',
				parent_id: null,
				latest_session_number: null
			});
			correctText(notebook, 'entry-2', `Sold at @[e:${id}].`);

			await pressThere(m.correct_save());

			await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
			const versions = await entryVersions();
			expect(bothOf(versions)[0]).toBe(`Sold at ${m.mention_not_read()}.`);
			down = false;
			returnToThePage();
			await vi.waitFor(() => {
				expect(bothOf(versions)[0]).toBe('Sold at The ferry.');
			});
		});

		it("saves the user's own over it when they choose that, as they changed it there, and closes both sheets", async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const yours = screen.getByRole('textbox', { name: m.both_yours() });
			await fireEvent.input(yours, { target: { value: 'Sold to Joost, dark by nine.' } });

			await chooseText(m.versions_save());

			await noEntrySheet();
			await noEntryVersions();
			await showsText('Sold to Joost, dark by nine.');
			expect(keptKeys()).toHaveLength(0);
		});

		it('leaves it as it is when they choose that, and sends nothing more', async () => {
			const notebook = withJournal();
			const { sent } = await refuseDark(notebook);

			await chooseText(m.versions_leave());

			await noEntrySheet();
			await noEntryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
			expect(sent).toHaveLength(1);
			expect(keptKeys()).toHaveLength(0);
		});

		it('shows the newer version when someone changed it once more before they chose, and overwrites nobody', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			correctText(notebook, 'entry-2', 'Sold again.');

			await chooseText(m.versions_save());

			await vi.waitFor(async () => {
				expect(bothOf(await entryVersions())).toEqual(['Sold again.', 'Dark by nine.']);
			});
			expect(textOf(notebook)).toBe('Sold again.');
			await chooseText(m.versions_save());
			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
		});

		it('is saved by a retry after a chosen save whose answer was lost, whether that arrived or not', async () => {
			const notebook = withJournal();
			let isLosing = false;
			await refuseDark(notebook, ({ method }) => {
				if (method !== 'PATCH' || !isLosing) return undefined;
				isLosing = false;
				correctText(notebook, 'entry-2', 'Dark by nine.');
				return losing();
			});
			isLosing = true;
			await chooseText(m.versions_save());
			expect(await refused()).toBe(notSaved(m.server_unreachable()));
			await noEntryVersions();
			await typeEntry('Dark by eight.');

			await pressThere(m.sheet_retry());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by eight.');
		});

		it('opens on both in a page loaded afresh, over the sheet with what is typed', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);

			loadAt();

			expect(bothOf(await entryVersions())).toEqual(['Sold.\nTo Joost.', 'Dark by nine.']);
			expect((await entryText()).value).toBe('Dark by nine.');
			await chooseText(m.versions_leave());
			await noEntrySheet();
			// The sheets opened by themselves, so nothing takes the focus back.
			expect(document.activeElement).toBe(await screen.findByRole('article'));
		});

		it.each([
			['what the notebook has', 'Sold.\nTo Joost.'],
			['what the user began from', 'Open again.']
		])('goes by itself once %s is typed in it, and Save leaves theirs', async (_, text) => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const yours = screen.getByRole('textbox', { name: m.both_yours() });

			await fireEvent.input(yours, { target: { value: text } });

			await noEntryVersions();
			const field = await entryText();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(field);
			});
			expect(field.value).toBe(text);
			await pressThere(m.correct_save());
			await noEntrySheet();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
			expect(keptKeys()).toHaveLength(0);
		});

		it('leaves the screen with Back, after which it waits for the entry to be chosen again and for Save', async () => {
			const notebook = withJournal();
			const page = await refuseDark(notebook);
			leaveFor();
			await page.rerender({ params: inSaltRoad() });
			await noEntryVersions();
			expect(screen.getByText(m.entry_correction_not_saved(named))).toBeTruthy();
			leaveFor('inn');
			await page.rerender({ params: inSaltRoad('inn') });
			await chooseCorrect();
			expect(await refused()).toContain(m.correct_choose());
			expect(screen.queryByText(m.versions_now())).toBeNull();

			await pressThere(m.correct_save());

			await entryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
		});

		it('takes the choice off the screen when another tab chose, with focus in the field', async () => {
			await refuseDark(withJournal());
			const key = keptKeys()[0] ?? '';
			const { changed, ...kept } = JSON.parse(localStorage.getItem(key) ?? '') as Record<
				string,
				unknown
			>;
			expect(changed).toBeDefined();
			const chosen = JSON.stringify(kept);
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			localStorage.setItem(key, chosen);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue: chosen }));

			await noEntryVersions();
			const field = await entryText();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(field);
			});
		});

		it('takes the choice off the screen when another tab saved it', async () => {
			await refuseDark(withJournal());
			const key = keptKeys()[0] ?? '';
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			localStorage.removeItem(key);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

			await noEntryVersions();
			expect(keptKeys()).toHaveLength(0);
		});

		it('leaves a text in the bar for the same entry where it is, whichever they choose', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar, { target: { value: 'The beer is flat.' } });
			await chooseCorrect();
			await typeEntry('Dark by nine.');
			correctText(notebook, 'entry-2', 'Sold.');
			await pressThere(m.correct_save());

			await chooseText(m.versions_save());

			await noEntrySheet();
			expect(bar.value).toBe('The beer is flat.');
			await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));
			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('Dark by nine.\n\nThe beer is flat.');
		});

		describe('by removing it', () => {
			const removedHeading = () => m.versions_entry_removed_heading();
			/** The same with an entry that they removed. */
			async function refuseRemoved(notebook: Notebook) {
				const page = await typeDark(notebook);
				correctText(notebook, 'entry-2', '');
				await pressThere(m.correct_save());
				await entryVersions(removedHeading());
				return page;
			}

			it("says so, and has the entry back with the user's text when they choose that", async () => {
				const notebook = withJournal();
				await refuseRemoved(notebook);
				const versions = await entryVersions(removedHeading());
				expect(bothOf(versions)).toEqual([m.versions_entry_removed(), 'Dark by nine.']);
				expect(within(versions).getByText(m.versions_entry_removed_about())).toBeTruthy();
				await vi.waitFor(() => {
					expect(screen.queryByText('Open again.')).toBeNull();
				});

				await chooseText(m.versions_save(), removedHeading());

				await noEntrySheet();
				await showsText('Dark by nine.');
				expect(textOf(notebook)).toBe('Dark by nine.');
			});

			it('leaves it removed when they choose that', async () => {
				const notebook = withJournal();
				const { sent } = await refuseRemoved(notebook);

				await chooseText(m.versions_leave(), removedHeading());

				await noEntrySheet();
				expect(textOf(notebook)).toBeUndefined();
				expect(sent).toHaveLength(1);
				expect(keptKeys()).toHaveLength(0);
				expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
			});

			it('is still there to go on with once both sheets are closed', async () => {
				await refuseRemoved(withJournal());
				(await entryVersions(removedHeading())).close();
				await noEntryVersions();
				expect(await refused()).toBe(
					notSaved(`${m.correct_entry_removed()} ${m.correct_choose()}`)
				);
				await vi.waitFor(() => {
					expect(secondEntry()).toBeNull();
				});
				(await entrySheet()).close();
				await noEntrySheet();
				expect(screen.getByText(m.entry_correction_waits({ number: 2 }))).toBeTruthy();
				await fireEvent.click(screen.getByRole('button', goOnButton));
				expect((await entryText()).value).toBe('Dark by nine.');
				expect((await entrySheet()).textContent).not.toContain('Written by');

				await pressThere(m.sheet_cancel());

				await noEntrySheet();
				expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
				expect(keptKeys()).toHaveLength(0);
			});
		});
	});
});
