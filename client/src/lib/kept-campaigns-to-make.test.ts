// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What is kept of the campaign that an admin is making. What holds for every kept text is in
// kept-texts.test.ts, and what a save does in new-campaign.test.ts; here is what goes on over the
// end of a page, and beside another tab.

import { afterEach, describe, expect, it } from 'vitest';
import { MEILIN, SANNE } from '../../tests/support/adding-members.ts';
import { logInAsJoost, losingFirstAnswer, serving } from '../../tests/support/campaign.ts';
import { adminsNotebook, askingToMake, madeIn } from '../../tests/support/making-campaigns.ts';
import { FakeWindow, full, refused } from '../../tests/support/storage.ts';
import { KeptCampaignsToMake } from './kept-texts.svelte.ts';
import type { UnsavedCampaign } from './new-campaign.svelte.ts';

const KEY = 'whatshisname.campaign.user-zoe.new';
const REQUEST = '3f0c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e';

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (from: () => Storage = () => sessionStorage) => new KeptCampaignsToMake(from);
/** The campaign that Zoë types in a page. */
const campaignOf = (page: KeptCampaignsToMake) => page.ofUser('user-zoe');
/** Types Low Tide in a page, with Sanne as its first member and their user, and gives it. */
function typeIn(page: KeptCampaignsToMake): UnsavedCampaign {
	const campaign = campaignOf(page);
	campaign.name = 'Low Tide';
	campaign.firstMember.name = 'Sanne';
	campaign.firstMember.user = SANNE;
	return campaign;
}
const kept = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Record<string, unknown>;
/** Keeps what is there already with something else in it, as a tab does that read it before. */
const keepWith = (part: object, before = kept()) => {
	sessionStorage.setItem(KEY, JSON.stringify({ ...before, ...part }));
};

afterEach(() => {
	sessionStorage.clear();
});

