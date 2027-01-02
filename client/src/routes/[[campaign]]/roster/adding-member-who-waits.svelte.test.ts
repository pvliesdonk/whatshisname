// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Adding a member who waits for a username that no user has yet, on a campaign's roster in the
// layout: the button in the picker, the username in the sheet, what is sent and what is said once
// the member is there, and when one that the browser kept can go. What the line says and for how
// long a username stands there: src/lib/user-to-add.test.ts; the words for each way that a try can
// end: src/lib/add-member.test.ts; the button itself: waiting-for-username.svelte.test.ts; what
// lies where, in a browser: client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { linksIn, namesIn, SANNEVOS, waitsIn } from '../../../../tests/support/adding-members.ts';
import {
	link,
	logInAs,
	saltRoad,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { keptKeys, returnToThePage } from '../../../../tests/support/page.ts';
import { noSheet, openRoster, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const { sheet, nameField, button } = sheetNamed(m.member_add());
const typeName = (value: string) => fireEvent.input(nameField(), { target: { value } });
const press = (name: string) => fireEvent.click(button(name));
const add = () => button(m.sheet_add());
const chooseButton = () => button(m.member_choose_user_name());
const line = () => within(sheet().getByRole('region', { name: m.member_user() }));
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});

/** Opens the sheet, with this name typed. */
async function openSheet(name: string): Promise<void> {
	await fireEvent.click(await screen.findByRole('button', { name: m.member_add() }));
	if (name) await typeName(name);
}

/** Opens the picker with this heading from the sheet, types a username there, and chooses to wait for it once it says so. */
async function chooseToWait(username: string, heading: string, said: string): Promise<void> {
	await fireEvent.click(chooseButton());
	const picker = within(await screen.findByRole('dialog', { name: heading }));
	await fireEvent.input(picker.getByRole('textbox'), { target: { value: username } });
	const wait = await picker.findByRole('button', { name: m.users_wait({ username }) });
	expect(picker.getByText(said)).toBeDefined();
	await fireEvent.click(wait);
	await vi.waitFor(() => {
		expect(screen.getAllByRole('dialog')).toHaveLength(1);
	});
}
const waitAs = (name: string, username: string) =>
	chooseToWait(username, m.users_heading({ name }), m.users_nobody_waits({ name }));

/** Leaves a name and a username in the sheet, and loads the page again. */
async function keepUsername(notebook: Notebook): Promise<void> {
	openRoster(notebook);
	await openSheet('Sanne');
	await waitAs('Sanne', 'sannevos');
	openRoster(notebook);
}

/** Has another tab write another username over the one that is kept. */
function writeInAnotherTab(username: string): void {
	const [key] = keptKeys();
	if (!key) throw new Error('nothing was kept');
	const value = (localStorage.getItem(key) ?? '').replace('"sannevos"', JSON.stringify(username));
	localStorage.setItem(key, value);
	dispatchEvent(new StorageEvent('storage', { key, newValue: value, storageArea: localStorage }));
}

