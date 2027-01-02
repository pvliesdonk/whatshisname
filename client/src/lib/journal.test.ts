// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { entry, saltRoad, serving } from '../../tests/support/campaign.ts';
import {
	campaignArchived,
	noSuchList,
	noSuchMention,
	noSuchSession,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../tests/support/problems.ts';
import { createApi, type AddedText, type Session, type TextToAdd } from './api/client.ts';
import { JournalReader, UnsavedText } from './journal.svelte.ts';
import { asSent, newMention } from './new-mentions.ts';

function readerOf(fetch: (request: Request) => Promise<Response>): JournalReader {
	return new JournalReader(createApi({ baseUrl: 'http://api.test', fetch }), 'salt-road', 'inn');
}

describe('JournalReader', { tags: ['small'] }, () => {
	it("gives its entity's entries in the server's order, and none before it has read them", async () => {
		const journal = [entry(1, 'Closed.'), entry(2, 'Open again.')];
		const reader = readerOf(
			serving({ ...saltRoad(), journals: { inn: journal, ferryman: [entry(2, 'Gone.')] } })
		);
		expect(reader.entries).toBeUndefined();
		expect(reader.position).toBeUndefined();

		await reader.read();

		expect(reader.entries).toEqual(journal);
		expect(reader.position).toBe('position-9');
		expect(reader.failure).toBeUndefined();
		expect(reader.failed).toBe(false);
	});

	it('keeps what it read when a later read fails, and is over that once one succeeds', async () => {
		let down = false;
		const reader = readerOf(
			serving({ ...saltRoad(), journals: { inn: [entry(1, 'Closed.')] } }, () =>
				down ? new Response(null, { status: 503 }) : undefined
			)
		);
		await reader.read();
		down = true;

		await reader.read();

		expect(reader.entries).toHaveLength(1);
		expect(reader.failure).toMatchObject({ reason: 'status', status: 503 });
		down = false;
		const next = reader.read();
		// Why is gone at once; that it failed stays until the next answer.
		expect(reader.failure).toBeUndefined();
		expect(reader.failed).toBe(true);
		await next;
		expect(reader.failed).toBe(false);
	});

	it('keeps to the read asked for last when an earlier one answers after it', async () => {
		const held = Promise.withResolvers<undefined>();
		const now = serving({ ...saltRoad(), journals: { inn: [entry(1, 'Closed.')] } });
		const before = serving(saltRoad());
		let calls = 0;
		const reader = readerOf(async (request) => {
			calls += 1;
			if (calls > 1) return now(request);
			await held.promise;
			return before(request);
		});
		const first = reader.read();
		await reader.read();

		held.resolve(undefined);
		await first;

		expect(reader.entries).toHaveLength(1);
	});

	it('takes the entries of an answer to a write, also over a read asked for before it', async () => {
		const held = Promise.withResolvers<undefined>();
		const before = serving(saltRoad());
		let down = true;
		const reader = readerOf(async (request) => {
			if (down) return new Response(null, { status: 503 });
			await held.promise;
			return before(request);
		});
		await reader.read();
		down = false;
		const late = reader.read();
		const written = [entry(1, 'Closed.')];

		reader.take(written);
		held.resolve(undefined);
		await late;

		expect(reader.entries).toEqual(written);
		expect(reader.position).toBeUndefined();
		expect(reader.failed).toBe(false);
	});

	it('takes the position of an answer with its entries, and keeps the older one for an answer without', async () => {
		const reader = readerOf(serving(saltRoad()));
		await reader.read();

		reader.take([entry(1, 'Closed.')]);
		expect(reader.position).toBe('position-9');
		reader.take([entry(1, 'Open.')], 'position-10');

		expect(reader.position).toBe('position-10');
	});
});

const third: Session = {
	id: 'third',
	number: 3,
	date: '2026-12-25',
	title: null,
	asks_from: '2026-12-26T15:00:00.000Z'
};
const inn = {
	id: 'inn',
	list_id: 'places',
	title: 'The Bitter Cup',
	summary: '',
	parent_id: null,
	latest_session_number: 3,
	journal: [entry(3, 'Closed.')]
};
const added = (session_started = false) => {
	const body: AddedText = { position: 'p', data: inn, session: third, session_started };
	return Response.json(body, { status: 201 });
};
const lost = () => Promise.reject(new TypeError('connection lost'));

/** A text typed, a save of it that names session 3 unless told otherwise, and what each request held. */
function typed(text: string, ...answers: (() => Response | Promise<Response>)[]) {
	const sent: TextToAdd[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			sent.push((await request.json()) as TextToAdd);
			const answer = answers[sent.length - 1];
			if (!answer) throw new Error('one request more than the test expects');
			return answer();
		}
	});
	const unsaved = new UnsavedText();
	unsaved.text = text;
	const save = (session: Parameters<UnsavedText['save']>[3] = into('third')) =>
		unsaved.save(api, 'salt-road', 'inn', session);
	return { unsaved, sent, save };
}

