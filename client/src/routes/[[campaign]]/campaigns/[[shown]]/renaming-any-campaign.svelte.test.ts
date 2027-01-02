// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// An admin who corrects the name of a campaign that they opened from the list of every one, in the
// layout: what is sent, what has the new name after it, what the sheet shares with the one on the
// campaign's own setup, and when it cannot be opened. What the sheet says of each failure is the same as
// there: src/lib/correct-campaign.test.ts. Where the pencil stands, the focus, and the sheet while the
// window gets wider or narrower: client/e2e/any-campaign-name.spec.ts.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { nameCampaign } from '../../../../../tests/support/campaign.ts';
import {
	ALL,
	CAMPAIGNS,
	forAdmin,
	openAt,
	other,
	PAGE,
	SETUP
} from '../../../../../tests/support/every-campaign.ts';
import { mediaQueries } from '../../../../../tests/support/media.ts';
import { keptKeys, returnToThePage, settled } from '../../../../../tests/support/page.ts';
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
/** The Salt Road for an admin who is part of it, and Ember Coast, which they are not part of. */
function withEmber() {
	const notebook = forAdmin(other('ember-coast', { name: 'Ember Coast' }));
	notebook.othersMembers = { 'ember-coast': [bram] };
	return notebook;
}
const openOne = (shown: string, notebook = withEmber()) => openAt(notebook, { shown });
const EDIT = { name: m.one_campaign_edit_name() };
const here = sheetNamed(m.campaign_name(), m.campaign_name());
const onSetup = sheetNamed(m.campaign_edit_heading(), m.campaign_name());
const numberField = () =>
	screen.getByRole<HTMLInputElement>('textbox', { name: m.campaign_number() });
/** Opens the sheet here. */
const edit = async () => fireEvent.click(await screen.findByRole('button', EDIT));
/** Opens it, and types this name. */
async function typeName(name: string): Promise<void> {
	await edit();
	await fireEvent.input(here.nameField(), { target: { value: name } });
}
const save = () => fireEvent.click(here.button(m.correct_save()));
/** Opens the sheet on the Salt Road's setup. */
async function editOnSetup({ stepTo }: Pick<ReturnType<typeof openAt>, 'stepTo'>): Promise<void> {
	await stepTo({ params: { campaign: 'salt-road' }, route: SETUP });
	await fireEvent.click(await screen.findByRole('button', { name: m.campaign_edit() }));
}
const correctionsIn = ({ campaignCorrections }: ReturnType<typeof withEmber>) =>
	campaignCorrections.map(({ campaign, of }) => [campaign, of]);

