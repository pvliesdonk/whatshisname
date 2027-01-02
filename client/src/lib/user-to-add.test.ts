// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Who is chosen for a member to add, or which username they are to wait for, without a screen: what
// the line says of it, when the picker is open, and how a user whom the browser kept is known again,
// and a username seen. What is sent is in new-member.test.ts,
// and the sheet on the roster in
// src/routes/[[campaign]]/roster/adding-member-with-user.svelte.test.ts and
// adding-member-who-waits.svelte.test.ts there.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEILIN, SANNE } from '../../tests/support/adding-members.ts';
import { link, saltRoad, serving, type Notebook } from '../../tests/support/campaign.ts';
import { adminsNotebook } from '../../tests/support/making-campaigns.ts';
import { createApi } from './api/client.ts';
import { UnsavedCampaign } from './new-campaign.svelte.ts';
import { UnsavedMember, type ChosenUser } from './new-member.svelte.ts';
import { m } from './paraglide/messages.js';
import { UserToAdd } from './user-to-add.svelte.ts';

/** Someone else's names for Sanne's id, as whoever can write in the browser's storage could have it. */
const FORGED = { id: SANNE.id, name: 'Joost Hartman', preferred_username: 'joost.hartman' };

/** The open sheet on the Salt Road's roster, with `Noor` typed and this user kept by the browser, and what it asked of the server. */
function sheetWith(user?: ChosenUser, notebook: Notebook = saltRoad(), server = serving(notebook)) {
	const asked: string[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: (request) => {
			const { pathname, search } = new URL(request.url);
			asked.push(`${pathname.split('/').at(-1) ?? ''}${search}`);
			return server(request);
		}
	});
	const typed = new UnsavedMember(undefined, { name: 'Noor', user, requestId: 'a-request' });
	const sheet = {
		content: { campaign: { id: 'salt-road', name: 'The Salt Road', archived: false } },
		typed
	};
	const adding = new UserToAdd(api, sheet);
	adding.enter();
	const setArchived = (archived: boolean) => {
		sheet.content = { campaign: { ...sheet.content.campaign, archived } };
		adding.look();
	};
	return { adding, api, asked, setArchived, typed };
}

/** A server that loses the answer to what matches for as long as `failing` holds. */
function failingFor(matches: (url: string) => boolean) {
	const net = { failing: true };
	const server = (request: Request) =>
		net.failing && matches(request.url)
			? Promise.reject(new TypeError('connection lost'))
			: serving(saltRoad())(request);
	return { net, server };
}

