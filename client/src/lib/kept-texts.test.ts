// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entry } from '../../tests/support/campaign.ts';
import {
	campaignArchived,
	noSuchSession,
	notLoggedIn,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../tests/support/problems.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { createApi, type AddedText, type TextToAdd } from './api/client.ts';
import { KeptTexts } from './kept-texts.svelte.ts';
import { newMention } from './new-mentions.ts';

const NOW = new Date('2026-12-25T20:00:00Z');
const inn = { user: 'user-zoe', entity: 'inn', title: 'The Bitter Cup' };
const mill = { user: 'user-zoe', entity: 'mill', title: 'The Old Mill' };
const KEY = 'whatshisname.text.user-zoe.inn';

// Node's own in-memory sessionStorage, the browser's interface; the page gives localStorage.
const storage = () => sessionStorage;

/** A page loaded now, on what the browser keeps. */
const loaded = (from: () => Storage = storage) => new KeptTexts(from);

/** What is kept under the inn's key. */
const keptOfInn = () =>
	JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Record<string, unknown> | null;

const answered = (): Response => {
	const body: AddedText = {
		position: 'p',
		data: {
			id: 'inn',
			list_id: 'places',
			title: 'The Bitter Cup',
			summary: '',
			parent_id: null,
			latest_session_number: 3,
			journal: [entry(3, 'Closed.')]
		},
		session: { id: 'third', number: 3, date: '2026-12-25', title: null, asks_from: null },
		session_started: false
	};
	return Response.json(body, { status: 201 });
};

/** A server that takes everyone for `user`, answers each text with the next answer, and keeps what it is sent. */
function server(user: string, ...answers: (() => Response | Promise<Response>)[]) {
	const sent: TextToAdd[] = [];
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
			sent.push((await request.json()) as TextToAdd);
			const answer = answers[sent.length - 1];
			if (!answer) throw new Error('one request more than the test expects');
			return answer();
		}
	});
	return { api, sent };
}
const lost = () => Promise.reject(new TypeError('connection lost'));
const intoThird = () => Promise.resolve({ session_id: 'third' });

/** Has a page save what is typed about the inn. */
const save = (page: KeptTexts, { api }: ReturnType<typeof server>) =>
	page.of(inn).save(api, 'salt-road', 'inn', intoThird);

