// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// One campaign of the notebook at its address, for an admin: what it says of it and of who is in it,
// what it asks the server, what shows while that is read, when it fails and when the address names
// nothing, and where Back leads. What an admin changes there: changing-any-roster.svelte.test.ts. Who
// sees it, and what anyone else sees: every-campaign.svelte.test.ts;
// how the reads follow each other: src/lib/any-roster.test.ts; the focus and where all of it stands:
// client/e2e/one-campaign.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	ALL,
	CAMPAIGNS,
	forAdmin,
	openAt,
	other,
	PAGE
} from '../../../../../tests/support/every-campaign.ts';
import { inSaltRoad, navigation } from '../../../../../tests/support/navigation.ts';
import { returnToThePage, setUp, settled, tearDown } from '../../../../../tests/support/page.ts';
import { noSuchCampaign, notAnAdmin } from '../../../../../tests/support/problems.ts';
import { load } from './+page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const EMBER = 'GET /api/campaigns/ember-coast/members';
const member = (name: string, more: Partial<Member> = {}): Member => ({
	...{ id: name, name, user_id: null, waits_for: null, archived: false },
	...more
});
/** The Salt Road for an admin who is part of it, and two others that they are not part of. */
function withOthers() {
	const notebook = forAdmin(
		other('ember-coast', { name: 'Ember Coast' }),
		other('karst', { name: 'Winter at Karst', archived: true })
	);
	notebook.othersMembers = {
		'ember-coast': [
			member('Bram', { user_id: 'user-bram' }),
			member('Mei', { waits_for: 'mei.lin' }),
			member('Koen', { archived: true }),
			member('Tijn')
		],
		karst: [member('Farah')]
	};
	return notebook;
}
type Instead = Parameters<typeof openAt>[3];
const openOne = (shown: string, instead?: Instead, notebook = withOthers()) =>
	openAt(notebook, { shown }, CAMPAIGNS, instead);
const theCampaign = async (name: string) => within(await screen.findByRole('main', { name }));
/** What the rows of each list say. */
const rosters = () =>
	screen.getAllByRole('list').map((list) =>
		within(list)
			.getAllByRole('listitem')
			.map((row) => row.textContent.replaceAll(/\s+/g, ' ').trim())
	);
/** What a button is called. */
const nameOf = (button: HTMLElement) => button.ariaLabel ?? button.textContent.trim();
const again = () => screen.findByRole('button', { name: m.campaign_try_again() });
const down = () => new Response(null, { status: 503 });
const whyDown = m.server_error({ status: 503 });

