// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { correct, correctText, entry, saltRoad, serving } from '../../tests/support/campaign.ts';
import { noSuchEntity, notAMember } from '../../tests/support/problems.ts';
import { createApi } from './api/client.ts';
import { CampaignReader } from './campaign.svelte.ts';
import { CorrectSheetState, type Correcting, type CorrectPage } from './correct-sheet.svelte.ts';
import { KeptCorrections, KeptEntryCorrections } from './kept-texts.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';
import { ShownCampaign } from './shown-campaign.svelte.ts';

const place = {
	user: 'user-zoe',
	entity: 'inn',
	entry: 'entry-2',
	title: 'The Bitter Cup',
	session: 2
};
const start = { position: 'position-9', text: 'Open again.' };
const lost = () => Promise.reject(new TypeError('connection lost'));

/**
 * The sheet over the campaign of `saltRoad` as Zoë read it, with an entry in the inn's journal,
 * and what it asked of its page. `refuse` answers a correction instead of the server.
 */
async function sheetOver(refuse: () => Response | Promise<never> | undefined = () => undefined) {
	const notebook = saltRoad();
	notebook.journals['inn'] = [entry(2, start.text)];
	const server = serving(notebook);
	const sent: unknown[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method !== 'PATCH') return server(request);
			sent.push(await request.clone().json());
			return (await refuse()) ?? server(request);
		}
	});
	const reader = new CampaignReader(api);
	await reader.read();
	const shown = new ShownCampaign(() => reader.content);
	const done = new LastDone(() => shown.content);
	const kept = {
		entities: new KeptCorrections(() => sessionStorage),
		entries: new KeptEntryCorrections(() => sessionStorage)
	};
	kept.entities.refresh(place.user);
	const page = {
		takeJournal: vi.fn<CorrectPage['takeJournal']>(),
		read: vi.fn<CorrectPage['read']>(),
		close: vi.fn<CorrectPage['close']>(),
		confirmRemoval: vi.fn<CorrectPage['confirmRemoval']>(),
		choose: vi.fn<CorrectPage['choose']>(),
		orChoose: <Saved>(_: unknown, save: () => Promise<Saved>) => save()
	};
	const sheet = new CorrectSheetState(shown, kept, done, api, page);
	const inSheet = (): Correcting => {
		if (!sheet.inSheet) throw new Error('the sheet is not open');
		return sheet.inSheet;
	};
	/** Opens the sheet on the inn, with this title typed. */
	const typeTitle = (title: string) => {
		sheet.openEntity('inn');
		const open = inSheet();
		if ('entry' in open) throw new Error('the sheet is open on an entry');
		open.typed.title = title;
		return open;
	};
	/** Opens it on the inn's entry, with this text typed. */
	const typeEntry = (text: string) => {
		sheet.openEntry(place, start);
		const open = inSheet();
		if (!('entry' in open)) throw new Error('the sheet is open on an entity');
		open.typed.text = text;
		return open;
	};
	const save = (open: Correcting) => sheet.saveFromSheet(open, 'salt-road');
	const logInAsJoost = async () => {
		notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
		await reader.read();
	};
	return { notebook, sent, shown, done, page, sheet, typeTitle, typeEntry, save, logInAsJoost };
}

