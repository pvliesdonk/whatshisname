// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { EntityFields } from './api/client.ts';
import { UnsavedCorrection } from './correction.svelte.ts';
import { UnsavedEntryCorrection } from './entry-correction.svelte.ts';
import { whyNotCorrected } from './not-corrected.ts';
import { m } from './paraglide/messages.js';

const cup = { title: 'The Bitter Cup', summary: 'The only inn.' };

/** A correction of the inn as an earlier page left it, which this browser does not keep. */
function ofInn(typed: EntityFields, left: { now?: EntityFields; tried?: boolean } = {}) {
	const correction = new UnsavedCorrection(undefined, {
		words: { ...cup, ...typed },
		start: { position: 'position-3', ...cup },
		tried: left.tried,
		changed: left.now && { position: 'position-4', now: left.now },
		typedAt: 0
	});
	correction.kept = false;
	return correction;
}

/** The same of an entry. */
function ofEntry(text: string, left: { now?: string; tried?: boolean } = {}) {
	const correction = new UnsavedEntryCorrection(undefined, {
		words: { text },
		start: { position: 'position-9', text: 'Open again.' },
		tried: left.tried,
		changed:
			left.now === undefined ? undefined : { position: 'position-10', now: { text: left.now } },
		typedAt: 0
	});
	correction.kept = false;
	return correction;
}

describe('what is said of a correction that is not saved', { tags: ['small'] }, () => {
	const mug = { title: 'The Bitter Mug', summary: 'Burned down.' };
	const better = { title: 'The Better Cup' };
	const rebuilt = { summary: 'Rebuilt.' };

	it.each([
		['the title', better, m.correct_title_changed(better)],
		['the summary', rebuilt, m.correct_summary_changed(rebuilt)],
		['a summary that is empty now', { summary: '' }, m.correct_summary_emptied()],
		[
			'both',
			{ ...better, ...rebuilt },
			`${m.correct_title_changed(better)} ${m.correct_summary_changed(rebuilt)}`
		]
	])('names %s as someone else made it, and that there is a choice', (_, now, words) => {
		expect(whyNotCorrected(ofInn(mug, { now }))).toBe(`${words} ${m.correct_choose()}`);
	});

	it.each([
		['changed', 'Sold.', m.correct_entry_changed()],
		['removed', '', m.correct_entry_removed()]
	])('says that someone else %s the entry, and that there is a choice', (_, now, words) => {
		expect(whyNotCorrected(ofEntry('Dark by nine.', { now }))).toBe(
			`${words} ${m.correct_choose()}`
		);
	});

	it('speaks of no choice where the user typed the same as someone else', () => {
		expect(whyNotCorrected(ofInn(better, { now: better }))).toBe(m.correct_title_changed(better));
	});

	it.each([
		['the entry is gone', { reason: 'no-such-entry' }, m.not_saved_no_entry()],
		[
			'the list of an entity to make is gone',
			{ reason: 'no-such-list' },
			m.not_saved_no_mention_list()
		],
		[
			'the reason has the same words anywhere',
			{ reason: 'not-a-member' },
			m.not_saved_not_in_roster()
		]
	] as const)('names the reason when %s', (_, problem, words) => {
		const correction = ofEntry('Dark by nine.', { tried: true });
		correction.problem = problem;

		expect(whyNotCorrected(correction)).toBe(words);
	});

	it('says of a try in an earlier page that it was not confirmed', () => {
		expect(whyNotCorrected(ofInn(mug, { tried: true }))).toBe(m.correct_unconfirmed());
	});

	it('is nothing before a first try, also of a text that is kept, nor while one is under way', () => {
		const correction = ofInn(mug);
		correction.kept = true;
		expect(whyNotCorrected(correction)).toBeUndefined();

		const tried = ofInn(mug, { tried: true });
		tried.saving = true;
		expect(whyNotCorrected(tried)).toBeUndefined();
	});

	it('names the mentions that are plain letters, after the reason or without one', () => {
		const dam = m.mention_unlinked({ title: 'The Dam' });
		const correction = ofEntry('At the dam.');
		correction.unlinked = ['The Dam'];
		expect(whyNotCorrected(correction)).toBe(dam);

		correction.problem = { reason: 'unreachable' };
		expect(whyNotCorrected(correction)).toBe(`${m.server_unreachable()} ${dam}`);
	});

	it('ends with that the text is kept, unless the entry is to be removed', () => {
		const [text, removal] = [ofEntry('Dark by nine.'), ofEntry('')];
		for (const correction of [text, removal]) {
			correction.problem = { reason: 'unreachable' };
			correction.kept = true;
		}

		expect(whyNotCorrected(text)).toBe(`${m.server_unreachable()} ${m.text_kept()}`);
		expect(whyNotCorrected(removal)).toBe(m.server_unreachable());
	});
});
