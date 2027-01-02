// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { List } from '#lib/api/client.ts';
import type { SaidOfArchivedList, SaidOfList } from '#lib/last-done.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import Lists from './Lists.svelte';

const list = (name: string, has_checkbox = false): List => ({
	id: name,
	name,
	place: 1,
	has_checkbox,
	has_nesting: false,
	archived: false
});

const show = (lists: readonly List[]) =>
	render(Lists, { props: { lists, labelledby: 'a-heading' } });

const THREE = [list('Loot', true), list('Places'), list('Quests', true)];

/** What can differ between the moves that the rows are given. */
interface Moving {
	readonly saving?: string | undefined;
	readonly waits?: boolean;
	readonly said?: SaidOfList | undefined;
}

/** Three lists with what moves them. */
function showMoves(state: Moving = {}) {
	const onmove = vi.fn<(list: List, by: -1 | 1) => void>();
	const onwaitingtap = vi.fn<() => void>();
	const moves = {
		saving: undefined,
		waits: false,
		said: undefined,
		onmove,
		onwaitingtap,
		...state
	};
	const props = { lists: THREE, labelledby: 'a-heading', onedit: () => undefined, moves };
	const { rerender } = render(Lists, { props });
	return {
		onmove,
		onwaitingtap,
		rerender: (next: Moving) => rerender({ moves: { ...moves, ...next } })
	};
}
const buttonNamed = (name: string) => screen.getByRole('button', { name });
/** The words in each row under the name. */
const underNames = () =>
	screen
		.getAllByRole('listitem')
		.map((row) => [...row.querySelectorAll('p')].slice(1).map(({ textContent }) => textContent));

describe('the rows of a campaign’s lists', { tags: ['medium'] }, () => {
	it('have the lists in the order given, each with whether it has a checkbox', () => {
		show([list('Loot', true), list('Places'), list('Quests', true)]);

		expect(
			screen
				.getAllByRole('listitem')
				.map((row) => [...row.querySelectorAll('p')].map(({ textContent }) => textContent))
		).toEqual([['Loot', m.list_with_checkbox()], ['Places'], ['Quests', m.list_with_checkbox()]]);
	});

	it('have the name alone for an archived list', () => {
		show([{ ...list('Loot', true), archived: true }]);

		expect(screen.getByRole('listitem').textContent.trim()).toBe('Loot');
	});

	it('say themselves that they are a list, which VoiceOver is not told of one without markers', () => {
		show([list('Loot')]);

		// By the attribute: a ul has the role by itself here, as in every test's own reckoning of roles.
		expect(screen.getByRole('list').getAttribute('role')).toBe('list');
	});

	it('keep each list its row when another comes before it', async () => {
		const { rerender } = show([list('Loot'), list('Places')]);
		const rowOf = (name: string) => screen.getByText(name).closest('li');
		const before = [rowOf('Loot'), rowOf('Places')];

		await rerender({ lists: [list('Ships'), list('Places'), list('Loot')] });

		expect(rowOf('Loot')).toBe(before[0]);
		expect(rowOf('Places')).toBe(before[1]);
	});

	it('have no button without something to call', () => {
		show([list('Loot')]);

		expect(screen.queryByRole('button')).toBeNull();
	});

	it('have a pencil by the name of their list, which gives that list', async () => {
		const onedit = vi.fn<(list: List) => void>();
		const lists = [list('Loot', true), list('Places')];
		render(Lists, { props: { lists, labelledby: 'a-heading', onedit } });
		const pencil = screen.getByRole('button', { name: 'Edit Places' });
		expect(pencil.getAttribute('aria-haspopup')).toBe('dialog');

		await fireEvent.click(pencil);

		expect(onedit.mock.calls).toEqual([[lists[1]]]);
	});

	it('have pencils that do nothing while they wait, and can still have the focus', async () => {
		const onedit = vi.fn<(list: List) => void>();
		const props = { lists: [list('Loot')], labelledby: 'a-heading', onedit, waits: true };
		render(Lists, { props });
		const pencil = screen.getByRole('button', { name: 'Edit Loot' });

		await fireEvent.click(pencil);

		expect(onedit).not.toHaveBeenCalled();
		expect(pencil.getAttribute('aria-disabled')).toBe('true');
		pencil.focus();
		expect(document.activeElement).toBe(pencil);
	});
});

