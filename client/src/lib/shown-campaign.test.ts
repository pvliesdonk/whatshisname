// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { saltRoad } from '../../tests/support/campaign.ts';
import type { Entity } from './api/client.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import {
	hasPanel,
	nameOfList,
	saysOutOfDate,
	ShownCampaign,
	titleNow
} from './shown-campaign.svelte.ts';

const { lists, entities } = saltRoad();
const [inn, well] = entities;
if (!inn || !well) throw new Error('the campaign has no such entities');

/** What a read at `position` gave, as far as it counts here. */
const read = (position: string) =>
	({
		lists: { position, data: lists },
		archivedLists: [],
		entities: { position, data: entities }
	}) as unknown as CampaignContent;
const answer = (entity: Entity, position: string) => ({
	position,
	data: { ...entity, journal: [] }
});

/** The campaign that a page shows, which a test can have read again or shown no more. */
function shownCampaign() {
	const page: { asRead: CampaignContent | undefined } = { asRead: read('first') };
	return { page, shown: new ShownCampaign(() => page.asRead) };
}

describe('the campaign as the page shows it', { tags: ['small'] }, () => {
	it('has each entity that was corrected since it was read, and a next correction starts from there', () => {
		const { shown, page } = shownCampaign();
		const mug = { ...inn, title: 'The Bitter Mug' };
		const hums = { ...well, title: 'The well hums' };

		shown.take(answer(mug, 'second'));
		shown.take(answer(hums, 'third'));

		const { content } = shown;
		expect([titleNow(content, inn), titleNow(content, well)]).toEqual([mug.title, hums.title]);
		expect(shown.startOf(mug)).toMatchObject({ position: 'second', title: mug.title });
		expect(shown.asRead).toBe(page.asRead);
	});

	it('is as it was read once it is read again', () => {
		const { shown, page } = shownCampaign();
		shown.take(answer({ ...inn, title: 'The Bitter Mug' }, 'second'));

		page.asRead = read('third');

		expect(shown.content).toBe(page.asRead);
		expect(shown.startOf(inn)?.position).toBe('third');
	});

	it('is not there while the page shows none, and takes no answer then', () => {
		const { shown, page } = shownCampaign();
		const before = page.asRead;
		page.asRead = undefined;

		shown.take(answer({ ...inn, title: 'The Bitter Mug' }, 'second'));

		expect([shown.content, shown.startOf(inn)]).toEqual([undefined, undefined]);
		page.asRead = before;
		expect(titleNow(shown.content, inn)).toBe(inn.title);
	});
});

describe('what is looked up in it', { tags: ['small'] }, () => {
	it("is a list's name, while it is there", () => {
		expect(nameOfList(read('first'), 'places')).toBe('Places');
		expect(nameOfList(read('first'), 'gone')).toBeUndefined();
		expect(nameOfList(undefined, 'places')).toBeUndefined();
	});

	it("is an entity's title of now, or the one it had once it is gone", () => {
		const then = { id: 'inn', title: 'The Old Inn' };

		expect(titleNow(read('first'), then)).toBe(inn.title);
		expect(titleNow(read('first'), { ...then, id: 'gone' })).toBe('The Old Inn');
		expect(titleNow(undefined, then)).toBe('The Old Inn');
	});

	it('is whether an entity has a panel: it is there, in a list in use or an archived one', () => {
		const inNone = { ...read('first'), lists: { position: 'first', data: lists.slice(0, 1) } };
		const inArchived = { ...inNone, archivedLists: lists.slice(1) };

		expect(hasPanel(read('first'), 'inn')).toBe(true);
		expect(hasPanel(inArchived, 'inn')).toBe(true);
		expect(hasPanel(inNone, 'inn')).toBe(false);
		expect(hasPanel(read('first'), 'gone')).toBe(false);
		expect(hasPanel(undefined, 'inn')).toBe(false);
	});
});

describe('a refusal that says that the page is out of date', { tags: ['small'] }, () => {
	it.each(['no-such-entity', 'no-such-entry', 'no-such-list', 'no-such-mention'])(
		'is %s',
		(reason) => {
			expect(saysOutOfDate({ reason })).toBe(true);
		}
	);

	it('is no failure of the call, nor another user', () => {
		expect(['unreachable', 'another-user'].some((reason) => saysOutOfDate({ reason }))).toBe(false);
		expect(saysOutOfDate(undefined)).toBe(false);
	});
});
