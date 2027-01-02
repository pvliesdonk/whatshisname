// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// An admin who brings back a campaign that they opened from the list of every one, in the layout: what
// is there before and after it, in the list and among the admin's own campaigns too, what it starts
// from, and what was typed. Which words each failure has, and when it reads:
// src/lib/archive-campaign.test.ts. Where the line stands, and the focus:
// client/e2e/any-campaign-archived.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	losingFirstCorrection,
	nameCampaign,
	setArchived
} from '../../../../../tests/support/campaign.ts';
import {
	ALL,
	CAMPAIGNS,
	forAdmin,
	openAt,
	other,
	PAGE
} from '../../../../../tests/support/every-campaign.ts';
import { mediaQueries } from '../../../../../tests/support/media.ts';
import { returnToThePage, settled } from '../../../../../tests/support/page.ts';
import { noSheet, sheetNamed } from '../../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const bram: Member = {
	...{ id: 'bram', name: 'Bram', user_id: 'user-bram' },
	...{ waits_for: null, archived: false }
};
/** The Salt Road for an admin who is part of it, and Ember Coast, archived, which they are not part of. */
function withEmber() {
	const notebook = forAdmin(other('ember-coast', { name: 'Ember Coast', archived: true }));
	notebook.othersMembers = { 'ember-coast': [bram] };
	return notebook;
}
const EDIT = { name: m.one_campaign_edit_name() };
const BACK = { name: m.campaign_bring_back() };
const bringBack = async () => fireEvent.click(await screen.findByRole('button', BACK));
const saysInUse = () => screen.findByText(m.campaign_brought_back());
const nameSheet = sheetNamed(m.campaign_name(), m.campaign_name());
const typeName = async (name: string) => {
	await fireEvent.click(await screen.findByRole('button', EDIT));
	await fireEvent.input(nameSheet.nameField(), { target: { value: name } });
};
const down = () => new Response(null, { status: 503 });
const sentIn = ({ campaignCorrections }: ReturnType<typeof withEmber>) =>
	campaignCorrections.map(({ campaign, of }) => [campaign, of]);

