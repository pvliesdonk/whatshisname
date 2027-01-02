// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the page opens at each address, which address it gives itself, and what becomes of it once
// the address leads to another campaign. The router's part, a reload, and Back and Forward:
// client/e2e/page.spec.ts.

import { cleanup, fireEvent, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	leaveForLowTide,
	saltRoad,
	serving,
	servingBoth,
	withLowTide
} from '../../../../tests/support/campaign.ts';
import {
	inSaltRoad,
	leaveForAddress,
	navigation,
	type Place
} from '../../../../tests/support/navigation.ts';
import {
	answered,
	countingReads,
	openAt,
	renderAt,
	renderWith,
	returnToThePage,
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

const inPlace = { replace: true, reset: false };
const ferryman = () => screen.findByRole('link', { name: 'Find the ferryman' });
const lighthouse = () => screen.findByRole('link', { name: 'The dark lighthouse' });

/**
 * The Salt Road's page for a user who is part of Low Tide too, and what it asks of the server.
 * What is in `refused` fails, and what is in Low Tide waits for `until`.
 */
function openSaltRoad(entity?: string, until?: Promise<undefined>) {
	const lowTide = saltRoad();
	leaveForLowTide(lowTide);
	const asked: string[] = [];
	const refused = new Set<string>();
	const server = servingBoth(withJournal(), lowTide, (path) => {
		asked.push(path);
		return refused.has(path) ? new Response(null, { status: 503 }) : undefined;
	});
	vi.stubGlobal('fetch', async (request: Request) => {
		const answer = await server(request);
		if (request.url.includes('/low-tide/')) await until;
		return answer;
	});
	const { rerender } = renderWith(answered, undefined, inSaltRoad(entity));
	/** Follows a link to an address, or the browser's Back. */
	const stepTo = async (params: Place['params']) => {
		leaveForAddress(params);
		await rerender({ params });
	};
	return { asked, refused, stepTo };
}

describe("the page's address", { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUpWriting();
		vi.stubGlobal('fetch', serving(withJournal()));
	});
	afterEach(tearDownWriting);

	it("becomes the open campaign's on the front page, in its place in the history, by one read", async () => {
		const reads = countingReads(withLowTide({ archived: true }));

		openAt({});

		await ferryman();
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road', inPlace);
		expect(reads()).toBe(1);
	});

	it('is that of the campaign that was open last on the front page, also in a page loaded again', async () => {
		vi.stubGlobal('fetch', serving(withLowTide()));
		openAt(inSaltRoad('inn'));
		await screen.findByRole('article', { name: 'The Bitter Cup' });

		openAt({});

		await ferryman();
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road', inPlace);
	});

	it('may change while the campaign is read for the first time, by that one read', async () => {
		const held = Promise.withResolvers<undefined>();
		let reads = 0;
		const server = serving(withLowTide(), (path) => {
			if (path === '/api/campaigns') reads += 1;
			return undefined;
		});
		vi.stubGlobal('fetch', async (request: Request) => {
			await held.promise;
			return server(request);
		});
		const page = openAt({});

		leaveForAddress({ campaign: 'low-tide' }, 'goto');
		await page.rerender({ params: { campaign: 'low-tide' } });
		held.resolve(undefined);

		expect(await screen.findByRole('heading', { level: 1, name: 'Low Tide' })).toBeTruthy();
		expect(reads).toBe(1);
	});

	it('opens the entity of the form of before, and becomes the one with its campaign', async () => {
		openAt({ campaign: 'inn' });

		expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/inn', inPlace);
	});

	it("is the campaign's before the page goes on to the text that was typed last", async () => {
		renderAt('inn');
		await type('Dark by nine.');

		openAt({});

		expect((await field()).value).toBe('Dark by nine.');
		expect(navigation.goto.mock.calls).toEqual([['#/salt-road', inPlace], ['#/salt-road/inn']]);
	});

	it('stays, with the lists on the page, when the router refuses the new one', async () => {
		navigation.goto.mockRejectedValue(new Error('no such page'));

		renderWith(answered, undefined, {});

		expect(await ferryman()).toBeTruthy();
	});

	it.each([
		['no campaign or entity', { campaign: 'nobody' }],
		['a campaign the user is not part of', { campaign: 'low-tide' }],
		['an entity in such a campaign', { campaign: 'low-tide', entity: 'lighthouse' }],
		['an entity of this campaign in such a one', { campaign: 'low-tide', entity: 'inn' }]
	])('that names %s says so over the lists, in the same words, and stays', async (_, params) => {
		openAt(params);

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		expect(await ferryman()).toBeTruthy();
		expect(screen.queryByRole('article')).toBeNull();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it('that names a campaign the user is not part of opens no sheet or text by itself', async () => {
		renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		cleanup();

		openAt({ campaign: 'low-tide', entity: 'inn' });

		await screen.findByText(m.address_not_there());
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('becomes the one with its campaign once a later read finds the entity, and leaves an open sheet open', async () => {
		const notebook = saltRoad();
		const reads = countingReads(notebook);
		openAt({ campaign: 'lamp' });
		await screen.findByText(m.address_not_there());
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		const lamp = { list_id: 'places', title: 'The Lamp', summary: '', latest_session_number: null };
		notebook.entities = [{ ...lamp, id: 'lamp' }, ...notebook.entities];

		returnToThePage();

		await vi.waitFor(() => {
			expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/lamp', inPlace);
		});
		await screen.findByRole('article', { name: 'The Lamp', hidden: true });
		expect(title()).toHaveProperty('value', 'The Old Mill');
		expect(reads()).toBe(2);
	});

	it('says that it leads nowhere once the user was put out of the campaign it names, over the one that opens', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		await ferryman();
		leaveForLowTide(notebook);

		returnToThePage();

		await lighthouse();
		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
	});
});

describe("a step to another campaign's address", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('takes the first off the page at once, says that it reads, and reads nothing of the first', async () => {
		const held = Promise.withResolvers<undefined>();
		const { asked, stepTo } = openSaltRoad('inn', held.promise);
		await type('Dark by nine.');
		asked.length = 0;

		await stepTo({ campaign: 'low-tide', entity: 'lighthouse' });

		expect(screen.queryByRole('article')).toBeNull();
		expect(screen.queryByRole('heading', { name: 'The Salt Road' })).toBeNull();
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(document.activeElement).toBe(screen.getByRole('main'));
		held.resolve(undefined);
		const panel = await screen.findByRole('article', { name: 'The dark lighthouse' });
		expect(document.activeElement).toBe(panel);
		expect((await field()).value).toBe('');
		expect(asked.filter((path) => path.includes('salt-road'))).toEqual([]);
		expect(asked.filter((path) => path === '/api/campaigns')).toHaveLength(1);
	});

	it('and back finds what was typed in the first, and opens no sheet by itself', async () => {
		const { stepTo } = openSaltRoad('inn');
		await type('Dark by nine.');
		await press(m.panel_edit());
		await screen.findByRole('dialog', { name: m.panel_edit() });

		await stepTo({ campaign: 'low-tide' });
		await lighthouse();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.body.textContent).not.toContain('Dark by nine.');

		await stepTo(inSaltRoad('inn'));

		expect((await field()).value).toBe('Dark by nine.');
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('says why when that campaign cannot be read, and tries again', async () => {
		const { refused, stepTo } = openSaltRoad();
		await ferryman();
		refused.add('/api/campaigns/low-tide/entities');

		await stepTo({ campaign: 'low-tide' });

		const alert = await screen.findByRole('alert');
		expect(alert.textContent).toContain(m.campaign_not_read());
		expect(screen.queryByRole('link', { name: 'Find the ferryman' })).toBeNull();
		refused.clear();
		await press(m.campaign_try_again());
		expect(await lighthouse()).toBeTruthy();
	});

	it('reads nothing once the login has ended', async () => {
		const { asked, stepTo } = openSaltRoad();
		await ferryman();
		login.ended = true;
		flushSync();
		asked.length = 0;

		await stepTo({ campaign: 'low-tide' });

		expect(asked).toEqual([]);
		expect(screen.queryByRole('link', { name: 'Find the ferryman' })).toBeNull();
	});

	it('is none from the open campaign to the front page, also while another is newer', async () => {
		const { asked, stepTo } = openSaltRoad();
		const row = await ferryman();
		asked.length = 0;

		await stepTo({});

		expect(screen.getByRole('link', { name: 'Find the ferryman' })).toBe(row);
		expect(asked).toEqual([]);
	});

	it('opens a campaign that the user was added to since the page read their list', async () => {
		const notebook = saltRoad();
		const { campaigns } = withLowTide();
		vi.stubGlobal('fetch', serving(notebook));
		const { rerender } = renderWith(answered);
		await ferryman();
		notebook.campaigns = campaigns;

		leaveForAddress({ campaign: 'low-tide' });
		await rerender({ params: { campaign: 'low-tide' } });

		expect(await screen.findByRole('heading', { level: 1, name: 'Low Tide' })).toBeTruthy();
		expect(screen.queryByText(m.address_not_there())).toBeNull();
	});
});
