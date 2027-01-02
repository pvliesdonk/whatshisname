// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// An admin who makes a campaign from the list of every one: what opens once it is made and where Back
// leads from there, what is said when the list could not be read after it, what becomes of it when the
// admin went elsewhere meanwhile, and what the sheet still has when it opens again. What the sheet
// itself says and sends: src/lib/make-campaign.test.ts and src/lib/view/MakeCampaignSheet.svelte.test.ts.
// The focus, the picker over the sheet, a double tap and a window that gets wider or narrower:
// client/e2e/making-campaign.spec.ts.

import { fireEvent, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { logInAsJoost, serving, type Notebook } from '../../../../../tests/support/campaign.ts';
import {
	ALL,
	CAMPAIGNS,
	forAdmin,
	openAt,
	other,
	PAGE
} from '../../../../../tests/support/every-campaign.ts';
import { madeIn } from '../../../../../tests/support/making-campaigns.ts';
import { mediaQueries } from '../../../../../tests/support/media.ts';
import { navigation } from '../../../../../tests/support/navigation.ts';
import { notSaved, returnToThePage, settled } from '../../../../../tests/support/page.ts';
import { noSheet, sheetNamed } from '../../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../../tests/support/page-writing.ts';
import { notAnAdmin } from '../../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const MAKE = 'POST /api/campaigns';
const LIST = { params: {}, route: CAMPAIGNS };
type Instead = Parameters<typeof openAt>[3];

const withEmber = () => forAdmin(other('ember-coast', { name: 'Ember Coast' }));
function emptyNotebook(): Notebook {
	const notebook = forAdmin();
	notebook.campaigns = [];
	return notebook;
}
const openList = (notebook = withEmber(), instead?: Instead) =>
	openAt(notebook, {}, CAMPAIGNS, instead);
const sheet = sheetNamed(m.make_campaign_heading());
const campaignField = () =>
	sheetNamed(m.make_campaign_heading(), m.make_campaign_name()).nameField();
const openSheet = async () =>
	fireEvent.click(await screen.findByRole('button', { name: m.campaign_make() }));
/** Opens the sheet and types both names and a username to wait for. */
async function typeAll(name = 'Low Tide', username = 'noor'): Promise<void> {
	await openSheet();
	await fireEvent.input(campaignField(), { target: { value: name } });
	await fireEvent.input(sheet.nameField(), { target: { value: 'Noor' } });
	await fireEvent.click(sheet.button(m.member_choose_user_name()));
	await fireEvent.input(await screen.findByRole('textbox', { name: m.users_typed() }), {
		target: { value: username }
	});
	await fireEvent.click(await screen.findByRole('button', { name: m.users_wait({ username }) }));
}
const send = () => fireEvent.click(sheet.button(m.make_campaign_make()));
const down = () => new Response(null, { status: 503 });
const main = (name: string) => screen.findByRole('main', { name });
/** Where `goto` was asked to lead. */
const wentTo = () =>
	navigation.goto.mock.calls.map(([to]: unknown[]) => String(to).split('/').slice(1).join('/'));
const OPENED = 'campaigns/made-campaign-0';

describe('making a campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('opens the new one once the list has it, one step on from there', async () => {
		const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
		const { asked, notebook } = openList();
		await typeAll();
		asked.length = 0;

		await send();

		await main('Low Tide');
		noSheet();
		expect(await screen.findByText(/Noor/)).toBeTruthy();
		expect(madeIn(notebook)).toEqual([['Low Tide', 'Noor', 'noor']]);
		expect(asked).toEqual(expect.arrayContaining([MAKE, ALL, 'GET /api/campaigns']));
		expect(screen.queryByText(m.campaign_made({ name: 'Low Tide' }))).toBeNull();
		await fireEvent.click(screen.getByRole('button', { name: m.one_campaign_back() }));
		expect(back).toHaveBeenCalledOnce();
		expect(wentTo()).toEqual([OPENED]);
	});

	it('counts as a step for the Back beside the list, which leads past it', async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const go = vi.spyOn(history, 'go').mockImplementation(() => undefined);
		const { stepTo } = openAt(withEmber(), {}, PAGE);
		await stepTo(LIST);
		await typeAll();

		await send();

		await screen.findByRole('region', { name: 'Low Tide' });
		await settled();
		await fireEvent.click(screen.getByRole('button', { name: m.screen_back() }));
		expect(go).toHaveBeenCalledWith(-2);
	});

	it('has the new one among the campaigns of an admin who is its first member, who had none', async () => {
		const notebook = emptyNotebook();
		const { stepTo } = openList(notebook);
		await openSheet();
		await fireEvent.input(campaignField(), { target: { value: 'Low Tide' } });
		await fireEvent.input(sheet.nameField(), { target: { value: 'Zoë' } });
		await fireEvent.click(sheet.button(m.member_choose_user_name()));
		await fireEvent.click(await screen.findByRole('button', { name: /^Zoë/ }));
		await send();
		await main('Low Tide');
		await settled();

		await stepTo({ params: {}, route: PAGE });

		expect(await screen.findByRole('heading', { name: 'Low Tide', level: 1 })).toBeTruthy();
	});

	it('says that it was made where the list cannot be read, until Try again reads it and opens it', async () => {
		let isDown = false;
		openList(withEmber(), (name) => (isDown && name === ALL ? down() : undefined));
		await typeAll();
		isDown = true;

		await send();

		const said = await screen.findByText(m.campaign_made({ name: 'Low Tide' }));
		noSheet();
		expect(screen.getByRole('main').contains(said)).toBe(false);
		expect(wentTo()).toEqual([]);

		isDown = false;
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_try_again() }));

		await main('Low Tide');
		expect(screen.queryByText(m.campaign_made({ name: 'Low Tide' }))).toBeNull();
	});

	it.each([
		[
			'opened another campaign',
			async ({ stepTo }: ReturnType<typeof openAt>) =>
				stepTo({ params: { shown: 'ember-coast' }, route: CAMPAIGNS })
		],
		['opened the sheet again', openSheet]
	])('does not open it once the admin %s', async (_, goOn) => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		let isDown = false;
		const page = openList(withEmber(), (name) => (isDown && name === ALL ? down() : undefined));
		await typeAll();
		isDown = true;
		await send();
		await screen.findByText(m.campaign_made({ name: 'Low Tide' }));

		await goOn(page);
		isDown = false;
		returnToThePage();

		await screen.findByRole('link', { name: /Low Tide/, hidden: true });
		await settled();
		expect(wentTo()).toEqual([]);
		expect(screen.queryByText(m.campaign_made({ name: 'Low Tide' }))).toBeNull();
	});

	it('has the next screen read what became of a try that outlasts this one', async () => {
		const held = Promise.withResolvers<undefined>();
		const notebook = emptyNotebook();
		const { stepTo } = openList(notebook, (name) => (name === MAKE ? held.promise : undefined));
		await openSheet();
		await fireEvent.input(campaignField(), { target: { value: 'Low Tide' } });
		await fireEvent.input(sheet.nameField(), { target: { value: 'Zoë' } });
		await fireEvent.click(sheet.button(m.member_choose_user_name()));
		await fireEvent.click(await screen.findByRole('button', { name: /^Zoë/ }));
		await send();
		await stepTo({ params: {}, route: PAGE }, { type: 'popstate', delta: -1 });
		await screen.findByRole('region', { name: m.in_no_campaign() });

		held.resolve(undefined);

		expect(await screen.findByRole('heading', { name: 'Low Tide', level: 1 })).toBeTruthy();
		expect(wentTo()).not.toContain(OPENED);
	});

	it('opens again on what was typed, until Cancel throws that away', async () => {
		openList();
		await typeAll();
		screen.getByRole<HTMLDialogElement>('dialog').close();
		await vi.waitFor(noSheet);

		await openSheet();
		expect([campaignField().value, sheet.nameField().value]).toEqual(['Low Tide', 'Noor']);
		await fireEvent.click(sheet.button(m.sheet_cancel()));
		await vi.waitFor(noSheet);
		await openSheet();

		expect([campaignField().value, sheet.nameField().value]).toEqual(['', '']);
	});

	it('makes no second campaign by a retry after the page was loaded again', async () => {
		let isLost = true;
		const notebook = withEmber();
		const losing: Instead = async (name, request) => {
			if (name !== MAKE || !isLost) return undefined;
			isLost = false;
			await serving(notebook)(request);
			throw new TypeError('connection lost');
		};
		openList(notebook, losing);
		await typeAll();
		await send();
		await sheet.says(notSaved(m.server_unreachable()));

		openList(notebook);
		await screen.findByText('Ember Coast');
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		await openSheet();
		await sheet.says(notSaved(m.not_saved_unconfirmed_yet()));
		const retry = sheet.button(m.sheet_retry());
		expect(retry.disabled).toBe(true);
		// The username that the browser kept stands there for half a second first.
		vi.advanceTimersByTime(500);
		await vi.waitFor(() => {
			expect(retry.disabled).toBe(false);
		});
		await fireEvent.click(retry);

		await main('Low Tide');
		expect(madeIn(notebook)).toEqual([['Low Tide', 'Noor', 'noor']]);
	});

	it('has the server say who the first member is that the browser kept', async () => {
		const notebook = withEmber();
		openList(notebook);
		await openSheet();
		await fireEvent.click(sheet.button(m.member_choose_user_name()));
		await fireEvent.click(await screen.findByRole('button', { name: /^Zoë/ }));

		openList(notebook);
		await openSheet();

		expect(await sheet.sheet().findByText(/Zoë is linked/)).toBeTruthy();
	});

	it('goes, with its sheet, when the server says that the user is an admin no more', async () => {
		const { notebook } = openList(withEmber(), (name) =>
			name === MAKE ? notAnAdmin() : undefined
		);
		await typeAll();
		notebook.user = { ...notebook.user, is_admin: false };

		await send();

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noSheet();
	});

	it('goes too when the users to choose from are refused for that', async () => {
		const { notebook } = openList();
		await openSheet();
		notebook.user = { ...notebook.user, is_admin: false };

		await fireEvent.click(sheet.button(m.member_choose_user_name()));

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noSheet();
	});

	it('says no more that someone else is logged in once the admin is again', async () => {
		const { notebook } = openList();
		await typeAll();
		const admin = { ...notebook.user };
		logInAsJoost(notebook);
		await send();
		await sheet.says(notSaved(m.not_saved_another_user()));
		notebook.user = admin;

		returnToThePage();

		await vi.waitFor(() => {
			expect(sheet.sheet().queryByText(new RegExp(m.not_saved_another_user()))).toBeNull();
		});
		expect(campaignField().value).toBe('Low Tide');
	});

	describe('two taps in a row on one place', () => {
		/** Taps this as a finger does, at one place each time, and tells whether the tap reached it. */
		const tap = (element: HTMLElement) =>
			fireEvent.click(element, { detail: 1, clientX: 40, clientY: 700, cancelable: true });

		it('have the second do nothing after one in the sheet, also where that closed it', async () => {
			openList();
			await typeAll();

			expect(await tap(sheet.button(m.sheet_cancel()))).toBe(true);
			noSheet();

			expect(await tap(screen.getByRole('link', { name: /Ember Coast/ }))).toBe(false);
		});

		it('are two on Back', async () => {
			openList();
			const back = await screen.findByRole('button', { name: m.screen_back() });

			expect([await tap(back), await tap(back)]).toEqual([true, true]);
		});
	});

	it('gives the focus to the screen when a read brings a campaign into the empty notebook', async () => {
		const notebook = emptyNotebook();
		openList(notebook);
		(await screen.findByRole('button', { name: m.campaign_make() })).focus();
		notebook.othersCampaigns = [other('Ember Coast')];

		returnToThePage();

		await screen.findByText('Ember Coast');
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});
});
