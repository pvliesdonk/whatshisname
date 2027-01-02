// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Archiving a list from its sheet on a campaign's setup, in the layout: the question, what becomes
// of what is typed in the sheet, what the screens have after it, where the focus goes and what is
// said. What is said of each way that it can end: src/lib/archive-list.test.ts, and what waits for
// what: src/lib/setup-lists.test.ts; taps, and what lies where, in a browser:
// client/e2e/setup-archiving-list.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	putListAway,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { keptKeys, returnToThePage, settled } from '../../../../tests/support/page.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';
import { lastListInUse } from '../../../../tests/support/problems.ts';
import { refused } from '../../../../tests/support/storage.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const pencilOf = (name: string) => screen.findByRole('button', { name: m.list_edit({ name }) });
const { sheet, nameField, button } = sheetNamed(m.list_edit_heading(), m.list_name());
const question = (name = 'Places') =>
	within(screen.getByRole('dialog', { name: m.list_archive_question({ name }) }));
const answer = (words: string, name?: string) =>
	fireEvent.click(question(name).getByRole('button', { name: words }));
const archiveButton = () => button(m.list_archive());
const waits = (element: HTMLElement) => element.getAttribute('aria-disabled') === 'true';
const namesIn = (heading: string) =>
	screen
		.queryAllByRole('list', { name: heading, hidden: true })
		.flatMap((list) => within(list).getAllByRole('listitem', { hidden: true }))
		.map((row) => row.querySelector('p')?.textContent);
/** Waits until the setup has these lists in use and these archived ones. */
const showsLists = (used: string[], put: string[]) =>
	vi.waitFor(() => {
		expect([namesIn(m.campaign_lists()), namesIn(m.campaign_lists_archived())]).toEqual([
			used,
			put
		]);
	});
/** What is said on the page: by the screen, and by a sheet over it. */
const told = () =>
	[...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')]
		.map(({ textContent }) => textContent.trim())
		.filter(Boolean);
const saysOnly = (words: string) =>
	vi.waitFor(() => {
		expect(told()).toEqual([words]);
	});
const mainHasFocus = () =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});
const done = m.list_archived_done({ name: 'Places' });
const ABOUT = m.list_archive_about({ name: 'Places' });

/** Opens the sheet of a list and has it ask whether to archive that. */
async function askOf(name = 'Places', typed?: string): Promise<void> {
	await fireEvent.click(await pencilOf(name));
	if (typed !== undefined) await fireEvent.input(nameField(), { target: { value: typed } });
	await fireEvent.click(archiveButton());
}

/** A server that answers a change of a list with `instead` for as long as that gives something, and a read after one only while `isUp`. */
function meeting(notebook: Notebook, instead: () => Response | undefined) {
	const line = { isUp: true };
	const server = serving(notebook, (_, request) =>
		request.method === 'PATCH' ? instead() : undefined
	);
	let isTried = false;
	return {
		line,
		server: (request: Request) => {
			if (request.method === 'GET' && isTried && !line.isUp)
				return Promise.resolve(new Response(null, { status: 503 }));
			if (request.method === 'PATCH') isTried = true;
			return server(request);
		}
	};
}
const unavailable = () => new Response(null, { status: 503 });

