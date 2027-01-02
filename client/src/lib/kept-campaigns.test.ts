// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which campaign what is typed belongs to, and what becomes of what was kept before it named one.
// How each kind is kept is in kept-texts.test.ts and in the tests of the other kinds.

import { setMaxListeners } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import { KeptCampaigns, type KeptHere, type ReadIds } from './kept-campaigns.svelte.ts';
import { campaignIn } from './kept-texts.svelte.ts';
import { KeptTyped } from './kept-typed.ts';

const user = 'user-zoe';
const position = 'position-1';
const inn = { user, entity: 'inn', title: 'The Bitter Cup' };
/** Is in Low Tide. */
const lighthouse = { user, entity: 'lighthouse', title: 'The dark lighthouse' };
const typed = 'Dark by nine.';

/** Something of each kind about an entity, or a new one for a list, typed as a user does. */
const typing = {
	texts: (page: KeptTyped, about = inn) => (page.texts.of(about).text = typed),
	sheets: (page: KeptTyped, _?: typeof inn, list = 'places') => {
		const sheet = page.sheets.ofUser(user);
		sheet.entry = typed;
		sheet.list = list;
	},
	entities: (page: KeptTyped, about = inn) => {
		const correction = page.entities.of(about);
		correction.begin({ position, title: about.title, summary: '' });
		correction.summary = typed;
	},
	entries: (page: KeptTyped, about = inn) => {
		const correction = page.entries.of({ ...about, entry: `entry-of-${about.entity}`, session: 2 });
		correction.begin({ position, text: 'Open.' });
		correction.text = typed;
	}
};
const KINDS = ['texts', 'sheets', 'entities', 'entries'] as const;

/** The browser's storage, Node's own in memory. */
const storage = () => sessionStorage;
/** What a build of before keeps, which names no campaign. */
const before = () => new KeptTyped(storage);
const keys = () => Object.keys(sessionStorage);

/** A page loaded now, and what it asks other campaigns for, of which Low Tide has these. */
function loaded(from: () => Storage = storage, lowTide = ['lighthouse']) {
	const readIds = vi.fn<ReadIds>((campaign) => {
		const ids = campaign === 'low-tide' ? lowTide : ['inn', 'well', 'quests', 'rumours', 'places'];
		return Promise.resolve(ids);
	});
	const all = new KeptCampaigns(from, readIds);
	return { all, readIds, saltRoad: all.in('salt-road'), lowTide: all.in('low-tide') };
}

/** The Salt Road as it was read, of a user who is part of Low Tide too, or of the one alone. */
async function read(...others: string[]): Promise<CampaignContent> {
	const { reader } = await readCampaign(serving(saltRoad()));
	const { content } = reader.open;
	if (!content) throw new Error('the campaign was not read');
	const { campaign } = content;
	return { ...content, campaigns: [campaign, ...others.map((id) => ({ ...campaign, id }))] };
}

/** How many of each kind wait. */
const waits = (kept: Pick<KeptHere, (typeof KINDS)[number]>) =>
	KINDS.map((kind) => kept[kind].waitingOf(user).length);
/** How many of what names no campaign are left over in the Salt Road. */
const left = (all: KeptCampaigns, content: CampaignContent) =>
	all
		.at({ id: 'salt-road' })
		.leftBeside(content)
		.flatMap(({ kept, isLeft }) =>
			KINDS.flatMap((kind) => [...kept[kind].waitingOf(user)].filter(isLeft))
		);

afterEach(() => {
	sessionStorage.clear();
});

