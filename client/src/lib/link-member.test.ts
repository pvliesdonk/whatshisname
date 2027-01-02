// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Linking a user to a member, unlinking one, having a member wait for a username and taking that
// away, without a screen, against a server that refuses as the real one does.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	archive,
	link,
	logInAs,
	logInAsJoost,
	rename,
	saltRoad,
	serving,
	setArchived
} from '../../tests/support/campaign.ts';
import {
	campaignArchived,
	memberIsLinked,
	noSuchMember,
	noSuchUser,
	notLoggedIn
} from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { LinkMember, type LinkMemberPage } from './link-member.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

/** Sanne, whom to link, and Mei-Lin, another user without a member in the campaign. */
const sanne = { id: 'user-sanne', name: 'Sanne Vos', preferred_username: 'sanne', member: null };
const meilin = { id: 'user-meilin', name: null, preferred_username: 'meilin', member: null };

/** The Salt Road's roster as Zoë read it, where Joost has no user; from then on `instead` comes before the server. */
async function openRoster() {
	const notebook = saltRoad();
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: unknown[] = [];
	const { api, page, readAgain } = await rosterPage(
		async (request) => {
			if (request.method === 'PATCH') sent.push(await request.clone().json());
			return (await net.instead(request)) ?? server(request);
		},
		() => sessionStorage
	);
	const read = vi.fn(readAgain);
	const startLeaving = vi.fn<() => void>();
	const leave = vi.fn<LinkMemberPage['leave']>(() => Promise.resolve());
	const linking = new LinkMember(api, {
		get content() {
			return page.content;
		},
		get members() {
			return page.content.members.data;
		},
		read,
		startLeaving,
		leave
	});
	/** What the roster shows of Joost, and what became of the last try. */
	const now = () => {
		const joost = linking.members.find(({ id }) => id === 'joost');
		return {
			linkedTo: joost?.user_id,
			waitsFor: joost?.waits_for,
			said: linking.said('joost'),
			whyNot: linking.whyNot('joost')
		};
	};
	return { leave, linking, net, notebook, now, page, read, readAgain, sent, startLeaving };
}

const done = (user = sanne.id, called = 'Sanne Vos', name = 'Joost') => ({
	linkedTo: user,
	waitsFor: null,
	said: m.member_linked({ name, user: called }),
	whyNot: undefined
});
const failed = (
	whyNot: string | undefined,
	linkedTo: string | null = null,
	waitsFor: string | null = null
) => ({ linkedTo, waitsFor, said: undefined, whyNot });
const lost = () => Promise.reject(new TypeError('connection lost'));
const down = () => new Response(null, { status: 503 });
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;
/** Has no read of the campaign succeed once a change was sent. */
const noReadAfter =
	(sent: unknown[]): Instead =>
	({ method, url }) =>
		sent.length > 0 && method === 'GET' && url.endsWith('/campaigns') ? down() : undefined;

afterEach(() => {
	sessionStorage.clear();
});

