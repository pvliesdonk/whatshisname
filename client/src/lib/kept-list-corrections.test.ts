// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a list's name and checkbox, as it is saved and as it is kept. What holds for
// every correction is in correction.test.ts and kept-corrections.test.ts, and for every kept text
// in kept-texts.test.ts; here is what the checkbox and a name that another list has add to that,
// and that a list's goes the same way, to the list and by its name.

import { afterEach, describe, expect, it } from 'vitest';
import {
	POSITIONS,
	changeList,
	logInAsJoost,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { losingAnswers } from '../../tests/support/losing-answers.ts';
import { noSuchList } from '../../tests/support/problems.ts';
import { FakeWindow } from '../../tests/support/storage.ts';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { KeptTyped } from './kept-typed.ts';
import { startOfList, type UnsavedListCorrection } from './list-correction.svelte.ts';

const KEY = 'whatshisname.salt-road.list-correction.user-zoe.quests';
const place = { user: 'user-zoe', list: 'quests', title: 'Quests' };
const start = startOfList({ name: 'Quests', has_checkbox: true }, POSITIONS.lists);

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (campaign = 'salt-road') => new KeptTyped(() => sessionStorage, campaign);
/** What Zoë finds as she opens the list Quests in a page. */
function open(page = loaded()): UnsavedListCorrection {
	const correction = page.listCorrections.of(place);
	correction.begin(start);
	return correction;
}
/** Types a name, turns the checkbox on or off, or both, and gives the correction. */
function change({ name, hasCheckbox }: { name?: string; hasCheckbox?: boolean }) {
	const correction = open();
	if (name !== undefined) correction.name = name;
	if (hasCheckbox !== undefined) correction.hasCheckbox = hasCheckbox;
	return correction;
}

/** What saves a correction on a server, with each that was sent there; the answers to the first few are lost. */
function asking(server: (request: Request) => Promise<Response>, lost = 0) {
	const { api, sent } = losingAnswers(server, lost);
	const save = (correction: UnsavedListCorrection) => correction.save(api, 'salt-road', 'quests');
	return { sent, save };
}
const to = (notebook: Notebook, lost?: number) => asking(serving(notebook), lost);
/** The list Quests, as the server has it. */
const questsIn = ({ lists }: Notebook) => {
	const list = lists.find(({ id }) => id === 'quests');
	return [list?.name, list?.has_checkbox];
};

afterEach(() => {
	sessionStorage.clear();
});

describe("the correction of a list's name and checkbox", { tags: ['small'] }, () => {
	it.each([
		['the name', { name: 'Errands ' }, { name: 'Errands ' }],
		['its capitals and spaces', { name: 'quests ' }, { name: 'quests ' }],
		['the checkbox, as true or false', { hasCheckbox: false }, { has_checkbox: false }],
		['both', { name: 'Errands', hasCheckbox: false }, { name: 'Errands', has_checkbox: false }]
	])('sends only what was changed, and leaves nothing: %s', async (_, typed, fields) => {
		const notebook = saltRoad();
		const [before] = notebook.lists;
		const { sent, save } = to(notebook);
		const correction = change(typed);

		const saved = await save(correction);

		expect(sent).toEqual([{ based_on: POSITIONS.lists, ...fields }]);
		expect(saved?.data).toEqual({ ...before, ...fields });
		expect(notebook.lists[0]).toEqual({ ...before, ...fields });
		expect([correction.name, correction.hasCheckbox]).toEqual(questsIn(notebook));
		expect(correction.isBlank).toBe(true);
		expect(sessionStorage).toHaveLength(0);
	});

	it('corrects nothing once the name and the checkbox are put back', async () => {
		const { sent, save } = to(saltRoad());
		const correction = change({ name: 'Errands', hasCheckbox: false });
		expect(sessionStorage).toHaveLength(1);

		correction.name = 'Quests';
		correction.hasCheckbox = true;

		expect(await save(correction)).toBeUndefined();
		expect([sent, correction.isBlank]).toEqual([[], true]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('sends no name of blanks, nor the checkbox beside it, and keeps both', async () => {
		const { sent, save } = to(saltRoad());
		const correction = change({ name: ' ', hasCheckbox: false });

		expect(await save(correction)).toBeUndefined();

		expect([sent, correction.isComplete]).toEqual([[], false]);
		const later = open();
		expect([later.name, later.hasCheckbox]).toEqual([' ', false]);
	});

	describe('when someone else changed something meanwhile', () => {
		/** The name was changed by someone else, and Zoë changed both. */
		async function meet() {
			const notebook = saltRoad();
			changeList(notebook, 'quests', { name: 'Tasks' });
			const { save } = to(notebook);
			await save(change({ name: 'Errands', hasCheckbox: false }));
			return { notebook, save };
		}

		it.each([
			['theirs', ['Tasks', false]],
			['mine', ['Errands', false]]
		] as const)(
			'saves neither field before the user chose a name, also after a reload: %s',
			async (version, chosen) => {
				const { notebook, save } = await meet();
				expect(questsIn(notebook)).toEqual(['Tasks', true]);

				const later = open();
				expect(later.choice).toEqual({
					theirs: { name: 'Tasks' },
					mine: { name: 'Errands' },
					besides: { has_checkbox: 'false' }
				});
				later.choose(version);
				await save(later);

				expect(questsIn(notebook)).toEqual(chosen);
			}
		);

		it('asks nothing when they changed the other field', async () => {
			const notebook = saltRoad();
			changeList(notebook, 'quests', { has_checkbox: false });
			const { save } = to(notebook);

			await save(change({ name: 'Errands' }));

			expect(questsIn(notebook)).toEqual(['Errands', false]);
		});

		it('asks nothing of a checkbox, which can only be as the user saw it or as they want it', async () => {
			const notebook = saltRoad();
			changeList(notebook, 'quests', { has_checkbox: false });
			changeList(notebook, 'quests', { has_checkbox: true });
			const { save } = to(notebook);
			const correction = change({ hasCheckbox: false });

			await save(correction);

			expect([correction.changed, correction.choice]).toEqual([undefined, undefined]);
			expect(questsIn(notebook)).toEqual(['Quests', false]);
		});
	});

	describe('when another list in use has the name', () => {
		/** A save of the name of the list Places, written another way, with the checkbox. */
		async function refuse() {
			const notebook = saltRoad();
			const { sent, save } = to(notebook);
			const correction = change({ name: ' places', hasCheckbox: false });
			await save(correction);
			return { notebook, sent, save, correction };
		}

		it('says which one, has saved nothing, and keeps what is typed', async () => {
			const { notebook, correction } = await refuse();

			expect(correction.problem).toMatchObject({
				reason: 'list-name-taken',
				list: { name: 'Places' }
			});
			expect([correction.tried, correction.retries, correction.mayHaveArrived]).toEqual([
				false,
				false,
				false
			]);
			expect(questsIn(notebook)).toEqual(['Quests', true]);
			const later = open();
			expect([later.name, later.hasCheckbox, later.tried]).toEqual([' places', false, false]);
		});

		it('goes on saying so while the name is the same, and no more once it is another', async () => {
			const { correction } = await refuse();

			correction.hasCheckbox = true;
			correction.name = 'PLACES ';
			expect(correction.problem?.reason).toBe('list-name-taken');

			correction.name = 'Places to go';
			expect(correction.problem).toBeUndefined();
			correction.name = 'Places';
			expect(correction.problem).toBeUndefined();
		});

		it('says so no more once another tab typed another name', async () => {
			const { correction } = await refuse();
			const window = new FakeWindow();
			const page = loaded();
			page.followTabs(window as unknown as Window);
			const here = open(page);
			here.problem = correction.problem;

			open().hasCheckbox = true;
			window.tell(KEY, sessionStorage.getItem(KEY));
			expect(here.problem?.reason).toBe('list-name-taken');
			open().name = 'Errands';
			window.tell(KEY, sessionStorage.getItem(KEY));

			expect([here.name, here.problem]).toEqual(['Errands', undefined]);
		});

		it('says nothing of it when another tab typed another name before the answer came', async () => {
			const server = serving(saltRoad());
			const { save } = asking((request) => {
				if (request.method === 'PATCH') open().name = 'Errands';
				return server(request);
			});
			const correction = change({ name: 'Places' });

			await save(correction);

			expect([correction.name, correction.problem]).toEqual(['Errands', undefined]);
		});

		it('sends the same name again when asked to, since the other list can be gone by then', async () => {
			const { notebook, save, correction } = await refuse();
			changeList(notebook, 'places', { name: 'Sights' });

			await save(correction);

			expect(questsIn(notebook)).toEqual([' places', false]);
			expect(correction.problem).toBeUndefined();
		});

		it('says so only after the user chose between two versions of the name', async () => {
			const notebook = saltRoad();
			changeList(notebook, 'quests', { name: 'Tasks' });
			const { save } = to(notebook);
			const correction = change({ name: 'Places' });
			await save(correction);
			expect([correction.problem, correction.choice?.theirs]).toEqual([
				undefined,
				{ name: 'Tasks' }
			]);

			correction.choose('mine');
			await save(correction);

			expect(correction.problem?.reason).toBe('list-name-taken');
			expect(questsIn(notebook)).toEqual(['Tasks', true]);
		});

		it('still knows an earlier try that did arrive', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(change({ name: 'Errands' }));
			const later = open();
			later.name = 'Places';
			await save(later);
			expect([later.problem?.reason, later.tried]).toEqual(['list-name-taken', false]);
			expect(later.mayHaveArrived).toBe(true);

			later.name = 'Quests';
			await save(later);

			expect(questsIn(notebook)).toEqual(['Quests', true]);
		});
	});

	describe('after an answer that was lost', () => {
		it('changes nothing twice, and tells nobody of it', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(change({ name: 'Errands', hasCheckbox: false }));
			const changes = notebook.corrections.length;

			const later = open();
			expect([later.tried, later.retries, later.hasCheckbox]).toEqual([true, true, false]);
			expect(await save(later)).toBeDefined();

			expect(notebook.corrections).toHaveLength(changes);
			expect([later.changed, later.isBlank]).toEqual([undefined, true]);
		});

		it('takes the checkbox back that did arrive, without a question', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(change({ hasCheckbox: false }));

			const later = open();
			later.hasCheckbox = true;
			expect(later.isBlank).toBe(false);
			await save(later);

			expect(later.changed).toBeUndefined();
			expect(questsIn(notebook)).toEqual(['Quests', true]);
		});
	});

	it('sends nothing as someone else', async () => {
		const notebook = saltRoad();
		logInAsJoost(notebook);
		const { sent, save } = to(notebook);
		const correction = change({ hasCheckbox: false });

		await save(correction);

		expect(sent).toEqual([]);
		expect(correction.problem?.reason).toBe('another-user');
	});

	it('stays when the campaign was archived meanwhile, which saved nothing', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		const { save } = to(notebook);
		const correction = change({ hasCheckbox: false });

		await save(correction);

		expect(correction.problem?.reason).toBe('campaign-archived');
		expect(correction.mayHaveArrived).toBe(false);
		expect(open().hasCheckbox).toBe(false);
	});

	it('stays when the list is not there, which saved nothing, to be tried again as it is', async () => {
		const { save } = asking((request) =>
			request.method === 'PATCH' ? Promise.resolve(noSuchList()) : serving(saltRoad())(request)
		);
		const correction = change({ name: 'Errands' });

		await save(correction);

		expect(correction.problem?.reason).toBe('no-such-list');
		expect([correction.mayHaveArrived, correction.retries]).toEqual([false, true]);
		expect(open().name).toBe('Errands');
	});
});

