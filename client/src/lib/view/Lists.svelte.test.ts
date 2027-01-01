// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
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
});
