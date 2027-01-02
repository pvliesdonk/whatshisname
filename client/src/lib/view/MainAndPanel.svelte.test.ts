// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entity, List } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { mediaQueries } from '../../../tests/support/media.ts';
import {
	arrive,
	navigation,
	resetNavigation,
	state,
	type Place
} from '../../../tests/support/navigation.ts';
import MainAndPanel from './MainAndPanel.svelte';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

/** The route of a page that shows both, its second parameter naming the entity. */
const ROUTE = '/[[campaign]]/[[entity]]';

/** The main screen's address, or with an entity its panel's. */
function at(entity?: string): Place {
	return { route: { id: ROUTE }, params: entity === undefined ? {} : { entity } };
}

const inn: Entity = {
	id: 'inn',
	list_id: 'places',
	title: 'The Bitter Cup',
	summary: 'The only inn.',
	parent_id: null,
	latest_session_number: null
};
const mill: Entity = {
	id: 'mill',
	list_id: 'places',
	title: 'The Old Mill',
	summary: '',
	parent_id: null,
	latest_session_number: null
};
const places: List = {
	id: 'places',
	name: 'Places',
	place: 1,
	has_checkbox: false,
	has_nesting: false,
	archived: false
};
const archivedPlaces: List = { ...places, archived: true };

