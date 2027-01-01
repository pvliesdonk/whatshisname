// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting a list on a campaign's setup, in the layout: what the screen and the campaign's page
// have after it, where the focus goes, what waits for what, and what was typed. Which words the
// sheet has for each failure, and when it reads: src/lib/correct-list.test.ts; taps, the focus and
// what lies where, in a browser: client/e2e/setup-correcting-list.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	changeList,
	losingFirstCorrection,
	saltRoad,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { standInForInsertText } from '../../../../tests/support/insert-text.ts';
import { inSaltRoad } from '../../../../tests/support/navigation.ts';
import {
	keptKeys,
	notSaved,
	returnToThePage,
	settled,
	withJournal
} from '../../../../tests/support/page.ts';
import { list, sheet as entitySheet, tapPlus } from '../../../../tests/support/page-adding.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { field, setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const pencilOf = (name: string) => screen.findByRole('button', { name: m.list_edit({ name }) });
const { sheet, nameField, button, says } = sheetNamed(m.list_edit_heading(), m.list_name());
const checkbox = () => sheet().getByRole('switch', { name: m.list_checkbox() });
const isOn = () => checkbox().getAttribute('aria-checked') === 'true';
const choose = (name: string) => fireEvent.click(button(name));
const main = () => within(screen.getByRole('main', { name: m.campaign_setup(), hidden: true }));
/** Opens the sheet of a list and has its field hold this name. */
async function typeName(name: string, of = 'Quests'): Promise<void> {
	await fireEvent.click(await pencilOf(of));
	await fireEvent.input(nameField(), { target: { value: name } });
}
/** Waits until the setup has these lists. */
const showsLists = (...names: string[]) =>
	vi.waitFor(() => {
		const rows = within(
			screen.getByRole('list', { name: m.campaign_lists(), hidden: true })
		).getAllByRole('listitem', { hidden: true });
		expect(rows.map((row) => row.querySelector('p')?.textContent)).toEqual(names);
	});
/** Closes the open sheet, as Esc, a tap beside it and Back on a phone do. */
const closeSheet = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};
/** Waits until the element that `element` gives has the focus. */
const waitForFocus = (element: () => HTMLElement | Promise<HTMLElement>) =>
	vi.waitFor(async () => {
		expect(document.activeElement).toBe(await element());
	});
const archiveButton = () => screen.findByRole('button', { name: m.campaign_archive() });
/** Someone else archives a list. */
function putAway(notebook: Notebook, id: string): void {
	notebook.lists = notebook.lists.map((each) =>
		each.id === id ? { ...each, archived: true } : each
	);
}
const bothVersions = async () =>
	within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));

/** Someone else renames Quests while this page types another name for it, which it then saves. */
async function meetAnother(notebook: Notebook) {
	openSetup(notebook);
	await typeName('Errands');
	changeList(notebook, 'quests', { name: 'Tasks' });
	await choose(m.correct_save());
	return bothVersions();
}

