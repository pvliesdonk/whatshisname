// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { LastDone } from '#lib/last-done.svelte.ts';
import type { SavedEntity } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { afterTwoSessions } from '../../../tests/support/campaign.ts';
import WhatWasDone from './WhatWasDone.svelte';

const { lists, entities, sessions } = afterTwoSessions();
const found = entities.find(({ id }) => id === 'inn');
if (!found) throw new Error('there is no inn');
const inn = found;
const session = sessions[1] ?? null;
const added = m.entity_added({ title: inn.title, list: 'Places' });

/** What the page says over the campaign with the inn as `entity` has it, once `say` was called. */
function renderDone(
	say: (done: LastDone) => void = () => undefined,
	props: { openPanel?: string; leftInSheet?: string } = {},
	entity = inn
) {
	const done = new LastDone(() => ({
		lists: { position: 'p', data: lists },
		entities: { position: 'p', data: [entity] }
	}));
	say(done);
	const { container } = render(WhatWasDone, { done, ...props });
	const regions = [...container.querySelectorAll('[aria-live="polite"]')];
	const lines = () => regions.map((region) => region.textContent.replaceAll(/\s+/g, ' ').trim());
	return { done, regions, lines };
}

const adding =
	(more: Partial<SavedEntity> = {}) =>
	(done: LastDone) => {
		done.sayAdded({ entity: inn, session: null, wasThere: false, entryRemoved: false, ...more });
	};
const writing = (wasThere: boolean) => (done: LastDone) => {
	done.sayWroteOn({ title: inn.title, session: { id: 'second', number: 2 }, wasThere });
};
const moving = (done: LastDone) => {
	done.sayMoved({ entity: inn, movedTo: 'quests' }, () => undefined);
};

describe('what the page says above the lists', { tags: ['medium'] }, () => {
	it('is announced: its two regions are there before anything is said, and stay', () => {
		const { done, regions, lines } = renderDone();
		expect(lines()).toEqual(['', '']);

		adding()(done);
		moving(done);
		flushSync();

		expect(lines()).toEqual([added, m.move_done_title({ title: inn.title, list: 'Quests' })]);
		done.forget();
		flushSync();
		expect(lines()).toEqual(['', '']);
		expect(regions.every((region) => region.isConnected)).toBe(true);
	});

	it.each<[string, Partial<SavedEntity>, string]>([
		['went into a session', { session }, m.entity_added_entry({ number: 2 })],
		[
			'went into one that had been started already',
			{ session, wasThere: true },
			m.entity_added_entry_was_there({ number: 2 })
		],
		['was removed since', { session, entryRemoved: true }, m.entity_added_entry_removed()]
	])('says of an entity that was added that its first entry %s', (_, more, words) => {
		expect(renderDone(adding(more)).lines()[0]).toBe(`${added} ${words}`);
	});

	it.each([
		[false, m.text_added({ title: inn.title, number: 2 })],
		[true, m.text_added_was_there({ title: inn.title, number: 2 })]
	])('says where a text went, whose session had been started already: %s', (wasThere, words) => {
		expect(renderDone(writing(wasThere)).lines()[0]).toBe(words);
	});

	it('says one thing: what was added, else where a text went, else what waits for ＋', () => {
		const { done, lines } = renderDone(adding(), { leftInSheet: 'waits' });
		writing(false)(done);
		flushSync();
		expect(lines()[0]).toBe(added);
		done.forget();
		writing(false)(done);
		flushSync();
		expect(lines()[0]).toBe(m.text_added({ title: inn.title, number: 2 }));

		done.forget();
		flushSync();

		expect(lines()[0]).toBe('waits');
	});

	it('says what waits for ＋ after an entity was added to a list that the page does not show', () => {
		const elsewhere = adding({ entity: { ...inn, list_id: 'gone' } });

		expect(renderDone(elsewhere, { leftInSheet: 'waits' }).lines()[0]).toBe('waits');
	});

	it('says that the campaign is in use again, beside what waits for ＋', () => {
		const { lines } = renderDone(
			(done) => {
				done.sayBroughtBack();
			},
			{ leftInSheet: 'waits' }
		);

		expect(lines()).toEqual(['waits', m.campaign_brought_back()]);
	});

	it('leaves what became of a move to the open panel of that entity', () => {
		expect(renderDone(moving, { openPanel: 'inn' }).lines()[1]).toBe('');
	});

	it.each<[string, string, Parameters<typeof renderDone>[0], { leftInSheet?: string }]>([
		[
			'of an entity just added',
			m.entity_added({ title: '<b>Inn</b>', list: 'Places' }),
			(done) => {
				adding({ entity: { ...inn, title: '<b>Inn</b>' } })(done);
			},
			{}
		],
		[
			'of one that a text was written on',
			m.text_added({ title: '<b>Inn</b>', number: 2 }),
			(done) => {
				done.sayWroteOn({
					title: '<b>Inn</b>',
					session: { id: 'second', number: 2 },
					wasThere: false
				});
			},
			{}
		],
		[
			'of one that is not saved',
			m.entity_not_saved({ title: '<b>Inn</b>' }),
			undefined,
			{ leftInSheet: m.entity_not_saved({ title: '<b>Inn</b>' }) }
		],
		[
			'of one that was moved',
			m.move_done_title({ title: '<b>Inn</b>', list: 'Quests' }),
			moving,
			{}
		]
	])('shows markup in the title %s as text', (_, words, say, props) => {
		renderDone(say, props, { ...inn, title: '<b>Inn</b>' });

		// Found by its whole text in one element, which markup would divide.
		expect(screen.getByText(words).querySelector('b')).toBeNull();
	});
});
