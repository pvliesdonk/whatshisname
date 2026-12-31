// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page once another campaign takes the place of the one it shows, as when the user is put
// out of the first while part of a second: what goes, and what they typed waits for the first.

import { fireEvent, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptTexts } from '#lib/kept-texts.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { addSession, leaveForLowTide, serving } from '../../../../tests/support/campaign.ts';
import {
	answered,
	keptKeys,
	renderAt,
	renderWith,
	returnToThePage,
	settled,
	withJournal
} from '../../../../tests/support/page.ts';
import { tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	field,
	press,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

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

	it('takes no focus when nothing had it', async () => {
		const { notebook } = openSaltRoad();
		await screen.findByRole('link', { name: 'Find the ferryman' });
		expect(document.activeElement).toBe(document.body);
		leaveForLowTide(notebook);

		returnToThePage();

		await lighthouse();
		await settled();
		expect(document.activeElement).toBe(document.body);
	});

	it('shows once a text for the first is refused, which waits for the first', async () => {
		const { notebook } = openSaltRoad('inn');
		await type('Dark by nine.');
		(await field()).focus();
		const saltRoad = { ...notebook };
		leaveForLowTide(notebook);

		await press(m.bar_send());

		await lowTide();
		await lighthouse();
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(screen.queryByText('The Bitter Cup', { exact: false })).toBeNull();
		await focusIsOnMain();
		Object.assign(notebook, saltRoad);
		returnToThePage();
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('takes the open sheet of ＋ away, and ＋ is empty there and brings it back in the first', async () => {
		const { notebook } = openSaltRoad();
		await typeOldMill();
		title().focus();
		const saltRoad = { ...notebook };
		leaveForLowTide(notebook);

		await press(m.sheet_add());

		await lowTide();
		expect(screen.queryByRole('dialog')).toBeNull();
		await focusIsOnMain();
		expect(document.body.textContent).not.toContain('The Old Mill');
		await tapPlus();
		expect(title()).toHaveProperty('value', '');
		await fireEvent.input(title(), { target: { value: 'The Wreck' } });
		Object.assign(notebook, saltRoad);
		returnToThePage();
		await waitsForPlus();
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

	it('opens no sheet by itself for what was typed before, also back in the first after a while in none', async () => {
		const { notebook } = openSaltRoad();
		const saltRoad = { ...notebook };
		await typeOldMill();
		await press(m.sheet_add());
		notebook.campaigns = [];
		returnToThePage();
		await screen.findByRole('region', { name: m.in_no_campaign() });
		leaveForLowTide(notebook);
		returnToThePage();
		await lowTide();
		expect(screen.queryByRole('dialog')).toBeNull();
		Object.assign(notebook, saltRoad);

		returnToThePage();

		await waitsForPlus();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('gets what was typed before texts named their campaign, by a read of what it has', async () => {
		const { notebook, asked } = openSaltRoad();
		await screen.findByRole('link', { name: 'Find the ferryman' });
		const { campaigns } = notebook;
		const place = { user: notebook.user.id, entity: 'lighthouse', title: 'The lighthouse' };
		new KeptTexts(() => localStorage).of(place).text = 'Dark by nine.';
		leaveForLowTide(notebook);
		notebook.campaigns = [...campaigns, ...notebook.campaigns];
		const [lists, entities] = [notebook.lists, notebook.entities];
		Object.assign(notebook, { lists: [], entities: [] });
		const parts = ['lists', 'entities'].map((part) => `GET /api/campaigns/low-tide/${part}`);
		asked.length = 0;

		returnToThePage();

		await vi.waitFor(() => {
			expect(asked).toEqual(expect.arrayContaining(parts));
		});
		// Of which this server says that neither has it, so it is left over.
		const name = m.text_unplaced({ title: 'The lighthouse' });
		expect(await screen.findByRole('textbox', { name })).toHaveProperty('value', 'Dark by nine.');
		Object.assign(notebook, { lists, entities, campaigns: notebook.campaigns.slice(1) });
		returnToThePage();
		await lowTide();
		await screen.findByText(m.text_not_saved({ title: 'The dark lighthouse' }));
		expect(screen.queryByRole('textbox')).toBeNull();
	});

	it('asks for itself which session a new entry goes into, and leaves the answer of the first', async () => {
		vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
		const { notebook } = openSaltRoad('inn');
		await field();
		await press(m.session_start({ number: 3 }));
		const saltRoad = { ...notebook };
		leaveForLowTide(notebook);
		addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
		returnToThePage();
		await lowTide();
		await tapPlus();

		await press(m.session_add({ number: 1 }));

		expect(screen.getByText(m.sheet_session({ number: 1 }))).toBeTruthy();
		Object.assign(notebook, saltRoad);
		returnToThePage();
		expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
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
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		expect(asked).toEqual([]);
		expect(screen.getByRole('main').textContent).toBe(main);
		expect(screen.queryByRole('textbox')).toBeNull();
	});
});