describe('what is typed in a campaign', { tags: ['small'] }, () => {
	it.each(KINDS)('is only there, also in a page loaded later: %s', async (kind) => {
		typing[kind](loaded().lowTide);
		const page = loaded();

		await page.all.refresh(await read('low-tide'));

		expect(waits(page.saltRoad)).toEqual([0, 0, 0, 0]);
		expect(page.saltRoad.lastOf(user)).toBeUndefined();
		page.lowTide.refresh(user);
		expect(waits(page.lowTide)).toEqual(KINDS.map((each) => (each === kind ? 1 : 0)));
		expect(page.lowTide.lastOf(user)).toBeDefined();
	});

	it('is in the campaign that is open, once that is known', () => {
		const { all, saltRoad, lowTide } = loaded();
		typing.texts(saltRoad);
		const open: { id: string | undefined } = { id: undefined };
		const here = all.at(open);
		expect(here.lastOf(user)).toBeUndefined();

		open.id = 'salt-road';

		expect(here.texts).toBe(saltRoad.texts);
		expect(here.lastOf(user)).toMatchObject({ entity: 'inn' });
		open.id = 'low-tide';
		expect(here.texts).toBe(lowTide.texts);
	});

	it('lasts as long as the page in a browser that refuses to keep it', async () => {
		const page = loaded(refused);
		typing.texts(page.saltRoad);

		await page.all.refresh(await read('low-tide'));

		expect(page.saltRoad.texts.of(inn).text).toBe(typed);
		page.all.refreshAll(user);
		expect(
			page.all
				.at({ id: 'salt-road' })
				.leftBeside(undefined)
				.map(({ kept }) => waits(kept)[0])
		).toEqual([1, 0, 0]);
	});

	it('follows other tabs, also in a campaign opened later, until it is told to stop', () => {
		const window = new FakeWindow();
		// One for each kind in each campaign. Only Node warns of more than ten, and a browser does not.
		setMaxListeners(20, window);
		const page = new KeptCampaigns(storage, () => Promise.resolve(undefined));
		const stop = page.followTabs(window as unknown as Window);
		const here = page.in('salt-road').texts.of(inn);
		here.text = 'Dark';
		const typeThere = (words: string) => {
			loaded().saltRoad.texts.of(inn).text = words;
			window.tell(keys()[0] ?? null, sessionStorage.getItem(keys()[0] ?? ''));
		};
		typeThere(typed);
		expect(here.text).toBe(typed);

		stop();

		typeThere('Dark by ten.');
		expect(here.text).toBe(typed);
	});

	it('is all there is, of each campaign, for a user who is part of none', () => {
		const first = loaded();
		typing.texts(first.saltRoad);
		typing.sheets(first.lowTide);
		typing.entries(before());
		first.lowTide.texts.of({ ...lighthouse, user: 'user-joost' }).text = typed;
		const page = new KeptCampaigns(storage, () => Promise.resolve(undefined));

		page.refreshAll(user);

		const all = page.at({ id: undefined }).leftBeside(undefined);
		const found = new Map(all.map(({ kept }) => [kept.campaign, waits(kept)]));
		expect(found).toEqual(
			new Map([
				['salt-road', [1, 0, 0, 0]],
				['low-tide', [0, 1, 0, 0]],
				[undefined, [0, 0, 0, 1]]
			])
		);
	});

	it('is kept under no key that a build of before takes for its own, and removes', () => {
		const { saltRoad } = loaded();
		for (const kind of KINDS) typing[kind](saltRoad);
		const kept = keys();
		expect(kept).toHaveLength(4);

		const old = before();
		old.refresh(user);

		expect(keys()).toEqual(kept);
		expect(waits(old)).toEqual([0, 0, 0, 0]);
		const itsOwn = ['text', 'sheet', 'correction', 'entry'].map((kind) => `whatshisname.${kind}.`);
		expect(kept.filter((key) => itsOwn.some((start) => key.startsWith(start)))).toEqual([]);
	});

	it.each([
		['whatshisname.low-tide.text.user-zoe.inn', 'low-tide'],
		['whatshisname.low-tide.member.user-zoe.new', 'low-tide'],
		['whatshisname.low-tide.rename.user-zoe.joost', 'low-tide'],
		['whatshisname.low-tide.list.user-zoe.new', 'low-tide'],
		['whatshisname.low-tide.text.user-joost.inn', undefined],
		['whatshisname.text.user-zoe.inn', undefined],
		['another.low-tide.text.user-zoe.inn', undefined]
	])('names its campaign in its key: %s', (key, campaign) => {
		expect(campaignIn(key, user)).toBe(campaign);
	});
});