describe('linking a user to a member', { tags: ['small'] }, () => {
	it('sends that alone, with what the user saw, says so and reads again', async () => {
		const { linking, now, page, read, sent } = await openRoster();
		const { position } = page.content.members;

		await linking.send('joost', sanne);

		expect(sent).toEqual([{ based_on: position, user_id: sanne.id }]);
		expect(now()).toEqual(done());
		expect(read).toHaveBeenCalledOnce();
	});

	it('calls a user without a name by their username, and the member by the name they have by then', async () => {
		const { linking, notebook, now } = await openRoster();
		rename(notebook, 'joost', 'Joost van D.');

		await linking.send('joost', meilin);

		expect(now()).toEqual(done(meilin.id, 'meilin', 'Joost van D.'));
	});

	it('is the same when someone else linked that user already', async () => {
		const { linking, notebook, now } = await openRoster();
		link(notebook, 'joost', sanne.id);

		await linking.send('joost', sanne);

		expect(now()).toEqual(done());
	});

	it('sends one request at a time, and says for whom', async () => {
		const { linking, net, now, sent } = await openRoster();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);

		const tries = [linking.send('joost', sanne), linking.send('joost', meilin)];

		expect(linking.saving).toBe('joost');
		resolve(undefined);
		await Promise.all(tries);
		expect(linking.saving).toBeUndefined();
		expect(sent).toHaveLength(1);
		expect(now()).toEqual(done());
	});

	it('shows it also when no read succeeds after it, and puts nobody in their place', async () => {
		const { linking, net, now, sent } = await openRoster();
		net.instead = noReadAfter(sent);

		await linking.send('joost', sanne);
		await linking.send('joost', meilin);

		expect(sent).toHaveLength(1);
		expect(now()).toEqual(done());
	});

	it('says it no more once a read finds that it is not so any more', async () => {
		const { linking, notebook, now, readAgain } = await openRoster();
		await linking.send('joost', sanne);
		link(notebook, 'joost', null);

		await readAgain();

		expect(now()).toEqual(failed(undefined));
	});

	it('sends nothing for a user who has a member there, or a member who waits', async () => {
		const { linking, notebook, readAgain, sent } = await openRoster();
		const [joost, zoe] = notebook.members;
		if (!joost || !zoe) throw new Error('the roster has not both');
		await linking.send('joost', { ...sanne, member: zoe });
		link(notebook, 'joost', null, 'noor');
		await readAgain();

		await linking.send('joost', sanne);

		expect(sent).toEqual([]);
	});
});

