// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of the sheet that adds an entity. What holds for every kept text is
// in kept-texts.test.ts; here is what the sheet has besides: several fields in one
// value, and a text for an entity that is there already.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entry } from '../../tests/support/campaign.ts';
import {
	noSuchEntity,
	noSuchList,
	notLoggedIn,
	savedBefore,
	sessionMovedOn
} from '../../tests/support/problems.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { createApi } from './api/client.ts';
import {
	KeptCorrections,
	KeptEntryCorrections,
	KeptSheets,
	KeptTexts,
	lastTyped
} from './kept-texts.svelte.ts';
import type { UnsavedEntity } from './new-entity.svelte.ts';

const NOW = new Date('2026-12-25T20:00:00Z');
const KEY = 'whatshisname.sheet.user-zoe.new';
const inn = {
	id: 'inn',
	list_id: 'places',
	title: 'The Bitter Cup',
	summary: 'The only inn.',
	parent_id: null,
	latest_session_number: 2
};
const ferry = { ...inn, id: 'ferry', title: 'The Cup Ferry' };

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (from: () => Storage = () => sessionStorage) => new KeptSheets(from);
/** What Zoë typed in the sheet of a page. */
const sheetOf = (page: KeptSheets) => page.ofUser('user-zoe');

/** Types the Old Mill with a first entry in the sheet of a page. */
function typeMill(page: KeptSheets): UnsavedEntity {
	const sheet = sheetOf(page);
	sheet.title = 'The Old Mill';
	sheet.list = 'places';
	sheet.entry = 'Empty.';
	return sheet;
}
/** The same, turned into writing on the inn. */
function writeOnInn(page: KeptSheets): UnsavedEntity {
	const sheet = typeMill(page);
	sheet.writeOn(inn);
	return sheet;
}

type Sent = { to: string | undefined } & Record<string, unknown>;

/** A server that takes everyone for `user`, answers each save with the next answer, and keeps what it is sent. */
function server(user: string, ...answers: (() => Response | Promise<Response>)[]) {
	const sent: Sent[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.url.endsWith('/api/me'))
				return Response.json({
					id: user,
					name: 'Someone',
					subject: 'subject',
					preferred_username: 'someone',
					is_admin: false,
					notebook_has_admin: false
				});
			const body = (await request.json()) as Record<string, unknown>;
			sent.push({ to: request.url.split('/salt-road/')[1], ...body });
			const answer = answers[sent.length - 1];
			if (!answer) throw new Error('one request more than the test expects');
			return answer();
		}
	});
	return { api, sent };
}
const third = { id: 'third', number: 3, date: '2026-12-25', title: null, asks_from: null };
const answered = () =>
	Response.json(
		{ position: 'p', data: { ...inn, journal: [] }, session: third, session_started: false },
		{ status: 201 }
	);
const lost = () => Promise.reject(new TypeError('connection lost'));
const intoThird = () => Promise.resolve({ session_id: 'third' });

/** Saves what a sheet holds, as the page does. */
const save = (sheet: UnsavedEntity, { api }: ReturnType<typeof server>) =>
	sheet.writingOn
		? sheet.saveText(api, 'salt-road', intoThird)
		: sheet.save(api, 'salt-road', intoThird);

