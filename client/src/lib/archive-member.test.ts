// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving a member and bringing one back, without the screen, against a server that refuses as
// the real one does. The buttons, and where focus goes:
// src/routes/[[campaign]]/roster/archiving-member.svelte.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	archive,
	logInAsJoost,
	rename,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { noSuchMember, notLoggedIn } from '../../tests/support/problems.ts';
import { rosterPage } from '../../tests/support/roster-sheet.ts';
import { ArchiveMember, type ArchiveMemberPage } from './archive-member.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

/** The Salt Road's roster as Zoë read it, with `others` on it; from then on `instead` comes before the server. Joost is archived when `isArchived`. */
async function openRoster(isArchived = false, others: Notebook['members'] = []) {
	const notebook = saltRoad();
	notebook.members.push(...others);
	if (isArchived) archive(notebook, 'joost');
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: unknown[] = [];
	const { api, lastDone, page, readAgain } = await rosterPage(
		async (request) => {
			if (request.method === 'PATCH') sent.push(await request.clone().json());
			return (await net.instead(request)) ?? server(request);
		},
		() => sessionStorage
	);
	const follow = vi.fn<(member: string) => void>();
	const startLeaving = vi.fn<() => void>();
	const leave = vi.fn<ArchiveMemberPage['leave']>(() => Promise.resolve());
	const archiving = new ArchiveMember(api, lastDone, {
		get content() {
			return page.content;
		},
		read: readAgain,
		follow,
		startLeaving,
		leave
	});
	/** Archives Joost, or brings him back, as he shows now. */
	const send = async (archived: boolean) => {
		const joost = archiving.members.find(({ id }) => id === 'joost');
		if (!joost) throw new Error('Joost is not on the roster');
		await archiving.send(joost, archived);
	};
	/** What the roster shows of Joost and says, and whom it followed. */
	const now = () => ({
		isArchived: archiving.members.find(({ id }) => id === 'joost')?.archived,
		whyNot: archiving.whyNot('joost'),
		says: lastDone.ofMember,
		followed: follow.mock.calls.flat()
	});
	/** Archives the user's own member, and gives what the page was asked for it: to take note, and to leave. */
	const archiveOwn = async () => {
		const zoe = archiving.members.find(({ id }) => id === 'zoe');
		if (!zoe) throw new Error('Zoë is not on the roster');
		await archiving.send(zoe, true);
		return { startLeaving, leave };
	};
	return {
		archiveOwn,
		archiving,
		lastDone,
		leave,
		net,
		notebook,
		now,
		page,
		readAgain,
		send,
		sent
	};
}

const done = (isArchived: boolean, name = 'Joost') => ({
	isArchived,
	whyNot: undefined,
	says: isArchived ? m.member_archived({ name }) : m.member_in_use({ name }),
	followed: ['joost']
});
const failed = (isArchived: boolean, whyNot: string | undefined) => ({
	isArchived,
	whyNot,
	says: undefined,
	followed: []
});
const lost = () => Promise.reject(new TypeError('connection lost'));
const down = () => new Response(null, { status: 503 });
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;

afterEach(() => {
	sessionStorage.clear();
});

