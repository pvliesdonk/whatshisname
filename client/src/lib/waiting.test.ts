// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which of what is typed is named as not saved. How the page shows it is in page-waiting.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { entry, saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { KeptTyped } from './kept-typed.ts';
import { m } from './paraglide/messages.js';
import { ShownCampaign } from './shown-campaign.svelte.ts';
import { Waiting, type OpenPanel, type TypingSheets } from './waiting.svelte.ts';

const user = 'user-zoe';
const position = 'position-1';
/** Has a panel. */
const inn = { user, entity: 'inn', title: 'The Cup' };
/** Has a panel too, in an archived list. */
const well = { user, entity: 'well', title: 'The well' };
/** Is not there. */
const harbour = { user, entity: 'harbour', title: 'The Harbour' };

/** What the browser keeps for Zoë, taken up in the campaign that was read, or in none. */
async function keptFor(content: CampaignContent | undefined): Promise<KeptCampaigns> {
	const campaigns = new KeptCampaigns(
		() => sessionStorage,
		() => Promise.resolve([])
	);
	campaigns.in('salt-road');
	if (content) await campaigns.refresh(content);
	else campaigns.refreshAll(user);
	return campaigns;
}

/** What waits for Zoë while no panel and no sheet is open, unless a test opens one. */
async function waitingFor({
	panel = {},
	sheets = {},
	isPutOut = false,
	isArchived
}: {
	panel?: Partial<OpenPanel>;
	sheets?: Partial<TypingSheets>;
	isPutOut?: boolean;
	isArchived?: boolean;
} = {}) {
	const notebook = saltRoad();
	setArchived(notebook, isArchived === true);
	const read = await readCampaign(serving(notebook));
	const entities = read.shown.content?.entities.data ?? [];
	const inNone = isPutOut ? { user, entities } : { user: undefined, entities: [] };
	const shown = isPutOut ? new ShownCampaign(() => undefined) : read.shown;
	const campaigns = await keptFor(isPutOut ? undefined : read.shown.content);
	const kept = campaigns.in('salt-road');
	const waiting = new Waiting(
		// The sessions got other numbers since: what was the second is the fifth.
		{ shown, numberNow: ({ id, number }) => (id === 'second' ? 5 : number) },
		campaigns.at({ id: 'salt-road' }),
		{ add: { inSheet: undefined }, correct: { inSheet: undefined }, ...sheets },
		{ entity: undefined, journal: undefined, correctsEntries: true, ...panel },
		inNone
	);

	function writeOn(place: typeof inn) {
		const text = kept.texts.of(place);
		text.text = 'Dark by nine.';
		return text;
	}
	function correct(place: typeof inn, summary = '') {
		const correction = kept.entities.of(place);
		correction.begin({ position, title: 'The Cup', summary });
		correction.title = 'The Mug';
		return correction;
	}
	function correctEntry(place: typeof inn, session_id?: string) {
		const second = { ...place, entry: `entry-of-${place.entity}`, session: 2, session_id };
		const correction = kept.entries.of(second);
		correction.begin({ position, text: 'Open.' });
		correction.text = 'Burned down.';
		return correction;
	}
	return { waiting, kept, writeOn, correct, correctEntry };
}

const idsOf = (lines: readonly { readonly id: string }[]) => lines.map(({ id }) => id);

afterEach(() => {
	sessionStorage.clear();
});

