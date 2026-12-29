// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Not for a component: without jsdom these tests get Svelte's server build, in which a sheet that
// was opened is closed again at the next read.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	addSession,
	afterTwoSessions,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { notAMember } from '../../tests/support/problems.ts';
import { createApi } from './api/client.ts';
import { CampaignReader } from './campaign.svelte.ts';
import { CampaignSessions } from './campaign-sessions.svelte.ts';
import { m } from './paraglide/messages.js';
import { SessionSheetState } from './session-sheet.svelte.ts';
import { SessionStart } from './session-start.svelte.ts';

const down = () => new Response(null, { status: 503 });

/**
 * The state of the sheet over a campaign that was read from a server that holds
 * `notebook`, and what it asked of its page. `refuse` answers a start instead.
 */
async function sheetOver(notebook: Notebook, refuse: () => Response | undefined = () => undefined) {
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: serving(notebook, (_, { method }) => (method === 'POST' ? refuse() : undefined))
	});
	const reader = new CampaignReader(api);
	// jsdom's own in-memory sessionStorage; the page gives localStorage.
	const sessions = new CampaignSessions(
		reader,
		() => ({ shows: true, loginEnded: false }),
		() => sessionStorage
	);
	const page = { read: vi.fn(), close: vi.fn() };
	const sheet = new SessionSheetState(sessions, api, page);
	await reader.read();
	return { sheet, page, reader, sessions };
}

/** The sheet over two sessions, open on the question whether to start the third, and that start. */
async function askingForThird(refuse?: () => Response | undefined) {
	const notebook = afterTwoSessions();
	const over = await sheetOver(notebook, refuse);
	const start = new SessionStart('second', 3);
	over.sheet.open();
	over.sheet.start = start;
	return { ...over, notebook, start };
}

describe("what the bar's session button leads to", { tags: ['small'] }, () => {
	const T0 = new Date(2026, 11, 30, 20, 0);
	beforeEach(() => {
		vi.useFakeTimers({ now: T0, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('is the latest session, or the first one to who can start it', async () => {
		const withoutMember = { ...saltRoad(), members: [] };

		expect((await sheetOver(afterTwoSessions())).sheet.inBar).toEqual({ number: 2 });
		expect((await sheetOver(saltRoad())).sheet.inBar).toEqual({ number: 1, toStart: true });
		expect((await sheetOver(withoutMember)).sheet.inBar).toBeUndefined();
	});

	it('is a sheet that opens by the clock as it is then, without a start', async () => {
		const { sheet, sessions } = await sheetOver(afterTwoSessions());
		const later = new Date(2026, 11, 31, 20, 0);
		vi.setSystemTime(later);

		sheet.open();

		expect(sheet.isOpen).toBe(true);
		expect(sessions.now).toEqual(later);
		expect(sheet.start).toBeUndefined();
	});

	it('is the question about the first session at once while there is none', async () => {
		const { sheet } = await sheetOver(saltRoad());

		sheet.open();

		expect(sheet.start?.number).toBe(1);
	});

	it('comes back closed and without a start once the bar had no button', async () => {
		const notebook = saltRoad();
		const { members } = notebook;
		const { sheet, reader } = await sheetOver(notebook);
		sheet.open();
		notebook.members = [];
		await reader.read();
		expect([sheet.inBar, sheet.isOpen, sheet.start]).toEqual([undefined, false, undefined]);
		notebook.members = members;

		await reader.read();

		expect(sheet.inBar).toBeDefined();
		expect([sheet.isOpen, sheet.start]).toEqual([false, undefined]);
	});

	it('stays open with its start when a read brings a later session', async () => {
		const { sheet, reader, notebook, start } = await askingForThird();
		addSession(notebook, '2026-12-29');

		await reader.read();

		expect(sheet.inBar).toEqual({ number: 3 });
		expect(sheet.isOpen).toBe(true);
		expect(sheet.start).toBe(start);
	});

	it('closes once the session was started, which it names, and has the campaign read', async () => {
		const { sheet, page, start } = await askingForThird();

		await sheet.send(start, 'salt-road');

		expect(sheet.inBar).toEqual({ number: 3 });
		expect(sheet.start).toBeUndefined();
		expect(page.close).toHaveBeenCalledOnce();
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('stays open on a session that was there already, and has the campaign read', async () => {
		const { sheet, page, notebook, start } = await askingForThird();
		addSession(notebook, '2026-12-29');

		await sheet.send(start, 'salt-road');

		expect(sheet.start).toBe(start);
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('does not close for the answer to a start that is no longer the one it shows', async () => {
		const { sheet, page, start } = await askingForThird();
		const other = new SessionStart('second', 3);

		const sending = sheet.send(start, 'salt-road');
		sheet.start = other;
		await sending;

		expect(sheet.start).toBe(other);
		expect(page.close).not.toHaveBeenCalled();
	});

	it('leaves a start that was not sent, and has nothing read', async () => {
		const { sheet, page } = await askingForThird();

		sheet.leaveStart();

		expect(sheet.start).toBeUndefined();
		expect(page.read).not.toHaveBeenCalled();
	});

	it('has the campaign read when a start that failed is left, not before', async () => {
		const { sheet, page, start } = await askingForThird(down);
		await sheet.send(start, 'salt-road');
		expect(page.read).not.toHaveBeenCalled();

		sheet.closed();

		expect([sheet.isOpen, sheet.start]).toEqual([false, undefined]);
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('keeps a start under way when it closes, and gives its number once that failed', async () => {
		const { sheet, start } = await askingForThird(down);
		const sending = sheet.send(start, 'salt-road');

		sheet.closed();

		expect(sheet.start).toBe(start);
		expect(sheet.failedUnseen).toBeUndefined();
		await sending;
		expect(sheet.failedUnseen).toBe(3);
		sheet.open();
		expect(sheet.failedUnseen).toBeUndefined();
	});

	it('opens again on the first start that failed after it closed, not on a new one', async () => {
		const { sheet } = await sheetOver(saltRoad(), down);
		sheet.open();
		const { start } = sheet;
		if (!start) throw new Error('the sheet asks about no start');
		const sending = sheet.send(start, 'salt-road');
		sheet.closed();
		await sending;

		sheet.open();

		expect(sheet.start).toBe(start);
	});

	it('has the campaign read when the user turns out to have no member', async () => {
		const { sheet, page, start } = await askingForThird(notAMember);

		await sheet.send(start, 'salt-road');

		expect(page.read).toHaveBeenCalledOnce();
		expect(sheet.start).toBe(start);
	});

	it('says why a start failed, and nothing when the campaign has moved on', async () => {
		const { sheet, start } = await askingForThird();
		start.problem = { reason: 'not-a-member' };
		expect(sheet.notStarted).toBe(m.not_saved_not_in_roster());

		// The sheet shows the latest session instead.
		start.problem = { reason: 'session-moved-on', latest: null };

		expect(sheet.notStarted).toBeUndefined();
	});
});
