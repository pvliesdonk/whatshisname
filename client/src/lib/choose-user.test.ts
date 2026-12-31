// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in a member's sheet and when the picker is open, without a screen. What is said
// of each way that a link can end: link-member.test.ts; whom the picker finds: users-to-link.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	archive,
	link,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { ChooseUserState } from './choose-user.svelte.ts';
import { m } from './paraglide/messages.js';

/** The Salt Road's roster as Zoë read it, where Joost has no user. `held` holds up what matches `holds`. */
async function openRoster(notebook: Notebook = saltRoad()) {
	const server = serving(notebook);
	const net: { holds: (request: Request) => boolean; held?: Promise<undefined> } = {
		holds: () => false
	};
	const asked: string[] = [];
	const { api, page, readAgain } = await rosterPage(
		async (request) => {
			asked.push(`${request.method} ${new URL(request.url).pathname.split('/').at(-1) ?? ''}`);
			if (net.holds(request)) await net.held;
			return server(request);
		},
		() => sessionStorage
	);
	const choosing: ChooseUserState = new ChooseUserState(api, {
		get content() {
			return page.content;
		},
		get members() {
			return page.content.members.data;
		},
		read: () => readPage()
	});
	/** Reads the campaign, as when the page is shown again. */
	const readPage = async () => {
		await readAgain();
		choosing.look();
	};
	/** Opens the picker of Joost, and waits for the users in it. */
	const pickForJoost = async () => {
		choosing.enter('joost');
		choosing.ask();
		await vi.waitFor(() => {
			expect(choosing.picking?.users.listed).toBeDefined();
		});
	};
	const userNamed = (name: string) => {
		const user = choosing.picking?.users.found.find((each) => each.name === name);
		if (!user) throw new Error(`${name} is not in the picker`);
		return user;
	};
	const countUsersRead = () => asked.filter((each) => each === 'GET users').length;
	return { choosing, net, notebook, pickForJoost, readPage, userNamed, countUsersRead };
}

/** The Salt Road with Joost linked to this user. */
function withJoostLinked(user: string): Notebook {
	const notebook = saltRoad();
	link(notebook, 'joost', user);
	return notebook;
}

afterEach(() => {
	sessionStorage.clear();
	vi.useRealTimers();
});

describe("the user's line of a member", { tags: ['small'] }, () => {
	it('is not there before a sheet is open, nor once it is left', async () => {
		const { choosing } = await openRoster();
		expect(choosing.line).toBeUndefined();

		choosing.enter('joost');
		expect(choosing.line).toBeDefined();
		choosing.leave();

		expect(choosing.line).toBeUndefined();
	});

	it('says that a member has no user and can get one, and reads no users for that', async () => {
		const { choosing, countUsersRead } = await openRoster();

		choosing.enter('joost');

		expect(choosing.line).toEqual({
			heading: m.member_no_user(),
			about: m.member_no_user_about(),
			saving: false,
			waits: false,
			said: undefined,
			whyNot: undefined,
			canChoose: true
		});
		expect(countUsersRead()).toBe(0);
	});

	it.each([
		['by name and username', 'user-sanne', 'Sanne Vos', 'sanne'],
		['by a username alone', 'user-anneke', 'anneke', undefined]
	])('has the linked user %s, read as the sheet opens', async (_, id, heading, about) => {
		const notebook = withJoostLinked(id);
		notebook.usersToLink.push({ id: 'user-anneke', name: null, preferred_username: 'anneke' });
		const { choosing } = await openRoster(notebook);

		choosing.enter('joost');
		expect(choosing.line?.heading).toBe(m.member_has_user());

		await vi.waitFor(() => {
			expect(choosing.line).toMatchObject({ heading, about, canChoose: false });
		});
	});

	it('says no more than that there is a user when the list does not have them, and tries again with the next read', async () => {
		const notebook = withJoostLinked('user-unknown');
		const { choosing, readPage, countUsersRead } = await openRoster(notebook);
		choosing.enter('joost');

		await readPage();

		expect(countUsersRead()).toBe(2);
		expect(choosing.line).toMatchObject({ heading: m.member_has_user(), about: undefined });
	});

	it('of a member who waits says so, and nobody can be chosen', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', null, 'noor');
		const { choosing } = await openRoster(notebook);

		choosing.enter('joost');
		choosing.ask();

		expect(choosing.line).toMatchObject({
			heading: m.member_not_logged_in(),
			about: undefined,
			canChoose: false
		});
		expect(choosing.picking).toBeUndefined();
	});

	it.each<[string, (notebook: Notebook) => void]>([
		[
			'the member',
			(notebook) => {
				archive(notebook, 'joost');
			}
		],
		[
			'the campaign',
			(notebook) => {
				setArchived(notebook, true);
			}
		]
	])(
		'says nothing of linking one, and closes the picker, once %s is archived',
		async (_, change) => {
			const { choosing, notebook, pickForJoost, readPage } = await openRoster();
			await pickForJoost();
			change(notebook);

			await readPage();

			expect(choosing.picking).toBeUndefined();
			expect(choosing.line).toMatchObject({
				heading: m.member_no_user(),
				about: undefined,
				canChoose: false
			});
		}
	);
});

