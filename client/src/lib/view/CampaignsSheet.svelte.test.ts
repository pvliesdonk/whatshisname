// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { createEvent, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Campaign } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import CampaignsSheet from './CampaignsSheet.svelte';

const campaign = (id: string, archived = false): Campaign => ({
	id,
	name: `The ${id}`,
	archived,
	first_session_number: 1,
	next_session_number: 1
});

/** The sheet over these campaigns, in the order they were made, the first of them open. */
function renderSheet(...campaigns: [Campaign, ...Campaign[]]) {
	const onclose = vi.fn();
	const href = (id: string) => `#/${id}`;
	const props = { campaigns, current: campaigns[0].id, href, onclose };
	return { onclose, ...render(CampaignsSheet, { props }) };
}

/** What the rows of each group say, from the top. */
const groups = () =>
	screen.getAllByRole('list').map((list) =>
		within(list)
			.getAllByRole('link')
			.map((row) => row.textContent.trim().replace(/\s+/g, ' '))
	);

/** Taps a row as a browser does, and tells whether the browser is still to follow the link. */
async function follows(row: HTMLElement, keys: MouseEventInit = {}): Promise<boolean> {
	const tap = createEvent.click(row, keys);
	await fireEvent(row, tap);
	return !tap.defaultPrevented;
}

describe('the sheet to choose a campaign', { tags: ['medium'] }, () => {
	let restore: () => void;
	beforeEach(() => {
		restore = standInForDialogs();
	});
	afterEach(() => {
		restore();
	});

	it('has the campaigns in use, newest first, and the archived ones apart, each at its address', () => {
		renderSheet(
			campaign('road'),
			campaign('winter', true),
			campaign('coast'),
			campaign('fog', true)
		);

		expect(screen.getByRole('dialog', { name: m.campaigns_heading() })).toBeTruthy();
		expect(groups()).toEqual([
			['The coast', `The road ${m.campaigns_open_now()}`],
			['The fog', 'The winter']
		]);
		const archived = screen.getByRole('list', { name: m.campaigns_archived() });
		const fog = within(archived).getByRole('link', { name: 'The fog' });
		expect(fog.getAttribute('href')).toBe('#/fog');
	});

	it('has no heading for archived ones without any, and only that group without one in use', () => {
		const { unmount } = renderSheet(campaign('road'), campaign('coast'));
		expect(screen.queryByRole('heading', { name: m.campaigns_archived() })).toBeNull();
		unmount();

		renderSheet(campaign('winter', true), campaign('fog', true));

		expect(screen.getAllByRole('list')).toEqual([
			screen.getByRole('list', { name: m.campaigns_archived() })
		]);
	});

	it('marks the open one, whose tap only closes the sheet, unless it asks for another tab', async () => {
		const { onclose } = renderSheet(campaign('road'), campaign('coast'));
		const road = screen.getByRole('link', { current: true });
		expect(road.textContent).toContain('The road');

		expect(await follows(road, { ctrlKey: true })).toBe(true);
		expect(onclose).not.toHaveBeenCalled();
		expect(await follows(road)).toBe(false);

		expect(onclose).toHaveBeenCalledOnce();
	});

	it('leaves the way to another campaign to its link', async () => {
		renderSheet(campaign('road'), campaign('coast'));

		expect(await follows(screen.getByRole('link', { name: 'The coast' }))).toBe(true);
	});

	it('closes on Close', async () => {
		const { onclose } = renderSheet(campaign('road'), campaign('coast'));

		await fireEvent.click(screen.getByRole('button', { name: m.campaigns_close() }));

		expect(onclose).toHaveBeenCalledOnce();
	});
});