describe('a link that is refused', { tags: ['small'] }, () => {
	it.each<[string, [string | null, string | null], () => string]>([
		[
			'linked someone else',
			['user-bram', null],
			() => m.member_linked_meanwhile({ name: 'Joost' })
		],
		['had them wait', [null, 'noor'], () => m.member_waits_meanwhile({ name: 'Joost' })]
	])(
		'says that someone %s meanwhile, shows it also without a read, and leaves that as it is',
		async (_, [user, waits], why) => {
			const { linking, net, notebook, now, sent } = await openRoster();
			link(notebook, 'joost', user, waits);
			net.instead = noReadAfter(sent);

			await linking.send('joost', sanne);
			expect(now()).toEqual(failed(why(), user, waits));
			await linking.send('joost', sanne);

			expect(sent).toHaveLength(1);
			expect(notebook.members[0]).toMatchObject({ user_id: user, waits_for: waits });
		}
	);

	it('says that someone may have been linked meanwhile when he was and is not, and links when it is chosen again', async () => {
		const { linking, net, notebook, now, sent } = await openRoster();
		link(notebook, 'joost', 'user-bram');
		link(notebook, 'joost', null);
		net.instead = noReadAfter(sent);

		await linking.send('joost', sanne);
		expect(now()).toEqual(failed(m.member_maybe_linked_meanwhile({ name: 'Joost' })));
		expect(sent).toHaveLength(1);

		await linking.send('joost', sanne);
		expect(now()).toEqual(done());
	});

	it.each([
		[false, m.member_user_taken],
		[true, m.member_user_taken_archived]
	])(
		'names the member whom the user got meanwhile, and reads again: archived %s',
		async (archived, words) => {
			const { linking, notebook, now, read } = await openRoster();
			const other = { id: 'san', name: 'San', user_id: null, waits_for: null, archived };
			notebook.members.push(other);
			link(notebook, 'san', sanne.id);

			await linking.send('joost', sanne);

			expect(now()).toEqual(failed(words({ user: 'Sanne Vos', name: 'San' })));
			expect(read).toHaveBeenCalledOnce();
			expect(linking.members.at(-1)).toMatchObject({ id: 'san', user_id: sanne.id });
		}
	);

	it.each<[string, Instead, () => string, number]>([
		['no answer', onPatch(lost), m.server_unreachable, 1],
		['a server that cannot save', onPatch(down), () => m.server_error({ status: 503 }), 1],
		['a member who is not there', onPatch(noSuchMember), m.not_saved_no_member, 1],
		['a user who is not there', onPatch(noSuchUser), m.not_saved_no_user, 1],
		[
			'a member who is linked',
			onPatch(memberIsLinked),
			// The read after it finds him without a user.
			() => m.member_maybe_linked_meanwhile({ name: 'Joost' }),
			1
		],
		[
			'a request that is wrong',
			onPatch(() => new Response(null, { status: 422 })),
			() => m.server_error({ status: 422 }),
			0
		],
		// The page has the campaign read by itself then.
		['an archived campaign', onPatch(campaignArchived), m.not_saved_archived, 0],
		['a login that ended', () => notLoggedIn(), m.login_ended, 0]
	])('says why after %s, and can be tried again', async (_, instead, why, reads) => {
		const { linking, net, now, read } = await openRoster();
		net.instead = instead;

		await linking.send('joost', sanne);

		expect(now()).toEqual(failed(why()));
		expect(linking.whyNot('zoe')).toBeUndefined();
		expect(read).toHaveBeenCalledTimes(reads);
		net.instead = () => undefined;
		await linking.send('joost', sanne);
		expect(now()).toEqual(done());
	});

	it('says so while the member is linked, and once a read finds them free that they may have been', async () => {
		const { linking, notebook, now, readAgain } = await openRoster();
		link(notebook, 'joost', 'user-bram');
		await linking.send('joost', sanne);
		expect(now()).toEqual(failed(m.member_linked_meanwhile({ name: 'Joost' }), 'user-bram'));
		link(notebook, 'joost', null);

		await readAgain();
		linking.look();

		expect(now()).toEqual(failed(m.member_maybe_linked_meanwhile({ name: 'Joost' })));
	});

	it('goes on naming the member whom the user has while no read succeeds', async () => {
		const { linking, net, notebook, now, sent } = await openRoster();
		notebook.members.push({
			id: 'san',
			name: 'San',
			user_id: null,
			waits_for: null,
			archived: false
		});
		link(notebook, 'san', sanne.id);
		net.instead = noReadAfter(sent);

		await linking.send('joost', sanne);

		expect(now()).toEqual(failed(m.member_user_taken({ user: 'Sanne Vos', name: 'San' })));
	});

	it('says no more that the user has a member once a read finds that they have none', async () => {
		const { linking, notebook, now, readAgain } = await openRoster();
		notebook.members.push({
			id: 'san',
			name: 'San',
			user_id: null,
			waits_for: null,
			archived: false
		});
		link(notebook, 'san', sanne.id);
		await linking.send('joost', sanne);
		link(notebook, 'san', null);

		await readAgain();
		linking.look();

		expect(now()).toEqual(failed(undefined));
	});

	it('is not sent for someone else who is logged in by then, which is over with the next read', async () => {
		const { linking, notebook, now, readAgain, sent } = await openRoster();
		logInAsJoost(notebook);
		link(notebook, 'joost', null);

		await linking.send('joost', sanne);

		expect(sent).toEqual([]);
		expect(now()).toEqual(failed(m.not_saved_another_user()));
		notebook.user = saltRoad().user;
		await readAgain();
		linking.look();
		expect(now()).toEqual(failed(undefined));
	});
});

describe('a link whose answer is lost', { tags: ['small'] }, () => {
	it('says that it was done once a read finds so', async () => {
		const { linking, net, notebook, now } = await openRoster();
		net.instead = onPatch(() => {
			link(notebook, 'joost', sanne.id);
			return lost();
		});

		await linking.send('joost', sanne);

		expect(now()).toEqual(done());
	});

	it('says that someone else was first once a read finds so', async () => {
		const { linking, net, notebook, now } = await openRoster();
		net.instead = onPatch(() => {
			link(notebook, 'joost', 'user-bram');
			return lost();
		});

		await linking.send('joost', sanne);

		expect(now()).toEqual(failed(m.member_linked_meanwhile({ name: 'Joost' }), 'user-bram'));
	});

	it('puts nobody in the place of the first when it arrives after all, and another was chosen since', async () => {
		const { linking, net, notebook, now } = await openRoster();
		net.instead = onPatch(lost);
		await linking.send('joost', sanne);
		link(notebook, 'joost', sanne.id);
		net.instead = () => undefined;

		await linking.send('joost', meilin);

		expect(now()).toEqual(failed(m.member_linked_meanwhile({ name: 'Joost' }), sanne.id));
	});

	it('says so too when only a later read succeeds, unless the user went on', async () => {
		for (const goesOn of [false, true]) {
			const { linking, net, notebook, now, readAgain } = await openRoster();
			let isCut = false;
			net.instead = ({ method }) => {
				if (method === 'PATCH') {
					link(notebook, 'joost', sanne.id);
					isCut = true;
				}
				return isCut ? lost() : undefined;
			};
			await linking.send('joost', sanne);
			expect(now()).toEqual(failed(m.server_unreachable()));
			if (goesOn) linking.forget();

			net.instead = () => undefined;
			await readAgain();
			linking.look();

			expect(now()).toEqual(goesOn ? failed(undefined, sanne.id) : done());
		}
	});

	it('says nothing more of it once a read finds the campaign archived', async () => {
		const { linking, net, notebook, now, readAgain } = await openRoster();
		net.instead = onPatch(down);
		await linking.send('joost', sanne);
		setArchived(notebook, true);

		await readAgain();
		linking.look();

		expect(now()).toEqual(failed(undefined));
	});

	it('goes on for a member whom someone archived meanwhile', async () => {
		const { linking, notebook, now } = await openRoster();
		archive(notebook, 'joost');

		await linking.send('joost', sanne);

		expect(now()).toEqual(done());
	});
});