describe('the user of a member to add', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('is nobody at first, for which nothing is asked and nothing waits', () => {
		const { adding, asked } = sheetWith();

		expect(adding.line).toMatchObject({
			heading: m.member_no_user(),
			about: m.member_no_user_about(),
			said: undefined,
			whyNot: undefined,
			canChoose: true,
			canChooseNobody: false,
			canUnlink: false
		});
		expect(adding.isReady).toBe(true);
		expect(asked).toEqual([]);
	});

	it('is who is chosen in the picker, which then closes, and is not linked yet', () => {
		const { adding, typed } = sheetWith();
		adding.ask();
		expect(adding.picking?.name).toBe('Noor');

		adding.choose(SANNE);

		expect(adding.picking).toBeUndefined();
		expect(typed.user?.id).toBe(SANNE.id);
		expect(adding.line).toMatchObject({
			heading: 'Sanne Vos',
			about: 'sanne',
			said: m.member_user_on_add({ user: 'Sanne Vos' }),
			canChoose: true,
			canChooseNobody: true,
			canUnlink: false
		});
		expect(adding.isReady).toBe(true);
	});

	it('is nobody again once that is chosen', () => {
		const { adding, typed } = sheetWith();
		adding.choose(SANNE);

		adding.chooseNobody();

		expect(typed.user).toBeUndefined();
		expect(adding.line?.heading).toBe(m.member_no_user());
	});

	it('is never one who has a member in the campaign', () => {
		const { adding, typed } = sheetWith();
		const [joost] = saltRoad().members;

		adding.choose({ ...SANNE, member: joost ?? null });

		expect(typed.user).toBeUndefined();
	});

	it('cannot change while the member is being saved', async () => {
		const { adding, api, typed } = sheetWith();
		adding.choose(SANNE);
		adding.ask();
		const saved = typed.save(api, 'salt-road');

		expect(adding.picking).toBeUndefined();
		expect(adding.line?.waits).toBe(true);
		adding.chooseNobody();
		adding.choose(MEILIN);

		expect(typed.user?.id).toBe(SANNE.id);
		expect((await saved)?.data.user_id).toBe(SANNE.id);
	});

	it('goes by the names of the server alone, which can be seen a while before the member can be added', async () => {
		const { adding, typed } = sheetWith(FORGED);
		expect(adding.unknown).toBe(SANNE.id);
		expect(adding.isReady).toBe(false);
		expect(adding.line).toMatchObject({
			heading: m.member_user_unknown(),
			about: m.users_reading(),
			said: m.member_user_unknown_about(),
			canChoose: true,
			canChooseNobody: true
		});

		await adding.recognise();

		expect(adding.line).toMatchObject({ heading: 'Sanne Vos', about: 'sanne' });
		expect(adding.unknown).toBeUndefined();
		expect(typed.isReady).toBe(true);
		expect(adding.isReady).toBe(false);
		vi.advanceTimersByTime(499);
		expect(adding.isReady).toBe(false);
		vi.advanceTimersByTime(1);
		expect(adding.isReady).toBe(true);
	});

	it('is asked for by the username that was kept when the list does not have them', async () => {
		const { adding, asked } = sheetWith(MEILIN);

		await adding.recognise();

		expect(asked).toEqual(['users', 'users?preferred_username=meilin']);
		expect(adding.line?.heading).toBe('Mei-Lin');
	});

	it.each<[string, ChosenUser, number]>([
		['has nobody of that username', { ...SANNE, id: 'user-gone', preferred_username: 'gone' }, 2],
		['has someone else of that username', { ...MEILIN, id: 'user-gone' }, 2],
		['cannot be asked for a username', { ...SANNE, id: 'user-gone', preferred_username: null }, 1]
	])('is nobody any more, and says so, when the server %s', async (_, user, times) => {
		const { adding, asked, typed } = sheetWith(user);

		await adding.recognise();

		expect(asked).toHaveLength(times);
		expect(typed.user).toBeUndefined();
		expect(adding.line).toMatchObject({
			heading: m.member_no_user(),
			whyNot: m.member_user_lost({ user: user.name ?? '' }),
			canTryAgain: false
		});
		expect(adding.isReady).toBe(true);
		adding.ask();
		expect(adding.line?.whyNot).toBeUndefined();
	});

	it.each([
		['the list', (url: string) => url.endsWith('/users')],
		['who has the username', (url: string) => url.includes('?preferred_username=')]
	])(
		'stays chosen while %s cannot be read, says why, and is known by a next try',
		async (_, of) => {
			const { net, server } = failingFor(of);
			const { adding, typed } = sheetWith(MEILIN, saltRoad(), server);

			await adding.recognise();

			expect(typed.user?.id).toBe(MEILIN.id);
			expect(adding.isReady).toBe(false);
			expect(adding.line).toMatchObject({
				heading: m.member_user_unknown(),
				about: undefined,
				said: m.member_user_unknown_about(),
				whyNot: m.server_unreachable(),
				canTryAgain: true
			});
			net.failing = false;
			await adding.recognise();
			expect(adding.line).toMatchObject({
				heading: 'Mei-Lin',
				whyNot: undefined,
				canTryAgain: false
			});
		}
	);

	it('is known too by the list that the picker read', async () => {
		const { net, server } = failingFor((url) => url.endsWith('/users'));
		const { adding } = sheetWith(FORGED, saltRoad(), server);
		await adding.recognise();
		net.failing = false;

		adding.ask();
		await vi.waitFor(() => {
			expect(adding.unknown).toBeUndefined();
		});
		adding.close();

		expect(adding.line).toMatchObject({ heading: 'Sanne Vos', whyNot: undefined });
		expect(adding.isReady).toBe(false);
	});

	it('leaves a choice that was made before the server answered', async () => {
		const { adding, typed } = sheetWith({ ...SANNE, id: 'user-gone' });
		const known = adding.recognise();

		adding.choose(MEILIN);
		await known;

		expect(typed.user?.id).toBe(MEILIN.id);
		expect(adding.line?.whyNot).toBeUndefined();
	});

	it('leaves whom another tab chose before the server answered, and asks for that one', async () => {
		const { adding, typed } = sheetWith({ ...SANNE, id: 'user-gone' });
		const known = adding.recognise();

		typed.take({ name: 'Noor', user: MEILIN, requestId: 'a-request' });
		await known;

		expect(adding.unknown).toBe(MEILIN.id);
		await adding.recognise();
		expect(adding.line?.heading).toBe('Mei-Lin');
	});

	it('is no longer the one who was not found once another tab chose someone', async () => {
		const { adding, typed } = sheetWith({ ...SANNE, id: 'user-gone' });
		await adding.recognise();
		expect(adding.line?.whyNot).toBe(m.member_user_lost({ user: 'Sanne Vos' }));

		typed.take({ name: 'Noor', user: MEILIN, requestId: 'a-request' });
		await adding.recognise();
		typed.user = undefined;

		expect(adding.line?.whyNot).toBeUndefined();
	});

	it('leaves what is kept alone once the sheet has closed', async () => {
		const { adding, typed } = sheetWith({ ...SANNE, id: 'user-gone' });
		const known = adding.recognise();

		adding.leave();
		await known;

		expect(typed.user?.id).toBe('user-gone');
	});

	it('cannot be chosen or looked for in an archived campaign, and can once it is back', async () => {
		const { adding, asked, setArchived, typed } = sheetWith(SANNE);
		adding.ask();
		setArchived(true);
		asked.length = 0;

		expect(adding.picking).toBeUndefined();
		expect(adding.line).toMatchObject({
			heading: m.member_user_unknown(),
			about: undefined,
			said: undefined,
			canChoose: false,
			canChooseNobody: false
		});
		adding.ask();
		adding.chooseNobody();
		adding.choose(MEILIN);
		await adding.recognise();
		expect(asked).toEqual([]);
		expect(typed.user?.id).toBe(SANNE.id);

		setArchived(false);
		expect(adding.picking).toBeUndefined();
		expect(adding.unknown).toBe(SANNE.id);
	});

	it('is known by name also when an earlier try added a member with them', async () => {
		const notebook = saltRoad();
		link(notebook, 'joost', SANNE.id);
		const { adding } = sheetWith(FORGED, notebook);

		await adding.recognise();

		expect(adding.line?.heading).toBe('Sanne Vos');
	});
});

