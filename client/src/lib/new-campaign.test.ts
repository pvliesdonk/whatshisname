// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A campaign that is typed and not made yet, for as long as the page lasts. What the browser keeps
// of it is in kept-campaigns-to-make.test.ts.

import { describe, expect, it } from 'vitest';
import { MEILIN, SANNE } from '../../tests/support/adding-members.ts';
import { losingFirstAnswer, serving } from '../../tests/support/campaign.ts';
import { adminsNotebook, askingToMake, madeIn } from '../../tests/support/making-campaigns.ts';
import { savedBefore } from '../../tests/support/problems.ts';
import { UnsavedCampaign } from './new-campaign.svelte.ts';

const ZOE = { id: 'user-zoe', name: 'Zoë', preferred_username: 'zoe' };

/** What someone typed as the names of a campaign and its first member, whose user is Sanne unless said otherwise. */
function typed(name: string, member = 'Sanne', link: 'user' | 'username' | 'none' = 'user') {
	const campaign = new UnsavedCampaign();
	campaign.name = name;
	campaign.firstMember.name = member;
	if (link === 'user') campaign.firstMember.user = SANNE;
	if (link === 'username') campaign.firstMember.waitFor('sannevos');
	return campaign;
}

/** A notebook that has no user Sanne any more. */
function withoutSanne() {
	const notebook = adminsNotebook();
	notebook.usersToLink = [];
	return notebook;
}

