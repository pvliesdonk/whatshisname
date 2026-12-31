// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Bring back, on the page of an archived campaign: where it stands, what the page offers after it,
// what becomes of what was typed, and what it says of a try that failed. Why one can fail is in
// src/lib/archive-campaign.test.ts; where focus and the caret are in a browser, client/e2e/page.spec.ts.

import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	leaveForLowTide,
	losingFirstAnswer,
	saltRoad,
	serving,
	servingBoth,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { mediaQueries } from '../../../../tests/support/media.ts';
import { leaveFor } from '../../../../tests/support/navigation.ts';
import {
	keptKeys,
	loadAt,
	notSaved,
	openAt,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import { tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	alert,
	field,
	journal,
	open,
	press,
	setUpWriting,
	tearDownWriting,
	type,
	write
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** Bring back in each of its places, also in the one behind the panel. */
const buttons = () =>
	screen.queryAllByRole('button', { name: m.campaign_bring_back(), hidden: true });
const panel = () => screen.getByRole('article');
/** Waits until the inn's journal shows its last entry. */
const showsJournal = async () =>
	within(await screen.findByRole('article')).findByText('Open again.');
/** Chooses Bring back in the open panel, once it is there. */
const bringBackInPanel = async () =>
	fireEvent.click(await within(panel()).findByRole('button', { name: m.campaign_bring_back() }));
/** Chooses the only one in reach, once it is there. */
const bringBack = async () =>
	fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));
/** Waits until the page shows the campaign in use. */
const inUse = () =>
	waitFor(() => {
		expect(screen.queryAllByText(m.campaign_archived())).toEqual([]);
	});
/** How the open panel says that the campaign is in use again. */
const saysInUse = () =>
	within(panel())
		.getByText(m.campaign_brought_back())
		.closest('[aria-live]')
		?.getAttribute('aria-live');
const isArchived = ({ campaigns }: Notebook) => campaigns.some(({ archived }) => archived);

/** An answer in the server's place, or a request that fails before it. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

/** The inn's panel in the archived campaign, of a server that counts what it is asked to bring back; `instead` can answer in its place. */
async function openArchived(instead: Instead = () => undefined, notebook = withJournal()) {
	setArchived(notebook, true);
	const server = serving(notebook);
	const asked: Request[] = [];
	const page = open(notebook, undefined, async (request) => {
		if (request.method === 'PATCH') asked.push(request);
		return (await instead(request)) ?? server(request);
	});
	await showsJournal();
	return { ...page, notebook, asked };
}

describe('Bring back', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the page offer everything again, says so in the panel until the user goes on', async () => {
		const { notebook } = await openArchived();
		expect(buttons()).toHaveLength(2);

		await bringBackInPanel();

		await inUse();
		expect(isArchived(notebook)).toBe(false);
		expect(buttons()).toEqual([]);
		expect(screen.getByRole('button', { name: m.panel_edit() })).toBeTruthy();
		expect((await field()).value).toBe('');
		expect(saysInUse()).toBe('polite');

		leaveFor(undefined);
		await waitFor(() => {
			expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
		});
	});

	it('says no more that the campaign is in use once a read finds it archived again', async () => {
		const { notebook } = await openArchived();
		await bringBackInPanel();
		await inUse();
		setArchived(notebook, true);

		returnToThePage();

		await within(panel()).findByText(m.campaign_archived());
		await waitFor(() => {
			expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
		});
	});

	it('stands on the lists too, where the page says politely that the campaign is in use', async () => {
		await openArchived();
		loadAt();

		await bringBack();

		await inUse();
		const said = screen.getByText(m.campaign_brought_back());
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(screen.getByRole('button', { name: m.add_entity() })).toBeTruthy();
	});

	it('stands in one place on a tablet, which says once that the campaign is in use', async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		await openArchived();
		expect(buttons()).toHaveLength(1);

		await bringBack();

		await inUse();
		expect(screen.getAllByText(m.campaign_brought_back())).toHaveLength(1);
		expect(within(panel()).queryByText(m.campaign_brought_back())).toBeNull();
	});

	it('sends one request for a tap in each of its places, and both show that it is under way', async () => {
		const { promise, resolve } = Promise.withResolvers<undefined>();
		const { asked } = await openArchived(({ method }) =>
			method === 'PATCH' ? promise : undefined
		);

		for (const button of buttons()) await fireEvent.click(button);

		expect(buttons().map((button) => button.getAttribute('aria-disabled'))).toEqual([
			'true',
			'true'
		]);
		expect(within(panel()).getByText(m.sheet_saving())).toBeTruthy();
		await vi.waitFor(() => {
			expect(asked).toHaveLength(1);
		});
		resolve(undefined);
		await inUse();
		expect(asked).toHaveLength(1);
	});

	it('gives its focus to the panel, or to the lists', async () => {
		const { notebook } = await openArchived();
		within(panel()).getByRole('button', { name: m.campaign_bring_back() }).focus();
		await bringBackInPanel();
		await waitFor(() => {
			expect(document.activeElement).toBe(panel());
		});

		setArchived(notebook, true);
		loadAt();
		(await screen.findByRole('button', { name: m.campaign_bring_back() })).focus();
		await bringBack();
		await inUse();
		await waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('leaves the campaign in use also when nothing can be read after it, which the page says', async () => {
		let isDone = false;
		await openArchived(({ method, url }) => {
			if (method === 'PATCH') isDone = true;
			return isDone && method === 'GET' && !url.endsWith('/me')
				? new Response(null, { status: 503 })
				: undefined;
		});

		await bringBackInPanel();

		await inUse();
		expect(saysInUse()).toBe('polite');
		expect(screen.getByRole('button', { name: m.panel_edit() })).toBeTruthy();
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();
	});

	it('has the choice between campaigns list it among those in use', async () => {
		const [road, lowTide] = [saltRoad(), saltRoad()];
		leaveForLowTide(lowTide);
		setArchived(road, true);
		vi.stubGlobal('fetch', servingBoth(road, lowTide));
		openAt({ campaign: 'salt-road' });

		await bringBack();
		await inUse();

		await fireEvent.click(await screen.findByRole('button', { name: /The Salt Road/ }));
		const sheet = within(await screen.findByRole('dialog', { name: m.campaigns_heading() }));
		expect(sheet.getAllByRole('link')).toHaveLength(2);
		expect(sheet.queryByRole('heading', { name: m.campaigns_archived() })).toBeNull();
	});
});

