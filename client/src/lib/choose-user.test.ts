// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The user's line in a member's sheet, and when the picker and the question about unlinking are open,
// without a screen. What is said of each way that a link or a wait can end: link-member.test.ts; whom the picker finds: users-to-link.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	archive,
	link,
	logInAs,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { ChooseUserState, type ChooseUserPage } from './choose-user.svelte.ts';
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
	const leave = vi.fn<ChooseUserPage['leave']>(() => Promise.resolve());
	const choosing: ChooseUserState = new ChooseUserState(api, {
		get content() {
			return page.content;
		},
		get members() {
			return page.content.members.data;
		},
		read: () => readPage(),
		startLeaving: vi.fn<() => void>(),
		leave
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
	return { choosing, leave, net, notebook, pickForJoost, readPage, userNamed, countUsersRead };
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
			canChoose: true,
			canUnlink: false,
			question: undefined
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

	it('of a member who waits has the username as it was typed, which can be taken away, and nobody can be chosen', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', null, '“Noor” O’Brien');
		const { choosing } = await openRoster(notebook);

		choosing.enter('joost');
		choosing.ask();

		expect(choosing.line).toMatchObject({
			heading: '“Noor” O’Brien',
			about: m.member_waiting_about(),
			canChoose: false,
			removable: '“Noor” O’Brien'
		});
		expect(choosing.picking).toBeUndefined();
	});

	it.each<[string, (notebook: Notebook) => void, string]>([
		[
			'the campaign, where no login links them',
			(notebook) => {
				setArchived(notebook, true);
			},
			m.member_waiting_about_archived()
		],
		[
			'the member, whom a login links all the same',
			(notebook) => {
				archive(notebook, 'joost');
			},
			m.member_waiting_about()
		]
	])('cannot take a username away once a read finds archived %s', async (_, change, about) => {
		const notebook = saltRoad();
		link(notebook, 'joost', null, 'noor');
		const { choosing, readPage } = await openRoster(notebook);
		choosing.enter('joost');
		change(notebook);

		await readPage();

		expect(choosing.line).toMatchObject({ heading: 'noor', about, removable: undefined });
	});

	it('has the names of who logged in with the username, once a read finds them linked', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', null, 'noor');
		const { choosing, readPage } = await openRoster(notebook);
		choosing.enter('joost');
		const noor = { id: 'user-noor', name: 'Noor El Amrani', preferred_username: 'noor' };
		notebook.usersToLink.push(noor);
		logInAs(notebook, noor);

		await readPage();

		await vi.waitFor(() => {
			expect(choosing.line).toMatchObject({
				heading: 'Noor El Amrani',
				about: 'noor',
				canUnlink: true,
				removable: undefined
			});
		});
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

describe('a username to wait for', { tags: ['small'] }, () => {
	it('closes the picker once the member waits, and can be taken away again', async () => {
		const { choosing, notebook, pickForJoost } = await openRoster();
		await pickForJoost();

		await choosing.wait('Noor');

		expect(notebook.members[0]?.waits_for).toBe('Noor');
		expect(choosing.picking).toBeUndefined();
		expect(choosing.line).toMatchObject({
			heading: 'Noor',
			said: m.member_waits({ name: 'Joost', username: 'Noor' })
		});

		await choosing.stopWaiting('Noor');

		expect(notebook.members[0]?.waits_for).toBeNull();
		expect(choosing.line).toMatchObject({
			heading: m.member_no_user(),
			said: m.member_waits_no_more({ name: 'Joost', username: 'Noor' }),
			canChoose: true,
			removable: undefined
		});
	});

	it('closes the picker when someone has logged in with it by then, and the line has them', async () => {
		const { choosing, notebook, pickForJoost } = await openRoster();
		await pickForJoost();
		notebook.usersToLink.push({ id: 'user-noor', name: 'Noor', preferred_username: 'noor' });

		await choosing.wait('noor');

		expect(choosing.picking).toBeUndefined();
		expect(choosing.line).toMatchObject({
			heading: 'Noor',
			about: 'noor',
			said: m.member_linked_at_once({ name: 'Joost', username: 'noor' }),
			canUnlink: true
		});
	});

	it('leaves the picker open, which says why, when another member waits for it', async () => {
		const { choosing, notebook, pickForJoost } = await openRoster();
		await pickForJoost();
		const other = { id: 'other', name: 'Joost', user_id: null, waits_for: 'noor' };
		notebook.members.push({ ...other, archived: false });

		await choosing.wait('Noor');

		const whyNot = m.member_username_taken({ name: 'Joost', username: 'noor' });
		expect(choosing.picking?.whyNot).toBe(whyNot);
		expect(choosing.line?.whyNot).toBeUndefined();
	});

	it('closes the picker when someone else was first, and the line says why', async () => {
		const { choosing, notebook, pickForJoost } = await openRoster();
		await pickForJoost();
		link(notebook, 'joost', 'user-sanne');

		await choosing.wait('noor');

		expect(choosing.picking).toBeUndefined();
		expect(choosing.line?.whyNot).toBe(m.member_linked_by_now({ name: 'Joost' }));
	});

	it('leaves who logged in with it as they are, and says so', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', null, 'sanne');
		const { choosing } = await openRoster(notebook);
		choosing.enter('joost');
		link(notebook, 'joost', 'user-sanne');

		await choosing.stopWaiting('sanne');

		expect(notebook.members[0]?.user_id).toBe('user-sanne');
		expect(choosing.line).toMatchObject({ heading: 'Sanne Vos', canUnlink: true });
		expect([choosing.line?.said, choosing.line?.whyNot]).toContain(
			m.member_linked_by_now({ name: 'Joost' })
		);
	});
});

describe('the question before a user is unlinked', { tags: ['small'] }, () => {
	const joost = { campaign: 'The Salt Road', name: 'Joost' };
	const about = (user: string) => m.member_unlink_about({ user, ...joost });

	/** Opens the sheet of a member, and has it ask once the users were read. */
	async function askOf(notebook: Notebook, member = 'joost') {
		const roster = await openRoster(notebook);
		roster.choosing.enter(member);
		await vi.waitFor(() => {
			expect(roster.countUsersRead()).toBe(1);
		});
		// The answer to that read.
		await roster.readPage();
		roster.choosing.askToUnlink();
		return roster;
	}

	it.each([
		[
			'who has a name and a username',
			'user-sanne',
			m.member_unlink_question({ user: 'Sanne Vos' }),
			`${about('Sanne Vos')} ${m.member_link_again()}`
		],
		[
			'without a username, who may not be found again',
			'user-anneke',
			m.member_unlink_question({ user: 'Anneke' }),
			`${about('Anneke')} ${m.member_link_again_maybe()}`
		],
		[
			'whose names are not known',
			'user-unknown',
			m.member_unlink_unknown(),
			`${m.member_unlink_unknown_about(joost)} ${m.member_link_again_maybe()}`
		]
	])('names a user %s', async (_, user, heading, says) => {
		const notebook = withJoostLinked(user);
		notebook.usersToLink.push({ id: 'user-anneke', name: 'Anneke', preferred_username: null });

		const { choosing } = await askOf(notebook);

		expect(choosing.line?.canUnlink).toBe(true);
		expect(choosing.line?.question).toEqual({ heading, about: says });
	});

	it.each([
		['zoe', m.member_link_you_again()],
		[null, m.member_link_you_again_maybe()]
	])('says to yourself that you leave, when your username is %s', async (username, again) => {
		const notebook = saltRoad();
		notebook.user = { ...notebook.user, preferred_username: username };

		const { choosing } = await askOf(notebook, 'zoe');

		const leaves = m.member_unlink_yourself_about({ campaign: 'The Salt Road', name: 'Zoë' });
		expect(choosing.line?.question).toEqual({
			heading: m.member_unlink_yourself(),
			about: `${leaves} ${again}`
		});
	});

	it('is not there for a member without a user, who cannot be unlinked', async () => {
		const { choosing } = await openRoster();
		choosing.enter('joost');

		choosing.askToUnlink();

		expect(choosing.line).toMatchObject({ canUnlink: false, question: undefined });
	});

	it('goes with Cancel and as the sheet is left, and unlinks nobody then', async () => {
		const { choosing, notebook } = await askOf(withJoostLinked('user-sanne'));

		choosing.keep();
		expect(choosing.line?.question).toBeUndefined();
		await choosing.unlink();
		choosing.askToUnlink();
		choosing.enter('joost');

		expect(choosing.line?.question).toBeUndefined();
		expect(notebook.members[0]?.user_id).toBe('user-sanne');
	});

	it.each<[string, (notebook: Notebook) => void, (notebook: Notebook) => void]>([
		[
			'another user',
			(notebook) => {
				link(notebook, 'joost', 'user-meilin');
			},
			(notebook) => {
				link(notebook, 'joost', 'user-sanne');
			}
		],
		[
			'the member archived',
			(notebook) => {
				archive(notebook, 'joost');
			},
			(notebook) => {
				archive(notebook, 'joost', false);
			}
		],
		[
			'the campaign archived',
			(notebook) => {
				setArchived(notebook, true);
			},
			(notebook) => {
				setArchived(notebook, false);
			}
		]
	])('goes for good once a read finds %s', async (_, change, changeBack) => {
		const { choosing, notebook, readPage } = await askOf(withJoostLinked('user-sanne'));
		change(notebook);

		await readPage();
		expect(choosing.line?.question).toBeUndefined();
		await choosing.unlink();
		changeBack(notebook);
		await readPage();

		expect(choosing.line?.question).toBeUndefined();
		expect(notebook.members[0]?.user_id).toBe('user-sanne');
	});

	it('stays while it is under way, sends one request, and is over then', async () => {
		const { choosing, net, notebook } = await askOf(withJoostLinked('user-sanne'));
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.held = promise;
		net.holds = ({ method }) => method === 'PATCH';
		const before = notebook.corrections.length;

		const tries = [choosing.unlink(), choosing.unlink()];

		expect(choosing.line).toMatchObject({ saving: true, waits: true });
		expect(choosing.line?.question).toBeDefined();
		resolve(undefined);
		await Promise.all(tries);
		expect(notebook.corrections).toHaveLength(before + 1);
		expect(choosing.line).toMatchObject({
			heading: m.member_no_user(),
			said: m.member_unlinked({ name: 'Joost' }),
			canChoose: true,
			canUnlink: false,
			question: undefined
		});
	});

	it('is over once you unlinked yourself where you stay, and the sheet says what was done', async () => {
		const { choosing, leave } = await askOf(saltRoad(), 'zoe');
		leave.mockImplementation((goOn) => goOn());

		await choosing.unlink();

		expect(choosing.line).toMatchObject({
			said: m.member_unlinked({ name: 'Zoë' }),
			question: undefined
		});
	});

	it('is over after a try that failed, and is asked again for the next one', async () => {
		const { choosing, notebook } = await askOf(withJoostLinked('user-sanne'));
		link(notebook, 'joost', 'user-meilin');
		link(notebook, 'joost', 'user-sanne');

		await choosing.unlink();
		expect(choosing.line).toMatchObject({
			question: undefined,
			whyNot: m.member_maybe_relinked({ name: 'Joost' })
		});
		await choosing.unlink();
		expect(notebook.members[0]?.user_id).toBe('user-sanne');
		choosing.askToUnlink();
		expect(choosing.line?.whyNot).toBeUndefined();
		await choosing.unlink();

		expect(notebook.members[0]?.user_id).toBeNull();
	});
});
