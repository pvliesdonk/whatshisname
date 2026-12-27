// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A correction of an entry, against a server that refuses as the real one does. What
// holds for every correction is in correction.test.ts; here is what an entry has of its
// own, and that it takes part in the rest. What is kept of it: kept-entry-corrections.test.ts.

import * as fc from 'fast-check';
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
import { asSent, newMention } from './new-mentions.ts';

const BEFORE = 'The inn is closed.';

/** The campaign with two entries in the inn's journal. */
function withJournal(): Notebook {
	const notebook = saltRoad();
	notebook.journals['inn'] = [entry(2, 'We slept here.'), entry(3, BEFORE)];
	return notebook;
}

const textIn = ({ journals }: Notebook) =>
	journals['inn']?.find(({ id }) => id === 'entry-3')?.text;

/**
 * What becomes of a request: it is answered, it arrives and its answer is lost, it never
 * arrives, or it gets this response and changes nothing.
 */
type Way = 'answered' | 'answer lost' | 'lost' | (() => Response);

/** A server with this notebook, to which requests go in these ways in turn, and then answered. */
function serverWith(notebook: Notebook, ...ways: Way[]) {
	const server = serving(notebook);
	const sent: object[] = [];
	/** With `fail`, no read gets an answer. */
	const reads = { fail: false };
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method === 'GET') {
				if (reads.fail) throw new TypeError('connection lost');
				return server(request);
			}
			const way = ways[sent.length] ?? 'answered';
			sent.push((await request.clone().json()) as object);
			if (typeof way === 'function') return way();
			if (way === 'lost') throw new TypeError('connection lost');
			const answer = await server(request);
			if (way === 'answer lost') throw new TypeError('connection lost');
			return answer;
		}
	});
	return {
		sent,
		reads,
		ways,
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

describe('a correction that makes the entity it mentions', { tags: ['small'] }, () => {
	const dam = newMention('places', 'The Dam');
	const mine = `Water, says ${dam}.`;
	const damsIn = ({ entities }: Notebook) => entities.filter(({ title }) => title === 'The Dam');
	const idOf = (sent?: object) => (sent && 'request_id' in sent ? sent.request_id : undefined);
	/** The text as the entry has it once the dam is made. */
	const withDam = (notebook: Notebook, text = mine) =>
		text.replaceAll(dam, `@[e:${damsIn(notebook)[0]?.id ?? 'none'}]`);

	/** Someone else changed the entry meanwhile, so that the first save was refused. */
	async function afterRefusal(...ways: Way[]) {
		const notebook = withJournal();
		correctText(notebook, 'entry-3', 'Theirs.');
		const server = serverWith(notebook, 'answered', ...ways);
		const correction = correcting(mine);
		await server.save(correction);
		return { notebook, ...server, correction };
	}

	/** The user chose to replace what someone made of the entry, so that a save first meets a refusal and then goes again by itself. */
	async function afterChoosingMine(...ways: Way[]) {
		const met = await afterRefusal(...ways);
		met.correction.choose('mine');
		return met;
	}

	it('sends it with a request_id, and goes on from what was saved', async () => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook);
		const correction = correcting(mine);

		await save(correction);

		expect(sent[0]).toEqual({
			based_on: 'position-9',
			text: 'Water, says @[new:1].',
			new_entities: [{ key: '1', list_id: 'places', title: 'The Dam' }],
			request_id: expect.any(String) as string
		});
		expect([correction.text, correction.isBlank]).toEqual([withDam(notebook), true]);
		correction.text += ' Dark.';
		await save(correction);
		expect(Object.keys(sent[1] ?? {})).toEqual(['based_on', 'text']);
	});

	it('keeps its request_id while it is edited, and sends none once the mention is out', async () => {
		const { sent, save } = serverWith(withJournal(), 'lost', 'lost', 'lost', 'lost');
		const correction = correcting(mine);
		for (const text of [mine, `${mine} Dark.`, 'Water.', mine]) {
			correction.text = text;
			await save(correction);
		}

		const id = idOf(sent[0]);
		expect(id).toBeDefined();
		expect(sent.map(idOf)).toEqual([id, id, undefined, id]);
		expect(sent[2]).not.toHaveProperty('new_entities');
	});

	it.each([
		['mine', 'makes it once', 1],
		['theirs', 'makes none', 0]
	] as const)('that met another, with the choice of %s %s', async (version, _, count) => {
		const { notebook, sent, save, correction } = await afterRefusal();
		expect(damsIn(notebook)).toEqual([]);
		expect(correction.choice).toMatchObject({ theirs: { text: 'Theirs.' }, mine: { text: mine } });
		correction.choose(version);
		expect(correction.isBlank).toBe(version === 'theirs');

		await save(correction);

		expect(damsIn(notebook)).toHaveLength(count);
		expect(textIn(notebook)).toBe(count ? withDam(notebook) : 'Theirs.');
		expect(idOf(sent[0])).toBeDefined();
		// The refusal saved nothing, so its request goes on.
		if (count) expect(idOf(sent[2])).toBe(idOf(sent[0]));
	});

	/** Each request of a save whose answer can be lost: the one that meets a refusal, and the one that then goes by itself. */
	const losses: [string, Way[]][] = [
		['the refusal is lost', ['answer lost']],
		['what goes by itself is saved and its answer lost', ['answered', 'answer lost']],
		['what goes by itself never arrives', ['answered', 'lost']]
	];

	describe.each(losses)('when %s', (_, ways) => {
		it('is sent again as the very same, and saved once', async () => {
			const { notebook, sent, save, correction } = await afterChoosingMine(...ways);
			await save(correction);
			const last = sent.at(-1);
			const at = sent.length;

			await save(correction);

			expect(sent[at]).toEqual(last);
			expect(damsIn(notebook)).toHaveLength(1);
			expect(textIn(notebook)).toBe(withDam(notebook));
			expect([correction.isBlank, correction.changed]).toEqual([true, undefined]);
		});

		it.each([
			['typed on', `${mine} Dark.`, 1],
			['mentioned it once more', `${dam}! ${mine}`, 1],
			['took the mention out', 'Water.', ways.at(-1) === 'answer lost' && ways.length > 1 ? 1 : 0],
			['emptied it', '', ways.at(-1) === 'answer lost' && ways.length > 1 ? 1 : 0]
		])('is saved without another question once they %s', async (_, next, count) => {
			const { notebook, save, correction } = await afterChoosingMine(...ways);
			await save(correction);
			correction.text = next;

			await save(correction);

			expect(correction.changed).toBeUndefined();
			expect(correction.isBlank).toBe(true);
			expect(damsIn(notebook)).toHaveLength(count);
			expect(textIn(notebook) ?? '').toBe(withDam(notebook, next));
		});

		it.each([
			['corrected', 'Still theirs.'],
			['removed', '']
		])('overwrites nothing where someone %s it since, and makes one', async (_, theirs) => {
			const { notebook, save, correction } = await afterChoosingMine(...ways);
			await save(correction);
			correctText(notebook, 'entry-3', theirs);
			correction.text = `${mine} Dark.`;

			await save(correction);

			expect(textIn(notebook) ?? '').toBe(theirs);
			expect(correction.choice?.theirs).toEqual({ text: theirs });
			correction.choose('mine');
			await save(correction);
			expect(damsIn(notebook)).toHaveLength(1);
			expect(textIn(notebook)).toBe(withDam(notebook, `${mine} Dark.`));
		});
	});

	it('goes over their own words also when the answer to that is lost again', async () => {
		const ways: Way[] = ['answered', 'answer lost', 'answered', 'answer lost'];
		const { notebook, sent, save, correction } = await afterChoosingMine(...ways);
		await save(correction);
		correction.text = `${mine} Ask ${newMention('quests', 'Bram')}.`;
		await save(correction);

		await save(correction);

		// What makes Bram is another request than the one that made the dam.
		expect(sent[5]).toEqual(sent[4]);
		expect(idOf(sent[4])).toBeDefined();
		expect(idOf(sent[4])).not.toBe(idOf(sent[2]));
		expect(notebook.entities.filter(({ title }) => title === 'Bram')).toHaveLength(1);
		expect(damsIn(notebook)).toHaveLength(1);
		expect(correction.isBlank).toBe(true);
	});

	it('does not go over the first words once someone put those back', async () => {
		const notebook = withJournal();
		const { save } = serverWith(notebook, 'answer lost');
		const correction = correcting(mine);
		await save(correction);
		correctText(notebook, 'entry-3', BEFORE);
		correction.text = `${mine} Dark.`;

		await save(correction);

		expect(textIn(notebook)).toBe(BEFORE);
		expect(correction.choice?.theirs).toEqual({ text: BEFORE });
	});

	describe('once it did arrive and its answer was lost', () => {
		/** Someone gives the entry this text after a try that arrived and whose answer was lost. */
		async function since(theirs: string) {
			const notebook = withJournal();
			const server = serverWith(notebook, 'answer lost');
			const correction = correcting(mine);
			await server.save(correction);
			correctText(notebook, 'entry-3', theirs);
			return { notebook, ...server, correction };
		}

		it('is confirmed when sent again as it was, and shows what someone else made of it since', async () => {
			const { notebook, save, correction } = await since('Still theirs.');

			expect(await save(correction)).toBeDefined();

			expect([correction.text, correction.isBlank]).toEqual(['Still theirs.', true]);
			expect([correction.unlinked, damsIn(notebook)]).toMatchObject([[], [{ title: 'The Dam' }]]);
		});

		it('gives the choice where the entry was removed, and comes back without a second entity', async () => {
			const { notebook, save, correction } = await since('');

			await save(correction);

			expect(correction.choice?.theirs).toEqual({ text: '' });
			expect(textIn(notebook)).toBeUndefined();
			correction.choose('mine');
			await save(correction);
			expect(textIn(notebook)).toBe(withDam(notebook));
			expect(damsIn(notebook)).toHaveLength(1);
		});

		it('has plain letters, and says so, when two entities fit', async () => {
			const { notebook, save, correction } = await since('');
			notebook.entities.push(...damsIn(notebook).map((each) => ({ ...each, id: 'other' })));

			await save(correction);

			expect([correction.text, correction.unlinked]).toEqual([
				'Water, says @The Dam.',
				['The Dam']
			]);
			correction.text = 'Water.';
			expect(correction.unlinked).toEqual([]);
		});

		it.each(['', 'Still theirs.'])(
			'is not confirmed while the server does not say what is there (now "%s")',
			async (theirs) => {
				const { notebook, sent, reads, save, correction } = await since(theirs);
				if (theirs) correction.text = `${mine} Dark.`;
				const typed = correction.text;
				reads.fail = true;
				await save(correction);
				expect(correction.problem).toMatchObject({ reason: 'unreachable' });
				expect([correction.text, correction.retries]).toEqual([typed, true]);
				reads.fail = false;

				await save(correction);

				expect(sent[2]).toEqual(sent[1]);
				expect(asSent(correction.choice?.mine.text ?? '')).toEqual({
					text: withDam(notebook, typed)
				});
			}
		);
	});

	it('is no removal of their own when someone removed it after a try that arrived', async () => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook, 'lost', 'answer lost');
		const correction = correcting('');
		await save(correction);
		correction.text = mine;
		await save(correction);
		correctText(notebook, 'entry-3', '');

		await save(correction);

		// Nothing went by itself after the refusal.
		expect(sent).toHaveLength(3);
		expect(textIn(notebook)).toBeUndefined();
		expect(correction.choice?.theirs).toEqual({ text: '' });
	});

	/** What makes Bram once the dam is there is another request than the one that made the dam. */
	const bram = newMention('quests', 'Bram');

	it('has another request_id for what is mentioned after the entry was removed', async () => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook, 'answer lost');
		const correction = correcting(mine);
		await save(correction);
		correctText(notebook, 'entry-3', '');
		await save(correction);
		correction.choose('mine');
		correction.text += ` Ask ${bram}.`;

		await save(correction);

		expect(idOf(sent[2])).toBeDefined();
		expect(idOf(sent[2])).not.toBe(idOf(sent[0]));
		expect([correction.isBlank, damsIn(notebook).length]).toEqual([true, 1]);
	});

	it.each([
		['was saved', 'answered'],
		['was thrown away', 'lost']
	] as const)('has another request_id than one that %s', async (_, way) => {
		const { sent, save } = serverWith(withJournal(), way);
		const correction = correcting(mine);
		await save(correction);
		correction.discard();
		correction.text += ` Ask ${bram}.`;

		await save(correction);

		expect(idOf(sent[1])).toBeDefined();
		expect(idOf(sent[1])).not.toBe(idOf(sent[0]));
	});

	it('takes its entity from the entry, where the campaign has another by the same title', async () => {
		const notebook = withJournal();
		const { save } = serverWith(notebook, 'answer lost');
		const correction = correcting(mine);
		await save(correction);
		const next = withDam(notebook, `${mine} Dark.`);
		notebook.entities.push(...damsIn(notebook).map((each) => ({ ...each, id: 'other' })));
		correction.text = `${mine} Dark.`;

		await save(correction);

		expect([textIn(notebook), correction.unlinked]).toEqual([next, []]);
	});

	it('knows a try of its own after another tab, which did not know of it, typed on', async () => {
		const notebook = withJournal();
		const { sent, save } = serverWith(notebook, 'lost', 'answer lost');
		const correction = correcting(mine);
		await save(correction);
		correction.text = `${mine} Dark.`;
		await save(correction);

		correction.take({
			words: { text: `${mine} Late.` },
			start: { position: 'position-9', text: BEFORE },
			adding: { requestId: String(idOf(sent[0])), position: 'position-9', texts: [mine] },
			typedAt: 1
		});
		await save(correction);

		expect([correction.isBlank, correction.changed]).toEqual([true, undefined]);
		expect(textIn(notebook)).toBe(withDam(notebook, `${mine} Late.`));
	});

	it('keeps a text whose list is gone, to be changed and not tried as it was', async () => {
		const notebook = withJournal();
		const text = `At ${newMention('gone', 'The Dam')}.`;
		const { save } = serverWith(notebook);
		const correction = correcting(text);

		await save(correction);

		expect(correction.problem).toMatchObject({ reason: 'no-such-list' });
		expect(correction.text).toBe(text);
		expect([correction.retries, correction.mayHaveArrived]).toEqual([false, false]);
	});

	it('makes it once at most, whatever is lost and whatever others do', async () => {
		const step = fc.oneof(
			fc.record({
				type: fc.constantFrom('Dam: DAM.', 'Dam: DAM. Dark.', 'DAM. DAM.', 'Water.', '')
			}),
			fc.record({ theirs: fc.constantFrom('Theirs.', '', BEFORE) }),
			fc.record({
				save: fc.array(fc.constantFrom<Way>('answered', 'answer lost', 'lost'), { maxLength: 2 })
			}),
			fc.record({ choose: fc.constantFrom('mine' as const, 'theirs' as const) })
		);
		await fc.assert(
			fc.property(fc.array(step, { maxLength: 14 }), async (steps) => {
				const notebook = withJournal();
				const { sent, ways, save } = serverWith(notebook);
				const correction = correcting(mine);
				for (const each of steps) {
					if ('type' in each) {
						// The mention as the text has it by now. One that went is not typed again: that would ask for another.
						const [mention = 'the dam'] = /@\[\w+:[^\]]+\](\([^)]*\))?/.exec(correction.text) ?? [];
						correction.text = each.type.replaceAll('DAM', mention);
					} else if ('theirs' in each) correctText(notebook, 'entry-3', each.theirs);
					else if ('choose' in each) correction.choose(each.choose);
					else {
						ways.length = sent.length;
						ways.push(...each.save);
						await save(correction);
					}
					expect(damsIn(notebook).length).toBeLessThanOrEqual(1);
				}
			}),
			// Each run is up to 14 steps, many of them a save: the default 100 take longer than a small test may.
			{ numRuns: 50 }
		);
	});
});
