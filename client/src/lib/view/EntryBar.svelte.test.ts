// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnsavedText } from '#lib/journal.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import { entities as known, onPage } from '../../../tests/support/mentions.ts';
import { FakeVisualViewport } from '../../../tests/support/viewport.ts';
import { TYPING_PAUSE } from '#lib/title-matches.svelte.ts';
import EntryBar from './EntryBar.svelte';

interface Asks {
	latest: { number: number; date: string };
	next: number;
}

function field(): HTMLTextAreaElement {
	return screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
}

function send(): HTMLButtonElement {
	return screen.getByRole<HTMLButtonElement>('button', { name: m.bar_send() });
}

/** The bar without a text yet, on session 13 unless it asks. */
function bar(props: { asks?: Asks; onanswer?: (session: number) => void } = {}) {
	const { asks, onanswer = vi.fn() } = props;
	const session = asks ? undefined : 13;
	const text = new UnsavedText();
	render(EntryBar, { text, entities: [], session, asks, onanswer, onsave: vi.fn() });
}

describe("the bar that adds to tonight's entry", { tags: ['medium'] }, () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('names the session the entry is in', () => {
		bar();

		expect(field().placeholder).toBe(m.bar_placeholder({ number: 13 }));
	});

	it.each([
		['this', m.bar_renumbered({ before: 14, number: 13 })],
		['next', m.bar_next_renumbered({ number: 13 })]
	] as const)(
		'says politely that the session chosen as “%s” has another number, apart from what became of the text',
		async (choice, words) => {
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			const text = new UnsavedText();
			const props = {
				text,
				entities: [],
				session: 13,
				asks: undefined,
				renumbered: { choice, before: 14, number: 13 },
				onanswer: vi.fn(),
				onsave: vi.fn()
			};
			const { rerender } = render(EntryBar, props);
			// The region is there before the words are, which a screen reader then says.
			expect(screen.queryByText(words)).toBeNull();

			vi.runAllTimers();
			flushSync();

			const said = screen.getByText(words);
			expect(said.getAttribute('aria-live')).toBe('polite');
			text.added = { session: { id: 'tonight', number: 13 }, wasThere: false };
			flushSync();
			expect(screen.getByRole('status').textContent.trim()).toBe(m.bar_added({ number: 13 }));
			expect(screen.getByText(words)).toBe(said);
			await rerender({ ...props, renumbered: undefined });
			expect(screen.queryByText(words)).toBeNull();
		}
	);

	it('waits for text before it sends: blanks are none', async () => {
		bar();
		expect(send().disabled).toBe(true);

		await fireEvent.input(field(), { target: { value: ' \n ' } });
		expect(send().disabled).toBe(true);

		await fireEvent.input(field(), { target: { value: 'Found his coat.' } });
		expect(send().disabled).toBe(false);
	});

	it('rises above an on-screen keyboard', () => {
		const viewport = new FakeVisualViewport(915);
		vi.stubGlobal('visualViewport', viewport);
		vi.stubGlobal('innerHeight', 915);
		bar();

		// The keyboard takes the bottom 415 pixels.
		viewport.move(500, 0, 'resize');

		expect(field().closest<HTMLElement>('.bar')?.style.getPropertyValue('--visible-bottom')).toBe(
			'415px'
		);
	});

	// A while after session 3 started: the bar asks whether it is still session 3.
	const asks = { latest: { number: 3, date: '2026-12-05' }, next: 4 };

	it('asks above the field, names no session, and waits for the answer before it sends', async () => {
		bar({ asks });

		expect(screen.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeTruthy();
		expect(field().placeholder).toBe(m.bar_placeholder_asking());
		await fireEvent.input(field(), { target: { value: 'Found his coat.' } });
		expect(send().disabled).toBe(true);
	});

	it('says the answer, and gives the field focus in place of the button that went', async () => {
		const onanswer = vi.fn();
		bar({ asks, onanswer });

		await fireEvent.click(screen.getByRole('button', { name: m.session_add({ number: 3 }) }));

		expect(onanswer).toHaveBeenCalledExactlyOnceWith(3);
		expect(document.activeElement).toBe(field());
	});

	/** The bar with a text typed in it. */
	function saving(problem?: string) {
		const text = new UnsavedText();
		text.text = 'Found his coat.';
		const onsave = vi.fn();
		const props = { text, entities: [], session: 13, asks: undefined, onanswer: vi.fn(), onsave };
		return { ...render(EntryBar, { ...props, notSaved: problem }), text, onsave };
	}

	it('shows a mention by its title, once for a screen reader, and scrolls what tints it along', () => {
		const text = new UnsavedText();
		text.text = 'Ask @[e:mill].';
		const mill = { id: 'mill', list_id: '', title: 'Old Mill', summary: '' };
		const entities = [{ ...mill, parent_id: null, latest_session_number: null }];
		const others = { session: 13, asks: undefined, onanswer: vi.fn(), onsave: vi.fn() };
		render(EntryBar, { text, entities, ...others });
		expect(field().value).toBe('Ask @Old Mill.');
		expect(screen.queryByText(/Old Mill/)).toBeNull();

		field().scrollTop = 24;
		field().dispatchEvent(new Event('scroll'));

		expect(document.querySelector('[inert]')?.scrollTop).toBe(24);
	});

	it('leaves the text to its caller, and gives the field focus, so that the keyboard stays', async () => {
		const { onsave } = saving();
		send().focus();

		await fireEvent.click(send());

		expect(onsave).toHaveBeenCalledOnce();
		expect(field().value).toBe('Found his coat.');
		expect(document.activeElement).toBe(field());
	});

	it('says while it is being saved that it is, and lets the user type on', () => {
		const { text } = saving();

		text.saving = true;
		flushSync();

		expect(screen.getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(field().readOnly || field().disabled).toBe(false);
		expect(send().getAttribute('aria-disabled')).toBe('true');
		expect(send().disabled).toBe(false);
	});

	it.each([
		['', false, m.bar_added({ number: 13 })],
		[' and that it was started before', true, m.bar_added_was_there({ number: 13 })]
	])('says which session it went into%s, until the user types', async (_, wasThere, words) => {
		const { text } = saving();
		text.text = '';
		text.added = { session: { id: 'tonight', number: 13 }, wasThere };
		flushSync();
		expect(screen.getByRole('status').textContent.trim()).toBe(words);

		await fireEvent.input(field(), { target: { value: 'H' } });

		expect(screen.getByRole('status').textContent.trim()).toBe('');
	});

	it('says no more which session it went into once that has another number', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const text = new UnsavedText();
		text.added = { session: { id: 'tonight', number: 13 }, wasThere: false };
		const renumbered = { choice: 'this', before: 13, number: 12 } as const;
		const props = { text, entities: [], asks: undefined, onanswer: vi.fn(), onsave: vi.fn() };
		const { rerender } = render(EntryBar, { ...props, session: 13 });
		expect(screen.getByRole('status').textContent.trim()).toBe(m.bar_added({ number: 13 }));

		await rerender({ ...props, session: 12, renumbered, numberNow: () => 12 });
		vi.runAllTimers();
		flushSync();

		expect(screen.getByRole('status').textContent.trim()).toBe('');
		const said = screen.getByText(m.bar_renumbered({ before: 13, number: 12 }));
		// Hidden by its class alone, whose style jsdom does not have: nothing else here tells that it shows.
		expect(said.classList.contains('unseen')).toBe(false);
	});

	it('says why it was not saved over the text, which can be sent again', () => {
		saving('The server did not answer.');

		expect(screen.getByRole('alert').textContent).toContain('The server did not answer.');
		expect(field().value).toBe('Found his coat.');
		expect(send().disabled).toBe(false);
	});

	it('says that the text is kept with why it was not saved, and only while it is', () => {
		const { text } = saving('The server did not answer.');
		const alert = () => screen.getByRole('alert').textContent;
		expect(alert()).not.toContain(m.text_kept());

		text.kept = true;
		flushSync();
		expect(alert()).toContain(m.text_kept());
		expect(screen.queryByText(m.text_not_kept())).toBeNull();

		text.kept = false;
		flushSync();
		expect(alert()).not.toContain(m.text_kept());
	});

	it('warns, politely, for as long as the browser refuses to keep the text', () => {
		const { text } = saving();
		expect(screen.queryByText(m.text_not_kept())).toBeNull();

		text.kept = false;
		flushSync();
		const warning = screen.getByText(m.text_not_kept());
		expect(warning.closest('[aria-live="polite"]')).not.toBeNull();

		text.kept = true;
		flushSync();
		expect(screen.queryByText(m.text_not_kept())).toBeNull();
	});

	it('waits to send while it is not known which session the text goes into', () => {
		const text = new UnsavedText();
		text.text = 'Found his coat.';
		const unknown = { session: undefined, asks: undefined };
		render(EntryBar, { text, entities: [], ...unknown, onanswer: vi.fn(), onsave: vi.fn() });

		expect(send().disabled).toBe(true);
	});
});

