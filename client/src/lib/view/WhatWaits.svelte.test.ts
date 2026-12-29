// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// How what is typed and not saved shows. Which of it does is in waiting.test.ts.

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import type { LeftOver, NotSaved } from '#lib/waiting.svelte.ts';
import WhatWaits from './WhatWaits.svelte';

const cup: NotSaved = { id: 'text-inn', words: 'The Cup is not saved.' };
const left = (id: string, about: string, words = 'Dark by nine.'): LeftOver => ({
	id,
	about,
	words,
	empty: () => undefined
});
const mill = left('text-mill', 'The Old Mill is gone.');
const well = left('text-well', 'The well is gone.', 'It sings.\nAt night.');

/** What shows of these, and what the user throws away of it. */
function renderWaiting(notSaved: NotSaved[] = [], leftOver: LeftOver[] = []) {
	const onthrowaway = vi.fn<(left: LeftOver) => void>();
	const { container, rerender } = render(WhatWaits, { notSaved, leftOver, onthrowaway });
	const region = container.querySelector('[aria-live="polite"]');
	if (!region) throw new Error('nothing announces it');
	return { region, rerender, onthrowaway };
}
const fieldOf = ({ about }: LeftOver) =>
	screen.getByRole<HTMLTextAreaElement>('textbox', { name: about });

describe('what is typed and not saved', { tags: ['medium'] }, () => {
	it('is announced: its region is there before anything is said, and stays', async () => {
		const { region, rerender } = renderWaiting();
		expect(region.textContent.trim()).toBe('');

		await rerender({ notSaved: [cup], leftOver: [mill] });

		expect(region.contains(screen.getByText(cup.words))).toBe(true);
		expect(region.contains(fieldOf(mill))).toBe(true);
		await rerender({ notSaved: [], leftOver: [] });
		expect(region.isConnected).toBe(true);
		expect(region.textContent.trim()).toBe('');
	});

	it('is named line by line, before the fields with what is left over', () => {
		const { region } = renderWaiting([cup, { id: 'text-hall', words: 'Nor the hall.' }], [mill]);

		const [first, second, third, ...more] = region.children;
		expect([first, second].map((line) => line?.textContent)).toEqual([cup.words, 'Nor the hall.']);
		expect(third?.contains(fieldOf(mill))).toBe(true);
		expect(more).toEqual([]);
	});

	it('is in a field of its own that can only be read, once it is left over', () => {
		renderWaiting([], [mill, well]);

		expect(
			[mill, well].map(fieldOf).map(({ value, readOnly, rows }) => [value, readOnly, rows])
		).toEqual([
			[mill.words, true, 3],
			[well.words, true, 3]
		]);
	});

	it('is thrown away by the button at its field', async () => {
		const { onthrowaway } = renderWaiting([], [mill, well]);
		const notice = fieldOf(well).parentElement;
		if (!notice) throw new Error('the field stands nowhere');

		await fireEvent.click(within(notice).getByRole('button', { name: m.text_throw_away() }));

		expect(onthrowaway.mock.calls).toEqual([[well]]);
	});

	it('shows markup in a title and in what was typed as text', () => {
		const typed = '<img src="x"> </textarea><b>Nine</b>';
		const said = { id: 'text-inn', words: '<b>Cup</b> is not saved.' };
		const gone = left('text-mill', '<i>Mill</i> is gone.', typed);

		const { region } = renderWaiting([said], [gone]);

		expect(screen.getByText(said.words).textContent).toBe(said.words);
		expect(fieldOf(gone).value).toBe(typed);
		expect(region.querySelector('b, i, img')).toBeNull();
	});
});
