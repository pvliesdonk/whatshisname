// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The choice between the user's campaigns that the name in the top bar opens: who has it, and what
// becomes of it as the campaigns are read again. The way to another one, by its link:
// client/e2e/page.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	leaveForLowTide,
	saltRoad,
	serving,
	withLowTide
} from '../../../../tests/support/campaign.ts';
import { leaveFor } from '../../../../tests/support/navigation.ts';
import { answered, renderWith, returnToThePage } from '../../../../tests/support/page.ts';
import { press, setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const chooses = m.campaign_choose({ name: 'The Salt Road' });
const heading = (name = 'The Salt Road') => screen.findByRole('heading', { level: 1, name });
const noSheet = () =>
	vi.waitFor(() => {
		expect(screen.queryByRole('dialog')).toBeNull();
	});
const row = (name: string | RegExp) =>
	within(screen.getByRole('dialog', { name: m.campaigns_heading() })).queryByRole('link', { name });

/** The Salt Road's page for a user with this notebook, with the choice open. */
async function openChoice(notebook = withLowTide()) {
	vi.stubGlobal('fetch', serving(notebook));
	renderWith(answered);
	await fireEvent.click(await screen.findByRole('button', { name: chooses }));
	return notebook;
}

describe('the choice of a campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('is not there for a user who is part of one campaign', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		renderWith(answered);

		expect(within(await heading()).queryByRole('button')).toBeNull();
	});

	it('has the open campaign and the others at their addresses, also when those are archived', async () => {
		await openChoice(withLowTide({ archived: true }));

		expect(row(/^The Salt Road/)?.getAttribute('aria-current')).toBe('true');
		expect(row('Low Tide')?.getAttribute('href')).toBe('#/low-tide');
		await press(m.campaigns_close());
		await noSheet();
	});

	it('goes with its button once no other is left, and does not come back by itself', async () => {
		const notebook = await openChoice();
		const { campaigns } = notebook;
		row(/^The Salt Road/)?.focus();
		notebook.campaigns = campaigns.slice(0, 1);

		returnToThePage();

		await noSheet();
		expect(within(await heading()).queryByRole('button')).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
		notebook.campaigns = campaigns;
		returnToThePage();
		await screen.findByRole('button', { name: chooses });
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('loses a campaign that the user is put out of, whose focus goes to the open one', async () => {
		const notebook = withLowTide();
		const [road, lowTide] = notebook.campaigns;
		if (!road || !lowTide) throw new Error('the user is part of fewer than two');
		notebook.campaigns = [road, lowTide, { ...lowTide, id: 'fog', name: 'Fog' }];
		await openChoice(notebook);
		row('Low Tide')?.focus();
		notebook.campaigns = notebook.campaigns.filter(({ id }) => id !== 'low-tide');

		returnToThePage();

		await vi.waitFor(() => {
			expect(row('Low Tide')).toBeNull();
		});
		expect(row('Fog')).toBeTruthy();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(row(/^The Salt Road/));
		});
	});

	it('goes when the user is put out of the open campaign, whose place another takes', async () => {
		const notebook = await openChoice();
		leaveForLowTide(notebook);

		returnToThePage();

		await heading('Low Tide');
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('goes as the browser leads elsewhere in the campaign', async () => {
		await openChoice();

		leaveFor('inn');

		await noSheet();
	});
});
