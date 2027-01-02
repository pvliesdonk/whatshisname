// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Moving a list on a campaign's setup, in the layout: what the screen and the campaign's page have
// after it, where the focus goes, what is announced, what waits for what, and a name that was typed
// before it. What is said of each way that a move can end: src/lib/move-list.test.ts, and how long
// the buttons wait: src/lib/setup-lists.test.ts; taps, the focus and what lies where, in a browser:
// client/e2e/setup-moving-list.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { LONGEST_PAUSE } from '#lib/view/double-tap.ts';
import {
	putList,
	putListAway,
	saltRoad,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { standInForInsertText } from '../../../../tests/support/insert-text.ts';
import { inSaltRoad } from '../../../../tests/support/navigation.ts';
import { returnToThePage, settled, withJournal } from '../../../../tests/support/page.ts';
import { list, tapPlus } from '../../../../tests/support/page-adding.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { field, setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** The Salt Road with a third list in use, Ships, after Quests and Places. */
function withShips(notebook = saltRoad()): Notebook {
	const [quests] = notebook.lists;
	if (!quests) throw new Error('the Salt Road has a list');
	const ships = { ...quests, id: 'ships', name: 'Ships', has_checkbox: false, place: 3 };
	const inUse = notebook.lists.filter(({ archived }) => !archived);
	notebook.lists = [...inUse, ships, ...notebook.lists.filter(({ archived }) => archived)];
	return notebook;
}

const up = (name: string) => screen.findByRole('button', { name: m.list_move_up({ name }) });
const down = (name: string) => screen.findByRole('button', { name: m.list_move_down({ name }) });
const pencilOf = (name: string) => screen.findByRole('button', { name: m.list_edit({ name }) });
const archiveButton = () => screen.findByRole('button', { name: m.campaign_archive() });
const rows = () =>
	within(screen.getByRole('list', { name: m.campaign_lists(), hidden: true })).getAllByRole(
		'listitem',
		{ hidden: true }
	);
/** Waits until the setup has these lists, in this order. */
const showsLists = (...names: string[]) =>
	vi.waitFor(() => {
		expect(rows().map((row) => row.querySelector('p')?.textContent)).toEqual(names);
	});
const waits = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true';
/** Has the test say when time passes, and so how long the buttons wait after the rows have changed. */
const holdTime = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
/** Has that wait pass. */
const pauseEnds = () => vi.advanceTimersByTimeAsync(LONGEST_PAUSE);
const place = (at: number) => m.list_place({ place: at, count: 3 });
const isAt = (name: string, at: number) => m.list_moved({ name, where: place(at) });
/** What a screen reader is told of the moves: what stands right after the rows. */
const told = () => {
	const region = screen.getByRole('list', { name: m.campaign_lists() }).nextElementSibling
		?.firstElementChild;
	if (!(region instanceof HTMLElement) || region.ariaLive !== 'polite')
		throw new Error('nothing under the rows is announced');
	return region;
};
const says = (words: string) =>
	vi.waitFor(() => {
		expect(told().textContent.trim()).toBe(words);
	});

/** A server whose next move of a list waits for `release`, or fails once that was called with false. */
function holdingMoves(notebook: Notebook) {
	const held = Promise.withResolvers<boolean>();
	const server = serving(notebook);
	return {
		release: held.resolve,
		server: async (request: Request) => {
			const isMove = request.method === 'PATCH' && request.url.includes('/lists/');
			return !isMove || (await held.promise)
				? server(request)
				: new Response(null, { status: 503 });
		}
	};
}

describe('moving a list on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('shows the new order, says the place in the row and in full, and leaves the focus on the button', async () => {
		openSetup(withShips());
		const button = await down('Quests');

		await fireEvent.click(button);

		await showsLists('Places', 'Quests', 'Ships');
		await says(isAt('Quests', 2));
		expect(rows()[1]?.textContent).toContain(place(2));
		await settled();
		expect(document.activeElement).toBe(button);
	});

	it('leaves the focus on the button at the end of the order, where that does nothing any more', async () => {
		openSetup(withShips());
		const button = await up('Places');
		holdTime();

		await fireEvent.click(button);

		await showsLists('Places', 'Quests', 'Ships');
		expect(waits(await down('Places'))).toBe(true);
		await pauseEnds();
		expect(document.activeElement).toBe(button);
		expect(waits(await down('Places'))).toBe(false);
		expect(waits(button)).toBe(true);
	});

	it('has the buttons wait a moment when a read brings another order', async () => {
		const notebook = withShips();
		openSetup(notebook);
		expect(waits(await down('Places'))).toBe(false);
		holdTime();
		putList(notebook, 'ships', 1);

		returnToThePage();

		await showsLists('Ships', 'Quests', 'Places');
		expect(waits(await down('Quests'))).toBe(true);
		await pauseEnds();
		expect(waits(await down('Quests'))).toBe(false);
	});

	it('leaves the focus on the button when a read brings another order, in which the place is no longer said', async () => {
		const notebook = withShips();
		openSetup(notebook);
		const button = await down('Quests');
		await fireEvent.click(button);
		await says(isAt('Quests', 2));
		await settled();
		putList(notebook, 'ships', 1);

		returnToThePage();

		await showsLists('Ships', 'Places', 'Quests');
		await says('');
		await settled();
		expect(document.activeElement).toBe(button);
	});

	it('is announced once, whatever is read after it', async () => {
		openSetup(withShips());
		await fireEvent.click(await down('Quests'));
		await says(isAt('Quests', 2));
		const changes: MutationRecord[] = [];
		const observer = new MutationObserver((records) => changes.push(...records));
		observer.observe(told(), { childList: true, characterData: true, subtree: true });

		returnToThePage();
		await settled();
		returnToThePage();
		await settled();

		expect([...changes, ...observer.takeRecords()]).toEqual([]);
		expect(told().textContent.trim()).toBe(isAt('Quests', 2));
		observer.disconnect();
	});

	it('takes what was said of a list that was added away', async () => {
		openSetup(withShips());
		await fireEvent.click(await screen.findByRole('button', { name: m.list_add() }));
		const { nameField, button } = sheetNamed(m.list_add(), m.list_name());
		await fireEvent.input(nameField(), { target: { value: 'Songs' } });
		holdTime();
		await fireEvent.click(button(m.sheet_add()));
		await showsLists('Quests', 'Places', 'Ships', 'Songs');
		await screen.findByText(m.list_added({ name: 'Songs' }));
		await pauseEnds();

		await fireEvent.click(await up('Songs'));

		await showsLists('Quests', 'Places', 'Songs', 'Ships');
		expect(screen.queryByText(m.list_added({ name: 'Songs' }))).toBeNull();
	});

	it('says in its row that it is being moved, and then why it was not, and can be tried again', async () => {
		const notebook = withShips();
		const { release, server } = holdingMoves(notebook);
		openSetup(notebook, server);
		const button = await down('Quests');
		holdTime();
		await fireEvent.click(button);
		const [row] = rows();
		if (!row) throw new Error('there is no row');
		expect(within(row).getByText(m.sheet_saving())).toBeTruthy();
		await pauseEnds();
		expect(waits(await up('Ships'))).toBe(true);

		release(false);

		expect(await within(row).findByText(m.server_error({ status: 503 }))).toBeTruthy();
		await says(m.server_error({ status: 503 }));
		await showsLists('Quests', 'Places', 'Ships');
		expect(waits(await archiveButton())).toBe(false);
		// The line that says why makes the row higher.
		expect(waits(button)).toBe(true);
		await pauseEnds();
		expect(waits(button)).toBe(false);
		// It goes as the user goes on, and the row is lower again.
		await fireEvent.click(await screen.findByRole('button', { name: m.list_add() }));
		expect(within(row).queryByText(m.server_error({ status: 503 }))).toBeNull();
		expect(waits(button)).toBe(true);
	});

	it('says that a list was archived where its row was, and where it is, with the focus on the screen', async () => {
		const notebook = withShips();
		openSetup(notebook);
		const button = await down('Quests');
		putListAway(notebook, 'quests');

		await fireEvent.click(button);

		await showsLists('Places', 'Ships');
		const heading = m.campaign_lists_archived();
		await says(m.list_archived({ name: 'Quests', heading }));
		const archived = screen.getByRole('list', { name: heading });
		expect(within(archived).getByText('Quests')).toBeTruthy();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it("has the campaign's page read what became of a move that ended after the user left", async () => {
		const notebook = withShips();
		const { release, server } = holdingMoves(notebook);
		const { rerender } = openSetup(notebook, server);
		await fireEvent.click(await down('Quests'));
		await rerender({ isOnSetup: false });
		await screen.findByRole('radio', { name: 'Quests' });
		await settled();

		release(true);

		await showsTabs('Places', 'Quests', 'Ships');
	});
});