describe('archiving a member and bringing one back', { tags: ['small'] }, () => {
	it.each([true, false])(
		'sends that alone, with what the user saw, and says so: archived %s',
		async (archived) => {
			const { now, page, send, sent } = await openRoster(!archived);
			const { position } = page.content.members;

			await send(archived);

			expect(sent).toEqual([{ based_on: position, archived }]);
			expect(now()).toEqual(done(archived));
		}
	);

	it("says the name that the server has by then, and minds no one's correction of it", async () => {
		const { notebook, now, send } = await openRoster();
		rename(notebook, 'joost', 'Joost van D.');

		await send(true);

		expect(now()).toEqual(done(true, 'Joost van D.'));
	});

	it('is the same when someone else did it already', async () => {
		const { notebook, now, send } = await openRoster();
		archive(notebook, 'joost');

		await send(true);

		expect(now()).toEqual(done(true));
	});

	it('sends one request at a time, and says for whom', async () => {
		const { archiving, net, now, page, send, sent } = await openRoster();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);
		const [, zoe] = page.content.members.data;
		if (!zoe) throw new Error('Zoë is not on the roster');

		const tries = [send(true), archiving.send(zoe, true)];

		expect(archiving.saving).toBe('joost');
		resolve(undefined);
		await Promise.all(tries);
		expect(archiving.saving).toBeUndefined();
		expect(sent).toHaveLength(1);
		expect(now()).toEqual(done(true));
	});

	it('shows it also when no read succeeds after it, and it can be undone at once', async () => {
		const { net, notebook, now, send, sent } = await openRoster();
		net.instead = ({ method, url }) =>
			sent.length > 0 && method === 'GET' && url.endsWith('/campaigns') ? down() : undefined;

		await send(true);
		expect(now()).toEqual(done(true));

		await send(false);
		expect(now()).toMatchObject({ isArchived: false, says: m.member_in_use({ name: 'Joost' }) });
		expect(notebook.members[0]?.archived).toBe(false);
	});

	it('goes on showing it once another member is archived too, while no read succeeds', async () => {
		const mei = { id: 'mei', name: 'Mei', user_id: null, waits_for: null, archived: false };
		const { archiving, net, now, page, send, sent } = await openRoster(false, [mei]);
		const { position } = page.content.members;
		net.instead = ({ method, url }) =>
			sent.length > 0 && method === 'GET' && url.endsWith('/campaigns') ? down() : undefined;
		await send(true);

		await archiving.send(mei, true);

		expect(archiving.members.map(({ archived }) => archived)).toEqual([true, false, true]);
		expect(now().isArchived).toBe(true);
		expect(sent[1]).toEqual({ based_on: position, archived: true });
	});

	it('shows what a later read finds', async () => {
		const { notebook, now, readAgain, send } = await openRoster();
		await send(true);
		archive(notebook, 'joost', false);

		await readAgain();

		expect(now().isArchived).toBe(false);
	});

	it.each([
		[true, m.member_in_use_meanwhile],
		[false, m.member_archived_meanwhile]
	])(
		'says that someone else did the opposite meanwhile, and does it when it is chosen again: archived %s',
		async (archived, words) => {
			const { net, notebook, now, send, sent } = await openRoster(!archived);
			archive(notebook, 'joost', archived);
			archive(notebook, 'joost', !archived);
			// Also while it cannot be read again: the refusal says what is true.
			net.instead = ({ method, url }) =>
				sent.length > 0 && method === 'GET' && url.endsWith('/campaigns') ? down() : undefined;

			await send(archived);
			expect(now()).toEqual(failed(!archived, words({ name: 'Joost' })));

			await send(archived);
			expect(now()).toEqual(done(archived));
		}
	);

	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(down), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended],
		['a member who is not there', onPatch(noSuchMember), m.not_saved_no_member]
	])('says why after %s, and can be tried again', async (_, instead, why) => {
		const { net, now, send } = await openRoster();
		net.instead = instead;

		await send(true);

		expect(now()).toEqual(failed(false, why()));
		net.instead = () => undefined;
		await send(true);
		expect(now()).toEqual(done(true));
	});

	it('says that it was done once a read finds so after a lost answer', async () => {
		const { net, notebook, now, send } = await openRoster();
		net.instead = onPatch(() => {
			archive(notebook, 'joost');
			return lost();
		});

		await send(true);

		expect(now()).toEqual(done(true));
	});

	it('says so too when only a later read succeeds, unless the user went on', async () => {
		for (const goesOn of [false, true]) {
			const { archiving, net, notebook, now, readAgain, send } = await openRoster();
			let isCut = false;
			net.instead = ({ method }) => {
				if (method === 'PATCH') {
					archive(notebook, 'joost');
					isCut = true;
				}
				return isCut ? lost() : undefined;
			};
			await send(true);
			expect(now()).toEqual(failed(false, m.server_unreachable()));
			if (goesOn) archiving.forget();

			net.instead = () => undefined;
			await readAgain();
			archiving.look();

			expect(now()).toEqual(goesOn ? failed(true, undefined) : done(true));
		}
	});

	it('is not sent for someone else who is logged in by then, which is over with the next read', async () => {
		const { archiving, notebook, now, readAgain, send, sent } = await openRoster();
		logInAsJoost(notebook);

		await send(true);

		expect(sent).toEqual([]);
		expect(now()).toEqual(failed(false, m.not_saved_another_user()));
		await readAgain();
		archiving.look();
		expect(now().whyNot).toBeUndefined();
	});

	it('says nothing more of it once a read finds the campaign archived', async () => {
		const { archiving, net, notebook, now, readAgain, send } = await openRoster();
		net.instead = onPatch(down);
		await send(true);
		setArchived(notebook, true);

		await readAgain();
		archiving.look();

		expect(now()).toEqual(failed(false, undefined));
	});

	it('says why of that member alone, and no more what was done before', async () => {
		const { archiving, lastDone, net, now, send } = await openRoster();
		lastDone.sayMemberAdded('Noor');
		net.instead = onPatch(down);

		await send(true);

		expect(now().says).toBeUndefined();
		expect(archiving.whyNot('zoe')).toBeUndefined();
	});
});

describe("archiving the user's own member", { tags: ['small'] }, () => {
	it('leaves the campaign, and says and reads nothing on the roster', async () => {
		const { archiveOwn, archiving, now, net, sent } = await openRoster();
		const reads: string[] = [];
		net.instead = ({ method, url }) => {
			if (method === 'GET' && !url.endsWith('/me')) reads.push(url);
			return undefined;
		};

		const { startLeaving, leave } = await archiveOwn();

		expect(sent).toEqual([expect.objectContaining({ archived: true })]);
		expect(startLeaving).toHaveBeenCalledOnce();
		expect(leave).toHaveBeenCalledOnce();
		expect(now()).toMatchObject({ says: undefined, followed: [] });
		expect(archiving.saving).toBeUndefined();
		expect(reads).toEqual([]);
	});

	it('has the page take note before the request, and stay when that did not arrive', async () => {
		const { archiveOwn, archiving, net } = await openRoster();
		net.instead = onPatch(lost);

		const { startLeaving, leave } = await archiveOwn();

		expect(startLeaving).toHaveBeenCalledOnce();
		expect(leave).not.toHaveBeenCalled();
		expect(archiving.whyNot('zoe')).toBe(m.server_unreachable());
	});

	it('goes on as for anyone else when the page lets it, as where an admin stays', async () => {
		const { archiveOwn, archiving, leave, net, now } = await openRoster();
		const reads: string[] = [];
		net.instead = ({ method, url }) => {
			if (method === 'GET' && url.endsWith('/campaigns')) reads.push(url);
			return undefined;
		};
		leave.mockImplementation((goOn) => goOn());

		await archiveOwn();

		expect(archiving.members.find(({ id }) => id === 'zoe')?.archived).toBe(true);
		expect(now()).toMatchObject({ says: m.member_archived({ name: 'Zoë' }), followed: ['zoe'] });
		expect(reads).toHaveLength(1);
	});
});
