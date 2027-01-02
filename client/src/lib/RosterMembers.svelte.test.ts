// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What a roster's members and the rest of their campaign wait for of each other: that they tell
// whether anything of them is being saved, and do nothing while they are told to wait. An admin's screen
// of any campaign tells them to while it archives the campaign: archiving-any-campaign.svelte.test.ts in
// src/routes/[[campaign]]/campaigns/[[shown]]/. What they do otherwise is in the tests of the screens that
// show them, there and in src/routes/[[campaign]]/roster/.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	archive,
	link,
	rename,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { standInForDialogs } from '../../tests/support/dialog.ts';
import { settled } from '../../tests/support/page.ts';
import { noSheet, sheetNamed } from '../../tests/support/page-roster.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import RosterAlone from '../../tests/support/RosterAlone.svelte';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { m } from './paraglide/messages.js';

let takeAway: () => void;

/**
 * The members of this notebook's Salt Road. `changes` has what the server was sent, and nothing of
 * that arrives before `held` settles. `another` shows them on another screen of the same page, in
 * this one's place.
 */
async function open(notebook: Notebook, held?: Promise<undefined>) {
	const changes: string[] = [];
	const server = serving(notebook);
	const { api, reader } = await readCampaign(async (request) => {
		if (request.method !== 'GET') {
			changes.push(request.method);
			await held;
		}
		return server(request);
	});
	const kept = new KeptCampaigns(
		() => sessionStorage,
		() => Promise.resolve(undefined)
	);
	const show = () => render(RosterAlone, { props: { api, reader, kept, waits: false } });
	const page = show();
	const another = () => {
		page.unmount();
		show();
	};
	const wait = (waits: boolean) => page.rerender({ waits });
	return { another, changes, wait };
}

/** The Salt Road, with Ruben, who is archived, and Mei, who waits for a username. */
function withMore(): Notebook {
	const notebook = saltRoad();
	const more = { user_id: null, archived: false };
	notebook.members.push(
		{ ...more, id: 'ruben', name: 'Ruben', waits_for: null },
		{ ...more, id: 'mei', name: 'Mei', waits_for: 'mei.lin' }
	);
	archive(notebook, 'ruben');
	return notebook;
}

const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const correcting = sheetNamed(m.member_edit_heading());
const adding = sheetNamed(m.member_add());
const correct = (name: string) => choose(m.member_edit({ name }));
/** Opens the sheet of Joost, with another name typed. */
async function renameJoost(): Promise<void> {
	await correct('Joost');
	await fireEvent.input(correcting.nameField(), { target: { value: 'Joost H.' } });
}
/** Opens the sheet that adds a member, with a name typed. */
async function typeNoor(): Promise<void> {
	await choose(m.member_add());
	await fireEvent.input(adding.nameField(), { target: { value: 'Noor' } });
}
/** Opens the sheet of Joost, and the one in which his user is chosen, and gives the field there. */
async function pickForJoost() {
	await correct('Joost');
	await choose(m.member_choose_user_name());
	return screen.getByRole('textbox', { name: m.users_typed() });
}
const isSaving = () => screen.queryByRole('progressbar') !== null;
/** Expects that nothing was begun, and that nothing reaches the server now that they wait no more. */
async function nothingIsSent({ changes, wait }: Awaited<ReturnType<typeof open>>, before = 0) {
	expect(isSaving()).toBe(false);
	await wait(false);
	await settled();
	expect(changes).toHaveLength(before);
}
const saved = () =>
	vi.waitFor(() => {
		expect(isSaving()).toBe(false);
	});

