// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { afterTwoSessions, saltRoad } from '../../tests/support/campaign.ts';
import type { Entity } from './api/client.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';

const found = saltRoad().entities.find(({ id }) => id === 'inn');
if (!found) throw new Error('there is no inn');
const inn = found;
const { title } = inn;

const saved = (entity: Entity) => ({ entity, session: null, wasThere: false, entryRemoved: false });
const second = { id: 'second', number: 2 };
const wroteOn = { title, session: second, wasThere: false };
/** A move of the inn, to a list or to none when it failed. */
const moveTo = (movedTo?: string) => ({ entity: { id: 'inn', title }, movedTo });
const noReason = () => undefined;

/** What was done last over the campaign as the page shows it, which a test can change. */
function doneIn({ lists, entities } = saltRoad()) {
	const page: { shows: boolean; lists: typeof lists; entities: Entity[] } = {
		shows: true,
		lists,
		entities
	};
	const done = new LastDone(() =>
		page.shows
			? {
					lists: { position: 'p', data: page.lists },
					entities: { position: 'p', data: page.entities }
				}
			: undefined
	);
	return { done, page };
}

/** All that is said: of what was added, above the lists with no panel open, and in the inn's panel. */
const said = (done: LastDone) => [
	done.addedTo,
	done.wroteOn,
	done.saysMoveBeside(undefined) ? done.moved : undefined,
	done.inPanelOf('inn')
];

