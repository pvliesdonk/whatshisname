// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Where the sheets of a campaign's roster stand in the page: beside the screen's main part, which a
// screen reader can tell. What each of them does is in the other tests of this folder.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { rename, saltRoad } from '../../../../tests/support/campaign.ts';
import { openRoster } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** Chooses a button in the main part, once the roster is there. */
async function chooseInMain(name: string): Promise<void> {
	const main = within(await screen.findByRole('main', { name: m.roster() }));
	await fireEvent.click(main.getByRole('button', { name }));
}
const correctJoost = () => chooseInMain(m.member_edit({ name: 'Joost' }));
const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
/** Expects this sheet to be open, outside the main part. */
async function standsBeside(name: string): Promise<void> {
	const sheet = await screen.findByRole('dialog', { name });
	expect(screen.getByRole('main').contains(sheet)).toBe(false);
}

describe("the sheets of a campaign's roster", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the one that adds a member beside the main part', async () => {
		openRoster(saltRoad());

		await chooseInMain(m.member_add());

		await standsBeside(m.member_add());
	});

	it('has the one that corrects a member there', async () => {
		openRoster(saltRoad());

		await correctJoost();

		await standsBeside(m.member_edit_heading());
	});

	it('has the one in which a user is chosen there', async () => {
		openRoster(saltRoad());
		await correctJoost();

		await choose(m.member_choose_user_name());

		await standsBeside(m.users_heading({ name: 'Joost' }));
	});

	it('has the one with both versions of a name there', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await correctJoost();
		await fireEvent.input(screen.getByRole('textbox', { name: m.member_name() }), {
			target: { value: 'Joost H.' }
		});
		rename(notebook, 'joost', 'Joost van D.');

		await choose(m.correct_save());

		await standsBeside(m.versions_name_heading());
	});
});
