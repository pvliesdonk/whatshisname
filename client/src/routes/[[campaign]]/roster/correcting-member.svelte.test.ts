// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting a member's name on a campaign's roster, in the layout. Which words the sheet has for
// each failure, and when it reads: src/lib/correct-member.test.ts; what lies where, in a browser:
// client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	rename,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { keptKeys, notSaved, returnToThePage, settled } from '../../../../tests/support/page.ts';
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
const { sheet, nameField, button, says } = sheetNamed(m.member_edit_heading());
const choose = (name: string) => fireEvent.click(button(name));
/** Opens the sheet on Joost and has its field hold this name. */
async function typeName(name: string): Promise<void> {
	await fireEvent.click(await pencil('Joost'));
	await fireEvent.input(nameField(), { target: { value: name } });
}
const bothVersions = async () =>
	within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));
const closeSheet = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};
const hasFocus = async (element: () => HTMLElement) => {
	await vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
};

/** Someone else gives Joost another name while this page types one, which it then saves. */
async function meetAnother(notebook: Notebook) {
	openRoster(notebook);
	await typeName('Joost H.');
	rename(notebook, 'joost', 'Joost van D.');
	await choose(m.correct_save());
	return bothVersions();
}

describe("correcting a member's name on the roster", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('closes the sheet, shows the new name, and has the focus on the pencil', async () => {
		openRoster(saltRoad());
		await typeName('Joost H.');

		await choose(m.correct_save());

		await showsMembers('Joost H.', 'Zoë');
		noSheet();
		const its = await pencil('Joost H.');
		await hasFocus(() => its);
		expect(keptKeys()).toEqual([]);
	});

	it('waits for a name that is more than blanks', async () => {
		openRoster(saltRoad());
		await fireEvent.click(await pencil('Joost'));
		expect(nameField().value).toBe('Joost');
		expect(button(m.correct_save()).disabled).toBe(false);

		await fireEvent.input(nameField(), { target: { value: ' ' } });

		expect(button(m.correct_save()).disabled).toBe(true);
	});

	it('brings back a name that was not saved after a reload, for that member alone', async () => {
		const notebook = saltRoad();
		let isDown = true;
		const server = (request: Request) =>
			isDown && request.method === 'PATCH'
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request);
		openRoster(notebook, server);
		await typeName('Joost H.');
		await choose(m.correct_save());
		await says(notSaved(m.server_unreachable()));

		openRoster(notebook, server);
		isDown = false;
		await fireEvent.click(await pencil('Zoë'));
		expect(nameField().value).toBe('Zoë');
		await closeSheet();
		await fireEvent.click(await pencil('Joost'));

		expect(nameField().value).toBe('Joost H.');
		await says(notSaved(m.correct_unconfirmed()));
		await choose(m.sheet_retry());
		await showsMembers('Joost H.', 'Zoë');
	});

	it('throws away what is typed by Cancel alone', async () => {
		openRoster(saltRoad());
		await typeName('Joost H.');
		await closeSheet();
		await fireEvent.click(await pencil('Joost'));
		expect(nameField().value).toBe('Joost H.');

		await choose(m.sheet_cancel());

		await vi.waitFor(noSheet);
		expect(keptKeys()).toEqual([]);
		await fireEvent.click(await pencil('Joost'));
		expect(nameField().value).toBe('Joost');
	});

	it.each([
		[m.versions_save(), 'Joost H.'],
		[m.versions_leave(), 'Joost van D.']
	])(
		'shows both versions of a name that someone else changed, and "%s" does so',
		async (choice, name) => {
			const both = await meetAnother(saltRoad());
			expect(both.getByText('Joost van D.')).toBeTruthy();
			expect(both.getByText('Joost H.')).toBeTruthy();

			await fireEvent.click(both.getByRole('button', { name: choice }));

			await showsMembers(name, 'Zoë');
			await vi.waitFor(noSheet);
			const its = await pencil(name);
			await hasFocus(() => its);
		}
	);

	it('says in the sheet that the name was changed once the choice is closed', async () => {
		await meetAnother(saltRoad());
		screen.getByRole<HTMLDialogElement>('dialog', { name: m.versions_name_heading() }).close();

		await says(
			notSaved(`${m.member_name_changed({ name: 'Joost van D.' })} ${m.correct_choose()}`)
		);

		await choose(m.correct_save());
		await bothVersions();
	});

	it('has the focus on the name when the choice goes by itself, as when another tab took the name back', async () => {
		await meetAnother(saltRoad());
		const [key = ''] = keptKeys();
		const kept = JSON.parse(localStorage.getItem(key) ?? '') as { words: object };
		localStorage.setItem(key, JSON.stringify({ ...kept, words: { name: 'Joost van D.' } }));

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog', { name: m.versions_name_heading() })).toBeNull();
		});
		await hasFocus(nameField);
	});

	it('has no pencil in an archived campaign nor for an archived member, and leaves a typed name to read', async () => {
		const notebook = saltRoad();
		notebook.members = [
			...notebook.members,
			{ id: 'ruben', name: 'Ruben', user_id: null, waits_for: null, archived: true }
		];
		openRoster(notebook);
		await typeName('Joost H.');
		const pencils = () =>
			screen
				.queryAllByRole('button', { name: /^Edit/, hidden: true })
				.map((each) => each.getAttribute('aria-label'));
		expect(pencils()).toEqual(['Joost', 'Zoë'].map((name) => m.member_edit({ name })));
		setArchived(notebook, true);

		returnToThePage();

		await says(notSaved(m.not_saved_archived()));
		expect(nameField().value).toBe('Joost H.');
		expect(pencils()).toEqual([]);
		await closeSheet();
		await hasFocus(() => screen.getByRole('main'));
	});

	it('takes the sheet with nothing corrected away once the campaign is archived', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await fireEvent.click(await pencil('Joost'));
		setArchived(notebook, true);

		returnToThePage();

		await screen.findByText(m.campaign_archived());
		await vi.waitFor(noSheet);
		await hasFocus(() => screen.getByRole('main'));
	});

	it('renames a member whom someone else archived meanwhile, and gives the focus to Bring back in their row', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await typeName('Joost H.');
		notebook.members = notebook.members.map((each) => ({ ...each, archived: each.id === 'joost' }));
		returnToThePage();
		await settled();
		expect(sheet().queryByRole('alert')).toBeNull();

		await choose(m.correct_save());

		await showsMembers('Zoë', 'Joost H.');
		const its = screen.getByRole('button', {
			name: m.member_bring_back_name({ name: 'Joost H.' })
		});
		await hasFocus(() => its);
	});

	it("has the campaign's page read what became of a save that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { rerender, wait } = openRoster(saltRoad());
		wait.held = held.promise;
		await typeName('Joost H.');
		await choose(m.correct_save());
		await rerender({ isOnRoster: false });
		await screen.findByRole('heading', { name: 'The Salt Road' });

		held.resolve(undefined);
		await vi.waitFor(() => {
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		await rerender({ isOnRoster: true });

		await showsMembers('Joost H.', 'Zoë');
	});
});