describe('adding a member who waits for a username on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has nobody wait until Add, says so, and then has the member on the roster, waiting', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');

		await waitAs('Sanne', 'sannevos');

		await hasFocus(chooseButton);
		expect(line().getByText('sannevos')).toBeDefined();
		const said = sheet().getByText(m.member_waits_on_add({ username: 'sannevos' }));
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(notebook.members).toHaveLength(2);
		expect(add().disabled).toBe(false);

		await press(m.sheet_add());

		const waits = m.member_waits({ name: 'Sanne', username: 'sannevos' });
		await screen.findByText(`${m.member_added({ name: 'Sanne' })} ${waits}`);
		noSheet();
		expect(waitsIn(notebook).at(-1)).toEqual(['Sanne', 'sannevos']);
		expect(linksIn(notebook).at(-1)).toEqual(['Sanne', null]);
		const row = (await screen.findByText('Sanne')).closest('li');
		expect(row?.textContent).toContain(m.member_not_logged_in());
		expect(keptKeys()).toEqual([]);
	});

	it('has a username chosen before a name is typed, in words without one', async () => {
		openRoster(saltRoad());
		await openSheet('');

		await chooseToWait('sannevos', m.users_heading_unnamed(), m.users_nobody_waits_unnamed());

		expect(add().disabled).toBe(true);
		await typeName('Sanne');
		expect(add().disabled).toBe(false);
	});

	it('leaves nothing of the username by Cancel', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');

		await press(m.sheet_cancel());

		await vi.waitFor(noSheet);
		expect(keptKeys()).toEqual([]);
		expect(namesIn(notebook)).toHaveLength(2);
		await openSheet('');
		expect(line().getByText(m.member_no_user())).toBeDefined();
	});

	it('has nobody wait once Nobody is chosen, with the focus on Choose', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');
		button(m.member_choose_nobody_name()).focus();

		await press(m.member_choose_nobody_name());

		await hasFocus(chooseButton);
		await press(m.sheet_add());
		await screen.findByText(m.member_added({ name: 'Sanne' }));
		expect(waitsIn(notebook).at(-1)).toEqual(['Sanne', null]);
	});

	it('says that someone who logged in meanwhile is linked at once, without their identifier', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');
		logInAs(notebook, SANNEVOS);

		await press(m.sheet_add());

		const linked = m.member_linked_at_once({ name: 'Sanne', username: 'sannevos' });
		await screen.findByText(`${m.member_added({ name: 'Sanne' })} ${linked}`);
		expect(linksIn(notebook).at(-1)).toEqual(['Sanne', SANNEVOS.id]);
		const row = (await screen.findByText('Sanne')).closest('li');
		expect(row?.textContent).not.toContain(m.member_not_logged_in());
		expect(document.body.innerHTML).not.toContain('user-');
	});

	it('names the member who waits for it already, and keeps the name alone', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');
		link(notebook, 'joost', null, 'SanneVos');

		await press(m.sheet_add());

		const alert = await sheet().findByRole('alert');
		expect(alert.textContent).toContain(
			m.member_username_taken({ name: 'Joost', username: 'SanneVos' })
		);
		expect(nameField().value).toBe('Sanne');
		expect(line().getByText(m.member_no_user())).toBeDefined();
		expect(add().disabled).toBe(false);
	});

	it('adds nobody after a reload before the username has stood there for half a second', async () => {
		const notebook = saltRoad();
		await keepUsername(notebook);
		await screen.findByRole('button', { name: m.member_add() });
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

		await openSheet('');

		expect(line().getByText('sannevos')).toBeDefined();
		expect(add().disabled).toBe(true);
		await vi.advanceTimersByTimeAsync(499);
		expect(add().disabled).toBe(true);
		await vi.advanceTimersByTimeAsync(1);
		expect(add().disabled).toBe(false);
	});

	it('has one that another tab chose while this one was hidden stand there first too', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
		vi.spyOn(document, 'hasFocus').mockReturnValue(false);
		document.dispatchEvent(new Event('visibilitychange'));
		writeInAnotherTab('mallory');
		await line().findByText('mallory');
		await vi.advanceTimersByTimeAsync(1000);
		expect(add().disabled).toBe(true);

		returnToThePage();

		await vi.advanceTimersByTimeAsync(499);
		expect(add().disabled).toBe(true);
		await vi.advanceTimersByTimeAsync(1);
		expect(add().disabled).toBe(false);
	});

	it('shows the username without a button in a campaign that is archived meanwhile', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Sanne');
		await waitAs('Sanne', 'sannevos');
		setArchived(notebook, true);

		returnToThePage();

		await sheet().findByRole('alert');
		expect(line().getByText('sannevos')).toBeDefined();
		expect(line().queryAllByRole('button')).toEqual([]);
	});
});
