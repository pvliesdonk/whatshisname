// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting the number of a campaign's first session on its setup, in the layout: what follows it
// on the campaign's other screens, both versions of it, and what is left after a save that failed.
// Which line stands under the number: src/lib/campaign-numbers.test.ts; what the sheet does with it:
// src/lib/view/CampaignSheet.svelte.test.ts; what is sent: src/lib/kept-campaign-corrections.test.ts;
// all that goes for the name too: correcting-campaign.svelte.test.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	afterTwoSessions,
	nameCampaign,
	renumber,
	serving,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { arrive, inSaltRoad, state } from '../../../../tests/support/navigation.ts';
import { keptKeys, notSaved, settled, withJournal } from '../../../../tests/support/page.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { press, setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const pencil = () => screen.findByRole('button', { name: m.campaign_edit() });
const { sheet, nameField, button, says } = sheetNamed(m.campaign_edit_heading(), m.campaign_name());
const numberField = () =>
	sheet().getByRole<HTMLInputElement>('textbox', { name: m.campaign_number() });
const choose = (name: string) => fireEvent.click(button(name));
const main = () => within(screen.getByRole('main', { name: m.campaign_setup() }));
/** The first row says that the first session has this number. */
const showsFirst = (number: number) => main().findByText(m.campaign_first_session({ number }));

/** Opens the sheet and types a number in it, and a name if there is one. */
async function typeIn(number: string, name?: string): Promise<void> {
	await fireEvent.click(await pencil());
	await fireEvent.input(numberField(), { target: { value: number } });
	if (name !== undefined) await fireEvent.input(nameField(), { target: { value: name } });
}

type Rerender = ReturnType<typeof openSetup>['rerender'];

/** Goes to the setup, or to the campaign's page with this entity's panel or none, as SvelteKit does. */
async function goTo(rerender: Rerender, to: 'setup' | { entity?: string }): Promise<void> {
	const from = state.page;
	const isOnSetup = to === 'setup';
	const params = inSaltRoad(isOnSetup ? undefined : to.entity);
	state.page = { route: { id: `/[[campaign]]/${isOnSetup ? 'setup' : '[[entity]]'}` }, params };
	await rerender({ isOnSetup, params });
	arrive({ from, type: 'popstate' });
}

const headingsOfJournal = () =>
	within(screen.getByRole('region', { name: m.panel_journal() }))
		.getAllByRole('heading', { level: 3 })
		.map((each) => each.textContent.trim());

/** The first number and the name, as the server has them. */
const settingsOf = ({ campaigns: [campaign] }: Notebook) => [
	campaign?.first_session_number,
	campaign?.name
];

