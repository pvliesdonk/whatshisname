// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The list for an @ with the field it belongs to, as a sheet has them (SheetEntry.svelte).

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saltRoad, serving } from '../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import { createApi } from '#lib/api/client.ts';
import { newMention } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import { TYPING_PAUSE } from '#lib/title-matches.svelte.ts';
import { setMentionSource, type MentionSource } from './mention-offer.svelte.ts';
import SheetEntry from './SheetEntry.svelte';
import type { SessionView } from './types.ts';

const CUP = '@The Bitter Cup';
const FERRYMAN = '@Find the ferryman';

/** The end of a sheet with this text, on a page that knows a campaign, or that sets no source. */
function sheetWith(stored: string, { source = true } = {}) {
	let text = $state.raw(stored);
	let saving = $state(false);
	let known = $state(true);
	let reads = $state(0);
	let asks: { latest: SessionView; next: number } | undefined = $state.raw();
	const { lists, entities: read } = saltRoad();
	const entities = read.map((entity) =>
		entity.title === 'Find the ferryman' ? { ...entity, latest_session_number: 2 } : entity
	);
	const inUse = lists.filter(({ archived }) => !archived);
	const asked = vi.fn(serving(saltRoad()));
	const given: MentionSource = {
		api: createApi({ baseUrl: 'http://api.test', fetch: asked }),
		known: () =>
			known && reads >= 0
				? { campaign: 'salt-road', lists: [...inUse], entities: [...entities] }
				: undefined
	};
	// What a page does around the sheet it draws.
	const OnPage: typeof SheetEntry = (...drawn) => {
		if (source) setMentionSource(given);
		return SheetEntry(...drawn);
	};
	const dialog = document.createElement('dialog');
	dialog.setAttribute('open', '');
	document.body.append(dialog);
	const { unmount } = render(OnPage, {
		target: dialog,
		context: new Map(),
		props: {
			label: 'Entry',
			get text() {
				return text;
			},
			set text(changed) {
				text = changed;
			},
			entities,
			get saving() {
				return saving;
			},
			notSaved: undefined,
			session: 3,
			get asks() {
				return asks;
			},
			onanswer: vi.fn(),
			action: 'Save',
			ready: true,
			oncancel: vi.fn(),
			onsave: vi.fn()
		}
	});
	const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Entry' });
	field.focus();
	return {
		field,
		dialog,
		unmount,
		asked,
		stored: () => text,
		type: async (shown: string) => {
			field.value = shown;
			field.setSelectionRange(shown.length, shown.length);
			await fireEvent.input(field);
		},
		give: (changed: string) => {
			text = changed;
			flushSync();
		},
		save: () => {
			saving = true;
			flushSync();
		},
		readAgain: () => {
			reads++;
			flushSync();
		},
		ask: () => {
			asks = { latest: { number: 2, date: '2026-12-23' }, next: 3 };
			flushSync();
		},
		endLogin: () => {
			known = false;
			flushSync();
		},
		press: (key: string, on: Element = field) => fireEvent.keyDown(on, { key }),
		pause: async () => {
			await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
			flushSync();
		}
	};
}

const list = () => screen.queryByRole('listbox', { name: m.mention_offer() });
/** The names of the entities in it, without the list and the session after them. */
const offered = () =>
	screen
		.queryAllByRole('option')
		.map((row) => row.firstElementChild?.textContent)
		.filter((name) => name !== undefined);
/** The row that makes a new entity of this title in a list. */
const making = (title: string, name: string) =>
	screen.getByRole('option', { name: m.mention_create_in({ title, list: name }) });
/** Clicks as this pointer, or as none by -1, which a browser gives such a click. */
const clickAs = (pointerId: number, on: Element) =>
	fireEvent(on, new PointerEvent('click', { bubbles: true, cancelable: true, pointerId }));
/** What each row says of its place in the list. */
const places = () =>
	screen
		.queryAllByRole('option')
		.map((each) => `${String(each.ariaPosInSet)} of ${String(each.ariaSetSize)}`);
/** What the line above the list says. */
const said = () => document.querySelector('.popup [aria-live=polite]')?.textContent;
/** What a row says after the title. */
const about = (title: string) => row(title).lastElementChild?.textContent;
const row = (title: string) => screen.getByRole('option', { name: new RegExp(title) });

