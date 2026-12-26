// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A correction of an entry, against a server that refuses as the real one does. What
// holds for every correction is in correction.test.ts; here is what an entry has of its
// own, and that it takes part in the rest. What is kept of it: kept-entry-corrections.test.ts.

import { describe, expect, it } from 'vitest';
import {
	correctText,
	entry,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchEntry, noSuchMention } from '../../tests/support/problems.ts';
import { createApi } from './api/client.ts';
import { UnsavedEntryCorrection } from './entry-correction.svelte.ts';

const BEFORE = 'The inn is closed.';

/** The campaign with two entries in the inn's journal. */
function withJournal(): Notebook {
	const notebook = saltRoad();
	notebook.journals['inn'] = [entry(2, 'We slept here.'), entry(3, BEFORE)];
	return notebook;
}

const textIn = ({ journals }: Notebook) =>
	journals['inn']?.find(({ id }) => id === 'entry-3')?.text;

/** What becomes of a request: it is answered, or it arrives and its answer is lost. */
type Way = 'answered' | 'answer lost' | (() => Response);

/** A server with this notebook, to which requests go in these ways in turn, and then answered. */
function serverWith(notebook: Notebook, ...ways: Way[]) {
	const server = serving(notebook);
	const sent: unknown[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			const way = ways[sent.length] ?? 'answered';
			sent.push(await request.clone().json());
			if (typeof way === 'function') return way();
			const answer = await server(request);
			if (way === 'answer lost') throw new TypeError('connection lost');
			return answer;
		}
	});
	return {
		sent,
		save: (correction: UnsavedEntryCorrection) => correction.save(api, 'salt-road', 'entry-3')
	};
}

function correcting(text: string): UnsavedEntryCorrection {
	const correction = new UnsavedEntryCorrection();
	correction.begin({ position: 'position-9', text: BEFORE });
	correction.text = text;
	return correction;
}

