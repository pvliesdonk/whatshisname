// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// A campaign's roster at its address: when it shows and when the campaign's page has its place, when
// it reads again, where Back leads, and what becomes of what was typed. What each row says:
// src/lib/view/Roster.svelte.test.ts; moving between the two in a browser: client/e2e/roster.spec.ts.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	leaveForLowTide,
	logInAsJoost,
	saltRoad,
	servingBoth,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import {
	arrive,
	inSaltRoad,
	leaveForAddress,
	navigation,
	state,
	type Place
} from '../../../../tests/support/navigation.ts';
import Page from '../../../../tests/support/PageInLayout.svelte';
import {
	answered,
	keptKeys,
	returnToThePage,
	settled,
	withJournal,
	zoe
} from '../../../../tests/support/page.ts';
import {
	field,
	press,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../../tests/support/page-writing.ts';
import { refused } from '../../../../tests/support/storage.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const PAGE = '/[[campaign]]/[[entity]]';
const ROSTER = '/[[campaign]]/roster';

/** The Salt Road with an archived member too. */
function withArchivedMember(): Notebook {
	const notebook = withJournal();
	notebook.members.push({
		id: 'ruben',
		name: 'Ruben',
		user_id: null,
		waits_for: null,
		archived: true
	});
	return notebook;
}

/**
 * The notebook loaded at an address, the Salt Road's roster unless told otherwise, for a user who is
 * part of Low Tide too, and what is asked of the server. While `server.down` is true it answers nothing.
 */
function openAt(params: Place['params'] = inSaltRoad(), route = ROSTER) {
	const [notebook, lowTide] = [withArchivedMember(), saltRoad()];
	leaveForLowTide(lowTide);
	const server: { down: boolean; held?: Promise<undefined>; asked: string[] } = {
		down: false,
		asked: []
	};
	const answer = servingBoth(notebook, lowTide, (path, { method }) => {
		server.asked.push(`${method} ${path}`);
		return server.down ? new Response(null, { status: 503 }) : undefined;
	});
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method !== 'GET') await server.held;
		return answer(request);
	});
	state.page = { route: { id: route }, params };
	const props = { data: { version: answered, me: zoe }, params };
	const { rerender } = render(Page, { props: { ...props, isOnRoster: route === ROSTER } });
	/** Goes to another address, as SvelteKit does. */
	const stepTo = async (
		to: { params?: Place['params']; route: string },
		by: { type: string; delta?: number } = { type: 'link' }
	) => {
		const from = state.page;
		const next = to.params ?? inSaltRoad();
		leaveForAddress(next, by.type);
		state.page = { route: { id: to.route }, params: next };
		await rerender({ params: next, isOnRoster: to.route === ROSTER });
		arrive({ from, ...by });
	};
	const reads = () => server.asked.filter((each) => each === 'GET /api/campaigns').length;
	return { lowTide, notebook, reads, server, stepTo };
}

/** The roster's screen, once it is there. */
const rosterScreen = () => screen.findByRole('main', { name: m.roster() });
const noRoster = () => {
	expect(screen.queryByRole('main', { name: m.roster() })).toBeNull();
	for (const name of ['Joost', 'Ruben']) expect(screen.queryByText(new RegExp(name))).toBeNull();
};
const back = async () =>
	fireEvent.click(within(await rosterScreen()).getByRole('button', { name: m.screen_back() }));