describe('the correction of a list in the browser', { tags: ['small'] }, () => {
	it('is there in a page loaded later, for that user, that campaign and that list alone', () => {
		change({ hasCheckbox: false });

		const later = loaded();
		later.refresh('user-zoe');

		expect(later.listCorrections.waitingOf('user-zoe')).toMatchObject([place]);
		expect(open(later).hasCheckbox).toBe(false);
		expect(later.listCorrections.of({ ...place, list: 'places' }).isBlank).toBe(true);
		expect(later.listCorrections.of({ ...place, user: 'user-joost' }).isBlank).toBe(true);
		expect(loaded('low-tide').listCorrections.of(place).isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it('is taken up once its user is part of no campaign', () => {
		change({ name: 'Errands' });
		const all = new KeptCampaigns(
			() => sessionStorage,
			() => Promise.resolve(undefined)
		);

		all.refreshAll('user-zoe');

		expect(all.in('salt-road').listCorrections.waitingOf('user-zoe')).toHaveLength(1);
	});

	it('is no place where the campaign opens by itself', () => {
		change({ name: 'Errands' });
		const page = loaded();

		page.refresh('user-zoe');

		expect(page.lastOf('user-zoe')).toBeUndefined();
		expect(page.hasAnyOf('user-zoe')).toBe(true);
	});

	const words = { name: 'Errands', has_checkbox: 'false' };
	it.each([
		['one of its own shape', {}, 1],
		['a checkbox that is no word', { words: { ...words, has_checkbox: false } }, 0],
		['a word that is neither of the two', { words: { ...words, has_checkbox: 'yes' } }, 0],
		['no checkbox to begin from', { start: { position: 'p', name: 'Quests' } }, 0],
		['a try with something that was never sent', { sent: [{ has_checkbox: '' }] }, 0],
		[
			'a checkbox of someone else that cannot be',
			{ changed: { position: 'q', now: { has_checkbox: true } } },
			0
		],
		["another kind's fields", { words: { title: 'Errands' } }, 0],
		['what it began from', { words: { name: 'Quests', has_checkbox: 'true' } }, 0]
	])('takes back only what has its own shape: %s', (_, part, count) => {
		const good = { title: 'Quests', words, start, typedAt: 1 };
		sessionStorage.setItem(KEY, JSON.stringify({ ...good, ...part }));
		const page = loaded();

		page.refresh('user-zoe');

		expect(page.listCorrections.waitingOf('user-zoe')).toHaveLength(count);
		expect(sessionStorage).toHaveLength(count);
	});
});