describe('a correction of an entry that is not saved yet', { tags: ['small'] }, () => {
	it('sends the whole text, line breaks and all, and goes on from what was saved', async () => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook);
		const correction = correcting('The inn burned down.\n\nNobody was hurt. ');

		const saved = await save(correction);

		expect(sent).toEqual([
			{ based_on: 'position-9', text: 'The inn burned down.\n\nNobody was hurt. ' }
		]);
		expect(saved?.data.journal).toHaveLength(2);
		expect([correction.text, correction.isBlank]).toEqual([
			'The inn burned down.\n\nNobody was hurt. ',
			true
		]);
		correction.text = 'The inn is gone.';
		expect(await save(correction)).toBeDefined();
		expect(textIn(notebook)).toBe('The inn is gone.');
	});

	it.each([
		['an empty text', ''],
		['only spaces and line breaks', ' \n\t\n ']
	])('removes the entry with %s, sent as an empty one', async (_, blank) => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook);
		const correction = correcting(blank);
		expect([correction.text, correction.isBlank]).toEqual([blank, false]);

		const saved = await save(correction);

		expect(sent).toEqual([{ based_on: 'position-9', text: '' }]);
		expect(saved?.data.journal.map(({ id }) => id)).toEqual(['entry-2']);
		expect([correction.text, correction.isBlank]).toEqual(['', true]);
	});

	it('brings a removed entry back when the user goes on after that', async () => {
		const notebook = withJournal();
		const { save } = serverWith(notebook);
		const correction = correcting('');
		await save(correction);

		correction.text = BEFORE;
		await save(correction);

		expect(textIn(notebook)).toBe(BEFORE);
	});

	it('shows no spaces any more once they are thrown away', async () => {
		const correction = correcting('');
		await serverWith(withJournal()).save(correction);
		correction.text = '  ';

		correction.discard();

		expect(correction.text).toBe('');
	});

	it('shows no spaces any more once another tab emptied the text', () => {
		const correction = correcting(' \n ');

		correction.take({
			words: { text: '' },
			start: { position: 'position-9', text: BEFORE },
			typedAt: 2
		});

		expect([correction.text, correction.isBlank]).toEqual(['', false]);
	});

	describe('whose answer was lost', () => {
		it('can be sent again as it is, and is then saved', async () => {
			const { sent, save } = serverWith(withJournal(), 'answer lost');
			const correction = correcting('Burned down.');

			expect(await save(correction)).toBeUndefined();
			expect(correction.problem).toMatchObject({ reason: 'unreachable' });
			expect([correction.retries, correction.mayHaveArrived]).toEqual([true, true]);
			expect(await save(correction)).toBeDefined();

			expect(sent[1]).toEqual(sent[0]);
		});

		it.each([
			['the words', 'Burned down.'],
			['the spaces that removed the entry', '  \n']
		])('replaces %s of that try when the user typed on, as their own', async (_, first) => {
			const notebook = withJournal();
			const { save } = serverWith(notebook, 'answer lost');
			const correction = correcting(first);
			await save(correction);
			correction.text = 'Burnt to the ground.';

			expect(await save(correction)).toBeDefined();

			expect(textIn(notebook)).toBe('Burnt to the ground.');
			expect(correction.changed).toBeUndefined();
		});
	});

	describe('that someone else came before', () => {
		/** The user corrects the entry that someone else gave this text since they read it. */
		async function refused(theirs: string, mine = 'Burned down.') {
			const notebook = withJournal();
			correctText(notebook, 'entry-3', theirs);
			const { sent, save } = serverWith(notebook);
			const correction = correcting(mine);
			await save(correction);
			return { notebook, sent, save, correction };
		}

		it.each([
			['corrected', 'The inn is for sale.'],
			['removed', '']
		])('overwrites nothing where they %s it, and gives both versions', async (_, theirs) => {
			const { sent, correction } = await refused(theirs);

			expect(sent).toHaveLength(1);
			expect(correction.changed).toEqual({
				position: 'position-12-after-1',
				now: { text: theirs }
			});
			expect(correction.choice).toEqual({
				theirs: { text: theirs },
				mine: { text: 'Burned down.' },
				besides: {}
			});
			expect(correction.text).toBe('Burned down.');
		});

		it("brings a removed entry back with the user's own version", async () => {
			const { notebook, save, correction } = await refused('');

			correction.choose('mine');
			await save(correction);

			expect(textIn(notebook)).toBe('Burned down.');
		});

		it('has nothing left to save when they leave it removed', async () => {
			const { correction } = await refused('');

			correction.choose('theirs');

			expect([correction.text, correction.isBlank]).toEqual(['', true]);
		});

		it('is saved when both removed it', async () => {
			const { correction } = await refused('', ' ');

			expect(correction.changed).toBeUndefined();
			expect(correction.isBlank).toBe(true);
		});
	});

	it('keeps what is typed when the campaign has no such entry, and knows that nothing arrived', async () => {
		const { save } = serverWith(withJournal(), noSuchEntry);
		const correction = correcting('Burned down.');

		await save(correction);

		expect(correction.problem).toMatchObject({ reason: 'no-such-entry' });
		expect(correction.text).toBe('Burned down.');
		expect(correction.mayHaveArrived).toBe(false);
	});

	it('keeps a text that mentions what is not there, to be changed and not tried as it was', async () => {
		const notebook = withJournal();
		const { save } = serverWith(notebook, noSuchMention);
		const correction = correcting('Ask @[e:gone].');

		await save(correction);

		expect(correction.problem).toMatchObject({ reason: 'no-such-mention' });
		expect(correction.text).toBe('Ask @[e:gone].');
		expect([correction.retries, correction.mayHaveArrived]).toEqual([false, false]);
		correction.text = 'Ask.';
		await save(correction);
		expect(textIn(notebook)).toBe('Ask.');
	});
});
