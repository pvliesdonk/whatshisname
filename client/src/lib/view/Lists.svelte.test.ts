// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { List } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import Lists from './Lists.svelte';

const list = (name: string, has_checkbox = false): List => ({
	id: name,
	name,
	place: 1,
	has_checkbox,
	archived: false
});

const show = (lists: readonly List[]) =>
	render(Lists, { props: { lists, labelledby: 'a-heading' } });

describe('the rows of a campaign’s lists', { tags: ['medium'] }, () => {
	it('have the lists in the order given, each with whether it has a checkbox', () => {
		show([list('Loot', true), list('Places'), list('Quests', true)]);

		expect(
			screen
				.getAllByRole('listitem')
				.map((row) => [...row.querySelectorAll('p')].map(({ textContent }) => textContent))
		).toEqual([['Loot', m.list_with_checkbox()], ['Places'], ['Quests', m.list_with_checkbox()]]);
	});

	it('say themselves that they are a list, which VoiceOver is not told of one without markers', () => {
		show([list('Loot')]);

		// By the attribute: a ul has the role by itself here, as in every test's own reckoning of roles.
		expect(screen.getByRole('list').getAttribute('role')).toBe('list');
	});

	it('keep each list its row when another comes before it', async () => {
		const { rerender } = show([list('Loot'), list('Places')]);
		const rowOf = (name: string) => screen.getByText(name).closest('li');
		const before = [rowOf('Loot'), rowOf('Places')];

		await rerender({ lists: [list('Ships'), list('Places'), list('Loot')] });

		expect(rowOf('Loot')).toBe(before[0]);
		expect(rowOf('Places')).toBe(before[1]);
	});

	it('have no button without something to call', () => {
		show([list('Loot')]);

		expect(screen.queryByRole('button')).toBeNull();
	});

	it('have a pencil by the name of their list, which gives that list', async () => {
		const onedit = vi.fn<(list: List) => void>();
		const lists = [list('Loot', true), list('Places')];
		render(Lists, { props: { lists, labelledby: 'a-heading', onedit } });
		const pencil = screen.getByRole('button', { name: 'Edit Places' });
		expect(pencil.getAttribute('aria-haspopup')).toBe('dialog');

		await fireEvent.click(pencil);

		expect(onedit.mock.calls).toEqual([[lists[1]]]);
	});

	it('have pencils that do nothing while they wait, and can still have the focus', async () => {
		const onedit = vi.fn<(list: List) => void>();
		const props = { lists: [list('Loot')], labelledby: 'a-heading', onedit, waits: true };
		render(Lists, { props });
		const pencil = screen.getByRole('button', { name: 'Edit Loot' });

		await fireEvent.click(pencil);

		expect(onedit).not.toHaveBeenCalled();
		expect(pencil.getAttribute('aria-disabled')).toBe('true');
		pencil.focus();
		expect(document.activeElement).toBe(pencil);
	});
});