describe("a campaign's roster", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the members, and the archived ones apart, under the name of the campaign', async () => {
		openAt();

		const shown = within(await rosterScreen());

		expect(shown.getByText('The Salt Road')).toBeTruthy();
		expect(shown.getByText(m.roster_about())).toBeTruthy();
		const texts = (list: HTMLElement | undefined) =>
			list &&
			within(list)
				.getAllByRole('listitem')
				.map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
		const [inUse, archived] = shown.getAllByRole('list');
		expect(texts(inUse)).toEqual(['Joost · No user linked', 'Zoë · You']);
		expect(texts(archived)).toEqual([`Ruben · No user linked ${m.member_bring_back()}`]);
		expect(shown.getByRole('heading', { level: 2, name: m.roster_archived() })).toBeTruthy();
		expect(document.title).toBe('Roster · Whatshisname');
	});

	it('has no heading for archived members without any', async () => {
		const { notebook } = openAt();
		notebook.members.pop();

		await rosterScreen();

		expect(screen.queryByRole('heading', { name: m.roster_archived() })).toBeNull();
	});

	it("is linked in the menu of the campaign's page, once that shows the campaign", async () => {
		openAt(inSaltRoad(), PAGE);
		const link = () => screen.queryByRole('link', { name: m.roster(), hidden: true });
		expect(link()).toBeNull();

		await screen.findByRole('heading', { name: 'The Salt Road' });

		expect(link()?.getAttribute('href')).toMatch(/\/salt-road\/roster$/);
	});

	it('takes the focus as it opens, also from Try again', async () => {
		const { server } = openAt();
		server.down = true;
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		noRoster();
		again.focus();
		server.down = false;

		await fireEvent.click(again);

		const main = await rosterScreen();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(main);
		});
	});

	it.each([
		['of a campaign that is not theirs', { campaign: 'ember-coast' }],
		['without a campaign', {}]
	])('is not at an address %s, which says that nothing is there', async (_, params) => {
		openAt(params);

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		await settled();

		noRoster();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it('goes at once when the user turns out to be put out of the campaign', async () => {
		const { notebook } = openAt();
		await rosterScreen();
		notebook.campaigns = [];

		returnToThePage();

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noRoster();
		expect(document.activeElement).toBe(screen.getByRole('main'));
	});

	it('goes for a user who is part of no campaign any more, and tells them so', async () => {
		const { lowTide, notebook } = openAt();
		await rosterScreen();
		notebook.campaigns = [];
		lowTide.campaigns = [];

		returnToThePage();

		expect(await screen.findByText(m.in_no_campaign())).toBeTruthy();
		noRoster();
	});

	it('stays when the login ends by itself, and goes when the user logged out', async () => {
		openAt();
		await rosterScreen();

		login.ended = true;
		flushSync();
		expect(screen.getByRole('main', { name: m.roster() })).toBeTruthy();

		login.loggedOut = true;
		flushSync();
		noRoster();
	});

	it("says You at another user's member once another tab logged in as them", async () => {
		const { notebook } = openAt();
		await rosterScreen();
		logInAsJoost(notebook);

		returnToThePage();

		await vi.waitFor(() => {
			const [first] = screen.getAllByRole('listitem');
			expect(first?.textContent).toMatch(/Joost\s+· You/);
		});
	});

	it('reads again when the user comes to it, and once as the page is shown again', async () => {
		const { notebook, reads, stepTo } = openAt(inSaltRoad(), PAGE);
		await screen.findByRole('heading', { name: 'The Salt Road' });
		await settled();
		const before = reads();
		notebook.members = notebook.members.map((each) => ({ ...each, name: `${each.name} the Bold` }));

		await stepTo({ route: ROSTER });

		expect(await screen.findByText(/Joost the Bold/)).toBeTruthy();
		expect(reads()).toBe(before + 1);
		returnToThePage();
		await settled();
		expect(reads()).toBe(before + 2);
	});

	it('does not read once the login has ended', async () => {
		const { reads, stepTo } = openAt(inSaltRoad(), PAGE);
		await screen.findByRole('heading', { name: 'The Salt Road' });
		await settled();
		login.ended = true;
		const before = reads();

		await stepTo({ route: ROSTER });
		await rosterScreen();
		returnToThePage();
		await settled();

		expect(reads()).toBe(before);
	});

	it('says that it may be behind when it could not be read again, until Try again reads it', async () => {
		const { server } = openAt();
		const main = await rosterScreen();
		server.down = true;
		returnToThePage();
		await screen.findByText(new RegExp(m.campaign_behind()));
		const again = screen.getByRole('button', { name: m.campaign_try_again() });
		again.focus();
		server.down = false;

		await fireEvent.click(again);

		await vi.waitFor(() => {
			expect(screen.queryByText(new RegExp(m.campaign_behind()))).toBeNull();
			expect(document.activeElement).toBe(main);
		});
	});

	it.each([
		['a link on its lists', undefined, { type: 'link' }],
		['a link beside an open panel', 'inn', { type: 'link' }],
		["the browser's Forward", undefined, { type: 'popstate', delta: 1 }]
	])(
		"goes back in the history after %s led here from the campaign's page",
		async (_, entity, by) => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo } = openAt(inSaltRoad(entity), PAGE);
			await screen.findByRole('heading', { name: 'The Salt Road', hidden: true });
			await stepTo({ route: ROSTER }, by);

			await back();

			expect(goBack).toHaveBeenCalledOnce();
			expect(navigation.goto).not.toHaveBeenCalled();
		}
	);

	it.each([
		['as the notebook opened', undefined, { type: 'enter' }],
		["by the browser's Back", inSaltRoad(), { type: 'popstate', delta: -1 }],
		["from another campaign's page", { campaign: 'low-tide' }, { type: 'popstate', delta: 1 }]
	])("puts the campaign's page in its place when it was reached %s", async (_, before, by) => {
		const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
		const { stepTo } = openAt(before ?? inSaltRoad(), before ? PAGE : ROSTER);
		await settled();
		if (before) await stepTo({ route: ROSTER }, by);

		await back();

		expect(goBack).not.toHaveBeenCalled();
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/salt-road$/), {
			replace: true
		});
	});

	it('leaves a text that is typed where it was, in a browser that keeps nothing', async () => {
		vi.stubGlobal('localStorage', { getItem: refused, setItem: refused, removeItem: refused });
		const { stepTo } = openAt(inSaltRoad('inn'), PAGE);
		await type('Dark by nine.');

		await stepTo({ route: ROSTER });
		await rosterScreen();
		returnToThePage();
		await settled();
		await stepTo({ route: PAGE, params: inSaltRoad('inn') }, { type: 'popstate', delta: -1 });

		expect((await field()).value).toBe('Dark by nine.');
	});

	it('lets a save that is under way end, and does not go to its entity', async () => {
		const held = Promise.withResolvers<undefined>();
		const { notebook, server, stepTo } = openAt(inSaltRoad('inn'), PAGE);
		await type('Dark by nine.');
		server.held = held.promise;
		await press(m.bar_send());
		await stepTo({ route: ROSTER });
		await rosterScreen();

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		expect(notebook.journals['inn']?.at(-1)?.text).toContain('Dark by nine.');
		expect(screen.getByRole('main', { name: m.roster() })).toBeTruthy();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it('stays when the notebook opens on it after a text was typed elsewhere', async () => {
		openAt(inSaltRoad('inn'), PAGE);
		await type('Dark by nine.');
		cleanup();

		openAt();

		await rosterScreen();
		await settled();
		expect(keptKeys()).not.toEqual([]);
		expect(navigation.goto).not.toHaveBeenCalled();
	});
});