describe('bringing any campaign back', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has all that changes a campaign again, and says so at the foot, for one that the admin is not part of', async () => {
		const { asked, notebook, stepTo } = openAt(withEmber(), { shown: 'ember-coast' });
		await screen.findByRole('button', BACK);
		expect(screen.queryByRole('button', EDIT)).toBeNull();
		asked.length = 0;

		await bringBack();

		expect(await saysInUse()).toBeTruthy();
		expect(screen.queryByText(m.campaign_archived())).toBeNull();
		for (const name of [m.one_campaign_edit_name(), m.member_add()])
			expect(screen.getByRole('button', { name })).toBeTruthy();
		expect(sentIn(notebook)).toEqual([['ember-coast', { archived: false }]]);
		await settled();
		expect(asked.filter((name) => name.includes('/ember-coast'))).toEqual([
			'PATCH /api/campaigns/ember-coast',
			'GET /api/campaigns/ember-coast/members'
		]);
		expect(asked).toContain(ALL);
		expect(asked).toContain('GET /api/campaigns');
		await stepTo({ params: {}, route: CAMPAIGNS });
		expect(await screen.findByRole('link', { name: /Ember Coast/ })).toBeTruthy();
		expect(screen.queryByText(m.campaigns_archived())).toBeNull();
	});

	it('says so no more once a read finds it archived again', async () => {
		const notebook = withEmber();
		openAt(notebook, { shown: 'ember-coast' });
		await bringBack();
		await saysInUse();
		await settled();
		notebook.othersCampaigns = [other('ember-coast', { name: 'Ember Coast', archived: true })];

		returnToThePage();

		expect(await screen.findByRole('button', BACK)).toBeTruthy();
		await vi.waitFor(() => {
			expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
		});
	});

	it("has the admin's last campaign open again behind the screen, which stays", async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const notebook = withEmber();
		setArchived(notebook, true);
		const { stepTo } = openAt(notebook, { shown: 'salt-road' });
		await stepTo({ params: {}, route: PAGE });
		expect(await screen.findByRole('region', { name: m.none_in_use() })).toBeTruthy();
		await stepTo({ params: { shown: 'salt-road' }, route: CAMPAIGNS });

		await bringBack();

		expect(await saysInUse()).toBeTruthy();
		await settled();
		expect(screen.getByRole('region', { name: 'The Salt Road' })).toBeTruthy();
		await stepTo({ params: {}, route: PAGE });
		expect(await screen.findByRole('heading', { name: 'The Salt Road', level: 1 })).toBeTruthy();
		expect(screen.queryByText(m.campaign_archived())).toBeNull();
	});

	it("starts from the list, which says that it is archived, and not from a later read of the admin's own campaigns", async () => {
		const notebook = withEmber();
		setArchived(notebook, true);
		let isDown = false;
		const { asked } = openAt(notebook, { shown: 'salt-road' }, CAMPAIGNS, (name) =>
			name === ALL && isDown ? down() : undefined
		);
		await screen.findByRole('button', BACK);
		setArchived(notebook, false);
		setArchived(notebook, true);
		isDown = true;
		asked.length = 0;
		returnToThePage();
		await settled();
		expect(asked).toContain('GET /api/campaigns');

		await bringBack();

		const line = (await screen.findByText(m.campaign_archived_again())).closest('[aria-live]');
		expect(line?.textContent).toContain(m.campaign_archived());
		await bringBack();
		expect(await saysInUse()).toBeTruthy();
		expect(screen.queryByText(m.campaign_archived_again())).toBeNull();
	});

	it('shows it in use also when nothing can be read after it, and then overwrites no name that someone gave it before that', async () => {
		const notebook = withEmber();
		let isDown = false;
		openAt(notebook, { shown: 'ember-coast' }, CAMPAIGNS, (name) => {
			if (name.startsWith('PATCH')) isDown = true;
			return isDown && name.startsWith('GET') && !name.endsWith('/me') ? down() : undefined;
		});
		await screen.findByRole('button', BACK);
		nameCampaign(notebook, 'Ember Bay', 'ember-coast');

		await bringBack();

		expect(await saysInUse()).toBeTruthy();
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();

		await typeName('Ember Shore');
		expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
		await fireEvent.click(nameSheet.button(m.correct_save()));

		const both = within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));
		expect(both.getByText('Ember Bay')).toBeTruthy();
	});

	it('says why it failed in the line, and can be tried again', async () => {
		const notebook = withEmber();
		let isDown = true;
		openAt(notebook, { shown: 'ember-coast' }, CAMPAIGNS, (name) =>
			name.startsWith('PATCH') && isDown ? down() : undefined
		);

		await bringBack();

		const why = await screen.findByText(m.server_error({ status: 503 }));
		expect(why.closest('[aria-live]')?.textContent).toContain(m.campaign_archived());
		isDown = false;
		await bringBack();
		expect(await saysInUse()).toBeTruthy();
		expect(sentIn(notebook)).toHaveLength(1);
	});

	it('finds by itself that it was done when the answer was lost', async () => {
		const notebook = withEmber();
		const losing = losingFirstCorrection(notebook);
		openAt(notebook, { shown: 'ember-coast' }, CAMPAIGNS, (name, request) =>
			name.startsWith('PATCH') ? losing(request) : undefined
		);

		await bringBack();

		expect(await saysInUse()).toBeTruthy();
		expect(screen.queryByRole('button', BACK)).toBeNull();
		expect(sentIn(notebook)).toHaveLength(1);
	});

	it('has the list read again when the admin went to it before the answer came', async () => {
		const held = Promise.withResolvers<undefined>();
		const { stepTo } = openAt(
			withEmber(),
			{ shown: 'ember-coast' },
			CAMPAIGNS,
			async (name): Promise<undefined> => {
				if (name.startsWith('PATCH')) await held.promise;
			}
		);
		await bringBack();
		expect(await screen.findByText(m.sheet_saving())).toBeTruthy();
		await stepTo({ params: {}, route: CAMPAIGNS });
		expect(await screen.findByText(m.campaigns_archived())).toBeTruthy();

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(screen.queryByText(m.campaigns_archived())).toBeNull();
		});
		expect(screen.getByRole('link', { name: /Ember Coast/ })).toBeTruthy();
	});

	it('keeps a name that was typed before it was archived, and sends none of it', async () => {
		const notebook = withEmber();
		notebook.othersCampaigns = [other('ember-coast', { name: 'Ember Coast' })];
		openAt(notebook, { shown: 'ember-coast' });
		await typeName('Ember Shore');
		screen.getByRole<HTMLDialogElement>('dialog').close();
		await vi.waitFor(noSheet);
		notebook.othersCampaigns = [other('ember-coast', { name: 'Ember Coast', archived: true })];
		returnToThePage();

		await bringBack();

		expect(await saysInUse()).toBeTruthy();
		expect(sentIn(notebook)).toEqual([['ember-coast', { archived: false }]]);
		await fireEvent.click(screen.getByRole('button', EDIT));
		expect(nameSheet.nameField().value).toBe('Ember Shore');
	});
});
