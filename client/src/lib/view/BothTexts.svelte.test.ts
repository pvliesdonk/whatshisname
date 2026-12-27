// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the page's tests do not see of this sheet: the entities its field offers for an @.

import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import { entities, onPage } from '../../../tests/support/mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import BothTexts from './BothTexts.svelte';

describe('the sheet with both versions, one of them to change', { tags: ['medium'] }, () => {
	let takeAway: (() => void)[];
	beforeEach(() => {
		takeAway = [standInForDialogs(), standInForInsertText()];
	});
	afterEach(() => {
		for (const undo of takeAway) undo();
	});

	it('offers entities for an @ in it above its choices, and saves the one chosen', async () => {
		let text = $state('');
		const leave = m.versions_leave();
		render(onPage(BothTexts), {
			context: new Map(),
			props: {
				heading: m.versions_entry_heading(),
				about: m.versions_entry_about(),
				savedLabel: m.versions_now(),
				saved: { text: 'It stopped.' },
				entities,
				get text() {
					return text;
				},
				set text(changed) {
					text = changed;
				},
				add: m.versions_save(),
				leave,
				onadd: vi.fn(),
				onleave: vi.fn(),
				onclose: vi.fn()
			}
		});
		const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.both_yours() });
		field.focus();
		await fireEvent.input(field, { target: { value: '@' } });

		const list = screen.getByRole('listbox', { name: m.mention_offer() });
		expect(field.getAttribute('aria-controls')).toBe(list.id);
		const choice = screen.getByRole('button', { name: leave });
		expect(list.closest('.actions')).toBe(choice.closest('.actions'));
		expect(list.compareDocumentPosition(choice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

		await fireEvent.click(screen.getByRole('option', { name: /The Bitter Cup/ }));

		expect(text).toBe('@[e:inn] ');
		expect(screen.queryByRole('listbox')).toBeNull();
	});
});
