// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entity, List } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { mediaQueries } from '../../../tests/support/media.ts';
import { FakeResizeObserver } from '../../../tests/support/resize.ts';
import MainScreen, { HIGHLIGHT_TIME } from './MainScreen.svelte';

const lists: List[] = [
	{
		id: 'quests',
		name: 'Quests',
		place: 1,
		has_checkbox: true,
		has_nesting: false,
		archived: false
	},
	{
		id: 'places',
		name: 'Places',
		place: 2,
		has_checkbox: false,
		has_nesting: false,
		archived: false
	}
];

// Of both lists together, most recently changed first, as the API gives them.
const entities: Entity[] = [
	{
		id: 'inn',
		list_id: 'places',
		title: 'The Bitter Cup',
		summary: '',
		parent_id: null,
		latest_session_number: null
	},
	{
		id: 'ferryman',
		list_id: 'quests',
		title: 'Find the ferryman',
		summary: '',
		parent_id: null,
		latest_session_number: null
	},
	{
		id: 'jetty',
		list_id: 'places',
		title: 'The ferry landing',
		summary: '',
		parent_id: null,
		latest_session_number: null
	}
];

/** An entity's address, as the page would give it. */
const href = (entity: string): string => `#/${entity}`;

describe('the main screen', { tags: ['medium'] }, () => {
	// jsdom has no Web Animations and does not scroll: m3-svelte's tabs move
	// their indicator with element.animate, the screen asks for reduced motion
	// on a change, a tab scrolls the row with scrollTo, and the screen follows
	// the tabs' size with a ResizeObserver.
	beforeEach(() => {
		Element.prototype.animate = vi.fn();
		Element.prototype.scrollTo = vi.fn();
		vi.stubGlobal('matchMedia', mediaQueries());
		vi.stubGlobal('ResizeObserver', FakeResizeObserver);
	});
	afterEach(() => {
		// @ts-expect-error -- jsdom's Element has no animate of its own; the stub goes with the test.
		delete Element.prototype.animate;
		// @ts-expect-error -- nor a scrollTo that scrolls; the stub goes with the test.
		delete Element.prototype.scrollTo;
		vi.unstubAllGlobals();
	});

	/** The panel that holds a list, which is inert while the list is out of view. */
	function panelOf(name: string): HTMLElement | null {
		return screen.getByRole('list', { name }).closest('section');
	}

	it('names each list in a tab, in order, and opens on the first', () => {
		render(MainScreen, { href, lists, entities, onadd: vi.fn(), current: undefined });

		const tabs = screen.getAllByRole('radio');
		expect(tabs.map((tab) => tab.getAttribute('value'))).toEqual(['quests', 'places']);
		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		expect(panelOf('Quests')?.inert).toBe(false);
		expect(panelOf('Places')?.inert).toBe(true);
	});

	it('gives each list the entities in it, in the order they are given', () => {
		render(MainScreen, { href, lists, entities, onadd: vi.fn(), current: undefined });

		const addresses = (name: string) =>
			within(screen.getByRole('list', { name }))
				.getAllByRole('link')
				.map((row) => row.getAttribute('href'));
		expect(addresses('Quests')).toEqual([href('ferryman')]);
		expect(addresses('Places')).toEqual([href('inn'), href('jetty')]);
	});

	it('stays on the first list when the entity in view is in a list that is not shown', () => {
		const scrollTo = vi.fn();
		Element.prototype.scrollTo = scrollTo;
		const shown = lists.filter((list) => list.id !== 'places');
		render(MainScreen, { href, lists: shown, entities, onadd: vi.fn(), current: 'inn' });

		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		expect(panelOf('Quests')?.inert).toBe(false);
		// The row has no such list to scroll to.
		expect(scrollTo).not.toHaveBeenCalled();
	});

	it("shows a list's rows once its tab is chosen", async () => {
		render(MainScreen, { href, lists, entities, onadd: vi.fn(), current: undefined });

		await fireEvent.click(screen.getByRole('radio', { name: 'Places' }));

		expect(panelOf('Places')?.inert).toBe(false);
		expect(panelOf('Quests')?.inert).toBe(true);
	});

	it('chooses the tab of the list a swipe brings into view', async () => {
		render(MainScreen, { href, lists, entities, onadd: vi.fn(), current: undefined });
		const row = panelOf('Quests')?.parentElement;
		if (!row) throw new Error('the lists have no row');

		// The row scrolled one panel's width, as a swipe leaves it.
		Object.defineProperty(row, 'clientWidth', { value: 400 });
		row.scrollLeft = 400;
		await fireEvent.scroll(row);

		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
		expect(panelOf('Places')?.inert).toBe(false);
	});

	it("lets a finger on the row take over from a tab's scroll", async () => {
		render(MainScreen, { href, lists, entities, onadd: vi.fn(), current: undefined });
		const row = panelOf('Quests')?.parentElement;
		if (!row) throw new Error('the lists have no row');
		Object.defineProperty(row, 'clientWidth', { value: 400 });
		// A tab: the row sets off towards its list.
		await fireEvent.click(screen.getByRole('radio', { name: 'Places' }));

		// A finger takes the row back to the first list before it arrives.
		await fireEvent.pointerDown(row);
		row.scrollLeft = 0;
		await fireEvent.scroll(row);

		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
	});

	it.each([
		['tab', (name: string) => fireEvent.click(screen.getByRole('radio', { name }))],
		[
			"entity's panel",
			(name: string, rerender: (props: { current: string }) => Promise<void>) =>
				rerender({ current: name === 'Places' ? 'inn' : 'ferryman' })
		]
	])(
		'sends the row back when its %s is chosen again while the row leaves it',
		async (_, choose) => {
			const { rerender } = render(MainScreen, { href, lists, entities, current: 'ferryman' });
			const row = panelOf('Quests')?.parentElement;
			if (!row) throw new Error('the lists have no row');
			Object.defineProperty(row, 'clientWidth', { value: 400 });
			const scrollTo = vi.fn();
			row.scrollTo = scrollTo;

			await choose('Places', rerender);
			// On its way, and still nearest the first list.
			row.scrollLeft = 40;
			await fireEvent.scroll(row);
			await choose('Quests', rerender);

			// Only another scroll ends the one under way.
			expect(scrollTo.mock.calls).toEqual([[{ left: 400 }], [{ left: 0 }]]);
		}
	);

	it("gives focus to an entity's row, in the list it is in", () => {
		const { component } = render(MainScreen, {
			href,
			lists,
			entities,
			onadd: vi.fn(),
			current: undefined
		});

		// ESLint's type-checker reads a .svelte module's exports as any; svelte-check checks this shape.
		(component as { focusRow: (entity: string) => void }).focusRow('ferryman');

		expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Find the ferryman' }));
	});

	it('shows nothing for a campaign with no lists', () => {
		render(MainScreen, { href, lists: [], entities, onadd: vi.fn(), current: undefined });

		expect(screen.queryByRole('radio')).toBeNull();
		expect(screen.queryByRole('list')).toBeNull();
		// An entity belongs to exactly one list: with none, there is nowhere to add one.
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
	});

	it('shows no ＋ when the caller cannot add an entity', () => {
		render(MainScreen, { href, lists, entities, current: undefined });

		expect(screen.getByText('Find the ferryman')).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
	});

	it('asks to add an entity to the list in view when ＋ is chosen', async () => {
		const onadd = vi.fn();
		render(MainScreen, { href, lists, entities, onadd, current: undefined });

		await fireEvent.click(screen.getByRole('radio', { name: 'Places' }));
		await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));

		expect(onadd).toHaveBeenCalledExactlyOnceWith('places');
	});

	it('brings the list of the entity in view into view, with its row marked, and follows it', async () => {
		const { rerender } = render(MainScreen, {
			href,
			lists,
			entities,
			onadd: vi.fn(),
			current: 'inn'
		});

		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
		expect(panelOf('Places')?.inert).toBe(false);
		expect(screen.getByRole('link', { name: /The Bitter Cup/ }).getAttribute('aria-current')).toBe(
			'page'
		);

		await rerender({ current: 'ferryman' });

		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		expect(panelOf('Quests')?.inert).toBe(false);
	});

	it("brings the entity's list back when its panel opens again after another list was chosen", async () => {
		const { rerender } = render(MainScreen, {
			href,
			lists,
			entities,
			onadd: vi.fn(),
			current: 'inn'
		});
		await rerender({ current: undefined });
		await fireEvent.click(screen.getByRole('radio', { name: 'Quests' }));

		await rerender({ current: 'inn' });

		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
	});

	it.each([
		['shows the first list at once when the chosen one is gone', ['quests', 'loot'], 'Quests', 0],
		['keeps the chosen list in view when one before it is gone', ['places', 'loot'], 'Places', 0],
		['keeps it in view when it moves', ['quests', 'loot', 'places'], 'Places', 800]
	])('%s', async (_, left, name, scrolledTo) => {
		const loot: List = {
			id: 'loot',
			name: 'Loot',
			place: 3,
			has_checkbox: true,
			has_nesting: false,
			archived: false
		};
		const three = [...lists, loot];
		const { rerender } = render(MainScreen, { href, lists: three, entities, current: undefined });
		const row = panelOf('Quests')?.parentElement;
		if (!row) throw new Error('the lists have no row');
		Object.defineProperty(row, 'clientWidth', { value: 400 });
		row.scrollLeft = 400;
		await fireEvent.scroll(row);
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
		const scrollTo = vi.fn();
		row.scrollTo = scrollTo;

		await rerender({ lists: left.flatMap((id) => three.filter((list) => list.id === id)) });

		expect(screen.getByRole('radio', { name })).toHaveProperty('checked', true);
		expect([...row.children].filter((panel) => !(panel as HTMLElement).inert)).toEqual([
			panelOf(name)
		]);
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: scrolledTo, behavior: 'instant' });
	});

	it('stays on the list chosen beside an open panel when the entities are read again', async () => {
		const { rerender } = render(MainScreen, { href, lists, entities, current: 'inn' });
		await fireEvent.click(screen.getByRole('radio', { name: 'Quests' }));

		// Read again, with the entity in view in another list than before.
		const loot: List = {
			id: 'loot',
			name: 'Loot',
			place: 3,
			has_checkbox: true,
			has_nesting: false,
			archived: false
		};
		await rerender({
			lists: [...lists, loot],
			entities: entities.map((each) => (each.id === 'inn' ? { ...each, list_id: 'loot' } : each))
		});

		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
	});

	it('follows the entity in view to another list from the one it was in', async () => {
		const { rerender } = render(MainScreen, { href, lists, entities, current: 'inn' });

		await rerender({
			entities: entities.map((each) => (each.id === 'inn' ? { ...each, list_id: 'quests' } : each))
		});

		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
	});

	it('brings the list of the entity in view into view once that list is shown, whatever tab was chosen', async () => {
		const [quests, places] = lists;
		if (!quests || !places) throw new Error('there are no such lists');
		const { rerender } = render(MainScreen, {
			href,
			lists: [quests, { ...places, id: 'loot', name: 'Loot' }],
			entities,
			current: 'inn'
		});
		await fireEvent.click(screen.getByRole('radio', { name: 'Loot' }));

		await rerender({ lists: [quests, places] });

		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
	});

	describe('keeps the chosen tab in sight', () => {
		/** Shows the screen with its tabs laid out, as far as it asks, and gives what they are asked to scroll to. */
		function laidOut() {
			const { rerender, unmount } = render(MainScreen, { href, lists, entities });
			const tab = screen.getByRole('radio', { name: 'Quests' });
			const tabs = tab.parentElement;
			if (!tabs?.parentElement) throw new Error('the tabs are in no row');
			Object.defineProperty(tabs, 'clientWidth', { value: 360 });
			const scrollTo = vi.fn();
			tabs.scrollTo = scrollTo;
			return { rerender, unmount, tab, around: tabs.parentElement, scrollTo };
		}

		it('gliding when another list is chosen', async () => {
			const { rerender, scrollTo } = laidOut();

			await rerender({ current: 'inn' });

			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, behavior: 'auto' });
		});

		it.each([
			['one is renamed', lists.map((list) => ({ ...list, name: `${list.name} of old` }))],
			['they are moved', [...lists].reverse()]
		])('at once when a read changes the lists: %s', async (_, read) => {
			const { rerender, scrollTo } = laidOut();

			await rerender({ lists: read });

			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, behavior: 'instant' });
		});

		it('but moves nothing for a read that changes none of them', async () => {
			const { rerender, scrollTo } = laidOut();

			await rerender({
				lists: lists.map((list) => ({ ...list })),
				entities: entities.slice(1)
			});

			expect(scrollTo).not.toHaveBeenCalled();
		});

		it('at once when the tabs get another width, until the screen goes', () => {
			const { unmount, around, scrollTo } = laidOut();

			FakeResizeObserver.resize(around);
			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, behavior: 'instant' });

			unmount();
			FakeResizeObserver.resize(around);
			expect(scrollTo).toHaveBeenCalledOnce();
		});

		it('gliding when it is tapped again', async () => {
			const { tab, scrollTo } = laidOut();

			await fireEvent.click(tab);

			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, behavior: 'auto' });
		});

		it.each([
			['a key gave', true, 1],
			['no key gave', false, 0]
		])('for focus that %s', async (_, isVisible, times) => {
			const { tab, around, scrollTo } = laidOut();
			// jsdom has no last key or tap to tell from.
			vi.spyOn(tab, 'matches').mockReturnValue(isVisible);
			const scrollIntoView = vi.fn();
			around.scrollIntoView = scrollIntoView;

			await fireEvent.focusIn(tab);

			expect(scrollTo).toHaveBeenCalledTimes(times);
			// Down the page too, when the tabs are outside the window.
			expect(scrollIntoView).toHaveBeenCalledTimes(times);
		});
	});

	describe('when an entity was just added', () => {
		const mill: Entity = {
			id: 'mill',
			list_id: 'places',
			title: 'The Old Mill',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};
		const ferry: Entity = {
			id: 'ferry',
			list_id: 'places',
			title: 'The Ferry',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};

		// As above: any to ESLint, a number to svelte-check.
		const highlightTime = HIGHLIGHT_TIME as number;

		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		/** The ids of the rows highlighted as just added, in any list. */
		const highlighted = () =>
			[...document.querySelectorAll<HTMLElement>('[data-added]')].map(
				(row) => row.dataset['entity']
			);
		const inView = (name: string) => panelOf(name)?.inert === false;

		/** The screen with Quests in view, after ＋ was chosen there. */
		async function choosePlus(current?: string) {
			const screenShown = render(MainScreen, {
				href,
				lists,
				entities,
				onadd: vi.fn(),
				current
			});
			await fireEvent.click(screen.getByRole('radio', { name: 'Quests' }));
			await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
			return screenShown;
		}

		it('brings its list into view, at its top, and highlights its row once the row is there', async () => {
			const { rerender } = await choosePlus();
			await rerender({ added: 'mill' });
			expect(inView('Quests')).toBe(true);
			await vi.advanceTimersByTimeAsync(highlightTime);
			const scrollTo = vi.fn();
			const places = panelOf('Places');
			if (places) places.scrollTo = scrollTo;

			await rerender({ entities: [mill, ...entities] });

			expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
			expect(inView('Places')).toBe(true);
			expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0 });
			expect(highlighted()).toEqual(['mill']);
		});

		it('ends the highlight after its time, whatever is read meanwhile, and does not bring it back', async () => {
			const { rerender } = await choosePlus();
			await rerender({ added: 'mill', entities: [mill, ...entities] });
			await vi.advanceTimersByTimeAsync(highlightTime - 1);
			await rerender({ entities: [mill, ...entities] });
			expect(highlighted()).toEqual(['mill']);

			await vi.advanceTimersByTimeAsync(1);
			expect(highlighted()).toEqual([]);

			await fireEvent.click(screen.getByRole('radio', { name: 'Quests' }));
			await rerender({ entities: [mill, ...entities] });
			expect(highlighted()).toEqual([]);
			expect(inView('Quests')).toBe(true);
		});

		it.each([
			['before its time is over', highlightTime - 1],
			['after it', highlightTime]
		])(
			'does not show it a second time when a read lacks its row %s and a later one has it',
			async (_, time) => {
				const { rerender } = await choosePlus();
				await rerender({ added: 'mill', entities: [mill, ...entities] });
				await vi.advanceTimersByTimeAsync(time);
				await rerender({ entities });
				const scrollTo = vi.fn();
				const places = panelOf('Places');
				if (places) places.scrollTo = scrollTo;

				await rerender({ entities: [mill, ...entities] });

				expect(highlighted()).toEqual([]);
				expect(scrollTo).not.toHaveBeenCalled();
			}
		);

		it('highlights the second of two added quickly for its whole time, and the first no more', async () => {
			const { rerender } = await choosePlus();
			await rerender({ added: 'mill', entities: [mill, ...entities] });
			await vi.advanceTimersByTimeAsync(highlightTime - 1);
			await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
			await rerender({ added: undefined });
			expect(highlighted()).toEqual([]);

			await rerender({ added: 'ferry', entities: [ferry, mill, ...entities] });
			await vi.advanceTimersByTimeAsync(highlightTime - 1);

			expect(highlighted()).toEqual(['ferry']);
		});

		it.each([
			[
				'chosen a tab',
				() => fireEvent.click(screen.getByRole('radio', { name: 'Quests' })),
				undefined
			],
			[
				'put a finger on the lists, as a swipe starts',
				() => fireEvent.pointerDown(screen.getByRole('list', { name: 'Quests' })),
				undefined
			],
			[
				'scrolled the lists with a wheel',
				() => fireEvent.wheel(screen.getByRole('list', { name: 'Quests' })),
				undefined
			],
			[
				'gone on with the keyboard',
				() => fireEvent.keyDown(screen.getByRole('link', { name: 'Find the ferryman' })),
				undefined
			],
			['opened an entity', () => Promise.resolve(true), 'ferryman']
		])('leaves the list in view when the user has since %s', async (_, goOn, current) => {
			const { rerender } = await choosePlus();
			await goOn();
			await rerender({ current });

			await rerender({ added: 'mill', entities: [mill, ...entities] });

			expect(inView('Quests')).toBe(true);
			expect(highlighted()).toEqual(['mill']);
		});

		it('brings its list into view beside an open panel too, with the row of that entity marked', async () => {
			const { rerender } = await choosePlus('ferryman');

			await rerender({ added: 'mill', entities: [mill, ...entities] });

			expect(inView('Places')).toBe(true);
			expect(highlighted()).toEqual(['mill']);
			expect(document.querySelector('[aria-current="page"]')?.textContent).toContain(
				'Find the ferryman'
			);
		});

		it('leaves no timer behind when the screen goes', async () => {
			const { rerender, unmount } = await choosePlus();
			const before = vi.getTimerCount();
			await rerender({ added: 'mill', entities: [mill, ...entities] });
			expect(vi.getTimerCount()).toBe(before + 1);

			unmount();

			expect(vi.getTimerCount()).toBe(before);
		});

		it('leaves keyboard focus where it is', async () => {
			const { rerender } = await choosePlus();
			const plus = screen.getByRole('button', { name: m.add_entity() });
			plus.focus();

			await rerender({ added: 'mill', entities: [mill, ...entities] });

			expect(document.activeElement).toBe(plus);
		});

		it('shows nothing of one in a list that is not shown', async () => {
			const { rerender } = await choosePlus();

			await rerender({ added: 'mill', entities: [{ ...mill, list_id: 'gone' }, ...entities] });

			expect(inView('Quests')).toBe(true);
			expect(highlighted()).toEqual([]);
		});
	});
});