describe('the username that a member to add is to wait for', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	/** The sheet with a username that the browser kept. */
	function keptUsername() {
		const page = sheetWith();
		page.typed.take({ name: 'Noor', waitsFor: 'Noor.B', requestId: 'a-request' });
		return page;
	}

	it('is what stood on the button, in the place of a user, and closes the picker', () => {
		const { adding, asked, typed } = sheetWith();
		adding.choose(SANNE);
		adding.ask();
		asked.length = 0;

		adding.wait('Noor.B');

		expect(adding.picking).toBeUndefined();
		expect([typed.user, typed.waitsFor]).toEqual([undefined, 'Noor.B']);
		expect(adding.line).toMatchObject({
			heading: 'Noor.B',
			about: undefined,
			said: m.member_waits_on_add({ username: 'Noor.B' }),
			canChoose: true,
			canChooseNobody: true,
			canUnlink: false
		});
		expect(adding.line?.removable).toBeUndefined();
		expect(typed.isReady && adding.isReady).toBe(true);
		expect(adding.unseen).toBeUndefined();
		expect(asked).toEqual([]);
	});

	it.each([
		['nobody', undefined],
		['a user', SANNE]
	])('goes once %s is chosen', (_, user) => {
		const { adding, typed } = sheetWith();
		adding.wait('noor');

		if (user) adding.choose(user);
		else adding.chooseNobody();

		expect([typed.user?.id, typed.waitsFor]).toEqual([user?.id, undefined]);
	});

	it('cannot be chosen in an archived campaign, where one that was stays without a button', () => {
		const { adding, setArchived, typed } = sheetWith();
		adding.wait('noor');
		setArchived(true);

		adding.wait('nour');
		adding.chooseNobody();

		expect(typed.waitsFor).toBe('noor');
		expect(adding.line).toMatchObject({
			heading: 'noor',
			canChoose: false,
			canChooseNobody: false
		});
	});

	it('is seen once it has stood in the sheet for half a second, when the browser kept it', () => {
		const { adding, typed } = keptUsername();
		expect(adding.line?.heading).toBe('Noor.B');
		expect(adding.unseen).toBe('Noor.B');

		adding.show();

		vi.advanceTimersByTime(499);
		expect(typed.isReady).toBe(false);
		vi.advanceTimersByTime(1);
		expect(typed.isReady).toBe(true);
		expect(adding.unseen).toBeUndefined();
	});

	it('is not seen when the page stops showing it before that', () => {
		const { adding, typed } = keptUsername();
		const stop = adding.show();
		vi.advanceTimersByTime(499);

		stop();
		vi.advanceTimersByTime(500);

		expect(typed.isReady).toBe(false);
	});

	it('is not seen in the place of another that stood there', () => {
		const { adding, typed } = keptUsername();
		adding.show();

		typed.take({ name: 'Noor', waitsFor: 'n00r.b', requestId: 'a-request' });
		vi.advanceTimersByTime(500);

		expect(typed.isReady).toBe(false);
		expect(adding.unseen).toBe('n00r.b');
	});

	it('is not to be seen under the picker, nor in an archived campaign', () => {
		const { adding, setArchived } = keptUsername();
		adding.ask();
		expect(adding.unseen).toBeUndefined();

		adding.close();
		expect(adding.unseen).toBe('Noor.B');
		setArchived(true);

		expect(adding.unseen).toBeUndefined();
	});

	it('is all that the line speaks of once another tab chose it after a user was not found', async () => {
		const { adding, typed } = sheetWith({ ...SANNE, id: 'user-gone' });
		await adding.recognise();
		expect(adding.line?.whyNot).toBeDefined();

		typed.take({ name: 'Noor', waitsFor: 'noor', requestId: 'a-request' });

		expect(adding.line).toMatchObject({ heading: 'noor', whyNot: undefined });
	});
});

