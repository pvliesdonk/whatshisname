// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import Roster from './Roster.svelte';

const member = (name: string, more: Partial<Member> = {}): Member => ({
	id: name,
	name,
	user_id: null,
	waits_for: null,
	archived: false,
	...more
});

/** The rows for these members, as `user-anna` reads them. */
function rowsOf(members: readonly Member[]) {
	render(Roster, { props: { members, user: 'user-anna' } });
	return screen
		.getAllByRole('listitem')
		.map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
}

describe('the rows of a roster', { tags: ['medium'] }, () => {
	it('have the members in their order, each with what is not as with most', () => {
		expect(
			rowsOf([
				member('Mei', { waits_for: 'mei.lin' }),
				member('Bram', { user_id: 'user-bram' }),
				member('Anna', { user_id: 'user-anna' }),
				member('Sanne')
			])
		).toEqual(['Mei · Not logged in yet', 'Bram', 'Anna · You', 'Sanne · No user linked']);
	});

	it('say the same of archived members', () => {
		const archived = true;
		expect(
			rowsOf([
				member('Ruben', { archived }),
				member('Joost', { archived, user_id: 'user-joost' }),
				member('Mei', { archived, waits_for: 'mei.lin' })
			])
		).toEqual(['Ruben · No user linked', 'Joost', 'Mei · Not logged in yet']);
	});
	it('have a pencil each only when there is something to do with it, which gets the member', async () => {
		const props = { members: [member('Mei'), member('Bram')], user: 'user-anna' };
		const { rerender } = render(Roster, { props });
		expect(screen.queryByRole('button')).toBeNull();
		const onedit = vi.fn<(member: Member) => void>();
		await rerender({ onedit });

		await fireEvent.click(screen.getByRole('button', { name: m.member_edit({ name: 'Bram' }) }));

		expect(screen.getAllByRole('button')).toHaveLength(2);
		expect(onedit).toHaveBeenCalledExactlyOnceWith(member('Bram'));
	});

	it('have Bring back each when it is given what that does, and say of one that it is under way or why it failed', async () => {
		const ruben = member('Ruben', { archived: true });
		const onbringback = vi.fn<(member: Member) => void>();
		const members = [member('Mei', { archived: true }), ruben];
		const { rerender } = render(Roster, { props: { members, user: 'user-anna', onbringback } });
		const button = screen.getByRole('button', {
			name: m.member_bring_back_name({ name: 'Ruben' })
		});
		const says = (role: string) =>
			screen.queryAllByRole(role).map((each) => each.textContent.trim());

		await fireEvent.click(button);
		expect(onbringback).toHaveBeenCalledExactlyOnceWith(ruben);
		expect(says('status')).toEqual(['', '']);

		await rerender({ saving: 'Ruben' });
		expect(says('status')).toEqual(['', m.sheet_saving()]);
		expect(button.getAttribute('aria-disabled')).toBe('true');

		const whyNot = (id: string) => (id === 'Ruben' ? 'It broke.' : undefined);
		await rerender({ saving: undefined, whyNot });
		expect(says('alert')).toEqual(['It broke.']);
		expect(button.closest('li')?.textContent).toContain('It broke.');
	});

	it('have buttons that wait without losing the focus, when they are told to', async () => {
		const props = { members: [member('Mei')], user: 'user-anna', onedit: vi.fn(), waits: true };
		const { rerender } = render(Roster, { props });
		const pencil = screen.getByRole<HTMLButtonElement>('button', {
			name: m.member_edit({ name: 'Mei' })
		});
		expect([pencil.disabled, pencil.getAttribute('aria-disabled')]).toEqual([false, 'true']);

		await rerender({ onedit: undefined, onbringback: vi.fn() });

		const back = screen.getByRole<HTMLButtonElement>('button', {
			name: m.member_bring_back_name({ name: 'Mei' })
		});
		expect([back.disabled, back.getAttribute('aria-disabled')]).toEqual([false, 'true']);
	});
});
