// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Which text the open panel's bar goes on showing in an archived campaign, and what is said of it.
// That the page follows this at each read is in page-reading-archived.svelte.test.ts.

import { describe, expect, it } from 'vitest';
import { UnsavedText } from './journal.svelte.ts';
import { m } from './paraglide/messages.js';
import { StaysOpen, whyInArchived } from './stays-open.svelte.ts';

function typed(words: string): UnsavedText {
	const text = new UnsavedText();
	text.text = words;
	return text;
}

describe("the text in the open panel's bar", { tags: ['small'] }, () => {
	it('shows in a campaign in use, whichever it is', () => {
		const stays = new StaysOpen();
		const text = typed('');

		expect(stays.shown(text, false)).toBe(text);
	});

	it('goes on showing in an archived campaign only where it showed before', () => {
		const stays = new StaysOpen();
		const [text, other] = [typed('Dark by nine.'), typed('Gone.')];
		stays.look(text, false);

		expect(stays.shown(text, true)).toBe(text);
		expect(stays.shown(other, true)).toBeUndefined();
		stays.look(text, true);
		expect(stays.shown(text, true)).toBe(text);
	});

	it('does not come back once it was left', () => {
		const stays = new StaysOpen();
		const text = typed('Dark by nine.');
		stays.look(text, false);
		stays.look(undefined, true);

		stays.look(text, true);

		expect(stays.shown(text, true)).toBeUndefined();
		expect(stays.shown(text, false)).toBe(text);
	});

	it('goes at a read when nothing is typed in it', () => {
		const stays = new StaysOpen();
		const text = typed('');
		stays.look(text, false);

		stays.look(text, true);
		text.text = 'Dark by nine.';

		expect(stays.shown(text, true)).toBeUndefined();
	});
});

describe('why something typed in an archived campaign is not saved', { tags: ['small'] }, () => {
	const archived = m.not_saved_archived();
	const waits = { isBlank: false, saving: false };

	it.each([
		['is that it is archived', waits, undefined, archived],
		[
			'also names where it is kept',
			{ ...waits, saysKept: true },
			undefined,
			`${archived} ${m.text_kept()}`
		],
		[
			'has what became of the last try too',
			{ ...waits, saysKept: true },
			m.server_unreachable(),
			`${archived} ${m.server_unreachable()}`
		],
		['does not say it twice', { ...waits, saysKept: true }, archived, archived],
		['is not said with nothing typed', { ...waits, isBlank: true }, undefined, undefined],
		['is not said while it is on its way', { ...waits, saving: true }, undefined, undefined]
	])('%s', (_, of, why, says) => {
		expect(whyInArchived(of, why)).toBe(says);
	});
});
