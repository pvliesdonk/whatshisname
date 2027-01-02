// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Every campaign of the notebook at its address, for an admin: to whom it shows and what has its
// place for anyone else, who has a way to it, what it says, what it asks the server and when, and
// where Back leads. What a row says of the members: src/lib/view/how-many-members.test.ts; how the
// reads follow each other: src/lib/every-campaign.test.ts; where all of it stands:
// client/e2e/all-campaigns.spec.ts.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CampaignForAdmin } from '#lib/api/client.ts';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { logInAsJoost, saltRoad, serving } from '../../../../tests/support/campaign.ts';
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
	returnToThePage,
	setUp,
	settled,
	tearDown,
	zoe
} from '../../../../tests/support/page.ts';
import { notAnAdmin } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const PAGE = '/[[campaign]]/[[entity]]';
const CAMPAIGNS = '/[[campaign]]/campaigns';
const ALL = 'GET /api/admin/campaigns';
const ME = 'GET /api/me';

/** A campaign that the admin is not part of. */
const other = (name: string, more: Partial<CampaignForAdmin> = {}): CampaignForAdmin => ({
	id: name,
	name,
	archived: false,
	members: 5,
	linked_members: 3,
	...more
});

/** The Salt Road for an admin who is part of it. */
function forAdmin(...others: CampaignForAdmin[]) {
	const notebook = saltRoad();
	notebook.user = { ...notebook.user, is_admin: true, notebook_has_admin: true };
	notebook.othersCampaigns = others;
	return notebook;
}

/**
 * The notebook loaded at an address, that of every campaign unless told otherwise. `instead` gives
 * the answer to a request, by its method and path, in the server's place; `asked` has all of them.
 */
function openAt(
	notebook = forAdmin(),
	params: Place['params'] = {},
	route = CAMPAIGNS,
	instead: (request: string) => Response | Promise<Response | undefined> | undefined = () =>
		undefined
) {
	cleanup();
	const asked: string[] = [];
	const server = serving(notebook);
	vi.stubGlobal('fetch', async (request: Request) => {
		const name = `${request.method} ${new URL(request.url).pathname}`;
		asked.push(name);
		return (await instead(name)) ?? server(request);
	});
	state.page = { route: { id: route }, params };
	const props = { data: { version: answered, me: zoe }, params };
	const page = render(Page, { props: { ...props, isOnCampaigns: route === CAMPAIGNS } });
	/** Goes to another address, as SvelteKit does. */
	const stepTo = async (
		to: { params: Place['params']; route: string },
		by: { type: string; delta?: number } = { type: 'link' }
	) => {
		const from = state.page;
		leaveForAddress(to.params, by.type);
		state.page = { route: { id: to.route }, params: to.params };
		await page.rerender({ params: to.params, isOnCampaigns: to.route === CAMPAIGNS });
		arrive({ from, ...by });
	};
	const timesAsked = (name: string) => asked.filter((each) => each === name).length;
	return { asked, container: page.container, notebook, stepTo, timesAsked };
}

const theScreen = () => screen.findByRole('main', { name: m.all_campaigns() });
const noScreen = () => {
	expect(screen.queryByRole('main', { name: m.all_campaigns() })).toBeNull();
	expect(screen.queryByText('Ember Coast')).toBeNull();
};
/** What the rows of each list say, by the list's name. */
const listsShown = () =>
	screen.getAllByRole('list').map((list) =>
		within(list)
			.getAllByRole('listitem')
			.map((row) => [...row.children].map((line) => line.textContent))
	);
const again = () => screen.findByRole('button', { name: m.campaign_try_again() });

