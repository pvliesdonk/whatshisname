// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	afterTwoSessions,
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchMention, notLoggedIn } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { AddSheetState, type AddPage } from './add-sheet.svelte.ts';
import { AfterAdding, type AnsweredPage } from './after-adding.ts';
import { ChoiceState } from './choice.svelte.ts';
import { KeptSheets } from './kept-texts.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import type { UnsavedEntity } from './new-entity.svelte.ts';

const zoe = 'user-zoe';
const inn = {
	id: 'inn',
	list_id: 'places',
	title: 'The Bitter Cup',
	summary: '',
	parent_id: null,
	latest_session_number: null
};
const lost = () => Promise.reject(new TypeError('connection lost'));

/** What is typed in the sheets of this browser, as a page loaded now has it. */
function keptHere(): KeptSheets {
	const kept = new KeptSheets(() => sessionStorage);
	kept.refresh(zoe);
	return kept;
}

/**
 * The sheet over a campaign as Zoë read it, and what it asked of its page. `instead` answers
 * what is added instead of the server, or does something before that does.
 */
async function sheetOver(
	notebook: Notebook,
	{
		instead = () => undefined,
		server = serving(notebook)
	}: {
		instead?: () => Response | Promise<undefined> | undefined;
		server?: (request: Request) => Promise<Response>;
	} = {}
) {
	const sent: unknown[] = [];
	const choice = new ChoiceState();
	/** What a choice would be about, as each of them was sent. */
	const choiceAbout: unknown[] = [];
	const { api, reader, shown, sessions } = await readCampaign(async (request) => {
		if (request.method !== 'POST') return server(request);
		sent.push(await request.clone().json());
		choiceAbout.push(choice.about);
		return (await instead()) ?? server(request);
	});
	const lastDone = new LastDone(() => shown.content);
	const kept = keptHere();
	const showJournal = vi.fn<AnsweredPage['showJournal']>().mockResolvedValue();
	const page = {
		read: vi.fn<AddPage['read']>(),
		close: vi.fn<AddPage['close']>(),
		choice
	};
	const after = new AfterAdding(sessions, { showJournal, read: page.read });
	const sheet = new AddSheetState(
		shown,
		{ sheets: kept },
		{ sessions, after, lastDone },
		api,
		page
	);
	/** Opens the sheet over the quests, with this title typed. */
	const type = (title: string): UnsavedEntity => {
		sheet.open('quests', undefined);
		const typed = sheet.inSheet;
		if (!typed) throw new Error('the sheet is not open');
		typed.title = title;
		return typed;
	};
	/** Opens it with this text typed for the inn. */
	const typeOnInn = (text: string) => {
		const typed = type('The Bitter Mug');
		typed.entry = text;
		typed.writeOn(inn);
		return typed;
	};
	const save = (typed: UnsavedEntity) => sheet.saveFromSheet(typed, 'salt-road', zoe);
	const readAsJoost = async (): Promise<undefined> => {
		logInAsJoost(notebook);
		await reader.read();
	};
	return {
		sent,
		sessions,
		lastDone,
		kept,
		showJournal,
		page,
		choiceAbout,
		sheet,
		type,
		typeOnInn,
		save,
		readAsJoost
	};
}