describe('KeptCampaignsToMake', { tags: ['small'] }, () => {
	it('gives a page loaded later all that was typed and chosen, and nobody else', () => {
		expect(typeIn(loaded()).kept).toBe(true);

		const page = loaded();

		const { name, firstMember } = campaignOf(page);
		expect([name, firstMember.name, firstMember.user?.id]).toEqual([
			'Low Tide',
			'Sanne',
			'user-sanne'
		]);
		expect(page.ofUser('user-joost').isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it.each([
		["the campaign's name", (to: UnsavedCampaign) => (to.name = 'Low Tide')],
		["the first member's name", (to: UnsavedCampaign) => (to.firstMember.name = 'Sanne')],
		['the user', (to: UnsavedCampaign) => (to.firstMember.user = SANNE)],
		[
			'the username',
			(to: UnsavedCampaign) => {
				to.firstMember.waitFor('sannevos');
			}
		]
	])('keeps %s alone', (_, type) => {
		const before = campaignOf(loaded());
		type(before);

		const later = campaignOf(loaded());

		expect(later.isBlank).toBe(false);
		expect([later.name, later.firstMember.name]).toEqual([before.name, before.firstMember.name]);
		expect(later.firstMember.user?.id).toBe(before.firstMember.user?.id);
		expect(later.firstMember.waitsFor).toBe(before.firstMember.waitsFor);
	});

	it('gives the same campaign to a sheet that is opened again in the page', () => {
		const page = loaded();

		expect(typeIn(page)).toBe(campaignOf(page));
	});

	it('makes the campaign once when the page was loaded again before the answer', async () => {
		const notebook = adminsNotebook();
		const { api, sent } = askingToMake(losingFirstAnswer(notebook));
		await typeIn(loaded()).save(api);

		const campaign = campaignOf(loaded());
		expect([campaign.tried, campaign.retries, campaign.mayHaveArrived]).toEqual([true, true, true]);
		campaign.firstMember.recognise([MEILIN, SANNE]);
		expect((await campaign.save(api))?.data.name).toBe('Low Tide');

		expect(sent[1]).toEqual(sent[0]);
		expect(madeIn(notebook)).toHaveLength(1);
		expect(sessionStorage).toHaveLength(0);
	});

	it('keeps the request before it goes', async () => {
		const server = serving(adminsNotebook());
		let atSending: unknown;
		const { api } = askingToMake((request) => {
			if (request.method === 'POST') atSending = kept();
			return server(request);
		});

		await typeIn(loaded()).save(api);

		expect(atSending).toMatchObject({ name: 'Low Tide', tried: true, sent: true });
	});

	it('still knows in a later page that an earlier try made one, whose name was not given', async () => {
		const notebook = adminsNotebook();
		const { api } = askingToMake(losingFirstAnswer(notebook));
		const campaign = typeIn(loaded());
		await campaign.save(api);
		campaign.name = 'High Tide';
		await campaign.save(api);

		const later = campaignOf(loaded());

		expect(later.arrived).toBeNull();
		expect([later.name, later.mayHaveArrived, later.retries]).toEqual(['High Tide', true, false]);
	});

	it('leaves a later page the names alone once the user was refused, as something never tried', async () => {
		const notebook = adminsNotebook();
		notebook.usersToLink = [];
		await typeIn(loaded()).save(askingToMake(serving(notebook)).api);

		const later = campaignOf(loaded());

		expect([later.name, later.firstMember.name, later.firstMember.user, later.retries]).toEqual([
			'Low Tide',
			'Sanne',
			undefined,
			false
		]);
	});

	it('sends nothing as someone else, keeps it for who typed it, and says so until they are back', async () => {
		const notebook = adminsNotebook();
		logInAsJoost(notebook);
		notebook.user.is_admin = true;
		const { api, sent } = askingToMake(serving(notebook));
		const page = loaded();
		const campaign = typeIn(page);

		await campaign.save(api);

		expect(sent).toEqual([]);
		expect([campaign.problem?.reason, campaign.retries]).toEqual(['another-user', false]);
		expect(kept()).toMatchObject({ name: 'Low Tide' });
		page.refresh('user-zoe');
		expect(campaign.problem).toBeUndefined();
	});

	it('leaves nothing once it is thrown away or emptied', () => {
		const page = loaded();
		typeIn(page).discard();
		expect(sessionStorage).toHaveLength(0);
		expect(campaignOf(page).isBlank).toBe(true);

		const campaign = typeIn(page);
		campaign.name = ' ';
		campaign.firstMember.name = '';
		campaign.firstMember.user = undefined;

		expect(sessionStorage).toHaveLength(0);
	});

	it.each([
		['refuses', refused],
		['has no room', () => full(sessionStorage)]
	])('lasts as long as the page in a browser that %s, and says so', async (_, from) => {
		const notebook = adminsNotebook();
		const page = loaded(from);
		const campaign = typeIn(page);

		expect(campaign.kept).toBe(false);
		expect(campaignOf(page)).toBe(campaign);
		await campaign.save(askingToMake(serving(notebook)).api);
		expect(madeIn(notebook)).toHaveLength(1);
	});

	describe('whoever can write in the browser', () => {
		it('has no user sent whose names are only what it keeps, which the server then gives', async () => {
			const notebook = adminsNotebook();
			const { api, sent } = askingToMake(serving(notebook));
			typeIn(loaded());
			const user = { id: 'user-meilin', name: 'Sanne Vos', preferred_username: 'sanne' };
			keepWith({ firstMember: { name: 'Sanne', user } });
			const campaign = campaignOf(loaded());

			campaign.firstMember.recognise([SANNE]);
			expect([campaign.firstMember.isUserKnown, campaign.isReady]).toEqual([false, false]);
			expect(await campaign.save(api)).toBeUndefined();
			expect(sent).toEqual([]);
			campaign.firstMember.recognise([SANNE, MEILIN]);

			expect([campaign.firstMember.user?.name, campaign.isReady]).toEqual(['Mei-Lin', true]);
		});

		it('has no username sent that the page did not show', async () => {
			const notebook = adminsNotebook();
			const { api, sent } = askingToMake(serving(notebook));
			typeIn(loaded()).firstMember.waitFor('mallory');
			const campaign = campaignOf(loaded());

			campaign.firstMember.see('sannevos');
			expect(campaign.isReady).toBe(false);
			expect(await campaign.save(api)).toBeUndefined();
			expect(sent).toEqual([]);
			campaign.firstMember.see('mallory');

			await campaign.save(api);
			expect(madeIn(notebook)).toEqual([['Low Tide', 'Sanne', 'mallory']]);
		});
	});

	describe('with another tab', () => {
		it.each([
			['the name', (there: UnsavedCampaign) => (there.name = 'High Tide')],
			["the first member's name", (there: UnsavedCampaign) => (there.firstMember.name = 'Mei')],
			['the user', (there: UnsavedCampaign) => (there.firstMember.user = MEILIN)]
		])('sends nothing when %s was changed there, and shows that', async (_, change) => {
			const { api, sent } = askingToMake(serving(adminsNotebook()));
			const campaign = typeIn(loaded());
			const there = campaignOf(loaded());
			change(there);

			expect(await campaign.save(api)).toBeUndefined();

			expect(sent).toEqual([]);
			expect([campaign.saving, campaign.problem]).toEqual([false, undefined]);
			expect([campaign.name, campaign.firstMember.name, campaign.firstMember.user?.id]).toEqual([
				there.name,
				there.firstMember.name,
				there.firstMember.user?.id
			]);
		});

		it('counts what is typed there as never tried while this one asked who is logged in', async () => {
			const campaign = typeIn(loaded());
			const before = kept();
			const server = serving(adminsNotebook());
			const { api, sent } = askingToMake((request) => {
				keepWith({ name: 'High Tide' }, before);
				return server(request);
			});

			expect(await campaign.save(api)).toBeUndefined();

			expect(sent).toEqual([]);
			expect([campaign.name, campaign.tried, campaign.retries]).toEqual([
				'High Tide',
				false,
				false
			]);
		});

		it('has a later page know of a try that got no answer, also when a tab that had not heard of it wrote meanwhile', async () => {
			const campaign = typeIn(loaded());
			const before = kept();
			const server = losingFirstAnswer(adminsNotebook());
			const { api } = askingToMake((request) => {
				if (request.method === 'POST') keepWith({ name: 'High Tide' }, before);
				return server(request);
			});

			await campaign.save(api);

			const later = campaignOf(loaded());
			expect([later.name, later.tried, later.mayHaveArrived]).toEqual(['High Tide', true, true]);
		});

		it('keeps what was typed there while this one was saved, as one more campaign', async () => {
			const notebook = adminsNotebook();
			const campaign = typeIn(loaded());
			const there = campaignOf(loaded());
			const server = serving(notebook);
			const { api } = askingToMake((request) => {
				if (request.method === 'POST') there.name = 'High Tide';
				return server(request);
			});

			expect((await campaign.save(api))?.data.name).toBe('Low Tide');

			expect([campaign.name, campaign.arrived]).toEqual(['High Tide', 'Low Tide']);
			expect(kept()).toMatchObject({ name: 'High Tide', arrived: 'Low Tide' });
			expect(kept()['requestId']).not.toBe(Object.keys(notebook.madeCampaigns)[0]);
		});

		it('leaves someone who was chosen there while the one before was refused, and says who was', async () => {
			const notebook = adminsNotebook();
			notebook.usersToLink = [];
			const campaign = typeIn(loaded());
			const there = campaignOf(loaded());
			const server = serving(notebook);
			const { api } = askingToMake((request) => {
				if (request.method === 'POST') there.firstMember.user = MEILIN;
				return server(request);
			});

			await campaign.save(api);

			expect(campaign.problem).toMatchObject({ user: { id: 'user-sanne' } });
			expect(campaign.firstMember.user?.id).toBe('user-meilin');
		});

		it('says no more why it failed once the user was refused there', async () => {
			const notebook = adminsNotebook();
			const page = loaded();
			const campaign = typeIn(page);
			await campaign.save(askingToMake(() => Promise.reject(new TypeError())).api);
			expect(campaign.problem).toBeDefined();
			notebook.usersToLink = [];
			const there = campaignOf(loaded());
			there.firstMember.recognise([SANNE]);
			await there.save(askingToMake(serving(notebook)).api);

			page.showAgain('user-zoe');

			expect([campaign.firstMember.user, campaign.problem, campaign.retries]).toEqual([
				undefined,
				undefined,
				false
			]);
		});

		it.each([
			['was made', 'the campaign'],
			['failed', 'nothing']
		])(
			'says nothing here of what %s, once it was thrown away there for another',
			async (_, answer) => {
				const window = new FakeWindow();
				const page = loaded();
				page.followTabs(window as unknown as Window);
				const campaign = typeIn(page);
				const server = serving(adminsNotebook());
				const { api } = askingToMake((request) => {
					if (request.method !== 'POST') return server(request);
					const other = loaded();
					campaignOf(other).discard();
					window.tell(KEY, null);
					campaignOf(other).name = 'Ebb';
					window.tell(KEY, sessionStorage.getItem(KEY));
					return answer === 'nothing' ? Promise.reject(new TypeError()) : server(request);
				});

				await campaign.save(api);

				expect([campaign.name, campaign.firstMember.name]).toEqual(['Ebb', '']);
				expect([campaign.problem, campaign.arrived, campaign.tried]).toEqual([
					undefined,
					undefined,
					false
				]);
			}
		);

		it('remembers that it tried when something is changed there by a tab that had not heard of it', async () => {
			const page = loaded();
			const campaign = typeIn(page);
			const before = kept();
			await campaign.save(askingToMake(losingFirstAnswer(adminsNotebook())).api);

			keepWith({ name: 'High Tide' }, before);
			page.showAgain('user-zoe');

			expect([campaign.name, campaign.tried]).toEqual(['High Tide', true]);
		});

		it('has a later page know of a try after a refusal that got no answer, also when a tab that knew only of the refusal wrote meanwhile', async () => {
			const notebook = adminsNotebook();
			notebook.usersToLink = [];
			const campaign = typeIn(loaded());
			await campaign.save(askingToMake(serving(notebook)).api);
			campaign.firstMember.user = MEILIN;
			const there = campaignOf(loaded());
			const server = losingFirstAnswer(notebook);
			const { api } = askingToMake((request) => {
				if (request.method === 'POST') there.name = 'High Tide';
				return server(request);
			});

			await campaign.save(api);

			const later = campaignOf(loaded());
			expect([later.name, later.tried]).toEqual(['High Tide', true]);
		});

		it('counts what is typed there as never tried when this one could not send what it had', async () => {
			const notebook = adminsNotebook();
			logInAsJoost(notebook);
			const campaign = typeIn(loaded());
			const before = kept();
			const server = serving(notebook);
			const { api, sent } = askingToMake((request) => {
				keepWith({ name: 'High Tide' }, before);
				return server(request);
			});

			await campaign.save(api);

			expect([sent, campaign.problem?.reason]).toEqual([[], 'another-user']);
			const later = campaignOf(loaded());
			expect([later.name, later.tried]).toEqual(['High Tide', false]);
		});

		it('is not heard once the browser refused what was typed here since', async () => {
			const notebook = adminsNotebook();
			typeIn(loaded());
			const campaign = typeIn(loaded(() => full(sessionStorage)));
			campaign.name = 'High Tide';
			campaignOf(loaded()).name = 'Ebb';

			await campaign.save(askingToMake(serving(notebook)).api);

			expect(madeIn(notebook)).toEqual([['High Tide', 'Sanne', 'user-sanne']]);
		});
	});

	const sanne = { name: 'Sanne', user: SANNE };
	it.each([
		['one of its own shape', {}, true],
		['one that was tried', { tried: true, sent: true, arrived: 'High Tide' }, true],
		['one after a campaign whose name was not given', { arrived: null }, true],
		['a username in the place of a user', { firstMember: { name: '', waitsFor: 'sanne' } }, true],
		['a blank name beside a first member', { name: '' }, true],
		['a first member without anything', { firstMember: { name: '' } }, true],
		['nothing at all', { name: ' ', firstMember: { name: '' } }, false],
		['a name that is no text', { name: 7 }, false],
		['no first member', { firstMember: undefined }, false],
		['a first member whose name is no text', { firstMember: { ...sanne, name: 7 } }, false],
		['a user without an id', { firstMember: { ...sanne, user: { name: 'Sanne' } } }, false],
		['a blank username', { firstMember: { name: 'Sanne', waitsFor: '' } }, false],
		['a user and a username', { firstMember: { ...sanne, waitsFor: 'sanne' } }, false],
		['a request_id that the server refuses for good', { requestId: 'mine' }, false],
		['another kind of try', { tried: 'yes' }, false],
		['another kind of request', { sent: 'yes' }, false],
		['an earlier name that is no text', { arrived: 7 }, false]
	])('takes back only what has its own shape: %s', (_, part, isTaken) => {
		keepWith(part, { title: '', name: 'Low Tide', firstMember: sanne, requestId: REQUEST });

		expect(campaignOf(loaded()).isBlank).toBe(!isTaken);
		expect(sessionStorage).toHaveLength(isTaken ? 1 : 0);
	});
});