describe("a roster's members and what else changes their campaign", { tags: ['medium'] }, () => {
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		sessionStorage.clear();
	});

	it.each([
		['adding one', typeNoor, m.sheet_add()],
		['correcting a name', renameJoost, m.correct_save()],
		['archiving one', () => correct('Joost'), m.member_archive()],
		['bringing one back', () => undefined, m.member_bring_back_name({ name: 'Ruben' })],
		['taking a username away', () => correct('Mei'), m.member_remove_username_name()]
	])('tell that %s is under way until that has ended', async (_, start, action) => {
		const held = Promise.withResolvers<undefined>();
		const { changes } = await open(withMore(), held.promise);
		await start();
		expect(isSaving()).toBe(false);

		await choose(action);

		expect(isSaving()).toBe(true);
		held.resolve(undefined);
		await saved();
		expect(changes).toHaveLength(1);
	});

	it.each([
		['an addition', typeNoor, m.sheet_add()],
		['a correction', renameJoost, m.correct_save()]
	])('tell so of %s that another screen of the page began', async (_, start, action) => {
		const held = Promise.withResolvers<undefined>();
		const { another } = await open(saltRoad(), held.promise);
		await start();
		await choose(action);

		another();

		noSheet();
		expect(isSaving()).toBe(true);
		held.resolve(undefined);
		await saved();
	});

	it('open no sheet and bring nobody back while they wait, and keep the focus', async () => {
		const page = await open(withMore());
		const buttons = screen.getAllByRole('button');
		expect(buttons.map((each) => each.getAttribute('aria-disabled'))).not.toContain('true');
		await page.wait(true);

		for (const button of buttons) {
			expect(button.getAttribute('aria-disabled')).toBe('true');
			button.focus();
			await fireEvent.click(button);
			expect(document.activeElement).toBe(button);
		}

		await nothingIsSent(page);
		noSheet();
		await correct('Joost');
		expect(correcting.nameField().value).toBe('Joost');
	});

	it.each([
		['the sheet that adds one', typeNoor, adding, m.sheet_add(), 'Noor'],
		['the sheet that corrects one', renameJoost, correcting, m.correct_save(), 'Joost H.']
	])(
		'save nothing from %s while they wait, nor by themselves after it, and keep what is typed',
		async (_, start, sheet, action, typed) => {
			const page = await open(saltRoad());
			await start();
			await page.wait(true);

			await choose(action);

			expect(sheet.nameField().value).toBe(typed);
			await nothingIsSent(page);
			expect(sheet.nameField().value).toBe(typed);
			await choose(action);
			await vi.waitFor(noSheet);
			expect(page.changes).toHaveLength(1);
		}
	);

	it.each([
		['archive one', () => correct('Joost'), correcting, m.member_archive()],
		['open the users for one to add', typeNoor, adding, m.member_choose_user_name()],
		['open the users', () => correct('Joost'), correcting, m.member_choose_user_name()],
		['take a username away', () => correct('Mei'), correcting, m.member_remove_username_name()],
		['ask whether to unlink one', () => correct('Zoë'), correcting, m.member_unlink_name()]
	])('do not %s from an open sheet while they wait', async (_, start, sheet, action) => {
		const page = await open(withMore());
		await start();
		await page.wait(true);

		expect(sheet.button(action).getAttribute('aria-disabled')).toBe('true');
		await choose(action);

		await nothingIsSent(page);
		expect(sheet.button(action).getAttribute('aria-disabled')).toBe('false');
		expect(screen.getAllByRole('dialog')).toHaveLength(1);
	});

	it('unlink nobody while they wait, also once that was asked', async () => {
		const notebook = withMore();
		link(notebook, 'joost', 'user-sanne');
		const page = await open(notebook);
		await correct('Joost');
		await choose(m.member_unlink_name());
		await page.wait(true);

		await choose(m.member_unlink());

		await nothingIsSent(page);
	});

	it.each([
		['link a user that is chosen', 'Sanne', /^Sanne Vos/],
		['have one wait for a username', 'nobody.yet', m.users_wait({ username: 'nobody.yet' })]
	])('do not %s while they wait', async (_, typed, action) => {
		const page = await open(saltRoad());
		const field = await pickForJoost();
		await fireEvent.input(field, { target: { value: typed } });
		const button = await screen.findByRole('button', { name: action });
		await page.wait(true);

		await fireEvent.click(button);

		await nothingIsSent(page);
		await fireEvent.click(button);
		await vi.waitFor(() => {
			expect(page.changes).toEqual(['PATCH']);
		});
	});

	it.each([m.versions_save(), m.versions_leave()])(
		'keep the name that is typed while they wait, whatever is chosen of two versions: "%s"',
		async (version) => {
			const notebook = saltRoad();
			const page = await open(notebook);
			await renameJoost();
			rename(notebook, 'joost', 'Joost van D.');
			await choose(m.correct_save());
			const both = within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));
			await page.wait(true);

			await fireEvent.click(both.getByRole('button', { name: version }));

			await nothingIsSent(page, 1);
			expect(correcting.nameField().value).toBe('Joost H.');
		}
	);
});
