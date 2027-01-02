// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Unlinking a user from a member on a campaign's roster, in the layout: the question before it, where
// focus goes, what waits meanwhile, and where users are who unlink themselves. What the question says
// of each user: src/lib/choose-user.test.ts; what is said of each way that it can end:
// src/lib/link-member.test.ts; where the buttons lie, in a browser: client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	link,
	losingFirstCorrection,
	saltRoad,
	serving,
	servingBoth,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { navigation } from '../../../../tests/support/navigation.ts';
import { keptKeys, returnToThePage, settled } from '../../../../tests/support/page.ts';
import {
	hearing,
	lowTide,
	noSheet,
	openRoster,
	openToLeave,
	sheetNamed
} from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const edit = sheetNamed(m.member_edit_heading());
const ofSanne = sheetNamed(m.member_unlink_question({ user: 'Sanne Vos' }));
const ofYourself = sheetNamed(m.member_unlink_yourself());
const unlinkButton = () => edit.button(m.member_unlink_name());
const chooseButton = () => edit.button(m.member_choose_user_name());
const noUnlinkButton = () => {
	expect(edit.sheet().queryByRole('button', { name: m.member_unlink_name() })).toBeNull();
};
const typeName = (value: string) => fireEvent.input(edit.nameField(), { target: { value } });
const openSheet = async (name: string) =>
	fireEvent.click(await screen.findByRole('button', { name: m.member_edit({ name }) }));
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
const isBack = () => screen.findByRole('dialog', { name: m.member_edit_heading() });

/** The Salt Road with Joost linked to Sanne, and Bram, who has no member there. */
function withSanne(): Notebook {
	const notebook = saltRoad();
	notebook.usersToLink.push({ id: 'user-bram', name: 'Bram de Wit', preferred_username: 'bram' });
	link(notebook, 'joost', 'user-sanne');
	return notebook;
}
/** Opens Joost's sheet, and waits for the names of his user. */
async function openJoost(): Promise<void> {
	await openSheet('Joost');
	await edit.sheet().findByText('Sanne Vos');
}
/** Has Joost's sheet ask. */
async function askOfSanne(): Promise<void> {
	await openJoost();
	await fireEvent.click(unlinkButton());
}
const confirm = () => fireEvent.click(ofSanne.button(m.member_unlink()));

describe('unlinking a user on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('is asked once more, with the focus on Cancel, which leads back to the name and what is typed', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await openJoost();
		await typeName('Joost H.');

		await fireEvent.click(unlinkButton());

		await hasFocus(() => ofSanne.button(m.sheet_cancel()));
		expect(ofSanne.sheet().getByText(new RegExp(m.member_link_again()))).toBeDefined();
		expect(ofSanne.sheet().queryByRole('button', { name: m.member_archive() })).toBeNull();
		await fireEvent.click(ofSanne.button(m.sheet_cancel()));
		await hasFocus(edit.nameField);
		expect(edit.nameField().value).toBe('Joost H.');
		expect(notebook.members[0]?.user_id).toBe('user-sanne');
	});

	it('unlinks them, says so to who hears the name, has Choose again and the row without a user', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await openJoost();
		await typeName('Joost H.');
		await fireEvent.click(unlinkButton());

		await confirm();

		await isBack();
		await hasFocus(edit.nameField);
		expect(notebook.members[0]?.user_id).toBeNull();
		const said = edit.nameField().getAttribute('aria-describedby') ?? '';
		expect(document.getElementById(said)?.textContent.trim()).toBe(
			m.member_unlinked({ name: 'Joost' })
		);
		expect(chooseButton()).toBeDefined();
		noUnlinkButton();
		expect(edit.nameField().value).toBe('Joost H.');
		const row = screen
			.getAllByRole('listitem', { hidden: true })
			.find((each) => each.textContent.includes('Joost'));
		expect(row?.textContent).toContain(m.member_no_user());
	});

	it('unlinks a user who was linked in the same sheet, who can then be linked again', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		const linkSanne = async () => {
			await fireEvent.click(chooseButton());
			const picker = within(
				await screen.findByRole('dialog', { name: m.users_heading({ name: 'Joost' }) })
			);
			await fireEvent.click(await picker.findByRole('button', { name: /^Sanne Vos/ }));
			await vi.waitFor(unlinkButton);
		};
		await openSheet('Joost');
		await linkSanne();

		await fireEvent.click(unlinkButton());
		await confirm();
		await isBack();
		expect(notebook.members[0]?.user_id).toBeNull();
		await settled();
		await linkSanne();

		expect(notebook.members[0]?.user_id).toBe('user-sanne');
	});

	it('has no identifier of a user on the screen, also when their names are not known', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', 'user-unknown');
		openRoster(notebook);
		await openSheet('Joost');

		await fireEvent.click(unlinkButton());

		expect(await screen.findByRole('dialog', { name: m.member_unlink_unknown() })).toBeDefined();
		expect(document.body.innerHTML).not.toContain('user-');
	});

	it('leaves another user whom someone linked meanwhile, and shows that one', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await askOfSanne();
		link(notebook, 'joost', 'user-bram');

		await confirm();

		await isBack();
		await edit.says(m.member_linked_meanwhile({ name: 'Joost' }));
		expect(await edit.sheet().findByText('Bram de Wit')).toBeDefined();
		await hasFocus(edit.nameField);
		expect(notebook.members[0]?.user_id).toBe('user-bram');
	});

	it('takes the question away once a read finds another user, and shows that one', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await askOfSanne();
		link(notebook, 'joost', 'user-bram');

		returnToThePage();

		await isBack();
		expect(await edit.sheet().findByText('Bram de Wit')).toBeDefined();
		await hasFocus(edit.nameField);
	});

	it('is not there once a read finds the campaign archived, and leaves the name that is typed', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await openJoost();
		await typeName('Joost H.');
		await fireEvent.click(unlinkButton());
		setArchived(notebook, true);

		returnToThePage();

		await isBack();
		noUnlinkButton();
		expect(edit.nameField().value).toBe('Joost H.');
	});

	it('gives the focus to the name when a read takes Unlink away with the focus on it', async () => {
		const notebook = withSanne();
		openRoster(notebook);
		await openJoost();
		unlinkButton().focus();
		link(notebook, 'joost', null);

		returnToThePage();

		await vi.waitFor(noUnlinkButton);
		await hasFocus(edit.nameField);
	});

	it('says why in the sheet when it did not arrive, keeps the name, and asks again for the next try', async () => {
		const notebook = withSanne();
		let tries = 0;
		openRoster(notebook, (request) =>
			request.method === 'PATCH' && ++tries === 1
				? Promise.reject(new TypeError('connection lost'))
				: serving(notebook)(request)
		);
		await openJoost();
		await typeName('Joost H.');
		await fireEvent.click(unlinkButton());

		await confirm();
		await isBack();
		await edit.says(m.server_unreachable());
		expect(edit.nameField().value).toBe('Joost H.');
		await settled();
		await fireEvent.click(unlinkButton());
		expect(tries).toBe(1);
		await confirm();

		await isBack();
		expect(notebook.members[0]?.user_id).toBeNull();
	});

	it('holds the question while it is under way', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = withSanne();
		const { wait } = openRoster(notebook);
		wait.held = held.promise;
		await askOfSanne();
		const before = notebook.corrections.length;

		await confirm();
		await confirm();

		expect(ofSanne.sheet().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(ofSanne.button(m.sheet_cancel()).disabled).toBe(true);
		held.resolve(undefined);
		await isBack();
		expect(notebook.corrections).toHaveLength(before + 1);
	});

	it.each([m.member_archive(), m.correct_save()])(
		'is not asked while %s is under way',
		async (action) => {
			const held = Promise.withResolvers<undefined>();
			const { wait } = openRoster(withSanne());
			wait.held = held.promise;
			await openJoost();
			await typeName('Joost H.');
			await fireEvent.click(edit.button(action));

			await fireEvent.click(unlinkButton());

			expect(await isBack()).toBeDefined();
			held.resolve(undefined);
			await vi.waitFor(noSheet);
		}
	);
});

