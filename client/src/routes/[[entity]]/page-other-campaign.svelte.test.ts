// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page once another campaign takes the place of the one it shows, as when the user is put
// out of the first while part of a second: what goes, and what they typed stays.

import { fireEvent, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { leaveForLowTide, serving } from '../../../tests/support/campaign.ts';
import {
	answered,
	renderAt,
	renderWith,
	returnToThePage,
	withJournal
} from '../../../tests/support/page.ts';
import { tapPlus, title } from '../../../tests/support/page-adding.ts';
import {
	field,
	press,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

/** Once the page is the other campaign's. */
const lowTide = () => screen.findByRole('heading', { level: 1, name: 'Low Tide' });
const lighthouse = () => screen.findByRole('link', { name: 'The dark lighthouse' });
/** What waits for ＋, by what the page says of it. */
const waitsForPlus = () => screen.findByText(m.entity_not_saved({ title: 'The Old Mill' }));
const focusIsOnMain = () =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});

/**
 * The page of the Salt Road, at its lists or an entity's address, and what it asks of the server,
 * whose answers to a save wait for `until`.
 */
function openSaltRoad(entity?: string, until?: Promise<undefined>) {
	const notebook = withJournal();
	const asked: string[] = [];
	const refused = new Set<string>();
	const server = serving(notebook, (path, { method }) => {
		asked.push(`${method} ${path}`);
		return refused.has(path) ? new Response(null, { status: 503 }) : undefined;
	});
	vi.stubGlobal('fetch', async (request: Request) => {
		const answer = await server(request);
		if (request.method !== 'GET') await until;
		return answer;
	});
	if (entity === undefined) renderWith(answered);
	else renderAt(entity);
	return { notebook, asked, refused };
}

async function typeOldMill(): Promise<void> {
	await tapPlus();
	await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
}

describe('another campaign in the place of the one that shows', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('shows with nothing of the first, by one read of each part, and gets the focus', async () => {
		const { notebook, asked } = openSaltRoad();
		(await screen.findByRole('link', { name: 'Find the ferryman' })).focus();
		leaveForLowTide(notebook);
		asked.length = 0;

		returnToThePage();

		await lowTide();
		await lighthouse();
		expect(screen.queryByText('Find the ferryman')).toBeNull();
		expect(screen.queryByRole('heading', { name: 'The Salt Road' })).toBeNull();
		await focusIsOnMain();
		expect(asked.toSorted()).toEqual([
			'GET /api/campaigns',
			'GET /api/campaigns/low-tide/entities',
			'GET /api/campaigns/low-tide/lists',
			'GET /api/campaigns/low-tide/members',
			'GET /api/campaigns/low-tide/sessions',
			'GET /api/me'
		]);
	});

	it('shows once a text for the first is refused, which is left to read', async () => {
		const { notebook } = openSaltRoad('inn');
		await type('Dark by nine.');
		(await field()).focus();
		leaveForLowTide(notebook);

		await press(m.bar_send());

		await lowTide();
		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.text_left_over({ title: 'The Bitter Cup' })
		});
		expect(left.value).toBe('Dark by nine.');
		expect(screen.queryByRole('article')).toBeNull();
		await focusIsOnMain();
	});

	it('takes the open sheet of ＋ away, and ＋ brings back what was typed in it', async () => {
		const { notebook } = openSaltRoad();
		await typeOldMill();
		title().focus();
		leaveForLowTide(notebook);

		await press(m.sheet_add());

		await lowTide();
		await waitsForPlus();
		expect(screen.queryByRole('dialog')).toBeNull();
		await focusIsOnMain();
		await tapPlus();
		expect(title()).toHaveProperty('value', 'The Old Mill');
	});

	it.each([
		['corrects an entity', m.panel_edit(), m.panel_edit()],
		['shows the session', m.session_name({ number: 2 }), m.session_name({ number: 2 })]
	])('takes the open sheet that %s away', async (_, button, sheet) => {
		const { notebook } = openSaltRoad('inn');
		await field();
		await press(button);
		await screen.findByRole('dialog', { name: sheet });
		leaveForLowTide(notebook);

		returnToThePage();

		await lowTide();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('opens no sheet by itself for what was typed before, also after a while in none', async () => {
		const { notebook } = openSaltRoad();
		await typeOldMill();
		await press(m.sheet_add());
		notebook.campaigns = [];
		returnToThePage();
		await screen.findByRole('region', { name: m.in_no_campaign() });
		leaveForLowTide(notebook);

		returnToThePage();

		await lowTide();
		await waitsForPlus();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('waits until it was read: until then the first shows, under a line that says so', async () => {
		const { notebook, refused } = openSaltRoad();
		const row = await screen.findByRole('link', { name: 'Find the ferryman' });
		leaveForLowTide(notebook);
		refused.add('/api/campaigns/low-tide/entities');

		returnToThePage();

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(screen.getByRole('link', { name: 'Find the ferryman' })).toBe(row);
		expect(screen.queryByText('Low Tide')).toBeNull();
		refused.clear();
		await press(m.campaign_try_again());
		await lighthouse();
		expect(screen.queryByText(m.campaign_behind(), { exact: false })).toBeNull();
	});

	it.each([
		[
			'a text',
			async () => {
				await type('Dark by nine.');
				await press(m.bar_send());
			}
		],
		[
			'a new entity',
			async () => {
				await typeOldMill();
				await press(m.sheet_add());
			}
		],
		[
			'a correction',
			async () => {
				await press(m.panel_edit());
				await fireEvent.input(title(), { target: { value: 'The Sweet Cup' } });
				await press(m.correct_save());
			}
		],
		[
			'a move',
			async () => {
				// The menu, a popover, which jsdom does not show.
				await fireEvent.click(screen.getByRole('button', { name: m.move_heading(), hidden: true }));
				await fireEvent.click(await screen.findByRole('button', { name: 'Quests' }));
			}
		],
		[
			'a start of a session',
			async () => {
				await press(m.session_name({ number: 2 }));
				await press(m.session_start({ number: 3 }));
				await press(m.session_start({ number: 3 }));
			}
		]
	])('says and reads nothing for %s that arrives in the first after that', async (_, save) => {
		const held = Promise.withResolvers<undefined>();
		const { notebook, asked } = openSaltRoad('inn', held.promise);
		await field();
		await save();
		await vi.waitFor(() => {
			expect(asked.some((each) => !each.startsWith('GET'))).toBe(true);
		});
		leaveForLowTide(notebook);
		returnToThePage();
		await lighthouse();
		const main = screen.getByRole('main').textContent;
		asked.length = 0;

		held.resolve(undefined);

		// What was typed is let go of once it is saved; then everything runs that waits for its turn.
		await vi.waitFor(() => {
			expect(localStorage.length).toBe(0);
		});
		await new Promise((resolve) => setTimeout(resolve));
		expect(asked).toEqual([]);
		expect(screen.getByRole('main').textContent).toBe(main);
		expect(screen.queryByRole('textbox')).toBeNull();
	});
});
