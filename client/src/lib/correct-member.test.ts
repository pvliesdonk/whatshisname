// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that corrects a member's name, without the screen: what it opens on, what it says of a
// save that failed, when both versions show, and what the screen is asked for. What is sent and kept
// is in kept-member-corrections.test.ts, and the sheet on the roster in
// src/routes/[[campaign]]/roster/correcting-member.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { namesIn } from '../../tests/support/adding-members.ts';
import {
	logInAsJoost,
	losingFirstCorrection,
	rename,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchMember } from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { refused } from '../../tests/support/storage.ts';
import { CorrectMemberState } from './correct-member.svelte.ts';
import { m } from './paraglide/messages.js';

/**
 * The sheet over the Salt Road's roster in a page loaded now, as Zoë read it, and what it asked of
 * its page. `reload` gives the same in a page loaded after this one.
 */
async function sheetOver(
	notebook: Notebook,
	server: (request: Request) => Promise<Response> = serving(notebook),
	storage: () => Storage = () => sessionStorage
) {
	const { api, kept, lastDone, page, ...roster } = await rosterPage(server, storage);
	const sheet = new CorrectMemberState(api, kept, lastDone, page);
	/** Opens the sheet on Joost, and gives what it holds. */
	const open = () => {
		const joost = page.content.members.data.find(({ id }) => id === 'joost');
		if (joost) sheet.open(joost);
		if (!sheet.inSheet) throw new Error('the sheet is not open');
		return sheet.inSheet.typed;
	};
	/** Opens it with this name typed. */
	const type = (name: string) => {
		const typed = open();
		typed.name = name;
		return typed;
	};
	/** Has the page read the campaign once more. */
	const readAgain = async () => {
		await roster.readAgain();
		return sheet.look();
	};
	const reload = () => sheetOver(notebook, server, storage);
	/** How often the page was asked to close the sheet, and to read. */
	const asked = () => [page.close.mock.calls.length, page.read.mock.calls.length];
	return { asked, lastDone, open, readAgain, reload, sheet, type };
}

const keptToo = (why: string) => `${why} ${m.text_kept()}`;

afterEach(() => {
	sessionStorage.clear();
});

