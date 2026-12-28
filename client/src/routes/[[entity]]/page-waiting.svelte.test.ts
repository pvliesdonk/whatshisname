// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What the main screen says of what was typed and is not saved, in a page that finds it in the browser.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptCorrections, KeptEntryCorrections, KeptTexts } from '#lib/kept-texts.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { serving } from '../../../tests/support/campaign.ts';
import { answered, renderWith, setUp, tearDown, withJournal } from '../../../tests/support/page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

/** Has the browser keep a text, a correction and a correction of an entry about an entity, as an earlier page left them. */
function typeAbout(user: string, entity: string, title: string, typed: string): void {
	const place = { user, entity, title };
	const start = { position: 'position-1' };
	new KeptTexts(() => localStorage).of(place).text = typed;
	const correction = new KeptCorrections(() => localStorage).of(place);
	correction.begin({ ...start, title: 'The Cup', summary: 'An inn.' });
	correction.title = typed;
	const second = { ...place, entry: `entry-of-${entity}`, session: 2 };
	const entry = new KeptEntryCorrections(() => localStorage).of(second);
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

	/** The lists, with something typed about the inn as it is titled, and about a mill that is gone. */
	async function openLists(inn = 'The Bitter Cup', mill = 'The Old Mill', typed = 'Dark by nine.') {
		const notebook = withJournal();
		notebook.entities = notebook.entities.map((each) =>
			each.id === 'inn' ? { ...each, title: inn } : each
		);
		typeAbout(notebook.user.id, 'inn', 'The Cup', typed);
		typeAbout(notebook.user.id, 'mill', mill, typed);
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		const first = await screen.findByText(m.text_not_saved({ title: inn }));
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

	it('shows markup in a title and in what was typed as text', async () => {
		const [inn, mill, typed] = [
			'<b>Cup</b>',
			'<i>Mill</i>',
			'<img src="x"> </textarea><b>Nine</b>'
		];
		const region = await openLists(inn, mill, typed);

		expect(linesOf(region).slice(0, 3)).toEqual([
			m.text_not_saved({ title: inn }),
			m.correction_not_saved({ title: inn }),
			m.entry_correction_not_saved({ title: inn, number: 2 })
		]);
		expect(leftOver(mill).map(({ value }) => value)).toEqual([typed, `${typed}\nAn inn.`, typed]);
		expect(region.querySelector('b, i, img')).toBeNull();
	});

	it('has a field that can only be read for each of an entity that is gone, and throws away that one alone', async () => {
		const region = await openLists();
		const fields = leftOver('The Old Mill');
		expect(fields.map(({ readOnly, rows }) => [readOnly, rows])).toEqual(
			fields.map(() => [true, 3])
		);
		const [text, correction, entry] = fields;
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

	it('is announced: its region is there before anything is said', async () => {
		vi.stubGlobal('fetch', serving(withJournal()));
		renderWith(answered);
		await screen.findByRole('link', { name: /The Bitter Cup/ });

		const regions = [...screen.getByRole('main').querySelectorAll(':scope > [aria-live]')];

		expect(regions.at(-1)?.getAttribute('aria-live')).toBe('polite');
		expect(regions).toHaveLength(5);
		expect(regions.map((region) => region.textContent.trim())).toEqual(['', '', '', '', '']);
	});
});