describe('UnsavedCampaign', { tags: ['small'] }, () => {
	it.each([
		['a user', 'user', { user_id: 'user-sanne' }],
		['a username to wait for', 'username', { waits_for: 'sannevos' }]
	] as const)(
		'makes the campaign with its first member and %s, and leaves nothing of it',
		async (_, link, sentLink) => {
			const notebook = adminsNotebook();
			const { api, sent } = askingToMake(serving(notebook));
			const campaign = typed(' Low Tide ', ' Sanne ', link);

			const made = await campaign.save(api);

			expect(made?.data).toMatchObject({ name: ' Low Tide ', archived: false });
			const member = { name: ' Sanne ', ...sentLink };
			expect(sent).toMatchObject([{ name: ' Low Tide ', first_member: member }]);
			expect(madeIn(notebook)).toEqual([[' Low Tide ', ' Sanne ', Object.values(sentLink)[0]]]);
			expect([campaign.isBlank, campaign.tried, campaign.problem]).toEqual([
				true,
				false,
				undefined
			]);
		}
	);

	it.each([
		['the campaign has no name', typed(' \t')],
		['the first member has no name', typed('Low Tide', ' ')],
		['the first member has neither a user nor a username', typed('Low Tide', 'Sanne', 'none')]
	])('sends nothing while %s', async (_, campaign) => {
		const { api, sent } = askingToMake(serving(adminsNotebook()));

		expect(campaign.isReady).toBe(false);
		expect(await campaign.save(api)).toBeUndefined();

		expect(sent).toEqual([]);
		expect([campaign.isBlank, campaign.tried]).toEqual([false, false]);
	});

	it('makes a next one as another request, also with the same names and user', async () => {
		const notebook = adminsNotebook();
		const { api, sent } = askingToMake(serving(notebook));
		const campaign = typed('Low Tide');
		await campaign.save(api);

		campaign.name = 'Low Tide';
		campaign.firstMember.name = 'Sanne';
		campaign.firstMember.user = SANNE;
		await campaign.save(api);

		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
		expect(madeIn(notebook)).toHaveLength(2);
	});

	it('says why it failed, keeps what was typed, and makes the campaign once when it is sent again', async () => {
		const notebook = adminsNotebook();
		const { api, sent } = askingToMake(losingFirstAnswer(notebook));
		const campaign = typed('Low Tide');

		expect(await campaign.save(api)).toBeUndefined();
		expect(campaign.problem).toEqual({ ok: false, reason: 'unreachable' });
		expect([campaign.name, campaign.firstMember.name, campaign.firstMember.user?.id]).toEqual([
			'Low Tide',
			'Sanne',
			'user-sanne'
		]);
		expect([campaign.tried, campaign.retries, campaign.mayHaveArrived]).toEqual([true, true, true]);

		expect((await campaign.save(api))?.data.name).toBe('Low Tide');

		expect(sent[1]).toEqual(sent[0]);
		expect(madeIn(notebook)).toHaveLength(1);
	});

	it.each([
		['the name', (campaign: UnsavedCampaign) => (campaign.name = 'High Tide')],
		[
			"the first member's name",
			(campaign: UnsavedCampaign) => (campaign.firstMember.name = 'Sanne V.')
		],
		['the user', (campaign: UnsavedCampaign) => (campaign.firstMember.user = MEILIN)]
	])(
		'sends %s that changed after a lost answer under the same request, and says that a campaign was made before',
		async (_, change) => {
			const notebook = adminsNotebook();
			const { api, sent } = askingToMake(losingFirstAnswer(notebook));
			const campaign = typed('Low Tide');
			await campaign.save(api);
			change(campaign);

			expect(await campaign.save(api)).toBeUndefined();

			// Zoë made it for someone else, so the server does not give her its name.
			expect(campaign.problem).toEqual({ ok: false, reason: 'saved-before', saved: null });
			expect(campaign.arrived).toBeNull();
			expect([campaign.tried, campaign.retries, campaign.mayHaveArrived]).toEqual([
				false,
				false,
				true
			]);
			expect(madeIn(notebook)).toHaveLength(1);

			// What is typed is a campaign of its own, whose first member can have the same user.
			await campaign.save(api);

			const [first, refused, last] = sent.map(({ request_id }) => request_id);
			expect(refused).toBe(first);
			expect(last).not.toBe(first);
			expect(madeIn(notebook)).toHaveLength(2);
			expect([campaign.isBlank, campaign.arrived]).toEqual([true, undefined]);
		}
	);

	it('gives the name of the campaign that an earlier try made for the admin', async () => {
		const notebook = adminsNotebook();
		notebook.usersToLink = [ZOE];
		const { api } = askingToMake(losingFirstAnswer(notebook));
		const campaign = typed('Low Tide', 'Zoë', 'none');
		campaign.firstMember.user = ZOE;
		await campaign.save(api);
		campaign.name = 'High Tide';

		await campaign.save(api);

		expect([campaign.arrived, campaign.name]).toEqual(['Low Tide', 'High Tide']);
	});

	it('sends one request while a save is under way', async () => {
		const { api, sent } = askingToMake(serving(adminsNotebook()));
		const campaign = typed('Low Tide');

		const first = campaign.save(api);
		expect([campaign.saving, campaign.firstMember.saving, campaign.retries]).toEqual([
			true,
			true,
			false
		]);
		expect(await campaign.save(api)).toBeUndefined();
		await first;

		expect(campaign.saving).toBe(false);
		expect(sent).toHaveLength(1);
	});

	it('keeps what is changed while it is saved, as one more campaign', async () => {
		const { api, sent } = askingToMake(serving(adminsNotebook()));
		const campaign = typed('Low Tide');

		const saving = campaign.save(api);
		await Promise.resolve();
		campaign.firstMember.name = 'Sanne V.';
		expect((await saving)?.data.name).toBe('Low Tide');

		expect([campaign.firstMember.name, campaign.arrived, campaign.tried]).toEqual([
			'Sanne V.',
			'Low Tide',
			false
		]);
		await campaign.save(api);
		expect(sent[1]?.request_id).not.toBe(sent[0]?.request_id);
	});

	it('says that its user is no admin any more, keeps what is typed, and is the same request once they are', async () => {
		const notebook = adminsNotebook();
		notebook.user.is_admin = false;
		const { api, sent } = askingToMake(serving(notebook));
		const campaign = typed('Low Tide');

		await campaign.save(api);

		expect(campaign.problem?.reason).toBe('not-an-admin');
		expect([campaign.name, campaign.firstMember.user?.id, campaign.retries]).toEqual([
			'Low Tide',
			'user-sanne',
			true
		]);
		notebook.user.is_admin = true;
		await campaign.save(api);
		expect(sent[1]).toEqual(sent[0]);
		expect(madeIn(notebook)).toHaveLength(1);
	});

	it('says nothing any more of what arrived once everything is emptied', async () => {
		const { api } = askingToMake(() => Promise.resolve(savedBefore(null)));
		const campaign = typed('Low Tide');
		await campaign.save(api);

		campaign.name = '';
		campaign.firstMember.user = undefined;
		expect(campaign.arrived).toBeNull();
		campaign.firstMember.name = '';

		expect([campaign.arrived, campaign.problem]).toEqual([undefined, undefined]);
	});

	it('still is the same request once everything is emptied after a lost answer and typed again', async () => {
		const notebook = adminsNotebook();
		const { api } = askingToMake(losingFirstAnswer(notebook));
		const campaign = typed('Low Tide');
		await campaign.save(api);
		campaign.name = '';
		campaign.firstMember.name = '';
		campaign.firstMember.user = undefined;
		expect([campaign.isBlank, campaign.tried, campaign.mayHaveArrived]).toEqual([true, true, true]);

		campaign.name = 'Low Tide';
		campaign.firstMember.name = 'Sanne';
		campaign.firstMember.user = SANNE;
		await campaign.save(api);

		expect(madeIn(notebook)).toHaveLength(1);
	});

	describe('for a user who is not there any more', () => {
		/** A campaign that the server refused for its user. */
		async function refused() {
			const notebook = withoutSanne();
			const asked = askingToMake(serving(notebook));
			const campaign = typed('Low Tide');
			await campaign.save(asked.api);
			return { ...asked, campaign, notebook };
		}

		it('says who, and keeps the names alone, as something never tried', async () => {
			const { campaign, notebook } = await refused();

			expect(campaign.problem).toMatchObject({
				reason: 'no-such-user',
				user: { id: 'user-sanne' }
			});
			expect([campaign.name, campaign.firstMember.name, campaign.firstMember.user]).toEqual([
				'Low Tide',
				'Sanne',
				undefined
			]);
			expect([campaign.tried, campaign.retries, campaign.isReady]).toEqual([false, false, false]);
			expect(madeIn(notebook)).toEqual([]);
		});

		it.each([
			['another user is chosen', (to: UnsavedCampaign) => (to.firstMember.user = MEILIN)],
			[
				'a username is chosen',
				(to: UnsavedCampaign) => {
					to.firstMember.waitFor('sanne');
				}
			]
		])('says so until %s, and makes it under the same request', async (_, choose) => {
			const { api, campaign, notebook, sent } = await refused();
			campaign.name = 'High Tide';
			campaign.firstMember.name = 'Mei';
			expect(campaign.problem?.reason).toBe('no-such-user');

			choose(campaign);

			expect(campaign.problem).toBeUndefined();
			await campaign.save(api);
			expect(sent[1]?.request_id).toBe(sent[0]?.request_id);
			expect(madeIn(notebook)).toMatchObject([['High Tide', 'Mei', expect.any(String)]]);
		});
	});
});
