// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Archiving a member and bringing one back on a campaign's roster, in the layout: where the two
// buttons are, where focus goes, and what is left of a typed name. What it says of each way that a
// try can end: src/lib/archive-member.test.ts; what lies where, in a browser: client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	archive,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { returnToThePage, settled } from '../../../../tests/support/page.ts';
import {
	noSheet,
	openRoster,
	sheetNamed,
	showsMembers
} from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const pencil = (name: string) => screen.findByRole('button', { name: m.member_edit({ name }) });
const bringBack = (name: string) =>
	screen.findByRole('button', { name: m.member_bring_back_name({ name }) });
const { sheet, nameField, button } = sheetNamed(m.member_edit_heading());
const noArchive = () => {
	expect(sheet().queryByRole('button', { name: m.member_archive() })).toBeNull();
};
const openSheet = async (name: string) => fireEvent.click(await pencil(name));
const chooseArchive = () => fireEvent.click(button(m.member_archive()));
const hasFocus = (element: HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element);
	});
/** The Salt Road with Joost archived. */
function withJoostArchived(): Notebook {
	const notebook = saltRoad();
	archive(notebook, 'joost');
	return notebook;
}
/** A server whose answer to a change is lost, before it has that. */
const cut = (notebook: Notebook) => (request: Request) =>
	request.method === 'PATCH'
		? Promise.reject(new TypeError('connection lost'))
		: serving(notebook)(request);

describe('archiving a member on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('moves the member to the archived ones, says so, and has the focus on Bring back; and the other way round', async () => {
		openRoster(saltRoad());
		await openSheet('Joost');

		await chooseArchive();

		await showsMembers('Zoë', 'Joost');
		await screen.findByText(m.member_archived({ name: 'Joost' }));
		noSheet();
		const back = await bringBack('Joost');
		await hasFocus(back);

		await fireEvent.click(back);

		await showsMembers('Joost', 'Zoë');
		await screen.findByText(m.member_in_use({ name: 'Joost' }));
		await hasFocus(await pencil('Joost'));
	});

	it('leaves the focus where the user is by the time that it is done', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openRoster(withJoostArchived());
		wait.held = held.promise;
		await fireEvent.click(await bringBack('Joost'));
		await openSheet('Zoë');
		nameField().focus();

		held.resolve(undefined);

		await showsMembers('Joost', 'Zoë');
		await settled();
		expect(document.activeElement).toBe(nameField());
	});

	it('leaves the name that is typed, which the pencil brings back with the member', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Joost');
		await fireEvent.input(nameField(), { target: { value: 'Joost H.' } });

		await chooseArchive();
		await fireEvent.click(await bringBack('Joost'));
		await openSheet('Joost');

		expect(nameField().value).toBe('Joost H.');
		expect(notebook.members[0]?.name).toBe('Joost');
	});

	it('holds the sheet and what is in it while it is under way', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { wait } = openRoster(notebook);
		wait.held = held.promise;
		await openSheet('Joost');
		await fireEvent.input(nameField(), { target: { value: 'Joost H.' } });

		await chooseArchive();

		expect(sheet().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(nameField().readOnly).toBe(true);
		await fireEvent.click(button(m.correct_save()));
		held.resolve(undefined);
		await showsMembers('Zoë', 'Joost');
		expect(notebook.corrections).toEqual([{ member: 'joost', of: { archived: true } }]);
	});

	it('says in the sheet why it was not done, and no more once the user goes on', async () => {
		const notebook = saltRoad();
		openRoster(notebook, cut(notebook));
		await openSheet('Joost');

		await chooseArchive();

		const alert = await sheet().findByRole('alert');
		expect(alert.textContent).toBe(m.server_unreachable());
		await fireEvent.click(button(m.sheet_cancel()));
		await vi.waitFor(noSheet);
		await hasFocus(await pencil('Joost'));
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it("says in the member's row why, when the sheet went meanwhile or there was none", async () => {
		const notebook = withJoostArchived();
		notebook.members.push({
			id: 'mei',
			name: 'Mei',
			user_id: null,
			waits_for: null,
			archived: false
		});
		const held = Promise.withResolvers<undefined>();
		const { wait } = openRoster(notebook, cut(notebook));
		const rowSays = async (name: string) => {
			const alert = await screen.findByRole('alert');
			expect(alert.textContent).toBe(m.server_unreachable());
			expect(alert.closest('li')?.textContent).toContain(name);
		};
		const back = await bringBack('Joost');
		await fireEvent.click(back);
		await rowSays('Joost');

		wait.held = held.promise;
		await openSheet('Mei');
		expect(screen.queryByRole('alert')).toBeNull();
		await chooseArchive();
		// As a phone's Back does, which a sheet can hold only once.
		screen.getByRole<HTMLDialogElement>('dialog').close();
		held.resolve(undefined);

		await rowSays('Mei');
	});

	it("is not there in the user's own sheet, nor in that of a new member", async () => {
		openRoster(saltRoad());
		await openSheet('Zoë');
		noArchive();
		await fireEvent.click(button(m.sheet_cancel()));
		await vi.waitFor(noSheet);

		await fireEvent.click(screen.getByRole('button', { name: m.member_add() }));

		const adding = within(screen.getByRole('dialog', { name: m.member_add() }));
		expect(adding.queryByRole('button', { name: m.member_archive() })).toBeNull();
	});

	it('goes from the sheet once a read finds the member archived, with the focus on the name', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openSheet('Joost');
		button(m.member_archive()).focus();
		archive(notebook, 'joost');

		returnToThePage();

		await showsMembers('Zoë', 'Joost');
		await vi.waitFor(noArchive);
		await hasFocus(nameField());
	});

	it('is not there in an archived campaign, nor is Bring back, also in a sheet that stays', async () => {
		const notebook = withJoostArchived();
		notebook.members.push({
			id: 'mei',
			name: 'Mei',
			user_id: null,
			waits_for: null,
			archived: false
		});
		openRoster(notebook);
		await bringBack('Joost');
		await openSheet('Mei');
		await fireEvent.input(nameField(), { target: { value: 'Mei Lin' } });
		setArchived(notebook, true);

		returnToThePage();

		await sheet().findByRole('alert');
		noArchive();
		const name = m.member_bring_back_name({ name: 'Joost' });
		expect(screen.queryByRole('button', { name, hidden: true })).toBeNull();
	});

	it('says that it is under way in the row once the sheet has closed, as by a second Back on a phone', async () => {
		const held = Promise.withResolvers<undefined>();
		const { wait } = openRoster(saltRoad());
		wait.held = held.promise;
		await openSheet('Joost');
		await chooseArchive();
		const row = () => screen.getByText('Joost').closest('li')?.textContent;
		expect(row()).not.toContain(m.sheet_saving());

		screen.getByRole<HTMLDialogElement>('dialog').close();

		await vi.waitFor(() => {
			expect(row()).toContain(m.sheet_saving());
		});
		held.resolve(undefined);
		await showsMembers('Zoë', 'Joost');
	});

	it("has the campaign's page read what became of a try that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { rerender, wait } = openRoster(saltRoad());
		wait.held = held.promise;
		await openSheet('Joost');
		await chooseArchive();
		await rerender({ isOnRoster: false });
		await screen.findByRole('heading', { name: 'The Salt Road' });

		held.resolve(undefined);
		await settled();
		await settled();
		await rerender({ isOnRoster: true });

		await showsMembers('Zoë', 'Joost');
	});
});
