// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { entry } from '../../tests/support/campaign.ts';
import {
	noSuchEntity,
	noSuchMention,
	noSuchSession,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../tests/support/problems.ts';
import { createApi, type EntityToAdd } from './api/client.ts';
import { UnsavedEntity } from './new-entity.svelte.ts';
import { asSent, newMention } from './new-mentions.ts';

const session13 = {
	id: 'session-13',
	number: 13,
	date: '2026-12-19',
	title: null,
	asks_from: '2026-12-20T16:00:00.000Z'
};
const inSession13 = () => Promise.resolve({ session_id: session13.id });

/** An API whose server gives these answers in turn, and what each request held. */
function answeringInTurn(...answers: (() => Response | Promise<Response>)[]) {
	const sent: EntityToAdd[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			// A read is counted too, and has no body.
			sent.push(JSON.parse((await request.text()) || '{}') as EntityToAdd);
			const answer = answers[sent.length - 1];
			if (!answer) throw new Error('one request more than the test expects');
			return answer();
		}
	});
	return { api, sent };
}

const lost = () => Promise.reject(new TypeError('connection lost'));
const mill = {
	id: 'mill',
	list_id: 'places',
	title: 'The Old Mill',
	summary: '',
	parent_id: null,
	latest_session_number: null,
	journal: []
};
const millWithEntry = { ...mill, journal: [entry(13, 'Empty.\nSince the flood.')] };
/** The answer to the mill being added, without a first entry or with one in session 13. */
const added = (session: typeof session13 | null = null, started = false) =>
	Response.json(
		{ position: 'p', data: session ? millWithEntry : mill, session, session_started: started },
		{ status: 201 }
	);
const saved = { entity: mill, session: null, wasThere: false, entryRemoved: false };

function oldMill(): UnsavedEntity {
	const entity = new UnsavedEntity('places');
	entity.title = 'The Old Mill';
	return entity;
}

