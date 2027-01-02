// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page of a user whose campaign someone else archives while it is open: what each save says,
// and that nothing typed is lost. What a read that finds it archived takes off the page is in
// page-reading-archived.svelte.test.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { setArchived } from '../../../../tests/support/campaign.ts';
import {
	chooseToChange,
	notSaved,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import { goingDown, tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	alert,
	field,
	journal,
	open,
	press,
	setUpWriting,
	tearDownWriting,
	write
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** What a sheet with this name says at once. */
async function alertIn(name: string): Promise<string> {
	const sheet = within(await screen.findByRole('dialog', { name }));
	return (await sheet.findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
}
const pressIn = async (name: string, button: string | RegExp) =>
	fireEvent.click(
		within(await screen.findByRole('dialog', { name })).getByRole('button', { name: button })
	);

describe('a save in a campaign that was archived meanwhile', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	/** The inn's panel, whose campaign someone else archives as soon as the user has seen it, from when on nothing can be read if `isDown`. */
	async function openThenArchived({ isDown = false } = {}) {
		const notebook = withJournal();
		const isArchived = () => notebook.campaigns.some(({ archived }) => archived);
		const server = goingDown(notebook, () => isDown && isArchived());
		const page = open(notebook, undefined, server);
		await field();
		setArchived(notebook, true);
		return { ...page, notebook };
	}

	it('says why under the text, each time it is refused, and adds it once the campaign is back', async () => {
		const { notebook, sent } = await openThenArchived();

		await write('Dark by nine.');
		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_archived()));
		});
		await press(m.sheet_retry());
		await vi.waitFor(() => {
			expect(sent).toHaveLength(2);
			expect(alert()).toBe(notSaved(m.not_saved_archived()));
		});
		expect((await field()).value).toBe('Dark by nine.');

		setArchived(notebook, false);
		await press(m.sheet_retry());

		expect(await journal().findByText('Dark by nine.')).toBeTruthy();
		expect((await field()).value).toBe('');
	});

	it('no longer says so once a read finds the campaign in use, and keeps the text', async () => {
		const { notebook } = await openThenArchived();
		await write('Dark by nine.');
		await screen.findByText(m.campaign_archived());
		expect(alert()).toBe(notSaved(m.not_saved_archived()));
		setArchived(notebook, false);

		returnToThePage();

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_unconfirmed()));
		});
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('has the campaign read again', async () => {
		const { notebook } = await openThenArchived();
		notebook.campaigns = notebook.campaigns.map((each) => ({ ...each, name: 'The Old Road' }));

		await write('Dark by nine.');

		expect(await screen.findByText('The Old Road')).toBeTruthy();
	});

	it('says why in the sheet of ＋, which keeps what is typed', async () => {
		await openThenArchived();
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });

		await pressIn(m.sheet_heading(), m.sheet_add());

		expect(await alertIn(m.sheet_heading())).toBe(notSaved(m.not_saved_archived()));
		expect(title()).toHaveProperty('value', 'The Old Mill');
		const sheet = within(screen.getByRole('dialog', { name: m.sheet_heading() }));
		expect(sheet.getByRole('button', { name: m.sheet_retry() })).toBeTruthy();
	});

	it('says why in the sheet that corrects the entity, which keeps what is typed', async () => {
		await openThenArchived();
		await chooseToChange();
		const typed = screen.getByRole('textbox', { name: m.correct_title() });
		await fireEvent.input(typed, { target: { value: 'The Bitter Mug' } });

		await pressIn(m.correct_heading(), m.correct_save());

		expect(await alertIn(m.correct_heading())).toBe(notSaved(m.not_saved_archived()));
		expect(typed).toHaveProperty('value', 'The Bitter Mug');
	});

	it('says why an entity is not moved, while nothing can be read', async () => {
		await openThenArchived({ isDown: true });
		// Under More, whose menu jsdom cannot open.
		await fireEvent.click(screen.getByRole('button', { name: m.move_heading(), hidden: true }));

		await pressIn(m.move_heading(), /Quests/);

		expect(await alertIn(m.move_heading())).toContain(m.not_saved_archived());
	});

	it('says why a session is not started, while nothing can be read', async () => {
		await openThenArchived({ isDown: true });
		await press(m.session_name({ number: 2 }));
		await press(m.session_start({ number: 3 }));

		await press(m.session_start({ number: 3 }));

		expect((await screen.findByRole('alert')).textContent).toContain(m.not_saved_archived());
	});
});