describe("an archived campaign's roster", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	/** Opens it, has a read find the campaign archived, and gives Bring back too. */
	async function openArchived() {
		const opened = openAt();
		const main = await rosterScreen();
		setArchived(opened.notebook, true);
		returnToThePage();
		const button = await within(main).findByRole('button', { name: m.campaign_bring_back() });
		return { ...opened, button, main };
	}

	it('has the same members under the line that says so', async () => {
		const { main } = await openArchived();

		expect(within(main).getByText(m.campaign_archived())).toBeTruthy();
		expect(within(main).getAllByRole('listitem')).toHaveLength(3);
	});

	it('says that the campaign is in use again once Bring back worked, and has the focus', async () => {
		const { button, main, notebook } = await openArchived();
		button.focus();

		await fireEvent.click(button);

		const said = await within(main).findByText(m.campaign_brought_back());
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(within(main).queryByText(m.campaign_archived())).toBeNull();
		expect(notebook.campaigns.map(({ archived }) => archived)).toEqual([false]);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(main);
		});
	});

	it('no longer says so once it is archived again', async () => {
		const { button, main, notebook } = await openArchived();
		await fireEvent.click(button);
		await within(main).findByText(m.campaign_brought_back());
		await settled();
		setArchived(notebook, true);

		returnToThePage();

		await within(main).findByText(m.campaign_archived());
		expect(within(main).queryByText(m.campaign_brought_back())).toBeNull();
	});

	it('says why Bring back failed', async () => {
		const { button, main, server } = await openArchived();
		server.down = true;

		await fireEvent.click(button);

		expect(await within(main).findByText(/503/)).toBeTruthy();
	});

	it("has the campaign's page show what became of Bring back that ended after the user left", async () => {
		const held = Promise.withResolvers<undefined>();
		const { button, server, stepTo } = await openArchived();
		server.held = held.promise;
		await fireEvent.click(button);
		await stepTo({ route: PAGE });
		await screen.findByText(m.campaign_archived());

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(screen.queryByText(m.campaign_archived())).toBeNull();
		});
		expect(await screen.findByRole('button', { name: m.add_entity() })).toBeTruthy();
	});
});
