// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Adding a list on a campaign's setup, in the layout: what the screen and the campaign's page have
// after it, what waits for what, and what was typed. Which words the sheet has for each failure:
// src/lib/add-list.test.ts; focus, taps and what lies where, in a browser: client/e2e/setup-adding-list.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { listNamesIn } from '../../../../tests/support/adding-lists.ts';
import {
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving,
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
import { notLoggedIn } from '../../../../tests/support/problems.ts';
import { refused } from '../../../../tests/support/storage.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const button = () => screen.findByRole('button', { name: m.list_add() });
const { sheet, nameField, button: inSheet, says } = sheetNamed(m.list_add(), m.list_name());
const checkbox = () => sheet().getByRole('switch', { name: m.list_checkbox() });
const isOn = () => checkbox().getAttribute('aria-checked') === 'true';
const choose = (name: string) => fireEvent.click(inSheet(name));
/** Opens the sheet and has its field hold this name. */
async function typeName(name: string): Promise<void> {
	await fireEvent.click(await button());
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
const isAdded = (name: string) => screen.findByText(m.list_added({ name }));
/** Closes the open sheet, as Esc, a tap beside it and Back on a phone do. */
const closeSheet = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};
const main = () => within(screen.getByRole('main', { name: m.campaign_setup(), hidden: true }));
/** Waits until the element that `element` gives has the focus. */
const waitForFocus = (element: () => Promise<HTMLElement>) =>
	vi.waitFor(async () => {
		expect(document.activeElement).toBe(await element());
	});

/** The setup on a server that answers no change until `release`, with the kind of each change it got. */
function openHeld(notebook = saltRoad()) {
	const held = Promise.withResolvers<undefined>();
	const server = serving(notebook);
	const sent: string[] = [];
	const page = openSetup(notebook, async (request) => {
		if (request.method !== 'GET') {
			sent.push(request.method);
			await held.promise;
		}
		return server(request);
	});
	const release = () => {
		held.resolve(undefined);
	};
	return { ...page, release, sent };
}

describe('adding a list on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('closes the sheet, shows the list last, says so politely, and has the focus on the button', async () => {
		openSetup(saltRoad());
		await typeName('Ships');
		await fireEvent.click(checkbox());

		await choose(m.sheet_add());

		const said = await isAdded('Ships');
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		noSheet();
		await showsLists('Quests', 'Places', 'Ships');
		expect(screen.getByText('Ships').closest('li')?.textContent).toContain(m.list_with_checkbox());
		expect(keptKeys()).toEqual([]);
		await waitForFocus(button);
	});

	it('waits for a name that is more than blanks', async () => {
		openSetup(saltRoad());
		await fireEvent.click(await button());
		await fireEvent.click(checkbox());
		await fireEvent.input(nameField(), { target: { value: '  ' } });
		expect(inSheet(m.sheet_add()).disabled).toBe(true);

		await fireEvent.input(nameField(), { target: { value: ' S' } });

		expect(inSheet(m.sheet_add()).disabled).toBe(false);
	});

	it('adds it once when the answer was lost and the page was loaded again', async () => {
		const notebook = saltRoad();
		const server = losingFirstAnswer(notebook);
		openSetup(notebook, server);
		await typeName('Ships');
		await fireEvent.click(checkbox());
		await choose(m.sheet_add());
		await says(notSaved(m.server_unreachable()));

		openSetup(notebook, server);
		await fireEvent.click(await button());

		expect([nameField().value, isOn()]).toEqual(['Ships', true]);
		await says(notSaved(m.not_saved_unconfirmed()));
		await choose(m.sheet_retry());
		await isAdded('Ships');
		await showsLists('Quests', 'Places', 'Ships');
	});

	it('says which list has the name at the field, which takes the focus, and shows that list', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('ships');
		const [quests] = notebook.lists;
		if (quests) notebook.lists.push({ ...quests, id: 'ships', name: 'Ships', place: 4 });

		await choose(m.sheet_add());

		const why = `${m.sheet_not_saved()} ${m.not_saved_list_name({ name: 'Ships' })}`;
		await vi.waitFor(() => says(why));
		expect(document.activeElement).toBe(nameField());
		expect(nameField().value).toBe('ships');
		await showsLists('Quests', 'Places', 'Ships');
		await fireEvent.input(nameField(), { target: { value: 'Boats' } });
		expect(sheet().queryByRole('alert')).toBeNull();
		await choose(m.sheet_add());
		await showsLists('Quests', 'Places', 'Ships', 'Boats');
	});

	it('shows a list whose lost try was cancelled, and keeps nothing of it', async () => {
		const notebook = saltRoad();
		openSetup(notebook, losingFirstAnswer(notebook));
		await typeName('Ships');
		await choose(m.sheet_add());
		await says(notSaved(m.server_unreachable()));

		await choose(m.sheet_cancel());

		await showsLists('Quests', 'Places', 'Ships');
		noSheet();
		expect(keptKeys()).toEqual([]);
	});

	it('keeps what is typed when the sheet closes and over another screen, and brings it back', async () => {
		const { rerender } = openSetup(saltRoad());
		await typeName('Ships');
		await fireEvent.click(checkbox());
		await closeSheet();
		await waitForFocus(button);
		await rerender({ isOnSetup: false });
		await rerender({ isOnSetup: true });

		await fireEvent.click(await button());

		expect([nameField().value, isOn()]).toEqual(['Ships', true]);
	});

	it('says so while the browser keeps nothing', async () => {
		vi.stubGlobal('localStorage', { getItem: refused, setItem: refused, removeItem: refused });
		openSetup(saltRoad());

		await typeName('Ships');

		expect(sheet().getByText(m.text_not_kept())).toBeTruthy();
	});

	it('keeps the name when the login has ended, and adds the list after logging in again', async () => {
		const notebook = saltRoad();
		let ended = false;
		const server = serving(notebook, () => (ended ? notLoggedIn() : undefined));
		openSetup(notebook, server);
		await typeName('Ships');
		ended = true;
		await choose(m.sheet_add());
		await says(notSaved(m.login_ended()));

		ended = false;
		login.ended = false;
		openSetup(notebook, server);
		await fireEvent.click(await button());

		expect(nameField().value).toBe('Ships');
		await choose(m.sheet_retry());
		await showsLists('Quests', 'Places', 'Ships');
	});

	it('says nothing to someone else who is logged in once it was added', async () => {
		const notebook = saltRoad();
		const { release } = openHeld(notebook);
		await typeName('Ships');
		await choose(m.sheet_add());
		// Until the save is on its way, for which the page asked who is logged in.
		await settled();
		logInAsJoost(notebook);
		returnToThePage();
		await vi.waitFor(noSheet);

		release();

		await showsLists('Quests', 'Places', 'Ships');
		expect(screen.queryByText(m.list_added({ name: 'Ships' }))).toBeNull();
		await fireEvent.click(await button());
		expect(nameField().value).toBe('');
	});

	it('says that it was added when the campaign cannot be read after it, and offers no second try', async () => {
		const notebook = saltRoad();
		let isDown = false;
		const server = serving(notebook, (path, { method }) =>
			isDown && method === 'GET' && !path.endsWith('/me')
				? new Response(null, { status: 503 })
				: undefined
		);
		openSetup(notebook, async (request) => {
			const answer = await server(request);
			if (request.method === 'POST') isDown = true;
			return answer;
		});
		await typeName('Ships');

		await choose(m.sheet_add());

		await isAdded('Ships');
		expect(await screen.findByText(m.campaign_behind(), { exact: false })).toBeTruthy();
		await vi.waitFor(noSheet);
		await fireEvent.click(await button());
		expect(nameField().value).toBe('');
		expect(listNamesIn(notebook).filter((name) => name === 'Ships')).toHaveLength(1);
	});
});