/** The roster as Zoë reads it once Joost is linked to Sanne. */
async function openLinked() {
	const roster = await openRoster();
	link(roster.notebook, 'joost', sanne.id);
	await roster.readAgain();
	return roster;
}
const unlinked = (waitsFor: string | null = null) => ({
	linkedTo: null,
	waitsFor,
	said: m.member_unlinked({ name: 'Joost' }),
	whyNot: undefined
});

describe('unlinking the user of a member', { tags: ['small'] }, () => {
	it('sends that alone, with what the user saw, says so and reads again', async () => {
		const { leave, linking, now, page, read, sent, startLeaving } = await openLinked();
		const { position } = page.content.members;

		await linking.unlink('joost', sanne.id);

		expect(sent).toEqual([{ based_on: position, user_id: null }]);
		expect(now()).toEqual(unlinked());
		expect(read).toHaveBeenCalledOnce();
		expect(startLeaving).not.toHaveBeenCalled();
		expect(leave).not.toHaveBeenCalled();
	});

	it('starts from the answer to a link, and a link from its answer, while no read succeeds', async () => {
		const { linking, net, now, sent } = await openRoster();
		net.instead = noReadAfter(sent);

		await linking.send('joost', sanne);
		await linking.unlink('joost', sanne.id);
		expect(now()).toEqual(unlinked());
		await linking.send('joost', meilin);

		expect(now()).toEqual(done(meilin.id, 'meilin'));
		expect(sent).toHaveLength(3);
	});

	it('sends nothing when the member has another user than the one who was seen, or none', async () => {
		const { linking, sent } = await openLinked();

		await linking.unlink('joost', meilin.id);
		await linking.unlink('nobody', sanne.id);

		expect(sent).toEqual([]);
	});

	it('waits for a link that is under way', async () => {
		const { linking, net, sent } = await openRoster();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);
		const first = linking.send('joost', sanne);

		await linking.unlink('zoe', 'user-zoe');

		resolve(undefined);
		await first;
		expect(sent).toHaveLength(1);
	});

	it('leaves whom someone else linked meanwhile, and says so', async () => {
		const { linking, net, notebook, now, sent } = await openLinked();
		link(notebook, 'joost', meilin.id);
		net.instead = noReadAfter(sent);

		await linking.unlink('joost', sanne.id);

		expect(now()).toEqual(failed(m.member_linked_meanwhile({ name: 'Joost' }), meilin.id));
		expect(notebook.members[0]?.user_id).toBe(meilin.id);
	});

	it('says that another may have been linked when the same user is again, and unlinks when asked again', async () => {
		const { linking, notebook, now } = await openLinked();
		link(notebook, 'joost', meilin.id);
		link(notebook, 'joost', sanne.id);

		await linking.unlink('joost', sanne.id);
		expect(now()).toEqual(failed(m.member_maybe_relinked({ name: 'Joost' }), sanne.id));
		await linking.unlink('joost', sanne.id);

		expect(now()).toEqual(unlinked());
	});

	it.each([null, 'noor'])(
		'is done when someone else unlinked them already, and had them wait for %s',
		async (waitsFor) => {
			const { linking, notebook, now } = await openLinked();
			link(notebook, 'joost', null, waitsFor);

			await linking.unlink('joost', sanne.id);

			expect(now()).toEqual(unlinked(waitsFor));
			expect(notebook.members[0]?.waits_for).toBe(waitsFor);
		}
	);

	it('says why it did not arrive, and can be tried again', async () => {
		const { linking, net, now } = await openLinked();
		net.instead = onPatch(lost);

		await linking.unlink('joost', sanne.id);
		expect(now()).toEqual(failed(m.server_unreachable(), sanne.id));
		net.instead = () => undefined;
		await linking.unlink('joost', sanne.id);

		expect(now()).toEqual(unlinked());
	});

	it('says that it was done when only the answer was lost', async () => {
		const { linking, net, notebook, now } = await openLinked();
		net.instead = onPatch(() => {
			link(notebook, 'joost', null);
			return lost();
		});

		await linking.unlink('joost', sanne.id);

		expect(now()).toEqual(unlinked());
	});

	it('says who is linked by then when the answer was lost and someone else was linked', async () => {
		const { linking, net, notebook, now } = await openLinked();
		net.instead = onPatch(() => {
			link(notebook, 'joost', meilin.id);
			return lost();
		});

		await linking.unlink('joost', sanne.id);

		expect(now()).toEqual(failed(m.member_linked_meanwhile({ name: 'Joost' }), meilin.id));
	});
});