describe('the sheet of ＋', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: new Date('2026-12-23T20:00:00Z'), toFake: ['Date', 'setTimeout'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	describe('as it opens', () => {
		it('starts a new entity in the list in view, and no longer says what was done last', async () => {
			const { sheet, lastDone } = await sheetOver(saltRoad());
			lastDone.sayWroteOn({
				title: 'The Bitter Cup',
				session: { id: 'first', number: 1 },
				wasThere: false
			});

			sheet.open('places', 'inn');

			expect(sheet.inSheet).toMatchObject({ list: 'places', title: '', beside: 'inn' });
			expect(lastDone.wroteOn).toBeUndefined();
		});

		it('has what was typed before, in its own list, and beside what is open now', async () => {
			const { sheet, type } = await sheetOver(saltRoad());
			type('The Old Mill');
			sheet.open('places', 'inn');
			sheet.closed();
			expect(sheet.inSheet).toBeUndefined();

			sheet.open('places', undefined);

			expect(sheet.inSheet).toMatchObject({ title: 'The Old Mill', list: 'quests' });
			expect(sheet.inSheet?.beside).toBeUndefined();
		});

		it('leaves the list of one that is emptied while it is saved, and after that failed', async () => {
			const { sheet, type, save } = await sheetOver(saltRoad(), { instead: lost });
			const typed = type('The Old Mill');
			const saving = save(typed);
			typed.title = '';
			expect(typed.mayHaveArrived).toBe(false);

			sheet.open('places', undefined);

			expect(typed.list).toBe('quests');
			await saving;
			expect([typed.isBlank, typed.mayHaveArrived]).toEqual([true, true]);
			sheet.open('places', undefined);
			expect(typed.list).toBe('quests');
		});

		it('stays closed while nobody is logged in', async () => {
			const { sheet } = await sheetOver(saltRoad(), {
				server: () => Promise.resolve(notLoggedIn())
			});

			sheet.open('places', undefined);

			expect(sheet.inSheet).toBeUndefined();
		});

		it('holds nothing for another user', async () => {
			const { sheet, type, readAsJoost } = await sheetOver(saltRoad());
			type('The Old Mill');

			await readAsJoost();

			expect(sheet.inSheet).toBeUndefined();
		});
	});

	describe('saving a new entity', () => {
		it('says that it was added, closes the sheet and has the campaign read, in this order', async () => {
			const { sent, lastDone, kept, page, choiceAbout, type, save } = await sheetOver(saltRoad());
			const typed = type('The Old Mill');
			page.close.mockImplementation(() => {
				expect(lastDone.added?.entity.title).toBe('The Old Mill');
				expect(page.read).not.toHaveBeenCalled();
			});

			await save(typed);

			expect(sent).toMatchObject([{ title: 'The Old Mill', list_id: 'quests' }]);
			expect(page.close).toHaveBeenCalledOnce();
			expect(page.read).toHaveBeenCalledOnce();
			expect(choiceAbout).toHaveLength(1);
			expect(choiceAbout[0]).toBe(typed);
			expect(kept.ofUser(zoe)).not.toBe(typed);
			expect(keptHere().waitingFor(zoe)).toBeUndefined();
		});

		it('shows the session that its first entry started before the campaign is read', async () => {
			const { sessions, page, type, save } = await sheetOver(saltRoad());
			const typed = type('The Old Mill');
			typed.entry = 'Empty.';
			page.read.mockImplementation(() => {
				expect(sessions.latest?.number).toBe(1);
			});

			await save(typed);

			expect(page.read).toHaveBeenCalledOnce();
		});

		it('puts its first entry in the session that a text goes into now', async () => {
			const { sent, type, save } = await sheetOver(afterTwoSessions());
			const typed = type('The Old Mill');
			typed.entry = 'Empty.';

			await save(typed);

			expect(sent).toMatchObject([{ first_entry: { text: 'Empty.', session_id: 'second' } }]);
		});
	});

	describe('saving a text for an entity that is there', () => {
		it('says where it went, closes the sheet, and shows its journal before a read', async () => {
			const { sent, lastDone, kept, page, showJournal, choiceAbout, typeOnInn, save } =
				await sheetOver(afterTwoSessions());
			const typed = typeOnInn('Dark by nine.');
			const text = typed.toSave;
			page.close.mockImplementation(() => {
				expect(lastDone.wroteOn).toMatchObject({
					title: 'The Bitter Cup',
					session: { number: 2 },
					wasThere: false
				});
				expect(showJournal).not.toHaveBeenCalled();
			});

			await save(typed);

			expect(sent).toMatchObject([{ text: 'Dark by nine.', session_id: 'second' }]);
			expect(page.close).toHaveBeenCalledOnce();
			expect(showJournal.mock.calls[0]?.[0]).toMatchObject({
				id: 'inn',
				journal: [{ text: 'Dark by nine.' }]
			});
			expect(page.read).toHaveBeenCalledOnce();
			expect(choiceAbout).toHaveLength(1);
			expect(choiceAbout[0]).toBe(text);
			expect(kept.ofUser(zoe)).not.toBe(typed);
			expect(keptHere().waitingFor(zoe)).toBeUndefined();
		});
	});

	/** The two things that the sheet saves, as they are typed. */
	const either = [
		['a new entity', 'type'],
		['a text for another one', 'typeOnInn']
	] as const;

	describe.each(either)('saving %s', (_, how) => {
		it('says, shows and closes nothing for another user, but lets go of what is saved', async () => {
			const logIn = vi.fn((): Promise<undefined> => Promise.resolve(undefined));
			const over = await sheetOver(saltRoad(), { instead: logIn });
			logIn.mockImplementation(over.readAsJoost);
			const typed = over[how]('Dark by nine.');

			await over.save(typed);

			expect(over.sent).toHaveLength(1);
			expect([over.lastDone.added, over.lastDone.wroteOn]).toEqual([undefined, undefined]);
			expect(over.showJournal).not.toHaveBeenCalled();
			expect(over.page.close).not.toHaveBeenCalled();
			expect(over.page.read).not.toHaveBeenCalled();
			expect(over.kept.ofUser(zoe)).not.toBe(typed);
		});

		it.each([
			['only stays open when the server did not answer', lost, 0],
			['has the campaign read when a refusal says that it is out of date', noSuchMention, 1]
		])('%s', async (_, instead, reads) => {
			const over = await sheetOver(saltRoad(), { instead });
			const typed = over[how]('Dark by nine.');

			await over.save(typed);

			expect(typed.toSave.problem).toBeDefined();
			expect(over.page.read).toHaveBeenCalledTimes(reads);
			expect(over.page.close).not.toHaveBeenCalled();
			expect(over.kept.waitingFor(zoe)).toBe(typed);
		});

		it('sends nothing once another tab made something else of it, and has the campaign read', async () => {
			const over = await sheetOver(saltRoad());
			const typed = over[how]('Dark by nine.');
			const there = keptHere().ofUser(zoe);
			if (there.writingOn) there.addInstead();
			else there.writeOn(inn);

			await over.save(typed);

			expect(over.sent).toEqual([]);
			expect(over.page.read).toHaveBeenCalledOnce();
			expect(over.page.close).not.toHaveBeenCalled();
		});

		/** The sheet with a text of which an earlier try did arrive, with another one. */
		async function arrivedBefore() {
			const notebook = afterTwoSessions();
			const over = await sheetOver(notebook, { server: losingFirstAnswer(notebook) });
			const typed = over[how]('Dark by nine.');
			await over.save(typed);
			if (typed.writingOn) typed.writingOn.text.text = 'Dark by ten.';
			else typed.title = 'Dark by ten.';
			await over.save(typed);
			expect(typed.toSave.choice).toBeDefined();
			over.page.choice.stop();
			over.page.read.mockClear();
			over.sent.length = 0;
			return { ...over, typed };
		}

		it('has the user choose first once an earlier try did arrive, and sends nothing', async () => {
			const { page, sent, typed, save } = await arrivedBefore();

			await save(typed);

			expect(page.choice.about).toBe(typed.toSave);
			expect(sent).toEqual([]);
		});

		it('is let go of at what that try saved, and the sheet closes', async () => {
			const { sheet, page, kept, sent, typed } = await arrivedBefore();

			sheet.leaveIt(typed, zoe);

			expect(kept.ofUser(zoe)).not.toBe(typed);
			expect(keptHere().waitingFor(zoe)).toBeUndefined();
			expect(page.close).toHaveBeenCalledOnce();
			expect(page.read).not.toHaveBeenCalled();
			expect(sent).toEqual([]);
		});

		it('is let go of there for who typed it, also with another user logged in by then', async () => {
			const { sheet, kept, typed, readAsJoost } = await arrivedBefore();
			await readAsJoost();

			sheet.leaveIt(typed, zoe);

			expect(kept.ofUser(zoe)).not.toBe(typed);
		});

		it('stays in the sheet when another tab made something else of it meanwhile', async () => {
			const { sheet, page, kept, typed } = await arrivedBefore();
			keptHere().ofUser(zoe).title = 'The Older Mill';

			sheet.leaveIt(typed, zoe);

			expect(typed.title).toBe('The Older Mill');
			expect(kept.ofUser(zoe)).toBe(typed);
			expect(page.close).not.toHaveBeenCalled();
		});

		it('is thrown away without a read when it was not tried', async () => {
			const over = await sheetOver(saltRoad());
			const typed = over[how]('Dark by nine.');

			over.sheet.discard(typed, zoe);

			expect(keptHere().waitingFor(zoe)).toBeUndefined();
			expect(over.kept.ofUser(zoe)).not.toBe(typed);
			expect(over.page.read).not.toHaveBeenCalled();
		});

		it.each([
			['refused', noSuchMention, false],
			['tried in an earlier page, which may have arrived', lost, true]
		])('is thrown away with a read once it was %s', async (_, instead, inNewPage) => {
			const before = await sheetOver(saltRoad(), { instead });
			const tried = before[how]('Dark by nine.');
			await before.save(tried);
			const over = inNewPage ? await sheetOver(saltRoad()) : before;
			over.sheet.open('quests', undefined);
			const typed = over.sheet.inSheet;
			if (!typed) throw new Error('the sheet is not open');
			expect([typed.toSave.problem === undefined, typed.toSave.mayHaveArrived]).toEqual([
				inNewPage,
				inNewPage
			]);
			over.page.read.mockClear();

			over.sheet.discard(typed, zoe);

			expect(keptHere().waitingFor(zoe)).toBeUndefined();
			expect(over.page.read).toHaveBeenCalledOnce();
		});
	});
});
