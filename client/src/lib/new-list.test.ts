// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A list that is typed and not saved yet, for as long as the page lasts. What the browser keeps
// of it is in kept-lists.test.ts.

import { describe, expect, it } from 'vitest';
import { askingToAddList, listNamesIn } from '../../tests/support/adding-lists.ts';
import { losingFirstAnswer, saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { UnsavedList } from './new-list.svelte.ts';

/** What someone typed as a name, with the checkbox as it starts or as they set it. */
function typed(name: string, hasCheckbox?: boolean): UnsavedList {
	const list = new UnsavedList();
	list.name = name;
	if (hasCheckbox !== undefined) list.hasCheckbox = hasCheckbox;
	return list;
}

describe('UnsavedList', { tags: ['small'] }, () => {
	it.each([
		['with a checkbox', true],
		['without a checkbox', false]
	])(
		'adds a list %s by its name as it is typed, and leaves nothing of it',
		async (_, hasCheckbox) => {
			const notebook = saltRoad();
			const { api, sent } = askingToAddList(serving(notebook));
			const list = typed(' Omens ', hasCheckbox);

			const saved = await list.save(api, 'salt-road');

			expect(saved?.data).toMatchObject({ name: ' Omens ', has_checkbox: hasCheckbox });
			expect(sent).toMatchObject([{ name: ' Omens ', has_checkbox: hasCheckbox }]);
			// After those in use, and before the archived one.
			expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', ' Omens ', 'Rumours']);
			expect([list.isBlank, list.hasCheckbox]).toEqual([true, false]);
			expect([list.tried, list.problem]).toEqual([false, undefined]);
		}
	);

	it('has no checkbox until the user says so', () => {
		expect(typed('Omens').hasCheckbox).toBe(false);
	});

	it('adds a next one as another request', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(serving(notebook));
		const list = typed('Omens');
		await list.save(api, 'salt-road');

		list.name = 'Debts';
		await list.save(api, 'salt-road');

		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Debts', 'Rumours']);
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it.each(['', ' \t'])(
		'sends nothing without a name, whatever the checkbox: "%s"',
		async (name) => {
			const { api, sent } = askingToAddList(serving(saltRoad()));
			const list = typed(name, true);

			expect(await list.save(api, 'salt-road')).toBeUndefined();

			expect([list.isBlank, sent]).toEqual([true, []]);
		}
	);

	it('says why it failed, keeps what was typed, and adds the list once when it is sent again', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(losingFirstAnswer(notebook));
		const list = typed('Omens', true);

		expect(await list.save(api, 'salt-road')).toBeUndefined();
		expect(list.problem).toEqual({ ok: false, reason: 'unreachable' });
		expect([list.name, list.hasCheckbox]).toEqual(['Omens', true]);
		expect([list.tried, list.retries]).toEqual([true, true]);

		const saved = await list.save(api, 'salt-road');

		// Not refused for the name, which the list of the first try has by now.
		expect(saved?.data.name).toBe('Omens');
		expect(sent[1]).toEqual(sent[0]);
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
	});

	it('gives the name that an earlier try added, and adds what is typed since as one more', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(losingFirstAnswer(notebook));
		const list = typed('Omens');
		await list.save(api, 'salt-road');
		list.name = 'Portents';

		expect(await list.save(api, 'salt-road')).toBeUndefined();

		expect(list.problem?.reason).toBe('saved-before');
		expect([list.arrived, list.name]).toEqual(['Omens', 'Portents']);
		expect([list.tried, list.retries, list.mayHaveArrived]).toEqual([false, false, true]);
		await list.save(api, 'salt-road');
		const [first, refused, last] = sent.map(({ request_id }) => request_id);
		expect(refused).toBe(first);
		expect(last).not.toBe(first);
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Portents', 'Rumours']);
		expect(list.arrived).toBeUndefined();
	});

	it('is another request with only another checkbox, whose name the list of the earlier try has', async () => {
		const notebook = saltRoad();
		const { api } = askingToAddList(losingFirstAnswer(notebook));
		const list = typed('Omens');
		await list.save(api, 'salt-road');
		list.hasCheckbox = true;

		await list.save(api, 'salt-road');
		expect([list.problem?.reason, list.arrived]).toEqual(['saved-before', 'Omens']);
		await list.save(api, 'salt-road');

		expect(list.problem).toMatchObject({ reason: 'list-name-taken', list: { name: 'Omens' } });
		expect([list.arrived, list.hasCheckbox]).toEqual(['Omens', true]);
		expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
	});

	it('sends another request after one that added something it may not know of', async () => {
		const { api, sent } = askingToAddList(() => Promise.resolve(savedBefore(null)));
		const list = typed('Omens');

		await list.save(api, 'salt-road');

		expect(list.problem?.reason).toBe('saved-elsewhere');
		expect([list.name, list.arrived, list.retries]).toEqual(['Omens', undefined, false]);
		await list.save(api, 'salt-road');
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it('is the same request once the campaign is in use again', async () => {
		const notebook = saltRoad();
		const { api, sent } = askingToAddList(serving(notebook));
		const list = typed('Omens');
		setArchived(notebook, true);

		await list.save(api, 'salt-road');

		expect(list.problem?.reason).toBe('campaign-archived');
		expect([list.name, list.retries]).toEqual(['Omens', true]);
		setArchived(notebook, false);
		await list.save(api, 'salt-road');
		expect(sent[1]).toEqual(sent[0]);
		expect(listNamesIn(notebook)).toContain('Omens');
	});

	it('sends one request while a save is under way', async () => {
		const { api, sent } = askingToAddList(serving(saltRoad()));
		const list = typed('Omens');

		const first = list.save(api, 'salt-road');
		expect([list.saving, list.retries]).toEqual([true, false]);
		expect(await list.save(api, 'salt-road')).toBeUndefined();
		await first;

		expect(list.saving).toBe(false);
		expect(sent).toHaveLength(1);
	});

	it.each([
		['the name', (list: UnsavedList) => (list.name = 'Portents')],
		['the checkbox', (list: UnsavedList) => (list.hasCheckbox = true)]
	])('keeps %s that is changed while it is saved, as one more list', async (_, change) => {
		const { api, sent } = askingToAddList(serving(saltRoad()));
		const list = typed('Omens');

		const saving = list.save(api, 'salt-road');
		await Promise.resolve();
		change(list);
		expect((await saving)?.data.name).toBe('Omens');

		expect([list.isBlank, list.arrived, list.tried]).toEqual([false, 'Omens', false]);
		await list.save(api, 'salt-road');
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it('says nothing any more of what arrived once the name is emptied', async () => {
		const { api } = askingToAddList(losingFirstAnswer(saltRoad()));
		const list = typed('Omens');
		await list.save(api, 'salt-road');
		list.name = 'Portents';
		await list.save(api, 'salt-road');

		list.name = '';

		expect([list.arrived, list.problem]).toEqual([undefined, undefined]);
	});

	describe('with a name that another list in use has', () => {
		/** A list whose name the server refused, for that of Quests. */
		async function refused() {
			const notebook = saltRoad();
			const asked = askingToAddList(serving(notebook));
			const list = typed(' QUESTS', true);
			await list.save(asked.api, 'salt-road');
			return { ...asked, list, notebook };
		}

		it('gives that list, keeps what was typed, and counts it as never tried', async () => {
			const { list, notebook } = await refused();

			expect(list.problem).toMatchObject({ reason: 'list-name-taken', list: { name: 'Quests' } });
			expect([list.name, list.hasCheckbox]).toEqual([' QUESTS', true]);
			expect([list.tried, list.retries]).toEqual([false, false]);
			expect(listNamesIn(notebook)).toEqual(['Quests', 'Rumours', 'Places']);
		});

		it.each([
			['another name is typed', (list: UnsavedList) => (list.name = 'Quests 2'), undefined],
			['the name is emptied', (list: UnsavedList) => (list.name = ''), undefined],
			[
				'only its capitals and spaces change',
				(list: UnsavedList) => (list.name = 'quests '),
				'list-name-taken'
			],
			[
				'only the checkbox changes',
				(list: UnsavedList) => (list.hasCheckbox = false),
				'list-name-taken'
			]
		])('says so, or no more, once %s', async (_, change, reason) => {
			const { list } = await refused();

			change(list);

			expect(list.problem?.reason).toBe(reason);
		});

		it('adds it under the same request by another name', async () => {
			const { api, list, notebook, sent } = await refused();

			list.name = 'Old quests';
			await list.save(api, 'salt-road');

			expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
			expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Old quests', 'Rumours']);
		});

		it('sends the same name again when its user does, as the list that had it can be archived since', async () => {
			const { api, list, notebook } = await refused();
			notebook.lists = notebook.lists.map((each) =>
				each.id === 'quests' ? { ...each, archived: true } : each
			);

			await list.save(api, 'salt-road');

			expect(list.problem).toBeUndefined();
			expect(listNamesIn(notebook)).toContain(' QUESTS');
		});

		it('adds no list twice when a try by another name was lost before', async () => {
			const notebook = saltRoad();
			let isDown = true;
			const server = serving(notebook);
			const { api, sent } = askingToAddList((request) =>
				isDown ? Promise.reject(new TypeError('connection lost')) : server(request)
			);
			const list = typed('Omens');
			await list.save(api, 'salt-road');
			isDown = false;
			list.name = 'Quests';
			await list.save(api, 'salt-road');
			expect(list.problem?.reason).toBe('list-name-taken');
			// The first try arrives only now.
			const late = new Request('http://api.test/api/campaigns/salt-road/lists', {
				method: 'POST',
				body: JSON.stringify(sent[0])
			});
			await server(late);

			list.name = 'Portents';
			await list.save(api, 'salt-road');

			expect([list.problem?.reason, list.arrived]).toEqual(['saved-before', 'Omens']);
			expect(listNamesIn(notebook)).toEqual(['Quests', 'Places', 'Omens', 'Rumours']);
		});
	});
});