describe('correcting a list on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('closes the sheet, shows the new name and no checkbox, and has the focus on the pencil of that list', async () => {
		openSetup(saltRoad());
		await typeName('Errands');
		expect(isOn()).toBe(true);
		await fireEvent.click(checkbox());

		await choose(m.correct_save());

		await showsLists('Errands', 'Places');
		noSheet();
		expect(screen.queryByText(m.list_with_checkbox())).toBeNull();
		expect(keptKeys()).toEqual([]);
		await waitForFocus(() => pencilOf('Errands'));
	});

	it('has the focus on the pencil of the same list when the read after the save moved its row', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('Harbours', 'Places');
		notebook.lists = notebook.lists.toReversed();

		await choose(m.correct_save());

		await showsLists('Harbours', 'Quests');
		await waitForFocus(() => pencilOf('Harbours'));
	});

	it('leaves the focus on a pencil whose row a read moves, and gives it to the screen when the list goes', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		const pencil = await pencilOf('Quests');
		pencil.focus();
		notebook.lists = notebook.lists.toReversed();
		returnToThePage();
		await showsLists('Places', 'Quests');
		await waitForFocus(() => pencil);

		putAway(notebook, 'quests');
		returnToThePage();

		await showsLists('Places');
		await waitForFocus(() => screen.findByRole('main'));
	});

	it('brings back what was typed for that list alone, by its pencil, after a reload too', async () => {
		const notebook = saltRoad();
		const server = losingFirstCorrection(notebook);
		openSetup(notebook, server);
		await typeName('Errands');
		await fireEvent.click(checkbox());
		await closeSheet();
		await fireEvent.click(await pencilOf('Places'));
		expect([nameField().value, isOn()]).toEqual(['Places', false]);
		await closeSheet();

		openSetup(notebook, server);
		await fireEvent.click(await pencilOf('Quests'));

		expect([nameField().value, isOn()]).toEqual(['Errands', false]);
		await choose(m.correct_save());
		await says(notSaved(m.server_unreachable()));
		await choose(m.sheet_retry());
		await showsLists('Errands', 'Places');
	});

	it("has the campaign's page read what became of a save that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { rerender, wait } = openSetup(saltRoad());
		wait.held = held.promise;
		await typeName('Errands');
		await choose(m.correct_save());
		await rerender({ isOnSetup: false });
		await screen.findByRole('radio', { name: 'Quests' });
		await settled();

		held.resolve(undefined);

		expect(await screen.findByRole('radio', { name: 'Errands' })).toBeTruthy();
		expect(keptKeys()).toEqual([]);
	});

	it('throws away what is typed by Cancel', async () => {
		openSetup(saltRoad());
		await typeName('Errands');

		await choose(m.sheet_cancel());

		await vi.waitFor(noSheet);
		expect(keptKeys()).toEqual([]);
		await waitForFocus(() => pencilOf('Quests'));
		await fireEvent.click(await pencilOf('Quests'));
		expect([nameField().value, isOn()]).toEqual(['Quests', true]);
	});

	it('says which list has the name at the field, which takes the focus, and shows that list', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('ships');
		const [quests] = notebook.lists;
		if (quests) notebook.lists.push({ ...quests, id: 'ships', name: 'Ships', place: 4 });

		await choose(m.correct_save());

		const why = `${m.sheet_not_saved()} ${m.not_saved_list_name({ name: 'Ships' })}`;
		await vi.waitFor(() => says(why));
		expect(document.activeElement).toBe(nameField());
		await showsLists('Quests', 'Places', 'Ships');
	});

	it.each([
		[m.versions_save(), 'Errands'],
		[m.versions_leave(), 'Tasks']
	])(
		'shows both versions of a name that someone else changed, and "%s" does so',
		async (choice, name) => {
			const both = await meetAnother(saltRoad());
			expect(both.getByText('Tasks')).toBeTruthy();
			expect(both.getByText('Errands')).toBeTruthy();

			await fireEvent.click(both.getByRole('button', { name: choice }));

			await vi.waitFor(noSheet);
			await showsLists(name, 'Places');
			await waitForFocus(() => pencilOf(name));
		}
	);

	it('has the focus on the name when the choice goes by itself, as when another tab took the name back', async () => {
		await meetAnother(saltRoad());
		const [key = ''] = keptKeys();
		const kept = JSON.parse(localStorage.getItem(key) ?? '') as { words: object };
		const words = { ...kept.words, name: 'Tasks' };
		localStorage.setItem(key, JSON.stringify({ ...kept, words }));

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog', { name: m.versions_name_heading() })).toBeNull();
		});
		await waitForFocus(nameField);
	});
});

describe('a list that went while it was corrected', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('leaves what is typed to read, says why it is not saved, and gives the focus to the screen after it', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('Errands');
		putAway(notebook, 'quests');

		returnToThePage();

		const heading = m.campaign_lists_archived();
		await says(notSaved(m.not_saved_list_archived({ heading })));
		expect(nameField().value).toBe('Errands');
		expect(button(m.correct_save()).disabled).toBe(true);
		await showsLists('Places');
		await closeSheet();
		const archived = screen.getByRole('list', { name: heading });
		expect(within(archived).getByText('Quests')).toBeTruthy();
		await waitForFocus(() => screen.findByRole('main'));
	});

	it('takes the sheet with nothing corrected away', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await fireEvent.click(await pencilOf('Quests'));
		putAway(notebook, 'quests');

		returnToThePage();

		await vi.waitFor(noSheet);
		await waitForFocus(() => screen.findByRole('main'));
	});

	it('leaves the focus on the screen when the sheet says that it closed after a read took it away', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await fireEvent.click(await pencilOf('Quests'));
		const dialog = screen.getByRole<HTMLDialogElement>('dialog');
		putAway(notebook, 'quests');
		returnToThePage();
		await vi.waitFor(noSheet);
		await waitForFocus(() => screen.findByRole('main'));

		// A browser says so in a task of its own, by when a read can have come between.
		dialog.dispatchEvent(new Event('close'));
		await settled();

		expect(document.activeElement).toBe(screen.getByRole('main'));
	});

	it('is corrected all the same by a save before the page knew, after which its row goes', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('Errands');
		putAway(notebook, 'quests');

		await choose(m.correct_save());

		await showsLists('Places');
		await vi.waitFor(noSheet);
		await waitForFocus(() => screen.findByRole('main'));
		expect(notebook.lists.find(({ id }) => id === 'quests')?.name).toBe('Errands');
	});
});