describe('the campaign that a user is making', { tags: ['small'] }, () => {
	it('is in no campaign, and stays when one is read', async () => {
		const page = loaded();
		page.all.toMake.ofUser(user).name = 'High Tide';

		await page.all.refresh(await read('low-tide'));

		expect(page.saltRoad.hasAnyOf(user)).toBe(false);
		expect(page.saltRoad.lastOf(user)).toBeUndefined();
		expect(loaded().all.toMake.ofUser(user).name).toBe('High Tide');
	});

	it('is what another tab made of it, at once and when the page is shown again', () => {
		const window = new FakeWindow();
		// One for each kind, as above.
		setMaxListeners(20, window);
		const all = new KeptCampaigns(storage, () => Promise.resolve(undefined));
		const stop = all.followTabs(window as unknown as Window);
		const campaign = all.toMake.ofUser(user);
		campaign.name = 'High Tide';
		const [key = ''] = keys();

		loaded().all.toMake.ofUser(user).name = 'Ebb';
		window.tell(key, sessionStorage.getItem(key));
		expect(campaign.name).toBe('Ebb');
		stop();
		loaded().all.toMake.ofUser(user).name = 'Flood';
		window.tell(key, sessionStorage.getItem(key));
		expect(campaign.name).toBe('Ebb');
		all.showAgain(user);

		expect(campaign.name).toBe('Flood');
	});
});