describe('what is typed and not saved', { tags: ['small'] }, () => {
	it('is named by its title of now with a panel, and is left over without one', async () => {
		const { waiting, writeOn, correct, correctEntry } = await waitingFor();
		for (const type of [writeOn, correct, correctEntry]) [inn, harbour].forEach((at) => type(at));

		const now = { title: 'The Bitter Cup' };
		expect(waiting.notSaved.map(({ words }) => words)).toEqual([
			m.text_not_saved(now),
			m.correction_not_saved(now),
			m.entry_correction_not_saved({ ...now, number: 2 })
		]);
		expect(waiting.leftOver.map(({ about }) => about)).toEqual([
			m.text_left_over({ title: harbour.title }),
			m.correction_left_over({ title: harbour.title }),
			m.entry_correction_left_over({ title: harbour.title, number: 2 })
		]);
	});

	it('names the session of a corrected entry by the number it has now', async () => {
		const journal = { entries: [], failed: false };
		const { waiting, correctEntry } = await waitingFor({ panel: { entity: 'inn', journal } });
		for (const place of [inn, harbour]) correctEntry(place, 'second');

		expect(waiting.notSaved.map(({ words }) => words)).toEqual([
			m.entry_correction_not_saved({ title: 'The Bitter Cup', number: 5 })
		]);
		expect(waiting.leftOver.map(({ about }) => about)).toEqual([
			m.entry_correction_left_over({ title: harbour.title, number: 5 })
		]);
		expect(waiting.outOfReach).toMatchObject([{ session: 5, session_id: 'second' }]);
	});

	it('is not left over of an entity in an archived list, which has a panel', async () => {
		const { waiting, writeOn, correct, correctEntry } = await waitingFor();
		for (const type of [writeOn, correct, correctEntry]) type(well);

		const now = { title: 'The well sings' };
		expect(waiting.notSaved.map(({ words }) => words)).toEqual([
			m.text_not_saved(now),
			m.correction_not_saved(now),
			m.entry_correction_not_saved({ ...now, number: 2 })
		]);
		expect(waiting.leftOver).toEqual([]);
	});

	it('is not named while it is on its way', async () => {
		const { waiting, writeOn, correct, correctEntry } = await waitingFor();
		for (const type of [writeOn, correct, correctEntry]) type(inn).saving = true;

		expect(waiting.notSaved).toEqual([]);
	});

	it('is not named of a text in the open panel, but is of one that panel cannot show', async () => {
		const over = async (entity: string) => {
			const { waiting, writeOn } = await waitingFor({ panel: { entity } });
			writeOn(inn);
			writeOn(harbour);
			return idsOf([...waiting.notSaved, ...waiting.leftOver]);
		};

		expect(await over('inn')).toEqual(['text-salt-road-harbour']);
		expect(await over('harbour')).toEqual(['text-inn', 'text-salt-road-harbour']);
	});

	it('shows a title without a summary as one line, of a correction that is left over', async () => {
		const { waiting, correct } = await waitingFor();
		correct(harbour);

		expect(waiting.leftOver.map(({ words }) => words)).toEqual(['The Mug']);
	});
});

describe('what is typed in a campaign that is archived', { tags: ['small'] }, () => {
	it('is not named, nor left over, nor to be gone on with', async () => {
		const { waiting, kept, writeOn, correct, correctEntry } = await waitingFor({
			isArchived: true,
			panel: { entity: 'inn', journal: { entries: [], failed: false } }
		});
		for (const type of [writeOn, correct, correctEntry]) [inn, harbour].forEach((at) => type(at));
		kept.sheets.ofUser(user).title = 'The Old Mill';

		expect(waiting.notSaved).toEqual([]);
		expect(waiting.leftOver).toEqual([]);
		expect(waiting.leftInSheet).toBeUndefined();
		expect(waiting.outOfReach).toEqual([]);
	});
});

