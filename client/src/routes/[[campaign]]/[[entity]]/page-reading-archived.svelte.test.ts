// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page of an archived campaign, and of one that a read finds archived while it is open: what
// it offers, and what becomes of what was typed. What a refused save says is in
// page-archived.svelte.test.ts; where focus goes in a browser, client/e2e/page.spec.ts.

import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	correctText,
	entry,
	leaveForLowTide,
	saltRoad,
	servingBoth,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { mediaQueries } from '../../../../tests/support/media.ts';
import { inSaltRoad } from '../../../../tests/support/navigation.ts';
import {
	keptKeys,
	loadAt,
	notSaved,
	openAt,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import { tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	alert,
	field,
	journal,
	open,
	press,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const correctSecond = m.entry_correct_session({ number: 2 });
/** What changes something, on the lists and in the inn's panel. */
const changes = [
	m.session_name({ number: 2 }),
	m.add_entity(),
	m.panel_edit(),
	m.panel_more(),
	correctSecond,
	m.bar_send()
];
/** Of those, what the page has, also behind the panel or in a closed menu. */
const offered = () =>
	changes.filter((name) => screen.queryAllByRole('button', { name, hidden: true }).length > 0);
/** How often the page says that the campaign is archived. */
const lines = () => screen.queryAllByText(m.campaign_archived());
/** Waits until the inn's journal shows a text. */
const showsText = async (text: string) =>
	within(await screen.findByRole('article', { name: 'The Bitter Cup' })).findByText(text);
const sheet = (name: string) => screen.queryByRole('dialog', { name });

/** A read finds the campaign archived, or in use again, and the page shows that. */
async function found(notebook: Notebook, archived: boolean): Promise<void> {
	setArchived(notebook, archived);
	returnToThePage();
	await waitFor(() => {
		expect(lines().length > 0).toBe(archived);
	});
}

/** The inn's panel, with a journal, in the campaign while it is in use. */
async function openInn(notebook = withJournal()) {
	const page = open(notebook);
	await screen.findByRole('button', { name: correctSecond });
	return { ...page, notebook };
}

describe('an archived campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('says so and offers nothing that changes it, and all of it can be read', async () => {
		const notebook = withJournal();
		correctText(notebook, 'entry-1', 'Asked for @[e:ferryman].');
		setArchived(notebook, true);
		open(notebook);

		expect(await showsText('Open again.')).toBeTruthy();

		expect(offered()).toEqual([]);
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(lines()).toHaveLength(2);
		expect(within(screen.getByRole('article')).getByText(m.campaign_archived())).toBeTruthy();
		expect(journal().getByRole('link').getAttribute('href')).toBe('#/salt-road/ferryman');
		expect(screen.getByRole('button', { name: m.panel_back({ list: 'Places' }) })).toBeTruthy();
	});

	it('says it once on a tablet, beside whose panel the line is in sight', async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const notebook = withJournal();
		setArchived(notebook, true);
		open(notebook);

		await showsText('Open again.');

		expect(lines()).toHaveLength(1);
		expect(within(screen.getByRole('article')).queryByText(m.campaign_archived())).toBeNull();
	});

	it('is said politely when a read finds it, and all is offered again once one finds it in use', async () => {
		const { notebook } = await openInn();
		expect(offered()).toEqual(changes);

		await found(notebook, true);
		for (const line of lines())
			expect(line.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(offered()).toEqual([]);

		await found(notebook, false);
		expect(offered()).toEqual(changes);
		expect((await field()).value).toBe('');
	});

	it('gives the focus of a control that goes to the panel, or to the lists', async () => {
		const { notebook } = await openInn();
		screen.getByRole('button', { name: m.panel_edit() }).focus();
		await found(notebook, true);
		await waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('article'));
		});

		setArchived(notebook, false);
		loadAt();
		(await screen.findByRole('button', { name: m.add_entity() })).focus();
		await found(notebook, true);
		await waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('gives way to one in use at an address that names neither, and the open sheet goes', async () => {
		const [road, lowTide] = [saltRoad(), saltRoad()];
		leaveForLowTide(lowTide);
		vi.stubGlobal('fetch', servingBoth(road, lowTide));
		// The newest in use opens, Low Tide.
		openAt({ campaign: 'lamp' });
		await screen.findByRole('heading', { level: 1, name: /Low Tide/ });
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		setArchived(lowTide, true);

		returnToThePage();

		expect(await screen.findByRole('heading', { level: 1, name: /The Salt Road/ })).toBeTruthy();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(lines()).toEqual([]);
		expect(keptKeys()).toHaveLength(1);
	});
});

