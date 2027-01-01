// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// A campaign's setup at its address: what it says, its lists too, that it follows a read, where it
// is not, when it has pencils and the buttons that add a list and archive the campaign, and Bring
// back. Correcting the name: correcting-campaign.svelte.test.ts, the number of the first session:
// correcting-first-session.svelte.test.ts, adding a list: adding-list.svelte.test.ts, correcting one:
// correcting-list.svelte.test.ts, moving one: moving-list.svelte.test.ts, and archiving:
// archiving-campaign.svelte.test.ts. What its route and frame share with the roster's, as when it
// goes, a Bring back that fails and what becomes of what was typed, ../roster/roster.svelte.test.ts
// checks there; moving between the screens in a browser: client/e2e/setup.spec.ts.

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	addSession,
	afterTwoSessions,
	nameCampaign,
	renumber,
	saltRoad,
	serving,
	setArchived
} from '../../../../tests/support/campaign.ts';
import { arrive, inSaltRoad, navigation, state } from '../../../../tests/support/navigation.ts';
import {
	answered,
	returnToThePage,
	setUp,
	settled,
	tearDown,
	zoe
} from '../../../../tests/support/page.ts';
import Page from '../../../../tests/support/PageInLayout.svelte';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const PAGE = '/[[campaign]]/[[entity]]';
const ROSTER = '/[[campaign]]/roster';
const SETUP = '/[[campaign]]/setup';

const showing = (route: string) => ({
	isOnRoster: route === ROSTER,
	isOnSetup: route === SETUP
});

/** The notebook loaded at an address, the Salt Road's setup unless told otherwise. */
function openAt(params = inSaltRoad(), route = SETUP, notebook = saltRoad()) {
	vi.stubGlobal('fetch', serving(notebook));
	state.page = { route: { id: route }, params };
	const props = { data: { version: answered, me: zoe }, params };
	const { rerender } = render(Page, { props: { ...props, ...showing(route) } });
	/** Follows a link to another screen of the campaign, as SvelteKit does. */
	const goTo = async (to: string) => {
		const from = state.page;
		state.page = { ...from, route: { id: to } };
		await rerender(showing(to));
		arrive({ from, type: 'link' });
	};
	return { goTo, notebook };
}

const setupScreen = () => screen.findByRole('main', { name: m.campaign_setup() });
/** The names of the lists under their heading, in their order. */
const listNames = () =>
	within(screen.getByRole('list', { name: m.campaign_lists() }))
		.getAllByRole('listitem')
		.map((row) => row.querySelector('p')?.textContent);