describe('what was done last', { tags: ['small'] }, () => {
	it('names the list of an entity that was added while the page shows that list', () => {
		const { done, page } = doneIn();
		expect(done.addedTo).toBeUndefined();

		done.sayAdded(saved(inn));

		expect(done.addedTo).toBe('Places');
		page.lists = page.lists.filter(({ id }) => id !== inn.list_id);
		expect(done.addedTo).toBeUndefined();
		// Its row can still show, in a list that is there again.
		expect(done.added?.entity).toBe(inn);
	});

	it('is where a text went that was written on a match, until one is saved of which that is not known', () => {
		const { done } = doneIn();

		done.sayWroteOn(wroteOn);
		expect(done.wroteOn).toEqual(wroteOn);

		done.sayWroteOn(undefined);
		expect(done.wroteOn).toBeUndefined();
	});

	it('names the session of what was added or removed by the number that it has now', () => {
		let by = 0;
		const done = new LastDone(
			() => ({ lists: { position: 'p', data: [] }, entities: { position: 'p', data: [] } }),
			({ number }) => number + by
		);
		const session = afterTwoSessions().sessions[0] ?? null;
		done.sayAdded({ ...saved(inn), session });
		done.sayWroteOn(wroteOn);
		expect([done.addedIn, done.wroteOn?.session.number]).toEqual([1, 2]);

		by = 3;

		expect([done.addedIn, done.wroteOn?.session.number]).toEqual([4, 5]);
		done.sayRemoved({ entity: 'inn', session: 2, session_id: 'second' });
		expect(done.inPanelOf('inn')).toBe(m.entry_removed({ number: 5 }));
		done.sayAdded({ ...saved(inn), session: null });
		expect(done.addedIn).toBeUndefined();
	});

	it('says which member was added, archived or brought back last, until the campaign is brought back or the user goes on', () => {
		const { done } = doneIn();

		done.sayMemberAdded('Noor');
		expect(done.ofMember).toBe(m.member_added({ name: 'Noor' }));
		done.sayMemberArchived('Noor', true);
		expect(done.ofMember).toBe(m.member_archived({ name: 'Noor' }));
		done.sayMemberArchived('Noor', false);
		expect(done.ofMember).toBe(m.member_in_use({ name: 'Noor' }));
		done.sayBroughtBack();

		expect(done.ofMember).toBeUndefined();
	});

	it('says which list was added last, until the campaign is brought back or the user goes on', () => {
		const { done } = doneIn();

		for (const goOn of ['forget', 'sayBroughtBack'] as const) {
			done.sayListAdded('Ships');
			expect(done.ofList).toBe(m.list_added({ name: 'Ships' }));
			done[goOn]();
			expect(done.ofList).toBeUndefined();
		}
	});

	it('says what became of the list that was moved, until another is or the user goes on', () => {
		const { done } = doneIn();
		const said = { list: 'quests', words: 'Quests is 2 of 3 now.', place: '2 of 3' };

		done.sayOfMovedList(said);
		expect(done.ofMovedList).toBe(said);
		done.sayOfMovedList(undefined);
		expect(done.ofMovedList).toBeUndefined();

		done.sayOfMovedList(said);
		done.forget();
		expect(done.ofMovedList).toBeUndefined();
	});

	it('says what is true by then of the list that was archived or brought back, until the user goes on', () => {
		const { done } = doneIn();
		const quests = { list: 'quests', isDone: true };
		let words: string | undefined = 'Archived Quests.';

		done.sayOfArchivedList(() => (words === undefined ? undefined : { ...quests, words }));
		expect(done.ofArchivedList).toEqual({ ...quests, words: 'Archived Quests.' });
		words = undefined;
		expect(done.ofArchivedList).toBeUndefined();
		words = 'Quests is in use now.';
		expect(done.ofArchivedList?.words).toBe(words);

		done.forget();
		expect(done.ofArchivedList).toBeUndefined();
	});

	it('says of a move the list in the panel of the entity, and its title as well elsewhere', () => {
		const { done, page } = doneIn();

		done.sayMoved(moveTo('quests'), noReason);

		expect(done.inPanelOf('inn')).toBe(m.move_done({ list: 'Quests' }));
		expect(done.inPanelOf('ferryman')).toBeUndefined();
		expect(done.saysMoveBeside('inn')).toBe(false);
		expect(done.saysMoveBeside('ferryman')).toBe(true);
		expect(done.moved).toBe(m.move_done_title({ title, list: 'Quests' }));
		page.entities = [{ ...inn, title: 'The Bitter Mug' }];
		expect(done.moved).toBe(m.move_done_title({ title: 'The Bitter Mug', list: 'Quests' }));
	});

	it('says why a move failed as that is now, by the title the entity had once it is gone', () => {
		const { done, page } = doneIn();
		let why: string | undefined = m.move_met({ list: 'Loot' });
		page.entities = [];

		done.sayMoved(moveTo(), () => why);

		expect(done.moved).toBe(`${m.move_failed({ title })} ${why}`);
		expect(done.inPanelOf('inn')).toBe(done.moved);
		why = undefined;
		expect(done.moved).toBe(m.move_failed({ title }));
	});

	it('has no words for a move to a list that the page does not show any more', () => {
		const { done, page } = doneIn();
		done.sayMoved(moveTo('quests'), noReason);

		page.lists = page.lists.filter(({ id }) => id !== 'quests');

		expect([done.moved, done.inPanelOf('inn')]).toEqual([undefined, undefined]);
	});

	it('says that an entry was removed in the panel of its entity alone, in place of a move', () => {
		const { done } = doneIn();
		done.sayMoved(moveTo('quests'), noReason);

		done.sayRemoved({ entity: 'inn', session: 2 });

		expect(done.inPanelOf('inn')).toBe(m.entry_removed({ number: 2 }));
		expect(done.inPanelOf('ferryman')).toBeUndefined();
		expect(done.saysMoveBeside(undefined)).toBe(false);
	});

	it('says a move that ended after an entry of the same entity was removed, and that entry again once the move is forgotten', () => {
		const { done } = doneIn();
		done.sayRemoved({ entity: 'inn', session: 2 });

		done.sayMoved(moveTo('quests'), noReason);
		expect(done.inPanelOf('inn')).toBe(m.move_done({ list: 'Quests' }));

		done.forgetMove();
		expect(done.inPanelOf('inn')).toBe(m.entry_removed({ number: 2 }));
	});

	it('forgets what a panel says alone, or all of it', () => {
		const { done } = doneIn();
		const sayAll = () => {
			done.sayAdded(saved(inn));
			done.sayWroteOn(wroteOn);
			done.sayRemoved({ entity: 'inn', session: 2 });
			done.sayMoved(moveTo('quests'), noReason);
		};
		sayAll();

		done.forgetInPanel();

		expect(said(done)).toEqual(['Places', wroteOn, undefined, undefined]);
		sayAll();
		done.forget();
		expect(said(done)).toEqual([undefined, undefined, undefined, undefined]);
		expect(done.added).toBeUndefined();
	});

	it('says that the campaign is in use again in place of all else, until the user goes on', () => {
		const { done, page } = doneIn();
		const ways = [
			() => {
				done.forgetBroughtBack();
			},
			() => {
				done.forgetInPanel();
			},
			() => {
				done.forget();
			}
		];
		for (const goOn of ways) {
			done.sayAdded(saved(inn));
			done.sayMoved(moveTo('quests'), noReason);

			done.sayBroughtBack();

			expect(done.broughtBack).toBe(m.campaign_brought_back());
			expect(said(done)).toEqual([undefined, undefined, undefined, undefined]);
			page.shows = false;
			expect([done.broughtBack, done.broughtAnyBack]).toEqual([
				undefined,
				m.campaign_brought_back()
			]);
			page.shows = true;
			goOn();
			expect([done.broughtBack, done.broughtAnyBack]).toEqual([undefined, undefined]);
		}
	});

	it('says nothing above the lists while the page shows no campaign, and goes on after', () => {
		const { done, page } = doneIn();
		done.sayAdded(saved(inn));
		done.sayWroteOn(wroteOn);
		done.sayMoved(moveTo('quests'), noReason);

		page.shows = false;
		expect([done.addedTo, done.wroteOn, done.saysMoveBeside(undefined)]).toEqual([
			undefined,
			undefined,
			false
		]);

		page.shows = true;
		expect([done.addedTo, done.wroteOn, done.saysMoveBeside(undefined)]).toEqual([
			'Places',
			wroteOn,
			true
		]);
	});
});