describe('renaming any campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('sends the name alone for a campaign that the admin is not part of, and has it in the bar and in the list', async () => {
		const { asked, notebook, stepTo } = openOne('ember-coast');
		await typeName('Ember Shore');
		expect(here.nameField().value).toBe('Ember Shore');
		expect(screen.queryByRole('textbox', { name: m.campaign_number() })).toBeNull();
		asked.length = 0;

		await save();

		expect(await screen.findByRole('main', { name: 'Ember Shore' })).toBeTruthy();
		noSheet();
		expect(document.title).toContain('Ember Shore');
		expect(correctionsIn(notebook)).toEqual([['ember-coast', { name: 'Ember Shore' }]]);
		expect(keptKeys()).toEqual([]);
		await settled();
		expect(asked).toContain(ALL);
		expect(asked).toContain('GET /api/campaigns');
		expect(asked.filter((name) => name.includes('/ember-coast'))).toEqual([
			'PATCH /api/campaigns/ember-coast',
			'GET /api/campaigns/ember-coast/members'
		]);
		await stepTo({ params: {}, route: CAMPAIGNS });
		expect(await screen.findByRole('link', { name: /Ember Shore/ })).toBeTruthy();
	});

	it("has the new name of the admin's own campaign in the list, in the pane and on the page behind", async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const { notebook, stepTo } = openOne('salt-road');
		await typeName('The Silk Road');

		await save();

		expect(await screen.findByRole('region', { name: 'The Silk Road' })).toBeTruthy();
		expect(screen.getByRole('link', { name: /The Silk Road/ })).toBeTruthy();
		expect(screen.queryByText('The Salt Road')).toBeNull();
		expect(correctionsIn(notebook)).toEqual([['salt-road', { name: 'The Silk Road' }]]);
		await settled();
		await stepTo({ params: {}, route: PAGE });
		expect(await screen.findByRole('heading', { name: 'The Silk Road', level: 1 })).toBeTruthy();
	});

	it('shows both versions once someone else changed the name meanwhile, and saves the one that is chosen', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await typeName('Ember Shore');
		nameCampaign(notebook, 'Ember Bay', 'ember-coast');

		await save();

		const both = within(await screen.findByRole('dialog', { name: m.versions_name_heading() }));
		expect(both.getByText('Ember Bay')).toBeTruthy();
		expect(both.getByText('Ember Shore')).toBeTruthy();
		await fireEvent.click(both.getByRole('button', { name: m.versions_save() }));

		expect(await screen.findByRole('main', { name: 'Ember Shore' })).toBeTruthy();
		noSheet();
	});

	it('starts from the name that is newest to the admin, when their own campaigns were read again and the list was not', async () => {
		const notebook = withEmber();
		let isDown = false;
		const { asked } = openAt(notebook, { shown: 'salt-road' }, CAMPAIGNS, (name) =>
			name === ALL && isDown ? new Response(null, { status: 503 }) : undefined
		);
		await screen.findByRole('button', EDIT);
		nameCampaign(notebook, 'The Old Road', 'salt-road');
		isDown = true;
		asked.length = 0;
		returnToThePage();
		await settled();
		expect(asked).toContain('GET /api/campaigns');

		await edit();

		// The name of the read that a save goes by, and not of the list that is behind it.
		expect(here.nameField().value).toBe('The Old Road');
	});

	it('goes on with the name that was typed on the setup of the same campaign, and the other way round', async () => {
		const page = openOne('salt-road');
		await typeName('The Silk Road');
		await editOnSetup(page);
		expect(onSetup.nameField().value).toBe('The Silk Road');
		// Of its own, since the admin is part of this campaign.
		expect(numberField().value).toBe('1');
		await fireEvent.input(onSetup.nameField(), { target: { value: 'The Silver Road' } });

		await page.stepTo({ params: { shown: 'salt-road' }, route: CAMPAIGNS });
		await edit();

		expect(here.nameField().value).toBe('The Silver Road');
	});

	it('saves nothing while another number is typed on that setup, which stays there', async () => {
		const page = openOne('salt-road');
		await editOnSetup(page);
		await fireEvent.input(numberField(), { target: { value: '5' } });
		await page.stepTo({ params: { shown: 'salt-road' }, route: CAMPAIGNS });
		await typeName('The Silk Road');

		expect(here.button(m.correct_save()).disabled).toBe(true);
		expect(screen.getByText(new RegExp(m.one_campaign_number_typed()))).toBeTruthy();

		await editOnSetup(page);
		expect([onSetup.nameField().value, numberField().value]).toEqual(['The Silk Road', '5']);
		await page.stepTo({ params: { shown: 'salt-road' }, route: CAMPAIGNS });
		await edit();
		await fireEvent.click(here.button(m.sheet_cancel()));
		await vi.waitFor(noSheet);
		expect(keptKeys()).toEqual([]);
	});

	it('has what was typed again after the notebook was loaded anew', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await typeName('Ember Shore');
		cleanup();

		openOne('ember-coast', notebook);
		await edit();

		expect(here.nameField().value).toBe('Ember Shore');
	});

	it('takes the pencil away once the campaign is archived, and the sheet with nothing corrected in it', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await edit();
		notebook.othersCampaigns = [other('ember-coast', { name: 'Ember Coast', archived: true })];

		returnToThePage();

		await vi.waitFor(noSheet);
		expect(screen.getByText(m.campaign_archived())).toBeTruthy();
		expect(screen.queryByRole('button', EDIT)).toBeNull();
	});
});
