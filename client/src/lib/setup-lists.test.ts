// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup asks of the lists' two sheets together, without the screen. What each sheet
// does is in add-list.test.ts and correct-list.test.ts, and both on the screen in adding-list and
// correcting-list.svelte.test.ts in src/routes/[[campaign]]/setup/.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { SetupListsState } from './setup-lists.svelte.ts';

/**
 * The sheets of the lists over the Salt Road's setup, on a server that answers no change until
 * `release`, while the campaign is being archived or not.
 */
async function setupLists({ isArchiving = false } = {}) {
	const held = Promise.withResolvers<undefined>();
	const notebook = saltRoad();
	const server = serving(notebook);
	const { api, kept, lastDone, page, readAgain } = await rosterPage(
		async (request) => {
			if (request.method !== 'GET') await held.promise;
			return server(request);
		},
		() => sessionStorage
	);
	const archiving = { saving: isArchiving, forget: vi.fn<() => void>() };
	const lists = new SetupListsState(api, kept, lastDone, archiving, (opened) => ({
		get content() {
			return page.content;
		},
		read: page.read,
		close: () => opened()?.close()
	}));
	const [quests] = page.content.lists.data;
	if (!quests) throw new Error('the Salt Road has a list in use');
	const open = {
		'adds a list': () => {
			lists.add();
		},
		'corrects a list': () => {
			lists.correct(quests);
		}
	};
	const release = () => {
		held.resolve(undefined);
	};
	return { archiving, lists, notebook, open, readAgain, release };
}

const sheets = ['adds a list', 'corrects a list'] as const;

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheets of the lists on the setup', { tags: ['small'] }, () => {
	it.each(sheets)(
		'count as one that is open once the one that %s is, and end what was said of archiving',
		async (sheet) => {
			const { archiving, lists, open } = await setupLists();
			expect(lists.isTyping).toBe(false);

			open[sheet]();

			expect(lists.isTyping).toBe(true);
			expect(archiving.forget).toHaveBeenCalledOnce();
		}
	);

	it.each(sheets)(
		'leave the one that %s closed while the campaign is being archived',
		async (sheet) => {
			const { archiving, lists, open } = await setupLists({ isArchiving: true });

			open[sheet]();

			expect([lists.waits, lists.isTyping]).toEqual([true, false]);
			expect(archiving.forget).not.toHaveBeenCalled();
		}
	);

	it('both go once a read finds the campaign archived, and say so', async () => {
		const { lists, notebook, open, readAgain } = await setupLists();
		for (const sheet of sheets) open[sheet]();
		expect(lists.look()).toBe(false);
		setArchived(notebook, true);
		await readAgain();

		expect(lists.look()).toBe(true);

		expect([lists.adding.inSheet, lists.correcting.inSheet]).toEqual([undefined, undefined]);
	});

	// A phone's Back closes a sheet during its save, and the user can open the other before it ends.
	it('leave the one that corrects a list open when a save of the other ends', async () => {
		const { lists, open, release } = await setupLists();
		open['adds a list']();
		if (lists.adding.inSheet) lists.adding.inSheet.name = 'Ships';
		const saving = lists.adding.save();
		lists.adding.closed();
		open['corrects a list']();
		const close = vi.fn<() => void>();
		lists.correctSheet = { close, takeFocus: () => undefined };
		expect(lists.saving).toBe(true);

		release();
		await saving;

		expect(lists.saving).toBe(false);
		expect(close).not.toHaveBeenCalled();
	});
});
