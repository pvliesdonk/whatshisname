// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup asks of the lists' two sheets, of moving a list, of archiving one and of
// bringing one back together, without the screen: what waits for what. What each does by itself is
// in add-list.test.ts, correct-list.test.ts, move-list.test.ts and archive-list.test.ts, and all on
// the screen in adding-list, correcting-list, moving-list, archiving-list and
// bringing-list-back.svelte.test.ts in src/routes/[[campaign]]/setup/.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { ArchiveList } from './archive-list.svelte.ts';
import { MoveList } from './move-list.svelte.ts';
import { SetupListsState } from './setup-lists.svelte.ts';
import { LONGEST_PAUSE } from './view/double-tap.ts';

/**
 * The sheets of the lists over the Salt Road's setup, on a server that answers no change until
 * `release`, and then refuses it when `fails`, while the campaign is being archived or not.
 */
async function setupLists({ isArchiving = false, fails = false } = {}) {
	const held = Promise.withResolvers<undefined>();
	const sent: string[] = [];
	const notebook = saltRoad();
	const server = serving(notebook);
	const { api, kept, lastDone, page, readAgain } = await rosterPage(
		async (request) => {
			if (request.method === 'GET') return server(request);
			sent.push(request.method);
			await held.promise;
			return fails ? new Response(null, { status: 503 }) : server(request);
		},
		() => sessionStorage
	);
	const archiving = { saving: isArchiving, forget: vi.fn<() => void>() };
	const moving = new MoveList(api, lastDone, {
		get content() {
			return page.content;
		},
		show: () => undefined,
		read: readAgain
	});
	const archivingList = new ArchiveList(api, lastDone, {
		get content() {
			return page.content;
		},
		read: readAgain
	});
	const actions = { archiving, moving, archivingList };
	const lists = new SetupListsState(api, kept, lastDone, actions, (opened) => ({
		get content() {
			return page.content;
		},
		read: page.read,
		close: () => opened()?.close()
	}));
	const [quests] = page.content.lists.data;
	const [rumours] = page.content.archivedLists;
	if (!quests || !rumours) throw new Error('the Salt Road has a list in use and an archived one');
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
	/** Saves something in one of the sheets, which closes before that ends. */
	const save = {
		'adds a list': () => {
			lists.add();
			if (lists.adding.inSheet) lists.adding.inSheet.name = 'Ships';
			const saving = lists.adding.save();
			lists.adding.closed();
			return saving;
		},
		'corrects a list': () => {
			lists.correct(quests);
			if (lists.correcting.inSheet) lists.correcting.inSheet.typed.name = 'Errands';
			const saving = lists.correcting.save();
			lists.correcting.leave();
			return saving;
		}
	};
	const moveDown = () => lists.move(quests, 1);
	const bringBack = () => lists.bringBack(rumours);
	/** Archives a list from its sheet, opened by then unless it was before. */
	const archive = () => {
		if (!lists.correcting.inSheet) lists.correct(quests);
		return lists.archiveInSheet();
	};
	return {
		...{ archiving, lists, notebook, open, save, moveDown, bringBack, archive },
		...{ sent, readAgain, release }
	};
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

describe('moving a list on the setup', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('ends what was said of archiving, and counts as a save until it is answered', async () => {
		const { archiving, lists, moveDown, release } = await setupLists();

		const moved = moveDown();

		expect(archiving.forget).toHaveBeenCalledOnce();
		expect([lists.moved, lists.saving, lists.waits, lists.movesWait]).toEqual([
			'quests',
			true,
			true,
			true
		]);
		release();
		await moved;
		expect([lists.moved, lists.saving, lists.waits, lists.movesWait]).toEqual([
			undefined,
			false,
			false,
			false
		]);
	});

	it.each(sheets)('leaves the sheet that %s closed while it is under way', async (sheet) => {
		const { lists, open, moveDown, release } = await setupLists();
		const moved = moveDown();

		open[sheet]();

		expect(lists.isTyping).toBe(false);
		release();
		await moved;
		open[sheet]();
		expect(lists.isTyping).toBe(true);
	});

	it.each(sheets)(
		'waits for a save of the sheet that %s, and no longer once that has failed',
		async (sheet) => {
			const { lists, moveDown, save, sent, release } = await setupLists({ fails: true });
			const saved = save[sheet]();

			await moveDown();

			expect([lists.moved, lists.movesWait]).toEqual([undefined, true]);
			release();
			await saved;
			expect(lists.movesWait).toBe(false);
			expect(sent).toHaveLength(1);
			await moveDown();
			expect(sent).toHaveLength(2);
		}
	);

	it('waits for the campaign to be archived', async () => {
		const { archiving, lists, moveDown, sent } = await setupLists({ isArchiving: true });

		await moveDown();

		expect([lists.movesWait, sent]).toEqual([true, []]);
		expect(archiving.forget).not.toHaveBeenCalled();
	});

	it('leaves nothing waiting once it has failed', async () => {
		const { lists, moveDown, release } = await setupLists({ fails: true });
		const moved = moveDown();

		release();
		await moved;

		expect([lists.saving, lists.waits, lists.movesWait]).toEqual([false, false, false]);
	});

	it('waits after the rows have changed for as long as a second tap can take, from the last tap that did nothing', async () => {
		const { lists, moveDown, sent, release } = await setupLists();
		release();
		lists.rest();
		vi.advanceTimersByTime(LONGEST_PAUSE - 1);
		await moveDown();
		expect([lists.movesWait, sent]).toEqual([true, []]);

		lists.rest();
		vi.advanceTimersByTime(LONGEST_PAUSE - 1);
		expect(lists.movesWait).toBe(true);
		// Nothing else waits for that.
		expect([lists.waits, lists.saving]).toEqual([false, false]);
		vi.advanceTimersByTime(1);

		expect(lists.movesWait).toBe(false);
		await moveDown();
		expect(sent).toHaveLength(1);
	});
});

