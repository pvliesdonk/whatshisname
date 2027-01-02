// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting an entry. The choice after someone else changed it and removing one have files of their
// own.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	correctText,
	entry,
	losingFirstAnswer,
	renumber
} from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor, navigation } from '../../../../tests/support/navigation.ts';
import {
	bothTexts,
	chooseToChange,
	closeChoice,
	keptKeys,
	loadAt,
	noChoice,
	notSaved,
	renderAt,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	bothOf,
	chooseCorrect,
	entrySheet,
	entryText,
	entryVersions,
	goOnButton,
	losing,
	named,
	noEntrySheet,
	secondEntry,
	openJournal,
	patches,
	pressThere,
	refused,
	setUpCorrectingEntry,
	showsText,
	tearDownCorrectingEntry,
	textOf,
	typeDark,
	typeEntry
} from '../../../../tests/support/page-correcting-entry.ts';
import {
	noSuchEntry,
	noSuchList,
	noSuchMention,
	notLoggedIn,
	savedAndRemoved,
	savedBefore
} from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe('correcting an entry on the page', { tags: ['medium'] }, () => {
	beforeEach(setUpCorrectingEntry);
	afterEach(tearDownCorrectingEntry);

	it('offers for an @ what the campaign has by then, and nothing once the login has ended', async () => {
		const offered = () =>
			screen.queryAllByRole('option').map((row) => row.firstElementChild?.textContent);
		const notebook = withJournal();
		openJournal(notebook);
		await chooseCorrect();
		await typeEntry('Ask @');
		expect(offered()).toEqual(['@The Bitter Cup', '@Find the ferryman']);

		// Another user's entity, which the field did not know of as it came in.
		notebook.entities.unshift({
			id: 'mill',
			list_id: 'places',
			title: 'Mill',
			summary: '',
			parent_id: null,
			latest_session_number: null
		});
		returnToThePage();
		await screen.findByRole('link', { name: /^Mill/, hidden: true });
		await typeEntry('Ask ');
		await typeEntry('Ask @');
		expect(offered()).toEqual(['@Mill', '@The Bitter Cup', '@Find the ferryman']);

		login.ended = true;
		flushSync();
		expect(offered()).toEqual([]);
		await typeEntry('Ask @ and @');
		expect(offered()).toEqual([]);
	});

	it('opens on the whole text and who wrote it, and shows the entry as corrected, also when nothing can be read after it', async () => {
		let saved = false;
		const notebook = withJournal();
		notebook.journals['inn'] = [entry(2, 'Open again.\n\nBy the back door. ', ['Zoë', 'Joost'])];
		const { sent } = openJournal(notebook, ({ method, url }) => {
			if (method === 'PATCH') saved = true;
			else if (saved && !url.endsWith('/me')) return new Response(null, { status: 503 });
			return undefined;
		});
		await chooseCorrect();
		expect((await entryText()).value).toBe('Open again.\n\nBy the back door. ');
		const about = (await entrySheet()).textContent.replace(/\s+/g, ' ');
		expect(about).toContain(
			`${m.correct_entry_by({ names: 'Zoë and Joost' })} ${m.correct_entry_whole()}`
		);
		await typeEntry('Dark by nine.');

		await pressThere(m.correct_save());

		await noEntrySheet();
		expect(await showsText('Dark by nine.')).toBeTruthy();
		expect(screen.queryByText('Open again.')).toBeNull();
		expect(sent).toEqual([{ based_on: 'position-9', text: 'Dark by nine.' }]);
		expect(keptKeys()).toHaveLength(0);
		// A next one starts from the answer, and not from the read before it.
		await chooseCorrect();
		await typeEntry('Dark by eight.');
		await pressThere(m.correct_save());
		await showsText('Dark by eight.');
		expect(sent[1]).toMatchObject({ based_on: 'position-11-after-1' });
	});

	it('leaves the journal scrolled where it is, unlike a text that is added', async () => {
		await typeDark(withJournal());
		const scrollTo = vi.spyOn(Element.prototype, 'scrollTo');

		await pressThere(m.correct_save());

		await showsText('Dark by nine.');
		await noEntrySheet();
		expect(scrollTo.mock.contexts).not.toContain(screen.getByRole('article'));
	});

	it('leaves the journal of an entity that was opened meanwhile as it is', async () => {
		const answer = Promise.withResolvers<undefined>();
		let isSaved = false;
		const notebook = withJournal();
		const page = await typeDark(notebook, ({ method, url }) => {
			if (method === 'PATCH') return answer.promise;
			// After the save nothing can be read that would put the journal right again.
			return isSaved && !url.endsWith('/me') ? new Response(null, { status: 503 }) : undefined;
		});
		await pressThere(m.correct_save());
		leaveFor('ferryman');
		await page.rerender({ params: inSaltRoad('ferryman') });
		await screen.findByText(m.panel_no_entries());

		isSaved = true;
		answer.resolve(undefined);

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(textOf(notebook)).toBe('Dark by nine.');
		expect(screen.getByText(m.panel_no_entries())).toBeTruthy();
	});

	it('only closes when nothing is corrected', async () => {
		const { sent } = openJournal(withJournal());
		await chooseCorrect();

		await pressThere(m.correct_save());

		await noEntrySheet();
		expect(sent).toEqual([]);
	});

	it('shows a mention by its title, keeps nothing of an entry that was only looked at, and saves the mention as one', async () => {
		const notebook = withJournal();
		const ofInn = entry(2, 'Sold by @[e:ferryman].\r\nTo Joost.');
		notebook.journals['inn'] = [ofInn];
		const { sent } = openJournal(notebook);
		await chooseCorrect();
		expect((await entryText()).value).toBe('Sold by @Find the ferryman.\nTo Joost.');
		(await entrySheet()).close();
		await noEntrySheet();
		expect(keptKeys()).toHaveLength(0);

		await chooseCorrect();
		await typeEntry('Sold by @Find the ferryman.\nTo Zoë.');
		loadAt('inn');

		expect((await entryText()).value).toBe('Sold by @Find the ferryman.\nTo Zoë.');
		await pressThere(m.correct_save());
		await noEntrySheet();
		expect(sent).toEqual([{ based_on: 'position-9', text: 'Sold by @[e:ferryman].\nTo Zoë.' }]);
	});

	describe('beside a text in the bar for the same entry', () => {
		const typeInBar = (text: string) =>
			fireEvent.input(screen.getByRole('textbox', { name: m.bar_label() }), {
				target: { value: text }
			});
		const sendIt = () => fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

		it('leaves that text where it is, which is then added to the corrected entry', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await chooseCorrect();
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			expect(bar.value).toBe('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('Dark by nine.\n\nThe beer is flat.');
		});

		it('does not overwrite that text once it was added after the correction was begun', async () => {
			const notebook = withJournal();
			await typeDark(notebook);
			(await entrySheet()).close();
			await noEntrySheet();
			await typeInBar('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');

			await chooseCorrect();
			await pressThere(m.correct_save());

			expect(bothOf(await entryVersions())).toEqual([
				'Open again.\n\nThe beer is flat.',
				'Dark by nine.'
			]);
			expect(textOf(notebook)).toBe('Open again.\n\nThe beer is flat.');
			expect((await entryText()).value).toBe('Dark by nine.');
		});

		it('starts from that text as soon as it was added, also when nothing can be read after it', async () => {
			let added = false;
			const { sent } = openJournal(withJournal(), ({ method, url }) => {
				if (method === 'POST') added = true;
				else if (added && method === 'GET' && !url.endsWith('/me'))
					return new Response(null, { status: 503 });
				return undefined;
			});
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');
			await chooseCorrect();
			expect((await entryText()).value).toBe('Open again.\n\nThe beer is flat.');
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			await showsText('Dark by nine.');
			expect(sent).toHaveLength(1);
		});

		it('is saved at once after an earlier try of that text turned out to have arrived', async () => {
			const notebook = withJournal();
			const answers = losingFirstAnswer(notebook);
			let down = false;
			openJournal(notebook, (request) =>
				down && request.method === 'GET' && !request.url.endsWith('/me')
					? new Response(null, { status: 503 })
					: answers(request)
			);
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await sendIt();
			await screen.findByRole('button', { name: m.sheet_retry() });
			await typeInBar('The beer is warm.');
			// From here on only the refusal says what is in the journal.
			down = true;
			await sendIt();
			await closeChoice();
			await showsText('The beer is flat.');
			down = false;
			await chooseCorrect();
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
		});

		it('says why it was not saved also while that text is on its way', async () => {
			const pending = Promise.withResolvers<Response>();
			await typeDark(withJournal(), ({ method }) => {
				if (method === 'PATCH') return losing();
				return method === 'POST' ? pending.promise : undefined;
			});
			await pressThere(m.correct_save());
			await refused();
			(await entrySheet()).close();
			await noEntrySheet();
			await typeInBar('The beer is flat.');
			await sendIt();

			await chooseCorrect();

			expect(await refused()).toBe(notSaved(m.server_unreachable()));
			expect(screen.getByText(m.sheet_saving())).toBeTruthy();
		});

		it('opens no choice about that text when a save that Back left has failed', async () => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			const answer = Promise.withResolvers<Response>();
			const page = openJournal(notebook, ({ method }) => {
				if (method === 'PATCH') return answer.promise;
				return method === 'POST'
					? savedBefore({ ...inn, journal: notebook.journals['inn'] ?? [] })
					: undefined;
			});
			await screen.findByText('Open again.');
			await typeInBar('Dark by nine.');
			await sendIt();
			await closeChoice();
			await chooseCorrect();
			await typeEntry('Dark by eight.');
			await pressThere(m.correct_save());
			leaveFor();
			await page.rerender({ params: inSaltRoad() });
			leaveFor('inn');
			await page.rerender({ params: inSaltRoad('inn') });
			await screen.findByText('Open again.');

			answer.reject(new TypeError());

			// Said above the journal or on the lists only once the save has ended.
			await screen.findByText(m.entry_correction_not_saved(named));
			expect(noChoice()).toBeNull();
		});

		it('has the sheet with both of its texts wait until this one is closed', async () => {
			const notebook = withJournal();
			const answer = Promise.withResolvers<Response>();
			openJournal(notebook, ({ method }) => (method === 'POST' ? answer.promise : undefined));
			await screen.findByText('Open again.');
			await typeInBar('Dark by nine.');
			await sendIt();
			await chooseCorrect();

			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			answer.resolve(savedBefore({ ...inn, journal: notebook.journals['inn'] ?? [] }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.sheet_saving())).toBeNull();
			});
			await tick();

			expect(noChoice()).toBeNull();
			(await entrySheet()).close();
			await bothTexts();
		});
	});

	it.each([
		['the login has ended', notLoggedIn, () => m.login_ended()],
		['there is no such entry', noSuchEntry, () => m.not_saved_no_entry()]
	])('says why it is not saved when %s', async (_, refusal, why) => {
		await typeDark(withJournal(), patches(refusal));

		await pressThere(m.correct_save());

		expect(await refused()).toBe(notSaved(why()));
		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it.each([
		['an entry', noSuchEntry],
		['what the text mentions', noSuchMention],
		['the list of a new entity', noSuchList]
	])('reads the campaign as soon as %s turns out not to be there', async (_, refusal) => {
		let reads = 0;
		await typeDark(withJournal(), ({ method, url }) => {
			if (url.endsWith('/campaigns')) reads += 1;
			return method === 'PATCH' ? refusal() : undefined;
		});
		const before = reads;

		await pressThere(m.correct_save());
		await refused();

		await vi.waitFor(() => {
			expect(reads).toBeGreaterThan(before);
		});
	});

	it("replaces the user's own words of a try whose answer was lost, once they typed on", async () => {
		const notebook = withJournal();
		let isFirst = true;
		await typeDark(notebook, ({ method }) => {
			if (method !== 'PATCH' || !isFirst) return undefined;
			isFirst = false;
			correctText(notebook, 'entry-2', 'Dark by nine.');
			return losing();
		});
		await pressThere(m.correct_save());
		expect(await refused()).toBe(notSaved(m.server_unreachable()));
		await typeEntry('Dark by eight.');

		await pressThere(m.sheet_retry());

		await noEntrySheet();
		expect(textOf(notebook)).toBe('Dark by eight.');
	});

	it('shows both when an earlier try that made an entity was removed since, and says which mention is plain letters', async () => {
		const answers = [losing, savedAndRemoved];
		openJournal(withJournal(), (request) => patches(() => (answers.shift() ?? losing)())(request));
		await chooseCorrect();
		await typeEntry(`At ${newMention('places', 'The Dam')}.`);
		await pressThere(m.correct_save());
		await refused();

		// The campaign has no such entity, as when it has another title by now.
		await pressThere(m.sheet_retry());

		const versions = await entryVersions(m.versions_entry_removed_heading());
		expect(bothOf(versions)).toEqual([m.versions_entry_removed(), 'At @The Dam.']);
		versions.close();
		const unlinked = m.mention_unlinked({ title: 'The Dam' });
		expect(await refused()).toBe(
			notSaved(`${m.correct_entry_removed()} ${m.correct_choose()} ${unlinked}`)
		);
		await typeEntry('At the dam.');
		await vi.waitFor(async () => {
			expect((await entrySheet()).textContent).not.toContain(unlinked);
		});
	});

	it('is open again in a page loaded afresh, before its journal is read, and can be tried again', async () => {
		const notebook = withJournal();
		const held = Promise.withResolvers<undefined>();
		let isNext = false;
		await typeDark(notebook, async ({ method, url }) => {
			if (!isNext) return method === 'PATCH' ? losing() : undefined;
			if (url.endsWith('/entities/inn')) await held.promise;
			return undefined;
		});
		await pressThere(m.correct_save());
		await refused();
		isNext = true;
		loadAt();

		expect(await refused()).toBe(notSaved(m.correct_unconfirmed()));
		expect((await entryText()).value).toBe('Dark by nine.');
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/inn');
		expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
		held.resolve(undefined);
		await screen.findByText(/Written by Zoë and/);
		await pressThere(m.sheet_retry());

		await noEntrySheet();
		await showsText('Dark by nine.');
		// The sheet opened by itself, so nothing takes the focus back.
		expect(document.activeElement).toBe(screen.getByRole('article'));
	});

	it('is offered above a journal that cannot be read, but not while the user chooses what to change there', async () => {
		let down = false;
		await typeDark(withJournal(), ({ url }) =>
			down && url.endsWith('/entities/inn') ? new Response(null, { status: 503 }) : undefined
		);
		cleanup();
		down = true;
		renderAt('inn');
		(await entrySheet()).close();
		await noEntrySheet();
		await screen.findByRole('button', goOnButton);
		await fireEvent.click(screen.getByRole('button', { name: m.panel_edit() }));
		expect(screen.queryByRole('button', goOnButton)).toBeNull();
		expect(screen.getByText(m.entry_correction_waits({ number: 2 }))).toBeTruthy();
		await fireEvent.click(screen.getByRole('button', { name: m.panel_edit_stop() }));

		await fireEvent.click(await screen.findByRole('button', goOnButton));

		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it('keeps Go on under the sheet it opened, for focus to go back to, also during a save', async () => {
		const notebook = withJournal();
		const answer = Promise.withResolvers<Response>();
		await typeDark(notebook, ({ method }) => (method === 'PATCH' ? answer.promise : undefined));
		// Its entry was removed meanwhile, so it cannot be chosen.
		notebook.journals = { inn: [] };
		returnToThePage();
		await screen.findByRole('button', goOnButton);

		await pressThere(m.correct_save());

		await within(await entrySheet()).findByText(m.sheet_saving());
		expect(screen.getByRole('button', goOnButton)).toBeTruthy();
		answer.resolve(new Response(null, { status: 503 }));
		expect(await refused()).toBe(notSaved(m.server_error({ status: 503 })));
	});

	it('is named on the lists once the sheet closes without Cancel, and choosing the entry again goes on with it', async () => {
		await typeDark(withJournal());
		expect(screen.queryByText(m.entry_correction_not_saved(named))).toBeNull();

		(await entrySheet()).close();

		expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
		// It can be chosen under Edit, so nothing is said above the journal.
		expect(screen.queryByRole('button', goOnButton)).toBeNull();
		await chooseCorrect();
		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it('is named by the new number of its session once the sessions get other ones, in the open sheet too', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		renumber(notebook, 4);

		returnToThePage();

		const ofFifth = { name: m.entry_correct_session({ number: 5 }) };
		const sheet = await screen.findByRole<HTMLDialogElement>('dialog', ofFifth);
		sheet.close();
		const fifth = { ...named, number: 5 };
		expect(await screen.findByText(m.entry_correction_not_saved(fifth))).toBeTruthy();
		// Its entry is removed by someone else, in a page loaded afresh.
		notebook.journals = { inn: [] };
		cleanup();
		openJournal(notebook);
		const goOn = { name: m.entry_correction_go_on_session({ number: 5 }) };
		expect(await screen.findByRole('button', goOn)).toBeTruthy();
		expect(screen.getByText(m.entry_correction_waits({ number: 5 }))).toBeTruthy();
	});

	it('keeps one for each entry', async () => {
		await typeDark(withJournal());
		(await entrySheet()).close();
		const first = await chooseToChange(m.entry_correct_session({ number: 1 }));

		const other = within(first).getByRole<HTMLTextAreaElement>('textbox');
		expect(other.value).toBe('Closed for the flood.');
	});

	it.each([
		['Back', true],
		['Esc', false]
	])(
		'reads the campaign as %s closes it after a try without an answer, which may have arrived',
		async (_, isBack) => {
			const notebook = withJournal();
			let reads = 0;
			const page = await typeDark(notebook, ({ method, url }) => {
				if (url.endsWith('/campaigns')) reads += 1;
				return method === 'PATCH' ? losing() : undefined;
			});
			await pressThere(m.correct_save());
			await refused();
			const before = reads;

			if (isBack) {
				leaveFor();
				await page.rerender({ params: inSaltRoad() });
			} else (await entrySheet()).close();

			await noEntrySheet();
			await vi.waitFor(() => {
				expect(reads).toBeGreaterThan(before);
			});
			expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
			expect(keptKeys()).toHaveLength(1);
		}
	);

	it('is thrown away on Cancel', async () => {
		const notebook = withJournal();
		await typeDark(notebook);

		await pressThere(m.sheet_cancel());

		await noEntrySheet();
		expect(keptKeys()).toHaveLength(0);
		await chooseCorrect();
		expect((await entryText()).value).toBe('Open again.');
	});

	it('has what another tab typed as the page is shown again', async () => {
		await typeDark(withJournal());
		const key = keptKeys()[0] ?? '';
		localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('nine', 'eight'));

		returnToThePage();
		flushSync();

		expect((await entryText()).value).toBe('Dark by eight.');
	});

	it('follows another tab that saves it', async () => {
		await typeDark(withJournal());
		(await entrySheet()).close();
		const said = await screen.findByText(m.entry_correction_not_saved(named));
		vi.spyOn(document, 'hasFocus').mockReturnValue(false);
		const key = keptKeys()[0] ?? '';
		localStorage.removeItem(key);

		window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

		await vi.waitFor(() => {
			expect(said.isConnected).toBe(false);
		});
	});

	it('is hidden from another user who logs in, and is not sent as theirs', async () => {
		const notebook = withJournal();
		const { sent } = await typeDark(notebook);
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};
		await pressThere(m.correct_save());
		expect(await refused()).toBe(notSaved(m.not_saved_another_user()));
		expect(sent).toEqual([]);
		// Joost is not part of the campaign.
		notebook.campaigns = [];

		returnToThePage();

		await noEntrySheet();
		expect(screen.queryByText(m.entry_correction_left_over(named))).toBeNull();
		expect(keptKeys()).toHaveLength(1);
	});

	it('leaves the screen when the user logs out, and stays in the browser', async () => {
		await typeDark(withJournal());

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(keptKeys()).toHaveLength(1);
	});

	it('goes on from above the journal once its entry is gone, and Cancel gives the focus to the panel', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		notebook.journals = { inn: [] };
		returnToThePage();
		await vi.waitFor(() => {
			expect(secondEntry()).toBeNull();
		});
		(await entrySheet()).close();
		await noEntrySheet();

		const goOn = await screen.findByRole('button', goOnButton);
		goOn.focus();
		await fireEvent.click(goOn);
		await pressThere(m.sheet_cancel());

		await noEntrySheet();
		expect(screen.queryByRole('button', goOnButton)).toBeNull();
		expect(document.activeElement).toBe(screen.getByRole('article'));
	});

	it('is left to read when the user is put out as they save it, without the sheet', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		notebook.campaigns = [];

		await pressThere(m.correct_save());

		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.entry_correction_left_over(named)
		});
		expect(left.value).toBe('Dark by nine.');
		await noEntrySheet();
	});

	it('is shown over the lists once its entity is gone, until it is thrown away', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		await typeEntry('Ask @[e:ferryman].');
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');
		returnToThePage();
		await vi.waitFor(() => {
			expect(screen.queryByRole('article')).toBeNull();
		});
		expect((await entryText()).value).toBe('Ask @[e:ferryman].');
		(await entrySheet()).close();

		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.entry_correction_left_over(named)
		});

		expect(left.value).toBe('Ask @Find the ferryman.');
		await fireEvent.click(screen.getByRole('button', { name: m.text_throw_away() }));
		expect(screen.queryByText(m.entry_correction_left_over(named))).toBeNull();
		expect(keptKeys()).toHaveLength(0);
	});

	it('does not open its sheet in a page loaded afresh at the address of its entity, once that is gone', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

		loadAt('inn');

		expect(await screen.findByText(m.entry_correction_left_over(named))).toBeTruthy();
		await tick();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
		vi.stubGlobal('localStorage', undefined);
		await typeDark(withJournal());
		expect(within(await entrySheet()).getByText(m.text_not_kept())).toBeTruthy();
		await typeEntry('');
		expect(screen.queryByText(m.text_not_kept())).toBeNull();
		await typeEntry('Dark by nine.');

		await pressThere(m.correct_save());

		await noEntrySheet();
		await showsText('Dark by nine.');
	});
});
