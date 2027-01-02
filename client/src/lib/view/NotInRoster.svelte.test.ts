// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { standInForClipboard, type FakeClipboard } from '../../../tests/support/clipboard.ts';
import NotInRoster from './NotInRoster.svelte';

const anna: User = {
	id: 'user-anna',
	name: 'Anna de Vries',
	subject: '3f0c9a52',
	preferred_username: 'anna',
	is_admin: false,
	notebook_has_admin: false
};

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

	it('says that the user is part of no campaign, whom to ask, and by which username they are found', () => {
		render(NotInRoster, { props: { user: { ...anna, notebook_has_admin: true } } });

		const place = within(screen.getByRole('region', { name: m.in_no_campaign() }));
		expect(place.getByRole('heading', { level: 2 }).textContent).toBe(m.in_no_campaign());
		expect(place.getByText(m.in_no_campaign_what_to_do())).toBeTruthy();
		expect(place.getByRole('term').textContent).toBe(m.in_no_campaign_username());
		expect(place.getByRole('definition').textContent).toBe('anna');
	});

	it('has no line for the username of a user who has none', () => {
		render(NotInRoster, { props: { user: { ...anna, preferred_username: null } } });

		expect(screen.queryByText(m.in_no_campaign_username())).toBeNull();
		expect(screen.queryByRole('definition')).toBeNull();
	});

	it("shows the user's subject, what it is for and Copy while the notebook has no admin", () => {
		render(NotInRoster, { props: { user: anna } });

		expect(screen.getByText(m.in_no_campaign_no_admin())).toBeTruthy();
		expect(screen.getByText('3f0c9a52')).toBeTruthy();
		expect(screen.getByRole('button', { name: m.not_in_roster_copy_label() })).toBeTruthy();
	});

	it('shows no identifier of the user once the notebook has an admin', () => {
		render(NotInRoster, { props: { user: { ...anna, notebook_has_admin: true } } });

		expect(screen.queryByText(m.in_no_campaign_no_admin())).toBeNull();
		expect(document.body.textContent).not.toContain('3f0c9a52');
		expect(document.body.textContent).not.toContain('user-anna');
		expect(screen.queryByRole('button')).toBeNull();
	});

	it('copies the subject and nothing else, and says so without interrupting', async () => {
		render(NotInRoster, { props: { user: anna } });

		await copy();

		const said = await screen.findByText(m.not_in_roster_copied());
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(clipboard.text).toBe('3f0c9a52');
	});

	it('says that copying did not work when the browser refuses, until a next try works', async () => {
		render(NotInRoster, { props: { user: anna } });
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
		render(NotInRoster, { props: { user: anna } });

		await copy();

		expect(await screen.findByText(m.not_in_roster_not_copied())).toBeTruthy();
	});

	// Without a clipboard the call throws at once, so nothing comes between the two messages.
	it.each([
		['copied', true, m.not_in_roster_copied()],
		['not copied, without a clipboard', false, m.not_in_roster_not_copied()]
	])('says it anew when a second tap ends the same way: %s', async (_, there, message) => {
		if (!there) remove();
		render(NotInRoster, { props: { user: anna } });
		await copy();
		const first = await screen.findByText(message);

		await copy();

		// A new element, not the old one: that is what a screen reader announces.
		await vi.waitFor(() => {
			expect(screen.getByText(message)).not.toBe(first);
		});
	});
});