/** Waits until the main screen has the tabs of these lists, in this order. */
const showsTabs = (...names: string[]) =>
	vi.waitFor(() => {
		const tabs = screen.getAllByRole<HTMLInputElement>('radio');
		expect(tabs.map((tab) => tab.labels?.[0]?.textContent.trim())).toEqual(names);
	});

describe('moving a list and what else the setup saves', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the archiving, the pencils and the button that adds a list wait for a move', async () => {
		const notebook = withShips();
		const { release, server } = holdingMoves(notebook);
		openSetup(notebook, server);
		await fireEvent.click(await down('Quests'));

		for (const button of [
			await archiveButton(),
			await pencilOf('Places'),
			await screen.findByRole('button', { name: m.list_add() })
		]) {
			expect(waits(button)).toBe(true);
			await fireEvent.click(button);
			noSheet();
		}

		release(true);
		await showsLists('Places', 'Quests', 'Ships');
		await vi.waitFor(async () => {
			expect(waits(await archiveButton())).toBe(false);
		});
		await fireEvent.click(await archiveButton());
		expect(screen.getByRole('dialog')).toBeTruthy();
	});

	it('leaves a name that was typed for the list, which is saved after it without moving the list', async () => {
		const notebook = withShips();
		openSetup(notebook);
		const { nameField, button } = sheetNamed(m.list_edit_heading(), m.list_name());
		await fireEvent.click(await pencilOf('Quests'));
		await fireEvent.input(nameField(), { target: { value: 'Errands' } });
		screen.getByRole<HTMLDialogElement>('dialog').close();
		await vi.waitFor(noSheet);

		await fireEvent.click(await down('Quests'));
		await showsLists('Places', 'Quests', 'Ships');
		await fireEvent.click(await pencilOf('Quests'));
		expect(nameField().value).toBe('Errands');
		await fireEvent.click(button(m.correct_save()));

		await vi.waitFor(noSheet);
		await showsLists('Places', 'Errands', 'Ships');
	});
});

