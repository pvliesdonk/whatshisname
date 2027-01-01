// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// An admin who changes the roster of a campaign that they opened from the list of every one: what is
// said of it and where, what is read after it, what it makes of the admin's own campaigns when it is
// about themselves, and what goes with a sheet that is open. What each sheet does by itself is the
// same as on a campaign's own roster: src/routes/[[campaign]]/roster/. The focus, and a sheet while
// the window gets wider or narrower: client/e2e/any-roster.spec.ts.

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
import { returnToThePage, settled } from '../../../../../tests/support/page.ts';
import { noSheet, sheetNamed } from '../../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../../tests/support/page-writing.ts';
import { campaignArchived, noSuchCampaign } from '../../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const EMBER = '/api/campaigns/ember-coast/members';
const SALT = '/api/campaigns/salt-road/members';
const member = (name: string, more: Partial<Member> = {}): Member => ({
	...{ id: name, name, user_id: null, waits_for: null, archived: false },
	...more
});
/** The Salt Road for an admin who is part of it, Ember Coast, which they are not part of, and Karst. */
function withOthers() {
	const notebook = forAdmin(
		other('ember-coast', { name: 'Ember Coast' }),
		other('karst', { name: 'Winter at Karst' })
	);
	notebook.othersMembers = {
		'ember-coast': [member('Bram', { user_id: 'user-bram' }), member('Koen', { archived: true })],
		karst: [member('Farah')]
	};
	return notebook;
}
type Instead = Parameters<typeof openAt>[3];
const openOne = (shown: string, instead?: Instead, notebook = withOthers()) =>
	openAt(notebook, { shown }, CAMPAIGNS, instead);
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const edit = sheetNamed(m.member_edit_heading());
const addition = sheetNamed(m.member_add());
/** Opens the sheet that adds a member, and types a name in it. */
async function typeToAdd(name: string): Promise<void> {
	await press(m.member_add());
	await fireEvent.input(addition.nameField(), { target: { value: name } });
}
/** What was done last, once it is said: under the screen, and not in it. */
async function saysDone(words: string): Promise<void> {
	const said = await screen.findByText(words);
	expect(screen.getByRole('main', { hidden: true }).contains(said)).toBe(false);
}
/** What the rows say, those of the archived members last. */
const rows = () =>
	screen
		.getAllByRole('listitem', { hidden: true })
		.map((row) => row.textContent.replaceAll(/\s+/g, ' ').trim());
/** Goes to the notebook's front page, and waits for the campaign with this name there, or for the page of who is in none. */
async function comesOutIn(
	{ stepTo }: Pick<ReturnType<typeof openAt>, 'stepTo'>,
	campaign: string | undefined
): Promise<void> {
	await settled();
	await stepTo({ params: {}, route: PAGE });
	if (campaign === undefined) {
		expect(await screen.findByRole('region', { name: m.in_no_campaign() })).toBeTruthy();
		return;
	}
	expect(await screen.findByRole('heading', { name: campaign, level: 1 })).toBeTruthy();
}

