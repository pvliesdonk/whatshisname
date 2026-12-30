// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import NoneInUse from './NoneInUse.svelte';

describe('what a user reads whose campaigns are all archived', { tags: ['medium'] }, () => {
	it('is that none is in use, over a link to each, the newest first', () => {
		const campaigns = ['karst', 'barrow'].map((id) => ({
			id,
			name: `The ${id}`,
			archived: true,
			first_session_number: 1,
			next_session_number: 1
		}));

		render(NoneInUse, { props: { campaigns, href: (id: string) => `#/${id}` } });

		const told = screen.getByRole('region', { name: m.none_in_use() });
		expect(within(told).getByRole('heading', { level: 2, name: m.none_in_use() })).toBeTruthy();
		expect(within(told).getByText(m.none_in_use_what_to_do())).toBeTruthy();
		const rows = within(told).getAllByRole('link');
		expect(rows.map((row) => [row.textContent.trim(), row.getAttribute('href')])).toEqual([
			['The barrow', '#/barrow'],
			['The karst', '#/karst']
		]);
	});
});
