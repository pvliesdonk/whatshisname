// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the page's tests do not see of this sheet: the entities its field offers for an @, how
// it shows one that is still to be made, and the number of a campaign's first session.

import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import { entities, onPage } from '../../../tests/support/mentions.ts';
import { newMention, withMade } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import BothTexts from './BothTexts.svelte';

describe('the sheet with both versions', { tags: ['medium'] }, () => {
	let takeAway: (() => void)[];
	beforeEach(() => {
		takeAway = [standInForDialogs(), standInForInsertText()];
	});
	afterEach(() => {
		for (const undo of takeAway) undo();
	});

	it('offers entities for an @ in the one to change above its choices, and saves the one chosen', async () => {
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

	it("shows the number of a campaign's first session under the name, and by itself", () => {
		const number = (first: number) => m.campaign_first_number({ number: first });
		render(BothTexts, {
			heading: m.versions_name_number_heading(),
			about: m.versions_about(),
			savedLabel: m.versions_now(),
			saved: { title: 'The Old Road', number: number(4) },
			typed: { number: number(0) },
			entities: [],
			add: m.versions_save(),
			onadd: vi.fn(),
			onleave: vi.fn(),
			onclose: vi.fn()
		});
		const words = (label: string) =>
			[...screen.getByRole('group', { name: label }).querySelectorAll('p')].map(
				(line) => line.textContent
			);

		expect(words(m.versions_now())).toEqual([m.versions_now(), 'The Old Road', number(4)]);
		expect(words(m.both_yours())).toEqual([m.both_yours(), number(0)]);
	});

	it('names an entity that is still to be made, and one that the saved version made', () => {
		const dam = newMention('places', 'The Dam');
		render(BothTexts, {
			heading: m.both_heading(),
			about: m.both_about_entity({ title: 'The Mill' }),
			savedLabel: m.both_in_notebook(),
			saved: { text: `Near ${withMade(dam, new Map([[dam, 'dam-1']]))}.` },
			typed: { text: `Near ${dam}, says <b>Bram</b>.` },
			entities,
			add: m.both_add_entity(),
			onadd: vi.fn(),
			onleave: vi.fn(),
			onclose: vi.fn()
		});
		const version = (name: string) => screen.getByRole('group', { name });

		expect(version(m.both_in_notebook()).textContent).toContain('Near The Dam.');
		expect(version(m.both_yours()).textContent).toContain(
			`Near The Dam${m.mention_not_made()}, says <b>Bram</b>.`
		);
	});
});
