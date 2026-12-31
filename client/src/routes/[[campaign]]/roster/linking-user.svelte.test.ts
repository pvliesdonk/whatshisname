// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Linking a user to a member on a campaign's roster, in the layout: the user's line in the member's
// sheet, the picker over it, where focus goes, and what is left of a typed name. What the line says
// of each member and when the picker is open: src/lib/choose-user.test.ts; what it says of each way
// that a link can end: src/lib/link-member.test.ts; what lies where, in a browser:
// client/e2e/roster.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	archive,
	link,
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
const openSheet = async (name: string) => fireEvent.click(await pencil(name));
const { sheet, nameField, button, says } = sheetNamed(m.member_edit_heading());
const chooseButton = () => button(m.member_choose_user_name());
const noChooseButton = () => {
	expect(sheet().queryByRole('button', { name: m.member_choose_user_name() })).toBeNull();
};
const typeName = (value: string) => fireEvent.input(nameField(), { target: { value } });

const PICKER = { name: m.users_heading({ name: 'Joost' }) };
const picker = () => within(screen.getByRole('dialog', PICKER));
const noPicker = () => {
	expect(screen.queryByRole('dialog', PICKER)).toBeNull();
};
const search = () => picker().getByRole<HTMLInputElement>('textbox', { name: m.users_typed() });
const type = (value: string) => fireEvent.input(search(), { target: { value } });
/** What the picker shows of each user. */
const shown = () =>
	picker()
		.queryAllByRole('listitem')
		.map((row) => row.textContent.replace(/\s+/g, ' ').trim());
/** The button of a user in the picker, once it is there. */
const userButton = (name: string) =>
	picker().findByRole('button', { name: (each) => each.startsWith(name) });
/** Opens the picker from Joost's sheet, and waits for the users in it. */
async function openPicker(): Promise<void> {
	await openSheet('Joost');
	await fireEvent.click(chooseButton());
	await userButton('Sanne Vos');
}
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
const closes = () => vi.waitFor(noPicker);

/** The server, which fails what matches for as long as `failing` holds. */
function failingFor(notebook: Notebook, matches: (request: Request) => boolean) {
	const net = { failing: true };
	const server = (request: Request) =>
		net.failing && matches(request)
			? Promise.reject(new TypeError('connection lost'))
			: serving(notebook)(request);
	return { net, server };
}
const isChange = ({ method }: Request) => method === 'PATCH';

