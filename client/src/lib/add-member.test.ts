// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that adds a member, without the screen: what it opens on, what it says of a save that
// failed, and what the screen is asked for. What is sent is in new-member.test.ts, and the sheet on
// the roster in src/routes/[[campaign]]/roster/adding-member.svelte.test.ts.

import { afterEach, describe, expect, it } from 'vitest';
import { MEILIN, SANNE, SANNEVOS } from '../../tests/support/adding-members.ts';
import {
	archive,
	link,
	logInAs,
	logInAsJoost,
	losingFirstAnswer,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { refused } from '../../tests/support/storage.ts';
import { AddMemberState } from './add-member.svelte.ts';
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
	const sheet = new AddMemberState(api, kept, lastDone, page);
	/** Opens the sheet with this name typed. */
	const type = (name: string) => {
		sheet.open();
		const typed = sheet.inSheet;
		if (!typed) throw new Error('the sheet is not open');
		typed.name = name;
		return typed;
	};
	/** Has the page read the campaign once more. */
	const readAgain = async () => {
		await roster.readAgain();
		return sheet.look();
	};
	const reload = () => sheetOver(notebook, server, storage);
	return { lastDone, page, readAgain, reload, sheet, type };
}

const names = ({ members }: Notebook) => members.map(({ name }) => name);
const keptToo = (why: string) => `${why} ${m.text_kept()}`;

afterEach(() => {
	sessionStorage.clear();
});

