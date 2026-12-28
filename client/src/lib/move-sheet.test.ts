// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { correct, saltRoad, serving } from '../../tests/support/campaign.ts';
import { noSuchEntity } from '../../tests/support/problems.ts';
import { createApi, type Entity } from './api/client.ts';
import { CampaignReader } from './campaign.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { MoveSheetState } from './move-sheet.svelte.ts';
import { m } from './paraglide/messages.js';
import { ShownCampaign } from './shown-campaign.svelte.ts';

const down = () => new Response(null, { status: 503 });
const [zoe, joost] = ['user-zoe', 'user-joost'];

/**
 * The sheet over the campaign of `saltRoad` as Zoë read it, and what it asked of its page.
 * `refuse` answers a move instead of the server.
 */
async function sheetOver(refuse: () => Response | undefined = () => undefined) {
	const notebook = saltRoad();
	const sent = vi.fn();
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: serving(notebook, (_, { method }) => {
			if (method !== 'PATCH') return undefined;
			sent();
			return refuse();
		})
	});
	const reader = new CampaignReader(api);
	await reader.read();
	const shown = new ShownCampaign(() => reader.content);
	const done = new LastDone(() => shown.content);
	const page = { read: vi.fn(), close: vi.fn() };
	const sheet = new MoveSheetState(shown, done, api, page);
	const entity = (id: string): Entity => {
		const found = shown.content?.entities.data.find((each) => each.id === id);
		if (!found) throw new Error(`the page shows no ${id}`);
		return found;
	};
	/** Opens the sheet on an entity, and gives the move it is for. */
	const open = (id = 'inn', user = zoe) => {
		sheet.open(user, entity(id));
		const move = sheet.inSheet;
		if (!move) throw new Error('the sheet is not open');
		return move;
	};
	const logInAsJoost = async () => {
		notebook.user = { id: joost, name: 'Joost', subject: 'subject-j' };
		await reader.read();
	};
	return { notebook, sent, reader, shown, done, page, sheet, open, logInAsJoost };
}