describe('the user of the first member of a campaign to make', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	/** The open sheet of a campaign to make, with this user kept by the browser for its first member, and what it asked of the server. */
	function sheetToMake(user?: ChosenUser, notebook = adminsNotebook()) {
		const asked: string[] = [];
		const server = serving(notebook);
		const api = createApi({
			baseUrl: 'http://api.test',
			fetch: (request) => {
				asked.push(request.url.replace('http://api.test', ''));
				return server(request);
			}
		});
		const campaign = new UnsavedCampaign(undefined, {
			name: 'Lanterns of Vey',
			firstMember: { name: 'Noor', user },
			requestId: 'a-request'
		});
		const adding = new UserToAdd(api, { content: undefined, typed: campaign.firstMember });
		adding.enter();
		return { adding, asked, campaign };
	}

	it('is chosen from every user, also one who has a member in a campaign', async () => {
		const { adding, asked, campaign } = sheetToMake();
		expect(adding.line).toMatchObject({
			heading: m.member_no_user(),
			about: m.first_member_no_user_about(),
			canChoose: true,
			canChange: false
		});

		adding.ask();
		await vi.advanceTimersByTimeAsync(0);
		const zoe = adding.picking?.users.found.find(({ name }) => name === 'Zoë');
		if (zoe) adding.choose(zoe);

		expect(asked).toEqual(['/api/admin/users']);
		expect(adding.picking).toBeUndefined();
		expect(adding.line).toMatchObject({
			heading: 'Zoë',
			said: m.first_member_user_on_make({ user: 'Zoë' }),
			canChoose: true,
			canChange: true
		});
		expect(adding.line?.canChooseNobody).toBeFalsy();
		expect([campaign.firstMember.user?.id, campaign.isReady]).toEqual(['user-zoe', true]);
	});

	it('can be a username to wait for in their place', () => {
		const { adding, campaign } = sheetToMake();

		adding.wait('noor');

		expect(adding.line).toMatchObject({
			heading: 'noor',
			said: m.first_member_waits_on_make({ username: 'noor' }),
			canChange: true
		});
		expect(adding.line?.canChooseNobody).toBeFalsy();
		expect([campaign.firstMember.waitsFor, campaign.isReady]).toEqual(['noor', true]);
	});

	it('is sent, when only the browser kept them, once the list of every user has them, by its names', async () => {
		const { adding, asked, campaign } = sheetToMake(FORGED);
		expect(adding.unknown).toBe(SANNE.id);
		expect(adding.line?.said).toBe(m.first_member_user_unknown_about());
		expect(campaign.isReady).toBe(false);

		await adding.recognise();

		expect(asked).toEqual(['/api/admin/users']);
		expect(adding.line?.heading).toBe('Sanne Vos');
		expect(campaign.isReady).toBe(true);
	});

	it('is nobody any more when the list of every user does not have them, without a question for their username', async () => {
		const { adding, asked, campaign } = sheetToMake({ ...MEILIN, id: 'user-gone' });

		await adding.recognise();

		expect(asked).toEqual(['/api/admin/users']);
		expect(campaign.firstMember.user).toBeUndefined();
		expect(adding.line?.whyNot).toBe(m.first_member_user_lost({ user: 'Mei-Lin' }));
	});

	it('stays unknown when the user of the page is no admin, which the line says and the screen can ask', async () => {
		const { adding, campaign } = sheetToMake(SANNE, saltRoad());
		expect(adding.isNoAdmin).toBe(false);

		await adding.recognise();

		expect(adding.line).toMatchObject({ whyNot: m.only_an_admin(), canTryAgain: true });
		expect(adding.isNoAdmin).toBe(true);
		expect(campaign.isReady).toBe(false);
	});

	it('cannot be looked for by someone who is no admin, which the screen can ask', async () => {
		const { adding } = sheetToMake(undefined, saltRoad());

		adding.ask();
		await vi.advanceTimersByTimeAsync(0);

		expect(adding.picking?.users.failure?.reason).toBe('not-an-admin');
		expect(adding.isNoAdmin).toBe(true);
	});
});