describe('adding a list to a campaign that is archived', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has no button for it, and leaves a typed name to read until it is brought back', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('Ships');
		setArchived(notebook, true);

		returnToThePage();

		await says(notSaved(m.not_saved_archived()));
		expect(nameField().value).toBe('Ships');
		expect(screen.queryByRole('button', { name: m.list_add(), hidden: true })).toBeNull();
		await choose(m.sheet_add());
		await settled();
		expect(notebook.lists).toHaveLength(3);
		await closeSheet();
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));
		await fireEvent.click(await button());
		expect(nameField().value).toBe('Ships');
	});

	it('takes the sheet with nothing typed away, and gives the focus to the screen', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await fireEvent.click(await button());
		setArchived(notebook, true);

		returnToThePage();

		await screen.findByText(m.campaign_archived());
		await vi.waitFor(noSheet);
		await waitForFocus(() => screen.findByRole('main'));
	});
});

describe('while a list is saved on the setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('says so in the sheet, sends one request, and lets nothing change', async () => {
		const { release, sent } = openHeld();
		await typeName('Ships');

		await choose(m.sheet_add());
		await choose(m.sheet_add());
		await fireEvent.click(checkbox());

		expect(sheet().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect([nameField().readOnly, isOn()]).toEqual([true, false]);
		expect(inSheet(m.sheet_cancel()).disabled).toBe(true);
		release();
		await isAdded('Ships');
		await showsLists('Quests', 'Places', 'Ships');
		expect(sent).toEqual(['POST']);
	});

	it.each([
		['its sheet', false],
		['the screen', true]
	])('has the archiving wait for a list whose save outlasts %s', async (_, leaves) => {
		const { release, rerender, sent } = openHeld();
		await typeName('Ships');
		await choose(m.sheet_add());
		await closeSheet();
		if (leaves) {
			await rerender({ isOnSetup: false });
			await rerender({ isOnSetup: true });
		}
		expect(await main().findByText(m.sheet_saving())).toBeTruthy();
		const archive = () => screen.findByRole('button', { name: m.campaign_archive() });

		await fireEvent.click(await archive());

		noSheet();
		expect((await archive()).getAttribute('aria-disabled')).toBe('true');
		release();
		await showsLists('Quests', 'Places', 'Ships');
		await vi.waitFor(() => {
			expect(main().queryByText(m.sheet_saving())).toBeNull();
		});
		expect(sent).toEqual(['POST']);
		await fireEvent.click(await archive());
		expect(screen.getByRole('dialog')).toBeTruthy();
	});

	it('has the button wait for the archiving when Back closed the question', async () => {
		const { release, sent } = openHeld();
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_archive() }));
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_archive_confirm() }));
		await closeSheet();
		expect((await button()).getAttribute('aria-disabled')).toBe('true');

		await fireEvent.click(await button());

		noSheet();
		release();
		await main().findByText(m.campaign_archived());
		expect(sent).toEqual(['PATCH']);
	});
});

