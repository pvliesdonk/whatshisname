// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which of what is typed is named as not saved. How the page shows it is in page-waiting.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { entry, saltRoad, serving } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import {
	KeptCorrections,
	KeptEntryCorrections,
	KeptSheets,
	KeptTexts
} from './kept-texts.svelte.ts';
import { m } from './paraglide/messages.js';
import { Waiting, type OpenPanel, type TypingSheets } from './waiting.svelte.ts';

const user = 'user-zoe';
const position = 'position-1';
/** Has a panel. */
const inn = { user, entity: 'inn', title: 'The Cup' };
/** Is there, in a list that is not shown. */
const well = { user, entity: 'well', title: 'The well' };

/** What waits for Zoë while no panel and no sheet is open, unless a test opens one. */
async function waitingFor({
	panel = {},
	sheets = {}
}: { panel?: Partial<OpenPanel>; sheets?: Partial<TypingSheets> } = {}) {
	const { shown } = await readCampaign(serving(saltRoad()));
	const kept = {
		texts: new KeptTexts(() => sessionStorage),
		sheets: new KeptSheets(() => sessionStorage),
		entities: new KeptCorrections(() => sessionStorage),
		entries: new KeptEntryCorrections(() => sessionStorage)
	};
	const waiting = new Waiting(
		shown,
		kept,
		{ add: { inSheet: undefined }, correct: { inSheet: undefined }, ...sheets },
		{ entity: undefined, journal: undefined, correctsEntries: true, ...panel }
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
	function correctEntry(place: typeof inn) {
		const second = { ...place, entry: `entry-of-${place.entity}`, session: 2 };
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
		for (const type of [writeOn, correct, correctEntry]) [inn, well].forEach((at) => type(at));

		const now = { title: 'The Bitter Cup' };
		expect(waiting.notSaved.map(({ words }) => words)).toEqual([
			m.text_not_saved(now),
			m.correction_not_saved(now),
			m.entry_correction_not_saved({ ...now, number: 2 })
		]);
		expect(waiting.leftOver.map(({ about }) => about)).toEqual([
			m.text_left_over({ title: well.title }),
			m.correction_left_over({ title: well.title }),
			m.entry_correction_left_over({ title: well.title, number: 2 })
		]);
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
			writeOn(well);
			return idsOf([...waiting.notSaved, ...waiting.leftOver]);
		};

		expect(await over('inn')).toEqual(['text-well']);
		expect(await over('well')).toEqual(['text-inn', 'text-well']);
	});

	it('shows a title without a summary as one line, of a correction that is left over', async () => {
		const { waiting, correct } = await waitingFor();
		correct(well);

		expect(waiting.leftOver.map(({ words }) => words)).toEqual(['The Mug']);
	});

	it("keeps the open panel's entity one to correct, and no other", async () => {
		const over = async (entity: string) => {
			const { waiting, correct } = await waitingFor({ panel: { entity } });
			correct(inn);
			return waiting.hasCorrection;
		};

		expect(await over('inn')).toBe(true);
		expect(await over('ferryman')).toBe(false);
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

describe('a corrected entry of the open journal', { tags: ['small'] }, () => {
	const there = { entries: [{ ...entry(2, 'Open.'), id: 'entry-of-inn' }], failed: false };

	it.each<[string, boolean, Partial<OpenPanel>]>([
		['does once its entry was removed', true, { journal: { entries: [], failed: false } }],
		['does once the user can correct no entry', true, { journal: there, correctsEntries: false }],
		['does when the journal cannot be read', true, { journal: { ...none(), failed: true } }],
		['does not while the journal is read', false, { journal: none() }],
		['does not with a Correct at its entry', false, { journal: there }],
		['does not when the panel is of another entity', false, { entity: 'ferryman' }]
	])('stands above the journal, or not: %s', async (_, stands, panel) => {
		const opened = { entity: 'inn', journal: { entries: [], failed: false }, ...panel };
		const { waiting, correctEntry } = await waitingFor({ panel: opened });
		correctEntry(inn);

		expect(waiting.withoutCorrect).toHaveLength(stands ? 1 : 0);
	});

	it('stands above it no more while it is on its way, unless the open sheet has it', async () => {
		const correct: { inSheet: TypingSheets['correct']['inSheet'] } = { inSheet: undefined };
		const panel = { entity: 'inn', journal: { entries: [], failed: false } };
		const { waiting, correctEntry } = await waitingFor({ panel, sheets: { correct } });
		const typed = correctEntry(inn);
		typed.saving = true;
		expect(waiting.withoutCorrect).toEqual([]);

		correct.inSheet = { typed } as TypingSheets['correct']['inSheet'];

		expect(waiting.withoutCorrect).toHaveLength(1);
		typed.saving = false;
		expect(waiting.notSaved).toEqual([]);
	});
});

/** A journal that was not read. */
function none() {
	return { entries: undefined, failed: false };
}