describe('what was kept before it named its campaign', { tags: ['small'] }, () => {
	it.each(KINDS)('goes to the open campaign that has it at once, as it was: %s', async (kind) => {
		typing[kind](before());
		const [was = ''] = keys();
		const kept = sessionStorage.getItem(was);
		const page = loaded();
		const content = await read('low-tide');

		const refreshed = page.all.refresh(content);

		expect(waits(page.saltRoad)).toEqual(KINDS.map((each) => (each === kind ? 1 : 0)));
		expect(page.saltRoad.lastOf(user)).toBeDefined();
		await refreshed;
		expect(page.readIds).not.toHaveBeenCalled();
		expect(left(page.all, content)).toEqual([]);
		expect(keys()).toEqual([was.replace('whatshisname.', 'whatshisname.salt-road.')]);
		expect(sessionStorage.getItem(keys()[0] ?? '')).toBe(kept);
	});

	it.each(KINDS)(
		'waits unsaid until the others are read, and goes to the one that has it: %s',
		async (kind) => {
			typing[kind](before(), lighthouse, 'wrecks');
			const page = loaded(storage, ['lighthouse', 'wrecks']);
			const content = await read('low-tide');

			const refreshed = page.all.refresh(content);

			expect(left(page.all, content)).toEqual([]);
			await refreshed;
			expect(left(page.all, content)).toEqual([]);
			expect(waits(page.saltRoad)).toEqual([0, 0, 0, 0]);
			expect(waits(page.lowTide)).toEqual(KINDS.map((each) => (each === kind ? 1 : 0)));
			expect(keys()).toHaveLength(1);
		}
	);

	it.each(KINDS)(
		'is looked for in each campaign while none is open, and else left over: %s',
		async (kind) => {
			typing[kind](before());
			const page = loaded();
			const { user: zoe, campaigns } = await read('low-tide');
			const noneInUse = { user: zoe, campaigns };
			const leftOver = () => {
				const [beside] = page.all.at({ id: undefined, noneInUse }).leftBeside(undefined);
				return [...(beside?.kept[kind].waitingOf(user) ?? [])].filter((waiting) =>
					beside?.isLeft(waiting)
				);
			};
			page.readIds.mockResolvedValue([]);

			await page.all.refresh(noneInUse);
			expect(leftOver()).toHaveLength(1);
			const later = loaded();
			await later.all.refresh(noneInUse);

			// It waits in its own, of which nothing is left over here.
			expect(waits(later.saltRoad)).toEqual(KINDS.map((each) => (each === kind ? 1 : 0)));
			expect(later.all.at({ id: undefined, noneInUse }).leftBeside(undefined)).toHaveLength(1);
			expect(waits(later.all.at({ id: undefined, noneInUse }))).toEqual([0, 0, 0, 0]);
		}
	);

	it('goes with the list of a sheet that was archived since', async () => {
		typing.sheets(before(), inn, 'rumours');
		const page = loaded();

		await page.all.refresh(await read());

		expect(waits(page.saltRoad)).toEqual([0, 1, 0, 0]);
	});

	it('goes with the entity that a sheet writes on, when its list is nowhere', async () => {
		const sheet = before().sheets.ofUser(user);
		sheet.title = 'Cup';
		sheet.list = 'gone';
		sheet.writeOn({ id: 'inn', title: 'The Cup', list_id: 'gone', latest_session_number: null });
		const page = loaded();

		await page.all.refresh(await read());

		expect(waits(page.saltRoad)).toEqual([0, 1, 0, 0]);
	});

	it('goes with the entity that a sheet writes on before the list it was for', async () => {
		const sheet = before().sheets.ofUser(user);
		sheet.title = 'Light';
		sheet.list = 'places';
		const { entity: id, title } = lighthouse;
		sheet.writeOn({ id, title, list_id: 'wrecks', latest_session_number: null });
		const page = loaded();

		await page.all.refresh(await read('low-tide'));

		expect(waits(page.saltRoad)).toEqual([0, 0, 0, 0]);
		expect(waits(page.lowTide)).toEqual([0, 1, 0, 0]);
	});

	it('goes with the list of the entity that a sheet writes on, when that is gone', async () => {
		const sheet = before().sheets.ofUser(user);
		sheet.title = 'Mill';
		sheet.list = 'gone';
		sheet.writeOn({ id: 'mill', title: 'Mill', list_id: 'places', latest_session_number: null });
		const page = loaded();

		await page.all.refresh(await read());

		expect(waits(page.saltRoad)).toEqual([0, 1, 0, 0]);
	});

	it('asks what a campaign has once for two reads of the page at a time', async () => {
		typing.texts(before(), lighthouse);
		const page = loaded(storage, []);
		const content = await read('low-tide');

		await Promise.all([page.all.refresh(content), page.all.refresh(content)]);

		expect(page.readIds.mock.calls.map(([id]) => id).sort()).toEqual(['low-tide', 'salt-road']);
	});

	it('is said nothing of while a campaign cannot be read, which is tried again', async () => {
		typing.texts(before(), lighthouse);
		const page = loaded();
		page.readIds.mockResolvedValue(undefined);
		const content = await read('low-tide');

		await page.all.refresh(content);

		expect(left(page.all, content)).toEqual([]);
		page.readIds.mockImplementation((id) =>
			Promise.resolve(id === 'low-tide' ? ['lighthouse'] : ['inn'])
		);
		await page.all.refresh(content);
		expect(waits(page.lowTide)).toEqual([1, 0, 0, 0]);
	});

	it.each(KINDS)(
		'is left over when no campaign has it, and still goes to one that does later: %s',
		async (kind) => {
			const harbour = { user, entity: 'harbour', title: 'The Harbour' };
			typing[kind](before(), harbour, 'docks');
			const kept = keys();
			const page = loaded();
			const content = await read('low-tide');

			await page.all.refresh(content);
			await page.all.refresh(content);

			expect(left(page.all, content)).toHaveLength(1);
			expect(waits(page.saltRoad)).toEqual([0, 0, 0, 0]);
			expect(keys()).toEqual(kept);
			// Each campaign once.
			expect(page.readIds).toHaveBeenCalledTimes(2);
			page.readIds.mockResolvedValue(['harbour', 'docks']);
			const added = await read('low-tide', 'high-water');
			await page.all.refresh(added);
			expect(left(page.all, added)).toEqual([]);
			expect(waits(page.all.in('high-water'))[KINDS.indexOf(kind)]).toBe(1);
		}
	);

	it('is left over beside what is typed in its place since, until that is free', async () => {
		typing.texts(before());
		const page = loaded();
		page.saltRoad.texts.of(inn).text = 'Open again.';
		const content = await read();

		await page.all.refresh(content);

		expect(page.saltRoad.texts.of(inn).text).toBe('Open again.');
		expect(left(page.all, content)).toHaveLength(1);
		expect(keys()).toHaveLength(2);
		page.saltRoad.texts.letGo(inn);
		page.saltRoad.texts.of(inn).text = '';
		await page.all.refresh(content);
		expect(page.saltRoad.texts.of(inn).text).toBe(typed);
		expect(left(page.all, content)).toEqual([]);
	});

	it('stays where it is, and is left over, in a browser without room', async () => {
		typing.texts(before());
		const kept = JSON.stringify(sessionStorage);
		const page = loaded(() => full(sessionStorage));
		const content = await read();

		await page.all.refresh(content);

		expect(JSON.stringify(sessionStorage)).toBe(kept);
		expect(left(page.all, content)).toHaveLength(1);
	});

	it('stays for another user, for whom no campaign is read', async () => {
		before().texts.of({ ...inn, user: 'user-joost' }).text = typed;
		const kept = JSON.stringify(sessionStorage);
		const page = loaded();
		const content = await read('low-tide');

		await page.all.refresh(content);

		expect(page.readIds).not.toHaveBeenCalled();
		expect(left(page.all, content)).toEqual([]);
		expect(JSON.stringify(sessionStorage)).toBe(kept);
	});
});