const into = (session_id: string) => () => Promise.resolve({ session_id });
const starting = () => Promise.resolve({ start: { follows: 'second', date: '2026-12-25' } });

describe('a text that is not saved yet', { tags: ['small'] }, () => {
	it('is saved as typed, leaves the field empty, and says which session it went into', async () => {
		const { unsaved, sent, save } = typed('Closed.\nAgain. ', () => added());

		expect(await save()).toMatchObject({ data: inn });

		expect(sent).toMatchObject([{ text: 'Closed.\nAgain. ', session_id: 'third' }]);
		expect(unsaved.text).toBe('');
		expect(unsaved.added).toMatchObject({ session: { number: 3 }, wasThere: false });
		expect(unsaved.saving).toBe(false);
	});

	it.each([
		['this start made', true, false],
		['someone else had started', false, true]
	])('tells a session %s from the other', async (_, started, wasThere) => {
		const { unsaved, save } = typed('Closed.', () => added(started));

		await save(starting);

		expect(unsaved.added).toMatchObject({ session: { number: 3 }, wasThere });
	});

	it('sends the very same request again after a lost answer, whatever session a new one would name', async () => {
		const { unsaved, sent, save } = typed('Closed.', lost, () => added());

		expect(await save(starting)).toBeUndefined();
		expect(unsaved.problem).toMatchObject({ reason: 'unreachable' });
		expect([unsaved.text, unsaved.repeats]).toEqual(['Closed.', true]);
		await save(into('fourth'));

		expect(sent[1]).toEqual(sent[0]);
		expect(unsaved.repeats).toBe(false);
	});

	it('sends the very same request again once the campaign that refused it is brought back', async () => {
		const { unsaved, sent, save } = typed('Closed.', lost, campaignArchived, () => added());
		await save();

		await save();
		expect(unsaved.problem).toMatchObject({ reason: 'campaign-archived' });
		expect([unsaved.text, unsaved.retries]).toEqual(['Closed.', true]);
		await save(into('fourth'));

		expect(sent[2]).toEqual(sent[0]);
		expect(unsaved.text).toBe('');
	});

	it('keeps its request_id when it is edited, until it learns that the first try was saved', async () => {
		const { unsaved, sent, save } = typed(
			'Closed.',
			lost,
			() => savedBefore(inn),
			() => added()
		);
		await save();
		unsaved.text = 'Closed for good.';
		expect(unsaved.repeats).toBe(false);

		await save(into('fourth'));
		expect(unsaved.problem).toMatchObject({ reason: 'saved-before', saved: inn });
		expect(unsaved.text).toBe('Closed for good.');
		await save(into('fourth'));

		const [first, edited, another] = sent;
		expect(edited).toEqual({
			request_id: first?.request_id,
			text: 'Closed for good.',
			session_id: 'fourth'
		});
		expect(another?.request_id).not.toBe(first?.request_id);
	});

	describe('once an earlier try did arrive', () => {
		const holding = (text: string) => () =>
			savedBefore({ ...inn, journal: [entry(2, 'Open.'), entry(3, text)] });
		/** Three texts under one request, of which the answers to the first two were lost. */
		async function thirdRefused(journal: string, first = 'Dark.', second = 'Dark by nine.') {
			const texts = typed(first, lost, lost, holding(journal), lost);
			await texts.save();
			texts.unsaved.text = second;
			await texts.save();
			texts.unsaved.text = 'Dark by ten.';
			await texts.save();
			return texts;
		}

		it.each([
			['the first', 'Closed.\n\nDark.\n\nBar shut.', 'Dark.'],
			['the second', 'Dark by nine.', 'Dark by nine.'],
			['none that it knows of', 'Dark at dawn.', undefined]
		])('tells from the journal that it was %s of several', async (_, journal, saved) => {
			const { unsaved } = await thirdRefused(journal);

			expect(unsaved.choice).toEqual({ saved, isSame: false });
		});

		it('takes the longer of two that begin alike', async () => {
			const { unsaved } = await thirdRefused('Dark.\n\nBar shut.', 'Dark.', 'Dark.\n\nBar shut.');

			expect(unsaved.choice?.saved).toBe('Dark.\n\nBar shut.');
		});

		it('has nothing to choose of the same words, whatever blanks stand around them', async () => {
			const { unsaved } = await thirdRefused('Dark.');

			unsaved.text = ' Dark.\n';

			expect(unsaved.choice).toEqual({ saved: 'Dark.', isSame: true });
		});

		it('asks once: a save that fails after the choice is sent again as the same request', async () => {
			const { unsaved, sent, save } = await thirdRefused('Dark.');

			expect(unsaved.addToo()).toBe(true);
			await save();

			expect(unsaved.choice).toBeUndefined();
			expect(unsaved.problem).toMatchObject({ reason: 'unreachable' });
			expect([unsaved.text, unsaved.repeats]).toEqual(['Dark by ten.', true]);
			// It may be in the journal twice over by now, so it goes nowhere else.
			expect(unsaved.mayHaveArrived).toBe(true);
			expect(sent[3]?.request_id).not.toBe(sent[2]?.request_id);
		});

		it('leaves nothing of it when it is thrown away', async () => {
			const { unsaved, sent } = await thirdRefused('Dark.');

			expect(unsaved.leave()).toBe(true);

			expect([unsaved.text, unsaved.choice, unsaved.mayHaveArrived]).toEqual([
				'',
				undefined,
				false
			]);
			expect(sent).toHaveLength(3);
		});
	});

	describe('once its entry was removed after an earlier try did arrive', () => {
		it('stays as it is typed, and goes again only as another request, for a session asked anew', async () => {
			const { unsaved, sent, save } = typed('Closed.', lost, savedAndRemoved, () => added());
			await save(into('third'));

			await save();

			expect(unsaved.problem).toMatchObject({ reason: 'saved-and-removed' });
			expect([unsaved.text, unsaved.removed]).toEqual(['Closed.', true]);
			expect([unsaved.repeats, unsaved.retries, unsaved.tried]).toEqual([false, false, false]);
			// It is in no journal, so it may go into another one.
			expect([unsaved.mayHaveArrived, unsaved.choice]).toEqual([false, undefined]);
			await save(into('fourth'));
			expect(sent[1]).toEqual(sent[0]);
			expect(sent[2]).toMatchObject({ text: 'Closed.', session_id: 'fourth' });
			expect(sent[2]?.request_id).not.toBe(sent[0]?.request_id);
			expect([unsaved.text, unsaved.removed]).toEqual(['', false]);
		});

		it('keeps what was typed on during the save', async () => {
			const answer = Promise.withResolvers<Response>();
			const { unsaved, save } = typed('Closed.', lost, () => answer.promise);
			await save();
			const again = save();
			unsaved.text = 'Closed. And dark.';

			answer.resolve(savedAndRemoved());
			await again;

			expect([unsaved.text, unsaved.removed]).toEqual(['Closed. And dark.', true]);
		});

		it('is a text like any other once the next try gets no answer', async () => {
			const { unsaved, sent, save } = typed('Closed.', lost, savedAndRemoved, lost, () => added());
			await save();
			await save();

			await save();

			expect([unsaved.removed, unsaved.retries, unsaved.mayHaveArrived]).toEqual([
				false,
				true,
				true
			]);
			await save();
			expect(sent[3]).toEqual(sent[2]);
		});

		it('says nothing of the next text once this one is emptied', async () => {
			const { unsaved, save } = typed('Closed.', lost, savedAndRemoved);
			await save();
			await save();

			unsaved.text = '';
			unsaved.text = 'Open.';

			expect([unsaved.removed, unsaved.problem]).toEqual([false, undefined]);
		});
	});

	it('gives the next text another request_id', async () => {
		const { unsaved, sent, save } = typed(
			'Closed.',
			() => added(),
			() => added()
		);
		await save();
		unsaved.text = 'Closed.';

		await save();

		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it.each([
		['the campaign has moved on', () => sessionMovedOn(third), 'session-moved-on'],
		['its session is not there', noSuchSession, 'no-such-session']
	])('names another session with the same request_id once %s', async (_, refusal, reason) => {
		const { unsaved, sent, save } = typed('Closed.', refusal, () => added());
		await save(starting);
		expect(unsaved.problem).toMatchObject({ reason });
		expect(unsaved.repeats).toBe(false);

		await save(into('third'));

		expect(sent[1]).toEqual({
			request_id: sent[0]?.request_id,
			text: 'Closed.',
			session_id: 'third'
		});
	});

	describe('once the user says which session it goes into', () => {
		const nobodySaid = () => Promise.resolve(undefined);

		it.each([
			['the campaign had moved on', () => sessionMovedOn(third)],
			['its session was not there', noSuchSession]
		])('is a text that was not tried when %s, under the same request_id', async (_, refusal) => {
			const { unsaved, sent, save } = typed('Closed.', refusal, () => added());
			await save(starting);

			unsaved.settleSession();

			expect([unsaved.problem, unsaved.tried, unsaved.retries]).toEqual([undefined, false, false]);
			expect(unsaved.text).toBe('Closed.');
			await save();
			expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
		});

		it('is that too when the refusal was followed by a save that asked which', async () => {
			const { unsaved, save } = typed('Closed.', () => sessionMovedOn(third));
			await save(starting);
			await save(nobodySaid);

			unsaved.settleSession();

			expect([unsaved.problem, unsaved.tried]).toEqual([undefined, false]);
		});

		it('still has an earlier try that was not confirmed, which a save that asked which says nothing of', async () => {
			const { unsaved, sent, save } = typed('Closed.', lost, () => added());
			await save();
			unsaved.text = 'Closed again.';
			await save(nobodySaid);

			unsaved.settleSession();

			expect([unsaved.problem, unsaved.tried, unsaved.mayHaveArrived]).toEqual([
				undefined,
				true,
				true
			]);
			await save();
			expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
		});

		it('is still not saved for any other reason', async () => {
			const { unsaved, save } = typed('Closed.', lost);
			await save();

			unsaved.settleSession();

			expect(unsaved.problem).toMatchObject({ reason: 'unreachable' });
			expect([unsaved.tried, unsaved.repeats]).toEqual([true, true]);
		});
	});

	it('keeps a text that mentions what is not there, to be changed and not sent as it was', async () => {
		const { unsaved, sent, save } = typed('Ask @[e:gone].', noSuchMention, () => added());

		await save();

		expect(unsaved.problem).toMatchObject({ reason: 'no-such-mention' });
		expect(unsaved.text).toBe('Ask @[e:gone].');
		expect([unsaved.retries, unsaved.mayHaveArrived]).toEqual([false, false]);
		unsaved.text = 'Ask.';
		await save();
		expect(sent[1]).toMatchObject({ request_id: sent[0]?.request_id, text: 'Ask.' });
		expect(unsaved.text).toBe('');
	});

	it('is not sent while the user has yet to say which session it goes into', async () => {
		const { unsaved, sent, save } = typed('Closed.');

		expect(await save(() => Promise.resolve(undefined))).toBeUndefined();

		expect(sent).toEqual([]);
		expect(unsaved.problem).toEqual({ reason: 'which-session' });
		expect([unsaved.text, unsaved.saving]).toEqual(['Closed.', false]);
	});

	it.each([
		['after it stays', 'Closed. \n\nAnd dark.', 'And dark.'],
		['in it keeps all of it', 'Closed again.', 'Closed again.']
	])('is saved once when asked twice, and what is typed meanwhile %s', async (_, now, left) => {
		const answer = Promise.withResolvers<Response>();
		const { unsaved, sent, save } = typed('Closed.', () => answer.promise);
		const first = save();
		expect(unsaved.saving).toBe(true);
		expect(await save()).toBeUndefined();

		unsaved.text = now;
		answer.resolve(added());
		await first;

		expect(sent).toHaveLength(1);
		expect(unsaved.text).toBe(left);
	});
});

describe('a text that makes the entity it mentions', { tags: ['small'] }, () => {
	const dam = newMention('places', 'The Dam');
	const made = [{ key: '1', list_id: 'places', title: 'The Dam' }];
	/** An entry with these words, which mention the dam that was made. */
	const saying = (text: string, title = 'The Dam') => ({
		...entry(3, text),
		mentioned_entities: [{ id: 'dam', title }]
	});
	const answering =
		(text: string, status = 201) =>
		() =>
			Response.json(
				{
					position: 'p',
					data: { ...inn, journal: [saying(text)] },
					session: third,
					session_started: false
				},
				{ status }
			);
	const entity = (id: string) => ({
		id,
		list_id: 'places',
		title: 'The Dam',
		summary: '',
		parent_id: null,
		latest_session_number: null
	});

	/** A text typed, as `typed` has it, on a server that also gives these entities, or no answer about them. */
	function typedNear(
		text: string,
		answers: (() => Response | Promise<Response>)[],
		entities: () => string[] | undefined = () => undefined
	) {
		const sent: TextToAdd[] = [];
		const api = createApi({
			baseUrl: 'http://api.test',
			fetch: async (request) => {
				if (request.method === 'GET') {
					const found = entities();
					return found ? Response.json({ position: 'p', data: found.map(entity) }) : lost();
				}
				sent.push((await request.json()) as TextToAdd);
				const answer = answers[sent.length - 1];
				if (!answer) throw new Error('one request more than the test expects');
				return answer();
			}
		});
		const unsaved = new UnsavedText();
		unsaved.text = text;
		return { unsaved, sent, save: () => unsaved.save(api, 'salt-road', 'inn', into('third')) };
	}

	it('is sent the very same again after a lost answer', async () => {
		const { unsaved, sent, save } = typedNear(`At ${dam}.`, [lost, answering('At @[e:dam].', 200)]);

		await save();
		expect(unsaved.repeats).toBe(true);
		await save();

		expect(sent[0]).toMatchObject({ text: 'At @[new:1].', new_entities: made });
		expect(sent[1]).toEqual(sent[0]);
		expect(unsaved.text).toBe('');
	});

	it('makes nothing again of what was typed on during the save', async () => {
		const answer = Promise.withResolvers<Response>();
		const { unsaved, sent, save } = typedNear(`At ${dam}.`, [
			() => answer.promise,
			answering('It leaks.')
		]);
		const first = save();
		unsaved.text = `At ${dam}. ${dam} leaks, says ${newMention('people', 'Bram')}.`;

		answer.resolve(answering('At @[e:dam].')());
		await first;
		await save();

		expect(sent[1]).toMatchObject({
			text: '@[e:dam] leaks, says @[new:1].',
			new_entities: [{ key: '1', list_id: 'people', title: 'Bram' }]
		});
	});

	it('leaves plain letters, and says so, where the entry no longer tells what it made', async () => {
		const answer = Promise.withResolvers<Response>();
		const { unsaved, save } = typedNear(`At ${dam}.`, [() => answer.promise]);
		const first = save();
		unsaved.text = `At ${dam}. ${dam} leaks.`;

		answer.resolve(answering('Near @[e:dam].', 200)());
		await first;

		expect(unsaved.text).toBe('@The Dam leaks.');
		expect(unsaved.unlinked).toEqual(['The Dam']);
		unsaved.text = 'It leaks.';
		expect(unsaved.unlinked).toEqual([]);
	});

	it('makes nothing again once an earlier try did arrive and its words are in the journal', async () => {
		const { unsaved, sent, save } = typedNear(`At ${dam}.`, [
			lost,
			() => savedBefore({ ...inn, journal: [saying('At @[e:dam].')] }),
			answering('At @[e:dam] again.')
		]);
		await save();
		unsaved.text = `At ${dam} again.`;
		await save();

		// Both by the entity's id, for whoever chooses between them.
		expect(unsaved.choice?.isSame).toBe(false);
		expect(asSent(unsaved.choice?.saved ?? '')).toEqual({ text: 'At @[e:dam].' });
		unsaved.addToo();
		await save();

		expect(sent[2]).toMatchObject({ text: 'At @[e:dam] again.' });
		expect(sent[2]).not.toHaveProperty('new_entities');
	});

	it('has nothing to choose when only the capitals of the name were changed after an earlier try', async () => {
		const { unsaved, save } = typedNear(`At ${dam}.`, [
			lost,
			() => savedBefore({ ...inn, journal: [saying('At @[e:dam].')] })
		]);
		await save();
		unsaved.text = `At ${newMention('places', 'the dam')}.`;
		await save();

		expect(unsaved.choice).toEqual({ saved: unsaved.text, isSame: true });
		expect(asSent(unsaved.text)).toEqual({ text: 'At @[e:dam].' });
	});

	it('still makes the entity when the try that arrived did not mention it', async () => {
		const { unsaved, sent, save } = typedNear('Dark.', [
			lost,
			() => savedBefore({ ...inn, journal: [entry(3, 'Dark.')] }),
			answering('At @[e:dam].')
		]);
		await save();
		unsaved.text = `At ${dam}.`;
		await save();
		unsaved.addToo();

		await save();

		expect(sent[2]).toMatchObject({ text: 'At @[new:1].', new_entities: made });
	});

	describe('and whose entry no longer has its words', () => {
		const refusals = [
			['was removed', savedAndRemoved, 'saved-and-removed'],
			['was corrected', () => savedBefore({ ...inn, journal: [entry(3, 'Gone.')] }), 'saved-before']
		] as const;

		it.each(refusals)(
			'is about the entity that is there, once its entry %s',
			async (_, refusal) => {
				const { unsaved, sent, save } = typedNear(
					`At ${dam}.`,
					[lost, refusal, answering('At @[e:dam].')],
					() => ['dam']
				);
				await save();
				await save();
				unsaved.addToo();

				await save();

				expect(sent[2]).toMatchObject({ text: 'At @[e:dam].' });
				expect(sent[2]).not.toHaveProperty('new_entities');
				expect(sent[2]?.request_id).not.toBe(sent[0]?.request_id);
			}
		);

		it.each(refusals)(
			'has plain letters and says so when two entities fit, once its entry %s',
			async (_, refusal) => {
				const { unsaved, save } = typedNear(`At ${dam}.`, [lost, refusal], () => ['dam', 'other']);
				await save();
				await save();

				expect([unsaved.text, unsaved.unlinked]).toEqual(['At @The Dam.', ['The Dam']]);
			}
		);

		it.each(refusals)(
			'is not confirmed while the server does not say what is there, once its entry %s',
			async (_, refusal, reason) => {
				let known: string[] | undefined = undefined;
				const { unsaved, sent, save } = typedNear(
					`At ${dam}.`,
					[lost, refusal, refusal],
					() => known
				);
				await save();
				await save();
				expect(unsaved.problem).toMatchObject({ reason: 'unreachable' });
				expect([unsaved.text, unsaved.repeats]).toEqual([`At ${dam}.`, true]);
				known = ['dam'];

				await save();

				expect(sent[2]).toEqual(sent[0]);
				expect(unsaved.problem).toMatchObject({ reason });
				expect(asSent(unsaved.text)).toEqual({ text: 'At @[e:dam].' });
			}
		);

		it('has plain letters when it was removed and no entity fits any more, since it was made', async () => {
			const { unsaved, save } = typedNear(`At ${dam}.`, [lost, savedAndRemoved], () => []);
			await save();
			await save();

			expect([unsaved.text, unsaved.unlinked]).toEqual(['At @The Dam.', ['The Dam']]);
		});

		it('still makes the entity when none fits and another try may have been the one', async () => {
			const { unsaved, sent, save } = typedNear(
				'Dark.',
				[
					lost,
					() => savedBefore({ ...inn, journal: [entry(3, 'Gone.')] }),
					answering('At @[e:dam].')
				],
				() => []
			);
			await save();
			unsaved.text = `At ${dam}.`;
			await save();
			unsaved.addToo();

			await save();

			expect(sent[2]).toMatchObject({ text: 'At @[new:1].', new_entities: made });
		});
	});

	it('is kept, and not sent as it was, when the campaign has no such list', async () => {
		const { unsaved, save } = typedNear(`At ${dam}.`, [noSuchList]);

		await save();

		expect(unsaved.problem).toMatchObject({ reason: 'no-such-list' });
		expect(unsaved.text).toBe(`At ${dam}.`);
		expect([unsaved.retries, unsaved.mayHaveArrived]).toEqual([false, false]);
	});
});
