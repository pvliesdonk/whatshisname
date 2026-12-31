// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Adding a member with their user on a campaign's roster, in the layout: the user's line in the
// sheet that adds one, the picker over it, and where focus goes. What the line says of whom, and how
// a user whom the browser kept is known again: src/lib/user-to-add.test.ts; the words for a try that
// failed: src/lib/add-member.test.ts; without a user: adding-member.svelte.test.ts; with a username to wait for:
// adding-member-who-waits.svelte.test.ts; what lies where,
// in a browser: client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { linksIn, SANNE } from '../../../../tests/support/adding-members.ts';
import {
	link,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { keptKeys, notSaved, returnToThePage, settled } from '../../../../tests/support/page.ts';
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
const chooseButton = () => button(m.member_choose_user_name());
const line = () => within(sheet().getByRole('region', { name: m.member_user() }));
/** Opens the sheet, with this name typed. */
async function openSheet(name: string): Promise<void> {
	await fireEvent.click(await screen.findByRole('button', { name: m.member_add() }));
	if (name) await typeName(name);
}
const headingFor = (name: string) => (name ? m.users_heading({ name }) : m.users_heading_unnamed());
/** Opens the picker from the sheet with this name in it, and gives the button of Sanne in it. */
async function openPicker(name: string): Promise<HTMLElement> {
	await fireEvent.click(chooseButton());
	const picker = within(await screen.findByRole('dialog', { name: headingFor(name) }));
	return picker.findByRole('button', { name: /^Sanne Vos/ });
}
const onlyTheSheet = () =>
	vi.waitFor(() => {
		expect(screen.getAllByRole('dialog')).toHaveLength(1);
	});
async function chooseSanne(name: string): Promise<void> {
	await fireEvent.click(await openPicker(name));
	await onlyTheSheet();
}
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
/** Leaves a name and Sanne in the sheet, and loads the page again on this server. */
async function keepSanne(notebook: Notebook, server = serving(notebook)): Promise<void> {
	openRoster(notebook);
	await openSheet('Noor');
	await chooseSanne('Noor');
	openRoster(notebook, server);
}
/** The server, but for the users to link, which it gives only once `held` settles. */
const holdingUsers =
	(notebook: Notebook, held: Promise<undefined>) =>
	async (request: Request): Promise<Response> => {
		if (request.url.endsWith('/users')) await held;
		return serving(notebook)(request);
	};

describe('adding a member with their user on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('sends nothing until Add, says so, and then has the member linked', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Noor');

		await chooseSanne('Noor');

		await hasFocus(chooseButton);
		expect(line().getByText('Sanne Vos')).toBeDefined();
		const said = sheet().getByText(m.member_user_on_add({ user: 'Sanne Vos' }));
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(sheet().queryByRole('button', { name: m.member_unlink_name() })).toBeNull();
		expect(document.body.innerHTML).not.toContain('user-');
		expect(notebook.members).toHaveLength(2);

		await press(m.sheet_add());

		await screen.findByText(m.member_added({ name: 'Noor' }));
		noSheet();
		expect(linksIn(notebook).at(-1)).toEqual(['Noor', SANNE.id]);
		const row = (await screen.findByText('Noor')).closest('li');
		expect(row?.textContent).not.toContain(m.member_no_user());
		await fireEvent.click(screen.getByRole('button', { name: m.member_edit({ name: 'Noor' }) }));
		expect(await screen.findByText('Sanne Vos')).toBeDefined();
	});

	it('has a user chosen before a name is typed, by a heading without one, and waits for the name', async () => {
		openRoster(saltRoad());
		await openSheet('');

		await chooseSanne('');

		expect(button(m.sheet_add()).disabled).toBe(true);
		await typeName('Sanne');
		expect(button(m.sheet_add()).disabled).toBe(false);
	});

	it('leaves everything as it was by Cancel in the picker, with the focus on Choose', async () => {
		openRoster(saltRoad());
		await openSheet('Noor');
		await openPicker('Noor');

		const picker = within(screen.getByRole('dialog', { name: headingFor('Noor') }));
		await fireEvent.click(picker.getByRole('button', { name: m.sheet_cancel() }));

		await onlyTheSheet();
		await hasFocus(chooseButton);
		expect(line().getByText(m.member_no_user())).toBeDefined();
		expect(nameField().value).toBe('Noor');
	});

	it('links nobody once Nobody is chosen, with the focus on Choose', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Noor');
		await chooseSanne('Noor');
		button(m.member_choose_nobody_name()).focus();

		await press(m.member_choose_nobody_name());

		await hasFocus(chooseButton);
		expect(line().getByText(m.member_no_user())).toBeDefined();
		await press(m.sheet_add());
		await screen.findByText(m.member_added({ name: 'Noor' }));
		expect(linksIn(notebook).at(-1)).toEqual(['Noor', null]);
	});

	it('asks for no users while nobody is chosen', async () => {
		const notebook = saltRoad();
		const asked: string[] = [];
		openRoster(notebook, (request) => {
			asked.push(request.url);
			return serving(notebook)(request);
		});

		await openSheet('Noor');
		await press(m.sheet_add());
		await screen.findByText(m.member_added({ name: 'Noor' }));

		expect(asked.filter((url) => url.includes('/users'))).toEqual([]);
	});

	it('names who was refused, keeps the name, and has the next choice start from a new list', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Noor');
		await chooseSanne('Noor');
		link(notebook, 'joost', SANNE.id);

		await press(m.sheet_add());

		const alert = await sheet().findByText(
			new RegExp(m.member_user_taken({ user: 'Sanne Vos', name: 'Joost' }))
		);
		expect(alert.getAttribute('role')).toBe('alert');
		expect(nameField().value).toBe('Noor');
		expect(line().getByText(m.member_no_user())).toBeDefined();
		await fireEvent.click(chooseButton());
		expect(await screen.findByText(new RegExp(m.users_taken({ name: 'Joost' })))).toBeDefined();
	});

	it('says after a reload who was chosen only once the server has, and adds nobody before', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		await keepSanne(notebook, holdingUsers(notebook, held.promise));

		await openSheet('');

		expect(line().getByText(m.member_user_unknown())).toBeDefined();
		expect(sheet().getByText(m.member_user_unknown_about())).toBeDefined();
		expect(sheet().queryByText(/Sanne Vos/)).toBeNull();
		expect(button(m.sheet_add()).disabled).toBe(true);
		vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
		held.resolve(undefined);
		await line().findByText('Sanne Vos');
		expect(button(m.sheet_add()).disabled).toBe(true);
		await vi.advanceTimersByTimeAsync(500);
		expect(button(m.sheet_add()).disabled).toBe(false);
		await press(m.sheet_add());
		await screen.findByText(m.member_added({ name: 'Noor' }));
		expect(linksIn(notebook).at(-1)).toEqual(['Noor', SANNE.id]);
	});

	it('says why it is not known who was chosen, and asks again when that is tried', async () => {
		const notebook = saltRoad();
		const net = { failing: true };
		await keepSanne(notebook, (request) =>
			net.failing && request.url.endsWith('/users')
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request)
		);
		await openSheet('');
		expect((await sheet().findByRole('alert')).textContent).toBe(m.server_unreachable());
		const again = button(m.campaign_try_again());
		again.focus();
		net.failing = false;

		await fireEvent.click(again);

		await line().findByText('Sanne Vos');
		expect(sheet().queryByRole('alert')).toBeNull();
		await hasFocus(chooseButton);
	});

	it('asks who it is once another tab chose someone while the sheet is open', async () => {
		const notebook = saltRoad();
		await keepSanne(notebook);
		const [key] = keptKeys();
		if (!key) throw new Error('nothing was kept');
		const kept = localStorage.getItem(key) ?? '';
		await openSheet('');
		await line().findByText('Sanne Vos');

		const other = JSON.stringify({
			id: 'user-meilin',
			name: 'Sanne Vos',
			preferred_username: 'meilin'
		});
		const value = kept.replace(/"user":\{[^}]*\}/, `"user":${other}`);
		localStorage.setItem(key, value);
		dispatchEvent(new StorageEvent('storage', { key, newValue: value, storageArea: localStorage }));
		returnToThePage();

		await line().findByText('Mei-Lin');
		expect(line().queryByText('Sanne Vos')).toBeNull();
	});

	it('closes the picker in a campaign that is archived meanwhile, where nobody can be chosen', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Noor');
		await chooseSanne('Noor');
		await openPicker('Noor');
		setArchived(notebook, true);

		returnToThePage();

		await onlyTheSheet();
		await vi.waitFor(() => {
			expect(sheet().getByRole('alert').textContent.replace(/\s+/g, ' ').trim()).toBe(
				notSaved(m.not_saved_archived())
			);
		});
		await hasFocus(nameField);
		expect(line().getByText('Sanne Vos')).toBeDefined();
		expect(line().queryAllByRole('button')).toEqual([]);
		await press(m.sheet_add());
		await settled();
		expect(notebook.members).toHaveLength(2);
	});
});
