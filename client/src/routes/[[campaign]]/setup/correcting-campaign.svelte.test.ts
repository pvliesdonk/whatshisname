// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting a campaign's name on its setup, in the layout. Which words the sheet has for each
// failure, and when it reads: src/lib/correct-campaign.test.ts; what lies where, in a browser:
// client/e2e/setup.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	nameCampaign,
	saltRoad,
	serving,
	setArchived,
	withLowTide,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { keptKeys, notSaved, returnToThePage, settled } from '../../../../tests/support/page.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const pencil = () => screen.findByRole('button', { name: m.campaign_edit() });
const { nameField, button, says } = sheetNamed(m.campaign_edit_heading(), m.campaign_name());
const choose = (name: string) => fireEvent.click(button(name));
const main = () => screen.getByRole('main', { name: m.campaign_setup() });
/** Opens the sheet and has its field hold this name. */
async function typeName(name: string): Promise<void> {
	await fireEvent.click(await pencil());
	await fireEvent.input(nameField(), { target: { value: name } });
}
const bothVersions = async () =>
	within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));
const hasFocus = async (element: () => HTMLElement) => {
	await vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
};
const closeSheet = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};

/** Someone else gives the campaign another name while this page types one, which it then saves. */
async function meetAnother(notebook: Notebook) {
	openSetup(notebook);
	await typeName('The Silk Road');
	nameCampaign(notebook, 'The Old Road');
	await choose(m.correct_save());
	return bothVersions();
}