/** Noor, who logs in for the first time while a test runs. */
const noor = { id: 'user-noor', name: 'Noor', preferred_username: 'Noor' };
/** What the roster shows of Joost after a change of whom he waits for. */
const saying = (said: string, linkedTo: string | null, waitsFor: string | null) => ({
	linkedTo,
	waitsFor,
	said,
	whyNot: undefined
});
const waiting = (username = 'noor') =>
	saying(m.member_waits({ name: 'Joost', username }), null, username);
/** Puts one more member on the roster, San, who has no user and waits for this username or for none. */
function addSan(notebook: ReturnType<typeof saltRoad>, waits_for: string | null, archived = false) {
	notebook.members.push({ id: 'san', name: 'San', user_id: null, waits_for, archived });
}

describe('having a member wait for a username', { tags: ['small'] }, () => {
	it('sends that alone, as typed but for the spaces around it, says so and reads again', async () => {
		const { linking, now, page, read, sent } = await openRoster();
		const { position } = page.content.members;

		await linking.wait('joost', ' Noor ');

		expect(sent).toEqual([{ based_on: position, waits_for: 'Noor' }]);
		expect(now()).toEqual(waiting('Noor'));
		expect(read).toHaveBeenCalledOnce();
	});

	it.each([true, false])(
		'says that someone was linked at once who logged in meanwhile, whether a read succeeds: %s',
		async (reads) => {
			const { linking, net, notebook, now, sent } = await openRoster();
			logInAs(notebook, noor);
			if (!reads) net.instead = noReadAfter(sent);

			await linking.wait('joost', 'noor');

			const said = m.member_linked_at_once({ name: 'Joost', username: 'noor' });
			expect(now()).toEqual(saying(said, noor.id, null));
		}
	);

	it('unlinks who was linked at once, from its answer on, while no read succeeds', async () => {
		const { linking, net, notebook, now, sent } = await openRoster();
		logInAs(notebook, noor);
		net.instead = noReadAfter(sent);
		await linking.wait('joost', 'noor');

		await linking.unlink('joost', noor.id);

		expect(now()).toEqual(unlinked());
	});

	it('shows who logged in once a read finds them, and says no more that the member waits', async () => {
		const { linking, notebook, now, readAgain } = await openRoster();
		await linking.wait('joost', 'noor');
		logInAs(notebook, noor);

		await readAgain();
		linking.look();

		expect(now()).toEqual(failed(undefined, noor.id));
	});

	it('sends nothing for a blank username, or a member who is linked or waits', async () => {
		const { linking, notebook, readAgain, sent } = await openRoster();
		await linking.wait('joost', '  ');
		await linking.wait('zoe', 'noor');
		link(notebook, 'joost', null, 'mei');
		await readAgain();

		await linking.wait('joost', 'noor');

		expect(sent).toEqual([]);
	});

	it.each<[string, [string | null, string | null], () => string]>([
		['linked someone', ['user-bram', null], () => m.member_linked_by_now({ name: 'Joost' })],
		[
			'had them wait for another username',
			[null, 'mei'],
			() => m.member_waits_meanwhile({ name: 'Joost' })
		]
	])('leaves it when someone else %s meanwhile, and says so', async (_, [user, waits], why) => {
		const { linking, notebook, now } = await openRoster();
		link(notebook, 'joost', user, waits);

		await linking.wait('joost', 'noor');

		expect(now()).toEqual(failed(why(), user, waits));
		expect(notebook.members[0]).toMatchObject({ user_id: user, waits_for: waits });
	});

	it.each([
		['Noor', 'noor'],
		['STRASSE', 'straße']
	])('is done when someone else had them wait for %s, which is %s too', async (theirs, typed) => {
		const { linking, notebook, now } = await openRoster();
		link(notebook, 'joost', null, theirs);

		await linking.wait('joost', typed);

		expect(now()).toEqual(waiting(theirs));
	});

	it.each([
		[false, m.member_username_taken],
		[true, m.member_username_taken_archived]
	])(
		'names who waits for it already, until a read finds that they do not: archived %s',
		async (archived, words) => {
			const { linking, notebook, now, readAgain } = await openRoster();
			addSan(notebook, 'Noor', archived);

			await linking.wait('joost', 'noor');

			expect(now()).toEqual(failed(words({ name: 'San', username: 'Noor' })));
			link(notebook, 'san', null, 'noor');
			await readAgain();
			linking.look();
			expect(now()).toEqual(failed(words({ name: 'San', username: 'noor' })));
			link(notebook, 'san', null);
			await readAgain();
			linking.look();
			expect(now()).toEqual(failed(undefined));
		}
	);

	it('names the member of whoever has the username by then, by that username', async () => {
		const { linking, notebook, now } = await openRoster();
		addSan(notebook, null);
		logInAs(notebook, noor);
		link(notebook, 'san', noor.id);

		await linking.wait('joost', 'noor');

		expect(now()).toEqual(failed(m.member_user_taken({ user: 'noor', name: 'San' })));
	});

	it('says why it did not arrive, and can be tried again', async () => {
		const { linking, net, now } = await openRoster();
		net.instead = onPatch(lost);
		await linking.wait('joost', 'noor');
		expect(now()).toEqual(failed(m.server_unreachable()));
		net.instead = () => undefined;

		await linking.wait('joost', 'noor');

		expect(now()).toEqual(waiting());
	});

	it.each([
		['that the member waits', null, 'noor', waiting()],
		// It can be by this wait, or by someone else.
		[
			'that they are linked',
			noor.id,
			null,
			failed(m.member_linked_by_now({ name: 'Joost' }), noor.id)
		]
	])('says %s once a read finds so after a lost answer', async (_, user, waits, shown) => {
		const { linking, net, notebook, now } = await openRoster();
		net.instead = onPatch(() => {
			link(notebook, 'joost', user, waits);
			return lost();
		});

		await linking.wait('joost', 'noor');

		expect(now()).toEqual(shown);
	});
});