describe("the main screen and an entity's panel", { tags: ['medium'] }, () => {
	beforeEach(() => {
		resetNavigation(ROUTE);
		vi.stubGlobal('matchMedia', mediaQueries());
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const onleft = vi.fn();

	// A main screen of one line, and a panel that is a button for its Back,
	// named by what the panel is given.
	function show(
		opened?: string,
		lists: readonly List[] = [places],
		archivedLists: readonly List[] = []
	) {
		state.page.params = opened === undefined ? {} : { entity: opened };
		return render(MainAndPanel, {
			lists,
			archivedLists,
			entities: [inn, mill],
			opened,
			home: '#/',
			onleft,
			top: createRawSnippet(() => ({ render: () => '<p>the bar</p>' })),
			main: createRawSnippet((shown: () => Entity | undefined) => ({
				render: () => '<p></p>',
				setup: (line) => {
					$effect(() => {
						line.textContent = `the lists, with ${shown()?.id ?? 'none'} opened`;
					});
				}
			})),
			panel: createRawSnippet(
				(
					shown: () => { entity: Entity; list: List },
					beside: () => boolean,
					onback: () => () => void
				) => ({
					render: () => '<button></button>',
					setup: (button) => {
						$effect(() => {
							const { entity, list } = shown();
							button.textContent = `${entity.title} in ${list.name}${beside() ? ', beside' : ''}`;
						});
						button.addEventListener('click', onback());
					}
				})
			)
		});
	}

	/** Whether the main screen can be reached: nothing that holds it is inert. */
	function mainInReach(): boolean {
		let element: HTMLElement | null = screen.getByText(/^the lists/);
		while (element && !element.inert) element = element.parentElement;
		return element === null;
	}

	it('covers the main screen with the panel on a phone, and keeps it out of reach', () => {
		show('inn');

		expect(screen.getByRole('button', { name: 'The Bitter Cup in Places' })).toBeTruthy();
		expect(mainInReach()).toBe(false);
	});

	it("gives an archived list's entity a panel, and keeps it open once the list is archived or in use again", async () => {
		const { rerender } = show('inn', [], [archivedPlaces]);
		const panel = screen.getByRole('button', { name: 'The Bitter Cup in Places' });

		await rerender({ lists: [places], archivedLists: [] });
		expect(screen.getByRole('button')).toBe(panel);

		await rerender({ lists: [], archivedLists: [archivedPlaces] });
		expect(screen.getByRole('button')).toBe(panel);
	});

	it('shows the main screen alone on a phone before an entity is chosen', () => {
		show();

		expect(mainInReach()).toBe(true);
		expect(screen.queryByText(m.pane_choose())).toBeNull();
	});

	it.each([
		['no entity has that identity', 'nobody', [places]],
		['its list is not there', 'inn', [{ ...places, id: 'quests' }]]
	])('shows the main screen alone when the address names an entity and %s', (_, id, lists) => {
		show(id, lists);

		expect(screen.getByText('the lists, with none opened')).toBeTruthy();
		expect(mainInReach()).toBe(true);
		expect(screen.queryByRole('button')).toBeNull();
	});

	it('puts the panel beside the main screen from 840 px, and leaves that in reach', () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		show('inn');

		expect(screen.getByRole('button', { name: 'The Bitter Cup in Places, beside' })).toBeTruthy();
		expect(mainInReach()).toBe(true);
		expect(screen.queryByText(m.pane_choose())).toBeNull();
	});

	it('says what to do in the pane before an entity is chosen', () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		show();

		expect(screen.getByText(m.pane_choose())).toBeTruthy();
	});

	it('asks to choose nothing while there is no list to choose from', () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		show(undefined, []);

		expect(screen.queryByText(m.pane_choose())).toBeNull();
	});

	it('changes the panel in place when its entity is read again, and starts afresh for another', async () => {
		const { rerender } = show('inn');
		const panel = screen.getByRole('button');
		panel.focus();

		await rerender({ entities: [{ ...inn, title: 'The Sweet Cup' }, mill] });
		expect(screen.getByRole('button', { name: 'The Sweet Cup in Places' })).toBe(panel);
		expect(document.activeElement).toBe(panel);

		await rerender({ opened: 'mill' });
		expect(screen.getByRole('button', { name: 'The Old Mill in Places' })).not.toBe(panel);
	});

	// A row's link, and the browser's forward from the main screen, each leave the main screen behind the panel.
	it.each([
		['a row opened the panel', { type: 'link' }],
		["the browser's forward brought it back", { type: 'popstate', delta: 1 }]
	])('goes back in the history to the main screen when %s', async (_, how) => {
		const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
		show('inn');
		arrive({ from: at(), ...how });

		await fireEvent.click(screen.getByRole('button'));

		expect(back).toHaveBeenCalledOnce();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it('still goes back in the history once a mention of the entity whose panel is open was followed', async () => {
		const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
		show('inn');
		arrive({ from: at(), type: 'link' });
		arrive({ from: at('inn'), type: 'link' });

		await fireEvent.click(screen.getByRole('button'));

		expect(back).toHaveBeenCalledOnce();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it.each([
		['the app opened on the panel', { from: null, type: 'enter' }],
		['a mention in another panel opened it', { from: at('mill'), type: 'link' }],
		[
			'the browser went to an earlier visit to the same panel',
			{ from: at('inn'), type: 'popstate', delta: -2 }
		],
		["the browser's back brought it", { from: at(), type: 'popstate', delta: -1 }],
		[
			"a link in another campaign's lists opened it",
			{ from: { ...at(), params: { campaign: 'low-tide' } }, type: 'link' }
		]
	])("goes to the main screen in the panel's place in the history when %s", async (_, how) => {
		show('inn');
		arrive(how);

		await fireEvent.click(screen.getByRole('button'));

		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/', { replace: true });
	});

	it.each([
		["the entity's title while its panel shows", 'inn', 'The Bitter Cup · Whatshisname'],
		["the notebook's name on the main screen", undefined, 'Whatshisname']
	])('titles the document with %s', (_, opened, title) => {
		show(opened);

		expect(document.title).toBe(title);
	});

	it('says which panel was left once the main screen shows again', () => {
		show();

		arrive({ from: at('inn'), type: 'popstate', delta: -1 });

		expect(onleft).toHaveBeenCalledExactlyOnceWith('inn');
	});

	it("says nothing of a panel that was left in another campaign, whose row isn't here", () => {
		show();

		arrive({
			from: { ...at(), params: { campaign: 'low-tide', entity: 'inn' } },
			type: 'popstate',
			delta: -1
		});

		expect(onleft).not.toHaveBeenCalled();
	});
});