describe('the sheet that moves an entity', { tags: ['small'] }, () => {
	it('closes once the entity is moved, which shows and is said, and has the campaign read', async () => {
		const { sheet, page, shown, done, open } = await sheetOver();

		await sheet.moveTo('quests', open(), 'salt-road');

		expect(shown.content?.entities.data[0]).toMatchObject({ id: 'inn', list_id: 'quests' });
		expect(done.inPanelOf('inn')).toBe(m.move_done({ list: 'Quests' }));
		expect(page.close).toHaveBeenCalledOnce();
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('only closes when the entity is in that list', async () => {
		const { sheet, page, sent, open } = await sheetOver();

		await sheet.moveTo('places', open(), 'salt-road');

		expect(page.close).toHaveBeenCalledOnce();
		expect(page.read).not.toHaveBeenCalled();
		expect(sent).not.toHaveBeenCalled();
	});

	it('does nothing at a second tap, also on the list the entity is in', async () => {
		const { sheet, page, open } = await sheetOver();
		const move = open();
		const moving = sheet.moveTo('quests', move, 'salt-road');

		await sheet.moveTo('places', move, 'salt-road');

		expect(page.close).not.toHaveBeenCalled();
		await moving;
	});

	it('stays open on a try that failed, says why, and has the campaign read once it is left', async () => {
		const { sheet, page, done, open } = await sheetOver(down);
		const move = open();
		expect([sheet.notMoved, sheet.mayBeBehind]).toEqual([undefined, false]);

		await sheet.moveTo('quests', move, 'salt-road');

		expect([sheet.inSheet, sheet.mayBeBehind]).toEqual([move, true]);
		expect(sheet.notMoved).toBe(m.server_error({ status: 503 }));
		expect(done.inPanelOf('inn')).toBeUndefined();
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
		sheet.leave(move);
		expect(page.read).toHaveBeenCalledOnce();
		expect([sheet.inSheet, sheet.notMoved, sheet.mayBeBehind]).toEqual([
			undefined,
			undefined,
			false
		]);
	});

	it('is left without a read when nothing was tried', async () => {
		const { sheet, page, open } = await sheetOver();

		sheet.leave(open());

		expect(sheet.inSheet).toBeUndefined();
		expect(page.read).not.toHaveBeenCalled();
	});

	it('has the campaign read at once when the refusal says that the page is out of date', async () => {
		const { sheet, page, open } = await sheetOver(noSuchEntity);

		await sheet.moveTo('quests', open(), 'salt-road');

		expect(sheet.notMoved).toBe(m.not_saved_no_entity());
		expect(page.read).toHaveBeenCalledOnce();
	});

	it.each([
		['by name', 'quests', m.move_met({ list: 'Quests' })],
		['without a name when that does not show', 'rumours', m.move_met_elsewhere()]
	])('says where someone else moved it, %s, and has that read', async (_, list, why) => {
		const { sheet, page, notebook, open } = await sheetOver();
		const move = open();
		correct(notebook, 'inn', { list_id: list });

		await sheet.moveTo(list === 'quests' ? 'rumours' : 'quests', move, 'salt-road');

		expect(sheet.notMoved).toBe(why);
		expect(move.place.list).toBe(list);
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('knows where the entity is as the page reads it and corrects it, and where it was once it is gone', async () => {
		const { notebook, reader, sheet, open } = await sheetOver();
		await sheet.moveTo('quests', open(), 'salt-road');
		expect(open().place).toMatchObject({ list: 'quests', content: reader.content });
		const move = open();

		correct(notebook, 'inn', { list_id: 'places' });
		await reader.read();
		expect(move.place).toMatchObject({ list: 'places', content: reader.content });

		notebook.entities = [];
		await reader.read();
		expect(move.place.list).toBe('quests');
	});

	it('has what became of a move said, and closes nothing, once the sheet had closed', async () => {
		const { sheet, page, done, open } = await sheetOver(down);
		const moving = sheet.moveTo('quests', open(), 'salt-road');
		sheet.closed();

		await moving;

		const failed = m.move_failed({ title: 'The Bitter Cup' });
		expect(done.inPanelOf('inn')).toBe(`${failed} ${m.server_error({ status: 503 })}`);
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('has it said where the entity is now, when someone else moved it and that is read again', async () => {
		const { notebook, reader, sheet, done, open } = await sheetOver();
		const moving = sheet.moveTo('rumours', open(), 'salt-road');
		sheet.closed();
		correct(notebook, 'inn', { list_id: 'quests' });
		await moving;
		const failed = m.move_failed({ title: 'The Bitter Cup' });
		expect(done.inPanelOf('inn')).toBe(`${failed} ${m.move_met({ list: 'Quests' })}`);
		correct(notebook, 'inn', { list_id: 'rumours' });

		await reader.read();

		expect(done.inPanelOf('inn')).toBe(`${failed} ${m.move_met_elsewhere()}`);
	});

	it('opens again on a move that is under way, and on a new one of another entity or after it', async () => {
		const { sheet, open } = await sheetOver();
		const move = open();
		const moving = sheet.moveTo('quests', move, 'salt-road');
		sheet.closed();

		expect(open()).toBe(move);
		expect(open('ferryman')).not.toBe(move);
		await moving;
		expect(open()).not.toBe(move);
	});

	it('neither shows, says nor closes anything of it for another user', async () => {
		const { sheet, page, shown, done, open, logInAsJoost } = await sheetOver();
		const move = open();
		const moving = sheet.moveTo('quests', move, 'salt-road');
		await logInAsJoost();
		expect(sheet.inSheet).toBeUndefined();
		const his = open('inn', joost);

		await moving;

		expect(shown.content?.entities.data.find(({ id }) => id === 'inn')?.list_id).toBe('places');
		expect(done.inPanelOf('inn')).toBeUndefined();
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
		expect(his).not.toBe(move);
		expect(sheet.inSheet).toBe(his);
	});
});
