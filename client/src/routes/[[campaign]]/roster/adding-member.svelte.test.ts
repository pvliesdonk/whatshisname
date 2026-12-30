// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Adding a member on a campaign's roster, in the layout. Which words the sheet has for each failure:
// src/lib/add-member.test.ts; focus and what lies where, in a browser: client/e2e/roster.spec.ts.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { inSaltRoad, state } from '../../../../tests/support/navigation.ts';
import Page from '../../../../tests/support/PageInLayout.svelte';
import {
	answered,
	keptKeys,
	notSaved,
	returnToThePage,
	settled,
	zoe
} from '../../../../tests/support/page.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';
import { notLoggedIn } from '../../../../tests/support/problems.ts';
import { refused } from '../../../../tests/support/storage.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** The Salt Road's roster in a page loaded now, on this server. Until `held` settles no change reaches that. */
function openRoster(notebook: Notebook, server = serving(notebook)) {
	cleanup();
	const wait: { held?: Promise<undefined> } = {};
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method !== 'GET') await wait.held;
		return server(request);
	});
	state.page = { route: { id: '/[[campaign]]/roster' }, params: inSaltRoad() };
	const props = { data: { version: answered, me: zoe }, params: inSaltRoad(), isOnRoster: true };
	return { ...render(Page, { props }), wait };
}

const button = () => screen.findByRole('button', { name: m.member_add() });
const noSheet = () => {
	expect(screen.queryByRole('dialog')).toBeNull();
};
const sheet = () => within(screen.getByRole('dialog', { name: m.member_add() }));
const nameField = () => sheet().getByRole<HTMLInputElement>('textbox', { name: m.member_name() });
const choose = (name: string) => fireEvent.click(sheet().getByRole('button', { name }));
/** Opens the sheet and has its field hold this name. */
async function typeName(name: string): Promise<void> {
	await fireEvent.click(await button());
	await fireEvent.input(nameField(), { target: { value: name } });
}
const rows = () =>
	screen
		.getAllByRole('listitem', { hidden: true })
		.map((row) => row.textContent.replace(/·.*/s, '').trim());
/** Waits until the roster has these members. */
const showsMembers = (...names: string[]) =>
	vi.waitFor(() => {
		expect(rows()).toEqual(names);
	});
const says = async (why: string) => {
	const alert = await sheet().findByRole('alert');
	expect(alert.textContent.replace(/\s+/g, ' ').trim()).toBe(why);
};