describe('the sheet that corrects an entity or an entry', { tags: ['small'] }, () => {
	beforeEach(() => {
		sessionStorage.clear();
	});
	afterEach(() => {
		sessionStorage.clear();
	});

	it('closes once an entity is corrected, which shows with its journal, and has the campaign read', async () => {
		const { sheet, page, shown, done, typeTitle, save } = await sheetOver();

		await save(typeTitle('The Bitter Mug'));

		expect(shown.content?.entities.data[0]).toMatchObject({ id: 'inn', title: 'The Bitter Mug' });
		expect(page.takeJournal.mock.calls[0]?.[0].data.journal).toHaveLength(1);
		expect(page.close).toHaveBeenCalledOnce();
		expect(page.read).toHaveBeenCalledOnce();
		expect(done.inPanelOf('inn')).toBeUndefined();
		sheet.closed();
		expect(sheet.inSheet).toBeUndefined();
	});

	it.each([
		['says so of an entry that was removed', '', m.entry_removed({ number: 2 })],
		['says nothing of one that has another text', 'Dark by nine.', undefined]
	])('%s', async (_, text, said) => {
		const { page, done, typeEntry, save } = await sheetOver();

		await save(typeEntry(text));

		expect(done.inPanelOf('inn')).toBe(said);
		expect(page.close).toHaveBeenCalledOnce();
	});

	it('only closes when nothing is corrected', async () => {
		const { page, sent, typeTitle, save } = await sheetOver();

		await save(typeTitle('The Bitter Cup'));

		expect(page.close).toHaveBeenCalledOnce();
		expect(page.read).not.toHaveBeenCalled();
		expect(sent).toEqual([]);
	});

	it('stays open on what was typed on in it during the save', async () => {
		const typeOn = vi.fn(() => undefined);
		const { notebook, page, typeTitle, save } = await sheetOver(typeOn);
		const open = typeTitle('The Bitter Mug');
		typeOn.mockImplementation(() => {
			open.typed.title = 'The Bitter Jug';
			return undefined;
		});

		await save(open);

		expect(notebook.entities[0]?.title).toBe('The Bitter Mug');
		expect(open.typed.title).toBe('The Bitter Jug');
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('leaves the next sheet open when the answer comes for the one before', async () => {
		const { sheet, page, typeTitle, typeEntry, save } = await sheetOver();
		const saving = save(typeTitle('The Bitter Mug'));
		sheet.closed();
		const next = typeEntry('Dark by nine.');

		await saving;

		expect(page.close).not.toHaveBeenCalled();
		expect(sheet.inSheet).toEqual(next);
	});

	it.each([
		['stays open without a read when the server did not answer', lost, 0],
		['has the campaign read when a refusal says that it is out of date', noSuchEntity, 1]
	])('%s', async (_, refuse, reads) => {
		const { page, typeTitle, save } = await sheetOver(refuse);

		await save(typeTitle('The Bitter Mug'));

		expect(page.read).toHaveBeenCalledTimes(reads);
		expect(page.close).not.toHaveBeenCalled();
	});

	it('has the campaign read after a try that failed once the sheet had closed', async () => {
		const { sheet, page, typeTitle, save } = await sheetOver(lost);
		const saving = save(typeTitle('The Bitter Mug'));
		sheet.closed();

		await saving;

		expect(page.read).toHaveBeenCalledOnce();
	});

	it('neither shows, says nor closes anything of it for another user', async () => {
		const { sheet, page, shown, done, typeEntry, save, logInAsJoost } = await sheetOver();
		const saving = save(typeEntry(''));
		await logInAsJoost();
		expect(sheet.inSheet).toBeUndefined();
		expect(sheet.isOpen).toBe(true);
		const read = shown.content;

		await saving;

		expect(shown.content).toBe(read);
		expect(done.inPanelOf('inn')).toBeUndefined();
		expect(page.takeJournal).not.toHaveBeenCalled();
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
	});

	it('is left without a read when nothing was tried', async () => {
		const { sheet, page, typeTitle } = await sheetOver();
		typeTitle('The Bitter Mug');

		sheet.leave();

		expect(sheet.inSheet).toBeUndefined();
		expect(page.read).not.toHaveBeenCalled();
	});

	it('is behind nothing while a next try is under way, whose end has the campaign read', async () => {
		const { sheet, typeTitle, save } = await sheetOver(lost);
		const open = typeTitle('The Bitter Mug');
		await save(open);
		expect(sheet.mayBeBehind).toBe(true);

		const saving = save(open);

		expect(sheet.mayBeBehind).toBe(false);
		await saving;
	});

	it('has the campaign read once it is left after a refusal', async () => {
		const { notebook, sheet, page, typeTitle, save } = await sheetOver(notAMember);
		await save(typeTitle('The Bitter Mug'));
		page.read.mockClear();
		expect(notebook.corrections).toEqual([]);

		sheet.leave();

		expect(page.read).toHaveBeenCalledOnce();
		expect(sheet.mayBeBehind).toBe(false);
	});

	it('may be behind what someone else changed', async () => {
		const { notebook, sheet, typeTitle, save } = await sheetOver();
		const open = typeTitle('The Bitter Mug');
		correct(notebook, 'inn', { title: 'The Better Cup' });

		await save(open);

		expect(open.typed.problem).toBeUndefined();
		expect(sheet.mayBeBehind).toBe(true);
	});

	it('may be behind a try in an earlier page that was not confirmed', async () => {
		const before = await sheetOver(lost);
		await before.save(before.typeTitle('The Bitter Mug'));

		const { sheet } = await sheetOver();
		sheet.openEntity('inn');

		expect(sheet.inSheet?.typed.problem).toBeUndefined();
		expect(sheet.mayBeBehind).toBe(true);
	});

	it('throws away what is typed, and has the campaign read only after a try that may have arrived', async () => {
		const { sheet, page, typeTitle, save } = await sheetOver(lost);
		const untried = typeTitle('The Bitter Mug');
		sheet.discard(untried.typed);
		expect(untried.typed.isBlank).toBe(true);
		expect(page.read).not.toHaveBeenCalled();
		const tried = typeTitle('The Bitter Mug');
		await save(tried);

		sheet.discard(tried.typed);

		expect(tried.typed.isBlank).toBe(true);
		expect(page.read).toHaveBeenCalledOnce();
	});

	describe('once someone else changed the entry', () => {
		/** The sheet with this text typed, saved and refused, as Joost had written another. */
		async function refused(text: string) {
			const over = await sheetOver();
			const open = over.typeEntry(text);
			correctText(over.notebook, 'entry-2', 'Sold.');
			await over.save(open);
			expect(open.typed.choice?.theirs).toEqual({ text: 'Sold.' });
			over.page.read.mockClear();
			over.sent.length = 0;
			return { ...over, open };
		}

		it('has the user choose before it is removed, and sends nothing', async () => {
			const { page, sent, open, save } = await refused('');

			await save(open);

			expect(page.choose).toHaveBeenCalledExactlyOnceWith(open.typed);
			expect(sent).toEqual([]);
		});

		it('tries another text again, which is refused again', async () => {
			const { page, sent, open, save } = await refused('Dark by nine.');

			await save(open);

			expect(sent).toHaveLength(1);
			expect(page.choose).not.toHaveBeenCalled();
		});

		it("saves the user's own version, which answers the question whether to remove it", async () => {
			const { notebook, sheet, page, open } = await refused('');

			await sheet.goOnWith('mine', open, 'salt-road');

			expect(page.confirmRemoval).toHaveBeenCalledOnce();
			expect(notebook.journals['inn']).toEqual([]);
			expect(page.close).toHaveBeenCalledOnce();
		});

		it('leaves the version of someone else, with no question answered and nothing sent', async () => {
			const { sheet, page, sent, open } = await refused('');

			await sheet.goOnWith('theirs', open, 'salt-road');

			expect(page.confirmRemoval).not.toHaveBeenCalled();
			expect(sent).toEqual([]);
			expect(page.close).toHaveBeenCalledOnce();
		});

		it('does nothing with a choice that is not there any more', async () => {
			const { sheet, page, sent, open } = await refused('Dark by nine.');
			open.typed.text = 'Sold.';

			await sheet.goOnWith('mine', open, 'salt-road');

			expect(page.confirmRemoval).not.toHaveBeenCalled();
			expect(page.close).not.toHaveBeenCalled();
			expect(sent).toEqual([]);
		});
	});
});
