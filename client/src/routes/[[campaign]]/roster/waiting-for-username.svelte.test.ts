// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Having a member wait for a username that no user has yet, and taking it away, on a campaign's
// roster in the layout: the button in the picker, Remove in the member's sheet, what is said, where
// focus goes, and what is left of a typed name. What the line says of each member and when the
// picker is open: src/lib/choose-user.test.ts; what is said of each way that a try can end:
// src/lib/link-member.test.ts; what lies where, in a browser: client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	link,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { returnToThePage, settled } from '../../../../tests/support/page.ts';
import { openRoster, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const edit = sheetNamed(m.member_edit_heading());
const typeName = (value: string) => fireEvent.input(edit.nameField(), { target: { value } });
const chooseButton = () => edit.button(m.member_choose_user_name());
const removeButton = () => edit.button(m.member_remove_username_name());
const noRemoveButton = () => {
	expect(edit.sheet().queryByRole('button', { name: m.member_remove_username_name() })).toBeNull();
};
async function openSheet(name: string): Promise<void> {
	await fireEvent.click(await screen.findByRole('button', { name: m.member_edit({ name }) }));
}

const PICKER = { name: m.users_heading({ name: 'Joost' }) };
const picker = () => within(screen.getByRole('dialog', PICKER));
const pickerCloses = () =>
	vi.waitFor(() => {
		expect(screen.queryByRole('dialog', PICKER)).toBeNull();
	});
const search = () => picker().getByRole<HTMLInputElement>('textbox', { name: m.users_typed() });
const type = (value: string) => fireEvent.input(search(), { target: { value } });
/** The button to wait, by its name, in which spaces beside each other count as one. */
const findWait = (username: string) =>
	picker().findByRole('button', { name: m.users_wait({ username }).replaceAll(/\s+/g, ' ') });
const queryWait = () => picker().queryByRole('button', { name: /^Wait for/ });
const nobodyYet = m.users_nobody_waits({ name: 'Joost' });

/** Opens the picker from Joost's sheet, and waits for the users in it. */
async function openPicker(): Promise<void> {
	await openSheet('Joost');
	await fireEvent.click(chooseButton());
	await picker().findByRole('button', { name: /^Sanne Vos/ });
}
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
/** What a screen reader says with the name in the member's sheet. */
const saidWithName = () => {
	const said = edit.nameField().getAttribute('aria-describedby') ?? '';
	return document.getElementById(said)?.textContent.trim();
};

/** The Salt Road with Joost waiting for this username. */
function withJoostWaiting(username: string): Notebook {
	const notebook = saltRoad();
	link(notebook, 'joost', null, username);
	return notebook;
}

describe('having a member wait for a username on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('says first who is linked and what they can do, and then has the username as it was typed', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openPicker();
		await typeName('Joost H.');

		await type('  Noor “N.”  O’Brien ');
		const wait = await findWait('Noor “N.”  O’Brien');
		expect(wait.textContent.trim()).toBe('Wait for Noor “N.”  O’Brien');
		const said = picker().getByText(nobodyYet);
		expect(said.closest('[aria-live]')?.id).toBe(
			wait.getAttribute('aria-describedby')?.split(' ')[1]
		);
		await fireEvent.click(wait);

		await pickerCloses();
		await hasFocus(edit.nameField);
		const username = 'Noor “N.”  O’Brien';
		expect(notebook.corrections).toEqual([{ member: 'joost', of: { waits_for: username } }]);
		expect(saidWithName()).toBe(m.member_waits({ name: 'Joost', username }));
		const line = within(edit.sheet().getByRole('region', { name: m.member_user() }));
		expect(line.getByText(username, { normalizer: (text) => text })).toBeDefined();
		expect(line.getByText(m.member_waiting_about())).toBeDefined();
		expect(edit.nameField().value).toBe('Joost H.');
	});

	it('has no button for a text that someone has, that is asked for still, or that is blank', async () => {
		openRoster(saltRoad());
		await openPicker();
		expect(queryWait()).toBeNull();

		// A part of Sanne, and nobody's username.
		await type('ann');
		expect(queryWait()).toBeNull();
		await findWait('ann');
		expect(picker().getByRole('button', { name: /^Sanne Vos/ })).toBeDefined();
		expect(picker().getByText(nobodyYet)).toBeDefined();

		await type('sanne');
		expect(queryWait()).toBeNull();
		expect(picker().queryByText(nobodyYet)).toBeNull();
		await picker().findByText(m.users_found({ count: 1 }));
		expect(queryWait()).toBeNull();

		await type(' ');
		expect(queryWait()).toBeNull();
	});

	it('has no button when the server could not say whether anybody has it', async () => {
		const notebook = saltRoad();
		openRoster(notebook, (request) =>
			request.url.includes('preferred_username')
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request)
		);
		await openPicker();

		await type('noor');

		await picker().findByRole('alert');
		expect(queryWait()).toBeNull();
	});

	it('holds both sheets while it is under way, and sends it once', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { wait } = openRoster(notebook);
		wait.held = held.promise;
		await openPicker();
		await type('noor');
		const button = await findWait('noor');

		await fireEvent.click(button);
		await fireEvent.click(button);

		expect(picker().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(search().readOnly).toBe(true);
		held.resolve(undefined);
		await pickerCloses();
		await settled();
		expect(notebook.corrections).toHaveLength(1);
	});

	it('stays in the picker when whoever has it by then has a member, with the focus on the field', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openPicker();
		await type('noor');
		const button = await findWait('noor');
		notebook.members.push({
			id: 'noor',
			name: 'Noor',
			user_id: 'user-noor',
			waits_for: null,
			archived: false
		});
		notebook.otherUsers.push({ id: 'user-noor', name: null, preferred_username: 'noor' });
		button.focus();

		await fireEvent.click(button);

		const alert = await picker().findByRole('alert');
		expect(alert.textContent).toBe(m.member_user_taken({ user: 'noor', name: 'Noor' }));
		await vi.waitFor(() => {
			expect(queryWait()).toBeNull();
		});
		await hasFocus(search);
	});

	it('tries again from the same button when it did not arrive', async () => {
		const notebook = saltRoad();
		let tries = 0;
		openRoster(notebook, (request) =>
			request.method === 'PATCH' && ++tries === 1
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request)
		);
		await openPicker();
		await type('noor');
		await fireEvent.click(await findWait('noor'));
		const alert = await picker().findByRole('alert');
		expect(alert.textContent).toBe(m.server_unreachable());
		await settled();

		await fireEvent.click(await findWait('noor'));

		await pickerCloses();
		expect(notebook.members[0]?.waits_for).toBe('noor');
	});

	it('is not there for a member who is still to be added, nor are words that promise it', async () => {
		openRoster(saltRoad());
		await fireEvent.click(await screen.findByRole('button', { name: m.member_add() }));
		const adding = sheetNamed(m.member_add());
		await fireEvent.click(adding.button(m.member_choose_user_name()));
		const unnamed = within(screen.getByRole('dialog', { name: m.users_heading_unnamed() }));
		const field = unnamed.getByRole('textbox');

		await fireEvent.input(field, { target: { value: 'noor' } });
		await unnamed.findByText(m.users_nobody());
		expect(unnamed.queryByRole('button', { name: /^Wait for/ })).toBeNull();
		await fireEvent.input(field, { target: { value: 'ann' } });
		await unnamed.findByText(m.users_found({ count: 1 }));

		expect(unnamed.queryByText(m.users_nobody())).toBeNull();
		expect(unnamed.queryByRole('button', { name: /^Wait for/ })).toBeNull();
	});
});