describe('an entity that is not saved yet', { tags: ['small'] }, () => {
	it('is saved with its title and list, and gives the entity the server then has', async () => {
		const { api, sent } = answeringInTurn(() => added());
		const entity = oldMill();

		expect(await entity.save(api, 'salt-road', inSession13)).toEqual(saved);

		expect(sent).toMatchObject([{ list_id: 'places', title: 'The Old Mill', summary: '' }]);
		// Null is refused, and so is a blank one.
		expect(sent[0]).not.toHaveProperty('first_entry');
		expect(entity.saving).toBe(false);
		expect(entity.problem).toBeUndefined();
	});

	it('sends the very same request again after a lost answer, so nothing is added twice', async () => {
		const { api, sent } = answeringInTurn(lost, () => added());
		const entity = oldMill();

		expect(await entity.save(api, 'salt-road', inSession13)).toBeUndefined();
		expect(entity.problem).toMatchObject({ reason: 'unreachable' });
		expect(entity.title).toBe('The Old Mill');
		expect(await entity.save(api, 'salt-road', inSession13)).toEqual(saved);

		expect(sent[1]).toEqual(sent[0]);
	});

	it('keeps its request_id when it is edited, until it learns that the first try was saved', async () => {
		const { api, sent } = answeringInTurn(
			lost,
			() => savedBefore(mill),
			() => added()
		);
		const entity = oldMill();
		await entity.save(api, 'salt-road', inSession13);
		entity.title = 'The Older Mill';

		await entity.save(api, 'salt-road', inSession13);
		expect(entity.problem).toMatchObject({ reason: 'saved-before', saved: mill });
		await entity.save(api, 'salt-road', inSession13);

		const [first, edited, another] = sent;
		expect(edited?.title).toBe('The Older Mill');
		expect(edited?.request_id).toBe(first?.request_id);
		expect(another?.request_id).not.toBe(first?.request_id);
	});

	it('goes as another request once an earlier try was saved in a campaign the user is not part of', async () => {
		const { api, sent } = answeringInTurn(
			lost,
			() => savedBefore(null),
			() => added()
		);
		const entity = oldMill();
		await entity.save(api, 'salt-road', inSession13);
		entity.list = 'ruins';

		expect(await entity.save(api, 'glass-coast', inSession13)).toBeUndefined();

		expect(entity.problem).toMatchObject({ reason: 'saved-elsewhere' });
		expect(entity.choice).toBeUndefined();
		expect(entity.mayHaveArrived).toBe(false);
		expect(await entity.save(api, 'glass-coast', inSession13)).toEqual(saved);
		const [first, refused, another] = sent;
		expect(refused?.request_id).toBe(first?.request_id);
		expect(another).toEqual({ ...refused, request_id: another?.request_id });
		expect(another?.request_id).not.toBe(first?.request_id);
	});

	describe('once an earlier try did add it', () => {
		const journal = [
			{
				id: 'e',
				session_id: 's',
				session_number: 13,
				text: 'Empty.',
				mentioned_entities: [],
				written_by: []
			}
		];

		/** The Old Mill sent without a first entry and then with one, both answers lost; a third, changed again, is refused. */
		async function thirdRefused(arrived: { title?: string; journal: typeof journal }) {
			const { api } = answeringInTurn(lost, lost, () => savedBefore({ ...mill, ...arrived }));
			const entity = oldMill();
			await entity.save(api, 'salt-road', inSession13);
			entity.entry = 'Empty.';
			await entity.save(api, 'salt-road', inSession13);
			entity.title = 'The Older Mill';
			await entity.save(api, 'salt-road', inSession13);
			return entity;
		}

		it.each([
			['the one without a first entry', [], ''],
			['the one with it', journal, 'Empty.']
		])('tells that it was %s', async (_, written, entry) => {
			const { choice } = await thirdRefused({ journal: written });

			expect(choice).toEqual({
				title: 'The Old Mill',
				saved: { title: 'The Old Mill', list: 'places', entry },
				isSame: false
			});
		});

		it('claims no more than its title once that is not one that was sent', async () => {
			const { choice } = await thirdRefused({ title: 'The Mill', journal });

			expect(choice).toEqual({ title: 'The Mill', saved: undefined, isSame: false });
		});

		it('has nothing to choose once all of it is typed again, and does have in another list', async () => {
			const entity = await thirdRefused({ journal });

			entity.title = 'The Old Mill ';
			expect(entity.choice?.isSame).toBe(true);
			entity.list = 'quests';

			expect(entity.choice?.isSame).toBe(false);
		});
	});

	it('is saved once when it is asked twice at a time', async () => {
		const answer = Promise.withResolvers<Response>();
		const { api, sent } = answeringInTurn(() => answer.promise);
		const entity = oldMill();

		const first = entity.save(api, 'salt-road', inSession13);
		expect(entity.saving).toBe(true);
		expect(await entity.save(api, 'salt-road', inSession13)).toBeUndefined();
		answer.resolve(added());

		expect(await first).toEqual(saved);
		expect(sent).toHaveLength(1);
	});

	it('has a request_id of its own', async () => {
		const { api, sent } = answeringInTurn(
			() => added(),
			() => added()
		);

		await oldMill().save(api, 'salt-road', inSession13);
		await oldMill().save(api, 'salt-road', inSession13);

		expect(sent[0]?.request_id).not.toBe(sent[1]?.request_id);
	});

	describe('with a first entry', () => {
		function withEntry(): UnsavedEntity {
			const entity = oldMill();
			entity.entry = 'Empty.\nSince the flood.';
			return entity;
		}
		const asking = () => vi.fn(inSession13);

		it('sends the entry as it is typed, for the session it is told, and says where it went', async () => {
			const { api, sent } = answeringInTurn(() => added(session13));

			expect(await withEntry().save(api, 'salt-road', inSession13)).toEqual({
				entity: millWithEntry,
				session: session13,
				wasThere: false,
				entryRemoved: false
			});

			expect(sent[0]?.first_entry).toEqual({
				text: 'Empty.\nSince the flood.',
				session_id: 'session-13'
			});
		});

		it('says that it is gone when a try whose answer was lost had arrived and it was removed since', async () => {
			// Session 12 has an entry by now, which is another one.
			const now = { ...mill, journal: [entry(12, 'Seen from afar.')] };
			const { api } = answeringInTurn(lost, () =>
				Response.json({ position: 'p', data: now, session: session13, session_started: false })
			);
			const entity = withEntry();
			await entity.save(api, 'salt-road', inSession13);

			expect(await entity.save(api, 'salt-road', inSession13)).toMatchObject({
				entity: { id: 'mill' },
				entryRemoved: true
			});
		});

		it('leaves out a blank one, and asks for no session then', async () => {
			const { api, sent } = answeringInTurn(() => added());
			const entity = withEntry();
			entity.entry = ' \n';
			const session = asking();

			await entity.save(api, 'salt-road', session);

			expect(sent[0]).not.toHaveProperty('first_entry');
			expect(session).not.toHaveBeenCalled();
		});

		it.each([
			['had been started already', false, true],
			['was started with it', true, false]
		])('says whether the session it was to start %s', async (_, started, wasThere) => {
			const { api } = answeringInTurn(() => added(session13, started));
			const start = { start: { follows: 'session-12', date: '2026-12-19' } };

			expect(await withEntry().save(api, 'salt-road', () => Promise.resolve(start))).toMatchObject({
				wasThere
			});
		});

		it('sends nothing while nobody has said which session it is for, and keeps the text', async () => {
			const { api, sent } = answeringInTurn();
			const entity = withEntry();

			expect(await entity.save(api, 'salt-road', () => Promise.resolve(undefined))).toBeUndefined();

			expect(sent).toEqual([]);
			expect(entity.problem).toEqual({ reason: 'which-session' });
			expect(entity.saving).toBe(false);
			expect(entity.entry).toBe('Empty.\nSince the flood.');
		});

		it('sends the same session again after a lost answer, without asking for it', async () => {
			const { api, sent } = answeringInTurn(lost, () => added(session13));
			const entity = withEntry();
			const session = asking();

			await entity.save(api, 'salt-road', session);
			expect(entity.sentFor).toMatchObject({ session_id: 'session-13' });
			await entity.save(api, 'salt-road', session);

			expect(session).toHaveBeenCalledOnce();
			expect(sent[1]).toEqual(sent[0]);
		});

		it.each<[string, (entity: UnsavedEntity) => void]>([
			['the title', (entity) => (entity.title = 'The Older Mill')],
			['the list', (entity) => (entity.list = 'quests')],
			['the first entry', (entity) => (entity.entry = 'Empty.')]
		])(
			'asks for the session again once %s is edited, under the same request_id',
			async (_, edit) => {
				const { api, sent } = answeringInTurn(lost, () => added(session13));
				const entity = withEntry();
				const session = asking();
				await entity.save(api, 'salt-road', session);

				edit(entity);
				expect(entity.sentFor).toBeUndefined();
				await entity.save(api, 'salt-road', session);

				expect(session).toHaveBeenCalledTimes(2);
				expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
			}
		);

		it.each([
			['the campaign has moved on', () => sessionMovedOn(session13)],
			['its session is gone', noSuchSession]
		])('asks for the session again when %s, under the same request_id', async (_, refusal) => {
			const { api, sent } = answeringInTurn(refusal, () => added(session13));
			const entity = withEntry();
			const session = asking();
			await entity.save(api, 'salt-road', session);

			expect(entity.sentFor).toBeUndefined();
			await entity.save(api, 'salt-road', session);

			expect(session).toHaveBeenCalledTimes(2);
			expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
		});

		describe('once the user says which session that goes into', () => {
			const nobodySaid = () => Promise.resolve(undefined);

			it.each([
				['the campaign had moved on', () => sessionMovedOn(session13)],
				['its session was gone', noSuchSession]
			])('is one that was not tried when %s, under the same request_id', async (_, refusal) => {
				const { api, sent } = answeringInTurn(refusal, () => added(session13));
				const entity = withEntry();
				await entity.save(api, 'salt-road', inSession13);

				entity.settleSession();

				expect([entity.problem, entity.tried, entity.retries]).toEqual([undefined, false, false]);
				await entity.save(api, 'salt-road', inSession13);
				expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
			});

			it('is that too when the refusal was followed by a save that asked which', async () => {
				const { api } = answeringInTurn(() => sessionMovedOn(session13));
				const entity = withEntry();
				await entity.save(api, 'salt-road', inSession13);
				await entity.save(api, 'salt-road', nobodySaid);

				entity.settleSession();

				expect([entity.problem, entity.tried]).toEqual([undefined, false]);
			});

			it('still has an earlier try that was not confirmed', async () => {
				const { api } = answeringInTurn(lost);
				const entity = withEntry();
				await entity.save(api, 'salt-road', inSession13);
				entity.entry = 'Empty again.';
				await entity.save(api, 'salt-road', nobodySaid);

				entity.settleSession();

				expect([entity.problem, entity.tried, entity.mayHaveArrived]).toEqual([
					undefined,
					true,
					true
				]);
			});

			it('is still not saved for any other reason', async () => {
				const { api } = answeringInTurn(lost);
				const entity = withEntry();
				await entity.save(api, 'salt-road', inSession13);

				entity.settleSession();

				expect(entity.problem).toMatchObject({ reason: 'unreachable' });
				expect(entity.tried).toBe(true);
			});
		});
	});

	it('keeps a first entry that mentions what is not there, to be changed and not sent as it was', async () => {
		const { api, sent } = answeringInTurn(noSuchMention, () => added(session13));
		const entity = oldMill();
		entity.entry = 'Ask @[e:gone].';

		await entity.save(api, 'salt-road', inSession13);

		expect(entity.problem).toMatchObject({ reason: 'no-such-mention' });
		expect([entity.title, entity.entry]).toEqual(['The Old Mill', 'Ask @[e:gone].']);
		expect([entity.retries, entity.mayHaveArrived]).toEqual([false, false]);
		entity.entry = 'Ask.';
		await entity.save(api, 'salt-road', inSession13);
		expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
	});

	describe('with a first entry that makes the entity it mentions', () => {
		const dam = newMention('places', 'The Dam');
		const theDam = {
			id: 'dam',
			list_id: 'places',
			title: 'The Dam',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};
		const written = {
			...entry(13, 'Near @[e:dam].'),
			mentioned_entities: [{ id: 'dam', title: 'The Dam' }]
		};
		const readingEntities =
			(...found: object[]) =>
			() =>
				Response.json({ position: 'p', data: found });

		/** The mill added near the dam, whose answer was lost, and once more under another title with these answers. */
		async function changedAfterLoss(...answers: (() => Response | Promise<Response>)[]) {
			const { api, sent } = answeringInTurn(lost, ...answers);
			const entity = oldMill();
			entity.entry = `Near ${dam}.`;
			await entity.save(api, 'salt-road', inSession13);
			entity.title = 'The Older Mill';
			const save = () => entity.save(api, 'salt-road', inSession13);
			await save();
			return { entity, sent, save };
		}

		it('is another entity about the same one, once an earlier try did arrive', async () => {
			const { entity, sent, save } = await changedAfterLoss(
				() => savedBefore({ ...mill, journal: [written] }),
				() => added(session13)
			);
			expect(entity.choice?.saved?.title).toBe('The Old Mill');
			expect(asSent(entity.choice?.saved?.entry ?? '')).toEqual({ text: 'Near @[e:dam].' });
			entity.addToo();

			await save();

			expect(sent[2]?.first_entry).toEqual({ text: 'Near @[e:dam].', session_id: 'session-13' });
		});

		it.each([
			['the entity that fits', [theDam], { text: 'Near @[e:dam].' }, []],
			[
				'plain letters when two fit',
				[theDam, { ...theDam, id: 'other' }],
				{ text: 'Near @The Dam.' },
				['The Dam']
			]
		])(
			'gets %s from the campaign once its entry is not in the journal',
			async (_, found, now, unlinked) => {
				const { entity } = await changedAfterLoss(
					() => savedBefore(mill),
					readingEntities(...found)
				);

				expect(asSent(entity.entry)).toEqual(now);
				expect(entity.unlinked).toEqual(unlinked);
				entity.entry = 'Near.';
				expect(entity.unlinked).toEqual([]);
			}
		);

		it('is not confirmed while the server does not say what is there', async () => {
			const { entity, sent, save } = await changedAfterLoss(
				() => savedBefore(mill),
				lost,
				() => savedBefore(mill),
				readingEntities(theDam)
			);
			expect(entity.problem).toMatchObject({ reason: 'unreachable' });
			expect([entity.retries, entity.choice]).toEqual([true, undefined]);

			await save();

			expect(sent[3]).toEqual(sent[1]);
			expect(entity.choice?.title).toBe('The Old Mill');
			expect(asSent(entity.entry)).toEqual({ text: 'Near @[e:dam].' });
		});
	});

	describe('when an entity that is there already is written on instead', () => {
		const inn = {
			id: 'inn',
			list_id: 'places',
			title: 'The Bitter Cup',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};
		/** An entity typed with a first entry, turned into writing on the inn. */
		function onInn() {
			const entity = oldMill();
			entity.entry = 'Empty.';
			entity.writeOn(inn);
			const text = entity.writingOn?.text;
			if (!text) throw new Error('it did not turn');
			return { entity, text };
		}

		it('has the first entry as the text, and takes the text back as the first entry', () => {
			const { entity, text } = onInn();
			expect(entity.writingOn?.entity).toBe(inn);
			expect(entity.toSave).toBe(text);
			expect(text.text).toBe('Empty.');
			text.text = 'Empty again.';

			entity.addInstead();

			expect(entity.toSave).toBe(entity);
			expect([entity.title, entity.list, entity.entry]).toEqual([
				'The Old Mill',
				'places',
				'Empty again.'
			]);
		});

		it('does not turn while it is being added itself, nor after that failed', async () => {
			const answer = Promise.withResolvers<Response>();
			const { api } = answeringInTurn(() => answer.promise);
			const entity = oldMill();
			const saving = entity.save(api, 'salt-road', inSession13);
			entity.writeOn(inn);
			expect(entity.writingOn).toBeUndefined();

			answer.reject(new TypeError('connection lost'));
			await saving;
			entity.writeOn(inn);

			expect(entity.canWriteOn).toBe(false);
			expect(entity.writingOn).toBeUndefined();
		});

		it('does not turn either once the user has said the session of a changed text, while the first try may have arrived', async () => {
			const { api } = answeringInTurn(lost);
			const entity = oldMill();
			await entity.save(api, 'salt-road', inSession13);
			entity.entry = 'Empty.';
			await entity.save(api, 'salt-road', () => Promise.resolve(undefined));
			entity.settleSession();

			entity.writeOn(inn);

			expect(entity.writingOn).toBeUndefined();
		});

		it('does not turn after an earlier try did arrive, also once the user has said the session of the next', async () => {
			const { api } = answeringInTurn(() => savedBefore(mill));
			const entity = oldMill();
			entity.entry = 'Empty.';
			await entity.save(api, 'salt-road', inSession13);
			await entity.save(api, 'salt-road', () => Promise.resolve(undefined));
			entity.settleSession();

			entity.writeOn(inn);

			expect(entity.writingOn).toBeUndefined();
		});

		it.each([
			['is refused for its session', () => sessionMovedOn(session13)],
			['has a lost answer', lost]
		])(
			'does not go back once an earlier try did arrive, also when the next one %s',
			async (_, next) => {
				const { api } = answeringInTurn(() => savedBefore({ ...inn, journal: [] }), next);
				const { entity, text } = onInn();
				await text.save(api, 'salt-road', 'inn', inSession13);
				expect(text.problem).toMatchObject({ reason: 'saved-before' });
				expect(entity.canAddInstead).toBe(false);

				await text.save(api, 'salt-road', 'inn', inSession13);

				expect(text.problem).not.toMatchObject({ reason: 'saved-before' });
				entity.addInstead();
				expect(entity.writingOn).toBeDefined();
			}
		);

		it('goes as a new entity, by another request, once the other entity is in a campaign the user is not part of', async () => {
			const { api, sent } = answeringInTurn(
				lost,
				() => savedBefore(null),
				() => added()
			);
			const { entity, text } = onInn();
			await text.save(api, 'salt-road', 'inn', inSession13);
			await text.save(api, 'glass-coast', 'inn', inSession13);

			entity.addInstead();

			expect(await entity.save(api, 'glass-coast', inSession13)).toEqual(saved);
			const [first, refused, another] = sent;
			expect(refused?.request_id).toBe(first?.request_id);
			expect(another?.first_entry?.text).toBe('Empty.');
			expect(another?.request_id).not.toBe(first?.request_id);
		});

		it.each([
			['a lost answer', lost, false],
			['the entity being gone', () => noSuchEntity(), true],
			['its session being gone', () => noSuchSession(), true],
			['a mention of what is not there', () => noSuchMention(), true],
			['its entry there being removed', () => savedAndRemoved(), true]
		])('after %s goes back only if the text cannot be in that journal', async (_, answer, goes) => {
			const { api } = answeringInTurn(answer);
			const { entity, text } = onInn();
			const saving = text.save(api, 'salt-road', 'inn', inSession13);
			entity.addInstead();
			expect(entity.writingOn).toBeDefined();
			await saving;

			entity.addInstead();

			expect(entity.writingOn === undefined).toBe(goes);
		});
	});
});