describe('the sheet that adds a member', { tags: ['small'] }, () => {
	it('adds them, says so by the name the server has, closes, and has the campaign read again', async () => {
		const notebook = saltRoad();
		const { lastDone, page, sheet, type } = await sheetOver(notebook);
		type('Noor');

		await sheet.save();

		expect(names(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		expect(lastDone.ofMember).toBe(m.member_added({ name: 'Noor' }));
		expect([page.close, page.read].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
	});

	it('opens on what was typed, and says no more who was added before', async () => {
		const { lastDone, sheet, type } = await sheetOver(saltRoad());
		type('Noor');
		await sheet.save();
		type('Nour');
		sheet.closed();
		expect(sheet.inSheet).toBeUndefined();

		sheet.open();

		expect(sheet.inSheet?.name).toBe('Nour');
		expect(lastDone.ofMember).toBeUndefined();
	});

	it('says why it failed until it is sent again, and reads nothing for that', async () => {
		const { page, sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		type('Noor');
		expect(sheet.whyNot).toBeUndefined();

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));
		expect(page.close).not.toHaveBeenCalled();
		expect(page.read).not.toHaveBeenCalled();
		const again = sheet.save();
		expect(sheet.whyNot).toBeUndefined();
		// Chosen twice.
		await sheet.save();
		expect(page.read).not.toHaveBeenCalled();
		await again;
		expect(page.read).toHaveBeenCalledOnce();
	});

	it('names the member that an earlier try added, also in a later page, and has the campaign read', async () => {
		const notebook = saltRoad();
		const { page, reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Noor');
		await sheet.save();
		typed.name = 'Nour';

		await sheet.save();

		const why = keptToo(m.not_saved_member_before({ name: 'Noor' }));
		expect(sheet.whyNot).toBe(why);
		expect(page.read).toHaveBeenCalledOnce();
		const later = await reload();
		later.sheet.open();
		expect(later.sheet.whyNot).toBe(why);
	});

	it('says in a later page of a try after that one only that it was not confirmed', async () => {
		const notebook = saltRoad();
		const server = losingFirstAnswer(notebook);
		let isDown = false;
		const { reload, sheet, type } = await sheetOver(notebook, (request) =>
			isDown && request.method === 'POST' ? Promise.reject(new TypeError()) : server(request)
		);
		const typed = type('Noor');
		await sheet.save();
		typed.name = 'Nour';
		await sheet.save();
		isDown = true;
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));

		const later = await reload();
		later.sheet.open();

		expect(later.sheet.inSheet?.retries).toBe(true);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('says that an earlier try arrived in a campaign it may not name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, async (request) =>
			request.method === 'POST' ? savedBefore(null) : serving(notebook)(request)
		);
		type('Noor');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_elsewhere()));
	});

	it.each([
		['has a member', SANNE, m.member_user_taken({ user: 'Sanne Vos', name: 'Joost' })],
		[
			'is not there',
			{ ...SANNE, id: 'user-gone' },
			m.not_saved_no_user_to_add({ user: 'Sanne Vos' })
		]
	])('names the user who was refused, since they %s', async (_, user, why) => {
		const notebook = saltRoad();
		link(notebook, 'joost', 'user-sanne');
		const { sheet, type } = await sheetOver(notebook);
		type('Noor').user = user;

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(why));
		expect(sheet.inSheet?.name).toBe('Noor');
	});

	it.each([
		[
			'another member waits for it',
			(notebook: Notebook) => {
				link(notebook, 'joost', null, 'SanneVos');
			},
			m.member_username_taken({ name: 'Joost', username: 'SanneVos' })
		],
		[
			'an archived member waits for it',
			(notebook: Notebook) => {
				link(notebook, 'joost', null, 'SanneVos');
				archive(notebook, 'joost');
			},
			m.member_username_taken_archived({ name: 'Joost', username: 'SanneVos' })
		],
		[
			'who has it by now has a member',
			(notebook: Notebook) => {
				logInAs(notebook, { ...SANNE, preferred_username: 'sannevos' });
				link(notebook, 'joost', 'user-sanne');
			},
			m.member_user_taken({ user: 'sannevos', name: 'Joost' })
		]
	])('says why a username was refused when %s, and reads the campaign', async (_, before, why) => {
		const notebook = saltRoad();
		before(notebook);
		const { page, sheet, type } = await sheetOver(notebook);
		type('Sanne').waitFor('sannevos');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(why));
		expect([sheet.inSheet?.name, sheet.inSheet?.waitsFor]).toEqual(['Sanne', undefined]);
		expect(page.read).toHaveBeenCalledOnce();
		expect(page.close).not.toHaveBeenCalled();
	});

	it('says that the member waits, once they are added', async () => {
		const { lastDone, sheet, type } = await sheetOver(saltRoad());
		type('Sanne').waitFor('sannevos');

		await sheet.save();

		expect(lastDone.ofMember).toBe(
			`${m.member_added({ name: 'Sanne' })} ${m.member_waits({ name: 'Sanne', username: 'sannevos' })}`
		);
	});

	it('no longer says that the member waits once a read finds them linked', async () => {
		const notebook = saltRoad();
		const { lastDone, readAgain, sheet, type } = await sheetOver(notebook);
		type('Sanne').waitFor('sannevos');
		await sheet.save();
		const added = m.member_added({ name: 'Sanne' });
		const waits = `${added} ${m.member_waits({ name: 'Sanne', username: 'sannevos' })}`;

		await readAgain();
		expect(lastDone.ofMember).toBe(waits);

		logInAs(notebook, SANNEVOS);
		await readAgain();
		expect(lastDone.ofMember).toBe(added);
	});

	it('says who was linked between two tries, also when a read before the second found them waiting', async () => {
		const notebook = saltRoad();
		const { lastDone, readAgain, sheet, type } = await sheetOver(
			notebook,
			losingFirstAnswer(notebook)
		);
		type('Sanne').waitFor('sannevos');
		await sheet.save();
		await readAgain();
		logInAs(notebook, SANNEVOS);

		await sheet.save();

		expect(lastDone.ofMember).toBe(
			`${m.member_added({ name: 'Sanne' })} ${m.member_linked_by_now({ name: 'Sanne' })}`
		);
	});

	it('says that whoever logged in meanwhile is linked at once', async () => {
		const notebook = saltRoad();
		const { lastDone, sheet, type } = await sheetOver(notebook);
		type('Sanne').waitFor('sannevos');
		logInAs(notebook, SANNEVOS);

		await sheet.save();

		expect(lastDone.ofMember).toBe(
			`${m.member_added({ name: 'Sanne' })} ${m.member_linked_at_once({ name: 'Sanne', username: 'sannevos' })}`
		);
	});

	it.each<[string, (notebook: Notebook, id: string) => void, string | undefined]>([
		[
			'wait for another by now',
			(notebook, id) => {
				link(notebook, id, null, 'sanne.vos');
			},
			m.member_waits({ name: 'Sanne', username: 'sanne.vos' })
		],
		[
			'are linked by now',
			(notebook, id) => {
				link(notebook, id, 'user-meilin');
			},
			m.member_linked_by_now({ name: 'Sanne' })
		],
		[
			'wait for nobody any more',
			(notebook, id) => {
				link(notebook, id, null);
			},
			undefined
		]
	])('says of a member whom an earlier try added that they %s', async (_, since, said) => {
		const notebook = saltRoad();
		const { lastDone, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Sanne').waitFor('sannevos');
		await sheet.save();
		since(notebook, notebook.members.at(-1)?.id ?? '');

		await sheet.save();

		expect(names(notebook)).toEqual(['Joost', 'Zoë', 'Sanne']);
		expect(lastDone.ofMember).toBe(
			[m.member_added({ name: 'Sanne' }), said].filter(Boolean).join(' ')
		);
	});

	it('says that the username went with the member whom an earlier try added by another name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Noor');
		typed.waitFor('noor');
		await sheet.save();
		typed.name = 'Nour';

		await sheet.save();

		expect(sheet.whyNot).toBe(
			keptToo(m.not_saved_member_waits({ name: 'Noor', username: 'noor' }))
		);
		typed.waitFor('nour');
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_member_before({ name: 'Noor' })));
	});

	it('does not say that a member is added without a user while there is a username to wait for', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Noor');
		typed.user = SANNE;
		await sheet.save();
		typed.name = 'Nour';
		typed.waitFor('nour');

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_member_before({ name: 'Noor' })));
	});

	it('adds nobody with a username that this page has not shown, and does not say to try again before', async () => {
		const notebook = saltRoad();
		const { reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Noor').waitFor('noor');
		await sheet.save();
		const later = await reload();
		later.sheet.open();

		await later.sheet.save();

		expect(later.page.close).not.toHaveBeenCalled();
		expect(later.sheet.isReady).toBe(false);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed_yet()));
		later.sheet.inSheet?.see('noor');
		expect(later.sheet.isReady).toBe(true);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('has the campaign and the users read again once the server refused the user', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', 'user-sanne');
		let reads = 0;
		const { page, sheet, type } = await sheetOver(notebook, (request) => {
			if (request.url.endsWith('/users')) reads += 1;
			return serving(notebook)(request);
		});
		type('Noor').user = SANNE;

		await sheet.save();

		expect(page.read).toHaveBeenCalledOnce();
		expect(reads).toBe(1);
		expect(sheet.user.line?.heading).toBe(m.member_no_user());
	});

	it.each([
		['chosen', undefined, SANNE],
		['changed', MEILIN, SANNE],
		['taken away', SANNE, undefined]
	])(
		'says that the member is there already when only their user was %s since, also in a later page',
		async (_, before, since) => {
			const notebook = saltRoad();
			const { reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
			const typed = type('Noor');
			typed.user = before;
			await sheet.save();
			typed.user = since;

			await sheet.save();

			const why = keptToo(m.not_saved_member_same({ name: 'Noor' }));
			expect(sheet.whyNot).toBe(why);
			expect(sheet.inSheet?.user?.id).toBe(since?.id);
			expect(names(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
			const later = await reload();
			later.sheet.open();
			expect(later.sheet.whyNot).toBe(why);
		}
	);

	it('says that the user went with the member whom an earlier try added by another name', async () => {
		const notebook = saltRoad();
		const { sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		const typed = type('Noor');
		typed.user = SANNE;
		await sheet.save();
		typed.name = 'Nour';

		await sheet.save();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_member_linked({ name: 'Noor' })));
		expect(sheet.user.line?.heading).toBe(m.member_no_user());
		typed.name = 'Noor';
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_member_same({ name: 'Noor' })));
	});

	it('adds nobody with a user whom only the browser kept, and does not say to try again until that is known', async () => {
		const notebook = saltRoad();
		const { reload, sheet, type } = await sheetOver(notebook, losingFirstAnswer(notebook));
		type('Noor').user = SANNE;
		await sheet.save();
		const later = await reload();
		later.sheet.open();
		expect(later.sheet.isReady).toBe(false);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed_yet()));

		later.sheet.inSheet?.recognise([SANNE]);

		expect(later.sheet.isReady).toBe(true);
		expect(later.sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('says nothing of a failed try while there is a user and no name', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		const typed = type('Sanne');
		typed.user = SANNE;
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.server_unreachable()));

		typed.name = '';

		expect(sheet.whyNot).toBeUndefined();
	});

	it('stays with a user and no name in an archived campaign, and sends nothing', async () => {
		const notebook = saltRoad();
		const { page, readAgain, sheet, type } = await sheetOver(notebook);
		type('').user = SANNE;
		await sheet.save();
		expect(sheet.whyNot).toBeUndefined();
		expect(page.read).not.toHaveBeenCalled();
		setArchived(notebook, true);

		expect(await readAgain()).toBe(false);

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
	});

	it('says nothing of a name that was emptied after a failed try', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		const typed = type('Noor');
		await sheet.save();

		typed.name = ' ';

		expect(sheet.whyNot).toBeUndefined();
	});

	it('does not say that a name is kept in a browser that refuses', async () => {
		const { sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()), refused);
		type('Noor');

		await sheet.save();

		expect(sheet.whyNot).toBe(m.server_unreachable());
	});

	it('adds nobody as someone else, and says so until its user is back', async () => {
		const notebook = saltRoad();
		const { user } = notebook;
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Noor');
		logInAsJoost(notebook);

		await sheet.save();

		expect(names(notebook)).toEqual(['Joost', 'Zoë']);
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_another_user()));
		notebook.user = user;
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it.each([
		['before it was sent', 0],
		['after a try that may have arrived', 1]
	])('leaves nothing of what is thrown away %s, and reads %i times for it', async (_, reads) => {
		const { page, sheet, type } = await sheetOver(saltRoad(), losingFirstAnswer(saltRoad()));
		type('Noor');
		if (reads > 0) await sheet.save();

		sheet.discard();

		expect(sheet.inSheet?.isBlank).toBe(true);
		expect(sessionStorage).toHaveLength(0);
		expect(page.read).toHaveBeenCalledTimes(reads);
	});

	it('says no more that the campaign was archived once a read finds it in use', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		type('Noor');
		setArchived(notebook, true);
		await sheet.save();
		await readAgain();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		setArchived(notebook, false);

		await readAgain();

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_unconfirmed()));
	});

	it('goes with nothing typed in it, and stays with a name, once the campaign is archived', async () => {
		const notebook = saltRoad();
		const { readAgain, sheet, type } = await sheetOver(notebook);
		const typed = type('');
		expect(await readAgain()).toBe(false);
		expect(sheet.inSheet).toBe(typed);
		typed.name = 'Noor';
		setArchived(notebook, true);

		expect(await readAgain()).toBe(false);

		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		await sheet.save();
		expect(sheet.whyNot).toBe(keptToo(m.not_saved_archived()));
		expect(names(notebook)).toEqual(['Joost', 'Zoë']);
		typed.name = '';
		expect(sheet.inSheet).toBe(typed);
		expect(await readAgain()).toBe(true);
		expect(sheet.inSheet).toBeUndefined();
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
					if (request.method === 'POST') await held.promise;
					return serving(notebook)(request);
				},
				storage
			);
			type('Noor');
			expect(sheet.saving).toBe(false);

			const saved = sheet.save();
			sheet.closed();

			expect(sheet.saving).toBe(true);
			held.resolve(undefined);
			await saved;
			expect(sheet.saving).toBe(false);
			expect(names(notebook)).toEqual(['Joost', 'Zoë', 'Noor']);
		}
	);
});