describe('Bring back that failed', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('says politely in both its places why, and can be chosen again', async () => {
		let isDown = true;
		await openArchived(({ method }) =>
			isDown && method === 'PATCH' ? new Response(null, { status: 503 }) : undefined
		);

		await bringBackInPanel();

		const why = m.server_error({ status: 503 });
		await waitFor(() => {
			expect(screen.getAllByText(why)).toHaveLength(2);
		});
		for (const said of screen.getAllByText(why))
			expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		isDown = false;
		await bringBackInPanel();
		await inUse();
		expect(screen.queryByText(why)).toBeNull();
	});

	it('says that it was archived again meanwhile, until the user goes on', async () => {
		const { notebook } = await openArchived();
		setArchived(notebook, false);
		setArchived(notebook, true);

		await bringBackInPanel();

		expect(await within(panel()).findByText(m.campaign_archived_again())).toBeTruthy();
		expect(isArchived(notebook)).toBe(true);
		leaveFor(undefined);
		await waitFor(() => {
			expect(screen.queryByText(m.campaign_archived_again())).toBeNull();
		});
	});

	it('shows the page of someone in no campaign to a user who was put out', async () => {
		const { notebook } = await openArchived();
		notebook.campaigns = [];

		await bringBackInPanel();

		expect(await screen.findByText(m.in_no_campaign())).toBeTruthy();
		expect(buttons()).toEqual([]);
	});
});

describe('what was typed before the campaign is brought back', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it.each([
		['refused', serving],
		['added, though its answer was lost,', losingFirstAnswer]
	])(
		'is there in a page loaded again, and is added once, after a save that was %s',
		async (_, server) => {
			const notebook = withJournal();
			const isLost = server === losingFirstAnswer;
			open(notebook, undefined, server(notebook));
			await field();
			// Someone else archives it while the user types: before the text arrives, or just after it.
			if (!isLost) setArchived(notebook, true);
			await write('Dark by nine.');
			if (isLost) {
				await waitFor(() => {
					expect(alert()).toContain(m.server_unreachable());
				});
				setArchived(notebook, true);
				await press(m.sheet_retry());
			}
			await waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_archived()));
			});
			loadAt('inn');
			await showsJournal();
			expect(screen.queryByRole('textbox')).toBeNull();

			await bringBackInPanel();

			await inUse();
			expect((await field()).value).toBe('Dark by nine.');
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(keptKeys()).toEqual([]);
			});
			expect(await journal().findAllByText('Dark by nine.')).toHaveLength(1);
		}
	);

	it('stays in a bar that stayed open on a tablet, in the same field', async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const notebook = withJournal();
		open(notebook);
		await type('Dark by nine.');
		const typed = await field();
		setArchived(notebook, true);
		returnToThePage();
		await screen.findByText(m.campaign_archived());

		await bringBack();

		await inUse();
		expect(typed.isConnected).toBe(true);
		expect(typed.value).toBe('Dark by nine.');
		await press(m.bar_send());
		expect(await journal().findByText('Dark by nine.')).toBeTruthy();
	});

	it('is in the sheet of ＋ again, which does not open by itself', async () => {
		const notebook = withJournal();
		open(notebook);
		await screen.findByRole('article');
		loadAt();
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		setArchived(notebook, true);
		loadAt();

		await bringBack();

		await inUse();
		expect(screen.queryByRole('dialog')).toBeNull();
		await tapPlus();
		expect(title()).toHaveProperty('value', 'The Old Mill');
	});
});