describe("a campaign's setup", { tags: ['medium'] }, () => {
	beforeEach(setUp);
	afterEach(tearDown);

	it('has the name, with a pencil, the number of the first session, the lists under a heading, each with a pencil, with what adds one, and what archives the campaign', async () => {
		openAt(inSaltRoad(), SETUP, afterTwoSessions());

		const shown = within(await setupScreen());

		// Once: the bar does not have it too.
		expect(shown.getAllByText('The Salt Road')).toHaveLength(1);
		expect(shown.getByText(m.campaign_first_session({ number: 1 }))).toBeTruthy();
		const headings = shown.getAllByRole('heading').map((each) => [each.tagName, each.textContent]);
		expect(headings).toEqual([
			['H1', m.campaign_setup()],
			['H2', m.campaign_lists()]
		]);
		const buttons = [
			m.screen_back(),
			m.campaign_edit(),
			m.list_move_up({ name: 'Quests' }),
			m.list_move_down({ name: 'Quests' }),
			m.list_edit({ name: 'Quests' }),
			m.list_move_up({ name: 'Places' }),
			m.list_move_down({ name: 'Places' }),
			m.list_edit({ name: 'Places' }),
			m.list_add(),
			m.campaign_archive()
		];
		expect(shown.getAllByRole('button')).toEqual(
			buttons.map((name) => shown.getByRole('button', { name }))
		);
		expect(document.title).toBe('Campaign setup · Whatshisname');
	});

	it('says which number the first session will have while there is none, and has once it is started', async () => {
		const { notebook } = openAt();
		await setupScreen();
		expect(screen.getByText(m.campaign_first_session_to_come({ number: 1 }))).toBeTruthy();
		addSession(notebook, '2026-12-23');

		returnToThePage();

		expect(await screen.findByText(m.campaign_first_session({ number: 1 }))).toBeTruthy();
		expect(screen.queryByText(m.campaign_first_session_to_come({ number: 1 }))).toBeNull();
	});

	it('has the name and the number that someone else gave it, once it is read again', async () => {
		const { notebook } = openAt(inSaltRoad(), SETUP, afterTwoSessions());
		await setupScreen();
		nameCampaign(notebook, 'The Silk Road');
		renumber(notebook, 0);

		returnToThePage();

		expect(await screen.findByText('The Silk Road')).toBeTruthy();
		expect(screen.getByText(m.campaign_first_session({ number: 0 }))).toBeTruthy();
		expect(screen.queryByText('The Salt Road')).toBeNull();
	});

	it('has the lists in use as someone else left them, once it is read again, and leaves the focus where it was', async () => {
		const { notebook } = openAt();
		await setupScreen();
		expect(listNames()).toEqual(['Quests', 'Places']);
		const pencil = screen.getByRole('button', { name: m.campaign_edit() });
		pencil.focus();
		const [quests, rumours, places] = notebook.lists;
		if (!quests || !rumours || !places) throw new Error('the Salt Road has three lists');
		notebook.lists = [
			{ ...rumours, place: 1, archived: false },
			{ ...places, place: 2, name: 'Harbours' },
			{ ...quests, id: 'ships', place: 3, name: 'Ships' },
			{ ...quests, place: 4, archived: true }
		];

		returnToThePage();

		await screen.findByText('Harbours');
		expect(listNames()).toEqual(['Rumours', 'Harbours', 'Ships']);
		expect(document.activeElement).toBe(pencil);
	});

	it("is linked in the menu of the campaign's page, after the roster, once that shows the campaign", async () => {
		openAt(inSaltRoad(), PAGE);
		const links = () =>
			[m.roster(), m.campaign_setup()].map((name) =>
				screen.queryByRole('link', { name, hidden: true })
			);
		expect(links()).toEqual([null, null]);

		await screen.findByRole('heading', { name: 'The Salt Road' });

		const [roster, setup] = links();
		expect(setup?.getAttribute('href')).toMatch(/\/salt-road\/setup$/);
		expect(setup && roster?.nextElementSibling === setup).toBe(true);
	});

	it.each([
		['of a campaign that is not theirs', { campaign: 'ember-coast' }],
		['without a campaign', {}]
	])('is not at an address %s, which says that nothing is there', async (_, params) => {
		openAt(params);

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		await settled();

		expect(screen.queryByRole('main', { name: m.campaign_setup() })).toBeNull();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it("reads again when the user comes from the roster, and Back puts the campaign's page in its place", async () => {
		const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
		const { goTo, notebook } = openAt(inSaltRoad(), ROSTER);
		await screen.findByRole('main', { name: m.roster() });
		await settled();
		nameCampaign(notebook, 'The Silk Road');
		await goTo(SETUP);
		const shown = within(await setupScreen());
		expect(await shown.findByText('The Silk Road')).toBeTruthy();

		await fireEvent.click(shown.getByRole('button', { name: m.screen_back() }));

		expect(goBack).not.toHaveBeenCalled();
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/salt-road$/), {
			replace: true
		});
	});
});

describe("an archived campaign's setup", { tags: ['medium'] }, () => {
	beforeEach(setUp);
	afterEach(tearDown);

	/** Opens it, and gives its `main` and Bring back too. */
	async function openArchived() {
		const notebook = afterTwoSessions();
		setArchived(notebook, true);
		const opened = openAt(inSaltRoad(), SETUP, notebook);
		const main = within(await setupScreen());
		const bringBack = main.getByRole('button', { name: m.campaign_bring_back() });
		return { ...opened, bringBack, main };
	}

	it('is there to read under the line that says so', async () => {
		const { main } = await openArchived();

		expect(main.getByText(m.campaign_archived())).toBeTruthy();
		expect(main.getByText('The Salt Road')).toBeTruthy();
		expect(main.getByText(m.campaign_first_session({ number: 1 }))).toBeTruthy();
		expect(listNames()).toEqual(['Quests', 'Places']);
		expect(
			main
				.getAllByRole('button')
				.map(({ ariaLabel, textContent }) => ariaLabel ?? textContent.trim())
		).toEqual([m.screen_back(), m.campaign_bring_back()]);
	});

	it('says that the campaign is in use again once Bring back worked', async () => {
		const { bringBack, main, notebook } = await openArchived();

		await fireEvent.click(bringBack);

		expect(await main.findByText(m.campaign_brought_back())).toBeTruthy();
		expect(main.queryByText(m.campaign_archived())).toBeNull();
		expect(main.getByRole('button', { name: m.campaign_edit() })).toBeTruthy();
		expect(notebook.campaigns.map(({ archived }) => archived)).toEqual([false]);
	});
});
