// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page of a user whose campaigns are all archived: that none opens by itself, what stands there
// instead, and how it comes and goes. The way to one of them by its link, and Back, in a browser:
// client/e2e/page.spec.ts.

import { fireEvent, screen, waitFor, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { KeptTyped } from '#lib/kept-typed.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	saltRoad,
	serving,
	setArchived,
	withLowTide,
	type Notebook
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
	failingAtWill,
	keptKeys,
	openAt,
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

/** That none is in use, with the list, once it is there. */
const told = () => screen.findByRole('region', { name: m.none_in_use() });
const isTold = () => screen.queryByRole('region', { name: m.none_in_use() }) !== null;
const bar = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });

/** A notebook whose campaigns are all archived: the Salt Road unless told otherwise. */
function archived(notebook = saltRoad()): Notebook {
	setArchived(notebook, true);
	return notebook;
}

/** The page at an address, for a user with this notebook, and a way to follow a link from there, or the browser's Back. */
function openFor(notebook: Notebook, params: Place['params'] = {}) {
	vi.stubGlobal('fetch', serving(notebook));
	const { rerender } = renderWith(answered, undefined, params);
	return async (to: Place['params']) => {
		leaveForAddress(to);
		await rerender({ params: to });
	};
}

describe('a user whose campaigns are all archived', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it.each([
		['one', saltRoad],
		['more than one', withLowTide]
	])('reads that over the list of them, also of %s, and none opens', async (_, make) => {
		const notebook = archived(make());
		const reads = countingReads(notebook);
		openAt({});

		const rows = within(await told()).getAllByRole('link');

		expect(rows).toHaveLength(notebook.campaigns.length);
		expect(await bar(m.app_title())).toBeTruthy();
		expect(within(screen.getByRole('banner')).getAllByRole('button')).toHaveLength(1);
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
		expect(screen.queryByText(m.campaign_archived())).toBeNull();
		expect(screen.queryByText(m.address_not_there())).toBeNull();
		expect(document.title.trim()).toBe(m.app_title());
		expect(navigation.goto).not.toHaveBeenCalled();
		expect(reads()).toBe(1);
	});

	it.each<[string, Place['params']]>([
		['a campaign that is not theirs, or an entity', { campaign: 'inn' }],
		['an entity in such a campaign', { campaign: 'gone', entity: 'inn' }]
	])('reads it at the address of %s, which leads nowhere', async (_, params) => {
		openFor(archived(), params);

		expect(await told()).toBeTruthy();
		expect(screen.getByText(m.address_not_there())).toBeTruthy();
	});

	it('goes to one by its address, and back to the list, with focus on what shows', async () => {
		const stepTo = openFor(archived());
		within(await told())
			.getByRole('link', { name: 'The Salt Road' })
			.focus();

		await stepTo(inSaltRoad());

		expect(isTold()).toBe(false);
		await bar('The Salt Road');
		expect(screen.getByText(m.campaign_archived())).toBeTruthy();
		expect(document.activeElement).toBe(screen.getByRole('main'));

		await stepTo({});

		expect(screen.queryByText(m.campaign_archived())).toBeNull();
		expect(await told()).toBeTruthy();
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});

	it('gets the campaign that a read finds in use again, which takes its address', async () => {
		const notebook = archived(withLowTide());
		openFor(notebook);
		within(await told())
			.getByRole('link', { name: 'Low Tide' })
			.focus();
		notebook.campaigns = notebook.campaigns.map((each) => ({
			...each,
			archived: each.id !== 'salt-road'
		}));

		returnToThePage();

		await bar(/The Salt Road/);
		expect(isTold()).toBe(false);
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road', {
			replace: true,
			reset: false
		});
		await waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('keeps focus on a row that stays, and gives that of one that goes to the page', async () => {
		const notebook = archived(withLowTide());
		openFor(notebook);
		const road = within(await told()).getByRole('link', { name: 'The Salt Road' });
		road.focus();
		const [first, second] = notebook.campaigns;
		if (!first || !second) throw new Error('there are no two campaigns');
		notebook.campaigns = [first];

		returnToThePage();
		await waitFor(() => {
			expect(screen.queryByRole('link', { name: 'Low Tide' })).toBeNull();
		});
		expect(document.activeElement).toBe(road);
		notebook.campaigns = [second];

		returnToThePage();
		await screen.findByRole('link', { name: 'Low Tide' });
		await waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('reads that they are part of none once they are put out of all', async () => {
		const notebook = archived();
		openFor(notebook);
		await told();
		notebook.campaigns = [];

		returnToThePage();

		expect(await screen.findByRole('region', { name: m.in_no_campaign() })).toBeTruthy();
		expect(isTold()).toBe(false);
	});

	it('goes on reading it when a later read fails, under why, and tries again', async () => {
		const server = failingAtWill(archived());
		openAt({});
		await told();
		server.down = true;

		returnToThePage();

		const alert = await screen.findByRole('alert');
		expect(alert.textContent).toContain(m.campaign_not_read());
		expect(isTold()).toBe(true);
		server.down = false;
		await press(m.campaign_try_again());
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		await waitFor(() => {
			expect(screen.queryByText(m.campaign_reading())).toBeNull();
		});
		expect(isTold()).toBe(true);
	});

	it('goes on reading it when the login ends by itself, and not after logging out', async () => {
		openFor(archived());
		await told();

		login.ended = true;
		flushSync();
		expect(isTold()).toBe(true);

		login.loggedOut = true;
		flushSync();
		expect(isTold()).toBe(false);
	});
});

describe('the last campaign in use, archived while it is open', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('stays open where the address names it', async () => {
		const notebook = withJournal();
		openFor(notebook, inSaltRoad());
		await bar('The Salt Road');
		setArchived(notebook, true);

		returnToThePage();

		expect(await screen.findByText(m.campaign_archived())).toBeTruthy();
		expect(isTold()).toBe(false);
	});

	it('gives way to the list where the address names none, and the open sheet goes with its text kept', async () => {
		const notebook = withJournal();
		const stepTo = openFor(notebook, { campaign: 'gone' });
		await bar('The Salt Road');
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		setArchived(notebook, true);

		returnToThePage();

		await told();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.body.textContent).not.toContain('The Old Mill');
		expect(document.activeElement).toBe(screen.getByRole('main'));
		expect(keptKeys()).toHaveLength(1);
		// Its row leads to it, though it was open a moment ago.
		await stepTo(inSaltRoad());
		expect(await screen.findByText(m.campaign_archived())).toBeTruthy();
		await press(m.campaign_bring_back());
		await tapPlus();
		expect(title()).toHaveProperty('value', 'The Old Mill');
	});
});

describe('what is kept on the phone while all are archived', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('shows nowhere, also not after a reload, and is back once its campaign is', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		openAt(inSaltRoad('inn'));
		await type('Dark by nine.');
		setArchived(notebook, true);

		openAt({});

		await told();
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(document.body.textContent).not.toContain('Dark by nine.');
		setArchived(notebook, false);
		returnToThePage();
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('shows over the list when it names no campaign and none has it, to throw away', async () => {
		const typed = { user: 'user-zoe', entity: 'harbour', title: 'The Harbour' };
		new KeptTyped(() => localStorage).texts.of(typed).text = 'Dark by nine.';
		openFor(archived());

		const text = await screen.findByRole('textbox', {
			name: m.text_unplaced({ title: 'The Harbour' })
		});

		expect(text).toHaveProperty('value', 'Dark by nine.');
		expect(isTold()).toBe(true);
		await press(m.text_throw_away());
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(keptKeys()).toEqual([]);
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});
});