describe("correcting a campaign's name on its setup", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('closes the sheet, shows the new name, and has the focus on the pencil', async () => {
		openSetup(saltRoad());
		await typeName('The Silk Road');

		await choose(m.correct_save());

		expect(await within(main()).findByText('The Silk Road')).toBeTruthy();
		expect(screen.queryByText('The Salt Road')).toBeNull();
		noSheet();
		const its = await pencil();
		await hasFocus(() => its);
		expect(keptKeys()).toEqual([]);
	});

	it("gives the campaign's page the new name after Back, in the bar and among the campaigns", async () => {
		const { rerender } = openSetup(withLowTide());
		await typeName('The Silk Road');
		await choose(m.correct_save());
		await within(main()).findByText('The Silk Road');

		await rerender({ isOnSetup: false });

		expect(await screen.findByRole('heading', { level: 1, name: 'The Silk Road' })).toBeTruthy();
		await fireEvent.click(
			screen.getByRole('button', { name: m.campaign_choose({ name: 'The Silk Road' }) })
		);
		const campaigns = within(screen.getByRole('dialog', { name: m.campaigns_heading() }));
		expect(campaigns.getByRole('link', { name: /^The Silk Road/ })).toBeTruthy();
		expect(screen.queryByText('The Salt Road')).toBeNull();
	});

	it("has the campaign's page read what became of a save that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { rerender, wait } = openSetup(saltRoad());
		wait.held = held.promise;
		await typeName('The Silk Road');
		await choose(m.correct_save());
		await rerender({ isOnSetup: false });
		await screen.findByRole('heading', { level: 1, name: 'The Salt Road' });
		await settled();

		held.resolve(undefined);

		expect(await screen.findByRole('heading', { level: 1, name: 'The Silk Road' })).toBeTruthy();
		expect(keptKeys()).toEqual([]);
	});

	it('waits without words for a name that is more than blanks', async () => {
		openSetup(saltRoad());
		await fireEvent.click(await pencil());
		expect(nameField().value).toBe('The Salt Road');
		expect(button(m.correct_save()).disabled).toBe(false);

		await fireEvent.input(nameField(), { target: { value: ' ' } });

		expect(button(m.correct_save()).disabled).toBe(true);
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('brings back a name that was not saved after a reload, and Retry saves it', async () => {
		const notebook = saltRoad();
		let isDown = true;
		const server = (request: Request) =>
			isDown && request.method === 'PATCH'
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request);
		openSetup(notebook, server);
		await typeName('The Silk Road');
		await choose(m.correct_save());
		await says(notSaved(m.server_unreachable()));

		openSetup(notebook, server);
		isDown = false;
		await fireEvent.click(await pencil());

		expect(nameField().value).toBe('The Silk Road');
		await says(notSaved(m.correct_unconfirmed()));
		await choose(m.sheet_retry());
		expect(await within(main()).findByText('The Silk Road')).toBeTruthy();
	});

	it('throws away what is typed by Cancel alone', async () => {
		openSetup(saltRoad());
		await typeName('The Silk Road');
		await closeSheet();
		await fireEvent.click(await pencil());
		expect(nameField().value).toBe('The Silk Road');

		await choose(m.sheet_cancel());

		await vi.waitFor(noSheet);
		expect(keptKeys()).toEqual([]);
		await fireEvent.click(await pencil());
		expect(nameField().value).toBe('The Salt Road');
	});

	it.each([
		[m.versions_save(), 'The Silk Road'],
		[m.versions_leave(), 'The Old Road']
	])(
		'shows both versions of a name that someone else changed, and "%s" does so',
		async (choice, name) => {
			const both = await meetAnother(saltRoad());
			expect(both.getByText('The Old Road')).toBeTruthy();
			expect(both.getByText('The Silk Road')).toBeTruthy();

			await fireEvent.click(both.getByRole('button', { name: choice }));

			await vi.waitFor(noSheet);
			expect(await within(main()).findByText(name)).toBeTruthy();
			const its = await pencil();
			await hasFocus(() => its);
		}
	);

	it('has the focus on the name when the choice goes by itself, as when another tab took the name back', async () => {
		await meetAnother(saltRoad());
		const [key = ''] = keptKeys();
		const kept = JSON.parse(localStorage.getItem(key) ?? '') as { words: object };
		const words = { ...kept.words, name: 'The Old Road' };
		localStorage.setItem(key, JSON.stringify({ ...kept, words }));

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog', { name: m.versions_name_heading() })).toBeNull();
		});
		await hasFocus(nameField);
	});

	it('says in the sheet that the name was changed once the choice is closed', async () => {
		await meetAnother(saltRoad());

		screen.getByRole<HTMLDialogElement>('dialog', { name: m.versions_name_heading() }).close();

		await says(
			notSaved(`${m.member_name_changed({ name: 'The Old Road' })} ${m.correct_choose()}`)
		);
	});

	it('leaves a typed name to read once the campaign is archived, and gives the focus to the screen after it', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await typeName('The Silk Road');
		setArchived(notebook, true);

		returnToThePage();

		await says(notSaved(m.not_saved_archived()));
		expect(nameField().value).toBe('The Silk Road');
		expect(screen.queryByRole('button', { name: m.campaign_edit(), hidden: true })).toBeNull();
		await closeSheet();
		await hasFocus(main);
	});

	it('takes the sheet with nothing corrected away once the campaign is archived', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await fireEvent.click(await pencil());
		setArchived(notebook, true);

		returnToThePage();

		await screen.findByText(m.campaign_archived());
		await vi.waitFor(noSheet);
		await hasFocus(main);
	});

	it('goes with the screen for someone who is put out, whose name is there once they are back', async () => {
		const notebook = saltRoad();
		const { campaigns } = notebook;
		openSetup(notebook);
		await typeName('The Silk Road');
		notebook.campaigns = [];

		await choose(m.correct_save());

		expect(await screen.findByRole('region', { name: m.in_no_campaign() })).toBeTruthy();
		await vi.waitFor(noSheet);
		expect(screen.queryByText('The Silk Road')).toBeNull();
		notebook.campaigns = campaigns;
		openSetup(notebook);
		await fireEvent.click(await pencil());
		expect(nameField().value).toBe('The Silk Road');
	});
});