describe('what is open as a read finds the campaign archived', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	/** A sheet with a field: its name, what opens it, and the name of that field. */
	const sheets: [string, string, string, string][] = [
		['adds an entity', m.sheet_heading(), m.add_entity(), m.sheet_title()],
		['corrects the entity', m.correct_heading(), m.panel_edit(), m.correct_title()],
		['corrects an entry', correctSecond, correctSecond, m.correct_entry_text()]
	];

	/** The lists or the inn's panel, with that sheet open, and its field. */
	async function openSheet(name: string, opener: string, label: string) {
		const notebook = withJournal();
		const page = open(notebook);
		await screen.findByRole('button', { name: correctSecond });
		await fireEvent.click(screen.getByRole('button', { name: opener, hidden: true }));
		const dialog = within(await screen.findByRole('dialog', { name }));
		return { ...page, notebook, dialog, typed: dialog.getByRole('textbox', { name: label }) };
	}

	it.each(sheets)(
		'is the sheet that %s: without anything typed it goes, and does not come back',
		async (_, name, opener, label) => {
			const { notebook } = await openSheet(name, opener, label);

			await found(notebook, true);

			await waitFor(() => {
				expect(sheet(name)).toBeNull();
			});
			await waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('article'));
			});
			await found(notebook, false);
			expect(sheet(name)).toBeNull();
		}
	);

	it.each(sheets)(
		'is the sheet that %s: with something typed it stays, and says why until the user leaves it',
		async (_, name, opener, label) => {
			const { notebook, dialog, typed } = await openSheet(name, opener, label);
			await fireEvent.input(typed, { target: { value: 'Dark by nine.' } });

			await found(notebook, true);

			const says = (await dialog.findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
			expect(says).toBe(notSaved(m.not_saved_archived()));
			expect(typed).toHaveProperty('value', 'Dark by nine.');

			screen.getByRole<HTMLDialogElement>('dialog', { name }).close();
			await waitFor(() => {
				expect(sheet(name)).toBeNull();
			});
			expect(screen.queryByText(/not saved/i)).toBeNull();
			expect(keptKeys()).toHaveLength(1);

			await found(notebook, false);
			await fireEvent.click(await screen.findByRole('button', { name: opener, hidden: true }));
			const again = within(await screen.findByRole('dialog', { name }));
			expect(again.getByRole('textbox', { name: label })).toHaveProperty('value', 'Dark by nine.');
		}
	);

	it('is the sheet that moves an entity, which goes', async () => {
		const { notebook } = await openInn();
		// Under More, whose menu jsdom cannot open.
		await fireEvent.click(screen.getByRole('button', { name: m.move_heading(), hidden: true }));
		expect(sheet(m.move_heading())).toBeTruthy();

		await found(notebook, true);

		await waitFor(() => {
			expect(sheet(m.move_heading())).toBeNull();
		});
	});

	it('is the sheet of the session, which goes', async () => {
		const { notebook } = await openInn();
		await press(m.session_name({ number: 2 }));
		await press(m.session_start({ number: 3 }));
		expect(screen.getByRole('dialog')).toBeTruthy();

		await found(notebook, true);

		await waitFor(() => {
			expect(screen.queryByRole('dialog')).toBeNull();
		});
	});

	it('is the bar with a text, which stays, is refused again and is added once the campaign is back', async () => {
		const { notebook, sent } = await openInn();
		await type('Dark by nine.');

		await found(notebook, true);

		expect(alert()).toBe(notSaved(m.not_saved_archived()));
		expect(offered()).toEqual([m.bar_send()]);
		await press(m.bar_send());
		await waitFor(() => {
			expect(sent).toHaveLength(1);
			expect(alert()).toBe(notSaved(m.not_saved_archived()));
		});
		expect((await field()).value).toBe('Dark by nine.');

		setArchived(notebook, false);
		await press(m.sheet_retry());

		expect(await showsText('Dark by nine.')).toBeTruthy();
		await waitFor(() => {
			expect(lines()).toEqual([]);
		});
	});

	it('is the bar with a text that is emptied, which goes at the next read', async () => {
		const { notebook } = await openInn();
		await type('Dark by nine.');
		await found(notebook, true);
		await type('');
		expect(screen.queryByRole('alert')).toBeNull();

		returnToThePage();

		await waitFor(() => {
			expect(offered()).toEqual([]);
		});
	});
});

describe('what is kept for an archived campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('shows nowhere once its panel was left, also in a page loaded again, until the campaign is back', async () => {
		const { notebook } = await openInn();
		await type('Dark by nine.');
		await found(notebook, true);

		loadAt();
		await screen.findByText(m.campaign_archived());
		expect(screen.queryByText(/not saved/i)).toBeNull();
		loadAt('inn');
		await showsText('Open again.');
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(keptKeys()).toHaveLength(1);

		await found(notebook, false);
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('does not come back in a panel that is opened again', async () => {
		const { notebook, rerender } = await openInn();
		await type('Dark by nine.');
		await found(notebook, true);
		expect(screen.getByRole('textbox')).toBeTruthy();

		await rerender({ params: inSaltRoad('ferryman') });
		await screen.findByRole('article', { name: 'Find the ferryman' });
		await rerender({ params: inSaltRoad('inn') });
		await screen.findByRole('article', { name: 'The Bitter Cup' });

		expect(screen.queryByRole('textbox')).toBeNull();
	});

	it('is hidden of an entity that is gone, with what throws it away, and shows again with the campaign', async () => {
		const { notebook } = await openInn();
		await type('Dark by nine.');
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');
		setArchived(notebook, true);

		loadAt();
		await screen.findByText(m.campaign_archived());
		expect(screen.queryByRole('button', { name: m.text_throw_away() })).toBeNull();

		await found(notebook, false);
		expect(await screen.findByRole('button', { name: m.text_throw_away() })).toBeTruthy();
	});

	it('has no sheet of a correction open by itself, nor the way to it above the journal', async () => {
		const { notebook } = await openInn();
		await fireEvent.click(screen.getByRole('button', { name: correctSecond }));
		const dialog = within(await screen.findByRole('dialog', { name: correctSecond }));
		const typed = dialog.getByRole('textbox', { name: m.correct_entry_text() });
		await fireEvent.input(typed, { target: { value: 'Burned down.' } });
		// Without the entry its correction has no Correct, but a line above the journal.
		notebook.journals = { inn: [entry(1, 'Closed for the flood.')] };
		setArchived(notebook, true);

		loadAt('inn');
		await showsText('Closed for the flood.');

		expect(screen.queryByRole('dialog')).toBeNull();
		const goOn = { name: m.entry_correction_go_on_session({ number: 2 }) };
		expect(screen.queryByRole('button', goOn)).toBeNull();
		await found(notebook, false);
		expect(await screen.findByRole('button', goOn)).toBeTruthy();
	});
});