describe('correcting a list and archiving the campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the archiving wait for a save that outlasts its sheet, and says so', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openSetup(saltRoad());
		wait.held = held.promise;
		await typeName('Errands');
		await choose(m.correct_save());
		await closeSheet();
		expect(await main().findByText(m.sheet_saving())).toBeTruthy();

		await fireEvent.click(await archiveButton());

		noSheet();
		expect((await archiveButton()).getAttribute('aria-disabled')).toBe('true');
		held.resolve(undefined);
		await showsLists('Errands', 'Places');
		await vi.waitFor(() => {
			expect(main().queryByText(m.sheet_saving())).toBeNull();
		});
		await fireEvent.click(await archiveButton());
		expect(screen.getByRole('dialog')).toBeTruthy();
	});

	it('has the sheet alone say that it is saving while that is open', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openSetup(saltRoad());
		wait.held = held.promise;
		await typeName('Errands');

		await choose(m.correct_save());

		expect(sheet().getByText(m.sheet_saving())).toBeTruthy();
		expect(main().queryByText(m.sheet_saving())).toBeNull();
		held.resolve(undefined);
		await showsLists('Errands', 'Places');
	});

	it('has the pencils wait for the archiving, after which there are none', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openSetup(saltRoad());
		wait.held = held.promise;
		await fireEvent.click(await archiveButton());
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_archive_confirm() }));
		await closeSheet();
		expect((await pencilOf('Quests')).getAttribute('aria-disabled')).toBe('true');

		await fireEvent.click(await pencilOf('Quests'));

		noSheet();
		held.resolve(undefined);
		await main().findByText(m.campaign_archived());
		expect(screen.queryByRole('button', { name: m.list_edit({ name: 'Quests' }) })).toBeNull();
	});

	it('leaves what is typed to read once someone archived the campaign, until it is brought back', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('Errands');
		setArchived(notebook, true);

		returnToThePage();

		await says(notSaved(m.not_saved_archived()));
		await closeSheet();
		await waitForFocus(() => screen.findByRole('main'));
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));
		await fireEvent.click(await pencilOf('Quests'));
		expect(nameField().value).toBe('Errands');
	});
});

describe(
	'a list just renamed on the setup, without loading the page again',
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

		/** Renames Quests, and goes to the campaign's page, or to an entity on it. */
		async function renameAndGo(notebook: Notebook, entity?: string): Promise<void> {
			const { rerender } = openSetup(notebook);
			await typeName('Errands');
			await choose(m.correct_save());
			await showsLists('Errands', 'Places');
			await rerender({ isOnSetup: false, params: inSaltRoad(entity) });
		}

		it('has its new name on its tab, and in the sheet that adds an entity', async () => {
			await renameAndGo(saltRoad());

			expect(await screen.findByRole('radio', { name: 'Errands' })).toBeTruthy();
			expect(screen.queryByRole('radio', { name: 'Quests' })).toBeNull();
			await tapPlus();
			expect(entitySheet()).toBeTruthy();
			expect(within(list()).getByRole('option', { name: 'Errands' })).toBeTruthy();
		});

		it('has it in the sheet that moves an entity', async () => {
			await renameAndGo(withJournal(), 'inn');

			await fireEvent.click(
				await screen.findByRole('button', { name: m.move_heading(), hidden: true })
			);

			const lists = within(await screen.findByRole('dialog', { name: m.move_heading() }));
			expect(lists.getByRole('button', { name: 'Errands' })).toBeTruthy();
		});

		it('has it in the offer after an @', async () => {
			await renameAndGo(withJournal(), 'inn');
			const bar = await field();
			bar.focus();
			bar.value = '@The Gull';
			bar.setSelectionRange(9, 9);

			await fireEvent.input(bar);

			const offered = { name: m.mention_create_in({ title: 'The Gull', list: 'Errands' }) };
			expect(await screen.findByRole('option', offered)).toBeTruthy();
		});
	}
);