describe("the sheet that corrects a member's name", { tags: ['small'] }, () => {
	it('opens on the name, saves another, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { asked, open, sheet } = await sheetOver(notebook);
		const typed = open();
		expect([sheet.inSheet?.member, typed.name]).toEqual(['joost', 'Joost']);
		typed.name = 'Joost H.';

		await sheet.save();

		expect(namesIn(notebook)).toEqual(['Joost H.', 'Zoë']);
		expect(asked()).toEqual([1, 1]);
		expect(sheet.whyNot).toBeUndefined();
	});

	it('only closes with nothing corrected', async () => {
		const notebook = saltRoad();
		const { asked, open, sheet } = await sheetOver(notebook);
		open();

		await sheet.save();
		sheet.leave();

		expect(asked()).toEqual([1, 0]);
		expect(notebook.corrections).toEqual([]);
	});

	it('opens on what was typed, and says no more who was added before', async () => {
		const { lastDone, open, sheet, type } = await sheetOver(saltRoad());
		type('Joost H.');
		sheet.leave();
		expect(sheet.inSheet).toBeUndefined();
		lastDone.sayMemberAdded('Noor');

		expect(open().name).toBe('Joost H.');
		expect(lastDone.ofMember).toBeUndefined();
	});

	it('begins from the name as it was read last', async () => {
		const notebook = saltRoad();
		const { open, readAgain, sheet } = await sheetOver(notebook);
		open();
		sheet.leave();
		rename(notebook, 'joost', 'Joost van D.');
		await readAgain();
		const typed = open();
		expect(typed.name).toBe('Joost van D.');
		typed.name = 'Joost H.';

		await sheet.save();

		expect(namesIn(notebook)).toEqual(['Joost H.', 'Zoë']);
	});

	it('says why it failed until it is sent again, and in a later page that it was not confirmed', async () => {
		const notebook = saltRoad();
		const { asked, reload, sheet, type } = await sheetOver(
			notebook,
			losingFirstCorrection(notebook)
		);
		type('Joost H.');
		expect(sheet.whyNot).toBeUndefined();

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));
		expect(asked()).toEqual([0, 0]);
		const later = await reload();
		later.open();
		expect(later.sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
		const again = later.sheet.save();
		expect(later.sheet.whyNot).toBeUndefined();
		// Chosen twice.
		await later.sheet.save();
		expect(later.asked()).toEqual([0, 0]);
		await again;
		expect(later.asked()).toEqual([1, 1]);
	});

	it.each([
		[
			'left',
			1,
			(sheet: CorrectMemberState) => {
				sheet.leave();
			}
		],
		[
			'thrown away',
			0,
			(sheet: CorrectMemberState) => {
				sheet.discard();
				sheet.leave();
			}
		]
	])('has the campaign read once when a try that may have arrived is %s', async (_, left, go) => {
		const notebook = saltRoad();
		const { asked, sheet, type } = await sheetOver(notebook, losingFirstCorrection(notebook));
		type('Joost H.');
		await sheet.save();

		go(sheet);

		expect(asked()).toEqual([0, 1]);
		expect(sessionStorage).toHaveLength(left);
	});

	it('leaves nothing of what is thrown away before it was sent, and reads nothing for it', async () => {
		const { asked, sheet, type } = await sheetOver(saltRoad());
		type('Joost H.');

		sheet.discard();
		sheet.leave();

		expect(asked()).toEqual([0, 0]);
		expect(sessionStorage).toHaveLength(0);
	});

	it('has the campaign read for a save that ended after the sheet was closed', async () => {
		const notebook = saltRoad();
		const { asked, sheet, type } = await sheetOver(notebook, losingFirstCorrection(notebook));
		type('Joost H.');

		const saving = sheet.save();
		sheet.leave();
		await saving;

		expect(asked()).toEqual([0, 1]);
	});

	it('does not say that a name is kept in a browser that refuses', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstCorrection(saltRoad()), refused);
		type('Joost H.');

		await sheet.save();

		expect(sheet.whyNot).toBe(m.server_unreachable());
	});

	it('says of a member who is not there that they are not', async () => {
		const notebook = saltRoad();
		const { asked, sheet, type } = await sheetOver(notebook, async (request) =>
			request.method === 'PATCH' ? noSuchMember() : serving(notebook)(request)
		);
		type('Joost H.');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_no_member()));
		sheet.leave();
		expect(asked()).toEqual([0, 1]);
	});

	it('corrects nothing as someone else, and says so until its user is back', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Joost H.');
		logInAsJoost(notebook);

		await sheet.save();

		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë']);
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_another_user()));
		notebook.user = user;
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
	});

	it('goes with nothing corrected, and stays with a name, once the campaign is archived', async () => {
		const notebook = saltRoad();
		const { open, readAgain, sheet } = await sheetOver(notebook);
		const typed = open();
		expect(await readAgain()).toBe(false);
		typed.name = 'Joost H.';
		setArchived(notebook, true);

		expect(await readAgain()).toBe(false);

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		expect(namesIn(notebook)).toEqual(['Joost', 'Zoë']);
		typed.name = 'Joost';
		expect(await readAgain()).toBe(true);
		expect(sheet.inSheet).toBeUndefined();
	});

	it('says no more that the campaign was archived once a read finds it in use', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Joost H.');
		setArchived(notebook, true);
		await sheet.save();
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		setArchived(notebook, false);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.correct_unconfirmed()));
	});

	describe('once someone else changed the name meanwhile', () => {
		/** The sheet after a save of `Joost H.` that met `Joost van D.`. */
		async function met() {
			const notebook = saltRoad();
			const over = await sheetOver(notebook);
			over.type('Joost H.');
			rename(notebook, 'joost', 'Joost van D.');
			await over.sheet.save();
			return { ...over, notebook };
		}

		it('shows both versions in place of why, overwrites nothing, and has the campaign read', async () => {
			const { asked, notebook, sheet } = await met();

			expect(sheet.versions).toMatchObject({
				heading: m.versions_name_heading(),
				saved: { title: 'Joost van D.' },
				typed: { title: 'Joost H.' }
			});
			expect(sheet.whyNot).toBeUndefined();
			expect(namesIn(notebook)).toEqual(['Joost van D.', 'Zoë']);
			expect(asked()).toEqual([0, 1]);
		});

		it.each([
			['mine', 'Joost H.'],
			['theirs', 'Joost van D.']
		] as const)('goes on with %s, and closes', async (version, name) => {
			const { asked, notebook, sheet } = await met();

			await sheet.goOnWith(version);

			expect(namesIn(notebook)).toEqual([name, 'Zoë']);
			expect([sheet.versions, asked()[0]]).toEqual([undefined, 1]);
			expect(sessionStorage).toHaveLength(0);
		});

		it('says so in the sheet once that choice is closed, also in a later page, where Save shows both', async () => {
			const { reload, sheet } = await met();
			const why = keptToo(
				`${m.member_name_changed({ name: 'Joost van D.' })} ${m.correct_choose()}`
			);

			sheet.stopChoosing();

			expect([sheet.versions, sheet.whyNot]).toEqual([undefined, why]);
			const later = await reload();
			later.open();
			expect([later.sheet.versions, later.sheet.whyNot]).toEqual([undefined, why]);
			await later.sheet.save();
			expect(later.sheet.versions?.typed).toEqual({ title: 'Joost H.' });
		});

		it('says that the name changed, and offers no choice, for one that is emptied', async () => {
			const { sheet } = await met();
			sheet.stopChoosing();
			if (sheet.inSheet) sheet.inSheet.typed.name = '';

			expect(sheet.whyNot).toBe(keptToo(m.member_name_changed({ name: 'Joost van D.' })));
		});

		it('does not show both over a sheet that opens again', async () => {
			const { open, sheet } = await met();
			sheet.leave();

			open();

			expect(sheet.versions).toBeUndefined();
		});
	});

	it.each([
		['keeps what is typed', () => sessionStorage],
		[
			'refuses to',
			() => ({ getItem: refused, setItem: refused, removeItem: refused }) as unknown as Storage
		]
	])(
		'counts as saving until the answer, also once it closed, in a browser that %s',
		async (_, storage) => {
			const notebook = saltRoad();
			const held = Promise.withResolvers<undefined>();
			const { sheet, type } = await sheetOver(
				notebook,
				async (request) => {
					if (request.method === 'PATCH') await held.promise;
					return serving(notebook)(request);
				},
				storage
			);
			type('Joost H.');
			expect(sheet.saving).toBe(false);

			const saved = sheet.save();
			sheet.leave();

			expect(sheet.saving).toBe(true);
			held.resolve(undefined);
			await saved;
			expect(sheet.saving).toBe(false);
			expect(namesIn(notebook)).toEqual(['Joost H.', 'Zoë']);
		}
	);
});
