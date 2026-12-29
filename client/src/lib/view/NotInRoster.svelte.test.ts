// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { standInForClipboard, type FakeClipboard } from '../../../tests/support/clipboard.ts';
import NotInRoster from './NotInRoster.svelte';

describe('NotInRoster', { tags: ['medium'] }, () => {
	let clipboard: FakeClipboard;
	let remove: () => void;

	beforeEach(() => {
		({ clipboard, remove } = standInForClipboard());
	});
	afterEach(() => {
		cleanup();
		remove();
	});

	function copy(): Promise<boolean> {
		return fireEvent.click(screen.getByRole('button', { name: m.not_in_roster_copy_label() }));
	}

	it('says the user is not in the roster yet, what to do, and the subject to pass on', () => {
		render(NotInRoster, { props: { subject: '3f0c9a52' } });

		expect(screen.getByRole('complementary', { name: m.not_in_roster() })).toBeTruthy();
		expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(m.not_in_roster());
		expect(screen.getByText(m.not_in_roster_what_to_do())).toBeTruthy();
		expect(screen.getByText('3f0c9a52')).toBeTruthy();
	});

	it('says to a user who is part of no campaign whom to ask, and not that they can read', () => {
		render(NotInRoster, { props: { subject: '3f0c9a52', inNone: true } });

		const place = within(screen.getByRole('region', { name: m.in_no_campaign() }));
		expect(place.getByRole('heading', { level: 2 }).textContent).toBe(m.in_no_campaign());
		expect(place.getByText(m.in_no_campaign_what_to_do())).toBeTruthy();
		expect(place.getByText('3f0c9a52')).toBeTruthy();
		expect(place.getByRole('button', { name: m.not_in_roster_copy_label() })).toBeTruthy();
		expect(screen.queryByText(m.not_in_roster_what_to_do())).toBeNull();
	});

	it('copies the subject and nothing else, and says so without interrupting', async () => {
		render(NotInRoster, { props: { subject: '3f0c9a52' } });

		await copy();

		const said = await screen.findByText(m.not_in_roster_copied());
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(clipboard.text).toBe('3f0c9a52');
	});

	it('says that copying did not work when the browser refuses, until a next try works', async () => {
		render(NotInRoster, { props: { subject: '3f0c9a52' } });
		clipboard.refuses = true;
		await copy();
		expect(await screen.findByText(m.not_in_roster_not_copied())).toBeTruthy();
		clipboard.refuses = false;

		await copy();

		expect(await screen.findByText(m.not_in_roster_copied())).toBeTruthy();
		expect(screen.queryByText(m.not_in_roster_not_copied())).toBeNull();
	});

	it('says that copying did not work when there is no clipboard, as without https', async () => {
		remove();
		render(NotInRoster, { props: { subject: '3f0c9a52' } });

		await copy();

		expect(await screen.findByText(m.not_in_roster_not_copied())).toBeTruthy();
	});

	// Without a clipboard the call throws at once, so nothing comes between the two messages.
	it.each([
		['copied', true, m.not_in_roster_copied()],
		['not copied, without a clipboard', false, m.not_in_roster_not_copied()]
	])('says it anew when a second tap ends the same way: %s', async (_, there, message) => {
		if (!there) remove();
		render(NotInRoster, { props: { subject: '3f0c9a52' } });
		await copy();
		const first = await screen.findByText(message);

		await copy();

		// A new element, not the old one: that is what a screen reader announces.
		await vi.waitFor(() => {
			expect(screen.getByText(message)).not.toBe(first);
		});
	});
});