describe(
	'a list just added on the setup, without loading the page again',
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

		/** Adds Ships, and goes to the campaign's page, or to an entity on it. */
		async function addAndGo(notebook: Notebook, entity?: string): Promise<void> {
			const { rerender } = openSetup(notebook);
			await typeName('Ships');
			await choose(m.sheet_add());
			await showsLists('Quests', 'Places', 'Ships');
			await rerender({ isOnSetup: false, params: inSaltRoad(entity) });
		}

		it('is a tab, and a choice in the sheet that adds an entity', async () => {
			await addAndGo(saltRoad());

			expect(await screen.findByRole('radio', { name: 'Ships' })).toBeTruthy();
			await tapPlus();
			expect(entitySheet()).toBeTruthy();
			expect(within(list()).getByRole('option', { name: 'Ships' })).toBeTruthy();
		});

		it('is a place to move an entity to', async () => {
			await addAndGo(withJournal(), 'inn');

			await fireEvent.click(
				await screen.findByRole('button', { name: m.move_heading(), hidden: true })
			);

			const lists = within(await screen.findByRole('dialog', { name: m.move_heading() }));
			expect(lists.getByRole('button', { name: 'Ships' })).toBeTruthy();
		});

		it('is a place for a new entity in the offer after an @', async () => {
			await addAndGo(withJournal(), 'inn');
			const bar = await field();
			bar.focus();
			bar.value = '@The Gull';
			bar.setSelectionRange(9, 9);

			await fireEvent.input(bar);

			const offered = { name: m.mention_create_in({ title: 'The Gull', list: 'Ships' }) };
			expect(await screen.findByRole('option', offered)).toBeTruthy();
		});
	}
);