describe('every campaign of the notebook', { tags: ['medium'] }, () => {
	beforeEach(setUp);
	afterEach(tearDown);

	it('shows an admin each with how many members it has, and the archived ones apart', async () => {
		openAt(
			forAdmin(
				other('Winter at Karst', { archived: true, members: 6 }),
				other('Ember Coast'),
				other('The Glass Barrow', { members: 1, linked_members: 0 })
			)
		);

		const shown = within(await theScreen());

		expect(await shown.findByText(m.all_campaigns_about())).toBeTruthy();
		expect(listsShown()).toEqual([
			[
				['The Salt Road', '2 members'],
				['Ember Coast', '5 members'],
				['The Glass Barrow', '1 member, no user linked: nobody can open it']
			],
			[['Winter at Karst', '6 members']]
		]);
		const lists = [m.all_campaigns(), m.campaigns_archived()].map((name) =>
			screen.getByRole('list', { name })
		);
		// By the attribute: a ul has the role by itself here (docs/design/reference/lists-without-markers.md).
		expect(lists.map((list) => list.getAttribute('role'))).toEqual(['list', 'list']);
		expect(document.title).toBe('All campaigns · Whatshisname');
	});

	it('leads from no row anywhere: Back is all that there is to choose', async () => {
		openAt(forAdmin(other('Ember Coast')));
		const shown = within(await theScreen());
		await shown.findByText('Ember Coast');

		expect(shown.queryByRole('link')).toBeNull();
		expect(shown.getAllByRole('button').map((each) => each.ariaLabel)).toEqual([m.screen_back()]);
	});

	it('has no heading for archived campaigns without any, and no list of the others without those', async () => {
		openAt(forAdmin(other('Ember Coast')));
		await screen.findByText('Ember Coast');
		expect(screen.queryByText(m.campaigns_archived())).toBeNull();

		const none = forAdmin(other('Winter at Karst', { archived: true }));
		none.campaigns = [];
		openAt(none);

		await screen.findByText('Winter at Karst');
		expect(listsShown()).toEqual([[['Winter at Karst', '5 members']]]);
		expect(screen.queryByText(m.all_campaigns_none())).toBeNull();
	});

	it('says so once it knows that the notebook has no campaign, and not before', async () => {
		const notebook = forAdmin();
		notebook.campaigns = [];
		const held = Promise.withResolvers<undefined>();
		openAt(notebook, {}, CAMPAIGNS, (name) => (name === ALL ? held.promise : undefined));
		await theScreen();
		expect(await screen.findByText(m.all_campaigns_reading())).toBeTruthy();
		expect(screen.queryByText(m.all_campaigns_none())).toBeNull();

		held.resolve(undefined);

		expect(await screen.findByRole('heading', { name: m.all_campaigns_none() })).toBeTruthy();
		expect(screen.getByText(m.all_campaigns_none_about())).toBeTruthy();
		expect(screen.queryByText(m.all_campaigns_reading())).toBeNull();
		expect(screen.queryByText(m.all_campaigns_about())).toBeNull();
	});

	it('asks for nothing that a group wrote, for an admin who is part of no campaign', async () => {
		const notebook = forAdmin(other('Ember Coast'));
		notebook.campaigns = [];
		const { asked } = openAt(notebook);

		await screen.findByText('Ember Coast');
		await settled();

		expect(asked).toEqual(['GET /api/campaigns', ME, ALL]);
	});

	describe('for anyone else', () => {
		/** The HTML in an element, without the comments and the ids that Svelte makes. */
		function htmlIn(element: Element): string {
			const copy = element.cloneNode(true) as Element;
			const walker = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT);
			const comments: Node[] = [];
			while (walker.nextNode()) comments.push(walker.currentNode);
			for (const comment of comments) comment.parentNode?.removeChild(comment);
			for (const { attributes } of copy.querySelectorAll('*'))
				for (const attribute of attributes)
					attribute.value = attribute.value.replaceAll(/\bc\d+/g, '');
			return copy.innerHTML;
		}
		/** What the page has at an address. */
		const shownAt = async (...[notebook, params, route]: Parameters<typeof openAt>) => {
			const { asked, container } = openAt(notebook, params, route);
			await settled();
			await settled();
			return {
				asked,
				html: htmlIn(container),
				title: document.title
			};
		};

		it.each([
			['someone who is no admin', () => saltRoad(), {}, { campaign: 'nothing' }],
			[
				'someone who is no admin and part of no campaign',
				() => ({ ...saltRoad(), campaigns: [] }),
				{},
				{ campaign: 'nothing' }
			],
			[
				'an admin, after a campaign of theirs in the address',
				() => forAdmin(),
				inSaltRoad(),
				inSaltRoad('nothing')
			],
			[
				'an admin, after any other word in the address',
				() => forAdmin(),
				{ campaign: 'x' },
				{ campaign: 'x', entity: 'nothing' }
			]
		])(
			'its address shows %s what one that names nothing does, and asks the same',
			async (_, make, params, unknown) => {
				const here = await shownAt(make(), params);
				const elsewhere = await shownAt(make(), unknown, PAGE);

				expect(here).toEqual(elsewhere);
				expect(here.asked).not.toContain(ALL);
			}
		);

		it('shows nobody who is not known yet more than that, also when that read fails', async () => {
			const held = Promise.withResolvers<Response>();
			const { asked } = openAt(forAdmin(other('Ember Coast')), {}, CAMPAIGNS, (name) =>
				name === 'GET /api/campaigns' ? held.promise : undefined
			);
			expect(screen.getByText(m.campaign_reading())).toBeTruthy();
			noScreen();

			held.resolve(new Response(null, { status: 503 }));

			expect(await screen.findByText(new RegExp(m.campaign_not_read()))).toBeTruthy();
			noScreen();
			expect(asked).not.toContain(ALL);
		});
	});

	it('goes when the server says that the user is an admin no more', async () => {
		const { asked, notebook } = openAt(forAdmin(other('Ember Coast')));
		await screen.findByText('Ember Coast');
		notebook.user = { ...notebook.user, is_admin: false };

		returnToThePage();

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noScreen();
		await settled();
		expect(asked.filter((name) => name === ALL)).toHaveLength(2);
	});

	it('goes when a read that the user asked for is refused, which has their campaigns read', async () => {
		let isDown = true;
		const { notebook } = openAt(forAdmin(other('Ember Coast')), {}, CAMPAIGNS, (name) =>
			name === ALL && isDown ? new Response(null, { status: 503 }) : undefined
		);
		const tryAgain = await again();
		[isDown, notebook.user] = [false, { ...notebook.user, is_admin: false }];

		await fireEvent.click(tryAgain);

		expect(await screen.findByText(m.address_not_there())).toBeTruthy();
		noScreen();
	});

	it('does not go on asking a server that refuses an admin, and has Try again', async () => {
		const { timesAsked } = openAt(forAdmin(), {}, CAMPAIGNS, (name) =>
			name === ALL ? notAnAdmin() : undefined
		);
		const tryAgain = await again();
		await settled();
		await settled();

		expect(screen.getByText(m.all_campaigns_not_read())).toBeTruthy();
		expect([timesAsked(ALL), timesAsked('GET /api/campaigns')]).toEqual([1, 2]);

		await fireEvent.click(tryAgain);
		await settled();
		await settled();
		expect([timesAsked(ALL), timesAsked('GET /api/campaigns')]).toEqual([2, 3]);
	});

	it('shows another admin nothing that was read for the one before', async () => {
		const held = Promise.withResolvers<undefined>();
		let isHeld = false;
		const { notebook } = openAt(forAdmin(other('Ember Coast')), {}, CAMPAIGNS, (name) =>
			name === ALL && isHeld ? held.promise : undefined
		);
		await screen.findByText('Ember Coast');
		isHeld = true;
		logInAsJoost(notebook);
		notebook.user = { ...notebook.user, is_admin: true };

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByText('Ember Coast')).toBeNull();
		});
		expect(screen.getByRole('main', { name: m.all_campaigns() })).toBeTruthy();
		held.resolve(undefined);
		expect(await screen.findByText('Ember Coast')).toBeTruthy();
	});

	it('reads again as the page is shown again, and then shows what changed', async () => {
		const { notebook, timesAsked } = openAt(forAdmin(other('Ember Coast')));
		await screen.findByText('Ember Coast');
		notebook.othersCampaigns = [other('Ember Shore')];

		returnToThePage();

		expect(await screen.findByText('Ember Shore')).toBeTruthy();
		await settled();
		expect([timesAsked(ALL), timesAsked('GET /api/campaigns')]).toEqual([2, 2]);
	});

	it('stays when the login ends by itself, reads no more then, and goes when the user logged out', async () => {
		const { asked } = openAt(forAdmin(other('Ember Coast')));
		await screen.findByText('Ember Coast');
		await settled();
		const before = asked.length;

		login.ended = true;
		flushSync();
		returnToThePage();
		await settled();
		expect(screen.getByText('Ember Coast')).toBeTruthy();
		expect(asked).toHaveLength(before);

		login.loggedOut = true;
		flushSync();
		noScreen();
	});

	it('says why the campaigns were not read, until Try again reads them, which leaves the focus on the screen', async () => {
		let isDown = true;
		openAt(forAdmin(other('Ember Coast')), {}, CAMPAIGNS, (name) =>
			name === ALL && isDown ? new Response(null, { status: 503 }) : undefined
		);
		const tryAgain = await again();
		const why = m.server_error({ status: 503 });
		expect(screen.getByText(`${m.all_campaigns_not_read()} ${why}`)).toBeTruthy();
		expect(screen.queryByText(m.all_campaigns_none())).toBeNull();
		tryAgain.focus();
		isDown = false;

		await fireEvent.click(tryAgain);

		expect(await screen.findByText('Ember Coast')).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('keeps what it has when it could not be read again, and says that it may be behind', async () => {
		let isDown = false;
		openAt(forAdmin(other('Ember Coast')), {}, CAMPAIGNS, (name) =>
			name === ALL && isDown ? new Response(null, { status: 503 }) : undefined
		);
		await screen.findByText('Ember Coast');
		isDown = true;

		returnToThePage();

		const why = m.server_error({ status: 503 });
		expect(await screen.findByText(`${m.all_campaigns_behind()} ${why}`)).toBeTruthy();
		expect(screen.getByText('Ember Coast')).toBeTruthy();
	});

	describe('the way there', () => {
		const openPageOf = (notebook = forAdmin(), params: Place['params'] = inSaltRoad()) =>
			openAt(notebook, params, PAGE);
		// jsdom opens no menu, so what is in it is hidden.
		const inMenu = () => {
			const menu = screen.getByText(/^Server: /).closest<HTMLElement>('[popover]');
			if (!menu) throw new Error('the version is in no menu');
			const all = (role: string) => within(menu).queryAllByRole(role, { hidden: true });
			return {
				links: all('link').map((link) => link.textContent),
				linesAcross: all('separator').length
			};
		};
		const inNone = () => screen.findByRole('region', { name: m.in_no_campaign() });
		const asNoneOf = (notebook = forAdmin()) => ({ ...notebook, campaigns: [] });
		const everyWay = () => screen.queryAllByRole('link', { name: m.all_campaigns(), hidden: true });

		it("is in an admin's menu once they are known, under the links to the campaign's screens", async () => {
			openPageOf();
			await screen.findByText(/^Server: /);
			expect(inMenu()).toEqual({ links: [], linesAcross: 0 });

			await screen.findByRole('heading', { name: 'The Salt Road' });

			expect(inMenu()).toEqual({
				links: [m.roster(), m.campaign_setup(), m.all_campaigns()],
				linesAcross: 2
			});
			expect(everyWay().map((link) => link.getAttribute('href'))).toEqual([
				expect.stringMatching(/\/campaigns$/)
			]);
		});

		it('is the first line there, and a button on the page, for an admin who is part of no campaign', async () => {
			openPageOf(asNoneOf(), {});

			const told = within(await inNone());

			expect(inMenu()).toEqual({ links: [m.all_campaigns()], linesAcross: 1 });
			expect(told.getByText(m.in_no_campaign_admin())).toBeTruthy();
			const button = told.getByRole('link', { name: m.all_campaigns() });
			expect(button.getAttribute('href')).toMatch(/\/campaigns$/);
		});

		it('is nowhere for someone who is no admin, part of a campaign or of none', async () => {
			openPageOf(saltRoad());
			await screen.findByRole('heading', { name: 'The Salt Road' });
			expect(inMenu()).toEqual({ links: [m.roster(), m.campaign_setup()], linesAcross: 1 });
			expect(everyWay()).toEqual([]);

			openPageOf(asNoneOf(saltRoad()), {});

			await inNone();
			expect(inMenu()).toEqual({ links: [], linesAcross: 0 });
			expect(everyWay()).toEqual([]);
			expect(screen.queryByText(m.in_no_campaign_admin())).toBeNull();
		});

		it('goes at the next read once the user is an admin no more, and the focus on it goes to the page', async () => {
			const { notebook } = openPageOf(asNoneOf(), {});
			const button = within(await inNone()).getByRole('link', { name: m.all_campaigns() });
			button.focus();
			notebook.user = { ...notebook.user, is_admin: false };

			returnToThePage();

			await vi.waitFor(() => {
				expect(everyWay()).toEqual([]);
			});
			expect(screen.queryByText(m.in_no_campaign_admin())).toBeNull();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
		});

		it('goes once the user logged out', async () => {
			openPageOf();
			await screen.findByRole('heading', { name: 'The Salt Road' });
			expect(everyWay()).toHaveLength(1);

			login.loggedOut = true;
			flushSync();

			expect(everyWay()).toEqual([]);
		});
	});

	describe('Back', () => {
		const back = async () =>
			fireEvent.click(within(await theScreen()).getByRole('button', { name: m.screen_back() }));

		it.each([
			['a link', { type: 'link' }],
			["the browser's Forward", { type: 'popstate', delta: 1 }]
		])('goes back in the history after %s led here', async (_, by) => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo } = openAt(forAdmin(), inSaltRoad(), PAGE);
			await screen.findByRole('heading', { name: 'The Salt Road' });
			await stepTo({ params: {}, route: CAMPAIGNS }, by);

			await back();

			expect(goBack).toHaveBeenCalledOnce();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it.each([
			['as the notebook opened', false],
			["by the browser's Back", true]
		])('puts the front page in its place when it was reached %s', async (_, isFromPage) => {
			const goBack = vi.spyOn(history, 'back').mockReturnValue(undefined);
			const { stepTo } = openAt(forAdmin(), {}, isFromPage ? PAGE : CAMPAIGNS);
			await settled();
			navigation.goto.mockClear();
			if (isFromPage)
				await stepTo({ params: {}, route: CAMPAIGNS }, { type: 'popstate', delta: -1 });

			await back();

			expect(goBack).not.toHaveBeenCalled();
			expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/$/), {
				replace: true
			});
		});
	});
});