describe('taking away the username that a member waits for', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has Choose in the place of Remove, with the focus, says so, and leaves the typed name', async () => {
		const notebook = withJoostWaiting('Noor');
		openRoster(notebook);
		await openSheet('Joost');
		await typeName('Joost H.');
		removeButton().focus();

		await fireEvent.click(removeButton());

		await hasFocus(chooseButton);
		noRemoveButton();
		expect(notebook.members[0]?.waits_for).toBeNull();
		expect(saidWithName()).toBe(m.member_waits_no_more({ name: 'Joost', username: 'Noor' }));
		expect(edit.nameField().value).toBe('Joost H.');
	});

	it('leaves a user who was linked meanwhile, shows them, and offers Unlink', async () => {
		const notebook = withJoostWaiting('sanne.v');
		openRoster(notebook);
		await openSheet('Joost');
		link(notebook, 'joost', 'user-sanne');
		removeButton().focus();

		await fireEvent.click(removeButton());

		await edit.sheet().findByText('Sanne Vos');
		await edit.sheet().findByText(m.member_linked_by_now({ name: 'Joost' }));
		expect(edit.button(m.member_unlink_name())).toBeDefined();
		await hasFocus(edit.nameField);
		expect(notebook.members[0]?.user_id).toBe('user-sanne');
	});

	it.each([m.member_archive(), m.correct_save()])(
		'does nothing while %s is under way',
		async (action) => {
			const held = Promise.withResolvers<undefined>();
			const notebook = withJoostWaiting('noor');
			const before = notebook.corrections.length;
			const { wait } = openRoster(notebook);
			wait.held = held.promise;
			await openSheet('Joost');
			await typeName('Joost H.');
			await fireEvent.click(edit.button(action));

			await fireEvent.click(removeButton());

			held.resolve(undefined);
			await vi.waitFor(() => {
				expect(notebook.corrections).toHaveLength(before + 1);
			});
			await settled();
			expect(notebook.members[0]?.waits_for).toBe('noor');
		}
	);

	it('cannot be done in an archived campaign, which says that no login links anybody', async () => {
		const notebook = withJoostWaiting('noor');
		openRoster(notebook);
		await openSheet('Joost');
		await typeName('Joost H.');
		setArchived(notebook, true);

		returnToThePage();

		await edit.sheet().findByText(m.member_waiting_about_archived());
		noRemoveButton();
		expect(edit.nameField().value).toBe('Joost H.');
	});
});