describe('bringing a list back on the setup', { tags: ['small'] }, () => {
	const waiting = ({ switching, saving, waits, movesWait, switchesWait }: SetupListsState) => ({
		switching,
		rest: [saving, waits, movesWait, switchesWait]
	});
	const nothingWaits = { switching: undefined, rest: [false, false, false, false] };

	it.each([{ fails: false }, { fails: true }])(
		'ends what was said of archiving, and has all else wait until it is answered (fails: $fails)',
		async ({ fails }) => {
			const { archiving, lists, open, moveDown, bringBack, sent, release } = await setupLists({
				fails
			});

			const brought = bringBack();

			expect(archiving.forget).toHaveBeenCalledOnce();
			expect(waiting(lists)).toEqual({ switching: 'rumours', rest: [true, true, true, true] });
			for (const sheet of sheets) open[sheet]();
			await moveDown();
			await bringBack();
			expect(lists.isTyping).toBe(false);
			release();
			await brought;
			expect(sent).toHaveLength(1);
			expect(waiting(lists)).toEqual(nothingWaits);
		}
	);

	it.each(sheets)(
		'waits for a save of the sheet that %s, and no longer once that has failed',
		async (sheet) => {
			const { lists, bringBack, save, sent, release } = await setupLists({ fails: true });
			const saved = save[sheet]();

			await bringBack();

			expect([lists.switching, lists.switchesWait]).toEqual([undefined, true]);
			release();
			await saved;
			expect(sent).toHaveLength(1);
			await bringBack();
			expect(sent).toHaveLength(2);
		}
	);

	it('waits for a move, and no longer once that has failed', async () => {
		const { lists, bringBack, moveDown, sent, release } = await setupLists({ fails: true });
		const moved = moveDown();

		await bringBack();

		expect([lists.switching, lists.switchesWait]).toEqual([undefined, true]);
		release();
		await moved;
		expect(sent).toHaveLength(1);
		await bringBack();
		expect(sent).toHaveLength(2);
	});

	it('waits for the campaign to be archived', async () => {
		const { archiving, lists, bringBack, sent } = await setupLists({ isArchiving: true });

		await bringBack();

		expect([lists.switchesWait, sent]).toEqual([true, []]);
		expect(archiving.forget).not.toHaveBeenCalled();
	});

	it('does not wait for the pause of the buttons that move a list', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		try {
			const { lists, bringBack, sent, release } = await setupLists();
			release();
			lists.rest();

			expect([lists.movesWait, lists.switchesWait]).toEqual([true, false]);
			await bringBack();

			expect(sent).toHaveLength(1);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('archiving a list on the setup', { tags: ['small'] }, () => {
	it.each([{ fails: false }, { fails: true }])(
		'ends what was said of archiving the campaign, and has all else wait until it is answered (fails: $fails)',
		async ({ fails }) => {
			const { archiving, lists, open, moveDown, bringBack, archive, sent, release } =
				await setupLists({
					fails
				});
			open['corrects a list']();
			archiving.forget.mockClear();

			const archived = archive();

			expect(archiving.forget).toHaveBeenCalledOnce();
			expect(lists.archive).toMatchObject({ saving: true, waits: true });
			expect([lists.switching, lists.saving, lists.waits]).toEqual(['quests', true, true]);
			await Promise.all([archive(), moveDown(), bringBack()]);
			release();
			await archived;
			expect(sent).toHaveLength(1);
			expect([lists.switching, lists.saving, lists.waits]).toEqual([undefined, false, false]);
		}
	);

	it('waits for a list that is being added, and no longer once that has failed', async () => {
		const { lists, archive, save, sent, release } = await setupLists({ fails: true });
		const saved = save['adds a list']();

		await archive();

		expect(lists.archive).toMatchObject({ saving: false, waits: true });
		release();
		await saved;
		expect(sent).toHaveLength(1);
		await archive();
		expect(sent).toHaveLength(2);
	});

	it('waits for a save of its own sheet', async () => {
		const { lists, open, archive, sent, release } = await setupLists({ fails: true });
		open['corrects a list']();
		if (lists.correcting.inSheet) lists.correcting.inSheet.typed.name = 'Errands';
		const saved = lists.correcting.save();

		await archive();

		release();
		await saved;
		expect(sent).toHaveLength(1);
		expect(lists.archive?.waits).toBe(false);
	});
});