describe('one campaign of the notebook', { tags: ['medium'] }, () => {
	beforeEach(setUp);
	afterEach(tearDown);

	it('shows an admin who is not part of it its name and its roster, the archived members apart', async () => {
		openOne('ember-coast');

		const shown = await theCampaign('Ember Coast');

		expect(await shown.findByText(m.one_campaign_not_part())).toBeTruthy();
		expect(rosters()).toEqual([
			['Bram', `Mei · ${m.member_not_logged_in()}`, `Tijn · ${m.member_no_user()}`],
			[`Koen · ${m.member_no_user()} ${m.member_bring_back()}`]
		]);
		expect(shown.getAllByRole('heading').map((each) => each.textContent)).toEqual([
			'Ember Coast',
			m.roster(),
			m.one_campaign_archived_members()
		]);
		expect(document.title).toBe('Ember Coast · Whatshisname');
		expect(shown.queryByText(m.campaign_archived())).toBeNull();
		expect(shown.getAllByRole('button').map(nameOf)).toEqual([
			m.one_campaign_back(),
			m.one_campaign_edit_name(),
			...['Bram', 'Mei', 'Tijn'].map((name) => m.member_edit({ name })),
			m.member_add(),
			m.member_bring_back_name({ name: 'Koen' }),
			m.campaign_archive()
		]);
		expect(shown.queryByRole('link')).toBeNull();
		expect(document.body.textContent).not.toContain('mei.lin');
	});

	it('can only be read and brought back while it is archived', async () => {
		const notebook = withOthers();
		notebook.othersMembers['karst'] = [member('Farah'), member('Koen', { archived: true })];
		openOne('karst', undefined, notebook);

		const shown = await theCampaign('Winter at Karst');

		await shown.findByText(/Koen/);
		expect(shown.getAllByRole('button').map(nameOf)).toEqual([
			m.one_campaign_back(),
			m.campaign_bring_back()
		]);
	});

	it('says that it is archived, without Bring back, while its roster was not read', async () => {
		const held = Promise.withResolvers<Response | undefined>();
		openOne('karst', (name) =>
			name === 'GET /api/campaigns/karst/members' ? held.promise : undefined
		);
		const shown = await theCampaign('Winter at Karst');
		expect(await shown.findByText(m.one_campaign_reading())).toBeTruthy();
		expect(shown.getByText(m.campaign_archived())).toBeTruthy();
		expect(shown.queryByRole('button', { name: m.campaign_bring_back() })).toBeNull();

		held.resolve(down());

		await again();
		expect(shown.getByText(m.campaign_archived())).toBeTruthy();
		expect(shown.queryByRole('button', { name: m.campaign_bring_back() })).toBeNull();
	});

	it('says that one is archived, and who the admin is in one that they are part of', async () => {
		openOne('karst');
		const karst = await theCampaign('Winter at Karst');
		expect(karst.getByText(m.campaign_archived())).toBeTruthy();
		await karst.findByText(/Farah/);
		expect(karst.queryByText(m.one_campaign_archived_members())).toBeNull();

		openOne('salt-road');

		const own = await theCampaign('The Salt Road');
		await own.findByText(/Joost/);
		expect(rosters()).toEqual([[`Joost · ${m.member_no_user()}`, `Zoë · ${m.member_you()}`]]);
		expect(own.queryByText(m.one_campaign_not_part())).toBeNull();
	});

	it('says so of an admin whose own member is archived, and that nobody is in use', async () => {
		const notebook = withOthers();
		notebook.othersMembers['karst'] = [
			member('Zoë', { user_id: notebook.user.id, archived: true })
		];
		openOne('karst', undefined, notebook);

		const shown = await theCampaign('Winter at Karst');

		expect(await shown.findByText(m.all_campaigns_no_members())).toBeTruthy();
		expect(shown.getByText(m.one_campaign_not_part())).toBeTruthy();
		expect(rosters()).toEqual([[`Zoë · ${m.member_you()}`]]);
	});

	it('asks for the campaigns and the members, and for nothing that a group wrote', async () => {
		const notebook = withOthers();
		notebook.campaigns = [];
		const { asked } = openOne('ember-coast', undefined, notebook);

		await screen.findByText(/Bram/);
		await settled();

		expect(asked).toEqual(['GET /api/campaigns', 'GET /api/me', ALL, EMBER]);
	});

	it('has the list in its place until that is read, and asks for no members before', async () => {
		const held = Promise.withResolvers<undefined>();
		const { asked } = openOne('ember-coast', (name) => (name === ALL ? held.promise : undefined));

		const list = await theCampaign(m.all_campaigns());
		expect(list.getByText(m.all_campaigns_reading())).toBeTruthy();
		await settled();
		expect(asked).not.toContain(EMBER);

		held.resolve(undefined);
		expect(await screen.findByText(/Bram/)).toBeTruthy();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main', { name: 'Ember Coast' }));
		});
	});

	it('says in the place of the list why that was not read, until Try again reads it', async () => {
		let isDown = true;
		openOne('ember-coast', (name) => (name === ALL && isDown ? down() : undefined));
		const tryAgain = await again();
		const list = await theCampaign(m.all_campaigns());
		expect(list.getByText(`${m.all_campaigns_not_read()} ${whyDown}`)).toBeTruthy();
		isDown = false;

		await fireEvent.click(tryAgain);

		expect(await screen.findByText(/Bram/)).toBeTruthy();
	});

	it('shows what an address does that names nothing when no campaign has that id', async () => {
		const { asked } = openOne('nothing');

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		expect(screen.queryByRole('main', { name: m.all_campaigns() })).toBeNull();
		await settled();
		expect(asked.filter((name) => name.includes('/nothing'))).toEqual([]);
	});

	it('says under its name that the roster is being read, and why it was not, until Try again', async () => {
		const held = Promise.withResolvers<Response | undefined>();
		let isDown = true;
		openOne('ember-coast', (name) => (name === EMBER && isDown ? held.promise : undefined));
		const shown = await theCampaign('Ember Coast');
		expect(await shown.findByText(m.one_campaign_reading())).toBeTruthy();
		expect(shown.queryByText(m.roster())).toBeNull();
		expect(shown.queryByText(m.one_campaign_not_part())).toBeNull();

		held.resolve(down());
		const tryAgain = await again();
		expect(shown.getByText(`${m.one_campaign_not_read()} ${whyDown}`)).toBeTruthy();
		isDown = false;
		await fireEvent.click(tryAgain);

		expect(await shown.findByText(/Bram/)).toBeTruthy();
		expect(screen.queryByText(new RegExp(m.one_campaign_not_read()))).toBeNull();
	});

	it.each([
		['the roster', EMBER],
		['the list, which has the name,', ALL]
	])(
		'keeps what it has when %s could not be read again, and says so beside it',
		async (_, what) => {
			let isDown = false;
			openOne('ember-coast', (name) => (name === what && isDown ? down() : undefined));
			await screen.findByText(/Bram/);
			isDown = true;

			returnToThePage();

			const line = await screen.findByText(`${m.all_campaigns_behind()} ${whyDown}`);
			expect(screen.getByText(/Bram/)).toBeTruthy();
			expect(screen.getByRole('main').contains(line)).toBe(false);
		}
	);

	it('gives the focus to the campaign when Try again read the roster and not the list', async () => {
		let isListDown = false;
		const roster = Promise.withResolvers<undefined>();
		openOne('ember-coast', (name) => {
			if (name === ALL && isListDown) return down();
			if (name !== EMBER) return undefined;
			return isListDown ? roster.promise : down();
		});
		const first = await again();
		first.focus();
		isListDown = true;
		await fireEvent.click(first);
		await settled();

		roster.resolve(undefined);

		await screen.findByText(/Bram/);
		await screen.findByText(`${m.all_campaigns_behind()} ${whyDown}`);
		await settled();
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});

	it('reads both again as the page is shown again, and shows what changed', async () => {
		const { notebook } = openOne('ember-coast');
		await screen.findByText(/Bram/);
		notebook.othersCampaigns = [other('ember-coast', { name: 'Ember Shore' })];
		notebook.othersMembers = { 'ember-coast': [member('Noor')] };

		returnToThePage();

		expect(await screen.findByText(/Noor/)).toBeTruthy();
		expect(await screen.findByRole('main', { name: 'Ember Shore' })).toBeTruthy();
		expect(screen.queryByText(/Bram/)).toBeNull();
	});

	it('never shows the members of one under the name of another', async () => {
		const held = Promise.withResolvers<undefined>();
		const { stepTo } = openOne('ember-coast', (name) =>
			name === EMBER ? held.promise : undefined
		);
		await theCampaign('Ember Coast');

		await stepTo({ params: { shown: 'karst' }, route: CAMPAIGNS }, { type: 'popstate', delta: 2 });
		const karst = await theCampaign('Winter at Karst');
		await karst.findByText(/Farah/);
		held.resolve(undefined);
		await settled();

		expect(rosters()).toEqual([[`Farah · ${m.member_no_user()}`]]);
	});

	it.each([
		['the list', ALL, notAnAdmin],
		['the roster', EMBER, noSuchCampaign]
	])('goes with the members once the server refuses %s', async (_, what, refusal) => {
		let isRefused = false;
		const { notebook } = openOne('ember-coast', (name) => {
			if (!isRefused) return undefined;
			if (name === what) return refusal();
			// Never answered, so that what the other read says changes nothing.
			return name === ALL || name === EMBER ? new Promise(() => undefined) : undefined;
		});
		await screen.findByText(/Bram/);
		[isRefused, notebook.user] = [true, { ...notebook.user, is_admin: false }];

		returnToThePage();

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		expect(screen.queryByText(/Bram|Ember Coast/)).toBeNull();
	});

	it('lets go of the name too once the server refuses the roster, also when it does not say who the user is', async () => {
		let isRefused = false;
		openOne('ember-coast', (name) => {
			if (name === EMBER) isRefused = true;
			if (!isRefused) return undefined;
			if (name === EMBER) return noSuchCampaign();
			return name === ALL ? notAnAdmin() : down();
		});

		expect(await screen.findByText(m.all_campaigns_not_read())).toBeTruthy();
		expect(screen.queryByText('Ember Coast')).toBeNull();
	});

	describe('Back', () => {
		const back = async (from: string, name = m.one_campaign_back()) =>
			fireEvent.click((await theCampaign(from)).getByRole('button', { name }));
		const toList = { params: {}, route: CAMPAIGNS };
		const toEmber = { params: { shown: 'ember-coast' }, route: CAMPAIGNS };

		it('leads to the row it came from, on a list that is still read, and then on to the notebook', async () => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo, timesAsked } = openAt(withOthers(), inSaltRoad(), PAGE);
			await screen.findByRole('heading', { name: 'The Salt Road' });
			await stepTo(toList);
			await screen.findByText('Ember Coast');
			await stepTo(toEmber);

			await back('Ember Coast');
			expect(goBack).toHaveBeenCalledOnce();
			await stepTo(toList, { type: 'popstate', delta: -1 });

			expect(document.activeElement).toBe(screen.getByRole('link', { name: /Ember Coast/ }));
			expect(timesAsked(ALL)).toBe(1);
			await back(m.all_campaigns(), m.screen_back());
			expect(goBack).toHaveBeenCalledTimes(2);
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it('leads from the list to the address before it when the menu there led to it, where no campaign has the id', async () => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo } = openOne('nothing');
			await screen.findByText(m.address_not_there());
			await stepTo(toList);

			await back(m.all_campaigns(), m.screen_back());

			expect(goBack).toHaveBeenCalledOnce();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it('puts the list in its place when the notebook opened at it', async () => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo } = openOne('ember-coast');

			await back('Ember Coast');
			expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(
				expect.stringMatching(/\/campaigns$/),
				{ replace: true }
			);
			navigation.goto.mockClear();
			await stepTo(toList, { type: 'goto' });
			await back(m.all_campaigns(), m.screen_back());

			expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/$/), {
				replace: true
			});
			expect(goBack).not.toHaveBeenCalled();
		});
	});

	it('leaves an address of three parts to the error page', () => {
		const loadAt = (params: Parameters<typeof load>[0]['params']) => () =>
			load({ params } as Parameters<typeof load>[0]);
		expect(loadAt({ campaign: 'x', shown: 'y' })).toThrow(expect.objectContaining({ status: 404 }));
		expect(loadAt({ campaign: 'x' })).not.toThrow();
		expect(loadAt({ shown: 'y' })).not.toThrow();
	});
});