describe('what names no campaign', { tags: ['small'] }, () => {
	/** Has a build of before keep something of each kind about an entity. */
	function typedBefore(place: typeof inn): void {
		const before = new KeptTyped(() => sessionStorage);
		before.texts.of(place).text = 'Ask @[e:ferryman].';
		const correction = before.entities.of(place);
		correction.begin({ position, title: 'The Cup', summary: '' });
		correction.title = 'The Mug';
		const entry = before.entries.of({ ...place, entry: 'entry-2', session: 2 });
		entry.begin({ position, text: 'Open.' });
		entry.text = 'Burned down.';
		const sheet = before.sheets.ofUser(user);
		sheet.title = 'The Old Mill';
	}
	const { title } = harbour;
	const words = [
		[m.text_unplaced({ title }), 'Ask @Find the ferryman.'],
		[m.correction_unplaced({ title }), 'The Mug'],
		[m.entry_correction_unplaced({ title, number: 2 }), 'Burned down.'],
		[m.sheet_left_over(), 'The Old Mill']
	];

	it.each([
		['of whom no campaign has it', {}],
		['who is part of none', { isPutOut: true }],
		['whose open campaign is archived', { isArchived: true }]
	])('is left over for a user %s, without a word on where it went', async (_, where) => {
		typedBefore(harbour);

		const { waiting } = await waitingFor(where);

		expect(waiting.leftOver.map(({ about, words }) => [about, words])).toEqual(words);
		for (const each of waiting.leftOver) each.empty();
		expect(waiting.leftOver).toEqual([]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('is left over beside one in its campaign, each by an id of its own', async () => {
		typedBefore(harbour);
		new KeptTyped(() => sessionStorage, 'salt-road').texts.of(harbour).text = 'Dark by nine.';

		const { waiting } = await waitingFor();

		const ids = idsOf(waiting.leftOver);
		expect(ids).toContain('text-salt-road-harbour');
		expect(ids).toContain('text-unnamed-harbour');
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe('what waits in the sheet of ＋', { tags: ['small'] }, () => {
	it('is an entity by its title, or without one its first entry', async () => {
		const { waiting, kept } = await waitingFor();
		expect(waiting.leftInSheet).toBeUndefined();
		const typed = kept.sheets.ofUser(user);

		typed.entry = 'Dark by nine.';
		typed.title = ' ';
		expect(waiting.leftInSheet).toBe(m.first_entry_not_saved());
		typed.title = 'The Old Mill';
		expect(waiting.leftInSheet).toBe(m.entity_not_saved({ title: 'The Old Mill' }));
	});

	it('is a text for one that is there, once something is typed', async () => {
		const { waiting, kept } = await waitingFor();
		const then = { id: 'inn', title: 'The Cup', list_id: 'places' };
		const typed = kept.sheets.ofUser(user);
		typed.title = 'Cup';
		typed.writeOn({ ...then, latest_session_number: null });
		expect(waiting.leftInSheet).toBeUndefined();

		const { writingOn } = typed;
		if (!writingOn) throw new Error('the sheet writes on nothing');
		writingOn.text.text = 'Dark by nine.';

		expect(waiting.leftInSheet).toBe(m.sheet_text_not_saved({ title: 'The Bitter Cup' }));
		writingOn.text.saving = true;
		expect(waiting.leftInSheet).toBeUndefined();
	});

	it('is not named while the sheet is open', async () => {
		const add: { inSheet: TypingSheets['add']['inSheet'] } = { inSheet: undefined };
		const { waiting, kept } = await waitingFor({ sheets: { add } });
		const typed = kept.sheets.ofUser(user);
		typed.title = 'The Old Mill';

		add.inSheet = typed;

		expect(waiting.leftInSheet).toBeUndefined();
	});
});

describe('what a user typed who is part of no campaign any more', { tags: ['small'] }, () => {
	it('is all left over, with the titles that were known, and nothing is to be gone on with', async () => {
		const { waiting, writeOn, correct, correctEntry } = await waitingFor({ isPutOut: true });
		writeOn(inn).text = 'Ask @[e:ferryman].';
		correct(inn);
		correctEntry(inn);

		expect(waiting.notSaved).toEqual([]);
		expect(waiting.leftOver.map(({ about, words }) => [about, words])).toEqual([
			[m.text_left_over({ title: 'The Cup' }), 'Ask @Find the ferryman.'],
			[m.correction_left_over({ title: 'The Cup' }), 'The Mug'],
			[m.entry_correction_left_over({ title: 'The Cup', number: 2 }), 'Burned down.']
		]);
	});

	it('is what the sheet holds too: a new entity with its first entry, until it is thrown away', async () => {
		const { waiting, kept } = await waitingFor({ isPutOut: true });
		const typed = kept.sheets.ofUser(user);
		typed.title = 'The Old Mill';
		typed.entry = 'Ask @[e:ferryman].';

		const [left, ...others] = waiting.leftOver;
		expect(others).toEqual([]);
		expect(left).toMatchObject({
			about: m.sheet_left_over(),
			words: 'The Old Mill\nAsk @Find the ferryman.'
		});
		expect(waiting.leftInSheet).toBeUndefined();
		left?.empty();

		expect(waiting.leftOver).toEqual([]);
		expect(kept.sheets.ofUser(user).isBlank).toBe(true);
	});

	it('is of a sheet that writes on an entity only the text, once there is one', async () => {
		const { waiting, kept } = await waitingFor({ isPutOut: true });
		const typed = kept.sheets.ofUser(user);
		typed.title = 'Cup';
		typed.writeOn({ id: 'inn', title: 'The Cup', list_id: 'places', latest_session_number: null });
		expect(waiting.leftOver).toEqual([]);

		if (typed.writingOn) typed.writingOn.text.text = 'Dark by nine.';

		expect(waiting.leftOver.map(({ about, words }) => [about, words])).toEqual([
			[m.text_left_over({ title: 'The Cup' }), 'Dark by nine.']
		]);
	});

	it('is not left over from the sheet while it is on its way, nor while there is a campaign', async () => {
		const out = await waitingFor({ isPutOut: true });
		const onItsWay = out.kept.sheets.ofUser(user);
		onItsWay.title = 'The Old Mill';
		onItsWay.saving = true;
		expect(out.waiting.leftOver).toEqual([]);

		const { waiting, kept } = await waitingFor();
		kept.sheets.ofUser(user).title = 'The Old Mill';
		expect(waiting.leftOver).toEqual([]);
	});
});

describe('a corrected entry of the open journal', { tags: ['small'] }, () => {
	const there = { entries: [{ ...entry(2, 'Open.'), id: 'entry-of-inn' }], failed: false };

	it.each<[string, boolean, Partial<OpenPanel>]>([
		['does once its entry was removed', true, { journal: { entries: [], failed: false } }],
		['does while its entry cannot be chosen', true, { journal: there, correctsEntries: false }],
		['does when the journal cannot be read', true, { journal: { ...none(), failed: true } }],
		['does not while the journal is read', false, { journal: none() }],
		['does not while its entry can be chosen', false, { journal: there }],
		['does not when the panel is of another entity', false, { entity: 'ferryman' }]
	])('stands above the journal, or not: %s', async (_, stands, panel) => {
		const opened = { entity: 'inn', journal: { entries: [], failed: false }, ...panel };
		const { waiting, correctEntry } = await waitingFor({ panel: opened });
		correctEntry(inn);

		expect(waiting.outOfReach).toHaveLength(stands ? 1 : 0);
	});

	it('stands above it no more while it is on its way, unless the open sheet has it', async () => {
		const correct: { inSheet: TypingSheets['correct']['inSheet'] } = { inSheet: undefined };
		const panel = { entity: 'inn', journal: { entries: [], failed: false } };
		const { waiting, correctEntry } = await waitingFor({ panel, sheets: { correct } });
		const typed = correctEntry(inn);
		typed.saving = true;
		expect(waiting.outOfReach).toEqual([]);

		correct.inSheet = { typed } as TypingSheets['correct']['inSheet'];

		expect(waiting.outOfReach).toHaveLength(1);
		typed.saving = false;
		expect(waiting.notSaved).toEqual([]);
	});
});

/** A journal that was not read. */
function none() {
	return { entries: undefined, failed: false };
}