describe('adding a member on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('closes the sheet, shows the member and says so politely', async () => {
		openRoster(saltRoad());
		await typeName('Noor');

		await choose(m.sheet_add());

		const said = await screen.findByText(m.member_added({ name: 'Noor' }));
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		noSheet();
		await showsMembers('Joost', 'Zoë', 'Noor');
		expect(keptKeys()).toEqual([]);
	});

	it('waits for a name that is more than blanks', async () => {
		openRoster(saltRoad());
		await fireEvent.click(await button());
		const add = () => sheet().getByRole<HTMLButtonElement>('button', { name: m.sheet_add() });
		expect(add().disabled).toBe(true);

		await fireEvent.input(nameField(), { target: { value: '  ' } });
		expect(add().disabled).toBe(true);
		await fireEvent.input(nameField(), { target: { value: ' N' } });

		expect(add().disabled).toBe(false);
	});

	it('adds them once when the answer was lost and the page was loaded again', async () => {
		const notebook = saltRoad();
		const server = losingFirstAnswer(notebook);
		openRoster(notebook, server);
		await typeName('Noor');
		await choose(m.sheet_add());
		await says(notSaved(m.server_unreachable()));

		openRoster(notebook, server);
		await fireEvent.click(await button());

		expect(nameField().value).toBe('Noor');
		await says(notSaved(m.not_saved_unconfirmed()));
		await choose(m.sheet_retry());
		await screen.findByText(m.member_added({ name: 'Noor' }));
		await showsMembers('Joost', 'Zoë', 'Noor');
	});

	it('shows who an earlier try added, and adds another name as one more', async () => {
		const notebook = saltRoad();
		openRoster(notebook, losingFirstAnswer(notebook));
		await typeName('Noor');
		await choose(m.sheet_add());
		await says(notSaved(m.server_unreachable()));
		await fireEvent.input(nameField(), { target: { value: 'Nour' } });

		await choose(m.sheet_retry());

		await vi.waitFor(() => says(notSaved(m.not_saved_member_before({ name: 'Noor' }))));
		await showsMembers('Joost', 'Zoë', 'Noor');
		await choose(m.sheet_add());
		await showsMembers('Joost', 'Zoë', 'Noor', 'Nour');
	});

	it('shows a member whose lost try was cancelled, and keeps nothing of it', async () => {
		const notebook = saltRoad();
		openRoster(notebook, losingFirstAnswer(notebook));
		await typeName('Noor');
		await choose(m.sheet_add());
		await says(notSaved(m.server_unreachable()));

		await choose(m.sheet_cancel());

		await showsMembers('Joost', 'Zoë', 'Noor');
		noSheet();
		expect(keptKeys()).toEqual([]);
	});

	it('keeps what is typed when the sheet closes, and brings it back', async () => {
		openRoster(saltRoad());
		await typeName('Noor');
		screen.getByRole<HTMLDialogElement>('dialog').close();
		await vi.waitFor(noSheet);

		await fireEvent.click(await button());

		expect(nameField().value).toBe('Noor');
	});

	it('says that it is saved, and lets nothing change meanwhile', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openRoster(saltRoad());
		wait.held = held.promise;
		await typeName('Noor');

		await choose(m.sheet_add());

		expect(sheet().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(nameField().readOnly).toBe(true);
		const cancel = sheet().getByRole<HTMLButtonElement>('button', { name: m.sheet_cancel() });
		expect(cancel.disabled).toBe(true);
		held.resolve(undefined);
		await vi.waitFor(noSheet);
	});

	it('says so while the browser keeps nothing', async () => {
		vi.stubGlobal('localStorage', { getItem: refused, setItem: refused, removeItem: refused });
		openRoster(saltRoad());

		await typeName('Noor');

		expect(sheet().getByText(m.text_not_kept())).toBeTruthy();
	});

	it('keeps the name when the login has ended, and adds them after logging in again', async () => {
		const notebook = saltRoad();
		let ended = false;
		const server = serving(notebook, () => (ended ? notLoggedIn() : undefined));
		openRoster(notebook, server);
		await typeName('Noor');
		ended = true;
		await choose(m.sheet_add());
		await says(notSaved(m.login_ended()));

		ended = false;
		login.ended = false;
		openRoster(notebook, server);
		await fireEvent.click(await button());

		expect(nameField().value).toBe('Noor');
		await says(notSaved(m.not_saved_unconfirmed()));
		await choose(m.sheet_retry());
		await showsMembers('Joost', 'Zoë', 'Noor');
	});

	it('has no button in an archived campaign, and leaves a typed name to read', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await typeName('Noor');
		setArchived(notebook, true);

		returnToThePage();

		await says(notSaved(m.not_saved_archived()));
		expect(nameField().value).toBe('Noor');
		expect(screen.queryByRole('button', { name: m.member_add(), hidden: true })).toBeNull();
		await choose(m.sheet_add());
		await settled();
		expect(notebook.members).toHaveLength(2);
	});

	it('takes the sheet with nothing typed away once the campaign is archived', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await fireEvent.click(await button());
		setArchived(notebook, true);

		returnToThePage();

		await screen.findByText(m.campaign_archived());
		await vi.waitFor(noSheet);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('goes with the roster for someone who is put out', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await typeName('Noor');
		notebook.campaigns = [];

		returnToThePage();

		await screen.findByText(m.in_no_campaign());
		noSheet();
		expect(screen.queryByText('Joost')).toBeNull();
	});

	it('says nothing to someone else who is logged in once it was added', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { wait } = openRoster(notebook);
		wait.held = held.promise;
		await typeName('Noor');
		await choose(m.sheet_add());
		// Until the save is on its way, for which the page asked who is logged in.
		await settled();
		logInAsJoost(notebook);
		returnToThePage();
		await vi.waitFor(noSheet);

		held.resolve(undefined);

		await showsMembers('Joost', 'Zoë', 'Noor');
		expect(screen.queryByText(m.member_added({ name: 'Noor' }))).toBeNull();
		await fireEvent.click(await button());
		expect(nameField().value).toBe('');
	});

	it("has the campaign's page read what became of a save that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { rerender, wait } = openRoster(notebook);
		wait.held = held.promise;
		await typeName('Noor');
		await choose(m.sheet_add());
		await rerender({ isOnRoster: false });
		await screen.findByRole('heading', { name: 'The Salt Road' });

		held.resolve(undefined);
		await vi.waitFor(() => {
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		await rerender({ isOnRoster: true });

		await showsMembers('Joost', 'Zoë', 'Noor');
	});
});