describe('KeptSheets', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('gives a page loaded later all that was typed, from one value, and nobody else any of it', () => {
		typeMill(loaded());

		const later = loaded();
		later.refresh('user-zoe');
		const sheet = later.waitingFor('user-zoe');
		expect([sheet?.title, sheet?.list, sheet?.entry]).toEqual(['The Old Mill', 'places', 'Empty.']);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
		expect(JSON.parse(sessionStorage.getItem(KEY) ?? '')).toMatchObject({ typedAt: NOW.getTime() });
		later.refresh('user-joost');
		expect(later.waitingFor('user-joost')).toBeUndefined();
		expect(later.ofUser('user-joost').isBlank).toBe(true);
		expect(sessionStorage).toHaveLength(1);
	});

	it('brings a sheet back that writes on an entity, with the title and the list to go back to', () => {
		const written = writeOnInn(loaded()).writingOn;
		if (written) written.text.text = 'Dark.';

		const sheet = sheetOf(loaded());

		// Not the summary, which the sheet has no use for.
		expect(sheet.writingOn?.entity).toEqual({
			id: 'inn',
			list_id: 'places',
			title: 'The Bitter Cup',
			latest_session_number: 2
		});
		expect(sheet.writingOn?.text.text).toBe('Dark.');
		sheet.addInstead();
		const back = sheetOf(loaded());
		expect([back.writingOn, back.title, back.list, back.entry]).toEqual([
			undefined,
			'The Old Mill',
			'places',
			'Dark.'
		]);
	});

	it('remembers which panel it was opened beside, from the next input on', () => {
		const sheet = typeMill(loaded());
		expect(sheetOf(loaded()).beside).toBeUndefined();

		sheet.beside = 'inn';
		sheet.entry = 'Empty now.';

		expect(sheetOf(loaded()).beside).toBe('inn');
	});

	it('turns to an entity and back in one write each, so that no crash can part the text from where it goes', () => {
		const write = vi.fn<(value: string) => void>();
		const page = loaded(() =>
			Object.assign(full(sessionStorage), {
				setItem: (key: string, value: string) => {
					write(value);
					sessionStorage.setItem(key, value);
				}
			})
		);
		const sheet = typeMill(page);
		write.mockClear();

		sheet.writeOn(inn);
		expect(write).toHaveBeenCalledOnce();
		sheet.addInstead();

		expect(write).toHaveBeenCalledTimes(2);
	});

	it('keeps a title while the text for an entity is emptied, and nothing once all is', () => {
		const sheet = writeOnInn(loaded());
		if (sheet.writingOn) sheet.writingOn.text.text = '';

		expect(sheetOf(loaded()).title).toBe('The Old Mill');
		sheet.addInstead();
		sheet.title = ' ';

		expect(sessionStorage).toHaveLength(0);
	});

	describe.each([
		['an entity', typeMill, 'entities'],
		['a text for another entity', writeOnInn, 'entities/inn/journal/append']
	])('saving %s', (_, type, to) => {
		it('sends the very same request after a reload that came before the answer, and turns nowhere', async () => {
			const first = server('user-zoe', () => new Promise(() => undefined));
			void save(type(loaded()), first);
			await vi.waitFor(() => {
				expect(first.sent).toMatchObject([{ to }]);
			});

			const sheet = sheetOf(loaded());
			expect([sheet.canWriteOn, sheet.canAddInstead]).toEqual([false, false]);
			expect(sheet.toSave.retries).toBe(true);
			const second = server('user-zoe', answered);
			await save(sheet, second);

			expect(second.sent).toEqual(first.sent);
		});

		it('leaves nothing once it is saved, and starts afresh', async () => {
			const page = loaded();
			const { toSave } = type(page);

			await save(sheetOf(page), server('user-zoe', answered));
			// The sheet shows it until it has closed.
			expect(toSave.tried).toBe(false);
			expect(toSave.choice).toBeUndefined();
			page.letGoOf('user-zoe');

			expect(sessionStorage).toHaveLength(0);
			expect(page.waitingFor('user-zoe')).toBeUndefined();
			expect(sheetOf(page).isBlank).toBe(true);
			expect(sheetOf(page).writingOn).toBeUndefined();
		});

		it('leaves nothing once it is thrown away', () => {
			const page = loaded();

			type(page).discard();
			page.letGoOf('user-zoe');

			expect(sessionStorage).toHaveLength(0);
			expect(sheetOf(page).isBlank).toBe(true);
		});

		it('sends nothing as someone else, keeps it for who typed it, and says so until they are back', async () => {
			const page = loaded();
			const sheet = type(page);
			const joost = server('user-joost');

			expect(await save(sheet, joost)).toBeUndefined();

			expect(joost.sent).toEqual([]);
			expect(sheet.toSave.problem).toMatchObject({ reason: 'another-user' });
			expect(sheet.toSave.retries).toBe(false);
			expect(sheetOf(loaded()).toSave.mayHaveArrived).toBe(false);
			page.refresh('user-zoe');
			expect(sheet.toSave.problem).toBeUndefined();
		});

		it.each([
			['does not answer', lost],
			['says that the login has ended', () => Promise.resolve(notLoggedIn())]
		])(
			'counts nothing as sent when the server %s as it is asked who is logged in',
			async (__, me) => {
				const sheet = type(loaded());
				const api = createApi({ baseUrl: 'http://api.test', fetch: me });

				await save(sheet, { api, sent: [] });

				expect(sheet.toSave.retries).toBe(true);
				for (const each of [sheet, sheetOf(loaded())]) {
					expect(each.toSave.mayHaveArrived).toBe(false);
					expect(each.toSave.sentFor).toBeUndefined();
				}
			}
		);

		it.each([
			['had no answer', lost, false],
			['found the login ended', notLoggedIn, true],
			['was still asking who is logged in', () => new Promise<Response>(() => undefined), true]
		])('remembers after a reload that a save was tried that %s', async (__, answer, atOnce) => {
			const asked = vi.fn((request: Request) =>
				Promise.resolve(
					atOnce || !request.url.endsWith('/api/me')
						? answer()
						: Response.json({
								id: 'user-zoe',
								name: 'Zoë',
								subject: 's',
								preferred_username: 'zoe',
								is_admin: false,
								notebook_has_admin: false
							})
				)
			);
			const page = loaded();
			const never = type(page).toSave.tried;
			void save(sheetOf(page), {
				api: createApi({ baseUrl: 'http://api.test', fetch: asked }),
				sent: []
			});
			await vi.waitFor(() => {
				expect(asked).toHaveBeenCalledTimes(atOnce ? 1 : 2);
				expect(sheetOf(loaded()).toSave.tried).toBe(true);
			});

			const sheet = sheetOf(loaded());

			expect([never, sheet.toSave.retries]).toEqual([false, true]);
			await save(sheet, server('user-zoe', answered));
			expect(sessionStorage).toHaveLength(0);
		});

		it('says nothing of a try that never left the page once all is emptied', async () => {
			const sheet = type(loaded());
			await save(sheet, {
				api: createApi({ baseUrl: 'http://api.test', fetch: lost }),
				sent: []
			});
			const { toSave } = sheet;
			if (sheet.writingOn) sheet.writingOn.text.text = '';
			else {
				sheet.title = '';
				sheet.entry = '';
			}

			expect([toSave.tried, toSave.problem]).toEqual([false, undefined]);
		});

		it('is saved in a browser that has no room, and leaves nothing of what that kept before', async () => {
			type(loaded());
			const sheet = sheetOf(loaded(() => full(sessionStorage)));
			sheet.title = 'The Older Mill';
			expect(sheet.kept).toBe(false);
			const { api, sent } = server('user-zoe', answered);

			await save(sheet, { api, sent });

			expect(sent).toHaveLength(1);
			expect(sessionStorage).toHaveLength(0);
		});

		it('remembers after a reload that an earlier try did arrive, and turns nowhere', async () => {
			await save(
				type(loaded()),
				server('user-zoe', () => savedBefore({ ...inn, journal: [] }))
			);

			const sheet = sheetOf(loaded());

			expect(sheet.toSave.choice).toBeDefined();
			expect(sheet.toSave.retries).toBe(false);
			expect([sheet.canWriteOn, sheet.canAddInstead]).toEqual([false, false]);

			// Nor once the user chose to add it too, which is not to put it in two places.
			sheet.toSave.addToo();
			const later = sheetOf(loaded());
			expect(later.toSave.choice).toBeUndefined();
			expect([later.canWriteOn, later.canAddInstead]).toEqual([false, false]);
		});

		it('leaves nothing after a reload once the user threw theirs away', async () => {
			await save(
				type(loaded()),
				server('user-zoe', () => savedBefore({ ...inn, journal: [] }))
			);
			const sheet = sheetOf(loaded());
			expect(sheet.toSave.choice).toBeDefined();

			expect(sheet.leave()).toBe(true);

			expect(sessionStorage).toHaveLength(0);
		});

		it('throws nothing away that another tab typed since', async () => {
			const here = loaded();
			await save(
				type(here),
				server('user-zoe', () => savedBefore({ ...inn, journal: [] }))
			);
			const { toSave } = sheetOf(loaded());
			if ('title' in toSave) toSave.title = 'The Oldest Mill';
			else toSave.text = 'Dark by dawn.';

			expect(sheetOf(here).leave()).toBe(false);

			expect(sheetOf(here).toSave.choice).toBeDefined();
			expect(sessionStorage).toHaveLength(1);
		});

		it('saves nothing when another tab made something else of it, and shows that', async () => {
			const [here, there] = [loaded(), loaded()];
			const sheet = type(here);
			const other = sheetOf(there);
			if (other.writingOn) other.addInstead();
			else other.writeOn(ferry);
			const { api, sent } = server('user-zoe');

			expect(await save(sheet, { api, sent })).toBeUndefined();

			expect(sent).toEqual([]);
			expect(sheet.toSave.problem).toBeUndefined();
			expect(sheet.writingOn?.entity.id).toBe(other.writingOn?.entity.id);
			expect(sheet.hasText).toBe(true);
		});

		it('stays what it is while it is on its way, whatever another tab makes of it, with the words typed there', async () => {
			const [here, there] = [loaded(), loaded()];
			const sheet = type(here);
			const answer = Promise.withResolvers<Response>();
			const { api, sent } = server('user-zoe', () => answer.promise);
			const saving = save(sheet, { api, sent });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			const before = sheet.writingOn?.entity.id;
			// It has not heard that this one sent it.
			const other = sheetOf(there);
			sessionStorage.setItem(
				KEY,
				JSON.stringify({
					...(JSON.parse(sessionStorage.getItem(KEY) ?? '') as object),
					sent: undefined,
					entry: 'Empty. And dark.',
					writingOn: before
						? undefined
						: {
								entity: ferry,
								text: {
									text: 'Empty. And dark.',
									requestId: crypto.randomUUID(),
									arrived: false,
									typedAt: 1
								}
							}
				})
			);
			expect(other.title).toBe('The Old Mill');

			here.refresh('user-zoe');
			expect(sheet.writingOn?.entity.id).toBe(before);
			answer.reject(new TypeError('connection lost'));
			await saving;

			for (const each of [sheet, sheetOf(loaded())]) {
				expect(each.writingOn?.entity.id).toBe(before);
				expect(each.writingOn?.text.text ?? each.entry).toBe('Empty. And dark.');
				expect([each.toSave.mayHaveArrived, each.toSave.tried]).toEqual([true, true]);
				expect([each.canWriteOn, each.canAddInstead]).toEqual([false, false]);
			}
		});
	});

	it('keeps nothing of an earlier try with what is typed once the entity the user chose to add too is saved', async () => {
		const sheet = typeMill(loaded());
		sheet.entry = '';
		const mill = { ...inn, title: 'The Old Mill', journal: [] };
		const zoe = server('user-zoe', lost, () => savedBefore(mill), answered);
		await save(sheet, zoe);
		sheet.title = 'The Older Mill';
		await save(sheet, zoe);
		expect(sheet.choice?.saved).toBeDefined();
		sheet.addToo();
		await save(sheet, zoe);

		sheet.title = 'The Ferry';

		const kept = JSON.parse(sessionStorage.getItem(KEY) ?? '') as Record<string, unknown>;
		expect(kept).toMatchObject({ title: 'The Ferry' });
		for (const name of ['arrived', 'arrivedContent', 'chosen'])
			expect(kept).not.toHaveProperty(name);
	});

	it('sends the same request for an entity that is emptied after a lost answer and typed again', async () => {
		const page = loaded();
		const { api, sent } = server('user-zoe', lost, answered);
		const sheet = typeMill(page);
		await save(sheet, { api, sent });
		sheet.title = '';
		sheet.entry = '';
		expect(sessionStorage).toHaveLength(0);

		// As when ＋ opens the sheet again.
		await save(typeMill(page), { api, sent });

		expect(sent[1]).toEqual(sent[0]);
	});

	it('lets a text go elsewhere after a reload too once its entity is gone', async () => {
		await save(writeOnInn(loaded()), server('user-zoe', noSuchEntity));

		const sheet = sheetOf(loaded());

		expect(sheet.canAddInstead).toBe(true);
		expect(sheet.writingOn?.text.text).toBe('Empty.');
	});

	it('is another request once its list was refused, and the same one in a page loaded since', async () => {
		const sheet = typeMill(loaded());
		const first = server('user-zoe', noSuchList);
		await save(sheet, first);
		expect(sheet.retries).toBe(false);

		const later = sheetOf(loaded());
		later.list = 'quests';
		const second = server('user-zoe', answered);
		await save(later, second);

		expect(second.sent[0]).toMatchObject({
			list_id: 'quests',
			request_id: first.sent[0]?.['request_id']
		});
	});

	it('goes on for as long as the page lasts when the browser refuses', () => {
		const page = loaded(refused);
		page.refresh('user-zoe');
		const sheet = typeMill(page);

		expect(sheet.kept).toBe(false);
		expect(sheetOf(page)).toBe(sheet);
		expect(page.waitingFor('user-zoe')).toBe(sheet);
	});

	describe('with another tab', () => {
		it('tells that what arrived was the entity another tab sent meanwhile', async () => {
			const answer = Promise.withResolvers<Response>();
			const asked = Promise.withResolvers<undefined>();
			const sheet = typeMill(loaded());
			const intoThird = () => Promise.resolve({ session_id: 'third' });
			const here = server('user-zoe', () => {
				asked.resolve(undefined);
				return answer.promise;
			});
			const saving = sheet.save(here.api, 'salt-road', intoThird);
			await asked.promise;
			const other = sheetOf(loaded());
			other.title = 'The Older Mill';
			const there = server('user-zoe', () => Promise.reject(new TypeError('connection lost')));
			await other.save(there.api, 'salt-road', intoThird);

			const journal = [entry(3, 'Empty.')];
			answer.resolve(savedBefore({ ...inn, title: 'The Older Mill', journal }));
			await saving;

			expect(sheet.choice?.saved).toMatchObject({ title: 'The Older Mill', entry: 'Empty.' });
		});

		it('takes a try that another tab has under way for one that may arrive, once this one was refused for its session', async () => {
			const refusal = Promise.withResolvers<Response>();
			const sheet = typeMill(loaded());
			const here = server('user-zoe', () => refusal.promise);
			const refused = save(sheet, here);
			await vi.waitFor(() => {
				expect(here.sent).toHaveLength(1);
			});
			const other = sheetOf(loaded());
			other.title = 'The Older Mill';
			const there = server('user-zoe', () => new Promise(() => undefined));
			void save(other, there);
			await vi.waitFor(() => {
				expect(there.sent).toHaveLength(1);
			});

			refusal.resolve(sessionMovedOn(third));
			await refused;
			sheet.settleSession();

			// Its first entry could be in two journals if it could go to another entity now.
			expect([sheet.problem, sheet.tried, sheet.canWriteOn]).toEqual([undefined, true, false]);
			expect(sheetOf(loaded()).mayHaveArrived).toBe(true);
		});

		/** Expects a sheet to hold what the browser keeps, ready to be saved. */
		function expectAsKept(sheet: UnsavedEntity): void {
			const all = ({ title, entry, writingOn, toSave }: UnsavedEntity) => [
				[title, entry, writingOn?.entity.id, writingOn?.text.text],
				[toSave.saving, toSave.problem, toSave.mayHaveArrived]
			];
			expect(all(sheet)).toEqual(all(sheetOf(loaded())));
		}

		/** Two tabs, where the first hears of what the second does to the sheet. */
		function tabs() {
			const [here, there] = [loaded(), loaded()];
			const window = new FakeWindow();
			here.followTabs(window as unknown as Window);
			const sheet = sheetOf(here);
			const hear = () => {
				window.tell(KEY, sessionStorage.getItem(KEY));
			};
			return { here, there, sheet, window, hear };
		}

		it('follows what is typed there, a turn to an entity included, and that it was saved', async () => {
			const { here, there, sheet, hear } = tabs();
			const other = typeMill(there);
			hear();
			expect([sheet.title, sheet.entry]).toEqual(['The Old Mill', 'Empty.']);

			other.writeOn(inn);
			hear();
			const text = sheet.writingOn?.text;
			expect(text?.text).toBe('Empty.');
			if (other.writingOn) other.writingOn.text.text = 'Dark.';
			hear();
			// The same text all the while, which its field goes on showing.
			expect(sheet.writingOn?.text).toBe(text);
			expect(text?.text).toBe('Dark.');

			await save(other, server('user-zoe', answered));
			hear();
			expect(sheet.isBlank).toBe(true);
			expect(here.waitingFor('user-zoe')).toBeUndefined();
		});

		it('changes nothing under the hands of someone who types here, but has the latest as it is shown again', () => {
			const { here, there, window, hear } = tabs();
			const sheet = typeMill(here);
			window.focused = true;
			sheetOf(there).title = 'The Older Mill';

			hear();
			here.refresh('user-zoe');
			expect(sheet.title).toBe('The Old Mill');

			here.showAgain('user-zoe');
			expect(sheet.title).toBe('The Older Mill');
			sheet.entry = 'Dark.';
			expect(sheetOf(loaded()).title).toBe('The Older Mill');
		});

		it.each([
			['an entity', typeMill],
			['a text for another entity', writeOnInn]
		])('leaves what was typed there while %s was saved here', async (_, type) => {
			const { here, there } = tabs();
			const sheet = type(here);
			const answer = Promise.withResolvers<Response>();
			const { api, sent } = server('user-zoe', () => answer.promise);
			const saving = save(sheet, { api, sent });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			const other = sheetOf(there);
			if (other.writingOn) other.writingOn.text.text = 'Empty. And dark.';
			else other.entry = 'Empty. And dark.';

			answer.resolve(answered());
			expect(await saving).toBeDefined();
			here.letGoOf('user-zoe');

			const left = here.waitingFor('user-zoe');
			expect(left?.writingOn?.text.text ?? left?.entry).toMatch(/And dark\.$/);
		});

		describe.each([
			['an entity', typeMill],
			['a text for another entity', writeOnInn]
		])('that acts between Add and the sending of %s', (_, type) => {
			const acts: [string, (there: KeptSheets) => unknown][] = [
				[
					'threw it away',
					(there) => {
						sheetOf(there).discard();
					}
				],
				['saved it', (there) => save(sheetOf(there), server('user-zoe', answered))],
				[
					'began a next one',
					(there) => {
						sheetOf(there).discard();
						there.letGoOf('user-zoe');
						sheetOf(there).title = 'The Ferry';
					}
				],
				[
					'turned it',
					(there) => {
						const other = sheetOf(there);
						if (other.writingOn) other.addInstead();
						else other.writeOn(ferry);
					}
				]
			];

			it.each(acts)(
				'has nothing sent, and what is there shown, when it %s as the session was asked',
				async (__, act) => {
					for (const session of [{ session_id: 'third' }, undefined]) {
						const { here, there, hear } = tabs();
						const sheet = type(here);
						const { toSave } = sheet;
						const { api, sent } = server('user-zoe');
						const asked = async () => {
							await act(there);
							hear();
							return session;
						};

						const saved = sheet.writingOn
							? await sheet.saveText(api, 'salt-road', asked)
							: await sheet.save(api, 'salt-road', asked);

						expect([saved, sent]).toEqual([undefined, []]);
						expect([toSave.saving, toSave.problem]).toEqual([false, undefined]);
						expectAsKept(sheet);
						sessionStorage.clear();
					}
				}
			);

			it.each(acts)(
				'has nothing sent, and what is there shown, when it %s as the server was asked who is logged in',
				async (__, act) => {
					const { here, there, hear } = tabs();
					const sheet = type(here);
					const { toSave } = sheet;
					const sent: string[] = [];
					const api = createApi({
						baseUrl: 'http://api.test',
						fetch: async ({ url }) => {
							sent.push(new URL(url).pathname);
							await act(there);
							// Of anything but that it is gone this tab has not heard yet.
							if (sessionStorage.length === 0) hear();
							return Response.json({
								id: 'user-zoe',
								name: 'Zoë',
								subject: 'subject',
								preferred_username: 'zoe',
								is_admin: false,
								notebook_has_admin: false
							});
						}
					});

					expect(await save(sheet, { api, sent: [] })).toBeUndefined();

					expect(sent).toEqual(['/api/me']);
					expect([toSave.saving, toSave.problem]).toEqual([false, undefined]);
					expectAsKept(sheet);
				}
			);
		});

		it('counts an entity as never tried that was turned there as the server was asked who is logged in', async () => {
			const { here, there, sheet } = tabs();
			const other = typeMill(there);
			here.refresh('user-zoe');
			const sent: string[] = [];
			const api = createApi({
				baseUrl: 'http://api.test',
				fetch: ({ url }) => {
					sent.push(new URL(url).pathname);
					other.writeOn(ferry);
					return Promise.resolve(
						Response.json({
							id: 'user-zoe',
							name: 'Zoë',
							subject: 'subject',
							preferred_username: 'zoe',
							is_admin: false,
							notebook_has_admin: false
						})
					);
				}
			});

			expect(await save(sheet, { api, sent: [] })).toBeUndefined();
			sheet.addInstead();
			expect([sent, sheet.tried, sheet.retries]).toEqual([['/api/me'], false, false]);
		});

		it.each([
			['an entity', typeMill],
			['a text for another entity', writeOnInn]
		])(
			'sends %s all the same when it was saved there and someone types here, as the same request',
			async (_, type) => {
				const { here, there, window, hear } = tabs();
				const sheet = type(here);
				window.focused = true;
				const first = server('user-zoe', answered);
				await save(sheetOf(there), first);
				hear();
				const second = server('user-zoe', answered);

				expect(await save(sheet, second)).toBeDefined();

				expect(second.sent).toEqual(first.sent);
			}
		);

		it('is saved, and says so, when another tab saved the same and dropped it here meanwhile', async () => {
			const { here, there, hear } = tabs();
			const sheet = writeOnInn(here);
			const answer = Promise.withResolvers<Response>();
			const { api, sent } = server('user-zoe', () => answer.promise);
			const saving = save(sheet, { api, sent });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			await save(sheetOf(there), server('user-zoe', answered));
			hear();
			expect(sheet.isBlank).toBe(true);

			answer.resolve(answered());

			expect(await saving).toBeDefined();
			expect(sessionStorage).toHaveLength(0);
		});

		it('says nothing of a try that never left the page once the text was emptied there', async () => {
			const { there, sheet, hear } = tabs();
			writeOnInn(there);
			hear();
			await save(sheet, {
				api: createApi({ baseUrl: 'http://api.test', fetch: lost }),
				sent: []
			});
			const other = sheetOf(there).writingOn;
			there.showAgain('user-zoe');
			if (other) other.text.text = '';

			hear();

			const text = sheet.writingOn?.text;
			expect([text?.text, text?.tried, text?.problem]).toEqual(['', false, undefined]);
			// Nor of what is typed there next.
			if (other) other.text.text = 'Dark.';
			hear();
			expect([text?.text, text?.tried]).toEqual(['Dark.', false]);
		});

		it('still knows of a try that may have arrived once the text was emptied there, where that was not heard yet', async () => {
			const { there, sheet, hear } = tabs();
			writeOnInn(there);
			hear();
			const { api, sent } = server('user-zoe', lost, answered);
			const other = sheetOf(there).writingOn;
			await save(sheet, { api, sent });
			if (other) other.text.text = '';

			hear();

			const text = sheet.writingOn?.text;
			expect([text?.text, text?.mayHaveArrived]).toEqual(['', true]);
			if (other) other.text.text = 'Empty.';
			hear();
			await save(sheet, { api, sent });
			expect(sent[1]).toEqual(sent[0]);
		});

		it('leaves alone, and says nothing of, what was begun there while the same was saved here', async () => {
			const { here, there } = tabs();
			const sheet = typeMill(here);
			const answer = Promise.withResolvers<Response>();
			const { api, sent } = server('user-zoe', () => answer.promise);
			const saving = save(sheet, { api, sent });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			await save(sheetOf(there), server('user-zoe', answered));
			there.letGoOf('user-zoe');
			sheetOf(there).title = 'The Ferry';

			answer.reject(new TypeError('connection lost'));
			await saving;

			expect(sheet.title).toBe('The Ferry');
			expect(sheet.problem).toBeUndefined();
			expect(sheetOf(loaded()).mayHaveArrived).toBe(false);
		});
	});

	describe('checks what it reads back', () => {
		const ID = '0193e0a0-0000-4000-8000-000000000001';
		const start = { follows: null, date: '2026-12-25' };
		const text = {
			text: '',
			requestId: ID,
			sent: { request_id: ID, text: 'Dark.', session_id: 'third' },
			arrived: false,
			typedAt: 1
		};
		const good = {
			title: 'The Old Mill',
			list: 'places',
			entry: 'Empty.',
			requestId: ID,
			sent: {
				request_id: ID,
				list_id: 'places',
				title: 'The Old Mill',
				summary: '',
				first_entry: { text: 'Empty.', start }
			},
			arrived: 'The Mill',
			typedAt: 1
		};
		const turned = {
			...good,
			writingOn: { entity: { ...inn, latest_session_number: null }, text }
		};

		it.each([
			['one that adds an entity', good],
			['one that was turned', turned]
		])('takes %s, and knows by what was sent that a save was tried', (_, value) => {
			sessionStorage.setItem(KEY, JSON.stringify(value));

			const sheet = sheetOf(loaded());

			expect([sheet.title, sheet.toSave.tried]).toEqual(['The Old Mill', true]);
		});

		it('lets the user choose about one kept before what arrived was, and claims only its title', () => {
			sessionStorage.setItem(KEY, JSON.stringify({ ...good, sent: undefined }));

			expect(sheetOf(loaded()).choice).toEqual({
				title: 'The Mill',
				saved: undefined,
				isSame: false
			});
		});

		it.each<[string, unknown]>([
			['no object', 'typed'],
			['no title', { ...good, title: undefined }],
			['no list', { ...good, list: null }],
			['nothing typed', { ...good, title: ' ', entry: '' }],
			['a request_id the server would refuse', { ...good, requestId: 'x', sent: undefined }],
			['another request', { ...good, sent: { ...good.sent, request_id: 'x' } }],
			['a request without a list', { ...good, sent: { ...good.sent, list_id: undefined } }],
			[
				'a first entry without a session',
				{ ...good, sent: { ...good.sent, first_entry: { text: 'x' } } }
			],
			['a place beside no entity', { ...good, beside: 7 }],
			['an earlier try that is none', { ...good, arrived: true }],
			['a try that is none', { ...good, tried: 'The Old Mill' }],
			['something sent that is none', { ...good, sentContents: [{ title: 'The Mill' }] }],
			['something that arrived and is none', { ...good, arrivedContent: 'The Mill' }],
			['a choice that is none', { ...good, chosen: 1 }],
			['no entity to write on', { ...good, writingOn: { text } }],
			['an entity without an id', { ...good, writingOn: { entity: { ...inn, id: 7 }, text } }],
			['an entity whose text is none', { ...good, writingOn: { entity: inn, text: 'Dark.' } }]
		])('takes and leaves nothing of %s', (_, value) => {
			sessionStorage.setItem(KEY, JSON.stringify(value));
			const page = loaded();

			page.refresh('user-zoe');

			expect(page.waitingFor('user-zoe')).toBeUndefined();
			expect(sessionStorage).toHaveLength(0);
		});
	});
});