describe('the entities that the bar offers for an @', { tags: ['medium'] }, () => {
	let undo: () => void;
	beforeEach(() => {
		vi.useFakeTimers();
		undo = standInForInsertText();
	});
	afterEach(() => {
		vi.useRealTimers();
		undo();
	});

	const list = () => screen.queryByRole('listbox', { name: m.mention_offer() });
	const later = async () => {
		await vi.advanceTimersByTimeAsync(TYPING_PAUSE);
		flushSync();
	};

	/** The bar on a page that knows a campaign, with this typed in it. */
	async function typing(shown: string, asks?: Asks) {
		const text = new UnsavedText();
		const onanswer = vi.fn();
		const onsave = vi.fn();
		const session = asks ? undefined : 3;
		render(onPage(EntryBar), {
			context: new Map(),
			props: { text, entities: known, session, asks, onanswer, onsave }
		});
		field().focus();
		const type = async (now: string) => {
			field().value = now;
			field().setSelectionRange(now.length, now.length);
			await fireEvent.input(field());
		};
		await type(shown);
		return { text, onanswer, onsave, type };
	}

	it('stand in a list above the field, which names it, and one goes in the text', async () => {
		const { text } = await typing('Ask @');
		expect(screen.getAllByRole('option')).toHaveLength(2);
		expect(field().getAttribute('aria-controls')).toBe(list()?.id);
		expect(list()?.compareDocumentPosition(field())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

		await fireEvent.keyDown(field(), { key: 'ArrowDown' });
		await fireEvent.keyDown(field(), { key: 'Enter' });

		expect(text.text).toBe('Ask @[e:inn] ');
		expect(list()).toBeNull();
	});

	it('go on Esc, which leaves the text and the focus', async () => {
		await typing('Ask @');

		await fireEvent.keyDown(field(), { key: 'Escape' });

		expect(list()).toBeNull();
		expect(field().value).toBe('Ask @');
		expect(document.activeElement).toBe(field());
	});

	it('go on send, and an answer that comes later brings none back', async () => {
		const { onsave, type } = await typing('Ask @');
		await type('Ask @fer');
		expect(list()).not.toBeNull();

		// By itself, as without a pointer: the field keeps the focus.
		await fireEvent.click(send());
		expect(onsave).toHaveBeenCalledOnce();
		expect(list()).toBeNull();

		await later();
		expect(list()).toBeNull();
	});

	it('leave the question of which session its answer, and the field its focus', async () => {
		const latest = { number: 3, date: '2026-12-05' };
		const { onanswer } = await typing('Ask @', { latest, next: 4 });
		const answer = screen.getByRole('button', { name: m.session_add({ number: 3 }) });

		// As a mouse does, which takes the focus before its click.
		await fireEvent.pointerDown(document.body);
		answer.focus();
		await later();
		expect(list()).not.toBeNull();
		await fireEvent.pointerUp(document.body);
		await fireEvent.click(answer);
		await later();

		expect(onanswer).toHaveBeenCalledExactlyOnceWith(3);
		expect(list()).toBeNull();
		expect(document.activeElement).toBe(field());
	});

	it('are none on a page that sets no source', async () => {
		bar();
		await fireEvent.input(field(), { target: { value: '@' } });

		expect(list()).toBeNull();
		expect(field().hasAttribute('aria-autocomplete')).toBe(false);
	});
});