describe('the buttons that move a list', { tags: ['medium'] }, () => {
	it('come before the pencil, up and then down, and none looks as if it goes past either end', () => {
		showMoves();

		const buttons = screen.getAllByRole('button');
		expect(
			buttons.map((each) => [each.getAttribute('aria-label'), each.getAttribute('aria-disabled')])
		).toEqual([
			['Move Loot up', 'true'],
			['Move Loot down', 'false'],
			['Edit Loot', 'false'],
			['Move Places up', 'false'],
			['Move Places down', 'false'],
			['Edit Places', 'false'],
			['Move Quests up', 'false'],
			['Move Quests down', 'true'],
			['Edit Quests', 'false']
		]);
		// A button that opens a dialog is the pencil to whatever gives the focus back.
		expect(buttons.filter((each) => each.hasAttribute('aria-haspopup'))).toHaveLength(3);
	});

	it('give their list and the way, and take the focus, which a tap does not give in every browser', async () => {
		const { onmove } = showMoves();

		await fireEvent.click(buttonNamed('Move Places up'));
		expect(document.activeElement).toBe(buttonNamed('Move Places up'));
		await fireEvent.click(buttonNamed('Move Places down'));

		expect(document.activeElement).toBe(buttonNamed('Move Places down'));
		expect(onmove.mock.calls).toEqual([
			[THREE[1], -1],
			[THREE[1], 1]
		]);
	});

	it('do nothing at either end but say that they were tapped, and keep the focus there', async () => {
		const { onmove, onwaitingtap } = showMoves();

		for (const name of ['Move Loot up', 'Move Quests down']) {
			await fireEvent.pointerUp(buttonNamed(name));
			await fireEvent.click(buttonNamed(name));
			expect(document.activeElement).toBe(buttonNamed(name));
		}

		expect(onmove).not.toHaveBeenCalled();
		expect(onwaitingtap).toHaveBeenCalledTimes(2);
	});

	it('do nothing while they wait but say that they were tapped, and keep the focus', async () => {
		const { onmove, onwaitingtap, rerender } = showMoves();
		const down = buttonNamed('Move Places down');
		down.focus();

		await rerender({ waits: true });
		await fireEvent.pointerUp(down);
		await fireEvent.click(down);

		expect(down.getAttribute('aria-disabled')).toBe('true');
		expect(document.activeElement).toBe(down);
		expect(onmove).not.toHaveBeenCalled();
		expect(onwaitingtap).toHaveBeenCalledOnce();
	});

	it('have the row say that its list is being moved, and then where it stands', async () => {
		const { rerender } = showMoves({ saving: 'Loot', waits: true });
		expect(underNames()).toEqual([[m.sheet_saving()], [], [m.list_with_checkbox()]]);

		await rerender({
			saving: undefined,
			said: { list: 'Loot', words: 'All of it', place: '2 of 3' }
		});
		expect(underNames()).toEqual([
			[`${m.list_with_checkbox()} · 2 of 3`],
			[],
			[m.list_with_checkbox()]
		]);

		await rerender({
			saving: undefined,
			said: { list: 'Places', words: 'All of it', place: '1 of 3' }
		});
		expect(underNames()).toEqual([[m.list_with_checkbox()], ['1 of 3'], [m.list_with_checkbox()]]);
	});

	it('have the row say why its list was not moved, under what it says already', () => {
		showMoves({ said: { list: 'Quests', words: 'Out of order' } });

		expect(underNames()).toEqual([
			[m.list_with_checkbox()],
			[],
			[m.list_with_checkbox(), 'Out of order']
		]);
	});
});

describe('the button that brings an archived list back', { tags: ['medium'] }, () => {
	const ARCHIVED = [list('Loot', true), list('Places')].map((each) => ({
		...each,
		archived: true
	}));

	/** Two archived lists with what brings them back. */
	function showReturns(
		state: { saving?: string; waits?: boolean; said?: SaidOfArchivedList } = {}
	) {
		const onbringback = vi.fn<(list: List) => void>();
		const returns = { saving: undefined, waits: false, said: undefined, onbringback, ...state };
		render(Lists, { props: { lists: ARCHIVED, labelledby: 'a-heading', returns } });
		return onbringback;
	}

	it('is the only one in its row, says its list, gives it, and takes the focus', async () => {
		const onbringback = showReturns();
		expect(screen.getAllByRole('button').map((each) => each.getAttribute('aria-label'))).toEqual([
			m.list_bring_back_name({ name: 'Loot' }),
			m.list_bring_back_name({ name: 'Places' })
		]);
		const button = buttonNamed(m.list_bring_back_name({ name: 'Places' }));
		expect(button.textContent.trim()).toBe(m.list_bring_back());

		await fireEvent.click(button);

		expect(onbringback.mock.calls).toEqual([[ARCHIVED[1]]]);
		// Which a tap does not give in every browser.
		expect(document.activeElement).toBe(button);
	});

	it('does nothing while it waits, in every row, can have the focus, and its row says which one is under way', async () => {
		const onbringback = showReturns({ saving: 'Loot', waits: true });

		for (const button of screen.getAllByRole('button')) {
			expect(button.getAttribute('aria-disabled')).toBe('true');
			await fireEvent.click(button);
			expect(document.activeElement).toBe(button);
		}

		expect(onbringback).not.toHaveBeenCalled();
		expect(underNames()).toEqual([[m.sheet_saving()], []]);
	});

	it('has the row say why its list was not brought back, and not that it was', () => {
		showReturns({ said: { list: 'Loot', words: 'Out of order', isDone: false } });
		expect(underNames()).toEqual([['Out of order'], []]);
		cleanup();

		showReturns({ said: { list: 'Loot', words: 'All done', isDone: true } });

		expect(underNames()).toEqual([[], []]);
	});
});
