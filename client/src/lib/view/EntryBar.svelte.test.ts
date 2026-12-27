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

function field(): HTMLTextAreaElement {
	return screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
}

function send(): HTMLButtonElement {
	return screen.getByRole<HTMLButtonElement>('button', { name: m.bar_send() });
}

describe("the bar that adds to tonight's entry", { tags: ['medium'] }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('names the session the entry is in', () => {
		render(EntryBar, { session: 13, asks: undefined, onanswer: vi.fn() });

		expect(field().placeholder).toBe(m.bar_placeholder({ number: 13 }));
	});

	it('waits for text before it sends: blanks are none', async () => {
		render(EntryBar, { session: 13, asks: undefined, onanswer: vi.fn() });
		expect(send().disabled).toBe(true);

		await fireEvent.input(field(), { target: { value: ' \n ' } });
		expect(send().disabled).toBe(true);

		await fireEvent.input(field(), { target: { value: 'Found his coat.' } });
		expect(send().disabled).toBe(false);
	});

	it('clears the field on send for a caller that saves nothing', async () => {
		render(EntryBar, { session: 13, asks: undefined, onanswer: vi.fn() });
		await fireEvent.input(field(), { target: { value: 'Found his coat.' } });

		await fireEvent.click(send());

		expect(field().value).toBe('');
		expect(send().disabled).toBe(true);
	});

	it('rises above an on-screen keyboard', () => {
		const viewport = new FakeVisualViewport(915);
		vi.stubGlobal('visualViewport', viewport);
		vi.stubGlobal('innerHeight', 915);
		render(EntryBar, { session: 13, asks: undefined, onanswer: vi.fn() });

		// The keyboard takes the bottom 415 pixels.
		viewport.move(500, 0, 'resize');

		expect(field().closest<HTMLElement>('.bar')?.style.getPropertyValue('--visible-bottom')).toBe(
			'415px'
		);
	});

	// A while after session 3 started: the bar asks whether it is still session 3.
	const asks = { latest: { number: 3, date: '2026-12-05' }, next: 4 };

	it('asks above the field, names no session, and waits for the answer before it sends', async () => {
		render(EntryBar, { session: undefined, asks, onanswer: vi.fn() });

		expect(screen.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeTruthy();
		expect(field().placeholder).toBe(m.bar_placeholder_asking());
		await fireEvent.input(field(), { target: { value: 'Found his coat.' } });
		expect(send().disabled).toBe(true);
	});

	it('says the answer, and gives the field focus in place of the button that went', async () => {
		const onanswer = vi.fn();
		render(EntryBar, { session: undefined, asks, onanswer });

		await fireEvent.click(screen.getByRole('button', { name: m.session_add({ number: 3 }) }));

		expect(onanswer).toHaveBeenCalledExactlyOnceWith(3);
		expect(document.activeElement).toBe(field());
	});

	/** The bar for a caller that saves, with a text typed in it. */
	function saving(problem?: string) {
		const text = new UnsavedText();
		text.text = 'Found his coat.';
		const onsave = vi.fn();
		const props = { text, session: 13, asks: undefined, onanswer: vi.fn(), onsave };
		return { ...render(EntryBar, { ...props, notSaved: problem }), text, onsave };
	}

	it('shows a mention by its title, once for a screen reader, and scrolls what tints it along', () => {
		const text = new UnsavedText();
		text.text = 'Ask @[e:mill].';
		const mill = { id: 'mill', list_id: '', title: 'Old Mill', summary: '' };
		const entities = [{ ...mill, latest_session_number: null }];
		render(EntryBar, { text, entities, session: 13, asks: undefined, onanswer: vi.fn() });
		expect(field().value).toBe('Ask @Old Mill.');
		expect(screen.queryByText(/Old Mill/)).toBeNull();

		field().scrollTop = 24;
		field().dispatchEvent(new Event('scroll'));

		expect(document.querySelector('[inert]')?.scrollTop).toBe(24);
	});

	it('leaves the text to a caller that saves, and gives the field focus, so that the keyboard stays', async () => {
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
		text.added = { session: 13, wasThere };
		flushSync();
		expect(screen.getByRole('status').textContent.trim()).toBe(words);

		await fireEvent.input(field(), { target: { value: 'H' } });

		expect(screen.getByRole('status').textContent.trim()).toBe('');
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
		render(EntryBar, { text, session: undefined, asks: undefined, onanswer: vi.fn() });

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
	async function typing(
		shown: string,
		asks?: { latest: { number: number; date: string }; next: number }
	) {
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
		render(EntryBar, { session: 3, asks: undefined, onanswer: vi.fn() });
		await fireEvent.input(field(), { target: { value: '@' } });

		expect(list()).toBeNull();
		expect(field().hasAttribute('aria-autocomplete')).toBe(false);
	});
});