/** The roster as Zoë reads it while Joost waits for noor. */
async function openWaiting() {
	const roster = await openRoster();
	link(roster.notebook, 'joost', null, 'noor');
	await roster.readAgain();
	return roster;
}
const waitsNoMore = () =>
	saying(m.member_waits_no_more({ name: 'Joost', username: 'noor' }), null, null);

describe('taking away the username that a member waits for', { tags: ['small'] }, () => {
	it('sends that alone, with what the user saw, says so and reads again', async () => {
		const { linking, now, page, read, sent } = await openWaiting();
		const { position } = page.content.members;

		await linking.stopWaiting('joost', 'noor');

		expect(sent).toEqual([{ based_on: position, waits_for: null }]);
		expect(now()).toEqual(waitsNoMore());
		expect(read).toHaveBeenCalledOnce();
	});

	it('says that someone is linked who logged in meanwhile, and can unlink them', async () => {
		const { linking, net, notebook, now, sent } = await openWaiting();
		logInAs(notebook, noor);
		net.instead = noReadAfter(sent);

		await linking.stopWaiting('joost', 'noor');
		expect(now()).toEqual(saying(m.member_linked_by_now({ name: 'Joost' }), noor.id, null));
		await linking.unlink('joost', noor.id);

		expect(now()).toEqual(unlinked());
	});

	it('sends nothing for another username than the one who asks saw, or a member who waits for none', async () => {
		const { linking, sent } = await openWaiting();

		await linking.stopWaiting('joost', 'mei');
		await linking.stopWaiting('zoe', 'noor');

		expect(sent).toEqual([]);
	});

	it.each(['mei', 'noor'])(
		'leaves %s, for whom someone else had them wait meanwhile, says so, and takes that away when asked again',
		async (username) => {
			const { linking, notebook, now } = await openWaiting();
			link(notebook, 'joost', null);
			link(notebook, 'joost', null, username);

			await linking.stopWaiting('joost', 'noor');
			const why = m.member_username_changed({ name: 'Joost', username });
			expect(now()).toEqual(failed(why, null, username));
			expect(notebook.members[0]?.waits_for).toBe(username);
			await linking.stopWaiting('joost', username);

			const said = m.member_waits_no_more({ name: 'Joost', username });
			expect(now()).toEqual(saying(said, null, null));
		}
	);

	it('says why it did not arrive, and can be tried again', async () => {
		const { linking, net, now } = await openWaiting();
		net.instead = onPatch(lost);
		await linking.stopWaiting('joost', 'noor');
		expect(now()).toEqual(failed(m.server_unreachable(), null, 'noor'));
		net.instead = () => undefined;

		await linking.stopWaiting('joost', 'noor');

		expect(now()).toEqual(waitsNoMore());
	});

	it.each([
		['that they wait no more', null, waitsNoMore()],
		[
			'that they are linked',
			noor.id,
			saying(m.member_linked_by_now({ name: 'Joost' }), noor.id, null)
		]
	])('says %s once a read finds so after a lost answer', async (_, user, shown) => {
		const { linking, net, notebook, now } = await openWaiting();
		net.instead = onPatch(() => {
			link(notebook, 'joost', user);
			return lost();
		});

		await linking.stopWaiting('joost', 'noor');

		expect(now()).toEqual(shown);
	});
});