describe('archiving a list on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('asks first, says what becomes of what is in the list, and Cancel leads back to what is typed', async () => {
		const notebook = saltRoad();
		openSetup(notebook);

		await askOf();

		expect(question().getByText(ABOUT)).toBeTruthy();
		const cancel = question().getByRole('button', { name: m.sheet_cancel() });
		expect(document.activeElement).toBe(cancel);
		await fireEvent.click(cancel);
		expect(nameField().value).toBe('Places');
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(nameField());
		});
		expect(notebook.lists.filter(({ archived }) => archived)).toHaveLength(1);
	});

	it('has the list among the archived ones, says so once, and gives the focus to the screen', async () => {
		openSetup(saltRoad());
		await askOf();

		await answer(m.list_archive());

		await showsLists(['Quests'], ['Places', 'Rumours']);
		noSheet();
		await saysOnly(done);
		await mainHasFocus();
	});

	it('takes the tab of the chosen list from the main screen, without loading the page again', async () => {
		const { rerender } = openSetup(saltRoad());
		await rerender({ isOnSetup: false });
		const places = await screen.findByRole<HTMLInputElement>('radio', { name: 'Places' });
		await fireEvent.click(places);
		expect(places.checked).toBe(true);
		await rerender({ isOnSetup: true });
		await askOf();
		await answer(m.list_archive());
		await showsLists(['Quests'], ['Places', 'Rumours']);

		await rerender({ isOnSetup: false });

		const quests = await screen.findByRole<HTMLInputElement>('radio', { name: 'Quests' });
		expect(screen.getAllByRole('radio')).toHaveLength(1);
		expect(quests.checked).toBe(true);
	});

	it('says what becomes of what was typed, which is behind the pencil once the list is back', async () => {
		const notebook = saltRoad();
		openSetup(notebook);

		await askOf('Places', 'Harbours');

		expect(question().getByText(`${ABOUT} ${m.list_archive_typed()}`)).toBeTruthy();
		await answer(m.list_archive());
		await showsLists(['Quests'], ['Places', 'Rumours']);
		noSheet();
		expect(notebook.lists.find(({ id }) => id === 'places')?.name).toBe('Places');
		const back = screen.getByRole('button', { name: m.list_bring_back_name({ name: 'Places' }) });
		await fireEvent.click(back);
		await fireEvent.click(await pencilOf('Places'));
		expect(nameField().value).toBe('Harbours');
		expect(keptKeys()).toHaveLength(1);
	});

	it('says that what was typed goes with the page when the browser does not keep it', async () => {
		vi.stubGlobal('localStorage', { getItem: refused, setItem: refused, removeItem: refused });
		openSetup(saltRoad());

		await askOf('Places', 'Harbours');

		const words = `${ABOUT} ${m.list_archive_typed()} ${m.text_not_kept()}`;
		expect(question().getByText(words)).toBeTruthy();
	});

	it('closes the sheet, also with something typed, when the campaign cannot be read after it', async () => {
		const { line, server } = meeting(saltRoad(), () => undefined);
		openSetup(saltRoad(), server);
		await askOf('Places', 'Harbours');
		line.isUp = false;

		await answer(m.list_archive());

		await vi.waitFor(noSheet);
		expect(await screen.findByText(done)).toBeTruthy();
		await showsLists(['Quests', 'Places'], ['Rumours']);
	});

	it('says in the sheet alone why it was not done, until it is tried again', async () => {
		let isDown = true;
		const { server } = meeting(saltRoad(), () => (isDown ? unavailable() : undefined));
		openSetup(saltRoad(), server);
		await askOf();

		await answer(m.list_archive());

		await saysOnly(m.server_error({ status: 503 }));
		expect(sheet().getByRole('alert')).toBeTruthy();
		await settled();
		await saysOnly(m.server_error({ status: 503 }));
		isDown = false;
		await fireEvent.click(archiveButton());
		await answer(m.list_archive());
		await showsLists(['Quests'], ['Places', 'Rumours']);
		await saysOnly(done);
	});

	it('leaves no words of a try that failed once the sheet is closed, or what is typed is saved', async () => {
		const { server } = meeting(saltRoad(), unavailable);
		openSetup(saltRoad(), server);
		await askOf('Places', 'Harbours');
		await answer(m.list_archive());
		await saysOnly(m.server_error({ status: 503 }));

		await fireEvent.click(button(m.correct_save()));

		await vi.waitFor(() => {
			expect(sheet().getAllByRole('alert')).toHaveLength(1);
			expect(sheet().getByRole('alert').textContent).toContain(m.sheet_not_saved());
		});
		await fireEvent.click(archiveButton());
		await answer(m.list_archive());
		await vi.waitFor(() => {
			expect(sheet().getAllByRole('alert')).toHaveLength(2);
		});
		await fireEvent.click(button(m.sheet_cancel()));
		await vi.waitFor(noSheet);
		await settled();
		expect(told()).toEqual([]);
	});

	it('says what became of it under the archived lists when Back closed the sheet meanwhile', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openSetup(saltRoad());
		await askOf();
		wait.held = held.promise;
		await answer(m.list_archive());
		expect(question().getByText(m.sheet_saving())).toBeTruthy();
		const dialog = screen.getByRole<HTMLDialogElement>('dialog');
		// It is held open for the first Back, which the browser asks about, and not for the second.
		expect(await fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
		dialog.close();
		await vi.waitFor(noSheet);
		await saysOnly(m.sheet_saving());

		held.resolve(undefined);

		await showsLists(['Quests'], ['Places', 'Rumours']);
		await saysOnly(done);
	});

	it('dims Archive for the last list in use, says why, and asks nothing', async () => {
		const notebook = saltRoad();
		putListAway(notebook, 'places');
		openSetup(notebook);
		await fireEvent.click(await pencilOf('Quests'));
		expect(waits(archiveButton())).toBe(true);
		const reason = sheet().getByText(m.list_last_in_use());
		expect(archiveButton().getAttribute('aria-describedby')).toBe(reason.id);

		await fireEvent.click(archiveButton());

		expect(
			screen.queryByRole('dialog', { name: m.list_archive_question({ name: 'Quests' }) })
		).toBe(null);
	});

	it('says once why the server refused the last list, when the lists were changed meanwhile', async () => {
		const notebook = saltRoad();
		const { server } = meeting(notebook, () => {
			putListAway(notebook, 'places');
			return lastListInUse();
		});
		openSetup(notebook, server);
		await askOf('Quests');

		await answer(m.list_archive(), 'Quests');

		await showsLists(['Quests'], ['Places', 'Rumours']);
		expect(sheet().getAllByText(m.list_last_in_use())).toHaveLength(1);
		expect(sheet().getByRole('alert').textContent.trim()).toBe(m.list_last_in_use());
		expect(waits(archiveButton())).toBe(true);
	});

	it('says that it is the last list now, and no longer why an earlier try failed', async () => {
		const notebook = saltRoad();
		const { server } = meeting(notebook, () => {
			putListAway(notebook, 'places');
			return unavailable();
		});
		openSetup(notebook, server);
		await askOf('Quests');

		await answer(m.list_archive(), 'Quests');

		await saysOnly(m.list_last_in_use());
		expect(waits(archiveButton())).toBe(true);
	});

	it('takes the question away once a read finds that it is the last list, and says so in the sheet', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await askOf('Quests');
		putListAway(notebook, 'places');

		returnToThePage();

		await vi.waitFor(() => {
			expect(sheet().getByText(m.list_last_in_use())).toBeTruthy();
		});
		expect(document.activeElement).toBe(nameField());
	});

	it('has no Archive once a read finds the list archived, and gives the focus on it to the name', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await fireEvent.click(await pencilOf('Places'));
		await fireEvent.input(nameField(), { target: { value: 'Harbours' } });
		archiveButton().focus();
		putListAway(notebook, 'places');

		returnToThePage();

		await vi.waitFor(() => {
			expect(sheet().queryByRole('button', { name: m.list_archive() })).toBeNull();
		});
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(nameField());
		});
	});

	it('takes the question away with the sheet once the campaign is archived', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await askOf();
		setArchived(notebook, true);

		returnToThePage();

		await vi.waitFor(noSheet);
		await mainHasFocus();
	});

	it('has no Archive in the sheet that adds a list', async () => {
		openSetup(saltRoad());

		await fireEvent.click(await screen.findByRole('button', { name: m.list_add() }));

		const adding = within(screen.getByRole('dialog', { name: m.list_add() }));
		expect(adding.queryByRole('button', { name: m.list_archive() })).toBeNull();
	});
});