describe(
	'a list just moved on the setup, without loading the page again',
	{ tags: ['medium'] },
	() => {
		let takeAway: () => void;
		beforeEach(() => {
			setUpWriting();
			takeAway = standInForInsertText();
		});
		afterEach(() => {
			takeAway();
			tearDownWriting();
		});

		/** Moves Ships between Quests and Places, and goes to the campaign's page, or to an entity on it. */
		async function moveAndGo(notebook: Notebook, entity?: string): Promise<void> {
			const { rerender } = openSetup(withShips(notebook));
			await fireEvent.click(await up('Ships'));
			await showsLists('Quests', 'Ships', 'Places');
			await rerender({ isOnSetup: false, params: inSaltRoad(entity) });
		}

		it('has its new place among the tabs, and in the sheet that adds an entity', async () => {
			await moveAndGo(saltRoad());

			await showsTabs('Quests', 'Ships', 'Places');
			await tapPlus();
			const options = within(list()).getAllByRole('option');
			expect(options.map(({ textContent }) => textContent.trim())).toEqual([
				'Quests',
				'Ships',
				'Places'
			]);
		});

		it('has it in the sheet that moves an entity', async () => {
			await moveAndGo(withJournal(), 'inn');

			await fireEvent.click(
				await screen.findByRole('button', { name: m.move_heading(), hidden: true })
			);

			const sheet = within(await screen.findByRole('dialog', { name: m.move_heading() }));
			const names = sheet.getAllByRole('listitem').map(({ textContent }) => textContent.trim());
			expect(names).toEqual(['Quests', 'Ships', expect.stringMatching(/^Places\b/)]);
		});

		it('has it in the offer after an @', async () => {
			await moveAndGo(withJournal(), 'inn');
			const bar = await field();
			bar.focus();
			bar.value = '@The Gull';
			bar.setSelectionRange(9, 9);

			await fireEvent.input(bar);

			const title = 'The Gull';
			await screen.findByRole('option', { name: m.mention_create_in({ title, list: 'Ships' }) });
			const offered = screen.getAllByRole('option').map(({ textContent }) => textContent.trim());
			expect(offered).toEqual(['Quests', 'Ships', 'Places']);
		});
	}
);