describe('the picker of a member', { tags: ['small'] }, () => {
	it('is open from Choose to Cancel, reads the users each time, and starts with nothing typed', async () => {
		const { choosing, countUsersRead, pickForJoost } = await openRoster();
		await pickForJoost();
		expect(choosing.picking).toMatchObject({ member: { id: 'joost' }, saving: false });
		// What is typed is asked for only after a pause.
		vi.useFakeTimers();
		if (choosing.picking) choosing.picking.users.typed = 'san';

		choosing.close();
		expect(choosing.picking).toBeUndefined();
		choosing.ask();

		expect(choosing.picking?.users.typed).toBe('');
		expect(countUsersRead()).toBe(2);
	});

	it('closes once the user is linked, which the line then has, with their names', async () => {
		const { choosing, notebook, pickForJoost, userNamed } = await openRoster();
		await pickForJoost();

		await choosing.choose(userNamed('Sanne Vos'));

		expect(notebook.members[0]?.user_id).toBe('user-sanne');
		expect(choosing.picking).toBeUndefined();
		expect(choosing.line).toMatchObject({
			heading: 'Sanne Vos',
			about: 'sanne',
			said: m.member_linked({ name: 'Joost', user: 'Sanne Vos' }),
			canChoose: false
		});
	});

	it('says that a link is under way, and opens for nobody meanwhile', async () => {
		const { choosing, net, pickForJoost, userNamed } = await openRoster();
		await pickForJoost();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.holds = ({ method }) => method === 'PATCH';
		net.held = promise;

		const linked = choosing.choose(userNamed('Sanne Vos'));

		expect(choosing.picking?.saving).toBe(true);
		expect(choosing.line).toMatchObject({ saving: true, waits: true });
		// As when both sheets are closed on a phone, which cannot be stopped twice.
		choosing.enter('joost');
		choosing.ask();
		expect(choosing.picking).toBeUndefined();
		resolve(undefined);
		await linked;
	});

	it('stays when the user turns out to have a member, says so, and has them with that member', async () => {
		const { choosing, notebook, pickForJoost, userNamed } = await openRoster();
		await pickForJoost();
		const sanne = userNamed('Sanne Vos');
		notebook.members.push({
			id: 'san',
			name: 'San',
			user_id: null,
			waits_for: null,
			archived: false
		});
		link(notebook, 'san', sanne.id);

		await choosing.choose(sanne);

		const whyNot = m.member_user_taken({ user: 'Sanne Vos', name: 'San' });
		expect(choosing.picking?.whyNot).toBe(whyNot);
		expect(choosing.line?.whyNot).toBeUndefined();
		expect(userNamed('Sanne Vos').member?.name).toBe('San');

		choosing.close();
		expect(choosing.line?.whyNot).toBeUndefined();
	});

	it('closes when someone else was first, and the line says why', async () => {
		const { choosing, notebook, pickForJoost, userNamed } = await openRoster();
		await pickForJoost();
		link(notebook, 'joost', 'user-meilin');

		await choosing.choose(userNamed('Sanne Vos'));

		expect(choosing.picking).toBeUndefined();
		expect(choosing.line?.whyNot).toBe(m.member_linked_meanwhile({ name: 'Joost' }));
	});

	it('does not come back by itself once the member can be linked again', async () => {
		const { choosing, notebook, pickForJoost, readPage } = await openRoster();
		await pickForJoost();
		link(notebook, 'joost', 'user-meilin');
		await readPage();
		link(notebook, 'joost', null);

		await readPage();

		expect(choosing.line?.canChoose).toBe(true);
		expect(choosing.picking).toBeUndefined();
	});
});