describe("correcting the number of a campaign's first session", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it("has the row, the top bar, the lists, the session sheet and an open panel's journal follow", async () => {
		const { rerender } = openSetup(withJournal());
		await goTo(rerender, { entity: 'inn' });
		await vi.waitFor(() => {
			expect(headingsOfJournal().join()).toMatch(/1.*2|2.*1/);
		});
		await goTo(rerender, 'setup');
		await typeIn('5');
		await choose(m.correct_save());
		await showsFirst(5);
		noSheet();

		await goTo(rerender, { entity: 'inn' });

		await vi.waitFor(() => {
			expect(headingsOfJournal().join()).toMatch(/5.*6|6.*5/);
		});
		expect(screen.queryAllByText(/\bSession [123]\b/)).toEqual([]);
		await goTo(rerender, {});
		expect(screen.getAllByText(m.row_latest_session({ number: 6 })).length).toBeGreaterThan(0);
		expect(screen.queryByText(m.row_latest_session({ number: 2 }))).toBeNull();
		await press(m.session_name({ number: 6 }));
		expect(screen.getByRole('dialog', { name: m.session_name({ number: 6 }) })).toBeTruthy();
		expect(screen.getByRole('button', { name: m.session_start({ number: 7 }) })).toBeTruthy();
	});

	it('tells a user who had answered which session, once', async () => {
		vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
		const { rerender } = openSetup(withJournal());
		await goTo(rerender, { entity: 'inn' });
		await fireEvent.click(
			await screen.findByRole('button', { name: m.session_add({ number: 2 }) })
		);
		await goTo(rerender, 'setup');
		await typeIn('0');
		await choose(m.correct_save());
		await showsFirst(0);

		await goTo(rerender, { entity: 'inn' });

		const words = m.bar_renumbered({ before: 2, number: 1 });
		expect(await screen.findAllByText(words)).toHaveLength(1);
		expect(screen.queryByRole('button', { name: m.session_add({ number: 1 }) })).toBeNull();
	});

	it.each([
		['the number', '0', undefined, [0, 'The Salt Road']],
		['both', '0', 'The Silk Road', [0, 'The Silk Road']]
	])('saves %s, and the sheet has it when it opens again', async (_, number, name, saved) => {
		const notebook = afterTwoSessions();
		openSetup(notebook);
		await typeIn(number, name);

		await choose(m.correct_save());

		await showsFirst(0);
		expect(settingsOf(notebook)).toEqual(saved);
		expect(keptKeys()).toEqual([]);
		await fireEvent.click(await pencil());
		expect([numberField().value, nameField().value]).toEqual(['0', saved[1]]);
	});

	describe('that someone else changed meanwhile', () => {
		it.each([
			{ choice: m.versions_save(), first: 0 },
			{ choice: m.versions_leave(), first: 4 }
		])('shows both numbers, and “$choice” does so', async ({ choice, first }) => {
			const notebook = afterTwoSessions();
			openSetup(notebook);
			await typeIn('0');
			renumber(notebook, 4);
			await choose(m.correct_save());
			const both = within(await screen.findByRole('dialog', { name: m.versions_number_heading() }));
			expect(both.getByText(m.campaign_first_number({ number: '4' }))).toBeTruthy();
			expect(both.getByText(m.campaign_first_number({ number: '0' }))).toBeTruthy();

			await fireEvent.click(both.getByRole('button', { name: choice }));

			await vi.waitFor(noSheet);
			await showsFirst(first);
			expect(settingsOf(notebook)).toEqual([first, 'The Salt Road']);
			expect(keptKeys()).toEqual([]);
		});

		it.each([
			{ choice: m.versions_save(), first: 0, name: 'The Silk Road' },
			{ choice: m.versions_leave(), first: 4, name: 'The Old Road' }
		])('with the name too: “$choice” goes for both', async ({ choice, first, name }) => {
			const notebook = afterTwoSessions();
			openSetup(notebook);
			await typeIn('0', 'The Silk Road');
			nameCampaign(notebook, 'The Old Road');
			renumber(notebook, 4);
			await choose(m.correct_save());
			const both = within(
				await screen.findByRole('dialog', { name: m.versions_name_number_heading() })
			);

			await fireEvent.click(both.getByRole('button', { name: choice }));

			await vi.waitFor(noSheet);
			await showsFirst(first);
			expect(settingsOf(notebook)).toEqual([first, name]);
		});

		it('says under the number what it is now once the choice is closed', async () => {
			const notebook = afterTwoSessions();
			openSetup(notebook);
			await typeIn('0');
			renumber(notebook, 4);
			await choose(m.correct_save());
			const both = await screen.findByRole<HTMLDialogElement>('dialog', {
				name: m.versions_number_heading()
			});

			both.close();

			await says(notSaved(`${m.campaign_number_changed({ number: '4' })} ${m.correct_choose()}`));
			const line = m.campaign_number_moves({ before: 4, beforeLast: 5, first: 0, last: 1 });
			expect(await sheet().findAllByText(line)).not.toHaveLength(0);
		});
	});

	it('is there after a reload when its answer was lost, and Retry finds it saved', async () => {
		const notebook = afterTwoSessions();
		let isLost = true;
		const server = async (request: Request) => {
			const answer = await serving(notebook)(request);
			if (isLost && request.method === 'PATCH') throw new TypeError('connection lost');
			return answer;
		};
		openSetup(notebook, server);
		await typeIn('0');
		await choose(m.correct_save());
		await says(notSaved(m.server_unreachable()));

		openSetup(notebook, server);
		isLost = false;
		await fireEvent.click(await pencil());

		expect(numberField().value).toBe('0');
		await says(notSaved(m.correct_unconfirmed()));
		await choose(m.sheet_retry());
		await vi.waitFor(noSheet);
		await showsFirst(0);
		expect(settingsOf(notebook)).toEqual([0, 'The Salt Road']);
		await settled();
		expect(keptKeys()).toEqual([]);
	});
});