describe('changing the roster of any campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('adds a member, says so under the screen, and reads the list, the roster and who the admin is again', async () => {
		const { asked } = openOne('ember-coast');
		await typeToAdd('Noor');
		asked.length = 0;

		await fireEvent.click(addition.button(m.sheet_add()));

		await saysDone(m.member_added({ name: 'Noor' }));
		noSheet();
		await vi.waitFor(() => {
			expect(rows()[1]).toContain('Noor');
		});
		await settled();
		// Nothing that the group wrote: what follows is of the admin's own campaign.
		const ofEmber = asked.filter((name) => name.includes('/ember-coast/'));
		expect(ofEmber).toEqual([`POST ${EMBER}`, `GET ${EMBER}`]);
		expect(asked).toContain(ALL);
		expect(asked).toContain('GET /api/campaigns');
	});

	it('corrects, archives and brings back one, each in the place of what was said before', async () => {
		openOne('ember-coast');
		await press(m.member_edit({ name: 'Bram' }));
		await fireEvent.input(edit.nameField(), { target: { value: 'Bram V.' } });
		await fireEvent.click(edit.button(m.correct_save()));
		await vi.waitFor(() => {
			expect(rows()[0]).toContain('Bram V.');
		});

		await press(m.member_edit({ name: 'Bram V.' }));
		await fireEvent.click(edit.button(m.member_archive()));
		await saysDone(m.member_archived({ name: 'Bram V.' }));
		await press(m.member_bring_back_name({ name: 'Koen' }));

		await saysDone(m.member_in_use({ name: 'Koen' }));
		expect(screen.queryByText(m.member_archived({ name: 'Bram V.' }))).toBeNull();
		expect(rows()).toEqual([`Koen · ${m.member_no_user()}`, `Bram V. ${m.member_bring_back()}`]);
	});

	it('becomes only to read once the server says that the campaign is archived', async () => {
		const { notebook } = openOne('ember-coast', (name) =>
			name.startsWith('PATCH') ? campaignArchived() : undefined
		);
		await screen.findByText(/Koen/);
		notebook.othersCampaigns = notebook.othersCampaigns.map((each) => ({
			...each,
			archived: true
		}));

		await press(m.member_bring_back_name({ name: 'Koen' }));

		expect(await screen.findByText(m.campaign_archived())).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.member_add() })).toBeNull();
		expect(
			screen.queryByRole('button', { name: m.member_bring_back_name({ name: 'Koen' }) })
		).toBeNull();
	});

	it('takes a sheet with nothing typed in it away once a read finds the campaign archived', async () => {
		const { notebook } = openOne('ember-coast');
		await press(m.member_add());
		notebook.othersCampaigns = notebook.othersCampaigns.map((each) => ({
			...each,
			archived: true
		}));

		returnToThePage();

		await vi.waitFor(noSheet);
		expect(screen.getByText(m.campaign_archived())).toBeTruthy();
	});

	describe('about yourself', () => {
		/** Archives Zoë, who is the admin, as the sheet of her member and the question after it do. */
		async function archiveYourself(): Promise<void> {
			await press(m.member_edit({ name: 'Zoë' }));
			await fireEvent.click(edit.button(m.member_archive()));
			await fireEvent.click(sheetNamed(m.member_archive_yourself()).button(m.member_archive()));
		}

		it.each([
			['here', 'salt-road'],
			['under another campaign that was opened meanwhile', 'karst']
		])(
			'has nothing of the campaign behind this screen any more when it ends %s, also while the campaigns cannot be read',
			async (_, shown) => {
				const held = Promise.withResolvers<undefined>();
				let isDown = false;
				const { stepTo } = openOne('salt-road', (name) => {
					if (name.startsWith('PATCH')) return held.promise;
					return isDown && name === 'GET /api/campaigns'
						? new Response(null, { status: 503 })
						: undefined;
				});
				await archiveYourself();
				await stepTo({ params: { shown }, route: CAMPAIGNS }, { type: 'popstate', delta: -1 });
				await settled();
				isDown = true;

				held.resolve(undefined);
				await settled();
				await stepTo({ params: {}, route: PAGE });

				await screen.findByRole('button', { name: m.campaign_try_again() });
				await settled();
				expect(screen.queryByText('The Salt Road')).toBeNull();
			}
		);

		it('stays after archiving, says so, and has the campaign gone from your own', async () => {
			const page = openOne('salt-road');
			await press(m.member_edit({ name: 'Zoë' }));
			await fireEvent.click(edit.button(m.member_archive()));
			const question = sheetNamed(m.member_archive_yourself());
			const about = m.member_archive_yourself_about_admin({ campaign: 'The Salt Road' });
			expect(question.sheet().getByText(about)).toBeTruthy();
			page.asked.length = 0;

			await fireEvent.click(question.button(m.member_archive()));

			await saysDone(m.member_archived({ name: 'Zoë' }));
			noSheet();
			expect(await screen.findByText(m.one_campaign_not_part())).toBeTruthy();
			expect(rows()).toEqual([
				`Joost · ${m.member_no_user()}`,
				`Zoë · ${m.member_you()} ${m.member_bring_back()}`
			]);
			expect(screen.getByRole('main', { name: 'The Salt Road' })).toBeTruthy();
			await settled();
			const after = page.asked.slice(page.asked.findIndex((name) => name.startsWith('PATCH')) + 1);
			expect(after.toSorted()).toEqual(
				[ALL, 'GET /api/campaigns', `GET ${SALT}`, 'GET /api/me'].toSorted()
			);
			await comesOutIn(page, undefined);
		});

		it('stays after unlinking, in the sheet, and has the campaign gone from your own', async () => {
			const page = openOne('salt-road');
			await press(m.member_edit({ name: 'Zoë' }));
			await vi.waitFor(() => edit.button(m.member_unlink_name()));
			await fireEvent.click(edit.button(m.member_unlink_name()));
			const question = sheetNamed(m.member_unlink_yourself());

			await fireEvent.click(question.button(m.member_unlink()));

			expect(await screen.findByText(m.member_unlinked({ name: 'Zoë' }))).toBeTruthy();
			expect(edit.button(m.member_choose_user_name())).toBeTruthy();
			await vi.waitFor(() => {
				expect(screen.getByText(m.one_campaign_not_part())).toBeTruthy();
			});
			expect(rows()[1]).toBe(`Zoë · ${m.member_no_user()}`);
			await comesOutIn(page, undefined);
		});

		it('has the campaign among your own again once you brought yourself back', async () => {
			const notebook = withOthers();
			notebook.campaigns = [];
			notebook.othersMembers['ember-coast'] = [
				member('Zoë', { id: 'zoe', user_id: notebook.user.id, archived: true })
			];
			const page = openOne('ember-coast', undefined, notebook);
			expect(await screen.findByText(m.one_campaign_not_part())).toBeTruthy();

			await press(m.member_bring_back_name({ name: 'Zoë' }));

			await saysDone(m.member_in_use({ name: 'Zoë' }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.one_campaign_not_part())).toBeNull();
			});
			await comesOutIn(page, 'Ember Coast');
		});

		it('goes by the rows in what stands over them, also when the roster cannot be read again', async () => {
			const notebook = withOthers();
			notebook.othersMembers['ember-coast'] = [
				member('Zoë', { id: 'zoe', user_id: notebook.user.id, archived: true })
			];
			let reads = 0;
			const fails = (name: string) =>
				name === `GET ${EMBER}` && ++reads > 1 ? new Response(null, { status: 503 }) : undefined;
			openOne('ember-coast', fails, notebook);
			const over = () =>
				[m.all_campaigns_no_members(), m.one_campaign_not_part()].filter((words) =>
					screen.queryByText(words)
				);
			await screen.findByText(m.one_campaign_not_part());
			expect(over()).toHaveLength(2);

			await press(m.member_bring_back_name({ name: 'Zoë' }));

			expect(await screen.findByText(new RegExp(m.all_campaigns_behind()))).toBeTruthy();
			expect(over()).toEqual([]);
		});

		it('comes back into the campaign that was open, after leaving it here', async () => {
			const page = openOne('salt-road');
			await archiveYourself();
			await saysDone(m.member_archived({ name: 'Zoë' }));

			await press(m.member_bring_back_name({ name: 'Zoë' }));

			await saysDone(m.member_in_use({ name: 'Zoë' }));
			await comesOutIn(page, 'The Salt Road');
		});

		it('has the campaign among your own once you added yourself', async () => {
			const notebook = withOthers();
			notebook.campaigns = [];
			const page = openOne('ember-coast', undefined, notebook);
			await typeToAdd('Zoë');
			await fireEvent.click(addition.button(m.member_choose_user_name()));
			const picker = within(
				await screen.findByRole('dialog', { name: m.users_heading({ name: 'Zoë' }) })
			);
			await fireEvent.click(await picker.findByRole('button', { name: /zoe/ }));

			await fireEvent.click(addition.button(m.sheet_add()));

			await saysDone(m.member_added({ name: 'Zoë' }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.one_campaign_not_part())).toBeNull();
			});
			await comesOutIn(page, 'Ember Coast');
		});
	});

	it('takes the sheet away with all that was read once the admin is one no more', async () => {
		const { notebook } = openOne('ember-coast');
		await typeToAdd('Noor');
		notebook.user = { ...notebook.user, is_admin: false };

		returnToThePage();

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noSheet();
		expect(screen.queryByText(/Bram|Ember Coast/)).toBeNull();
	});

	it('does so too when a save finds that out, and keeps what was typed', async () => {
		const { notebook, stepTo } = openOne('ember-coast', (name) =>
			name.startsWith('POST') ? noSuchCampaign() : undefined
		);
		await typeToAdd('Noor');
		notebook.user = { ...notebook.user, is_admin: false };

		await fireEvent.click(addition.button(m.sheet_add()));

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noSheet();
		notebook.user = { ...notebook.user, is_admin: true };
		returnToThePage();
		await stepTo({ params: { shown: 'ember-coast' }, route: CAMPAIGNS });
		await press(m.member_add());
		expect(addition.nameField().value).toBe('Noor');
	});

	it('keeps what was typed for the campaign it was typed for', async () => {
		const { stepTo } = openOne('ember-coast');
		await typeToAdd('Noor');

		await stepTo({ params: { shown: 'karst' }, route: CAMPAIGNS }, { type: 'popstate', delta: -1 });

		await screen.findByText(/Farah/);
		noSheet();
		await press(m.member_add());
		expect(addition.nameField().value).toBe('');
	});

	it('says nothing under another campaign of what ends after that was opened, and reads what shows again', async () => {
		const held = Promise.withResolvers<undefined>();
		const { asked, notebook, stepTo } = openOne('salt-road', (name) =>
			name.startsWith('PATCH') ? held.promise : undefined
		);
		await press(m.member_edit({ name: 'Zoë' }));
		await fireEvent.click(edit.button(m.member_archive()));
		await fireEvent.click(sheetNamed(m.member_archive_yourself()).button(m.member_archive()));
		await settled();
		await stepTo({ params: { shown: 'karst' }, route: CAMPAIGNS }, { type: 'popstate', delta: -1 });
		await screen.findByText(/Farah/);
		asked.length = 0;

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(asked).toContain('GET /api/campaigns/karst/members');
		});
		await settled();
		expect(notebook.campaigns).toEqual([]);
		expect(asked).toContain(ALL);
		expect(screen.queryByText(m.member_archived({ name: 'Zoë' }))).toBeNull();
		await comesOutIn({ stepTo }, undefined);
	});
});