describe('unlinking yourself', { tags: ['small'] }, () => {
	it('is noted before the request, and leaves the campaign after it without a word or a read', async () => {
		const { leave, linking, net, read, startLeaving } = await openRoster();
		net.instead = onPatch(() => {
			expect(startLeaving).toHaveBeenCalledOnce();
			expect(leave).not.toHaveBeenCalled();
			return undefined;
		});

		await linking.unlink('zoe', 'user-zoe');

		expect(leave).toHaveBeenCalledOnce();
		expect(read).not.toHaveBeenCalled();
		expect(linking.said('zoe')).toBeUndefined();
	});

	it('goes on as for anyone else when the page lets it, as where an admin stays', async () => {
		const { leave, linking, read } = await openRoster();
		leave.mockImplementation((goOn) => goOn());

		await linking.unlink('zoe', 'user-zoe');

		expect(linking.members.find(({ id }) => id === 'zoe')?.user_id).toBeNull();
		expect(linking.said('zoe')).toBe(m.member_unlinked({ name: 'Zoë' }));
		expect(read).toHaveBeenCalledOnce();
	});

	it('does not leave when it did not arrive, and reads what became of it', async () => {
		const { leave, linking, net, read } = await openRoster();
		net.instead = onPatch(lost);

		await linking.unlink('zoe', 'user-zoe');

		expect(leave).not.toHaveBeenCalled();
		expect(read).toHaveBeenCalledOnce();
		expect(linking.whyNot('zoe')).toBe(m.server_unreachable());
	});
});
