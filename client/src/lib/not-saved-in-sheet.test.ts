// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { TextAsTyped, TextProblem } from './journal.svelte.ts';
import { UnsavedEntity, type EntityAsTyped, type EntityProblem } from './new-entity.svelte.ts';
import { whyNotSavedInSheet } from './not-saved-in-sheet.ts';
import { m } from './paraglide/messages.js';

const mill = {
	id: 'mill',
	list_id: 'places',
	title: 'The Mill',
	summary: '',
	parent_id: null,
	latest_session_number: 2,
	journal: []
};
const requestId = '00000000-0000-4000-8000-000000000001';
const keeper = {
	user: 'user-zoe',
	keep: () => true,
	news: () => undefined,
	peek: () => undefined,
	remove: () => undefined
};

/** What is typed for a new entity as an earlier page left it, which this browser does not keep any more. */
function newMill(left: Partial<EntityAsTyped> = {}) {
	const typed = { title: 'The Old Mill', list: 'places', entry: 'Dark.', requestId, typedAt: 0 };
	const entity = new UnsavedEntity('places', keeper, { ...typed, ...left });
	entity.kept = false;
	return entity;
}

/** The same with a text for the mill, which is there. */
function onMill(left: Partial<TextAsTyped> = {}) {
	const typed = { text: 'Dark.', requestId, arrived: false, typedAt: 0, ...left };
	const entity = newMill({ entry: '', writingOn: { entity: mill, text: typed } });
	if (!entity.writingOn) throw new Error('the sheet is not turned to the mill');
	return { entity, text: entity.writingOn.text };
}

/** What the sheet says, once the mill is called the Dam and an entry goes into session 3. */
const said = (entity: UnsavedEntity, session: number | undefined = 3) =>
	whyNotSavedInSheet(entity, ({ id }) => (id === 'mill' ? 'The Dam' : 'Another'), session);
const dam = { title: 'The Dam' };

describe('what the sheet says of a new entity that is not saved', { tags: ['small'] }, () => {
	it.each([
		['nothing of one that was never sent', {}, undefined],
		['that a try was not confirmed', { tried: true }, m.not_saved_unconfirmed()],
		['that an earlier try did arrive', { arrived: 'The Mill' }, m.not_saved_before(mill)]
	])('is, in a page loaded afresh, %s', (_, left, words) => {
		expect(said(newMill(left))).toBe(words);
	});

	it.each<[string, EntityProblem, string]>([
		[
			'an earlier try did arrive',
			{ reason: 'saved-before', saved: mill },
			m.not_saved_before(mill)
		],
		[
			'the campaign has moved on',
			{ reason: 'session-moved-on', latest: null },
			m.not_saved_entry_moved_on({ number: 3 })
		],
		[
			'its session is gone',
			{ reason: 'no-such-session' },
			m.not_saved_entry_moved_on({ number: 3 })
		],
		[
			'an earlier try was saved in a campaign the user is not part of',
			{ reason: 'saved-elsewhere' },
			m.not_saved_elsewhere()
		],
		['its list is gone', { reason: 'no-such-list' }, m.not_saved_no_list()]
	])('is the reason when %s', (_, problem, words) => {
		const entity = newMill({ tried: true });

		entity.problem = problem;

		expect(said(entity)).toBe(words);
	});

	it('asks which session its first entry goes into while that is not known', () => {
		const entity = newMill();

		entity.problem = { reason: 'which-session' };

		expect(whyNotSavedInSheet(entity, () => '', undefined)).toBe(m.not_saved_which_session());
	});

	it('names what is plain letters since, and that the text is kept, after the reason', () => {
		const entity = newMill({ tried: true });

		entity.unlinked = ['The Dam'];
		entity.kept = true;

		expect(said(entity)).toBe(
			`${m.not_saved_unconfirmed()} ${m.mention_unlinked(dam)} ${m.text_kept()}`
		);
	});

	it('is nothing while it is saved, nor of a text that is only kept', () => {
		const saving = newMill({ tried: true });
		const kept = newMill();

		saving.saving = true;
		kept.kept = true;

		expect(said(saving)).toBeUndefined();
		expect(said(kept)).toBeUndefined();
	});
});

describe('what it says of a text for an entity that is there', { tags: ['small'] }, () => {
	it.each([
		['nothing of one that was never sent', {}, undefined],
		['that a try was not confirmed', { tried: 'Dark.' }, m.not_saved_unconfirmed()],
		['that an earlier try did arrive', { arrived: true }, m.not_saved_match_before(dam)],
		['that its entry was removed since', { removed: true }, m.not_saved_match_removed(dam)]
	])('is, in a page loaded afresh, %s', (_, left, words) => {
		expect(said(onMill(left).entity)).toBe(words);
	});

	it.each<[string, TextProblem, string]>([
		['the entity is gone', { reason: 'no-such-entity' }, m.not_saved_match_gone(dam)],
		[
			'an earlier try did arrive',
			{ reason: 'saved-before', saved: mill },
			m.not_saved_match_before(dam)
		],
		[
			'its entry was removed since',
			{ reason: 'saved-and-removed' },
			m.not_saved_match_removed(dam)
		],
		[
			'the campaign has moved on',
			{ reason: 'session-moved-on', latest: null },
			m.not_saved_match_moved_on({ number: 3 })
		],
		[
			'its session is gone',
			{ reason: 'no-such-session' },
			m.not_saved_match_moved_on({ number: 3 })
		],
		[
			'the list of an entity to make is gone',
			{ reason: 'no-such-list' },
			m.not_saved_no_mention_list()
		]
	])('is the reason when %s', (_, problem, words) => {
		const { entity, text } = onMill({ tried: 'Dark.' });

		text.problem = problem;

		expect(said(entity)).toBe(words);
	});

	it('is only why the save failed once the field is emptied', () => {
		const sent = { request_id: requestId, text: 'Dark.', session_id: 'second' };
		const { entity, text } = onMill({ text: ' ', sent });
		expect(text.tried).toBe(true);
		expect(said(entity)).toBeUndefined();

		// As when it was emptied while it was on its way.
		text.problem = { reason: 'no-such-entity' };

		expect(said(entity)).toBe(m.not_saved_match_gone(dam));
	});

	it('names what is plain letters in it since', () => {
		const { entity, text } = onMill({ removed: true });

		text.unlinked = ['The Dam'];

		expect(said(entity)).toBe(`${m.not_saved_match_removed(dam)} ${m.mention_unlinked(dam)}`);
	});

	it('is nothing while it is saved', () => {
		const { entity, text } = onMill({ tried: 'Dark.' });

		text.saving = true;

		expect(said(entity)).toBeUndefined();
	});
});
