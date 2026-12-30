// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the main screen says of what was typed and is not saved, in a page that finds it in the browser.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptCorrections, KeptEntryCorrections, KeptTexts } from '#lib/kept-texts.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { serving } from '../../../../tests/support/campaign.ts';
import {
	answered,
	renderWith,
	setUp,
	tearDown,
	withJournal
} from '../../../../tests/support/page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const typed = 'Dark by nine.';

/** Has the browser keep a text, a correction and a correction of an entry about an entity, as an earlier page left them. */
function typeAbout(user: string, entity: string, title: string): void {
	const place = { user, entity, title };
	const start = { position: 'position-1' };
	new KeptTexts(() => localStorage, 'salt-road').of(place).text = typed;
	const correction = new KeptCorrections(() => localStorage, 'salt-road').of(place);
	correction.begin({ ...start, title: 'The Cup', summary: 'An inn.' });
	correction.title = typed;
	const second = { ...place, entry: `entry-of-${entity}`, session: 2 };
	const entry = new KeptEntryCorrections(() => localStorage, 'salt-road').of(second);
	entry.begin({ ...start, text: 'Open.' });
	entry.text = typed;
}

/** The three texts of an entity that is gone, as they show: what each says, and its field. */
const leftOver = (title: string) =>
	[
		m.text_left_over({ title }),
		m.correction_left_over({ title }),
		m.entry_correction_left_over({ title, number: 2 })
	].map((name) => screen.getByRole<HTMLTextAreaElement>('textbox', { name }));

describe('what the main screen says is not saved', { tags: ['medium'] }, () => {
	beforeEach(setUp);
	afterEach(tearDown);

	/** The lists, with something typed about the inn, which had another title then, and about a mill that is gone. */
	async function openLists() {
		const notebook = withJournal();
		typeAbout(notebook.user.id, 'inn', 'The Cup');
		typeAbout(notebook.user.id, 'mill', 'The Old Mill');
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		const first = await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
		const region = first.closest('[aria-live]');
		if (!region) throw new Error('nothing announces it');
		return region;
	}
	const linesOf = (region: Element) =>
		[...region.children].map((line) => line.textContent.replaceAll(/\s+/g, ' ').trim());

	it('is each text, each correction and each corrected entry, by the title of now, and then what was typed about one that is gone', async () => {
		const region = await openLists();

		const gone = { title: 'The Old Mill' };
		expect(region.getAttribute('aria-live')).toBe('polite');
		expect(linesOf(region)).toEqual([
			m.text_not_saved({ title: 'The Bitter Cup' }),
			m.correction_not_saved({ title: 'The Bitter Cup' }),
			m.entry_correction_not_saved({ title: 'The Bitter Cup', number: 2 }),
			`${m.text_left_over(gone)} ${m.text_throw_away()}`,
			`${m.correction_left_over(gone)} ${m.text_throw_away()}`,
			`${m.entry_correction_left_over({ ...gone, number: 2 })} ${m.text_throw_away()}`
		]);
	});

	it('is thrown away alone of three about an entity that is gone, and the lists get the focus', async () => {
		const region = await openLists();
		const [text, correction, entry] = leftOver('The Old Mill');
		const second = correction?.parentElement;
		if (!second) throw new Error('the correction does not show');

		await fireEvent.click(within(second).getByRole('button', { name: m.text_throw_away() }));

		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
		expect([text, correction, entry].map((field) => field?.isConnected)).toEqual([
			true,
			false,
			true
		]);
		expect(linesOf(region)).toHaveLength(5);
	});

	it('is announced: its region stands in the page before the campaign is read', async () => {
		const notebook = withJournal();
		typeAbout(notebook.user.id, 'inn', 'The Cup');
		vi.stubGlobal('fetch', serving(notebook));

		renderWith(answered);

		const regions = [...document.querySelectorAll('[aria-live="polite"]')];
		const line = await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
		expect(regions).toContain(line.closest('[aria-live]'));
	});
});
