// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of a correction of an entry. What holds for every kept text is in
// kept-texts.test.ts, and for every correction in kept-corrections.test.ts; here is what
// one of an entry has of its own: its key, its session, its text, and the request that
// makes the entities it mentions.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	correctText,
	entry,
	saltRoad,
	serving,
	type Notebook
} from '../../tests/support/campaign.ts';
import { asSent, newMention } from '#lib/new-mentions.ts';
import { FakeWindow } from '../../tests/support/storage.ts';
import { createApi } from './api/client.ts';
import type { UnsavedEntryCorrection } from './entry-correction.svelte.ts';
import {
	KeptCampaignCorrections,
	KeptCampaignsToMake,
	KeptCorrections,
	KeptEntryCorrections,
	KeptListCorrections,
	KeptLists,
	KeptMemberCorrections,
	KeptMembers,
	KeptSheets,
	KeptTexts,
	sessionOf
} from './kept-texts.svelte.ts';

const NOW = new Date('2026-12-25T20:00:00Z');
const KEY = 'whatshisname.entry.user-zoe.inn.entry-3';
const place = {
	user: 'user-zoe',
	entity: 'inn',
	entry: 'entry-3',
	title: 'The Bitter Cup',
	session: 3,
	session_id: 'session-3'
};
const start = { position: 'position-9', text: 'The inn is closed.' };

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = () => new KeptEntryCorrections(() => sessionStorage);
/** What Zoë finds as she corrects the inn's entry for session 3. */
function open(page: KeptEntryCorrections): UnsavedEntryCorrection {
	const correction = page.of(place);
	correction.begin(start);
	return correction;
}

function withJournal(): Notebook {
	const notebook = saltRoad();
	notebook.journals['inn'] = [entry(3, start.text)];
	return notebook;
}

const textIn = ({ journals }: Notebook) => journals['inn']?.[0]?.text;

/**
 * What a page needs to save the correction in this notebook, whose answers can be lost,
 * `after` that many. `seen` is called as each correction is sent, before its answer.
 */
function server(notebook: Notebook, isLost = false, after = 0, seen?: () => void) {
	const serve = serving(notebook);
	const sent: unknown[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			if (request.method === 'GET') return serve(request);
			sent.push(await request.clone().json());
			seen?.();
			const answer = await serve(request);
			if (isLost && sent.length > after) throw new TypeError('connection lost');
			return answer;
		}
	});
	return {
		sent,
		save: (correction: UnsavedEntryCorrection) => correction.save(api, 'salt-road', 'entry-3')
	};
}