describe('the list for an @ in a sheet', { tags: ['medium'] }, () => {
	let takeAway: (() => void)[];
	beforeEach(() => {
		vi.useFakeTimers();
		takeAway = [standInForDialogs(), standInForInsertText()];
	});
	afterEach(() => {
		vi.useRealTimers();
		for (const undo of takeAway) undo();
	});

	it('comes with an @, says how many there are and where each is, and narrows as the user types', async () => {
		const { type, pause } = sheetWith('');
		expect(list()).toBeNull();

		await type('Ask @');
		expect(offered()).toEqual([CUP, FERRYMAN]);
		expect(said()).toBe(m.mention_offer_count({ count: 2 }));
		expect(about(CUP)).toBe('Places');
		expect(about(FERRYMAN)).toBe(`Quests · ${m.row_latest_session({ number: 2 })}`);

		await type('Ask @fer');
		await pause();
		expect(offered()).toEqual([FERRYMAN]);
		expect(said()).toBe(m.mention_offer_count({ count: 1 }));

		await type('Ask @ferx,');
		expect(list()).toBeNull();
		expect(said()).toBe('');
	});

	it('comes by itself with an answer that brings no entities, to make one in each list in use', async () => {
		const { field, type, pause } = sheetWith('');
		await type('Ask @');
		await type('Ask @ferx');
		await pause();

		expect(offered()).toEqual([]);
		expect(said()).toBe(m.mention_offer_none());
		const rows = [making('ferx', 'Quests'), making('ferx', 'Places')];
		expect(screen.getAllByRole('option')).toEqual(rows);
		expect(rows.map((each) => each.textContent.trim())).toEqual(['Quests', 'Places']);
		expect(places()).toEqual(['1 of 2', '2 of 2']);
		expect(list()?.textContent).toContain(m.mention_create({ title: 'ferx' }));
		expect(field.getAttribute('aria-controls')).toBe(list()?.id);
	});

	it('has the lists after the entities that match, and counts the entities alone above them', async () => {
		const { field, type, press, pause } = sheetWith('');
		await type('Ask @fer');
		await pause();

		expect(offered()).toEqual([FERRYMAN]);
		expect(said()).toBe(m.mention_offer_count({ count: 1 }));
		expect(places()).toEqual(['1 of 3', '2 of 3', '3 of 3']);
		expect(screen.getAllByRole('option').at(-1)).toBe(making('fer', 'Places'));

		await press('ArrowUp');
		expect(field.getAttribute('aria-activedescendant')).toBe(making('fer', 'Places').id);
		expect(screen.getAllByRole('option', { selected: true })).toEqual([making('fer', 'Places')]);
	});

	it('goes with the seventh word when no entity matches, and the field has the focus of its row', async () => {
		const { field, type, pause } = sheetWith('');
		await type('Ask @ferx of the old mill road');
		await pause();
		making('ferx of the old mill road', 'Places').focus();

		await type('Ask @ferx of the old mill road a');
		await pause();

		expect(list()).toBeNull();
		expect(said()).toBe('');
		expect(field.hasAttribute('aria-controls')).toBe(false);
		expect(document.activeElement).toBe(field);
	});

	it('has the new name follow each letter, in the same rows, while an answer is under way', async () => {
		const { field, type, press, pause } = sheetWith('');
		await type('Ask @fer');
		await pause();
		const inPlaces = making('fer', 'Places');
		await press('ArrowUp');

		await type('Ask @fern ');

		expect(offered()).toEqual([FERRYMAN]);
		expect(making('fern', 'Places')).toBe(inPlaces);
		expect(inPlaces.getAttribute('aria-selected')).toBe('false');
		expect(field.hasAttribute('aria-activedescendant')).toBe(false);
	});

	it.each([
		['Enter', async (press: (key: string) => Promise<boolean>) => press('Enter')],
		['a click alone', () => fireEvent.click(making('The Dam', 'Places'))],
		['Space on the row', () => fireEvent.keyDown(making('The Dam', 'Places'), { key: ' ' })]
	])('puts an entity to be made in the text by %s, and goes', async (_, choose) => {
		const { field, stored, type, press, pause } = sheetWith('');
		await type('Ask @The Dam');
		await pause();
		await press('ArrowUp');

		await choose(press);

		expect(field.value).toBe('Ask @The Dam ');
		expect(stored()).toBe(`Ask ${newMention('places', 'The Dam')} `);
		expect(list()).toBeNull();
	});

	it.each([
		['another row', () => making('The Dam', 'Quests')],
		['something else', () => document.body]
	])(
		'makes nothing by a click whose press began on %s, as when the rows moved under a finger',
		async (_, where) => {
			const { stored, type, pause } = sheetWith('');
			await type('Ask @The Dam');
			await pause();

			await fireEvent.pointerDown(where());
			await fireEvent.pointerUp(making('The Dam', 'Places'));
			await clickAs(2, making('The Dam', 'Places'));
			expect(stored()).toBe('Ask @The Dam');
			expect(list()).not.toBeNull();

			// The next one, also without a press, as by a screen reader.
			await fireEvent.click(making('The Dam', 'Places'));
			expect(stored()).toBe(`Ask ${newMention('places', 'The Dam')} `);
		}
	);

	it.each([
		[
			'became a scroll',
			async (row: Element) => {
				await fireEvent.pointerDown(row);
				await fireEvent.pointerCancel(row);
			}
		],
		['was a right click', (row: Element) => fireEvent.pointerDown(row, { button: 2 })]
	])('is chosen from by a click without a press after one that %s', async (_, press) => {
		const { stored, type, pause } = sheetWith('');
		await type('Ask @The Dam');
		await pause();

		await press(making('The Dam', 'Quests'));
		await fireEvent.click(making('The Dam', 'Places'));

		expect(stored()).toBe(`Ask ${newMention('places', 'The Dam')} `);
	});

	it('is chosen from by a click that no pointer made after a press on its scrollbar, which ends without a click', async () => {
		const { stored, type, pause } = sheetWith('');
		await type('Ask @The Dam');
		await pause();
		const scrolled = screen.getByRole('listbox');

		await fireEvent.pointerDown(scrolled);
		await fireEvent.pointerUp(scrolled);
		await clickAs(-1, making('The Dam', 'Places'));

		expect(stored()).toBe(`Ask ${newMention('places', 'The Dam')} `);
	});

	it('has the sheet show the line with the @ when something comes in it, also with only lists to choose from', async () => {
		const { type, pause, ask } = sheetWith('');
		await type('Ask @ferx');
		await pause();
		const shown: unknown[] = [];
		vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
			shown.push(this);
		});

		ask();

		expect(shown.at(-1)).toBe(document.querySelector('[data-asked]'));
	});

	it('is what the field names to a screen reader, with the entity that is selected', async () => {
		const { field, type, press } = sheetWith('');
		expect(field.getAttribute('aria-autocomplete')).toBe('list');
		expect(field.getAttribute('aria-haspopup')).toBe('listbox');
		expect(field.hasAttribute('aria-controls')).toBe(false);

		await type('@');
		expect(field.getAttribute('aria-controls')).toBe(list()?.id);
		expect(field.hasAttribute('aria-activedescendant')).toBe(false);

		await press('ArrowDown');
		expect(field.getAttribute('aria-activedescendant')).toBe(row(CUP).id);
		expect(screen.getAllByRole('option', { selected: true })).toEqual([row(CUP)]);
		expect(row(CUP).getAttribute('aria-posinset')).toBe('1');
		expect(row(CUP).getAttribute('aria-setsize')).toBe('2');
	});

	it.each([
		['Enter', async (press: (key: string) => Promise<boolean>) => press('Enter')],
		['a click alone', () => fireEvent.click(row(CUP))]
	])('puts the entity in the text by %s, and goes', async (_, choose) => {
		const { field, stored, type, press } = sheetWith('');
		await type('Ask @');
		await press('ArrowDown');

		await choose(press);

		expect(field.value).toBe(`Ask ${CUP} `);
		expect(stored()).toBe('Ask @[e:inn] ');
		expect(list()).toBeNull();
	});

	it('leaves the field its focus when it is pressed', async () => {
		const { type } = sheetWith('');
		await type('@');

		// Not prevented, a browser would move the focus.
		expect(await fireEvent.mouseDown(row(CUP))).toBe(false);
	});

	it('stays while a row has focus, whose Esc goes back to the field', async () => {
		const { field, type, press } = sheetWith('');
		await type('@');

		row(CUP).focus();
		expect(offered()).toEqual([CUP, FERRYMAN]);
		row(FERRYMAN).focus();
		expect(await press('Escape', row(FERRYMAN))).toBe(false);

		expect(list()).toBeNull();
		expect(document.activeElement).toBe(field);
	});

	it.each(['Enter', 'Tab', ' '])(
		'mentions the row that has focus by “%s”, whichever the arrows selected',
		async (key) => {
			const { field, type, press } = sheetWith('');
			await type('@');
			await press('ArrowDown');

			row(FERRYMAN).focus();
			expect(await press(key, row(FERRYMAN))).toBe(false);

			expect(field.value).toBe(`${FERRYMAN} `);
		}
	);

	it('gives the field its focus back when an answer takes the row away that has it', async () => {
		const { field, type, pause } = sheetWith('');
		await type('@');
		await type('@fer');

		row(CUP).focus();
		await pause();

		expect(document.activeElement).toBe(field);
		expect(offered()).toEqual([FERRYMAN]);
	});

	it('shows another answer from its first row, and not the same one', async () => {
		const { type, pause, readAgain } = sheetWith('');
		await type('@');
		const shown = list();
		if (!shown) throw new Error('nothing is offered');
		shown.scrollTop = 100;

		readAgain();
		expect(shown.scrollTop).toBe(100);

		await type('@fer');
		await pause();

		expect(list()).toBe(shown);
		expect(shown.scrollTop).toBe(0);

		shown.scrollTop = 100;
		await type('@ferx');
		await pause();
		expect(list()).toBe(shown);
		expect(shown.scrollTop).toBe(0);
	});

	it('has the sheet scroll as more is typed, and not when the same entities are read again', async () => {
		const { type, readAgain } = sheetWith('');
		await type('Ask @');
		const scrolls = vi.spyOn(Element.prototype, 'scrollIntoView');

		readAgain();
		expect(scrolls).not.toHaveBeenCalled();

		await type('Ask @f');
		expect(scrolls).toHaveBeenCalled();
	});

	it('gives the sheet more room to scroll clear of it, and takes that back', async () => {
		const { dialog, type } = sheetWith('');

		await type('@');
		// As high as the foot of the sheet, which has no height in jsdom.
		expect(dialog.style.scrollPaddingBottom).toBe('0px');

		await type('@ ');
		expect(dialog.style.scrollPaddingBottom).toBe('');
	});

	it.each([
		['the field', () => screen.getByRole('textbox')],
		['a row', () => row(CUP)]
	])('goes when the focus goes from %s to something else', async (_, from) => {
		const { type, pause } = sheetWith('');
		await type('@');
		from().focus();

		screen.getByRole('button', { name: 'Save' }).focus();
		await pause();

		expect(list()).toBeNull();
	});

	it.each(['pointerUp', 'pointerCancel'] as const)(
		'stays where it is while a mouse or a finger is down on something else, until %s',
		async (letGo) => {
			const { type, pause } = sheetWith('');
			await type('@');
			const cancel = screen.getByRole('button', { name: m.sheet_cancel() });

			await fireEvent.pointerDown(document.body);
			cancel.focus();
			await pause();
			expect(list()).not.toBeNull();

			await fireEvent[letGo](document.body);
			// Still there for the click, which comes at once.
			expect(list()).not.toBeNull();
			await pause();
			expect(list()).toBeNull();
		}
	);

	it('goes with the focus also after a press that the browser never said the end of', async () => {
		const { field, type, press, pause } = sheetWith('');
		// As a right click can be, whose menu takes what follows.
		await fireEvent.pointerDown(field);
		await type('@');

		await press('Tab');
		screen.getByRole('button', { name: m.sheet_cancel() }).focus();
		await pause();

		expect(list()).toBeNull();
	});

	it('stays when a press leaves the field its focus', async () => {
		const { type, pause } = sheetWith('');
		await type('@');

		await fireEvent.pointerDown(row(CUP));
		await fireEvent.pointerUp(row(CUP));
		await pause();

		expect(list()).not.toBeNull();
	});

	it('goes when the caret is moved away', async () => {
		const { field, type } = sheetWith('');
		await type('Ask @');

		field.setSelectionRange(2, 2);
		await fireEvent(document, new Event('selectionchange'));

		expect(list()).toBeNull();
	});

	it('stays when the caret is said to move before the field’s letters are read', async () => {
		const { field, type } = sheetWith('');
		await type('Ask @');
		await type('Ask @f');

		// As a browser can tell of its caret before the input that took a letter away.
		field.value = 'Ask @';
		await fireEvent(document, new Event('selectionchange'));

		expect(offered()).toEqual([CUP, FERRYMAN]);
	});

	it.each(['save', 'endLogin'] as const)(
		'goes on %s, and no answer brings it back',
		async (how) => {
			const sheet = sheetWith('');
			await sheet.type('Ask @');
			await sheet.type('Ask @fer');

			sheet[how]();
			expect(list()).toBeNull();

			await sheet.pause();
			expect(list()).toBeNull();
		}
	);

	it.each(['He left.', ''])('goes when another text, “%s”, comes in its place', async (other) => {
		const { type, give } = sheetWith('');
		await type('Ask @');

		give(other);

		expect(list()).toBeNull();
	});

	it('asks nothing any more once the field is gone', async () => {
		const { type, unmount, pause, asked } = sheetWith('');
		await type('Ask @fer');

		unmount();
		await pause();

		expect(asked).not.toHaveBeenCalled();
	});

	it('is not there on a page that sets no source, whose field is as any other', async () => {
		const { field, type } = sheetWith('', { source: false });

		await type('Ask @');

		expect(list()).toBeNull();
		expect(field.hasAttribute('aria-autocomplete')).toBe(false);
		expect(field.hasAttribute('aria-haspopup')).toBe(false);
	});

	it('is drawn within the sheet’s end, before its buttons', async () => {
		const { type } = sheetWith('');
		await type('@');

		const foot = screen.getByRole('button', { name: 'Save' }).parentElement;
		if (!foot) throw new Error('no buttons');
		const drawn = within(foot).getByRole('listbox');
		const cancel = within(foot).getByRole('button', { name: m.sheet_cancel() });
		expect(drawn.compareDocumentPosition(cancel)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});
});