describe('unlinking yourself on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	const inNone = () => screen.findByRole('region', { name: m.in_no_campaign() });
	/** Opens the user's own sheet, types in it, and has it ask. */
	async function ask(): Promise<void> {
		await openSheet('Zoë');
		await typeName('Zoë V.');
		await fireEvent.click(unlinkButton());
	}
	const unlinkYourself = () => fireEvent.click(ofYourself.button(m.member_unlink()));

	it('leads to the page of a user who is part of none, with nothing of the campaign from the answer on', async () => {
		const notebook = saltRoad();
		const read = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		let isUnlinked = false;
		openToLeave(notebook, async (request) => {
			if (isUnlinked && request.url.endsWith('/campaigns')) await read.promise;
			if (request.method === 'PATCH') isUnlinked = true;
			return server(request);
		});
		await ask();
		const before = keptKeys();
		const heard = hearing();

		await unlinkYourself();

		await screen.findByText(m.campaign_reading());
		expect(document.body.textContent).not.toContain('Salt Road');
		noSheet();
		await hasFocus(() => screen.getByRole('main'));
		read.resolve(undefined);
		await inNone();
		expect(heard()).not.toContain(m.address_not_there());
		expect(navigation.goto.mock.calls[0]).toEqual(['#/', { replace: true, reset: false }]);
		expect(before).toHaveLength(1);
		expect(keptKeys()).toEqual(before);
	});

	it('leads to another campaign, whatever a read that was under way still brings', async () => {
		const first = saltRoad();
		const server = servingBoth(first, lowTide());
		const old = Promise.withResolvers<undefined>();
		let holds = false;
		openToLeave(first, async (request) => {
			const answer = await server(request);
			if (holds && request.method === 'GET' && request.url.endsWith('/campaigns')) {
				holds = false;
				await old.promise;
			}
			return answer;
		});
		await ask();
		holds = true;
		returnToThePage();
		await vi.waitFor(() => {
			expect(holds).toBe(false);
		});

		await unlinkYourself();
		await screen.findByRole('heading', { level: 1, name: 'Low Tide' });
		old.resolve(undefined);
		await settled();
		await settled();

		expect(screen.getByRole('heading', { level: 1, name: 'Low Tide' })).toBeDefined();
		expect(document.body.textContent).not.toContain('Salt Road');
	});

	it('leads there too when the answer is lost, once the read after it finds that they left', async () => {
		const notebook = saltRoad();
		openToLeave(notebook, losingFirstCorrection(notebook));
		await ask();
		const heard = hearing();

		await unlinkYourself();

		await inNone();
		noSheet();
		expect(heard()).not.toContain(m.address_not_there());
	});
});