describe('KeptEntryCorrections', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('gives a page loaded later the text, and which entry it is of', () => {
		open(loaded()).text = 'Burned down.';

		const page = loaded();
		page.refresh('user-zoe');

		expect(page.waitingOf('user-zoe')).toMatchObject([place]);
		expect(open(page).text).toBe('Burned down.');
	});

	it('takes one that was kept without the id of its session, by the number alone', () => {
		const { session_id, ...without } = place;
		const earlier = loaded().of(without);
		earlier.begin(start);
		earlier.text = 'Burned down.';
		expect(sessionStorage.getItem(KEY)).not.toContain(session_id);

		const page = loaded();
		page.refresh('user-zoe');

		const [waiting] = page.waitingOf('user-zoe');
		expect(waiting && sessionOf(waiting)).toEqual({ id: undefined, number: 3 });
		expect(open(page).text).toBe('Burned down.');
	});

	it('keeps one for each entry of a journal, and none for another user', () => {
		const page = loaded();
		open(page).text = 'Burned down.';

		expect(page.of({ ...place, entry: 'entry-2', session: 2 }).isBlank).toBe(true);
		expect(page.of({ ...place, user: 'user-joost' }).isBlank).toBe(true);
	});

	it('keeps one that removes the entry, whatever spaces were typed', () => {
		open(loaded()).text = ' \n';

		const later = loaded().of(place);

		expect([later.text, later.isBlank]).toEqual(['', false]);
	});

	it.each([
		[
			'is saved',
			async (correction: UnsavedEntryCorrection) => {
				await server(withJournal()).save(correction);
			}
		],
		[
			'is thrown away',
			(correction: UnsavedEntryCorrection) => {
				correction.discard();
				return Promise.resolve();
			}
		]
	])('leaves nothing of one that %s', async (_, end) => {
		const page = loaded();
		const correction = open(page);
		correction.text = 'Burned down.';
		expect(sessionStorage).toHaveLength(1);

		await end(correction);

		expect(sessionStorage).toHaveLength(0);
		expect(page.waitingOf('user-zoe')).toEqual([]);
	});

	it("knows after a reload what it sent for the user's own, when that answer was lost", async () => {
		const notebook = withJournal();
		const correction = open(loaded());
		correction.text = 'Burned down.';
		await server(notebook, true).save(correction);

		const later = loaded().of(place);
		expect([later.tried, later.retries]).toEqual([true, true]);
		later.text = 'Burnt to the ground.';
		await server(notebook).save(later);

		expect(textIn(notebook)).toBe('Burnt to the ground.');
	});

	describe('that makes the entity it mentions', () => {
		const mine = `Burned down, says ${newMention('quests', 'Bram')}.`;
		const madeIn = ({ entities }: Notebook) => entities.filter(({ title }) => title === 'Bram');

		it('is sent again as the very same after a reload, and makes the entity once', async () => {
			const notebook = withJournal();
			const lost = server(notebook, true);
			const correction = open(loaded());
			correction.text = mine;
			await lost.save(correction);

			const later = loaded().of(place);
			const again = server(notebook);
			await again.save(later);

			expect(again.sent).toEqual(lost.sent);
			expect(later.isBlank).toBe(true);
			expect(madeIn(notebook)).toHaveLength(1);
			expect(sessionStorage).toHaveLength(0);
		});

		it('is so too after the one that went by itself with a newer position', async () => {
			const notebook = withJournal();
			const correction = open(loaded());
			correction.text = mine;
			correctText(notebook, 'entry-3', 'Sold.');
			await server(notebook).save(correction);
			correction.choose('mine');
			const lost = server(notebook, true, 1);
			await lost.save(correction);
			expect(lost.sent).toHaveLength(2);

			const again = server(notebook);
			await again.save(loaded().of(place));

			expect(again.sent).toEqual([lost.sent[1]]);
			expect(madeIn(notebook)).toHaveLength(1);
		});

		it('is kept with the entity that was made while it goes over the own words by itself', async () => {
			const notebook = withJournal();
			const correction = open(loaded());
			correction.text = mine;
			await server(notebook, true).save(correction);
			correction.text = `${mine} Nobody was hurt.`;
			let kept: string | undefined;
			const { sent, save } = server(notebook, false, 0, () => {
				// What a page finds that is loaded before the answer.
				kept = loaded().of(place).text;
			});

			await save(correction);

			expect(sent).toHaveLength(2);
			expect(asSent(kept ?? '')).toEqual({ text: textIn(notebook) });
		});

		it('is not made twice by another tab that typed on in it', async () => {
			const notebook = withJournal();
			const here = open(loaded());
			here.text = mine;
			await server(notebook, true).save(here);
			const there = open(loaded());
			there.text = `${mine} Nobody was hurt.`;

			await server(notebook).save(there);

			expect(there.isBlank).toBe(true);
			expect(madeIn(notebook)).toHaveLength(1);
			expect(textIn(notebook)).toBe(
				`Burned down, says @[e:${madeIn(notebook)[0]?.id ?? 'none'}]. Nobody was hurt.`
			);
		});
	});

	it('sends nothing as someone else', async () => {
		const notebook = withJournal();
		notebook.user = { ...notebook.user, id: 'user-joost' };
		const { sent, save } = server(notebook);
		const page = loaded();
		const correction = open(page);
		correction.text = 'Burned down.';

		await save(correction);

		expect(sent).toEqual([]);
		expect(correction.problem).toEqual({ ok: false, reason: 'another-user' });
		page.refresh('user-zoe');
		expect(correction.problem).toBeUndefined();
	});

	describe('in two tabs', () => {
		it('follows what is typed there, and that it was saved', async () => {
			const [here, there, window] = [loaded(), loaded(), new FakeWindow()];
			here.followTabs(window as unknown as Window);
			const mine = open(here);
			const theirs = open(there);

			theirs.text = 'Burned down.';
			window.tell(KEY, sessionStorage.getItem(KEY));
			expect(mine.text).toBe('Burned down.');
			expect(here.waitingOf('user-zoe')).toHaveLength(1);

			await server(withJournal()).save(theirs);
			window.tell(KEY, null);
			expect(mine.isBlank).toBe(true);
		});

		it('sends nothing that another tab made something else of, and shows that', async () => {
			const [mine, theirs] = [open(loaded()), open(loaded())];
			mine.text = 'Burned down.';
			theirs.text = 'Burnt to the ground.';
			const { sent, save } = server(withJournal());

			await save(mine);

			expect(sent).toEqual([]);
			expect(mine.text).toBe('Burnt to the ground.');
		});
	});

	describe('beside the other texts that are kept', () => {
		/** What a page does with all that it keeps, as it is read, shown again and told of other tabs. */
		function use(kept: Pick<KeptEntryCorrections, 'refresh' | 'showAgain' | 'followTabs'>) {
			const window = new FakeWindow();
			kept.followTabs(window as unknown as Window);
			kept.refresh('user-zoe');
			kept.showAgain('user-zoe');
			for (const key of Array.from({ length: sessionStorage.length }, (_, at) =>
				sessionStorage.key(at)
			))
				window.tell(key, sessionStorage.getItem(key ?? ''));
		}

		const allKept = () => Object.fromEntries(Object.entries(sessionStorage));

		/** One of each: a text for the inn, one in the sheet, a correction of the inn, one of its entry, a member, a correction of one, one of the campaign, a list, and a correction of one. */
		function keepOneOfEach() {
			const storage = () => sessionStorage;
			const inn = { user: 'user-zoe', entity: 'inn', title: 'The Bitter Cup' };
			new KeptTexts(storage).of(inn).text = 'We slept here.';
			new KeptSheets(storage).ofUser('user-zoe').title = 'The Old Mill';
			const correction = new KeptCorrections(storage).of(inn);
			correction.begin({ position: 'p', title: 'The Bitter Cup', summary: '' });
			correction.title = 'The Bitter Mug';
			open(loaded()).text = 'Burned down.';
			new KeptMembers(storage).ofUser('user-zoe').name = 'Noor';
			const joost = { user: 'user-zoe', member: 'joost', title: 'Joost' };
			const renaming = new KeptMemberCorrections(storage).of(joost);
			renaming.begin({ position: 'p', name: 'Joost' });
			renaming.name = 'Joost H.';
			const setup = new KeptCampaignCorrections(storage).of({ user: 'user-zoe', title: 'Salt' });
			setup.begin({ position: 'p', name: 'Salt', first_session_number: '1' });
			setup.name = 'The Salt Way';
			new KeptLists(storage).ofUser('user-zoe').name = 'Omens';
			const quests = { user: 'user-zoe', list: 'quests', title: 'Quests' };
			const correcting = new KeptListCorrections(storage).of(quests);
			correcting.begin({ position: 'p', name: 'Quests', has_checkbox: 'true' });
			correcting.hasCheckbox = false;
			new KeptCampaignsToMake(storage).ofUser('user-zoe').name = 'Low Tide';
			return allKept();
		}

		it.each([
			['the texts for journals', KeptTexts],
			['what is typed to add an entity', KeptSheets],
			['the corrections of entities', KeptCorrections],
			['the corrections of entries', KeptEntryCorrections],
			['the member that is being added', KeptMembers],
			["the corrections of members' names", KeptMemberCorrections],
			['the correction of the campaign', KeptCampaignCorrections],
			['the list that is being added', KeptLists],
			['the corrections of lists', KeptListCorrections],
			['the campaign that is being made', KeptCampaignsToMake]
		])('%s find their own alone, and leave the others as they are', (_, Kept) => {
			const before = keepOneOfEach();
			expect(Object.keys(before)).toHaveLength(10);
			const kept = new Kept(() => sessionStorage);

			use(kept);

			expect(allKept()).toEqual(before);
			expect(kept.waitingOf('user-zoe')).toHaveLength(1);
		});
	});

	describe('checks what it reads back', () => {
		const good = {
			title: 'The Bitter Cup',
			session: 3,
			session_id: 'session-3',
			words: { text: 'Burned down.\nNobody was hurt.' },
			start,
			sent: [{ text: '' }],
			tried: true,
			changed: { position: 'q', now: { text: '' } },
			adding: {
				requestId: '0193e0a0-0000-7000-8000-000000000009',
				position: 'p',
				texts: ['Burned down.']
			},
			typedAt: 1
		};

		it('takes one with all it can have, of a removed entry too', () => {
			sessionStorage.setItem(KEY, JSON.stringify(good));
			const page = loaded();

			page.refresh('user-zoe');

			const [waiting] = page.waitingOf('user-zoe');
			expect(waiting).toMatchObject(place);
			expect(waiting?.text.choice?.theirs).toEqual({ text: '' });
		});

		it('takes one that an earlier version of the page kept, without what makes entities', () => {
			sessionStorage.setItem(KEY, JSON.stringify({ ...good, adding: undefined }));

			expect(loaded().of(place).text).toBe(good.words.text);
		});

		it('takes one of an entry for a session 0, since a group can number its first session so', () => {
			sessionStorage.setItem(KEY, JSON.stringify({ ...good, session: 0 }));
			const page = loaded();

			page.refresh('user-zoe');

			expect(page.waitingOf('user-zoe')).toMatchObject([{ ...place, session: 0 }]);
		});

		it('takes one of an entry that the server has for filled and the page for blank', () => {
			// JavaScript counts this character as a space and Python does not.
			const theirs = '\uFEFF';
			const value = { ...good, start: { ...start, text: theirs }, changed: undefined };
			sessionStorage.setItem(KEY, JSON.stringify(value));

			expect(loaded().of(place).text).toBe(good.words.text);
		});

		it.each<[string, unknown]>([
			['no session', { ...good, session: undefined }],
			['a session that is no number', { ...good, session: '3' }],
			['an id of its session that is none', { ...good, session_id: 3 }],
			['a text of only spaces', { ...good, words: { text: ' \n' } }],
			['a try with only spaces', { ...good, sent: [{ text: ' ' }] }],
			['a text that is none', { ...good, words: { text: 7 } }],
			['no text', { ...good, words: {} }],
			['the fields of an entity', { ...good, words: { title: 'x', summary: '' } }],
			['a start without a text', { ...good, start: { position: 'p' } }],
			['something sent that is none', { ...good, sent: [{ title: 'x' }] }],
			['a change that is none', { ...good, changed: { position: 'q', now: { text: null } } }],
			['a request that is none', { ...good, adding: 'x' }],
			[
				'a request with an id that is none',
				{ ...good, adding: { ...good.adding, requestId: 'x' } }
			],
			[
				'a request without a position',
				{ ...good, adding: { ...good.adding, position: undefined } }
			],
			['a request without its texts', { ...good, adding: { ...good.adding, texts: undefined } }],
			['a request with a text that is none', { ...good, adding: { ...good.adding, texts: [7] } }],
			['nothing that differs', { ...good, words: { text: start.text }, sent: undefined }]
		])('takes and leaves nothing of %s', (_, value) => {
			sessionStorage.setItem(KEY, JSON.stringify(value));
			const page = loaded();

			page.refresh('user-zoe');

			expect(page.waitingOf('user-zoe')).toEqual([]);
			expect(sessionStorage).toHaveLength(0);
		});

		it.each(['whatshisname.entry.user-zoe.inn', 'whatshisname.entry.user-zoe.inn.', `${KEY}.more`])(
			'takes and leaves nothing under the key %s',
			(key) => {
				sessionStorage.setItem(key, JSON.stringify(good));
				const page = loaded();

				page.refresh('user-zoe');

				expect(page.waitingOf('user-zoe')).toEqual([]);
				expect(sessionStorage).toHaveLength(0);
			}
		);
	});
});