describe('linking a user to a member on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has every user, those who have a member with that one and no button', async () => {
		openRoster(saltRoad());

		await openPicker();

		expect(picker().getByText(m.roster_about())).toBeDefined();
		expect(shown()).toEqual(['Sanne Vos sanne', `Zoë zoe · ${m.users_taken({ name: 'Zoë' })}`]);
		expect(
			picker()
				.getAllByRole('button')
				.map((each) => each.textContent.replace(/\s+/g, ' ').trim())
		).toEqual(['Sanne Vos sanne', m.sheet_cancel()]);
		expect(picker().getByText(m.users_missing())).toBeDefined();
	});

	it('links the user who is chosen, and says so in the sheet, with the focus on the name', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openPicker();

		await fireEvent.click(await userButton('Sanne Vos'));

		await closes();
		await hasFocus(nameField);
		expect(notebook.corrections).toEqual([{ member: 'joost', of: { user_id: 'user-sanne' } }]);
		const done = m.member_linked({ name: 'Joost', user: 'Sanne Vos' });
		expect(sheet().getByText(done).closest('[aria-live]')?.getAttribute('aria-live')).toBe(
			'polite'
		);
		const line = within(sheet().getByRole('region', { name: m.member_user() }));
		expect(line.getByText('Sanne Vos')).toBeDefined();
		expect(line.getByText('sanne')).toBeDefined();
		noChooseButton();
	});

	it('has no identifier of a user anywhere on the screen', async () => {
		openRoster(saltRoad());
		await openPicker();
		expect(document.body.innerHTML).not.toContain('user-');

		await fireEvent.click(await userButton('Sanne Vos'));
		await closes();

		expect(document.body.innerHTML).not.toContain('user-');
	});

	it('leaves a typed name as it is, by Cancel, a refusal and a link, and in a page loaded later', async () => {
		const notebook = saltRoad();
		const { net, server } = failingFor(notebook, isChange);
		openRoster(notebook, server);
		await openSheet('Joost');
		await typeName('Joost H.');

		await fireEvent.click(chooseButton());
		await fireEvent.click(picker().getByRole('button', { name: m.sheet_cancel() }));
		await closes();
		await hasFocus(chooseButton);
		expect(nameField().value).toBe('Joost H.');

		await fireEvent.click(chooseButton());
		await fireEvent.click(await userButton('Sanne Vos'));
		const alert = await picker().findByRole('alert');
		expect(alert.textContent).toBe(m.server_unreachable());
		net.failing = false;
		await fireEvent.click(await userButton('Sanne Vos'));
		await closes();
		expect(nameField().value).toBe('Joost H.');
		expect(notebook.corrections).toEqual([{ member: 'joost', of: { user_id: 'user-sanne' } }]);

		openRoster(notebook);
		await openSheet('Joost');
		expect(nameField().value).toBe('Joost H.');
		await fireEvent.click(button(m.correct_save()));
		await showsMembers('Joost H.', 'Zoë');
		expect(notebook.members[0]).toMatchObject({ name: 'Joost H.', user_id: 'user-sanne' });
	});

	it('holds both sheets while it is under way', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { wait } = openRoster(notebook);
		wait.held = held.promise;
		await openPicker();
		await typeName('Joost H.');

		await fireEvent.click(await userButton('Sanne Vos'));

		expect(picker().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(search().readOnly).toBe(true);
		expect(
			picker().getByRole<HTMLButtonElement>('button', { name: m.sheet_cancel() }).disabled
		).toBe(true);
		expect(nameField().readOnly).toBe(true);
		await fireEvent.click(await userButton('Sanne Vos'));
		await fireEvent.click(button(m.correct_save()));
		await fireEvent.click(button(m.member_archive()));
		await fireEvent.click(chooseButton());
		held.resolve(undefined);
		await closes();
		await settled();
		expect(notebook.corrections).toEqual([{ member: 'joost', of: { user_id: 'user-sanne' } }]);
	});

	it.each([m.member_archive(), m.correct_save()])(
		'is not there while %s is under way',
		async (action) => {
			const held = Promise.withResolvers<undefined>();
			const { wait } = openRoster(saltRoad());
			wait.held = held.promise;
			await openSheet('Joost');
			await typeName('Joost H.');
			await fireEvent.click(button(action));

			await fireEvent.click(chooseButton());

			noPicker();
			held.resolve(undefined);
			await vi.waitFor(noSheet);
		}
	);

	it('finds a user by their exact username, and announces that once the server answered', async () => {
		openRoster(saltRoad());
		await openPicker();
		const outcome = () => picker().queryByText(m.users_found({ count: 1 }));

		await type('meilin');
		expect(shown()).toEqual([]);
		expect(outcome()).toBeNull();

		await userButton('Mei-Lin');
		expect(outcome()?.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(picker().queryByText(m.users_missing())).toBeNull();
	});

	it('says of the one user who is found that they have a member, and that nobody has a username', async () => {
		openRoster(saltRoad());
		await openPicker();

		await type('zoe');
		await picker().findByText(m.member_user_taken({ user: 'Zoë', name: 'Zoë' }));
		await type('noor');

		await picker().findByText(m.users_nobody());
		expect(shown()).toEqual([]);
	});

	it('has the member that a user got meanwhile, says so, and keeps the focus in the picker', async () => {
		const notebook = saltRoad();
		notebook.members.push({
			id: 'san',
			name: 'San',
			user_id: null,
			waits_for: null,
			archived: false
		});
		openRoster(notebook);
		await openPicker();
		link(notebook, 'san', 'user-sanne');
		const sanne = await userButton('Sanne Vos');
		sanne.focus();

		await fireEvent.click(sanne);

		const alert = await picker().findByRole('alert');
		expect(alert.textContent).toBe(m.member_user_taken({ user: 'Sanne Vos', name: 'San' }));
		await vi.waitFor(() => {
			expect(shown()[0]).toBe(`Sanne Vos sanne · ${m.users_taken({ name: 'San' })}`);
		});
		await hasFocus(search);
	});

	it('closes the picker when someone else was first, and says so in the sheet', async () => {
		const notebook = saltRoad();
		openRoster(notebook);
		await openPicker();
		link(notebook, 'joost', 'user-meilin');

		await fireEvent.click(await userButton('Sanne Vos'));

		await closes();
		await says(m.member_linked_meanwhile({ name: 'Joost' }));
		await hasFocus(nameField);
		noChooseButton();
	});

	it.each<[string, (notebook: Notebook) => void]>([
		[
			'the member',
			(notebook) => {
				archive(notebook, 'joost');
			}
		],
		[
			'the campaign',
			(notebook) => {
				setArchived(notebook, true);
			}
		]
	])(
		'closes the picker once a read finds %s archived, and leaves the name that is typed',
		async (_, change) => {
			const notebook = saltRoad();
			openRoster(notebook);
			await openSheet('Joost');
			await typeName('Joost H.');
			await fireEvent.click(chooseButton());
			change(notebook);

			returnToThePage();

			await closes();
			noChooseButton();
			await hasFocus(nameField);
			expect(nameField().value).toBe('Joost H.');
		}
	);

	it('says why the users cannot be read, and reads them when that is tried again', async () => {
		const notebook = saltRoad();
		const { net, server } = failingFor(notebook, ({ url }) => url.endsWith('/users'));
		openRoster(notebook, server);
		await openSheet('Joost');
		await fireEvent.click(chooseButton());
		const alert = await picker().findByRole('alert');
		expect(alert.textContent).toBe(m.server_unreachable());
		net.failing = false;

		await fireEvent.click(picker().getByRole('button', { name: m.campaign_try_again() }));

		await userButton('Sanne Vos');
		expect(picker().queryByRole('alert')).toBeNull();
	});

	it("says in the member's row why, when both sheets went meanwhile", async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = saltRoad();
		const { wait } = openRoster(notebook, failingFor(notebook, isChange).server);
		wait.held = held.promise;
		await openPicker();
		await fireEvent.click(await userButton('Sanne Vos'));

		// As a phone's Back does, which a sheet can hold only once.
		screen.getByRole<HTMLDialogElement>('dialog', { name: m.member_edit_heading() }).close();
		await vi.waitFor(noSheet);
		held.resolve(undefined);

		await screen.findByRole('alert');
		// Also once the campaign was read again after it.
		await settled();
		await settled();
		const alert = screen.getByRole('alert');
		expect(alert.textContent).toBe(m.server_unreachable());
		expect(alert.closest('li')?.textContent).toContain('Joost');
		await fireEvent.click(screen.getByRole('button', { name: m.member_add() }));
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it("has the campaign's page read what became of a link that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { rerender, wait } = openRoster(saltRoad());
		wait.held = held.promise;
		await openPicker();
		await fireEvent.click(await userButton('Sanne Vos'));
		await rerender({ isOnRoster: false });
		await screen.findByRole('heading', { name: 'The Salt Road' });

		held.resolve(undefined);
		await settled();
		await settled();
		await rerender({ isOnRoster: true });
		await openSheet('Joost');

		noChooseButton();
	});

	it('is not there in the sheet of a new member', async () => {
		openRoster(saltRoad());

		await fireEvent.click(await screen.findByRole('button', { name: m.member_add() }));

		const adding = within(screen.getByRole('dialog', { name: m.member_add() }));
		expect(adding.queryByRole('region', { name: m.member_user() })).toBeNull();
	});
});