describe('lastTyped', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	const later = () => vi.advanceTimersByTime(1000);
	const typeAbout = (entity: string, user = 'user-zoe') => {
		later();
		new KeptTexts(() => sessionStorage).of({ user, entity, title: entity }).text = 'Dark.';
	};
	/** Where Zoë typed last, as a page loaded now finds it. */
	function found() {
		const [texts, sheets] = [new KeptTexts(() => sessionStorage), loaded()];
		const corrections = new KeptCorrections(() => sessionStorage);
		const entries = new KeptEntryCorrections(() => sessionStorage);
		for (const kept of [texts, sheets, corrections, entries]) kept.refresh('user-zoe');
		const last = lastTyped('user-zoe', texts, sheets, corrections, entries);
		if (!last || 'sheet' in last) return last && 'the sheet';
		if (last.entry) return `${last.entry} of ${last.entity}`;
		return last.corrects ? `a correction of ${last.entity}` : last.entity;
	}

	it('is nowhere with nothing typed, also when another user did', () => {
		expect(found()).toBeUndefined();

		typeAbout('inn', 'user-joost');

		expect(found()).toBeUndefined();
	});

	it('is the panel or the sheet with the last input, whichever was begun first', () => {
		typeAbout('mill');
		typeAbout('inn');
		expect(found()).toBe('inn');
		typeAbout('mill');
		expect(found()).toBe('mill');

		later();
		typeMill(loaded());
		expect(found()).toBe('the sheet');

		typeAbout('inn');
		expect(found()).toBe('inn');
	});

	it('is a correction with the last input, and not once it is taken back', () => {
		typeAbout('inn');
		later();
		const correction = new KeptCorrections(() => sessionStorage).of({
			user: 'user-zoe',
			entity: 'mill',
			title: 'The Old Mill'
		});
		correction.begin({ position: 'p', title: 'The Old Mill', summary: '' });

		correction.title = 'The Mill';
		expect(found()).toBe('a correction of mill');
		correction.title = 'The Old Mill';

		expect(found()).toBe('inn');
	});

	it('is a correction of an entry with the last input', () => {
		typeAbout('mill');
		later();
		const place = { user: 'user-zoe', entity: 'inn', title: 'The Bitter Cup', session: 1 };
		for (const entry of ['entry-1', 'entry-2']) {
			const typed = new KeptEntryCorrections(() => sessionStorage).of({ ...place, entry });
			typed.begin({ position: 'p', text: 'Closed.' });
			later();
			typed.text = 'Dark.';
		}
		expect(found()).toBe('entry-2 of inn');

		typeAbout('mill');

		expect(found()).toBe('mill');
	});

	it('is the sheet for a text that was typed in it for another entity, and not once that is emptied', () => {
		typeAbout('mill');
		later();
		const { writingOn } = writeOnInn(loaded());
		typeAbout('ferry');
		later();
		if (writingOn) writingOn.text.text = 'Dark.';
		expect(found()).toBe('the sheet');

		later();
		if (writingOn) writingOn.text.text = '';

		expect(found()).toBe('ferry');
	});
});