describe('KeptTexts', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('gives a page loaded later the text at its last input', () => {
		const page = loaded();
		page.of(inn).text = 'Clo';
		page.of(inn).text = 'Closed. ';

		expect(loaded().of(inn).text).toBe('Closed. ');
		expect(loaded().of(mill).text).toBe('');
	});

	it('gives it an entity that its text is to make too, whatever the title, and sends that', async () => {
		const unit = fc.constantFrom(...Array.from('()[]:%"\'@ aé\n😀ש\u202e'));
		const title = fc.string({ unit, minLength: 1 }).filter((each) => each.trim() !== '');
		await fc.assert(
			fc.property(title, async (each) => {
				sessionStorage.clear();
				loaded().of(inn).text = `At ${newMention('places', each)}.`;
				const there = server('user-zoe', lost, lost);

				await save(loaded(), there);
				// As the same request, from a page loaded after that.
				await save(loaded(), there);

				expect(there.sent[0]).toMatchObject({
					text: 'At @[new:1].',
					new_entities: [{ title: each, list_id: 'places' }]
				});
				expect(there.sent[1]).toEqual(there.sent[0]);
			}),
			// Each run is two pages and two saves.
			{ numRuns: 40 }
		);
	});

	it('tells that what arrived was the text another tab sent meanwhile', async () => {
		const answer = Promise.withResolvers<Response>();
		const asked = Promise.withResolvers<undefined>();
		const page = loaded();
		page.of(inn).text = 'Dark.';
		const saving = save(
			page,
			server('user-zoe', () => {
				asked.resolve(undefined);
				return answer.promise;
			})
		);
		await asked.promise;
		const other = loaded();
		other.of(inn).text = 'Dark by nine.';
		await save(other, server('user-zoe', lost));

		answer.resolve(
			savedBefore({
				id: 'inn',
				list_id: 'places',
				title: 'The Bitter Cup',
				summary: '',
				parent_id: null,
				latest_session_number: 3,
				journal: [entry(3, 'Dark by nine.')]
			})
		);
		await saving;

		expect(page.of(inn).choice?.saved).toBe('Dark by nine.');
	});

	it('keeps in one value the text, its request, the title and the moment of the last input', () => {
		loaded().of(inn).text = 'Closed.';

		expect(sessionStorage).toHaveLength(1);
		expect(keptOfInn()).toEqual({
			title: 'The Bitter Cup',
			text: 'Closed.',
			requestId: expect.any(String) as string,
			arrived: false,
			typedAt: NOW.getTime()
		});
	});

	it('says that the text is kept, and that it is not once the browser has no room', () => {
		const text = loaded().of(inn);
		expect(text.kept).toBeUndefined();
		text.text = 'Closed.';
		expect(text.kept).toBe(true);

		const later = loaded(() => full(sessionStorage)).of(inn);
		later.text = 'Closed again.';

		expect(later.kept).toBe(false);
		expect(later.text).toBe('Closed again.');
	});

	it('goes on with a text for as long as the page lasts when the browser refuses', () => {
		const page = loaded(refused);
		page.refresh('user-zoe');
		page.of(inn).text = 'Closed.';

		expect(page.of(inn).kept).toBe(false);
		expect(page.of(inn).text).toBe('Closed.');
		expect(page.waitingOf('user-zoe')).toHaveLength(1);
	});

	it('leaves nothing of a text that is emptied, blanks being nothing', () => {
		const page = loaded();
		page.of(inn).text = 'Closed.';

		page.of(inn).text = ' \n';

		expect(sessionStorage).toHaveLength(0);
		expect(page.waitingOf('user-zoe')).toEqual([]);
		expect(page.of(inn).kept).toBeUndefined();
	});

	it("gives nobody another user's text, nor writes over it", () => {
		const page = loaded();
		page.of(inn).text = 'Closed.';
		const joost = { ...inn, user: 'user-joost' };

		expect(page.of(joost).text).toBe('');
		page.of(joost).text = 'Open.';
		page.refresh('user-joost');

		expect(page.waitingOf('user-joost').map(({ text }) => text.text)).toEqual(['Open.']);
		expect(loaded().of(inn).text).toBe('Closed.');
	});

	it('names every text of the user a page loaded later finds, with its title', () => {
		const page = loaded();
		page.of(inn).text = 'Closed.';
		page.of(mill).text = 'Empty.';
		sessionStorage.setItem('another-application', 'its own');
		sessionStorage.setItem('whatshisname.another.user-zoe.inn', 'its own too');
		const later = loaded();
		// Its field is open before the rest is looked for, as on the page.
		later.of(inn);

		later.refresh('user-zoe');

		expect(later.waitingOf('user-zoe').map(({ entity, title }) => [entity, title])).toEqual([
			['inn', 'The Bitter Cup'],
			['mill', 'The Old Mill']
		]);
		expect(sessionStorage.getItem('another-application')).toBe('its own');
		expect(sessionStorage.getItem('whatshisname.another.user-zoe.inn')).toBe('its own too');
	});

	describe('saving', () => {
		it('sends the very same request after a reload that came before the answer', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			const first = server('user-zoe', () => new Promise(() => undefined));
			void save(page, first);
			await vi.waitFor(() => {
				expect(first.sent).toHaveLength(1);
			});

			const later = loaded();
			expect(later.of(inn).repeats).toBe(true);
			const second = server('user-zoe', answered);
			await later.of(inn).save(second.api, 'salt-road', 'inn', () => {
				throw new Error('its session was said already');
			});

			expect(second.sent).toEqual(first.sent);
		});

		it('keeps the request_id for a text that is edited after a reload', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			const first = server('user-zoe', lost);
			await save(page, first);

			const later = loaded();
			later.of(inn).text = 'Closed for good.';
			const second = server('user-zoe', answered);
			await save(later, second);

			expect(second.sent).toEqual([{ ...first.sent[0], text: 'Closed for good.' }]);
		});

		it('remembers after a reload that an earlier try did arrive, until the text is saved', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed for good.';
			const { data } = (await answered().json()) as AddedText;
			await save(
				page,
				server('user-zoe', () => savedBefore(data))
			);

			const later = loaded();
			expect(later.of(inn).choice).toBeDefined();
			expect(later.of(inn).repeats).toBe(false);
			const text = later.of(inn);
			await save(later, server('user-zoe', answered));

			expect(text.mayHaveArrived).toBe(false);
		});

		it('knows after a reload between the tries which words arrived, and still after a next one', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			await save(page, server('user-zoe', lost));
			const second = loaded();
			second.of(inn).text = 'Closed for good.';
			await save(second, server('user-zoe', lost));
			const third = loaded();
			third.of(inn).text = 'Closed for now.';
			const { data } = (await answered().json()) as AddedText;

			await save(
				third,
				server('user-zoe', () => savedBefore(data))
			);

			expect(loaded().of(inn).choice).toEqual({ saved: 'Closed.', isSame: false });
		});

		it('asks nothing after a reload of a text that the user chose to add too', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed for good.';
			const { data } = (await answered().json()) as AddedText;
			await save(
				page,
				server('user-zoe', () => savedBefore(data))
			);

			page.of(inn).addToo();

			const later = loaded().of(inn);
			expect([later.text, later.choice, later.mayHaveArrived]).toEqual([
				'Closed for good.',
				undefined,
				true
			]);
		});

		it.each(['addToo', 'leave'] as const)(
			'does not %s what another tab made of the text while this one was frozen, and shows that',
			async (choice) => {
				const page = loaded();
				page.of(inn).text = 'Closed for good.';
				const { data } = (await answered().json()) as AddedText;
				await save(
					page,
					server('user-zoe', () => savedBefore(data))
				);
				loaded().of(inn).text = 'Closed until spring.';

				expect(page.of(inn)[choice]()).toBe(false);

				expect(page.of(inn).text).toBe('Closed until spring.');
				expect(page.of(inn).choice).toBeDefined();
				expect(keptOfInn()).toMatchObject({ text: 'Closed until spring.' });
			}
		);

		describe('of a text whose entry was removed after it arrived', () => {
			/** A page that learnt it from the answer to its second try, and what it sent. */
			async function removedSince(page = loaded()) {
				page.of(inn).text = 'Closed.';
				const first = server('user-zoe', lost, savedAndRemoved);
				await save(page, first);
				await save(page, first);
				return first.sent;
			}

			it('is still known after a reload, and adds it as another request', async () => {
				const before = await removedSince();

				const later = loaded();
				const text = later.of(inn);
				expect([text.text, text.removed, text.retries]).toEqual(['Closed.', true, false]);
				const second = server('user-zoe', answered);
				await save(later, second);

				expect(second.sent[0]).toMatchObject({ text: 'Closed.' });
				expect(second.sent[0]?.request_id).not.toBe(before[0]?.request_id);
				expect(sessionStorage).toHaveLength(0);
			});

			it('says after a reload that the last try was not confirmed, once a next one got no answer', async () => {
				const page = loaded();
				await removedSince(page);
				await save(page, server('user-zoe', lost));

				const later = loaded().of(inn);

				expect([later.removed, later.tried, later.repeats]).toEqual([false, true, true]);
			});

			it('leaves nothing once it is emptied', async () => {
				const page = loaded();
				await removedSince(page);

				page.of(inn).text = '';

				expect(sessionStorage).toHaveLength(0);
				expect(loaded().of(inn).removed).toBe(false);
			});

			it('sends nothing from another tab that had not heard of it, and shows it there', async () => {
				const page = loaded();
				page.of(inn).text = 'Closed.';
				await save(page, server('user-zoe', lost));
				const other = loaded();
				expect(other.of(inn).repeats).toBe(true);
				await save(page, server('user-zoe', savedAndRemoved));

				const there = server('user-zoe');
				await save(other, there);

				expect(there.sent).toEqual([]);
				expect([other.of(inn).text, other.of(inn).removed]).toEqual(['Closed.', true]);
			});
		});

		it('leaves nothing once the text is saved', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';

			await save(page, server('user-zoe', answered));

			expect(sessionStorage).toHaveLength(0);
			expect(page.waitingOf('user-zoe')).toEqual([]);
		});

		it('keeps what was typed while it was saved, as another request', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			const answer = Promise.withResolvers<Response>();
			const first = server('user-zoe', () => answer.promise);
			const saving = save(page, first);
			page.of(inn).text = 'Closed. And dark.';

			answer.resolve(answered());
			await saving;

			const later = loaded();
			expect([later.of(inn).text, later.of(inn).repeats]).toEqual(['And dark.', false]);
			expect(keptOfInn()?.['requestId']).not.toBe(first.sent[0]?.request_id);
		});

		const silent = () => new Promise<Response>(() => undefined);
		const asZoe = () =>
			Response.json({
				id: 'user-zoe',
				name: 'Zoë',
				subject: 's',
				preferred_username: 'zoe',
				is_admin: false,
				notebook_has_admin: false
			});
		it.each<[string, () => Response | Promise<Response>, () => Response | Promise<Response>]>([
			['had no answer', asZoe, lost],
			['was refused for its session', asZoe, noSuchSession],
			['was under way as the page closed', asZoe, silent],
			['found the login ended', notLoggedIn, lost],
			['was still asking who is logged in as the page closed', silent, lost]
		])('remembers after a reload that a save was tried that %s', async (_, me, answer) => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			let asked = 0;
			const api = createApi({
				baseUrl: 'http://api.test',
				fetch: ({ url }) => {
					asked += 1;
					return Promise.resolve(url.endsWith('/api/me') ? me() : answer());
				}
			});
			const text = page.of(inn);
			void text.save(api, 'salt-road', 'inn', intoThird);
			await vi.waitFor(() => {
				expect(asked).toBe(me === asZoe ? 2 : 1);
				expect(text.saving).toBe(answer === silent || me === silent);
			});

			const later = loaded().of(inn);

			expect([later.tried, later.retries]).toEqual([true, true]);
			// Another text is another try.
			later.text = 'Closed for good.';
			expect([later.tried, later.retries]).toEqual([true, false]);
			await later.save(server('user-zoe', answered).api, 'salt-road', 'inn', intoThird);
			later.text = 'Dark.';
			expect(loaded().of(inn).tried).toBe(false);
		});

		it('takes a text that was never sent for no save that was tried', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			await page
				.of(inn)
				.save(server('user-zoe').api, 'salt-road', 'inn', () => Promise.resolve(undefined));

			expect([page.of(inn).tried, loaded().of(inn).tried]).toEqual([false, false]);
		});

		it('says nothing of a try that never left the page once its text is emptied', async () => {
			const page = loaded();
			const text = page.of(inn);
			text.text = 'Closed.';
			await text.save(
				createApi({ baseUrl: 'http://api.test', fetch: lost }),
				'salt-road',
				'inn',
				intoThird
			);
			expect(text.problem).toBeDefined();

			text.text = '';
			text.text = 'Dark.';

			expect([text.tried, text.problem, loaded().of(inn).tried]).toEqual([false, undefined, false]);
		});

		it('sends nothing as someone else, and keeps the text for who typed it', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			const { sent, ...joost } = server('user-joost');

			await save(page, { sent, ...joost });

			expect(sent).toEqual([]);
			expect(page.of(inn).problem).toMatchObject({ reason: 'another-user' });
			// Nothing went, so the session it was for, which was theirs, is asked again.
			expect([loaded().of(inn).text, loaded().of(inn).repeats]).toEqual(['Closed.', false]);
			// Once the campaign is read as Zoë again, nobody else is logged in.
			page.refresh('user-zoe');
			expect(page.of(inn).problem).toBeUndefined();
		});

		it('is no longer refused for an archived campaign once that is read in use', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			await save(page, server('user-zoe', campaignArchived));
			const refused = { ok: false, reason: 'campaign-archived' };

			page.refresh('user-zoe', { archived: true });
			expect(page.of(inn).problem).toEqual(refused);
			page.refresh('user-zoe');
			expect(page.of(inn).problem).toEqual(refused);

			page.refresh('user-zoe', { archived: false });
			expect([page.of(inn).problem, page.of(inn).retries]).toEqual([undefined, true]);
		});

		it.each([
			['saved it and began a next one', 'Dark.'],
			['emptied it', '']
		])(
			'sends nothing, and says nothing of a failure, when another tab %s before this one went',
			async (_, next) => {
				for (const session of [{ session_id: 'third' }, undefined]) {
					const [here, there] = [loaded(), loaded()];
					const window = new FakeWindow();
					here.followTabs(window as unknown as Window);
					const text = here.of(inn);
					text.text = 'Closed.';
					there.refresh('user-zoe');
					const { api, sent } = server('user-zoe');

					const saved = await text.save(api, 'salt-road', 'inn', async () => {
						await save(there, server('user-zoe', answered));
						there.of(inn).text = next;
						window.tell(KEY, sessionStorage.getItem(KEY));
						return session;
					});

					expect([saved, sent]).toEqual([undefined, []]);
					expect([text.text, text.saving, text.problem]).toEqual([next, false, undefined]);
					expect(loaded().of(inn).text).toBe(next);
					sessionStorage.clear();
				}
			}
		);

		it.each([
			[
				'says who is logged in',
				() =>
					Response.json({
						id: 'user-zoe',
						name: 'Zoë',
						subject: 's',
						preferred_username: 'zoe',
						is_admin: false,
						notebook_has_admin: false
					})
			],
			['does not answer', lost]
		])(
			'sends nothing of a text another tab replaced while the server was asked, when that %s',
			async (_, me) => {
				const [here, there] = [loaded(), loaded()];
				here.of(inn).text = 'Closed.';
				there.refresh('user-zoe');
				const sent: string[] = [];
				const api = createApi({
					baseUrl: 'http://api.test',
					fetch: async ({ url }) => {
						sent.push(new URL(url).pathname);
						await save(there, server('user-zoe', answered));
						there.of(inn).text = 'Dark.';
						return me();
					}
				});

				await here.of(inn).save(api, 'salt-road', 'inn', intoThird);

				expect(sent).toEqual(['/api/me']);
				const text = here.of(inn);
				expect([text.text, text.saving, text.problem]).toEqual(['Dark.', false, undefined]);
				expect(loaded().of(inn).text).toBe('Dark.');
			}
		);

		it('sends nothing when the server does not say in time who is logged in', async () => {
			const clock = new AbortController();
			const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
			const page = loaded();
			page.of(inn).text = 'Closed.';
			// As `fetch` does, it ends only once its request is aborted.
			const asked = vi.fn(
				({ signal }: Request) =>
					new Promise<Response>((_, reject) => {
						signal.addEventListener('abort', () => {
							reject(signal.reason as Error);
						});
					})
			);
			const api = createApi({ baseUrl: 'http://api.test', fetch: asked });
			const saving = page.of(inn).save(api, 'salt-road', 'inn', intoThird);
			await vi.waitFor(() => {
				expect(asked).toHaveBeenCalledOnce();
			});

			clock.abort();
			await saving;

			expect(page.of(inn).problem).toMatchObject({ reason: 'unreachable' });
			expect(asked).toHaveBeenCalledOnce();
			timeout.mockRestore();
		});

		it.each([
			['does not answer', lost],
			['says that the login has ended', () => Promise.resolve(notLoggedIn())]
		])(
			'counts nothing as sent when the server %s as it is asked who is logged in',
			async (_, me) => {
				const page = loaded();
				page.of(inn).text = 'Closed.';
				const session = vi.fn(intoThird);

				await page
					.of(inn)
					.save(createApi({ baseUrl: 'http://api.test', fetch: me }), 'salt-road', 'inn', session);

				for (const text of [page.of(inn), loaded().of(inn)])
					expect([text.text, text.repeats, text.mayHaveArrived]).toEqual(['Closed.', false, false]);
				// To the user it is a try again all the same, for as long as the text is this one.
				expect(page.of(inn).retries).toBe(true);
				const { api, sent } = server('user-zoe', answered);
				const text = page.of(inn);
				await text.save(api, 'salt-road', 'inn', session);
				expect(session).toHaveBeenCalledTimes(2);
				expect(sent).toHaveLength(1);
				text.text = 'Closed.';
				expect(text.retries).toBe(false);
			}
		);
	});

	it('sends the same request for a text that is emptied after a lost answer and typed again', async () => {
		const page = loaded();
		page.of(inn).text = 'Closed.';
		const { api, sent } = server('user-zoe', lost, answered);
		await page.of(inn).save(api, 'salt-road', 'inn', intoThird);
		page.of(inn).text = '';
		expect(sessionStorage).toHaveLength(0);

		// As when the panel is opened again.
		page.of(inn).text = 'Closed.';
		await page.of(inn).save(api, 'salt-road', 'inn', intoThird);

		expect(sent[1]).toEqual(sent[0]);
	});

	describe('once the user says which session a refused text goes into', () => {
		const movedOn = () => sessionMovedOn(null);

		it('has a next page say nothing of the refused try, and send the text as the same request', async () => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			const first = server('user-zoe', movedOn);
			await save(page, first);
			expect(loaded().of(inn).tried).toBe(true);

			page.of(inn).settleSession();

			const later = loaded();
			expect([later.of(inn).text, later.of(inn).tried]).toEqual(['Closed.', false]);
			const second = server('user-zoe', answered);
			await save(later, second);
			expect(second.sent).toEqual(first.sent);
		});

		it('still says that a try from another tab since was not confirmed', async () => {
			const [here, there] = [loaded(), loaded()];
			here.of(inn).text = 'Closed.';
			await save(here, server('user-zoe', movedOn));
			there.refresh('user-zoe');
			await save(there, server('user-zoe', lost));

			here.of(inn).settleSession();

			expect([here.of(inn).problem, here.of(inn).tried]).toEqual([undefined, true]);
			expect(loaded().of(inn).repeats).toBe(true);
		});
	});

	it('still says that a try is not confirmed which another tab sent while this one was refused for its session', async () => {
		const [refusal, loss] = [Promise.withResolvers<Response>(), Promise.withResolvers<Response>()];
		const [here, there] = [loaded(), loaded()];
		here.of(inn).text = 'Closed.';
		const first = server('user-zoe', () => refusal.promise);
		const refused = save(here, first);
		await vi.waitFor(() => {
			expect(first.sent).toHaveLength(1);
		});
		there.of(inn).text = 'Closed again.';
		const second = server('user-zoe', () => loss.promise);
		const unanswered = save(there, second);
		await vi.waitFor(() => {
			expect(second.sent).toHaveLength(1);
		});

		refusal.resolve(sessionMovedOn(null));
		await refused;
		loss.reject(new TypeError('connection lost'));
		await unanswered;
		here.of(inn).settleSession();

		const later = loaded().of(inn);
		expect([here.of(inn).tried, later.tried, later.mayHaveArrived]).toEqual([true, true, true]);
		expect(second.sent[0]?.request_id).toBe(first.sent[0]?.request_id);
	});

	describe('with another tab', () => {
		/** Two tabs, where the first hears of what the second does to the inn's text. */
		function tabs() {
			const [here, there] = [loaded(), loaded()];
			const window = new FakeWindow();
			here.followTabs(window as unknown as Window);
			here.of(inn);
			const hear = () => {
				window.tell(KEY, sessionStorage.getItem(KEY));
			};
			const typeThere = (text: string) => {
				there.of(inn).text = text;
				hear();
			};
			return { here, there, window, hear, typeThere };
		}

		it('follows what is typed there, and goes on from it', () => {
			const { here, typeThere } = tabs();

			typeThere('Clo');
			typeThere('Closed.');

			expect(here.of(inn).text).toBe('Closed.');
			expect(here.waitingOf('user-zoe')).toHaveLength(1);
		});

		it('leaves the field alone that someone types in here', () => {
			const { here, window, typeThere } = tabs();
			here.of(inn).text = 'Open.';
			window.focused = true;

			typeThere('Closed.');

			expect(here.of(inn).text).toBe('Open.');
		});

		it('takes no older text for news when it has written since', () => {
			const { here, there, hear } = tabs();
			there.of(inn).text = 'Closed.';
			here.of(inn).text = 'Open.';

			hear();

			expect(here.of(inn).text).toBe('Open.');
		});

		it('takes up at a read what it was not told of', () => {
			const { here, there } = tabs();
			there.of(inn).text = 'Closed.';

			here.refresh('user-zoe');

			expect(here.of(inn).text).toBe('Closed.');
		});

		it('leaves the field alone at a read too while someone types in it, and takes the news up later', () => {
			const { here, there, window } = tabs();
			here.of(inn).text = 'Open.';
			there.of(inn).text = 'Closed.';
			window.focused = true;

			here.refresh('user-zoe');
			expect(here.of(inn).text).toBe('Open.');

			window.focused = false;
			here.refresh('user-zoe');
			expect(here.of(inn).text).toBe('Closed.');
		});

		it('takes up what it was not told of as it is shown again, before anyone types in it', () => {
			const { here, there, window } = tabs();
			here.of(inn).text = 'Open.';
			there.of(inn).text = 'Closed.';
			window.focused = true;

			here.showAgain('user-zoe');
			expect(here.of(inn).text).toBe('Closed.');
			here.of(inn).text += ' And dark.';

			expect(loaded().of(inn).text).toBe('Closed. And dark.');
		});

		it('keeps a text that is gone from the browser as it is shown again, and sends it as the same request', async () => {
			const { here, there, typeThere } = tabs();
			typeThere('Closed.');
			const first = server('user-zoe', answered);
			await save(there, first);

			here.showAgain('user-zoe');
			here.refresh('user-zoe');

			expect(here.of(inn).text).toBe('Closed.');
			const second = server('user-zoe', answered);
			await save(here, second);
			expect(second.sent).toEqual(first.sent);
		});

		it('does not write over what was typed there while it asked who is logged in', async () => {
			const { here, there, typeThere } = tabs();
			typeThere('Closed.');
			const session = Promise.withResolvers<{ session_id: string }>();
			const { api, sent } = server('user-zoe', () => new Promise(() => undefined));
			void here.of(inn).save(api, 'salt-road', 'inn', () => session.promise);
			// It has not heard of this yet.
			there.of(inn).text = 'Closed. And dark.';

			session.resolve({ session_id: 'third' });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});

			expect(loaded().of(inn).text).toBe('Closed. And dark.');
		});

		it('says no longer why the text before was not saved once another one was begun there', async () => {
			const { here, there, hear } = tabs();
			here.of(inn).text = 'Closed.';
			await save(here, server('user-zoe', lost));
			expect(here.of(inn).problem).toBeDefined();
			there.refresh('user-zoe');
			await save(there, server('user-zoe', answered));

			there.of(inn).text = 'Dark.';
			hear();

			expect([here.of(inn).text, here.of(inn).problem]).toEqual(['Dark.', undefined]);
		});

		it('takes a text for a new one when it is the same as one that was saved there while this tab got no answer', async () => {
			const { here, there, hear, typeThere } = tabs();
			typeThere('Closed.');
			const text = here.of(inn);
			const api = createApi({
				baseUrl: 'http://api.test',
				fetch: async () => {
					await save(there, server('user-zoe', answered));
					hear();
					return lost();
				}
			});
			await text.save(api, 'salt-road', 'inn', intoThird);

			text.text = 'Closed.';

			expect(text.retries).toBe(false);
		});

		it('says that a save was tried there, until the text is saved', async () => {
			const { here, there, hear, typeThere } = tabs();
			typeThere('Closed.');
			await save(there, server('user-zoe', lost));
			hear();
			const text = here.of(inn);
			expect([text.tried, text.retries]).toEqual([true, true]);

			await save(there, server('user-zoe', answered));
			hear();
			text.text = 'Dark.';

			expect(text.tried).toBe(false);
		});

		it('says no longer where its last text went once the one after it is saved there', async () => {
			const { here, there, hear } = tabs();
			here.of(inn).text = 'Closed.';
			const answer = Promise.withResolvers<Response>();
			const saving = save(
				here,
				server('user-zoe', () => answer.promise)
			);
			here.of(inn).text = 'Closed. And dark.';
			answer.resolve(answered());
			await saving;
			const text = here.of(inn);
			expect([text.text, text.added?.session.number]).toEqual(['And dark.', 3]);
			there.refresh('user-zoe');

			await save(there, server('user-zoe', answered));
			hear();

			expect([text.text, text.added]).toEqual(['', undefined]);
		});

		it('goes on saying where its own text went when it hears late that the field was emptied there', async () => {
			const { here, typeThere, hear } = tabs();
			typeThere('Closed.');
			const text = here.of(inn);

			await save(here, server('user-zoe', answered));
			hear();

			expect(text.added?.session.number).toBe(3);
		});

		it('empties its field once the text is saved there', async () => {
			const { here, there, hear, typeThere } = tabs();
			typeThere('Closed.');

			await save(there, server('user-zoe', answered));
			hear();

			expect(here.of(inn).text).toBe('');
			expect(here.waitingOf('user-zoe')).toEqual([]);
		});

		it('keeps its text when everything was cleared, or when the browser refused it', () => {
			const { here, window } = tabs();
			here.of(inn).text = 'Closed.';
			sessionStorage.clear();
			window.tell(null, null);
			expect(here.of(inn).text).toBe('Closed.');

			const refusing = loaded(refused);
			refusing.followTabs(window as unknown as Window);
			refusing.of(inn).text = 'Dark.';
			window.tell(KEY, null);
			expect(refusing.of(inn).text).toBe('Dark.');
		});

		it('does not throw away what was typed there while the text was saved here', async () => {
			const { here, there, typeThere } = tabs();
			typeThere('Closed.');
			const answer = Promise.withResolvers<Response>();
			const { api, sent } = server('user-zoe', () => answer.promise);
			const saving = save(here, { api, sent });
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			there.refresh('user-zoe');
			there.of(inn).text = 'Closed. And dark.';

			answer.resolve(answered());
			await saving;

			expect(loaded().of(inn).text).toBe('And dark.');
		});

		it('leaves alone a next text that was begun there while the text was saved here', async () => {
			const { here, there, typeThere } = tabs();
			typeThere('Closed.');
			const answer = Promise.withResolvers<Response>();
			const saving = save(
				here,
				server('user-zoe', () => answer.promise)
			);
			there.refresh('user-zoe');
			await save(there, server('user-zoe', answered));
			there.of(inn).text = 'Closed. Again.';

			answer.resolve(answered());
			await saving;

			expect(loaded().of(inn).text).toBe('Closed. Again.');
		});
	});

	describe('checks what it reads back', () => {
		const ID = '0193e0a0-0000-4000-8000-000000000001';
		const good = {
			title: 'The Bitter Cup',
			text: 'Closed.',
			requestId: ID,
			sent: { request_id: ID, text: 'Closed.', start: { follows: null, date: '2026-12-25' } },
			arrived: false,
			typedAt: 1
		};

		it('takes one of its own shape', () => {
			sessionStorage.setItem(KEY, JSON.stringify(good));

			expect(loaded().of(inn).text).toBe('Closed.');
			expect(loaded().of(inn).sentFor).toEqual(good.sent);
		});

		it('knows of one kept before tries were, by what was sent, that a save was tried', () => {
			sessionStorage.setItem(KEY, JSON.stringify(good));
			expect([loaded().of(inn).tried, loaded().of(inn).retries]).toEqual([true, true]);

			sessionStorage.setItem(KEY, JSON.stringify({ ...good, sent: undefined }));
			expect([loaded().of(inn).text, loaded().of(inn).tried]).toEqual(['Closed.', false]);
		});

		it('lets the user choose about one kept before the words were, without claiming them', () => {
			sessionStorage.setItem(KEY, JSON.stringify({ ...good, sent: undefined, arrived: true }));

			expect(loaded().of(inn).text).toBe('Closed.');
			expect(loaded().of(inn).choice).toEqual({ saved: undefined, isSame: false });
		});

		it('asks nothing about one that was sent again before there was a choice', () => {
			sessionStorage.setItem(KEY, JSON.stringify({ ...good, arrived: true }));

			expect(loaded().of(inn).choice).toBeUndefined();
			expect(loaded().of(inn).repeats).toBe(true);
		});

		it.each(['.more', '.'])('takes and leaves nothing under a key that ends in %s', (more) => {
			const page = loaded();
			page.of(inn).text = 'Closed.';
			sessionStorage.setItem(KEY + more, JSON.stringify(good));
			sessionStorage.setItem('whatshisname.text.user-zoe.', JSON.stringify(good));

			page.refresh('user-zoe');

			expect(page.waitingOf('user-zoe')).toHaveLength(1);
			expect(sessionStorage).toHaveLength(1);
		});

		it.each<[string, unknown]>([
			['no JSON', undefined],
			['nothing', null],
			['no text', { ...good, text: 7 }],
			['a blank text', { ...good, text: ' ' }],
			['no title', { ...good, title: undefined }],
			['a request_id the server would refuse', { ...good, requestId: 'x', sent: undefined }],
			['a moment that is none', { ...good, typedAt: 'now' }],
			['no word on an earlier try', { ...good, arrived: undefined }],
			['a request that is none', { ...good, sent: 'Closed.' }],
			['a try that is none', { ...good, tried: true }],
			['words sent that are none', { ...good, sentTexts: ['Closed.', 7] }],
			['words that arrived and are none', { ...good, arrived: true, arrivedText: 7 }],
			['a choice that is none', { ...good, arrived: true, chosen: 'yes' }],
			['a word on its entry that is none', { ...good, sent: undefined, removed: 'yes' }],
			['another request', { ...good, sent: { ...good.sent, request_id: 'x' } }],
			['a request without a session', { ...good, sent: { request_id: ID, text: 'Closed.' } }],
			['a start that is none', { ...good, sent: { ...good.sent, start: { follows: 1 } } }]
		])('takes and leaves nothing of %s', (_, value) => {
			sessionStorage.setItem(KEY, value === undefined ? '{"text":' : JSON.stringify(value));
			const page = loaded();

			page.refresh('user-zoe');

			expect(page.of(inn).text).toBe('');
			expect(page.waitingOf('user-zoe')).toEqual([]);
			expect(sessionStorage).toHaveLength(0);
		});
	});
});
