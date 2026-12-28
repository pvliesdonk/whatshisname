// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddedEntity, Answer, User, VersionInfo } from '#lib/api/client.ts';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { shownDate } from '#lib/view/dates.ts';
import {
	addSession,
	afterTwoSessions,
	correct,
	correctText,
	entry,
	losingFirstAnswer,
	saltRoad,
	serving,
	type Notebook
} from '../../../tests/support/campaign.ts';
import { mediaQueries } from '../../../tests/support/media.ts';
import {
	arrive,
	leaveFor,
	navigation,
	resetNavigation,
	state
} from '../../../tests/support/navigation.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { standInForInsertText } from '../../../tests/support/insert-text.ts';
import {
	noSuchEntity,
	noSuchEntry,
	noSuchList,
	noSuchMention,
	noSuchSession,
	notAMember,
	notLoggedIn,
	savedAndRemoved,
	savedBefore,
	sessionMovedOn
} from '../../../tests/support/problems.ts';
import { newMention } from '#lib/new-mentions.ts';
import Page from './+page.svelte';

const zoe = Promise.resolve<Answer<User>>({
	ok: true,
	value: { id: '0193e0a0-0000-7000-8000-000000000001', name: 'Zoë', subject: 'subject-z' }
});

function renderWith(
	version: Promise<Answer<VersionInfo>>,
	me: Promise<Answer<User>> = zoe,
	params: { entity?: string } = {}
) {
	// The page reads only its own data; the rest of PageProps is SvelteKit's.
	return render(Page, { props: { data: { version, me }, params } });
}

/** The page at an entity's address, #/<its id>. */
function renderAt(entity: string) {
	return renderWith(answered, zoe, { entity });
}

/** The page loaded afresh at an address, whose own navigation goes where it is told to, or to `instead`. */
function loadAt(entity?: string, instead?: string) {
	cleanup();
	const page = entity === undefined ? renderWith(answered) : renderAt(entity);
	navigation.goto.mockImplementation(async (...[to]: unknown[]) => {
		// SvelteKit's too changes the page only later.
		await Promise.resolve();
		const id = instead ?? String(to).slice('#/'.length);
		leaveFor(id);
		await page.rerender({ params: { entity: id } });
	});
	return page;
}

// The name, the version and Log out are in the top bar's menu, which is
// closed: jsdom implements no popover, so it cannot open it, and a role query
// has to include what is hidden.
const inMenu = { hidden: true };

const answered = Promise.resolve<Answer<VersionInfo>>({
	ok: true,
	value: { name: 'Whatshisname', version: '1.2.3' }
});

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

/** Gives the page what it needs of the browser and jsdom has not got, and an API's address. */
function setUp(): void {
	resetNavigation('/[[entity]]');
	// m3-svelte's tabs move their indicator with element.animate, which jsdom has not got.
	Element.prototype.animate = vi.fn();
	// Nor does it scroll, or have media queries: the window is a phone's.
	Element.prototype.scrollTo = vi.fn();
	vi.stubGlobal('matchMedia', mediaQueries());
	vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
}

function tearDown(): void {
	// First, so that no page left on the screen follows what is taken away below.
	cleanup();
	// @ts-expect-error -- jsdom's Element has no animate of its own; the stub goes with the test.
	delete Element.prototype.animate;
	// @ts-expect-error -- nor a scrollTo that scrolls; the stub goes with the test.
	delete Element.prototype.scrollTo;
	login.ended = false;
	login.loggedOut = false;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	// The answer about the session, which outlasts a page.
	localStorage.clear();
}

/** What an alert says of a text that is not saved, and that the browser keeps. */
const notSaved = (why: string) => `${m.sheet_not_saved()} ${why} ${m.text_kept()}`;

/** The sheet with what an earlier try saved and what was typed since, once it is there to choose in. */
const bothTexts = async () => within(await screen.findByRole('dialog', { name: m.both_heading() }));
const noChoice = () => screen.queryByRole('dialog', { name: m.both_heading() });
/** The version that is saved, as the sheet shows it. */
const savedVersion = async (label: string) =>
	(await bothTexts()).getByRole('group', { name: label }).textContent;
/** What Esc, or a tap beside that sheet, comes down to. */
const closeChoice = async () => {
	await bothTexts();
	screen.getByRole<HTMLDialogElement>('dialog', { name: m.both_heading() }).close();
	await vi.waitFor(() => {
		expect(noChoice()).toBeNull();
	});
};

describe('the page', { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUp();
		vi.stubGlobal('fetch', serving(saltRoad()));
	});
	afterEach(tearDown);

	it("is headed by the notebook's name until the campaign is read, and then by the campaign's", async () => {
		renderWith(answered);

		const heading = screen.getByRole('heading', { level: 1 });
		expect(heading.textContent).toBe('Whatshisname');
		await vi.waitFor(() => {
			expect(heading.textContent).toBe('The Salt Road');
		});
	});

	it("opens on the campaign's first list, with its lists in use as tabs", async () => {
		renderWith(answered);

		const tabs = await screen.findAllByRole('radio');
		expect(tabs.map((tab) => tab.getAttribute('value'))).toEqual(['quests', 'places']);
		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		const quests = within(screen.getByRole('list', { name: 'Quests' }));
		expect(quests.getAllByRole('listitem').map((row) => row.textContent.trim())).toEqual([
			'Find the ferryman'
		]);
	});

	it("links each row to its entity's address", async () => {
		renderWith(answered);

		const row = await screen.findByRole('link', { name: 'Find the ferryman' });
		expect(row.getAttribute('href')).toBe('#/ferryman');
	});

	it("shows the entity its address names in a panel: its list's name, title and summary", async () => {
		renderAt('inn');

		const panel = within(await screen.findByRole('article', { name: 'The Bitter Cup' }));
		expect(panel.getByText('Places')).toBeTruthy();
		expect(panel.getByText('The only inn.')).toBeTruthy();
		// Its row is marked, in the list that came into view with it.
		expect(document.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('#/inn');
	});

	it('tells a user without a member that they are not in the roster, with their subject', async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderWith(answered);

		const line = within(await screen.findByRole('complementary', { name: m.not_in_roster() }));
		expect(line.getByText('subject-z')).toBeTruthy();
		// In place of ＋, which would add nothing.
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
	});

	it('says it beside an open panel too, out of the main screen a phone hides', async () => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderAt('inn');

		await screen.findByRole('article');
		const line = screen.getByRole('complementary', { name: m.not_in_roster() });
		expect(line.closest('[inert]')).toBeNull();
	});

	it('says nothing of the roster to a member', async () => {
		renderWith(answered);

		await screen.findByText('Find the ferryman');
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	// What cannot be read, the user or the members, makes no difference here: campaign.test.ts has each.
	it('does not call a user missing from the roster while the members are being read, or when that fails', async () => {
		const members = '/api/campaigns/salt-road/members';
		const held = Promise.withResolvers<undefined>();
		const server = serving({ ...saltRoad(), members: [] }, (path) =>
			path === members ? new Response(null, { status: 503 }) : undefined
		);
		const reached = vi.fn();
		vi.stubGlobal('fetch', async (request: Request) => {
			if (new URL(request.url).pathname === members) {
				reached();
				await held.promise;
			}
			return server(request);
		});
		renderWith(answered);

		await vi.waitFor(() => {
			expect(reached).toHaveBeenCalled();
		});
		expect(screen.queryByText(m.not_in_roster())).toBeNull();

		held.resolve(undefined);
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	it('goes on saying it when the campaign cannot be read again, with what was last read', async () => {
		const server = failingAtWill({ ...saltRoad(), members: [] });
		renderWith(answered);
		await screen.findByText('subject-z');
		server.down = true;

		returnToThePage();

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByText('Find the ferryman')).toBeTruthy();
		expect(screen.getByText('subject-z')).toBeTruthy();
	});

	it('stops saying it once a read finds the user added, and gives the focus of Copy to the lists', async () => {
		const notebook = saltRoad();
		const { members } = notebook;
		notebook.members = [];
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		(await screen.findByRole('button', { name: m.not_in_roster_copy_label() })).focus();
		notebook.members = members;

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByText(m.not_in_roster())).toBeNull();
		});
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it.each([
		['ends on its own', false],
		['is ended by logging out', true]
	])("takes the user's subject off the screen when the login %s", async (_, loggedOut) => {
		vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
		renderWith(answered);
		await screen.findByText('subject-z');

		login.ended = true;
		login.loggedOut = loggedOut;
		flushSync();

		expect(screen.queryByText('subject-z')).toBeNull();
		expect(screen.queryByText(m.not_in_roster())).toBeNull();
	});

	it('offers nothing in the panel that it cannot do yet, nor Edit and writing to a user without a member', async () => {
		vi.stubGlobal('fetch', serving({ ...withJournal(), members: [] }));
		renderAt('inn');

		const panel = within(await screen.findByRole('article'));
		await panel.findByText('Closed for the flood.');
		expect(panel.getAllByRole('button').map((each) => each.getAttribute('aria-label'))).toEqual([
			m.panel_back({ list: 'Places' })
		]);
		expect(panel.queryByRole('textbox')).toBeNull();
	});

	it("goes from the panel's Back to the campaign's lists", async () => {
		renderAt('inn');

		await fireEvent.click(
			await screen.findByRole('button', { name: m.panel_back({ list: 'Places' }) })
		);

		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/', { replace: true });
	});

	it('gives focus back to the row of the panel it leaves', async () => {
		renderWith(answered);
		const row = await screen.findByRole('link', { name: 'Find the ferryman' });

		arrive({ from: { ...state.page, params: { entity: 'ferryman' } }, type: 'popstate' });

		expect(document.activeElement).toBe(row);
	});

	it.each([
		['no entity', 'nobody'],
		['an entity in an archived list', 'well']
	])('says so over the lists when its address names %s', async (_, entity) => {
		renderAt(entity);

		expect(await screen.findByText(m.entity_not_there())).toBeTruthy();
		expect(screen.getByRole('link', { name: 'Find the ferryman' })).toBeTruthy();
		expect(screen.queryByRole('article')).toBeNull();
	});

	it('says it is reading the campaign until the server answers, and not that an entity is not there', () => {
		vi.stubGlobal('fetch', () => new Promise(() => undefined));
		renderAt('inn');

		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	// Each reason has its words where the menu says why there is no version.
	it('says the campaign could not be read, and why, and not that an entity is not there', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new TypeError('refused')));
		renderAt('inn');

		const alert = await screen.findByRole('alert');
		expect(alert.textContent).toContain(`${m.campaign_not_read()} ${m.server_unreachable()}`);
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
	});

	it('reads the campaign again when asked to try again, and puts focus where it then shows', async () => {
		let down = true;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		renderWith(answered);
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		down = false;
		again.focus();

		await fireEvent.click(again);

		expect(await screen.findByText('Find the ferryman')).toBeTruthy();
		expect(screen.queryByRole('alert')).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('keeps Try again and its focus while it reads and when that fails too, which it says anew', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new TypeError('refused')));
		renderWith(answered);
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		const firstAlert = screen.getByRole('alert');
		again.focus();

		await fireEvent.click(again);

		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByRole('alert')).toBeNull();
		expect(document.activeElement).toBe(again);
		// A new alert, not the old one: that is what a screen reader announces.
		expect(await screen.findByRole('alert')).not.toBe(firstAlert);
		expect(document.activeElement).toBe(again);
	});

	it('shows what others wrote when the user returns to the page', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		const panel = await screen.findByRole('article', { name: 'The Bitter Cup' });
		renameInn(notebook, 'The Sweet Cup');

		returnToThePage();

		// In the same panel, which keeps its focus.
		expect(await screen.findByRole('article', { name: 'The Sweet Cup' })).toBe(panel);
		expect(document.activeElement).toBe(panel);
	});

	it('reads the campaign once as it opens, and again when an entity is opened', async () => {
		const reads = countingReads(saltRoad());
		const { rerender } = renderAt('inn');
		arrive({ from: null, type: 'enter' });
		await screen.findByRole('article');
		expect(reads()).toBe(1);

		leaveFor();
		await rerender({ params: {} });
		arrive({ from: { ...state.page, params: { entity: 'inn' } }, type: 'popstate', delta: -1 });
		expect(reads()).toBe(1);

		leaveFor('ferryman');
		await rerender({ params: { entity: 'ferryman' } });
		arrive({ from: state.page, type: 'link' });
		expect(reads()).toBe(2);
	});

	it('reads nothing once the login has ended', async () => {
		const reads = countingReads(saltRoad());
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		login.ended = true;
		flushSync();

		returnToThePage();
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		arrive({ from: state.page, type: 'link' });

		expect(reads()).toBe(1);
		// What was read before still opens.
		expect(screen.getByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
	});

	it('says what may be missing when it cannot be read again, over what it goes on showing', async () => {
		const server = failingAtWill();
		renderWith(answered);
		await screen.findByText('Find the ferryman');
		server.down = true;

		returnToThePage();

		const said = await screen.findByText(
			`${m.campaign_behind()} ${m.server_error({ status: 503 })}`
		);
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(screen.getByText('Find the ferryman')).toBeTruthy();
		expect(screen.queryByText(m.campaign_not_read())).toBeNull();
	});

	it('takes that away once a read succeeds, and gives the open panel the focus of Try again', async () => {
		const server = failingAtWill();
		renderAt('inn');
		const panel = await screen.findByRole('article');
		server.down = true;
		returnToThePage();
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		server.down = false;
		again.focus();

		await fireEvent.click(again);

		// Both stay while it reads.
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(document.activeElement).toBe(again);
		await vi.waitFor(() => {
			expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		});
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(panel);
		});
	});

	it.each([
		['its entity', (notebook: Notebook) => (notebook.entities = [])],
		[
			"its entity's list",
			(notebook: Notebook) =>
				(notebook.lists = notebook.lists.filter((list) => list.id !== 'places'))
		]
	])(
		'closes the panel when %s is gone, says so, and moves its focus to the lists',
		async (_, take) => {
			const notebook = saltRoad();
			vi.stubGlobal('fetch', serving(notebook));
			renderAt('inn');
			(await screen.findByRole('button', { name: m.panel_back({ list: 'Places' }) })).focus();
			take(notebook);

			returnToThePage();

			expect(await screen.findByText(m.entity_not_there())).toBeTruthy();
			expect(screen.queryByRole('article')).toBeNull();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
		}
	);

	it('leaves focus alone when a read takes away nothing that had it', async () => {
		const notebook = saltRoad();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		await screen.findByText('Find the ferryman');
		expect(document.activeElement).toBe(document.body);
		notebook.entities = [];

		returnToThePage();

		expect(await screen.findByText(m.list_empty({ list: 'Quests' }))).toBeTruthy();
		expect(document.activeElement).toBe(document.body);
	});

	it('says it is asking the server until the server answers', () => {
		renderWith(new Promise(() => undefined));

		expect(screen.getByRole('status', inMenu).textContent.trim()).toBe(m.server_asking());
	});

	it("shows the server's name and version once it answers", async () => {
		renderWith(answered);

		expect((await screen.findByText('Server: Whatshisname 1.2.3')).getAttribute('role')).toBe(
			'status'
		);
	});

	it('says so when the server could not be reached', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'unreachable' }));

		expect(await screen.findByText('The server did not answer.')).toBeTruthy();
	});

	it('names the error status the server answered with', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'status', status: 503 }));

		expect(await screen.findByText('The server answered with error 503.')).toBeTruthy();
	});

	it('says so when the answer could not be read', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'unreadable' }));

		expect(await screen.findByText(m.server_unreadable())).toBeTruthy();
	});

	it('shows the name the user is logged in as', async () => {
		renderWith(answered);

		expect(await screen.findByText('Logged in as Zoë')).toBeTruthy();
	});

	it('leaves an ended login to the layout, naming no error and no name', async () => {
		vi.stubGlobal('fetch', () => Promise.resolve(notLoggedIn()));
		const ended = Promise.resolve<Answer<never>>({ ok: false, reason: 'login-ended' });
		renderWith(ended, ended);
		await vi.waitFor(() => {
			expect(login.ended).toBe(true);
		});
		flushSync();

		const texts = [
			screen.getByRole('status', inMenu),
			...screen.getAllByRole('paragraph', inMenu)
		].map((p) => p.textContent.trim());
		expect(texts.filter((text) => text !== '')).toEqual([]);
		expect(screen.queryByRole('alert')).toBeNull();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
	});

	it('stops naming who is logged in once a later call finds the login ended', async () => {
		renderWith(answered);
		await screen.findByText('Logged in as Zoë');

		login.ended = true;
		flushSync();

		expect(screen.queryByText('Logged in as Zoë')).toBeNull();
	});

	it('says it could not learn who is logged in on any other failure', async () => {
		renderWith(answered, Promise.resolve({ ok: false, reason: 'unreachable' }));

		expect(await screen.findByText(m.me_unknown())).toBeTruthy();
	});

	it('offers to log out while someone is logged in', async () => {
		renderWith(answered);

		expect(await screen.findByRole('button', { name: m.log_out(), ...inMenu })).toBeTruthy();
	});

	it('offers no logout once the login has ended', async () => {
		renderWith(answered);
		await screen.findByRole('button', { name: m.log_out(), ...inMenu });

		login.ended = true;
		flushSync();

		expect(screen.queryByRole('button', { name: m.log_out(), ...inMenu })).toBeNull();
	});

	it('offers no logout when it does not know who is logged in', async () => {
		renderWith(answered, Promise.resolve({ ok: false, reason: 'unreachable' }));
		await screen.findByText(m.me_unknown());

		expect(screen.queryByRole('button', { name: m.log_out(), ...inMenu })).toBeNull();
	});

	it('logs out when asked, and then names nobody', async () => {
		const asked = answerLogOut(() => new Response(null, { status: 204 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		await vi.waitFor(() => {
			expect(login.loggedOut).toBe(true);
		});
		expect(asked).toEqual([['POST', '/api/logout']]);
		expect(screen.queryByText('Logged in as Zoë')).toBeNull();
	});

	it('takes the campaign off the screen once someone has logged out', async () => {
		renderWith(answered);
		await screen.findByText('Find the ferryman');

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByText('Find the ferryman')).toBeNull();
		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(m.app_title());
	});

	it('takes the panel off the screen once someone has logged out, and does not call it missing', async () => {
		renderAt('inn');
		await screen.findByRole('article');

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByText('The Bitter Cup')).toBeNull();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
	});

	it('keeps the campaign on the screen when the login ends on its own', async () => {
		renderWith(answered);
		await screen.findByText('Find the ferryman');

		login.ended = true;
		flushSync();

		expect(screen.getByText('Find the ferryman')).toBeTruthy();
	});

	it('says logging out is not possible when this login has no logout', async () => {
		answerLogOut(() => new Response(null, { status: 404 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(m.log_out_not_possible());
		expect(login.ended).toBe(false);
	});

	it('says the user is still logged in when the server could not end the login session', async () => {
		answerLogOut(() => new Response(null, { status: 503 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(
			'Logging out failed. You are still logged in.'
		);
		expect(login.ended).toBe(false);
	});

	it('says logging out failed on any other failure', async () => {
		answerLogOut(() => new Response(null, { status: 500 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(m.log_out_failed());
	});

	it('clears what a failed logout said when someone tries again', async () => {
		answerLogOut(() => new Response(null, { status: 500 }));
		renderWith(answered);
		const logOutButton = await screen.findByRole('button', { name: m.log_out(), ...inMenu });
		await fireEvent.click(logOutButton);
		await screen.findByRole('alert');
		vi.stubGlobal('fetch', () => new Promise(() => undefined));

		await fireEvent.click(logOutButton);

		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('leaves an ended login to the layout when logging out finds it ended', async () => {
		answerLogOut(notLoggedIn);
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		await vi.waitFor(() => {
			expect(login.ended).toBe(true);
		});
		expect(login.loggedOut).toBe(false);
		expect(screen.queryByRole('alert')).toBeNull();
	});

	describe('the latest session', () => {
		let takeAway: () => void;
		beforeEach(() => {
			takeAway = standInForDialogs();
			vi.useFakeTimers({ toFake: ['Date'] });
		});
		afterEach(() => {
			cleanup();
			takeAway();
			vi.useRealTimers();
		});

		/** Opens the latest session's sheet at a moment, and gives what the server holds. */
		async function openSession(
			at: string | Date,
			notebook = afterTwoSessions()
		): Promise<Notebook> {
			vi.stubGlobal('fetch', serving(notebook));
			vi.setSystemTime(at);
			renderWith(answered);
			await fireEvent.click(
				await screen.findByRole('button', { name: m.session_name({ number: 2 }) })
			);
			return notebook;
		}

		it("names the campaign's latest session on the bar, whose button opens its sheet", async () => {
			await openSession('2026-12-24T15:29:00.000Z');

			const sheet = within(screen.getByRole('dialog', { name: m.session_name({ number: 2 }) }));
			expect(sheet.getByText('Fog over the ferry')).toBeTruthy();
			expect(sheet.getByText(shownDate('2026-12-23'))).toBeTruthy();
			expect(sheet.getByText(m.session_takes_entries())).toBeTruthy();

			await fireEvent.click(sheet.getByRole('button', { name: m.session_close() }));
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('shows a user without a member no button while the campaign has no session', async () => {
			vi.stubGlobal('fetch', serving({ ...saltRoad(), members: [] }));
			renderWith(answered);

			await screen.findByText('Find the ferryman');
			expect(screen.queryByRole('button', { name: /session/i })).toBeNull();
		});

		it('shows the session to a user without a member too, and no Start', async () => {
			vi.stubGlobal('fetch', serving({ ...afterTwoSessions(), members: [] }));
			renderWith(answered);

			await fireEvent.click(
				await screen.findByRole('button', { name: m.session_name({ number: 2 }) })
			);
			expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
		});

		it('no longer says in an open sheet what stopped being true while the user was away', async () => {
			// Local time, as the phone's date is.
			await openSession(new Date(2026, 11, 23, 20, 0));
			const today = m.session_date_today({ date: shownDate('2026-12-23') });
			expect(screen.getByText(today)).toBeTruthy();
			vi.setSystemTime(new Date(2026, 11, 26, 20, 0));

			returnToThePage();
			flushSync();

			expect(screen.queryByText(today)).toBeNull();
			expect(screen.getByText(shownDate('2026-12-23'))).toBeTruthy();
			expect(screen.queryByText(m.session_takes_entries())).toBeNull();
		});

		it('shows a session another user started at its next read, in the open sheet too', async () => {
			const notebook = await openSession('2026-12-30T20:00:00.000Z');
			notebook.sessions = [
				...notebook.sessions,
				{
					id: 'third',
					number: 3,
					date: '2026-12-30',
					title: null,
					asks_from: '2026-12-31T15:00:00.000Z'
				}
			];

			returnToThePage();

			const sheet = within(
				await screen.findByRole('dialog', { name: m.session_name({ number: 3 }) })
			);
			expect(sheet.getByText(m.session_takes_entries())).toBeTruthy();
			// The dialog hides the page from the accessibility tree in a browser, not in jsdom.
			expect(screen.getByRole('button', { name: m.session_name({ number: 3 }) })).toBeTruthy();
		});

		it('closes the sheet for good when a read finds no session, and gives its focus to the lists', async () => {
			const notebook = afterTwoSessions();
			notebook.members = [];
			await openSession('2026-12-24T12:00:00.000Z', notebook);
			const { sessions } = notebook;
			screen.getByRole('button', { name: m.session_close() }).focus();
			// As after a backup was put back.
			notebook.sessions = [];

			returnToThePage();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
			notebook.sessions = sessions;
			returnToThePage();
			await screen.findByRole('button', { name: m.session_name({ number: 2 }) });
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('takes the session off the screen when the user logs out', async () => {
			await openSession('2026-12-24T12:00:00.000Z');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('dialog')).toBeNull();
			expect(screen.queryByRole('button', { name: /^Session/ })).toBeNull();
		});
	});
});

describe("an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUp();
		vi.stubGlobal('fetch', serving(saltRoad()));
	});
	afterEach(tearDown);

	it('shows the entries with their session and who wrote them, in the order given', async () => {
		vi.stubGlobal('fetch', serving(withJournal()));
		renderAt('inn');

		const journal = within(await screen.findByRole('region', { name: m.panel_journal() }));
		const headings = await journal.findAllByRole('heading', { level: 3 });
		expect(headings.map((each) => each.textContent.replace(/\s+/g, ' ').trim())).toEqual([
			`${m.entry_session({ number: 1 })} · Joost`,
			`${m.entry_session({ number: 2 })} · Zoë, ${m.entry_writer_without_member()}`
		]);
		expect(journal.getByText('Open again.')).toBeTruthy();
		expect(journal.queryByText(m.journal_reading())).toBeNull();
	});

	/** The page on the inn's panel, whose journal mentions the ferry, which someone else added after the page was read. */
	async function mentioningTheFerry() {
		const ferry = {
			id: 'ferry',
			list_id: 'quests',
			title: 'The ferry',
			summary: '',
			latest_session_number: null
		};
		const notebook = withJournal();
		const server = failingAtWill(notebook);
		const { rerender } = renderAt('inn');
		await screen.findByText('Open again.');
		notebook.journals['inn'] = [{ ...entry(1, 'Ask at @[e:ferry].'), mentioned_entities: [ferry] }];
		returnToThePage();
		const mention = await screen.findByRole('link', { name: 'The ferry' });
		// The journal was read after the entities, which have it only from the next read on.
		notebook.entities = [ferry, ...notebook.entities];
		return {
			server,
			mention,
			/** Goes where the mention leads. */
			follow: async () => {
				leaveFor('ferry');
				await rerender({ params: { entity: 'ferry' } });
			}
		};
	}

	it('links a mention to the panel of its entity, one that the page has not read yet too', async () => {
		const { mention, follow } = await mentioningTheFerry();
		expect(mention.getAttribute('href')).toBe('#/ferry');

		await follow();

		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		const panel = await screen.findByRole('article', { name: 'The ferry' });
		expect(document.activeElement).toBe(panel);
	});

	it('says that such an entity cannot be read when that fails, and opens its panel once it can', async () => {
		const { server, follow } = await mentioningTheFerry();
		server.down = true;

		await follow();

		expect(
			await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`)
		).toBeTruthy();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.getByRole('link', { name: 'Find the ferryman' })).toBeTruthy();
		server.down = false;
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_try_again() }));
		expect(await screen.findByRole('article', { name: 'The ferry' })).toBeTruthy();
	});

	it('says that there are no entries once it has looked', async () => {
		renderAt('inn');

		expect(await screen.findByText(m.panel_no_entries())).toBeTruthy();
	});

	it('says that it reads until the server answers, and claims nothing of entries', async () => {
		vi.stubGlobal(
			'fetch',
			journalsFrom(withJournal(), () => new Promise(() => undefined))
		);
		renderAt('inn');

		expect(await screen.findByText(m.journal_reading())).toBeTruthy();
		expect(screen.queryByText(m.panel_no_entries())).toBeNull();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
	});

	it("shows no answer that comes late for an entity the user has left in another's panel", async () => {
		const late = Promise.withResolvers<undefined>();
		const notebook = withJournal();
		vi.stubGlobal(
			'fetch',
			journalsFrom(notebook, async (request) => {
				if (request.url.endsWith('/inn')) await late.promise;
				return serving(notebook)(request);
			})
		);
		const { rerender } = renderAt('inn');
		await screen.findByText(m.journal_reading());

		leaveFor('ferryman');
		await rerender({ params: { entity: 'ferryman' } });
		await screen.findByText(m.panel_no_entries());
		late.resolve(undefined);
		// Asked for after the late answer came, so shown after it.
		notebook.journals['ferryman'] = [entry(2, 'Gone.')];
		returnToThePage();

		expect(await screen.findByText('Gone.')).toBeTruthy();
		expect(screen.queryByText('Closed for the flood.')).toBeNull();
	});

	it('says why it could not be read, reads it again when asked to, and gives its focus to the panel', async () => {
		const notebook = withJournal();
		let down = true;
		vi.stubGlobal(
			'fetch',
			journalsFrom(notebook, (request) =>
				down ? Promise.resolve(new Response(null, { status: 503 })) : serving(notebook)(request)
			)
		);
		renderAt('inn');
		expect(
			await screen.findByText(`${m.journal_not_read()} ${m.server_error({ status: 503 })}`)
		).toBeTruthy();
		expect(screen.queryByText(m.campaign_behind(), { exact: false })).toBeNull();
		const again = screen.getByRole('button', { name: m.campaign_try_again() });
		again.focus();
		down = false;

		await fireEvent.click(again);

		// Both stay while it reads.
		expect(screen.getByText(m.journal_reading())).toBeTruthy();
		expect(document.activeElement).toBe(again);
		expect(await screen.findByText('Open again.')).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('article'));
		});
	});

	it('shows in the same panel what others wrote when the user returns', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		const before = await screen.findByText('Closed for the flood.');
		notebook.journals['inn']?.push(entry(3, 'Sold.'));

		returnToThePage();

		expect(await screen.findByText('Sold.')).toBeTruthy();
		expect(screen.getByText('Closed for the flood.')).toBe(before);
	});

	it('keeps the entries when only they cannot be read again, and says what may be missing', async () => {
		const notebook = withJournal();
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(notebook, (path) =>
				down && path.endsWith('/entities/inn') ? new Response(null, { status: 503 }) : undefined
			)
		);
		renderAt('inn');
		await screen.findByText('Open again.');
		down = true;

		returnToThePage();

		const said = await screen.findByText(
			`${m.campaign_behind()} ${m.server_error({ status: 503 })}`
		);
		expect(screen.getByRole('region', { name: m.panel_journal() }).contains(said)).toBe(true);
		expect(screen.getByText('Open again.')).toBeTruthy();
	});

	it('says it once, above everything, when the campaign cannot be read again either, and keeps focus', async () => {
		const notebook = withJournal();
		const down = { journal: false, all: false };
		vi.stubGlobal(
			'fetch',
			serving(notebook, (path) =>
				down.all || (down.journal && path.endsWith('/entities/inn'))
					? new Response(null, { status: 503 })
					: undefined
			)
		);
		renderAt('inn');
		await screen.findByText('Open again.');
		down.journal = true;
		returnToThePage();
		const again = await screen.findByRole('button', { name: m.campaign_try_again() });
		again.focus();
		down.all = true;

		await fireEvent.click(again);

		await vi.waitFor(() => {
			const said = screen.getByText(m.campaign_behind(), { exact: false });
			expect(screen.getByRole('article').contains(said)).toBe(false);
		});
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('article'));
		});
		expect(screen.getByText('Open again.')).toBeTruthy();
	});

	it('reads nothing for an entity opened after the login ended, and says so', async () => {
		let journals = 0;
		vi.stubGlobal(
			'fetch',
			serving(withJournal(), (path) => {
				if (path.includes('/entities/')) journals += 1;
				return undefined;
			})
		);
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		login.ended = true;
		flushSync();

		await rerender({ params: { entity: 'inn' } });

		expect(screen.getByText(m.journal_not_read())).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
		expect(journals).toBe(0);
	});

	it('keeps the entries on the screen when the login ends by itself, with nothing to try', async () => {
		let ended = false;
		vi.stubGlobal(
			'fetch',
			serving(withJournal(), () => (ended ? notLoggedIn() : undefined))
		);
		renderAt('inn');
		await screen.findByText('Open again.');
		ended = true;

		returnToThePage();

		await vi.waitFor(() => {
			expect(login.ended).toBe(true);
		});
		flushSync();
		expect(screen.getByText('Open again.')).toBeTruthy();
		expect(screen.queryByText(m.journal_not_read())).toBeNull();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
	});
});

describe('starting a session on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
		vi.useFakeTimers({ toFake: ['Date'] });
		// Local time, as the phone's date is.
		vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
		tearDown();
	});

	// The dialog hides the page from the accessibility tree in a browser, not in jsdom.
	const inBar = (name: string) => within(screen.getByRole('banner')).findByRole('button', { name });
	const sheet = () => within(screen.getByRole('dialog'));
	const press = (name: string) => fireEvent.click(sheet().getByRole('button', { name }));
	const heading = () => sheet().getByRole('heading').textContent;

	/**
	 * The page of a server that holds `notebook`, with the bar's button tapped and
	 * the question on the screen; and the starts the server is sent.
	 */
	async function ask(
		notebook: Notebook,
		answer: () => Response | undefined | Promise<Response | undefined> = () => undefined
	): Promise<unknown[]> {
		const sent: unknown[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') {
				sent.push(await request.clone().json());
				const instead = await answer();
				if (instead) return instead;
			}
			return server(request);
		});
		renderWith(answered);
		const latest = notebook.sessions.at(-1);
		const next = notebook.campaigns[0]?.next_session_number ?? 0;
		await fireEvent.click(
			await inBar(
				latest ? m.session_name({ number: latest.number }) : m.session_start({ number: next })
			)
		);
		if (latest) await press(m.session_start({ number: next }));
		expect(heading()).toBe(m.session_start_question({ number: next }));
		return sent;
	}

	it("starts the session after the latest one on the phone's date, closes, and shows it", async () => {
		const sent = await ask(afterTwoSessions());

		await press(m.session_start({ number: 3 }));

		await inBar(m.session_name({ number: 3 }));
		expect(sent).toEqual([{ follows: 'second', date: '2026-12-30' }]);
		expect(screen.queryByRole('dialog')).toBeNull();
		// Read again since: the next one is offered by its own number.
		await fireEvent.click(await inBar(m.session_name({ number: 3 })));
		expect(
			await sheet().findByRole('button', { name: m.session_start({ number: 4 }) })
		).toBeTruthy();
		expect(sheet().getByText(m.session_date_today({ date: shownDate('2026-12-30') }))).toBeTruthy();
		expect(sheet().queryByRole('alert')).toBeNull();
	});

	it('starts the first session from the bar of a campaign without one', async () => {
		const sent = await ask(saltRoad());

		await press(m.session_start({ number: 1 }));

		await inBar(m.session_name({ number: 1 }));
		expect(sent).toEqual([{ follows: null, date: '2026-12-30' }]);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('shows the session it started and no number for the next one when the campaign cannot be read after it', async () => {
		let down = false;
		const notebook = afterTwoSessions();
		const server = serving(notebook, () =>
			down ? new Response(null, { status: 503 }) : undefined
		);
		vi.stubGlobal('fetch', async (request: Request) => {
			const response = await server(request);
			if (request.method === 'POST') down = true;
			return response;
		});
		renderWith(answered);
		await fireEvent.click(await inBar(m.session_name({ number: 2 })));
		await press(m.session_start({ number: 3 }));
		await press(m.session_start({ number: 3 }));

		await fireEvent.click(await inBar(m.session_name({ number: 3 })));

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(sheet().queryByRole('button', { name: /^Start/ })).toBeNull();
	});

	it('sends what was asked about when another user started that session meanwhile, and claims nothing', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		addSession(notebook, '2026-12-29');
		returnToThePage();
		await inBar(m.session_name({ number: 3 }));
		expect(heading()).toBe(m.session_start_question({ number: 3 }));

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_was_there({ number: 3 }));
		expect(sent).toEqual([{ follows: 'second', date: '2026-12-30' }]);
		expect(heading()).toBe(m.session_name({ number: 3 }));
		expect(sheet().getByText(shownDate('2026-12-29'))).toBeTruthy();
		expect(
			await sheet().findByRole('button', { name: m.session_start({ number: 4 }) })
		).toBeTruthy();
		expect(notebook.sessions).toHaveLength(3);
	});

	it('shows the latest session when the campaign has moved on, and starts nothing by itself', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		addSession(notebook, '2026-12-29');
		addSession(notebook, '2026-12-30');

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_moved_on());
		expect(heading()).toBe(m.session_name({ number: 4 }));
		const start = await sheet().findByRole('button', { name: m.session_start({ number: 5 }) });
		expect(sent).toHaveLength(1);
		await fireEvent.click(start);
		await press(m.session_start({ number: 5 }));
		await inBar(m.session_name({ number: 5 }));
		expect(sent[1]).toMatchObject({ follows: 'started-4' });
	});

	it('says that there is no session any more, and offers the first', async () => {
		const notebook = afterTwoSessions();
		const sent = await ask(notebook);
		// As after a backup was put back.
		notebook.sessions = [];
		notebook.campaigns = saltRoad().campaigns;

		await press(m.session_start({ number: 3 }));

		await sheet().findByText(m.session_moved_on_none());
		expect(heading()).toBe(m.session_none());
		await press(m.session_start({ number: 1 }));
		await press(m.session_start({ number: 1 }));
		await inBar(m.session_name({ number: 1 }));
		expect(sent[1]).toEqual({ follows: null, date: '2026-12-30' });
	});

	it.each<[string, () => Response, string]>([
		[
			'the server cannot save right now',
			() => new Response(null, { status: 503 }),
			m.server_error({ status: 503 })
		],
		['the login has ended', notLoggedIn, m.login_ended()],
		['the user has no member any more', notAMember, m.not_saved_not_in_roster()]
	])('says why it was not saved, and sends the same start on Retry: %s', async (_, refuse, why) => {
		let refuses = true;
		const sent = await ask(afterTwoSessions(), () => (refuses ? refuse() : undefined));

		await press(m.session_start({ number: 3 }));

		const alert = await sheet().findByRole('alert');
		expect(alert.textContent.replaceAll(/\s+/g, ' ').trim()).toBe(`${m.sheet_not_saved()} ${why}`);
		refuses = false;
		expect(sent).toHaveLength(1);
		await press(m.sheet_retry());
		await inBar(m.session_name({ number: 3 }));
		expect(sent[1]).toEqual(sent[0]);
	});

	it('takes the question away with the button when the user turns out to have no member', async () => {
		const notebook = saltRoad();
		await ask(notebook);
		notebook.members = [];

		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog')).toBeNull();
		});
		notebook.members = saltRoad().members;
		returnToThePage();
		await inBar(m.session_start({ number: 1 }));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('reads the campaign after a failed start is left, which may have arrived after all', async () => {
		const notebook = afterTwoSessions();
		await ask(notebook, () => {
			addSession(notebook, '2026-12-30');
			return new Response(null, { status: 502 });
		});
		await press(m.session_start({ number: 3 }));
		await sheet().findByRole('alert');

		await press(m.session_start_cancel());

		await inBar(m.session_name({ number: 3 }));
		expect(sheet().queryByRole('alert')).toBeNull();
	});

	it('says that a start failed when the sheet went meanwhile, and goes on with it from the bar', async () => {
		const answer = Promise.withResolvers<Response | undefined>();
		let first = true;
		const sent = await ask(afterTwoSessions(), () => {
			if (!first) return undefined;
			first = false;
			return answer.promise;
		});
		await press(m.session_start({ number: 3 }));
		// As Android's second Back closes it.
		screen.getByRole<HTMLDialogElement>('dialog').close();
		flushSync();

		answer.resolve(new Response(null, { status: 503 }));

		await screen.findByText(m.session_start_failed({ number: 3 }));
		expect(screen.queryByRole('dialog')).toBeNull();
		await fireEvent.click(await inBar(m.session_name({ number: 2 })));
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		await press(m.sheet_retry());
		await inBar(m.session_name({ number: 3 }));
		expect(sent[1]).toEqual(sent[0]);
	});

	it('says nothing of a failure when the campaign had moved on and the sheet went meanwhile', async () => {
		const answer = Promise.withResolvers<undefined>();
		const notebook = afterTwoSessions();
		await ask(notebook, async () => {
			await answer.promise;
			return undefined;
		});
		await press(m.session_start({ number: 3 }));
		// As Android's second Back closes it.
		screen.getByRole<HTMLDialogElement>('dialog').close();
		flushSync();
		addSession(notebook, '2026-12-29');
		addSession(notebook, '2026-12-30');

		answer.resolve(undefined);

		const button = await inBar(m.session_name({ number: 4 }));
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		await fireEvent.click(button);
		expect(sheet().getByText(m.session_moved_on())).toBeTruthy();
	});

	it('keeps the sheet open while a start that failed is tried again', async () => {
		const answer = Promise.withResolvers<undefined>();
		let first = true;
		await ask(afterTwoSessions(), async () => {
			if (first) {
				first = false;
				return new Response(null, { status: 503 });
			}
			await answer.promise;
			return undefined;
		});
		await press(m.session_start({ number: 3 }));
		await sheet().findByRole('alert');

		await press(m.sheet_retry());

		expect(sheet().getByText(m.sheet_saving())).toBeTruthy();
		expect(sheet().queryByRole('alert')).toBeNull();
		answer.resolve(undefined);
		await inBar(m.session_name({ number: 3 }));
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('leaves nothing that opens or sends later when the user logs out during a start', async () => {
		const answer = Promise.withResolvers<Response>();
		const sent = await ask(afterTwoSessions(), () => answer.promise);
		await press(m.session_start({ number: 3 }));

		login.ended = true;
		login.loggedOut = true;
		flushSync();
		expect(screen.queryByRole('dialog')).toBeNull();
		answer.resolve(notLoggedIn());
		await answer.promise;
		// As if the page went on after a new login.
		login.ended = false;
		login.loggedOut = false;
		returnToThePage();

		await inBar(m.session_name({ number: 2 }));
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByText(m.session_start_failed({ number: 3 }))).toBeNull();
		expect(sent).toHaveLength(1);
	});
});

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		duringSession2();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
		tearDown();
	});

	/** A new entry goes into session 2 without a question. */
	const duringSession2 = () => vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
	/** A new entry asks. */
	const aWeekLater = () => vi.setSystemTime(new Date(2026, 11, 30, 20, 0));

	const field = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
	const type = async (text: string) => fireEvent.input(await field(), { target: { value: text } });
	const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
	const write = async (text: string) => {
		await type(text);
		await press(m.bar_send());
	};
	const journal = () => within(screen.getByRole('region', { name: m.panel_journal() }));
	const state = () => within(screen.getByRole('article')).getByRole('status').textContent.trim();
	const alert = () =>
		within(screen.getByRole('article')).getByRole('alert').textContent.replace(/\s+/g, ' ').trim();
	const asksFor = (number: number) =>
		screen.findByRole('button', { name: m.session_add({ number }) });

	/**
	 * The page at the inn's address, of a server that holds `notebook`; `answer`
	 * comes in place of the `server`'s to a text. Gives the texts the server is sent.
	 */
	function open(
		notebook: Notebook,
		answer: () => Response | undefined | Promise<Response | undefined> = () => undefined,
		server = serving(notebook)
	) {
		const sent: Record<string, unknown>[] = [];
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') {
				sent.push((await request.clone().json()) as Record<string, unknown>);
				const instead = await answer();
				if (instead) return instead;
			}
			return server(request);
		});
		return { ...renderAt('inn'), sent };
	}

	it("adds to tonight's entry, shows it at once, and goes on in the empty field", async () => {
		const { sent } = open(withJournal());
		expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));

		await write('Dark\nby nine.');

		expect(await journal().findByText(/Dark\s+by nine\./)).toBeTruthy();
		expect(journal().getByText('Open again.')).toBeTruthy();
		expect(sent).toMatchObject([{ text: 'Dark\nby nine.', session_id: 'second' }]);
		expect(sent[0]).not.toHaveProperty('start');
		expect((await field()).value).toBe('');
		expect(document.activeElement).toBe(await field());
		expect(state()).toBe(m.bar_added({ number: 2 }));
		// Its row, once the campaign was read again.
		const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
		await vi.waitFor(() => {
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
		});
	});

	it('shows what was added, and the session it started, also when nothing can be read after it', async () => {
		const notebook = saltRoad();
		let down = false;
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (down && request.method === 'GET') return new Response(null, { status: 503 });
			const response = await server(request);
			if (request.method === 'POST') down = true;
			return response;
		});
		renderAt('inn');

		await write('Dark by nine.');

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(journal().getByText('Dark by nine.')).toBeTruthy();
		expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
	});

	it('starts the first session with the first text, without asking', async () => {
		const { sent } = open(saltRoad());
		expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 1 }));

		await write('Closed.');

		expect(await screen.findByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
		expect(sent).toMatchObject([{ text: 'Closed.', start: { follows: null, date: '2026-12-23' } }]);
		expect(sent[0]).not.toHaveProperty('session_id');
		expect(state()).toBe(m.bar_added({ number: 1 }));
	});

	describe('a while after the latest session', () => {
		beforeEach(aWeekLater);

		/** A notebook, and what has another user's session of last week be there as the first text arrives. */
		function withSessionThatIsOver(): [Notebook, () => undefined] {
			const notebook = withJournal();
			let first = true;
			return [
				notebook,
				() => {
					if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
					first = false;
					return undefined;
				}
			];
		}

		it('asks, and adds to that session once told to, in every panel and for 20 hours', async () => {
			const { sent, rerender } = open(withJournal());
			await type('Dark by nine.');
			expect(screen.getByRole<HTMLButtonElement>('button', { name: m.bar_send() }).disabled).toBe(
				true
			);

			await press(m.session_add({ number: 2 }));
			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toMatchObject([{ session_id: 'second' }]);
			leaveFor('ferryman');
			await rerender({ params: { entity: 'ferryman' } });
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			vi.setSystemTime(new Date(2026, 11, 31, 16, 0));
			vi.advanceTimersByTime(60_000);
			expect(await asksFor(2)).toBeTruthy();
		});

		it('does not ask again once the page is loaded afresh, and starts the session then', async () => {
			const notebook = withJournal();
			const { unmount } = open(notebook);
			await asksFor(2);
			await press(m.session_start({ number: 3 }));
			unmount();

			const { sent } = open(notebook);
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			await write('Dark by nine.');

			await vi.waitFor(() => {
				expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
			});
		});

		it('asks another user who logs in, and forgets the answer of the one before', async () => {
			const notebook = withJournal();
			open(notebook);
			await fireEvent.click(await asksFor(2));
			expect(localStorage).toHaveLength(1);
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
			notebook.members = [{ id: 'joost', name: 'Joost', user_id: 'user-joost', archived: false }];

			returnToThePage();

			expect(await asksFor(2)).toBeTruthy();
			expect(localStorage).toHaveLength(0);
		});

		it('keeps the answer while it is open in a browser that refuses storage', async () => {
			vi.stubGlobal('localStorage', undefined);
			open(withJournal());

			await fireEvent.click(await asksFor(2));

			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 2 }));
		});

		it('starts the next session with the text once told to', async () => {
			const { sent } = open(withJournal());
			await type('Dark by nine.');

			await press(m.session_start({ number: 3 }));
			expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			await press(m.bar_send());

			expect(
				await screen.findByRole('button', { name: m.session_name({ number: 3 }) })
			).toBeTruthy();
			expect(sent).toMatchObject([{ start: { follows: 'second', date: '2026-12-30' } }]);
			expect(state()).toBe(m.bar_added({ number: 3 }));
		});

		it('adds to the session another user started since the campaign was read', async () => {
			const notebook = withJournal();
			const { sent } = open(notebook);
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(sent).toMatchObject([{ session_id: 'started-3' }]);
			});
			expect(sent[0]).not.toHaveProperty('start');
		});

		it('sends the text all the same when the campaign is not read again within five seconds', async () => {
			const notebook = withJournal();
			let silent = false;
			const server = serving(notebook);
			const { sent } = open(notebook, undefined, (request) =>
				silent && request.method === 'GET' && request.url.includes('/api/campaigns')
					? new Promise(() => undefined)
					: server(request)
			);
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));
			silent = true;
			vi.useFakeTimers({ now: new Date(), toFake: ['Date', 'setTimeout', 'setInterval'] });

			await press(m.bar_send());
			await vi.advanceTimersByTimeAsync(4999);
			expect(sent).toEqual([]);
			await vi.advanceTimersByTimeAsync(1);

			expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
		});

		it('says so when another user started that session while the text was on its way', async () => {
			const notebook = withJournal();
			open(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			await type('Dark by nine.');
			await press(m.session_start({ number: 3 }));

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added_was_there({ number: 3 }));
			});
		});

		it.each([
			['add to', m.session_add({ number: 3 }), 3, { session_id: 'started-3' }],
			['start', m.session_start({ number: 4 }), 4, { start: { follows: 'started-3' } }]
		])(
			'keeps a text whose start finds a session that is over, and asks which to %s',
			async (_, answer, number, goesInto) => {
				const { sent } = open(...withSessionThatIsOver());
				await type('Dark by nine.');
				await press(m.session_start({ number: 3 }));

				await press(m.bar_send());

				expect(await asksFor(3)).toBeTruthy();
				expect(alert()).toBe(notSaved(m.not_saved_which_session()));
				expect((await field()).value).toBe('Dark by nine.');
				expect(sent).toMatchObject([{ start: { follows: 'second' } }]);
				// As a click or a key does in a browser; the button then goes with the focus on it.
				screen.getByRole('button', { name: answer }).focus();
				await press(answer);
				expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
				expect(document.activeElement).toBe(await field());
				await press(m.bar_send());
				await vi.waitFor(() => {
					expect(state()).toBe(m.bar_added({ number }));
				});
				expect(sent[1]).toMatchObject({ ...goesInto, request_id: sent[0]?.['request_id'] });
			}
		);

		it('goes on saying anything else that is wrong once the question is answered', async () => {
			const why = notSaved(m.not_saved_no_mention_list());
			duringSession2();
			open(withJournal(), () => noSuchList());
			await write('Dark by nine.');
			await vi.waitFor(() => {
				expect(alert()).toBe(why);
			});
			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			await fireEvent.input(await field(), { target: { value: 'Dark by ten.' } });

			await fireEvent.click(await asksFor(2));

			expect(alert()).toBe(why);
		});

		it('does not ask about a text it sends again, which has its session', async () => {
			duringSession2();
			let first = true;
			const { sent } = open(withJournal(), () => {
				if (!first) return undefined;
				first = false;
				return new Response(null, { status: 503 });
			});
			await write('Dark by nine.');
			await within(screen.getByRole('article')).findByRole('alert');

			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			await press(m.sheet_retry());

			expect(await asksFor(2)).toBeTruthy();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('has the session sheet follow the answer', async () => {
			const takeAway = standInForDialogs();
			open(withJournal());
			await fireEvent.click(await asksFor(2));

			await press(m.session_name({ number: 2 }));

			expect(screen.getByText(m.session_takes_entries())).toBeTruthy();
			cleanup();
			takeAway();
		});

		/** ＋ tapped beside the open panel, and the sheet it opens. */
		async function openAddSheet() {
			await press(m.add_entity());
			return within(screen.getByRole('dialog', { name: m.sheet_heading() }));
		}

		it.each([
			[m.session_add({ number: 2 }), 2, true],
			[m.session_start({ number: 3 }), 3, false]
		])(
			'has the bar and the session sheet follow the answer “%s” given in the sheet that adds an entity',
			async (answer, number, intoLatest) => {
				open(withJournal());
				await asksFor(2);
				const sheet = await openAddSheet();

				await fireEvent.click(sheet.getByRole('button', { name: answer }));

				expect(screen.queryByRole('button', { name: answer })).toBeNull();
				expect(sheet.getByText(m.sheet_session({ number }))).toBeTruthy();
				expect((await field()).placeholder).toBe(m.bar_placeholder({ number }));
				await press(m.sheet_cancel());
				await press(m.session_name({ number: 2 }));
				expect(screen.queryByText(m.session_takes_entries()) !== null).toBe(intoLatest);
			}
		);

		it('has the sheet that adds an entity follow the answer given in the bar', async () => {
			open(withJournal());
			await fireEvent.click(await asksFor(2));

			const sheet = await openAddSheet();

			expect(sheet.getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			expect(sheet.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
		});

		it('asks nowhere once the next session is started from the session sheet', async () => {
			open(withJournal());
			await asksFor(2);
			await press(m.session_name({ number: 2 }));
			const inDialog = (name: string) =>
				fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
			await inDialog(m.session_start({ number: 3 }));
			await inDialog(m.session_start({ number: 3 }));

			await vi.waitFor(async () => {
				expect((await field()).placeholder).toBe(m.bar_placeholder({ number: 3 }));
			});
			expect(screen.queryByRole('dialog')).toBeNull();
			const sheet = await openAddSheet();
			expect(sheet.getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
		});
	});

	it('asks in a panel that stays open past the moment, and sends nothing before the answer', async () => {
		const { sent } = open(withJournal());
		await type('Dark by nine.');
		vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

		await press(m.bar_send());

		expect(await asksFor(2)).toBeTruthy();
		expect(alert()).toBe(notSaved(m.not_saved_which_session()));
		expect((await field()).value).toBe('Dark by nine.');
		await press(m.session_add({ number: 2 }));
		expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		expect(sent).toEqual([]);
	});

	it.each([
		['the server did not answer', () => Promise.reject(new TypeError()), m.server_unreachable()],
		[
			'the server cannot save',
			() => new Response(null, { status: 503 }),
			m.server_error({ status: 503 })
		],
		['the entity is gone', noSuchEntity, m.not_saved_no_entity()],
		['the login has ended', notLoggedIn, m.login_ended()]
	])('keeps the text and says why when %s, and sends the same again', async (_, refusal, why) => {
		let first = true;
		const { sent } = open(withJournal(), () => {
			if (!first) return undefined;
			first = false;
			return refusal();
		});

		await write('Dark by nine.');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(why));
		});
		expect((await field()).value).toBe('Dark by nine.');
		await press(m.sheet_retry());
		await vi.waitFor(() => {
			expect(state()).toBe(m.bar_added({ number: 2 }));
		});
		expect(sent[1]).toEqual(sent[0]);
		expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
	});

	it.each([
		['the campaign has moved on', true],
		['its session is gone', false]
	])('names the session it goes into now when %s', async (_, moved) => {
		const notebook = withJournal();
		let first = true;
		const { sent } = open(notebook, () => {
			if (!first) return undefined;
			first = false;
			const latest = addSession(notebook, '2026-12-23');
			return moved ? sessionMovedOn(latest) : noSuchSession();
		});

		await write('Dark by nine.');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_moved_on({ number: 3 })));
		});
		await press(m.bar_send());
		await vi.waitFor(() => {
			expect(state()).toBe(m.bar_added({ number: 3 }));
		});
		expect(sent[1]).toMatchObject({ session_id: 'started-3', request_id: sent[0]?.['request_id'] });
	});

	it('says that the text mentions what is not there, keeps it, and reads the campaign again', async () => {
		const notebook = withJournal();
		const server = serving(notebook);
		let isRefused = false;
		let readsSince = 0;
		const refuse = () => {
			isRefused = true;
			return noSuchMention();
		};
		open(notebook, refuse, (request) => {
			if (isRefused && request.url.endsWith('/campaigns')) readsSince += 1;
			return server(request);
		});

		await write('Ask @[e:gone].');

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_no_mention()));
		});
		expect((await field()).value).toBe('Ask @[e:gone].');
		await vi.waitFor(() => {
			expect(readsSince).toBeGreaterThan(0);
		});
	});

	it('says that the list of an entity to make is gone, and keeps the text', async () => {
		open(withJournal(), noSuchList);
		const text = `At ${newMention('gone', 'The Dam')}.`;

		await write(text);

		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.not_saved_no_mention_list()));
		});
		expect((await field()).value).toBe(text);
	});

	it('says which mention is plain text once nothing tells what an earlier try made', async () => {
		const answers = [() => Promise.reject(new TypeError()), savedAndRemoved];
		open(withJournal(), () => answers.shift()?.());
		await write(`At ${newMention('places', 'The Dam')}.`);
		await vi.waitFor(() => {
			expect(alert()).toBe(notSaved(m.server_unreachable()));
		});

		await press(m.sheet_retry());

		await vi.waitFor(() => {
			expect(alert()).toBe(
				notSaved(`${m.not_saved_text_removed()} ${m.mention_unlinked({ title: 'The Dam' })}`)
			);
		});
		expect((await field()).value).toBe('At @The Dam.');
		// What is kept has the letters too: a mention would show the same.
		expect(JSON.stringify(localStorage)).toContain('\\"At @The Dam.\\"');
	});

	describe('once an earlier try turns out to have arrived', () => {
		/**
		 * The inn's panel after a save of `first` whose answer was lost though the server had it,
		 * and one of `changed`; gives what the server is sent, and what it holds.
		 */
		async function changeAfterLoss(first = 'Dark by nine.', changed = 'Dark by ten.') {
			const notebook = withJournal();
			const page = open(notebook, undefined, losingFirstAnswer(notebook));
			await write(first);
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			await write(changed);
			return { ...page, notebook };
		}
		const yours = async () =>
			(await bothTexts()).getByRole<HTMLTextAreaElement>('textbox', { name: m.both_yours() });
		const inJournal = (notebook: Notebook) => notebook.journals['inn']?.at(-1)?.text;

		it('shows both texts by itself, says so once, and has thrown nothing away', async () => {
			await changeAfterLoss();

			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			expect((await yours()).value).toBe('Dark by ten.');
			const said = (await bothTexts()).getByText(m.both_about_text({ title: 'The Bitter Cup' }));
			expect(document.activeElement).toBe(said);
			expect(journal().getByText('Dark by nine.')).toBeTruthy();
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect((await field()).value).toBe('Dark by ten.');
		});

		it('shows a mention in the text that arrived by its title', async () => {
			await changeAfterLoss('Ask @[e:ferryman].');

			expect(await savedVersion(m.both_in_journal())).toContain('Ask Find the ferryman.');
		});

		it('shows a mention in what is typed by its title, and adds it as one', async () => {
			const { notebook } = await changeAfterLoss('Dark by nine.', 'Ask @[e:ferryman].');
			expect((await yours()).value).toBe('Ask @Find the ferryman.');

			await fireEvent.input(await yours(), { target: { value: 'Ask @Find the ferryman!' } });
			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(inJournal(notebook)).toMatch(/\n\nAsk @\[e:ferryman\]!$/);
			});
		});

		it('adds what is typed too when the user chooses that, as they changed it there', async () => {
			const { notebook, sent } = await changeAfterLoss();
			await fireEvent.input(await yours(), { target: { value: 'By ten, rather.' } });

			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(noChoice()).toBeNull();
			expect(inJournal(notebook)).toMatch(/Dark by nine\.\n\nBy ten, rather\.$/);
			expect(sent).toHaveLength(3);
			expect((await field()).value).toBe('');
		});

		it('throws what is typed away when the user chooses that, and sends nothing', async () => {
			const { sent } = await changeAfterLoss();
			await bothTexts();

			await press(m.both_leave());

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			expect(noChoice()).toBeNull();
			expect(sent).toHaveLength(2);
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect(Object.keys(localStorage)).toEqual([]);
			expect(document.activeElement).toBe(await field());
		});

		it('keeps the text when the sheet is only closed, and sends nothing before the user chose', async () => {
			const { sent } = await changeAfterLoss();

			await closeChoice();

			expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			expect((await field()).value).toBe('Dark by ten.');
			await press(m.bar_send());
			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			expect(sent).toHaveLength(2);
		});

		it('has nothing to choose once the text is changed back, and is done with it', async () => {
			const { sent } = await changeAfterLoss();

			await fireEvent.input(await yours(), { target: { value: 'Dark by nine. ' } });

			expect((await bothTexts()).getByText(m.both_same())).toBeTruthy();
			expect(screen.queryByRole('button', { name: m.both_add_text() })).toBeNull();
			await press(m.both_done());
			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			expect(sent).toHaveLength(2);
		});

		it('is there again by itself in a page loaded afresh, and a save goes on from it', async () => {
			const { notebook } = await changeAfterLoss();
			await bothTexts();
			cleanup();
			const { sent } = open(notebook);

			expect(await savedVersion(m.both_in_journal())).toContain('Dark by nine.');
			await press(m.both_add_text());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toMatchObject([{ text: 'Dark by ten.' }]);
		});

		it('does not claim words that a build before this one did not keep', async () => {
			const typed = {
				title: 'The Bitter Cup',
				text: 'Dark by ten.',
				requestId: crypto.randomUUID(),
				arrived: true,
				typedAt: 1
			};
			const notebook = withJournal();
			localStorage.setItem(`whatshisname.text.${notebook.user.id}.inn`, JSON.stringify(typed));
			open(notebook);

			expect(await savedVersion(m.both_in_journal())).toContain(m.both_text_not_known());
			expect((await yours()).value).toBe('Dark by ten.');
		});

		it('opens by itself again when what was added there turns out to meet an earlier try too', async () => {
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			open(notebook, () => savedBefore({ ...inn, journal: [entry(2, 'Dark by nine.')] }));
			await write('Dark by ten.');
			await bothTexts();

			await press(m.both_add_text());

			expect(await bothTexts()).toBeTruthy();
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('opens by itself too when send was tapped twice', async () => {
			const held = Promise.withResolvers<Response>();
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			open(notebook, () => held.promise);
			await write('Dark by ten.');
			await press(m.bar_send());

			held.resolve(savedBefore({ ...inn, journal: [entry(2, 'Dark by nine.')] }));

			expect(await bothTexts()).toBeTruthy();
		});

		it('does not open by itself for what another tab learnt since this page was loaded', async () => {
			const notebook = withJournal();
			const key = `whatshisname.text.${notebook.user.id}.inn`;
			const typed = {
				title: 'The Bitter Cup',
				text: 'Dark by ten.',
				requestId: crypto.randomUUID(),
				arrived: false,
				typedAt: 1
			};
			localStorage.setItem(key, JSON.stringify(typed));
			open(notebook);
			expect((await field()).value).toBe('Dark by ten.');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);

			const newValue = JSON.stringify({ ...typed, arrived: true });
			localStorage.setItem(key, newValue);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			});
			expect(noChoice()).toBeNull();
		});

		it('goes from the screen when another tab chose, and does not come back by itself', async () => {
			await changeAfterLoss();
			await bothTexts();
			const [key = ''] = Object.keys(localStorage);
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);

			localStorage.removeItem(key);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

			await vi.waitFor(() => {
				expect(noChoice()).toBeNull();
			});
			expect((await field()).value).toBe('');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('shows to nobody once the user has logged out', async () => {
			await changeAfterLoss();
			await bothTexts();

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(noChoice()).toBeNull();
		});

		it('does not open over the panel of another entity, and waits in its own', async () => {
			const held = Promise.withResolvers<Response>();
			const notebook = withJournal();
			const inn = notebook.entities[0];
			if (!inn) throw new Error('the campaign has no inn');
			const { rerender } = open(notebook, () => held.promise);
			await write('Dark by ten.');
			leaveFor('ferryman');
			await rerender({ params: { entity: 'ferryman' } });

			held.resolve(savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }));

			await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
			expect(noChoice()).toBeNull();
			leaveFor('inn');
			await rerender({ params: { entity: 'inn' } });
			await field();
			expect(alert()).toBe(notSaved(m.not_saved_text_before()));
			expect(noChoice()).toBeNull();
		});
	});

	it('keeps the text in sight of a user who turns out to have no member', async () => {
		const notebook = withJournal();
		open(notebook, () => {
			notebook.members = [];
			return notAMember();
		});

		await write('Dark by nine.');

		expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
		expect(alert()).toBe(notSaved(m.not_saved_not_in_roster()));
		expect((await field()).value).toBe('Dark by nine.');
	});

	it('says on the lists that a text left while it was saved is not, and brings it back', async () => {
		const answer = Promise.withResolvers<Response>();
		const { rerender } = open(withJournal(), () => answer.promise);
		await write('Dark by nine.');
		// Not Retry yet: nothing failed.
		expect(screen.getByRole('button', { name: m.bar_send() })).toBeTruthy();
		leaveFor();
		await rerender({ params: {} });
		const said = m.text_not_saved({ title: 'The Bitter Cup' });
		expect(screen.queryByText(said)).toBeNull();

		answer.reject(new TypeError('connection lost'));

		expect(await screen.findByText(said)).toBeTruthy();
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		expect((await field()).value).toBe('Dark by nine.');
		expect(alert()).toBe(notSaved(m.server_unreachable()));
		expect(screen.queryByText(said)).toBeNull();
	});

	describe('whose entry was removed after an earlier try did arrive', () => {
		/** The first save gets no answer, the second says that, and the server takes any other. */
		function lostThenRemoved() {
			const answers = [() => Promise.reject(new TypeError()), savedAndRemoved];
			return () => answers.shift()?.();
		}
		/** The inn's panel once the page has said it, of a journal without that entry. Gives what the server was sent, and holds. */
		async function removedSince(notebook = withJournal(), server = serving(notebook)) {
			const page = open(notebook, lostThenRemoved(), server);
			await write('Dark by nine.');
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
			});
			return { ...page, notebook };
		}

		it('says so, keeps the text, and adds it as another request once the user sends it', async () => {
			const { notebook, sent } = await removedSince();
			expect((await field()).value).toBe('Dark by nine.');
			expect(sent[1]).toEqual(sent[0]);

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(sent).toHaveLength(3);
			expect(sent[2]).toMatchObject({ text: 'Dark by nine.', session_id: 'second' });
			expect(sent[2]?.['request_id']).not.toBe(sent[0]?.['request_id']);
			expect(notebook.journals['inn']?.at(-1)?.text).toContain('Dark by nine.');
			expect((await field()).value).toBe('');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('takes the entry off the screen, which it reads again for', async () => {
			const notebook = withJournal();
			open(notebook, lostThenRemoved());
			await write('Dark by nine.');
			await screen.findByText('Open again.');
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			notebook.journals['inn'] = [entry(1, 'Closed for the flood.')];

			await press(m.sheet_retry());

			await vi.waitFor(() => {
				expect(screen.queryByText('Open again.')).toBeNull();
			});
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
		});

		it('sends nothing by itself: not as the page is shown again, back online, read by Try again or loaded afresh', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let down = false;
			const { sent } = await removedSince(notebook, (request) =>
				down ? Promise.resolve(new Response(null, { status: 503 })) : server(request)
			);

			down = true;
			returnToThePage();
			await fireEvent.click(await screen.findByRole('button', { name: m.campaign_try_again() }));
			down = false;
			window.dispatchEvent(new Event('online'));
			await fireEvent.click(await screen.findByRole('button', { name: m.campaign_try_again() }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.campaign_behind(), { exact: false })).toBeNull();
			});
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));

			cleanup();
			const later = open(notebook);
			expect((await field()).value).toBe('Dark by nine.');
			expect(alert()).toBe(notSaved(m.not_saved_text_removed()));
			await vi.advanceTimersByTimeAsync(120_000);

			expect(sent).toHaveLength(2);
			expect(later.sent).toEqual([]);
		});

		it('says it no longer once the user empties the field, and keeps nothing', async () => {
			await removedSince();

			await type('');

			await vi.waitFor(() => {
				expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			});
			expect(Object.keys(localStorage)).toEqual([]);
		});
	});

	describe('a text that is not saved', () => {
		/** The page loaded afresh, on what the browser keeps. */
		const loadAgain = () => {
			cleanup();
			return open(withJournal());
		};

		it('is said not to be saved once the page is loaded afresh after a lost answer, and why no longer', async () => {
			const first = open(withJournal(), () => Promise.reject(new TypeError()));
			await write('Dark by nine.');
			await screen.findByRole('alert');

			const second = loadAgain();

			expect((await field()).value).toBe('Dark by nine.');
			expect(alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(second.sent).toEqual(first.sent);
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('is said not to be saved on coming back from logging in again, and is sent on Retry', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let ended = false;
			const { sent } = open(notebook, undefined, (request) =>
				ended ? Promise.resolve(notLoggedIn()) : server(request)
			);
			await type('Dark by nine.');
			ended = true;
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.login_ended()));
			});

			login.ended = false;
			const back = loadAgain();

			await field();
			expect(alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			await press(m.sheet_retry());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect([sent.length, back.sent.length]).toEqual([0, 1]);
		});

		describe('opens a page loaded afresh', () => {
			const typeAgain = async () => {
				open(withJournal());
				await type('Dark by nine.');
			};
			/** Serves the campaign once `until` is there, and tells when the members are answered, the last of a read. */
			function answeringMembers(notebook: Notebook, until?: Promise<undefined>) {
				const server = serving(notebook);
				const answered = vi.fn();
				vi.stubGlobal('fetch', async (request: Request) => {
					await until;
					const answer = await server(request);
					if (request.url.endsWith('/members')) answered();
					return answer;
				});
				return answered;
			}
			/** Lets everything run that waits for nothing but its turn, as a read whose answers are there. */
			const settled = () => new Promise((resolve) => setTimeout(resolve));
			const isFocusedAtEnd = (text: HTMLTextAreaElement) =>
				document.activeElement === text && text.selectionStart === text.value.length;

			it("on that entity's panel, at an address of its own, with the caret at the end of the text", async () => {
				await typeAgain();
				const reads = countingReads(withJournal());

				loadAt();

				const text = await field();
				expect(text.value).toBe('Dark by nine.');
				await vi.waitFor(() => {
					expect(isFocusedAtEnd(text)).toBe(true);
				});
				expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/inn');
				expect(reads()).toBe(1);
			});

			it('without the lists showing before it, and once, also when it is shown again meanwhile', async () => {
				await typeAgain();
				const answered = answeringMembers(withJournal());
				loadAt();
				const there = Promise.withResolvers<undefined>();
				navigation.goto.mockReturnValue(there.promise);

				await vi.waitFor(() => {
					expect(navigation.goto).toHaveBeenCalled();
				});
				flushSync();

				expect(screen.queryByRole('radio')).toBeNull();
				expect(screen.getByText(m.campaign_reading())).toBeTruthy();
				returnToThePage();
				await vi.waitFor(() => {
					expect(answered).toHaveBeenCalledTimes(2);
				});
				await settled();
				there.resolve(undefined);
				expect(await screen.findByRole('link', { name: 'Find the ferryman' })).toBeTruthy();
				expect(navigation.goto).toHaveBeenCalledOnce();
			});

			it('on the lists, which name the text, when it cannot go there', async () => {
				await typeAgain();
				loadAt();
				navigation.goto.mockRejectedValue(new Error('no such page'));

				expect(await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeTruthy();
			});

			it('in the field, when that is the address already', async () => {
				await typeAgain();

				loadAt('inn');

				const text = await field();
				await vi.waitFor(() => {
					expect(isFocusedAtEnd(text)).toBe(true);
				});
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('nowhere else when its address names another entity', async () => {
				await typeAgain();

				loadAt('ferryman');

				// What was typed waits there.
				await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('on the lists, which show the text, once its entity is gone', async () => {
				await typeAgain();
				const notebook = withJournal();
				notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');
				vi.stubGlobal('fetch', serving(notebook));

				loadAt();

				await screen.findByText(m.text_left_over({ title: 'The Bitter Cup' }));
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('on the lists for another user', async () => {
				await typeAgain();
				const user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
				vi.stubGlobal('fetch', serving({ ...withJournal(), user }));

				loadAt();

				await screen.findByRole('link', { name: 'Find the ferryman' });
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('there for a user who lost their member', async () => {
				await typeAgain();
				vi.stubGlobal('fetch', serving({ ...withJournal(), members: [] }));

				loadAt();

				expect((await field()).value).toBe('Dark by nine.');
			});

			it('there once Try again has read the campaign, which could not be read at first', async () => {
				await typeAgain();
				const server = failingAtWill(withJournal());
				server.down = true;
				loadAt();
				const again = await screen.findByRole('button', { name: m.campaign_try_again() });
				server.down = false;

				await fireEvent.click(again);

				expect((await field()).value).toBe('Dark by nine.');
			});

			it('there only as it opens, and not when the user is on the lists and returns to the page', async () => {
				await typeAgain();
				const reads = countingReads(withJournal());
				const page = loadAt();
				await field();
				navigation.goto.mockClear();
				leaveFor();
				await page.rerender({ params: {} });

				returnToThePage();

				await vi.waitFor(() => {
					expect(reads()).toBe(2);
				});
				await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
				await tick();
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('nowhere once the user logged out while the campaign was read', async () => {
				await typeAgain();
				const held = Promise.withResolvers<undefined>();
				const answered = answeringMembers(withJournal(), held.promise);
				loadAt();
				login.ended = true;
				login.loggedOut = true;

				held.resolve(undefined);

				await vi.waitFor(() => {
					expect(answered).toHaveBeenCalled();
				});
				await settled();
				expect(navigation.goto).not.toHaveBeenCalled();
				expect(screen.queryByRole('article')).toBeNull();
			});
		});

		it('says nothing of a failure once the page is loaded afresh when it was never sent', async () => {
			open(withJournal());
			await type('Dark by nine.');

			loadAgain();

			expect((await field()).value).toBe('Dark by nine.');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
			expect(screen.getByRole('button', { name: m.bar_send() })).toBeTruthy();
		});

		it('waits in its own field, also when it was never sent, and the lists say so', async () => {
			const { rerender } = open(withJournal());
			await type('Dark by nine.');

			leaveFor('ferryman');
			await rerender({ params: { entity: 'ferryman' } });
			expect((await field()).value).toBe('');
			await type('Gone since spring.');
			leaveFor();
			await rerender({ params: {} });

			expect(screen.getByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeTruthy();
			expect(screen.getByText(m.text_not_saved({ title: 'Find the ferryman' }))).toBeTruthy();
			leaveFor('inn');
			await rerender({ params: { entity: 'inn' } });
			expect((await field()).value).toBe('Dark by nine.');
			expect(within(screen.getByRole('article')).queryByRole('alert')).toBeNull();
		});

		it('is hidden from another user who logs in, and is there again for its own', async () => {
			const notebook = withJournal();
			const { user, members } = notebook;
			open(notebook);
			await type('Dark by nine.');
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
			notebook.members = [{ id: 'joost', name: 'Joost', user_id: 'user-joost', archived: false }];

			returnToThePage();

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('');
			});
			await type('Open late.');
			Object.assign(notebook, { user, members });
			returnToThePage();
			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Dark by nine.');
			});
		});

		it('is not sent, and says why, when another tab logged in as someone else, until the page is read as theirs', async () => {
			const notebook = withJournal();
			const { sent } = open(notebook);
			await type('Dark by nine.');
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };

			await press(m.bar_send());

			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.not_saved_another_user()));
			});
			expect(sent).toEqual([]);
			expect((await field()).value).toBe('Dark by nine.');

			returnToThePage();

			// Joost has no member here.
			expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
			expect(screen.queryByText('Dark by nine.')).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('leaves the screen when the user logs out, and stays in the browser', async () => {
			open(withJournal());
			await type('Dark by nine.');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('textbox', { name: m.bar_label() })).toBeNull();
			expect(screen.queryByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('shows a mention by its title in the bar, writes nothing back by itself, and sends it as one', async () => {
			open(withJournal());
			await type('Ask @[e:ferryman].');
			const kept = JSON.stringify(localStorage);
			cleanup();

			const { sent } = open(withJournal());

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Ask @Find the ferryman.');
			});
			expect(JSON.stringify(localStorage)).toBe(kept);
			await write('Ask @Find the ferryman!');
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			expect(sent[0]).toMatchObject({ text: 'Ask @[e:ferryman]!' });
		});

		it('shows over the lists once its entity is gone, with the titles of its mentions, until it is thrown away', async () => {
			const notebook = withJournal();
			open(notebook);
			await type(`Ask @[e:ferryman] at ${newMention('places', 'The Dam')}.`);
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

			returnToThePage();

			const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
				name: m.text_left_over({ title: 'The Bitter Cup' })
			});
			expect(left.value).toBe('Ask @Find the ferryman at @The Dam.');
			await press(m.text_throw_away());
			expect(screen.queryByText(m.text_left_over({ title: 'The Bitter Cup' }))).toBeNull();
			expect(document.activeElement).toBe(screen.getByRole('main'));
			expect(localStorage).toHaveLength(0);
		});

		it('stays in sight of a user who lost their member before sending it', async () => {
			const notebook = withJournal();
			open(notebook);
			await type('Dark by nine.');
			notebook.members = [];

			returnToThePage();

			expect(await screen.findByText(m.not_in_roster())).toBeTruthy();
			expect((await field()).value).toBe('Dark by nine.');
		});

		it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
			vi.stubGlobal('localStorage', undefined);
			open(withJournal());

			await type('Dark by nine.');

			expect(screen.getByText(m.text_not_kept())).toBeTruthy();
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(state()).toBe(m.bar_added({ number: 2 }));
			});
			expect(screen.queryByText(m.text_not_kept())).toBeNull();
		});

		it('is sent on Retry when the server could not be asked who is logged in', async () => {
			const server = serving(withJournal());
			let lost = false;
			const { sent } = open(withJournal(), undefined, (request) =>
				lost && request.url.endsWith('/api/me') ? Promise.reject(new TypeError()) : server(request)
			);
			await type('Dark by nine.');
			lost = true;
			await press(m.bar_send());
			await vi.waitFor(() => {
				expect(alert()).toBe(notSaved(m.server_unreachable()));
			});
			expect(sent).toEqual([]);

			lost = false;
			await press(m.sheet_retry());

			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
		});

		it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
			const server = serving(withJournal());
			let silent = false;
			open(withJournal(), undefined, (request) =>
				silent ? new Promise(() => undefined) : server(request)
			);
			await type('Dark');
			const key = localStorage.key(0) ?? '';
			localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('Dark', 'Dark by nine.'));
			silent = true;

			returnToThePage();
			flushSync();

			expect((await field()).value).toBe('Dark by nine.');
		});

		it('is not sent when another tab saved it first, and the campaign is read again', async () => {
			const notebook = withJournal();
			const server = serving(notebook);
			let saves = false;
			const { sent } = open(notebook, undefined, (request) => {
				if (saves && request.url.endsWith('/api/me')) {
					saves = false;
					renameInn(notebook, 'The Sweet Cup');
					const key = localStorage.key(0) ?? '';
					localStorage.removeItem(key);
					window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
				}
				return server(request);
			});
			await type('Dark by nine.');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			saves = true;

			await press(m.bar_send());

			expect(await screen.findByRole('heading', { name: 'The Sweet Cup' })).toBeTruthy();
			expect(sent).toEqual([]);
			expect((await field()).value).toBe('');
		});

		it('follows what another tab types', async () => {
			open(withJournal());
			await type('Dark');
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			const key = localStorage.key(0) ?? '';
			const newValue = (localStorage.getItem(key) ?? '').replace('Dark', 'Dark by nine.');
			localStorage.setItem(key, newValue);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(async () => {
				expect((await field()).value).toBe('Dark by nine.');
			});
		});
	});

	it("shows an answer that comes late for an entity the user has left in no other's panel", async () => {
		const answer = Promise.withResolvers<undefined>();
		const notebook = withJournal();
		// The ferryman's own journal cannot be read: once read, it would hide the inn's.
		const server = serving(notebook, (path) =>
			path.endsWith('/ferryman') ? new Response(null, { status: 503 }) : undefined
		);
		const { rerender } = open(notebook, () => answer.promise, server);
		await write('Dark by nine.');
		leaveFor('ferryman');
		await rerender({ params: { entity: 'ferryman' } });
		await within(screen.getByRole('article', { name: 'Find the ferryman' })).findByText(
			m.journal_not_read(),
			{ exact: false }
		);

		answer.resolve(undefined);

		// Read again once it was saved, which moves the inn's row.
		const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
		await vi.waitFor(() => {
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
		});
		expect(screen.queryByText('Dark by nine.')).toBeNull();
		expect(state()).toBe('');
		// Back at the inn the bar starts afresh.
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		expect(await journal().findByText('Dark by nine.')).toBeTruthy();
		expect(state()).toBe('');
	});
});

describe('adding an entity on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		tearDown();
	});

	const title = () => screen.getByRole('textbox', { name: m.sheet_title() });
	const list = () => screen.getByRole('combobox', { name: m.sheet_list() });
	const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
	const sheet = () => screen.queryByRole('dialog', { name: m.sheet_heading() });
	const tapPlus = async () =>
		fireEvent.click(await screen.findByRole('button', { name: m.add_entity() }));

	/** The titles of the rows highlighted as just added. */
	const added = () =>
		[...document.querySelectorAll('[data-added]')].map((row) => row.textContent.trim());

	/** The page, with the sheet open and the Old Mill typed in it. */
	async function typeOldMill(): Promise<void> {
		renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
	}

	/** Answers a request to add an entity with `answer`, while it gives one. */
	function answeringAdd(notebook: Notebook, answer: () => Response | undefined): void {
		vi.stubGlobal(
			'fetch',
			serving(notebook, (_, request) => (request.method === 'POST' ? answer() : undefined))
		);
	}

	it('closes the sheet once the server has it, shows it on top of its list and says so', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();

		await press(m.sheet_add());

		const rows = within(screen.getByRole('list', { name: 'Quests' }));
		await vi.waitFor(() => {
			expect(rows.getAllByRole('listitem').map((row) => row.textContent.trim())).toEqual([
				'The Old Mill',
				'Find the ferryman'
			]);
		});
		expect(sheet()).toBeNull();
		const said = screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
	});

	describe('with a first entry', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		/** A new entry asks. */
		const aWeekLater = () => vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
		const entryField = () =>
			screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.sheet_first_entry() });
		const inSheet = () => within(screen.getByRole('dialog', { name: m.sheet_heading() }));
		const alert = async () =>
			(await inSheet().findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
		/** What the page says of the entity just added, once it does. */
		const said = async () =>
			(await screen.findByText(/^\s*Added “The Old Mill”/)).textContent.replace(/\s+/g, ' ').trim();
		const addedIn = (words: string) =>
			`${m.entity_added({ title: 'The Old Mill', list: 'Quests' })} ${words}`;

		/**
		 * The page of a server that holds `notebook`, with the sheet open on the Old Mill
		 * and its first entry; `answer` comes in place of the server's to a save. Gives
		 * what the server is sent.
		 */
		async function write(
			notebook: Notebook,
			answer: () => Response | undefined | Promise<Response | undefined> = () => undefined
		) {
			const sent: Record<string, unknown>[] = [];
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method === 'POST') {
					sent.push((await request.clone().json()) as Record<string, unknown>);
					const instead = await answer();
					if (instead) return instead;
				}
				return server(request);
			});
			await typeOldMill();
			await fireEvent.input(entryField(), { target: { value: 'Empty.' } });
			return sent;
		}
		/** Answers the first save with this, and leaves the later ones to the server. */
		function onlyFirst(answer: () => Response): () => Response | undefined {
			let first = true;
			return () => {
				if (!first) return undefined;
				first = false;
				return answer();
			};
		}

		it('saves both for the session it names, and says and shows where the entry went', async () => {
			const notebook = afterTwoSessions();
			const sent = await write(notebook);
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 2 })));
			expect(sent).toMatchObject([{ first_entry: { text: 'Empty.', session_id: 'second' } }]);
			const row = await screen.findByRole('link', { name: /The Old Mill/ });
			expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			await tapPlus();
			expect(entryField().value).toBe('');
		});

		it('names no session for a first entry that was removed after an earlier try did arrive', async () => {
			const notebook = afterTwoSessions();
			const [, session] = notebook.sessions;
			if (!session) throw new Error('there is no second session');
			const entity = {
				id: 'mill',
				list_id: 'quests',
				title: 'The Old Mill',
				summary: '',
				latest_session_number: null
			};
			const answers = [
				() => new Response(null, { status: 503 }),
				() => {
					notebook.entities = [entity, ...notebook.entities];
					const body: AddedEntity = {
						position: 'a-position',
						data: { ...entity, journal: [] },
						session,
						session_started: false
					};
					return Response.json(body);
				}
			];
			await write(notebook, () => answers.shift()?.());
			await press(m.sheet_add());
			await alert();

			await press(m.sheet_retry());

			expect(await said()).toBe(addedIn(m.entity_added_entry_removed()));
		});

		it('starts the first session with it, without asking, and shows that also when nothing can be read after it', async () => {
			const notebook = saltRoad();
			let down = false;
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (down && request.method === 'GET') return new Response(null, { status: 503 });
				const response = await server(request);
				if (request.method === 'POST') down = true;
				return response;
			});
			await typeOldMill();
			await fireEvent.input(entryField(), { target: { value: 'Empty.' } });
			expect(inSheet().getByText(m.sheet_session({ number: 1 }))).toBeTruthy();

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 1 })));
			expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeTruthy();
			expect(notebook.sessions).toHaveLength(1);
		});

		it('asks a while later, and starts the next session once told to', async () => {
			aWeekLater();
			const sent = await write(afterTwoSessions());
			expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);

			await press(m.session_start({ number: 3 }));
			expect(inSheet().getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 3 })));
			expect(sent).toMatchObject([
				{ first_entry: { start: { follows: 'second', date: '2026-12-30' } } }
			]);
		});

		it('adds to the session another user started since the campaign was read', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			const sent = await write(notebook);
			await press(m.session_start({ number: 3 }));
			addSession(notebook, '2026-12-30');

			await press(m.sheet_add());

			await said();
			expect(sent).toMatchObject([{ first_entry: { session_id: 'started-3' } }]);
			expect(notebook.sessions).toHaveLength(3);
		});

		it('says so when another user started that session while it was on its way', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			await write(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			await press(m.session_start({ number: 3 }));

			await press(m.sheet_add());

			expect(await said()).toBe(addedIn(m.entity_added_entry_was_there({ number: 3 })));
		});

		it('keeps a first entry whose start finds a session that is over, and asks which it goes into', async () => {
			aWeekLater();
			const notebook = afterTwoSessions();
			let first = true;
			const sent = await write(notebook, () => {
				// Started by another user last week, after what this page read.
				if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
				first = false;
				return undefined;
			});
			await press(m.session_start({ number: 3 }));

			await press(m.sheet_add());

			const add = await inSheet().findByRole('button', { name: m.session_add({ number: 3 }) });
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			expect(entryField().value).toBe('Empty.');
			add.focus();
			await fireEvent.click(add);
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(document.activeElement).toBe(entryField());
			await press(m.sheet_add());
			expect(await said()).toBe(addedIn(m.entity_added_entry({ number: 3 })));
			expect(sent[1]).toMatchObject({
				request_id: sent[0]?.['request_id'],
				first_entry: { session_id: 'started-3' }
			});
		});

		it('asks in a sheet that stays open past the moment, and sends nothing before the answer', async () => {
			const sent = await write(afterTwoSessions());
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

			await press(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			expect(entryField().value).toBe('Empty.');
			await press(m.session_add({ number: 2 }));
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(sent).toEqual([]);
		});

		it.each([
			['the campaign has moved on', true],
			['its session is gone', false]
		])('names the session it goes into now when %s', async (_, moved) => {
			const notebook = afterTwoSessions();
			const sent = await write(
				notebook,
				onlyFirst(() => {
					const latest = addSession(notebook, '2026-12-23');
					return moved ? sessionMovedOn(latest) : noSuchSession();
				})
			);

			await press(m.sheet_add());

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_entry_moved_on({ number: 3 })));
			});
			expect(inSheet().getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
			await press(m.sheet_add());
			await said();
			expect(sent[1]).toMatchObject({
				request_id: sent[0]?.['request_id'],
				first_entry: { session_id: 'started-3' }
			});
		});

		it('sends the same again on Retry a while later, and asks nothing about it', async () => {
			const sent = await write(
				afterTwoSessions(),
				onlyFirst(() => new Response(null, { status: 503 }))
			);
			await press(m.sheet_add());
			await alert();

			aWeekLater();
			vi.advanceTimersByTime(60_000);
			flushSync();
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			expect(screen.queryByRole('button', { name: m.session_add({ number: 2 }) })).toBeNull();
			await press(m.sheet_retry());

			await said();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('names no session on Retry of a start once another session is the latest', async () => {
			const notebook = saltRoad();
			await write(notebook, () => new Response(null, { status: 503 }));
			await press(m.sheet_add());
			await alert();
			expect(inSheet().getByText(m.sheet_session({ number: 1 }))).toBeTruthy();
			addSession(notebook, '2026-12-23');

			returnToThePage();

			await screen.findByRole('button', { name: m.session_name({ number: 1 }), hidden: true });
			expect(inSheet().queryByText(/^Goes into/)).toBeNull();
		});

		it('brings it back with ＋ after the sheet closed without Cancel, also without a title', async () => {
			await write(afterTwoSessions());
			await fireEvent.input(title(), { target: { value: '' } });
			(sheet() as HTMLDialogElement).close();
			await vi.waitFor(() => {
				expect(sheet()).toBeNull();
			});

			await tapPlus();

			expect(entryField().value).toBe('Empty.');
			await press(m.sheet_cancel());
			await tapPlus();
			expect(entryField().value).toBe('');
		});

		it('keeps it in sight of a user who turns out to have no member', async () => {
			const notebook = afterTwoSessions();
			await write(notebook, () => {
				notebook.members = [];
				return notAMember();
			});

			await press(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_not_in_roster()));
			await screen.findByText(m.not_in_roster());
			expect(entryField().value).toBe('Empty.');
		});
	});

	it('starts afresh for the next entity, on the list in view, and no longer says the last was added', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		await press(m.sheet_add());
		await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }));
		// Its row comes with the read after it, and brings its list into view.
		await screen.findByRole('link', { name: 'The Old Mill' });
		expect(added()).toEqual(['The Old Mill']);

		await tapPlus();

		expect(title()).toHaveProperty('value', '');
		expect(list()).toHaveProperty('value', 'places');
		expect(added()).toEqual([]);
		expect(
			screen.queryByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }))
		).toBeNull();
	});

	/** The words of each entity the sheet offers to write on. */
	const matches = () =>
		within(screen.getByRole('dialog'))
			.queryAllByRole('listitem')
			.map((row) => row.textContent);

	/** The page, at its lists or an entity's address, with the sheet open on 'cup', once it shows the inn, which matches. */
	async function typeCup(entity?: string) {
		const page = entity === undefined ? renderWith(answered) : renderAt(entity);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'cup' } });
		await vi.waitFor(() => {
			expect(matches()).toEqual([expect.stringContaining('The Bitter Cup')]);
		});
		return page;
	}

	it('closes the sheet when the browser goes to an entity, and keeps the title for ＋, with what matches it', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		const { rerender } = await typeCup();

		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });

		expect(sheet()).toBeNull();
		expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();

		await rerender({ params: {} });
		await tapPlus();
		expect(title()).toHaveProperty('value', 'cup');
		await vi.waitFor(() => {
			expect(matches()).toEqual([expect.stringContaining('The Bitter Cup')]);
		});
	});

	describe('writing on an entity that matches', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		const turned = () =>
			screen.queryByRole<HTMLDialogElement>('dialog', {
				name: m.sheet_heading_write_on({ title: 'The Bitter Cup' })
			});
		const inSheet = () => within(turned() as HTMLElement);
		const sheetField = () =>
			inSheet().getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
		const pressIn = (name: string) => fireEvent.click(inSheet().getByRole('button', { name }));
		const alert = async () =>
			(await inSheet().findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
		const wroteIn = (number: number) => m.text_added({ title: 'The Bitter Cup', number });
		const leftInSheet = m.sheet_text_not_saved({ title: 'The Bitter Cup' });

		/**
		 * The page of a server that holds `notebook`, whose sheet was turned into writing
		 * on the inn, with a text; `answer` comes in place of the server's to a save.
		 * Gives the address and the body of each save.
		 */
		async function write(
			notebook: Notebook,
			answer: () => Response | undefined = () => undefined,
			entity?: string
		) {
			const sent: { to: string | undefined; body: Record<string, unknown> }[] = [];
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method !== 'POST') return server(request);
				const body = (await request.clone().json()) as Record<string, unknown>;
				sent.push({ to: request.url.split('/salt-road/')[1], body });
				return answer() ?? server(request);
			});
			await typeCup(entity);
			await pressMatch();
			await fireEvent.input(sheetField(), { target: { value: 'Dark by nine.' } });
			return sent;
		}
		const pressMatch = () =>
			fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Cup/ }));
		const unavailable = () => new Response(null, { status: 503 });
		/** Answers the first save with this, and leaves the later ones to the server. */
		function onlyFirst(answer: () => Response): () => Response | undefined {
			let first = true;
			return () => {
				if (!first) return undefined;
				first = false;
				return answer();
			};
		}
		/** What Esc, or a tap beside the sheet, comes down to. */
		async function closeSheet(): Promise<void> {
			turned()?.close();
			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
		}

		it('adds the text to its journal and no entity, says where it went, and starts afresh on ＋', async () => {
			const notebook = withJournal();
			const sent = await write(notebook);
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();

			await pressIn(m.sheet_add());

			const said = await screen.findByText(wroteIn(2));
			expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
			expect(turned()).toBeNull();
			expect(sent).toMatchObject([
				{ to: 'entities/inn/journal/append', body: { text: 'Dark by nine.', session_id: 'second' } }
			]);
			expect(notebook.entities).toHaveLength(3);
			const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
			await vi.waitFor(() => {
				expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			});
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
			expect(screen.queryByText(wroteIn(2))).toBeNull();
		});

		it("shows the text in its open panel's journal, and leaves the text typed in that panel alone", async () => {
			const sent = await write(withJournal(), undefined, 'inn');
			await closeSheet();
			const panel = within(screen.getByRole('article', { name: 'The Bitter Cup' }));
			const bar = () => panel.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar(), { target: { value: 'Its roof leaks.' } });
			await tapPlus();

			await pressIn(m.sheet_add());

			expect(await panel.findByText(/Dark by nine\./)).toBeTruthy();
			expect(bar().value).toBe('Its roof leaks.');
			expect(sent).toHaveLength(1);
		});

		it('says so when another user started that session while the text was on its way', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			const notebook = withJournal();
			const sent = await write(notebook, () => {
				addSession(notebook, '2026-12-30');
				return undefined;
			});
			expect(inSheet().getByRole('button', { name: m.sheet_add() })).toHaveProperty(
				'disabled',
				true
			);
			await pressIn(m.session_start({ number: 3 }));

			await pressIn(m.sheet_add());

			expect(
				await screen.findByText(m.text_added_was_there({ title: 'The Bitter Cup', number: 3 }))
			).toBeTruthy();
			expect(sent).toMatchObject([{ body: { start: { follows: 'second' } } }]);
		});

		it('asks in a sheet that stays open past the moment, and sends nothing before the answer', async () => {
			const sent = await write(withJournal());
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));

			await pressIn(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			await pressIn(m.session_add({ number: 2 }));
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(sent).toEqual([]);
		});

		it('says once that it is not saved, keeps it for ＋ with its entity, and sends the same on Retry a while later', async () => {
			const sent = await write(withJournal(), onlyFirst(unavailable));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.server_error({ status: 503 })));
			// It may have arrived: as a first entry it would then be in the notebook twice.
			expect(inSheet().getByRole('button', { name: m.sheet_add_instead() })).toHaveProperty(
				'disabled',
				true
			);
			await closeSheet();
			expect(screen.getByText(leftInSheet)).toBeTruthy();
			expect(screen.queryByText(m.text_not_saved({ title: 'The Bitter Cup' }))).toBeNull();
			expect(screen.queryByText(m.entity_not_saved({ title: 'cup' }))).toBeNull();

			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			await tapPlus();

			expect(screen.queryByText(leftInSheet)).toBeNull();
			expect(sheetField().value).toBe('Dark by nine.');
			expect(inSheet().getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			await pressIn(m.sheet_retry());
			expect(await screen.findByText(wroteIn(2))).toBeTruthy();
			expect(sent[1]).toEqual(sent[0]);
		});

		it('says that the text is kept when the login has ended', async () => {
			await write(withJournal(), onlyFirst(notLoggedIn));

			await pressIn(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.login_ended()));
		});

		it('says that the entity is gone, and lets the text go into a new one', async () => {
			const sent = await write(withJournal(), onlyFirst(noSuchEntity));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_match_gone({ title: 'The Bitter Cup' })));

			await pressIn(m.sheet_add_instead());
			await press(m.sheet_add());

			await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
			expect(sent[1]).toMatchObject({
				to: 'entities',
				body: { title: 'cup', first_entry: { text: 'Dark by nine.' } }
			});
		});

		it('names the journal that an earlier try did arrive in', async () => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			await write(notebook, () => savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }));

			await pressIn(m.sheet_add());

			await closeChoice();
			expect(await alert()).toBe(notSaved(m.not_saved_match_before({ title: 'The Bitter Cup' })));
			expect(sheetField().value).toBe('Dark by nine.');
			// As a first entry it could be in the notebook twice.
			expect(inSheet().getByRole('button', { name: m.sheet_add_instead() })).toHaveProperty(
				'disabled',
				true
			);
		});

		it.each([
			['adds the text there too', m.both_add_text(), 2],
			['adds nothing more', m.both_leave(), 1]
		])('lets the user choose then, and %s', async (_, choice, saves) => {
			const notebook = withJournal();
			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			const sent = await write(
				notebook,
				onlyFirst(() => savedBefore({ ...inn, journal: [entry(2, 'Dark.')] }))
			);
			await pressIn(m.sheet_add());
			expect((await bothTexts()).getByText(m.both_about_text({ title: inn.title }))).toBeTruthy();

			await press(choice);

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(sent).toHaveLength(saves);
			expect(sent.every(({ to }) => to === 'entities/inn/journal/append')).toBe(true);
			expect(Object.keys(localStorage)).toEqual([]);
			expect(screen.queryByText(leftInSheet)).toBeNull();
		});

		it('names the session it goes into now when the campaign has moved on, and adds it there', async () => {
			const notebook = withJournal();
			const sent = await write(
				notebook,
				onlyFirst(() => sessionMovedOn(addSession(notebook, '2026-12-23')))
			);

			await pressIn(m.sheet_add());

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_match_moved_on({ number: 3 })));
			});
			await pressIn(m.sheet_add());
			expect(await screen.findByText(wroteIn(3))).toBeTruthy();
			expect(sent[1]).toMatchObject({ body: { session_id: 'started-3' } });
		});

		it('keeps a text whose start finds a session that is over, and only asks until that is answered', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));
			const notebook = withJournal();
			let first = true;
			const sent = await write(notebook, () => {
				// Started by another user last week, after what this page read.
				if (first) addSession(notebook, '2026-12-24', '2026-12-25T16:00:00.000Z');
				first = false;
				return undefined;
			});
			await pressIn(m.session_start({ number: 3 }));

			await pressIn(m.sheet_add());

			const add = await inSheet().findByRole('button', { name: m.session_add({ number: 3 }) });
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));
			add.focus();
			await fireEvent.click(add);
			expect(inSheet().queryByRole('alert')).toBeNull();
			expect(document.activeElement).toBe(sheetField());
			await pressIn(m.sheet_add());
			expect(await screen.findByText(wroteIn(3))).toBeTruthy();
			expect(sent[1]?.body).toMatchObject({
				text: 'Dark by nine.',
				session_id: 'started-3',
				request_id: sent[0]?.body['request_id']
			});
		});

		describe('whose entry was removed after an earlier try did arrive', () => {
			/** The sheet once it has said it. Gives what the server was sent. */
			async function removedSince() {
				const answers = [unavailable, savedAndRemoved];
				const sent = await write(withJournal(), () => answers.shift()?.());
				await pressIn(m.sheet_add());
				await alert();
				await pressIn(m.sheet_retry());
				await vi.waitFor(async () => {
					expect(await alert()).toBe(
						notSaved(m.not_saved_match_removed({ title: 'The Bitter Cup' }))
					);
				});
				expect(sheetField().value).toBe('Dark by nine.');
				return sent;
			}

			it('says so, also in a page loaded afresh, and adds the text there as another request', async () => {
				const sent = await removedSince();
				loadAt();
				await vi.waitFor(() => {
					expect(turned()).toBeTruthy();
				});

				expect(await alert()).toBe(
					notSaved(m.not_saved_match_removed({ title: 'The Bitter Cup' }))
				);
				expect(sent).toHaveLength(2);
				await pressIn(m.sheet_add());

				expect(await screen.findByText(wroteIn(2))).toBeTruthy();
				expect(sent[2]).toMatchObject({
					to: 'entities/inn/journal/append',
					body: { text: 'Dark by nine.' }
				});
				expect(sent[2]?.body['request_id']).not.toBe(sent[0]?.body['request_id']);
			});

			it('lets the text go into a new entity, since it is in no journal', async () => {
				const sent = await removedSince();

				await pressIn(m.sheet_add_instead());
				await press(m.sheet_add());

				await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
				expect(sent[2]).toMatchObject({
					to: 'entities',
					body: { first_entry: { text: 'Dark by nine.' } }
				});
			});
		});

		it('names the session it goes into once a read finds the one another user started, after it asked which', async () => {
			const notebook = withJournal();
			const sent = await write(notebook);
			vi.setSystemTime(new Date('2026-12-24T15:30:00Z'));
			await pressIn(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_which_session()));

			addSession(notebook, '2026-12-24');
			returnToThePage();

			await vi.waitFor(async () => {
				expect(await alert()).toBe(notSaved(m.not_saved_match_moved_on({ number: 3 })));
			});
			expect(sent).toEqual([]);
		});

		it.each([
			['after the text was saved', () => undefined, () => screen.findByText(wroteIn(2))],
			['while the sheet says that it is not saved', unavailable, alert],
			[
				'while the page says that it is not saved',
				unavailable,
				async () => {
					await alert();
					await closeSheet();
				}
			]
		])('takes the entity off the screen when the user logs out %s', async (_, answer, settled) => {
			await write(withJournal(), answer);
			await pressIn(m.sheet_add());
			await settled();
			expect(document.body.textContent).toContain('The Bitter Cup');

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(document.body.textContent).not.toContain('The Bitter Cup');
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('throws the text and the title away on Cancel, and shows what a save that seemed to fail added', async () => {
			const notebook = withJournal();
			await write(notebook, unavailable);
			await pressIn(m.sheet_add());
			await alert();
			notebook.entities = notebook.entities.map((each) => ({ ...each, latest_session_number: 2 }));

			await pressIn(m.sheet_cancel());

			const row = await screen.findByRole('link', { name: /The Bitter Cup/, hidden: true });
			await vi.waitFor(() => {
				expect(row.textContent).toContain(m.row_latest_session({ number: 2 }));
			});
			expect(screen.queryByText(leftInSheet)).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
		});
	});

	it('says that it reads, and not that there is no entity, until a read has looked for one another user added', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		let holds = false;
		vi.stubGlobal('fetch', async (request: Request) => {
			if (holds && request.url.endsWith('/entities')) await held.promise;
			return server(request);
		});
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		notebook.entities = [
			{
				id: 'cupboard',
				list_id: 'places',
				title: 'The Cupboard',
				summary: '',
				latest_session_number: null
			},
			...notebook.entities
		];
		holds = true;

		leaveFor('cupboard');
		await rerender({ params: { entity: 'cupboard' } });

		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(screen.getByText(m.campaign_reading())).toBeTruthy();
		held.resolve(undefined);
		expect(await screen.findByRole('article', { name: 'The Cupboard' })).toBeTruthy();
		expect(screen.queryByText(m.campaign_reading())).toBeNull();
	});

	it('does not say that there is no entity when the read that looked for it failed', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined))
		);
		const { rerender } = renderWith(answered);
		await screen.findByText('Find the ferryman');
		down = true;

		leaveFor('cupboard');
		await rerender({ params: { entity: 'cupboard' } });

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
	});

	it('adds the entity all the same when what matches cannot be read, and says nothing of that', async () => {
		const failed = vi.fn(() => new Response(null, { status: 503 }));
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (path) => (path.endsWith('/title_matches') ? failed() : undefined))
		);
		await typeOldMill();
		await vi.waitFor(() => {
			expect(failed).toHaveBeenCalled();
		});
		expect(screen.queryByRole('alert')).toBeNull();

		await press(m.sheet_add());

		expect(await screen.findByRole('link', { name: 'The Old Mill' })).toBeTruthy();
	});

	it('shows no matches while it saves nor after that failed', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method !== 'POST') return server(request);
			await answer.promise;
			return new Response(null, { status: 503 });
		});
		await typeCup();

		await press(m.sheet_add());
		expect(matches()).toEqual([]);

		answer.resolve(undefined);
		await screen.findByRole('alert');
		expect(matches()).toEqual([]);
	});

	it('asks for no matches once the login has ended', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeCup();

		login.ended = true;
		flushSync();

		expect(matches()).toEqual([]);
	});

	it('stops saying that it was added when the user opens an entity', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		const { rerender } = renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		await press(m.sheet_add());
		const said = await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
		leaveFor('inn');
		await rerender({ params: { entity: 'inn' } });
		arrive({ from: state.page, type: 'link' });
		flushSync();

		expect(said.isConnected).toBe(false);
	});

	it('keeps saying that it was added when the campaign cannot be read after it', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (_, request) => {
				if (request.method === 'POST') down = true;
				else if (down) return new Response(null, { status: 503 });
				return undefined;
			})
		);
		await typeOldMill();

		await press(m.sheet_add());

		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(
			screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
		).toBeTruthy();
		expect(sheet()).toBeNull();
	});

	it('shows its row once Try again has read the campaign after all', async () => {
		let down = false;
		vi.stubGlobal(
			'fetch',
			serving(saltRoad(), (_, request) => {
				if (request.method === 'POST') down = true;
				else if (down) return new Response(null, { status: 503 });
				return undefined;
			})
		);
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		await press(m.sheet_add());
		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByRole('radio', { name: 'Quests' })).toHaveProperty('checked', true);
		const said = screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }));

		down = false;
		await press(m.campaign_try_again());

		await vi.waitFor(() => {
			expect(added()).toEqual(['The Old Mill']);
		});
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
		// The same line as before, so that it is not announced a second time.
		expect(said.isConnected).toBe(true);
	});

	it('leaves the list chosen while the sheet was closed on a save under way', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') await answer.promise;
			return server(request);
		});
		await typeOldMill();
		await press(m.sheet_add());
		// As a phone's Back does, twice in a row.
		(sheet() as HTMLDialogElement).close();
		await fireEvent.click(screen.getByRole('radio', { name: 'Places' }));

		answer.resolve(undefined);

		await vi.waitFor(() => {
			expect(added()).toEqual(['The Old Mill']);
		});
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
	});

	it('stays open with the text when it cannot be saved, says why, and saves it on Retry', async () => {
		let down = true;
		answeringAdd(saltRoad(), () => (down ? new Response(null, { status: 503 }) : undefined));
		await typeOldMill();

		await press(m.sheet_add());
		expect((await screen.findByRole('alert')).textContent.trim()).toBe(
			notSaved(m.server_error({ status: 503 }))
		);
		expect(title()).toHaveProperty('value', 'The Old Mill');

		down = false;
		await press(m.sheet_retry());
		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});
	});

	it.each([
		['the login has ended', notLoggedIn, m.login_ended(), m.sheet_retry()],
		['the user has no member any more', notAMember, m.not_saved_not_in_roster(), m.sheet_retry()],
		['the list is gone', noSuchList, m.not_saved_no_list(), m.sheet_add()],
		[
			'the first entry mentions what is not there',
			noSuchMention,
			m.not_saved_no_mention(),
			m.sheet_add()
		],
		[
			'an earlier try had arrived',
			() =>
				savedBefore({
					id: 'mill',
					list_id: 'quests',
					title: 'The Mill',
					summary: '',
					latest_session_number: null,
					journal: []
				}),
			m.not_saved_before({ title: 'The Mill' }),
			m.sheet_add()
		]
	])(
		'says in the sheet that it is not saved when %s, and what to do',
		async (_, answer, words, action) => {
			answeringAdd(saltRoad(), answer);
			await typeOldMill();

			await press(m.sheet_add());

			// What an earlier try saved is first shown beside what is typed.
			if (words === m.not_saved_before({ title: 'The Mill' })) {
				await closeChoice();
			}
			const alert = await screen.findByRole('alert');
			expect(alert.textContent.trim()).toBe(notSaved(words));
			expect(screen.getByRole('button', { name: action })).toBeTruthy();
			expect(title()).toHaveProperty('value', 'The Old Mill');
		}
	);

	it('says which mention in the first entry is plain text once two entities fit it', async () => {
		const notebook = saltRoad();
		const dam = { list_id: 'places', title: 'The Dam', summary: '', latest_session_number: null };
		notebook.entities.push({ ...dam, id: 'one' }, { ...dam, id: 'other' });
		const mill = { ...dam, id: 'mill', list_id: 'quests', title: 'The Mill', journal: [] };
		answeringAdd(notebook, () => savedBefore(mill));
		await typeOldMill();
		const first = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.sheet_first_entry() });
		await fireEvent.input(first, {
			target: { value: `Near ${newMention('places', 'The Dam')}.` }
		});

		await press(m.sheet_add());
		await closeChoice();

		expect((await screen.findByRole('alert')).textContent.trim()).toBe(
			notSaved(
				`${m.not_saved_before({ title: 'The Mill' })} ${m.mention_unlinked({ title: 'The Dam' })}`
			)
		);
		expect(first.value).toBe('Near @The Dam.');
	});

	it('reads the campaign again when a refusal says that it changed, and asks for another list', async () => {
		const notebook = saltRoad();
		answeringAdd(notebook, noSuchList);
		await typeOldMill();
		notebook.lists = notebook.lists.filter(({ id }) => id !== 'quests');

		await press(m.sheet_add());

		await vi.waitFor(() => {
			expect(list()).toHaveProperty('value', '');
		});
		expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);
	});

	it('brings the text and its list back with ＋ after the sheet closed without Cancel', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		await fireEvent.change(list(), { target: { value: 'places' } });
		// What Esc or a tap beside it comes down to.
		(sheet() as HTMLDialogElement).close();
		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});

		await tapPlus();

		expect(title()).toHaveProperty('value', 'The Old Mill');
		expect(list()).toHaveProperty('value', 'places');
	});

	it('throws the text away on Cancel', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();

		await press(m.sheet_cancel());
		await tapPlus();

		expect(title()).toHaveProperty('value', '');
	});

	it('shows on Cancel what a save that seemed to fail added after all', async () => {
		const notebook = saltRoad();
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			const response = await server(request);
			if (request.method === 'POST') throw new TypeError('connection lost');
			return response;
		});
		await typeOldMill();
		await press(m.sheet_add());
		await screen.findByRole('alert');

		await press(m.sheet_cancel());

		expect(await screen.findByRole('link', { name: 'The Old Mill' })).toBeTruthy();
	});

	it('says that it is not saved while the sheet is closed on a failed save', async () => {
		answeringAdd(saltRoad(), () => new Response(null, { status: 503 }));
		await typeOldMill();
		await press(m.sheet_add());
		await screen.findByRole('alert');
		(sheet() as HTMLDialogElement).close();

		expect(await screen.findByText(m.entity_not_saved({ title: 'The Old Mill' }))).toBeTruthy();
		await tapPlus();
		expect(screen.getByRole('alert')).toBeTruthy();
		expect(screen.queryByText(m.entity_not_saved({ title: 'The Old Mill' }))).toBeNull();
	});

	it('goes on with a save under way when the sheet is closed and opened again, and then closes', async () => {
		const answer = Promise.withResolvers<undefined>();
		const server = serving(saltRoad());
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'POST') await answer.promise;
			return server(request);
		});
		await typeOldMill();
		await press(m.sheet_add());
		// A phone's Back, twice in a row, closes a dialog whatever the page does.
		(sheet() as HTMLDialogElement).close();
		await tapPlus();
		expect(screen.getByText(m.sheet_saving())).toBeTruthy();

		answer.resolve(undefined);

		await vi.waitFor(() => {
			expect(sheet()).toBeNull();
		});
		expect(
			screen.getByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
		).toBeTruthy();
	});

	it('still brings the text back once the login has ended by itself', async () => {
		vi.stubGlobal('fetch', serving(saltRoad()));
		await typeOldMill();
		(sheet() as HTMLDialogElement).close();
		login.ended = true;
		flushSync();

		await tapPlus();

		expect(title()).toHaveProperty('value', 'The Old Mill');
	});

	describe('what is typed in the sheet and not saved', () => {
		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
			vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		const cup = { title: 'The Bitter Cup' };
		const oldMill = m.entity_not_saved({ title: 'The Old Mill' });
		const value = (name: string) =>
			screen.getByRole<HTMLTextAreaElement>('textbox', { name }).value;
		const type = (name: string, text: string) =>
			fireEvent.input(screen.getByRole('textbox', { name }), { target: { value: text } });
		const alert = async () =>
			(await within(screen.getByRole('dialog')).findByRole('alert')).textContent
				.replace(/\s+/g, ' ')
				.trim();

		/** Has the page ask a server that holds `notebook`, except where `answer` answers. Gives the body of each save. */
		function ask(
			notebook: Notebook,
			answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
				undefined
		) {
			const sent: Record<string, unknown>[] = [];
			const server = serving(notebook);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method === 'POST')
					sent.push((await request.clone().json()) as Record<string, unknown>);
				return (await answer(request)) ?? server(request);
			});
			return sent;
		}
		const lostSaves = (request: Request) =>
			request.method === 'POST' ? Promise.reject(new TypeError()) : undefined;
		/** The sheet open on the Old Mill, in Places, with a first entry. */
		async function typeAll(first = 'Empty.'): Promise<void> {
			await typeOldMill();
			await fireEvent.change(list(), { target: { value: 'places' } });
			await type(m.sheet_first_entry(), first);
		}
		/** The sheet turned into writing on the inn. */
		async function typeOnInn(): Promise<void> {
			await typeCup();
			await fireEvent.click(
				within(screen.getByRole('dialog')).getByRole('button', { name: /Cup/ })
			);
			await type(m.bar_label(), 'Dark by nine.');
		}
		/** The page loaded afresh, on what the browser keeps: the sheet opens by itself with something typed in it. */
		async function loadAgain(entity?: string): Promise<void> {
			cleanup();
			if (entity === undefined) renderWith(answered);
			else renderAt(entity);
			await screen.findByRole('dialog');
		}
		/** What Esc, or a tap beside the sheet, comes down to. */
		const closeSheet = () => {
			screen.getByRole<HTMLDialogElement>('dialog').close();
		};

		it('is open again in a page loaded afresh, with all that was typed', async () => {
			ask(afterTwoSessions());
			await typeAll();

			await loadAgain();

			expect(title()).toHaveProperty('value', 'The Old Mill');
			expect(list()).toHaveProperty('value', 'places');
			expect(value(m.sheet_first_entry())).toBe('Empty.');
			// It was never sent.
			expect(screen.queryByRole('alert')).toBeNull();
			expect(screen.getByRole('button', { name: m.sheet_add() })).toBeTruthy();
			expect(screen.queryByText(oldMill)).toBeNull();
		});

		it.each([
			['a first entry', m.sheet_first_entry, () => typeAll('Ask @[e:ferryman].')],
			[
				'a text for a match',
				m.bar_label,
				async () => {
					await typeOnInn();
					await type(m.bar_label(), 'Ask @[e:ferryman].');
				}
			]
		])(
			'shows a mention that was kept as it is stored by its title, in %s',
			async (_, label, typeIt) => {
				const sent = ask(afterTwoSessions());
				await typeIt();
				await loadAgain();
				expect(value(label())).toBe('Ask @Find the ferryman.');

				await type(label(), 'Ask @Find the ferryman!');
				await fireEvent.click(screen.getByRole('button', { name: m.sheet_add() }));

				await vi.waitFor(() => {
					expect(JSON.stringify(sent)).toContain('"Ask @[e:ferryman]!"');
				});
			}
		);

		it('is named on the lists, which have the focus, once the sheet that opened by itself is closed', async () => {
			ask(afterTwoSessions());
			await typeAll();
			await loadAgain();

			closeSheet();

			expect(await screen.findByText(oldMill)).toBeTruthy();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('main'));
			});
			// Nor does coming back to the page open it.
			returnToThePage();
			await tick();
			expect(screen.queryByRole('dialog')).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', 'The Old Mill');
		});

		it('is open again over the panel it was opened beside, whose focus it takes and gives back', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			await loadAgain('ferryman');

			expect(title()).toHaveProperty('value', 'cup');
			closeSheet();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('article'));
			});
		});

		it('is open again over that panel in a new tab too, which goes there first, as often as it is typed in', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			for (const typed of ['The Cup Ferry', 'The Ferry']) {
				navigation.goto.mockClear();
				loadAt();

				await screen.findByRole('dialog');
				expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/ferryman');
				await type(m.sheet_title(), typed);
				closeSheet();
				expect(await screen.findByRole('article', { name: 'Find the ferryman' })).toBeTruthy();
			}
		});

		it('is open again over the lists in a new tab once the entity it was opened beside is gone', async () => {
			const notebook = withJournal();
			ask(notebook);
			await typeCup('ferryman');
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'ferryman');

			loadAt();

			expect(await screen.findByRole('dialog')).toBeTruthy();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it('is open again over the lists in a new tab that cannot go to that panel', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			loadAt();
			navigation.goto.mockRejectedValue(new Error('no such page'));

			expect(await screen.findByRole('dialog')).toBeTruthy();
			expect(screen.queryByRole('article')).toBeNull();
		});

		it('stays closed in a new tab that the user led to another entity meanwhile', async () => {
			ask(withJournal());
			await typeCup('ferryman');

			loadAt(undefined, 'inn');

			expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
			expect(await screen.findByText(m.entity_not_saved({ title: 'cup' }))).toBeTruthy();
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it("leaves the panel of another entity alone, whose address may be a link's", async () => {
			ask(withJournal());
			await typeAll();
			cleanup();

			renderAt('inn');

			expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
			expect(await screen.findByText(oldMill)).toBeTruthy();
			expect(screen.queryByRole('dialog')).toBeNull();
		});

		it('is named without a title too', async () => {
			ask(afterTwoSessions());
			await typeAll();
			await type(m.sheet_title(), '');
			await loadAgain();

			closeSheet();

			expect(await screen.findByText(m.first_entry_not_saved())).toBeTruthy();
		});

		it('is sent once more as the same after that, for its own session, when an answer never came', async () => {
			const notebook = afterTwoSessions();
			const first = ask(notebook, lostSaves);
			await typeAll();
			await press(m.sheet_add());
			await screen.findByRole('alert');
			vi.setSystemTime(new Date(2026, 11, 30, 20, 0));

			const second = ask(notebook);
			await loadAgain();
			expect(await alert()).toBe(notSaved(m.not_saved_unconfirmed()));
			// Nor is it asked which session, a week later.
			expect(screen.getByText(m.sheet_session({ number: 2 }))).toBeTruthy();
			await press(m.sheet_retry());

			await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Places' }), {
				exact: false
			});
			expect(second).toEqual(first);
			expect(localStorage).toHaveLength(0);
		});

		it('is there again as writing on the entity it was for, which can still be left', async () => {
			ask(withJournal());
			await typeOnInn();

			await loadAgain();

			expect(screen.getByRole('dialog', { name: m.sheet_heading_write_on(cup) })).toBeTruthy();
			expect(value(m.bar_label())).toBe('Dark by nine.');
			await press(m.sheet_add_instead());
			expect(value(m.sheet_title())).toBe('cup');
			expect(value(m.sheet_first_entry())).toBe('Dark by nine.');
		});

		it.each([
			['a new entity', oldMill, typeAll],
			['a text for an entity that matches', m.sheet_text_not_saved(cup), typeOnInn]
		])(
			'says of %s that it is not saved on coming back from logging in again',
			async (_, line, typeIt) => {
				let ended = false;
				const sent = ask(withJournal(), () => (ended ? notLoggedIn() : undefined));
				await typeIt();
				ended = true;
				await press(m.sheet_add());
				expect(await alert()).toBe(notSaved(m.login_ended()));

				ended = false;
				login.ended = false;
				await loadAgain();

				expect(await alert()).toBe(notSaved(m.not_saved_unconfirmed()));
				await press(m.sheet_retry());
				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent).toHaveLength(1);
				expect(screen.queryByText(line)).toBeNull();
			}
		);

		describe('once an earlier try turns out to have added an entity', () => {
			/** The Old Mill, added by a try whose answer was lost, and changed since to the Older Mill; gives what is sent. */
			async function changeAfterLoss(notebook = afterTwoSessions(), first?: string) {
				const server = losingFirstAnswer(notebook);
				const sent = ask(notebook, (request) =>
					request.method === 'POST' ? server(request) : undefined
				);
				await typeAll(first);
				await press(m.sheet_add());
				await alert();
				await fireEvent.input(title(), { target: { value: 'The Older Mill' } });
				// Its name says that it is the same request, though what it holds was changed.
				await press(m.sheet_retry());
				await bothTexts();
				return sent;
			}
			const typedVersion = async () =>
				(await bothTexts()).getByRole('group', { name: m.both_yours() }).textContent;

			it('shows both with their list and first entry, also in a page loaded afresh', async () => {
				const notebook = afterTwoSessions();
				await changeAfterLoss(notebook);
				const check = async () => {
					const saved = await savedVersion(m.both_in_notebook());
					for (const part of ['The Old Mill', 'Places', 'Empty.']) expect(saved).toContain(part);
					expect(await typedVersion()).toContain('The Older Mill');
				};
				await check();

				cleanup();
				ask(notebook);
				renderWith(answered);

				await check();
			});

			it('shows a mention in either first entry by its title', async () => {
				await changeAfterLoss(undefined, 'Ask @[e:ferryman].');

				for (const version of [await savedVersion(m.both_in_notebook()), await typedVersion()])
					expect(version).toContain('Ask Find the ferryman.');
			});

			it('adds another entity when the user chooses that', async () => {
				const sent = await changeAfterLoss();

				await press(m.both_add_entity());

				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent[2]).toMatchObject({ title: 'The Older Mill', first_entry: { text: 'Empty.' } });
				expect(sent[2]?.['request_id']).not.toBe(sent[0]?.['request_id']);
				expect(Object.keys(localStorage)).toEqual([]);
			});

			it('adds nothing more and starts afresh when the user throws theirs away', async () => {
				const sent = await changeAfterLoss();

				await press(m.both_leave());

				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				expect(sent).toHaveLength(2);
				expect(Object.keys(localStorage)).toEqual([]);
				await tapPlus();
				expect(title()).toHaveProperty('value', '');
			});

			it('adds no entity without a title, which only its own sheet can give it', async () => {
				await changeAfterLoss();
				await closeChoice();
				await fireEvent.input(title(), { target: { value: ' ' } });

				await loadAgain();

				const add = (await bothTexts()).getByRole('button', { name: m.both_add_entity() });
				expect(add).toHaveProperty('disabled', true);
			});

			it('goes back to the sheet on Esc, where everything can still be changed', async () => {
				await changeAfterLoss();

				await closeChoice();

				expect(await alert()).toBe(notSaved(m.not_saved_before({ title: 'The Old Mill' })));
				await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
				await press(m.sheet_add());
				expect((await bothTexts()).getByText(m.both_same())).toBeTruthy();
				expect(screen.queryByRole('button', { name: m.both_add_entity() })).toBeNull();
			});
		});

		it('is thrown away for good on Cancel', async () => {
			ask(afterTwoSessions());
			await typeAll();

			await press(m.sheet_cancel());

			expect(localStorage).toHaveLength(0);
			cleanup();
			renderWith(answered);
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
		});

		it('is hidden from another user who logs in, sheet and all, and is there again for its own', async () => {
			const notebook = afterTwoSessions();
			const { user, members } = notebook;
			ask(notebook);
			await typeAll();
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
			notebook.members = [{ id: 'joost', name: 'Joost', user_id: 'user-joost', archived: false }];

			returnToThePage();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(screen.queryByText(oldMill)).toBeNull();
			await tapPlus();
			expect(title()).toHaveProperty('value', '');
			await type(m.sheet_title(), 'The Ferry');
			(sheet() as HTMLDialogElement).close();
			Object.assign(notebook, { user, members });
			returnToThePage();
			expect(await screen.findByText(oldMill)).toBeTruthy();
			expect(localStorage).toHaveLength(2);
		});

		it('is not sent, and says why, when another tab logged in as someone else', async () => {
			const notebook = afterTwoSessions();
			const sent = ask(notebook);
			await typeAll();
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };

			await press(m.sheet_add());

			expect(await alert()).toBe(notSaved(m.not_saved_another_user()));
			expect(sent).toEqual([]);
			expect(title()).toHaveProperty('value', 'The Old Mill');
		});

		it('is sent on Retry, on an entity that matches too, when the server could not be asked who is logged in', async () => {
			let out = false;
			const sent = ask(withJournal(), ({ url }) =>
				out && url.endsWith('/api/me') ? Promise.reject(new TypeError()) : undefined
			);
			await typeOnInn();
			out = true;
			await press(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.server_unreachable()));
			expect(sent).toEqual([]);

			out = false;
			await press(m.sheet_retry());

			expect(await screen.findByText(m.text_added({ ...cup, number: 2 }))).toBeTruthy();
		});

		it('leaves the screen when the user logs out, and stays in the browser', async () => {
			ask(afterTwoSessions());
			await typeAll();

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('dialog')).toBeNull();
			expect(screen.queryByText(oldMill)).toBeNull();
			expect(localStorage).toHaveLength(1);
		});

		it('no longer says to the next user what the one before added', async () => {
			const notebook = afterTwoSessions();
			ask(notebook);
			await typeOldMill();
			await press(m.sheet_add());
			await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }));
			notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };

			returnToThePage();

			await screen.findByText(m.not_in_roster());
			expect(
				screen.queryByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
			).toBeNull();
		});

		it.each([
			['an entity', () => typeAll(), /Added “The Old Mill”/],
			['a text for another one', () => typeOnInn(), /Added to the journal/]
		])(
			'says nothing to the next user of %s that was still being saved, and leaves their sheet open',
			async (_, typed, said) => {
				const notebook = withJournal();
				const answer = Promise.withResolvers<undefined>();
				const sent = ask(notebook, ({ method }) =>
					method === 'POST' ? answer.promise : undefined
				);
				await typed();
				await press(m.sheet_add());
				await vi.waitFor(() => {
					expect(sent).toHaveLength(1);
				});
				notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
				notebook.members = [{ id: 'joost', name: 'Joost', user_id: 'user-joost', archived: false }];
				returnToThePage();
				await vi.waitFor(() => {
					expect(screen.queryByRole('dialog')).toBeNull();
				});
				await tapPlus();

				answer.resolve(undefined);

				await vi.waitFor(() => {
					expect(localStorage).toHaveLength(0);
				});
				await tick();
				expect(screen.queryByText(said)).toBeNull();
				expect(sheet()).toBeTruthy();
			}
		);

		it('waits for another list when its own is gone, with all that was typed', async () => {
			const notebook = afterTwoSessions();
			ask(notebook);
			await typeAll();
			notebook.lists = notebook.lists.filter(({ id }) => id !== 'places');

			await loadAgain();

			expect(list()).toHaveProperty('value', '');
			expect(value(m.sheet_first_entry())).toBe('Empty.');
			expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);
		});

		it('can go into a new entity once the one it was for is gone', async () => {
			const notebook = withJournal();
			const sent = ask(notebook);
			await typeOnInn();
			notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

			await loadAgain();
			await press(m.sheet_add());
			expect(await alert()).toBe(notSaved(m.not_saved_match_gone(cup)));
			await press(m.sheet_add_instead());
			await press(m.sheet_add());

			await screen.findByText(m.entity_added({ title: 'cup', list: 'Quests' }), { exact: false });
			expect(sent[1]).toMatchObject({ first_entry: { text: 'Dark by nine.' } });
		});

		it('stays in reach of a user who lost their member, until they throw it away', async () => {
			const notebook = afterTwoSessions();
			ask(notebook);
			await typeAll();
			notebook.members = [];

			await loadAgain();

			expect(value(m.sheet_first_entry())).toBe('Empty.');
			await press(m.sheet_cancel());
			await vi.waitFor(() => {
				expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
			});
		});

		it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
			vi.stubGlobal('localStorage', undefined);
			let down = true;
			ask(saltRoad(), ({ method }) =>
				method === 'POST' && down ? new Response(null, { status: 503 }) : undefined
			);

			await typeOldMill();

			expect(within(screen.getByRole('dialog')).getByText(m.text_not_kept())).toBeTruthy();
			await press(m.sheet_add());
			// Nor does it say here that the text is kept.
			expect(await alert()).toBe(`${m.sheet_not_saved()} ${m.server_error({ status: 503 })}`);
			down = false;
			await press(m.sheet_retry());
			expect(
				await screen.findByText(m.entity_added({ title: 'The Old Mill', list: 'Quests' }))
			).toBeTruthy();
		});

		it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
			let silent = false;
			ask(afterTwoSessions(), () => (silent ? new Promise(() => undefined) : undefined));
			await typeAll();
			const key = localStorage.key(0) ?? '';
			localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('Empty.', 'Empty now.'));
			silent = true;

			returnToThePage();
			flushSync();

			expect(value(m.sheet_first_entry())).toBe('Empty now.');
		});

		it.each([
			['an entity', () => typeAll()],
			['a text for another one', () => typeOnInn()]
		])(
			'shows what another tab saved, and sends nothing, when that was %s and came first',
			async (_, typed) => {
				const notebook = withJournal();
				let saves = false;
				const sent = ask(notebook, ({ url }) => {
					if (!saves || !url.endsWith('/api/me')) return undefined;
					saves = false;
					renameInn(notebook, 'The Sweet Cup');
					const key = localStorage.key(0) ?? '';
					localStorage.removeItem(key);
					window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
					return undefined;
				});
				await typed();
				vi.spyOn(document, 'hasFocus').mockReturnValue(false);
				saves = true;

				await press(m.sheet_add());

				// The campaign is read again.
				expect(await screen.findByText('The Sweet Cup')).toBeTruthy();
				expect(sent).toEqual([]);
				expect(title()).toHaveProperty('value', '');
				expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull();
				expect(screen.getByRole('button', { name: m.sheet_add() })).toBeTruthy();
			}
		);

		it('follows what another tab types, and that it was saved there', async () => {
			ask(afterTwoSessions());
			await typeAll();
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			const key = localStorage.key(0) ?? '';
			const newValue = (localStorage.getItem(key) ?? '').replace('Empty.', 'Empty now.');
			localStorage.setItem(key, newValue);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue }));

			await vi.waitFor(() => {
				expect(value(m.sheet_first_entry())).toBe('Empty now.');
			});
			localStorage.removeItem(key);
			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
			await vi.waitFor(() => {
				expect(value(m.sheet_first_entry())).toBe('');
			});
			(sheet() as HTMLDialogElement).close();
			expect(screen.queryByText(oldMill)).toBeNull();
		});
	});
});

describe('correcting an entity on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
		tearDown();
	});

	const cup = { title: 'The Bitter Cup' };
	const mug = { title: 'The Bitter Mug' };
	const heading = { name: m.correct_heading() };
	const sheet = () => screen.findByRole<HTMLDialogElement>('dialog', heading);
	const noSheet = () =>
		vi.waitFor(() => {
			expect(screen.queryByRole('dialog', heading)).toBeNull();
		});
	const edit = async () =>
		fireEvent.click(await screen.findByRole('button', { name: m.panel_edit() }));
	const fieldNamed = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
	const words = () => [fieldNamed(m.correct_title()).value, fieldNamed(m.correct_summary()).value];
	const typeInto = (name: string, text: string) =>
		fireEvent.input(fieldNamed(name), { target: { value: text } });
	const press = async (name: string) =>
		fireEvent.click(within(await sheet()).getByRole('button', { name }));
	const alert = async () =>
		(await within(await sheet()).findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
	const panel = (title: string) => screen.findByRole('article', { name: title });
	const kept = m.correction_not_saved(cup);

	/** The page at the inn's address, of a server that holds `notebook`, except where `answer` answers. Gives the body of each correction. */
	function open(
		notebook: Notebook,
		answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
			undefined
	) {
		const sent: Record<string, unknown>[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'PATCH')
				sent.push((await request.clone().json()) as Record<string, unknown>);
			return (await answer(request)) ?? server(request);
		});
		return { ...renderAt('inn'), sent };
	}
	/** The same with another title typed for the inn. */
	async function typeMug(...[notebook, answer]: Parameters<typeof open>) {
		const page = open(notebook, answer);
		await edit();
		await typeInto(m.correct_title(), mug.title);
		return page;
	}
	const corrections = (answer: () => Response | Promise<never>) => (request: Request) =>
		request.method === 'PATCH' ? answer() : undefined;
	const lost = () => Promise.reject(new TypeError());

	it('opens on the title and the summary, and shows the entity as corrected in the panel and its list, also when nothing can be read after it', async () => {
		let saved = false;
		const { sent } = open(withJournal(), ({ method, url }) => {
			if (method === 'PATCH') saved = true;
			else if (saved && url.endsWith('/campaigns')) return new Response(null, { status: 503 });
			return undefined;
		});
		await edit();
		expect(words()).toEqual([cup.title, 'The only inn.']);
		await typeInto(m.correct_title(), mug.title);
		await typeInto(m.correct_summary(), 'Burned down.');

		await press(m.correct_save());

		await noSheet();
		expect(within(await panel(mug.title)).getByText('Burned down.')).toBeTruthy();
		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		expect(screen.getByRole('link', { name: /The Bitter Mug/, hidden: true })).toBeTruthy();
		expect(screen.queryByText(cup.title)).toBeNull();
		expect(sent).toHaveLength(1);
		expect(localStorage).toHaveLength(0);
		// A next one starts from the answer, and not from the read before it.
		await edit();
		await typeInto(m.correct_title(), 'The Bitter Jug');
		await press(m.correct_save());
		await panel('The Bitter Jug');
		expect(sent[1]).toMatchObject({ based_on: 'position-11-after-1' });
	});

	it('only closes when nothing is corrected', async () => {
		const { sent } = open(withJournal());
		await edit();

		await press(m.correct_save());

		await noSheet();
		expect(sent).toEqual([]);
	});

	it('saves nothing without a title', async () => {
		open(withJournal());
		await edit();

		await typeInto(m.correct_title(), ' ');

		expect(screen.getByRole('button', { name: m.correct_save() })).toHaveProperty('disabled', true);
	});

	it('names the entity by its new title where the sheet of ＋ writes on it', async () => {
		const notebook = withJournal();
		open(notebook);
		await fireEvent.click(await screen.findByRole('button', { name: m.add_entity() }));
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_title() }), {
			target: { value: 'cup' }
		});
		await fireEvent.click(await screen.findByRole('button', { name: /Write on it/ }));
		const writing = screen.getByRole<HTMLDialogElement>('dialog');
		await fireEvent.input(within(writing).getByRole('textbox'), {
			target: { value: 'Dark by nine.' }
		});
		writing.close();
		await screen.findByText(m.sheet_text_not_saved(cup));

		await edit();
		await typeInto(m.correct_title(), mug.title);
		await press(m.correct_save());

		await screen.findByText(m.sheet_text_not_saved(mug));
		await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
		expect(await screen.findByRole('dialog', { name: m.sheet_heading_write_on(mug) })).toBeTruthy();
	});

	it('names the list the entity is in now where the sheet of ＋ writes on it', async () => {
		const notebook = withJournal();
		open(notebook);
		await fireEvent.click(await screen.findByRole('button', { name: m.add_entity() }));
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_title() }), {
			target: { value: 'cup' }
		});
		await fireEvent.click(await screen.findByRole('button', { name: /Write on it/ }));
		const writing = within(screen.getByRole('dialog', { name: m.sheet_heading_write_on(cup) }));
		expect(writing.getByText('Places')).toBeTruthy();
		correct(notebook, 'inn', { list_id: 'quests' });

		returnToThePage();

		expect(await writing.findByText('Quests')).toBeTruthy();
		expect(writing.queryByText('Places')).toBeNull();
	});

	describe('that someone else came before', () => {
		const better = { title: 'The Better Cup' };
		/** The sheet with both versions over the one with the fields, once it is there. */
		const versionsOf = (which: { name: string } = { name: m.versions_title_heading() }) =>
			screen.findByRole<HTMLDialogElement>('dialog', which);
		const noVersions = () =>
			vi.waitFor(() => {
				expect(screen.queryByText(m.versions_now())).toBeNull();
			});
		const chooseVersion = async (name: string) =>
			fireEvent.click(within(await versionsOf()).getByRole('button', { name }));
		/** The page with a title typed that Joost has corrected meanwhile, saved and refused. */
		async function refuseMug(...[notebook, answer]: Parameters<typeof open>) {
			const page = await typeMug(notebook, answer);
			correct(notebook, 'inn', better);
			await press(m.correct_save());
			await versionsOf();
			return page;
		}

		it.each([
			{
				what: 'the title',
				typed: [mug.title, 'The only inn.'],
				theirs: better,
				heading: { name: m.versions_title_heading() },
				shown: [better.title, mug.title],
				said: () => m.correct_title_changed(better)
			},
			{
				what: 'the summary',
				typed: [cup.title, 'Burned down.'],
				theirs: { summary: 'Rebuilt.' },
				heading: { name: m.versions_summary_heading() },
				shown: ['Rebuilt.', 'Burned down.'],
				said: () => m.correct_summary_changed({ summary: 'Rebuilt.' })
			},
			{
				what: 'a summary they removed',
				typed: [cup.title, 'Burned down.'],
				theirs: { summary: '' },
				heading: { name: m.versions_summary_heading() },
				shown: [m.versions_no_summary(), 'Burned down.'],
				said: () => m.correct_summary_emptied()
			},
			{
				what: 'a summary with what would be a mention in an entry',
				typed: [cup.title, 'Ask @[e:ferryman].'],
				theirs: { summary: 'Sold to @[e:ferryman].' },
				heading: { name: m.versions_summary_heading() },
				shown: ['Sold to @[e:ferryman].', 'Ask @[e:ferryman].'],
				said: () => m.correct_summary_changed({ summary: 'Sold to @[e:ferryman].' })
			},
			{
				what: 'both',
				typed: [mug.title, 'Burned down.'],
				theirs: { ...better, summary: 'Rebuilt.' },
				heading: { name: m.versions_both_heading() },
				shown: [`${better.title}  Rebuilt.`, `${mug.title}  Burned down.`],
				said: () =>
					`${m.correct_title_changed(better)} ${m.correct_summary_changed({ summary: 'Rebuilt.' })}`
			}
		])(
			'shows both versions of $what, theirs in the panel too, and says so in the sheet once closed',
			async ({ typed: [title = '', summary = ''], theirs, heading, shown, said }) => {
				const notebook = withJournal();
				open(notebook);
				await edit();
				await typeInto(m.correct_title(), title);
				await typeInto(m.correct_summary(), summary);
				correct(notebook, 'inn', theirs);

				await press(m.correct_save());

				const versions = await versionsOf(heading);
				const version = (name: string) =>
					within(versions).getByRole('group', { name }).textContent.replace(name, '').trim();
				expect([version(m.versions_now()), version(m.both_yours())]).toEqual(shown);
				expect(document.activeElement).toBe(within(versions).getByText(m.versions_about()));
				expect(screen.queryByRole('alert')).toBeNull();
				const article = await panel(('title' in theirs ? theirs : cup).title);
				if ('summary' in theirs)
					await vi.waitFor(() => {
						expect(within(article).queryByText('The only inn.')).toBeNull();
					});
				expect(notebook.corrections).toHaveLength(1);
				versions.close();
				expect(await alert()).toBe(notSaved(`${said()} ${m.correct_choose()}`));
				expect(words()).toEqual([title, summary]);
			}
		);

		it("saves the user's own over it when they choose that, and closes both sheets", async () => {
			const notebook = withJournal();
			await refuseMug(notebook);

			await chooseVersion(m.versions_save());

			await noSheet();
			await noVersions();
			await panel(mug.title);
			expect(localStorage).toHaveLength(0);
		});

		it('leaves it as it is when they choose that, and sends nothing more', async () => {
			const notebook = withJournal();
			const { sent } = await refuseMug(notebook);

			await chooseVersion(m.versions_leave());

			await noSheet();
			await noVersions();
			await panel(better.title);
			expect(sent).toHaveLength(1);
			expect(localStorage).toHaveLength(0);
		});

		it.each([
			[
				'summary',
				better,
				{ name: m.versions_title_heading() },
				() => m.versions_summary_besides(),
				[better.title, 'Burned down.']
			],
			[
				'title',
				{ summary: 'Rebuilt.' },
				{ name: m.versions_summary_heading() },
				() => m.versions_title_besides(),
				[mug.title, 'Rebuilt.']
			]
		])(
			'says that the %s they corrected too is saved whichever they choose, and saves it',
			async (_, theirs, heading, besides, after) => {
				const notebook = withJournal();
				await typeMug(notebook);
				await typeInto(m.correct_summary(), 'Burned down.');
				correct(notebook, 'inn', theirs);
				await press(m.correct_save());
				const versions = within(await versionsOf(heading));
				expect(versions.getByText(`${m.versions_about()} ${besides()}`)).toBeTruthy();

				await fireEvent.click(versions.getByRole('button', { name: m.versions_leave() }));

				await noSheet();
				const inn = notebook.entities.find(({ id }) => id === 'inn');
				expect([inn?.title, inn?.summary]).toEqual(after);
			}
		);

		it('shows the newer version when someone changed it once more before they chose', async () => {
			const notebook = withJournal();
			await refuseMug(notebook);
			correct(notebook, 'inn', { title: 'The Best Cup' });

			await chooseVersion(m.versions_save());

			await vi.waitFor(() => {
				const now = screen.getByRole('group', { name: m.versions_now() });
				expect(now.textContent).toContain('The Best Cup');
			});
			await panel('The Best Cup');
		});

		it('opens on both in a page loaded afresh, over the sheet with what is typed', async () => {
			const notebook = withJournal();
			await refuseMug(notebook);
			cleanup();

			open(notebook);

			await versionsOf();
			expect(fieldNamed(m.correct_title()).value).toBe(mug.title);
			await chooseVersion(m.versions_leave());
			await noSheet();
			// The sheets opened by themselves, so nothing takes the focus back.
			expect(document.activeElement).toBe(await panel(better.title));
		});

		it('says why their own is not saved when the entity is gone by then, and keeps it', async () => {
			let isGone = false;
			await refuseMug(withJournal(), ({ method }) =>
				isGone && method === 'PATCH' ? noSuchEntity() : undefined
			);
			isGone = true;

			await chooseVersion(m.versions_save());

			expect(await alert()).toBe(notSaved(m.not_saved_no_entity()));
			await noVersions();
			expect(fieldNamed(m.correct_title()).value).toBe(mug.title);
		});

		it('takes the choice off the screen when another tab chose, with focus in the title', async () => {
			await refuseMug(withJournal());
			const key = localStorage.key(0) ?? '';
			const { changed, ...kept } = JSON.parse(localStorage.getItem(key) ?? '') as Record<
				string,
				unknown
			>;
			expect(changed).toBeDefined();
			const chosen = JSON.stringify(kept);
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			localStorage.setItem(key, chosen);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue: chosen }));

			await noVersions();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(fieldNamed(m.correct_title()));
			});
		});

		it('leaves the screen with Back, after which it waits for Edit and Save', async () => {
			const notebook = withJournal();
			const page = await refuseMug(notebook);
			leaveFor();
			await page.rerender({ params: {} });
			await noVersions();
			leaveFor('inn');
			await page.rerender({ params: { entity: 'inn' } });
			await edit();
			expect(await alert()).toContain(m.correct_choose());
			expect(screen.queryByText(m.versions_now())).toBeNull();
			await press(m.correct_save());
			await versionsOf();
		});

		it('leaves the screen with the login', async () => {
			await refuseMug(withJournal());

			login.ended = true;
			login.loggedOut = true;
			flushSync();

			expect(screen.queryByRole('dialog')).toBeNull();
		});
	});

	it.each([
		['the login has ended', notLoggedIn, () => m.login_ended()],
		['the user has no member', notAMember, () => m.not_saved_not_in_roster()],
		['the entity is gone', noSuchEntity, () => m.not_saved_no_entity()],
		[
			'the server has an error',
			() => new Response(null, { status: 503 }),
			() => m.server_error({ status: 503 })
		]
	])('says why it is not saved when %s', async (_, refusal, why) => {
		await typeMug(withJournal(), corrections(refusal));

		await press(m.correct_save());

		expect(await alert()).toBe(notSaved(why()));
		expect(fieldNamed(m.correct_title()).value).toBe(mug.title);
	});

	it('stays open with what is typed when a read finds the entity gone, which the lists then show', async () => {
		const notebook = withJournal();
		await typeMug(notebook);
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

		returnToThePage();
		await vi.waitFor(() => {
			expect(screen.queryByRole('article')).toBeNull();
		});
		expect(fieldNamed(m.correct_title()).value).toBe(mug.title);
		await press(m.correct_save());
		expect(await alert()).toBe(notSaved(m.not_saved_no_entity()));
		(await sheet()).close();

		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.correction_left_over(cup)
		});
		expect(left.value).toBe(`${mug.title}\nThe only inn.`);
		await fireEvent.click(screen.getByRole('button', { name: m.text_throw_away() }));
		expect(screen.queryByText(m.correction_left_over(cup))).toBeNull();
		expect(localStorage).toHaveLength(0);
	});

	it('changes nothing under the hands of who types when the campaign is read again', async () => {
		const notebook = withJournal();
		const { sent } = await typeMug(notebook);
		correct(notebook, 'inn', { title: 'The Better Cup', summary: 'Rebuilt.' });

		returnToThePage();

		await panel('The Better Cup');
		expect(words()).toEqual([mug.title, 'The only inn.']);
		await press(m.correct_save());
		await screen.findByRole('dialog', { name: m.versions_title_heading() });
		expect(sent[0]).toEqual({ based_on: 'position-3', title: mug.title });
	});

	it('is named on the lists once the sheet closes without Cancel, and Edit goes on with it', async () => {
		await typeMug(withJournal());
		expect(screen.queryByText(kept)).toBeNull();

		(await sheet()).close();

		expect(await screen.findByText(kept)).toBeTruthy();
		await edit();
		expect(fieldNamed(m.correct_title()).value).toBe(mug.title);
		expect(screen.queryByText(kept)).toBeNull();
	});

	it('is thrown away on Cancel, which shows what a save that seemed to fail did after all', async () => {
		const notebook = withJournal();
		await typeMug(
			notebook,
			corrections(() => {
				correct(notebook, 'inn', mug);
				return lost();
			})
		);
		await press(m.correct_save());
		expect(await alert()).toBe(notSaved(m.server_unreachable()));

		await press(m.sheet_cancel());

		await panel(mug.title);
		await noSheet();
		expect(localStorage).toHaveLength(0);
	});

	it('is open again in a page loaded afresh, and says of a try without an answer that it can be tried again', async () => {
		const notebook = withJournal();
		await typeMug(notebook, corrections(lost));
		await press(m.correct_save());
		await alert();
		cleanup();
		open(notebook);
		loadAt();

		expect(await alert()).toBe(notSaved(m.correct_unconfirmed()));
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/inn');
		await press(m.sheet_retry());

		await noSheet();
		await panel(mug.title);
		// The sheet opened by itself, so nothing takes the focus back.
		expect(document.activeElement).toBe(await panel(mug.title));
	});

	it('does not open again by itself once Back closed it, and is then named on the lists', async () => {
		const page = await typeMug(withJournal());

		leaveFor();
		await page.rerender({ params: {} });

		await noSheet();
		expect(await screen.findByText(kept)).toBeTruthy();
		leaveFor('inn');
		await page.rerender({ params: { entity: 'inn' } });
		await panel(cup.title);
		await noSheet();
	});

	it.each([
		['Back', true],
		['Esc', false]
	])(
		'reads the campaign as %s closes it after a try without an answer, which may have arrived',
		async (_, isBack) => {
			const notebook = withJournal();
			const page = await typeMug(
				notebook,
				corrections(() => {
					correct(notebook, 'inn', mug);
					return lost();
				})
			);
			await press(m.correct_save());
			await alert();

			if (isBack) {
				leaveFor();
				await page.rerender({ params: {} });
			} else (await sheet()).close();

			await noSheet();
			expect(await screen.findByRole('link', { name: /Mug/, hidden: true })).toBeTruthy();
		}
	);

	it('reads the campaign after a save without an answer whose sheet Back closed meanwhile', async () => {
		const answer = Promise.withResolvers<Response>();
		const notebook = withJournal();
		const page = await typeMug(notebook, (request) =>
			request.method === 'PATCH' ? answer.promise : undefined
		);
		await press(m.correct_save());
		leaveFor();
		await page.rerender({ params: {} });
		await noSheet();
		correct(notebook, 'inn', mug);

		answer.reject(new TypeError());

		expect(await screen.findByRole('link', { name: /Mug/ })).toBeTruthy();
	});

	it('says on the lists what became of a save that the browser left behind', async () => {
		const answer = Promise.withResolvers<Response>();
		const notebook = withJournal();
		const page = await typeMug(notebook, (request) =>
			request.method === 'PATCH' ? answer.promise : undefined
		);
		await press(m.correct_save());
		leaveFor();
		await page.rerender({ params: {} });
		await noSheet();
		expect(screen.queryByText(kept)).toBeNull();

		answer.reject(new TypeError());

		expect(await screen.findByText(kept)).toBeTruthy();
	});

	it('is hidden from another user who logs in, and is there again for its own', async () => {
		const notebook = withJournal();
		const { user } = notebook;
		await typeMug(notebook);
		notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
		notebook.members = notebook.members.map((each) =>
			each.id === 'joost' ? { ...each, user_id: 'user-joost' } : each
		);

		returnToThePage();

		await noSheet();
		expect(screen.queryByText(kept)).toBeNull();
		await edit();
		expect(words()).toEqual([cup.title, 'The only inn.']);
		(await sheet()).close();
		notebook.user = user;
		returnToThePage();
		expect(await screen.findByText(kept)).toBeTruthy();
	});

	it('is not sent, and says why, when another tab logged in as someone else', async () => {
		const notebook = withJournal();
		const { sent } = await typeMug(notebook);
		notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };

		await press(m.correct_save());

		expect(await alert()).toBe(notSaved(m.not_saved_another_user()));
		expect(sent).toEqual([]);
	});

	it('leaves the screen when the user logs out, and stays in the browser', async () => {
		await typeMug(withJournal());

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByText(kept)).toBeNull();
		expect(localStorage).toHaveLength(1);
	});

	it('stays in reach of a user who lost their member, until they throw it away', async () => {
		const notebook = withJournal();
		await typeMug(notebook);
		(await sheet()).close();
		notebook.members = [];
		returnToThePage();
		await screen.findByText(m.not_in_roster());

		await edit();
		await press(m.sheet_cancel());

		await noSheet();
		await vi.waitFor(() => {
			expect(screen.queryByRole('button', { name: m.panel_edit() })).toBeNull();
		});
		expect(document.activeElement).toBe(await panel(cup.title));
	});

	it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
		let silent = false;
		await typeMug(withJournal(), () => (silent ? new Promise(() => undefined) : undefined));
		const key = localStorage.key(0) ?? '';
		localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('Mug', 'Jug'));
		silent = true;

		returnToThePage();
		flushSync();

		expect(fieldNamed(m.correct_title()).value).toBe('The Bitter Jug');
	});

	it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
		vi.stubGlobal('localStorage', undefined);
		await typeMug(withJournal());
		expect(within(await sheet()).getByText(m.text_not_kept())).toBeTruthy();

		await press(m.correct_save());

		await panel(mug.title);
		await noSheet();
	});

	it('has the sheet with both texts wait until it is closed', async () => {
		const notebook = withJournal();
		const answer = Promise.withResolvers<Response>();
		open(notebook, ({ method }) => (method === 'POST' ? answer.promise : undefined));
		await screen.findByText('Open again.');
		await typeInto(m.bar_label(), 'Dark by nine.');
		await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));
		await edit();

		const [inn] = notebook.entities;
		if (!inn) throw new Error('there is no inn');
		answer.resolve(savedBefore({ ...inn, journal: [] }));
		await vi.waitFor(() => {
			expect(screen.queryByText(m.sheet_saving())).toBeNull();
		});
		await tick();

		expect(noChoice()).toBeNull();
		(await sheet()).close();
		await bothTexts();
	});
});

/** The browser shows the page again, as when a phone comes back to it. */
function returnToThePage(): void {
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
	document.dispatchEvent(new Event('visibilitychange'));
}

/** The campaign with a journal of two entries at the inn; the ferryman has none. */
function withJournal(): Notebook {
	return {
		...afterTwoSessions(),
		journals: {
			inn: [entry(1, 'Closed for the flood.'), entry(2, 'Open again.', ['Zoë', null])]
		}
	};
}

/** Serves the campaign, with `answer` for each read of one entity with its journal. */
function journalsFrom(
	notebook: Notebook,
	answer: (request: Request) => Promise<Response>
): (request: Request) => Promise<Response> {
	const campaign = serving(notebook);
	return (request) =>
		/\/entities\/[^/]+$/.test(request.url) ? answer(request) : campaign(request);
}

/** Another user gives the inn another title. */
function renameInn(notebook: Notebook, title: string): void {
	notebook.entities = notebook.entities.map((entity) =>
		entity.id === 'inn' ? { ...entity, title } : entity
	);
}

/** Serve the campaign, and tell how many times it was read. */
function countingReads(notebook: Notebook): () => number {
	let reads = 0;
	vi.stubGlobal(
		'fetch',
		serving(notebook, (path) => {
			if (path === '/api/campaigns') reads += 1;
			return undefined;
		})
	);
	return () => reads;
}

/** Serve a campaign, except while the server is down. */
function failingAtWill(notebook = saltRoad()): { down: boolean } {
	const server = { down: false };
	vi.stubGlobal(
		'fetch',
		serving(notebook, () => (server.down ? new Response(null, { status: 503 }) : undefined))
	);
	return server;
}

/** Answer the logout with what `answer` makes, keeping each call's method and path. */
function answerLogOut(answer: () => Response): string[][] {
	const asked: string[][] = [];
	const campaign = serving(saltRoad());
	vi.stubGlobal('fetch', (request: Request) => {
		const { pathname } = new URL(request.url);
		if (pathname !== '/api/logout') return campaign(request);
		asked.push([request.method, pathname]);
		return Promise.resolve(answer());
	});
	return asked;
}

describe('moving an entity to another list on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		tearDown();
	});

	const cup = { title: 'The Bitter Cup' };
	const heading = { name: m.move_heading() };
	const listsSheet = () => screen.findByRole<HTMLDialogElement>('dialog', heading);
	const noListsSheet = () =>
		vi.waitFor(() => {
			expect(screen.queryByRole('dialog', heading)).toBeNull();
		});
	/** Chooses it under More, whose menu jsdom cannot open. */
	const chooseMove = async () =>
		fireEvent.click(await screen.findByRole('button', { ...heading, hidden: true }));
	const tapList = async (name: RegExp) =>
		fireEvent.click(within(await listsSheet()).getByRole('button', { name }));
	const refusal = async () =>
		(await within(await listsSheet()).findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
	const saidIn = (panel: HTMLElement) =>
		panel.querySelector('header [aria-live]')?.textContent.trim();
	const openPanel = () => screen.findByRole('article', { name: cup.title });

	/** The page at the inn's address, of a server that holds `notebook`, except where `answer` answers. Gives the body of each move. */
	function openInn(
		notebook: Notebook,
		answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
			undefined
	) {
		const sent: Record<string, unknown>[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'PATCH')
				sent.push((await request.clone().json()) as Record<string, unknown>);
			return (await answer(request)) ?? server(request);
		});
		return { ...renderAt('inn'), sent };
	}
	const moves = (answer: () => Response | Promise<Response> | undefined) => (request: Request) =>
		request.method === 'PATCH' ? answer() : undefined;
	/** An answer to a move that comes when the test says so. */
	function later() {
		const { promise, resolve } = Promise.withResolvers<undefined>();
		return {
			hold: async (request: Request) => {
				if (request.method === 'PATCH') await promise;
				return undefined;
			},
			arrive: () => {
				resolve(undefined);
			}
		};
	}

	it('offers the lists in use, says which one the entity is in, and moves it with one tap, also when nothing can be read after it', async () => {
		let isMoved = false;
		const { sent } = openInn(withJournal(), ({ method, url }) => {
			if (method === 'PATCH') isMoved = true;
			else if (isMoved && url.endsWith('/campaigns')) return new Response(null, { status: 503 });
			return undefined;
		});
		await chooseMove();
		const offered = within(within(await listsSheet()).getByRole('list')).getAllByRole('button');
		expect(offered.map((each) => each.textContent.replace(/\s+/g, ' ').trim())).toEqual([
			'Quests',
			`Places ${m.move_in_now()}`
		]);
		expect(offered.map((each) => each.getAttribute('aria-current'))).toEqual([null, 'true']);

		await tapList(/Quests/);

		await noListsSheet();
		expect(sent).toEqual([{ based_on: 'position-3', list_id: 'quests' }]);
		const panel = await openPanel();
		expect(saidIn(panel)).toBe(m.move_done({ list: 'Quests' }));
		expect(within(panel).getByText('Quests')).toBeTruthy();
		await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
		// First of the list it is in now.
		const quests = screen.getByRole('list', { name: 'Quests', hidden: true });
		expect(within(quests).getAllByRole('link', { hidden: true })[0]?.textContent).toContain(
			cup.title
		);
		// It is said here alone, where a phone shows it.
		expect(screen.queryByText(m.move_done_title({ ...cup, list: 'Quests' }))).toBeNull();
	});

	it('only closes when the list it is in is tapped, or Cancel, and gives focus back to More', async () => {
		const { sent } = openInn(withJournal());
		for (const name of [/Places/, new RegExp(m.sheet_cancel())]) {
			await chooseMove();
			await tapList(name);
			await noListsSheet();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(screen.getByRole('button', { name: m.panel_more() }));
			});
		}
		expect(sent).toEqual([]);
		expect(saidIn(await openPanel())).toBe('');
	});

	it('leaves a title that waits to be saved out of it, and says it no longer once Edit is chosen', async () => {
		const { sent } = openInn(withJournal());
		await fireEvent.click(await screen.findByRole('button', { name: m.panel_edit() }));
		const editing = screen.getByRole<HTMLDialogElement>('dialog', { name: m.correct_heading() });
		await fireEvent.input(within(editing).getByRole('textbox', { name: m.correct_title() }), {
			target: { value: 'The Bitter Mug' }
		});
		editing.close();
		await chooseMove();
		await tapList(/Quests/);
		await noListsSheet();
		expect(sent.map((each) => Object.keys(each).toSorted())).toEqual([['based_on', 'list_id']]);
		const panel = await openPanel();
		expect(saidIn(panel)).toBe(m.move_done({ list: 'Quests' }));

		await fireEvent.click(screen.getByRole('button', { name: m.panel_edit() }));

		expect(saidIn(panel)).toBe('');
		expect(screen.getByRole<HTMLInputElement>('textbox', { name: m.correct_title() }).value).toBe(
			'The Bitter Mug'
		);
	});

	it('says that someone moved it meanwhile and where it is, and moves it from there, also when nothing can be read', async () => {
		const notebook = withJournal();
		notebook.lists.push({
			id: 'loot',
			name: 'Loot',
			place: 4,
			has_checkbox: false,
			archived: false
		});
		let isDown = false;
		const { sent } = openInn(notebook, ({ url }) =>
			isDown && url.endsWith('/campaigns') ? new Response(null, { status: 503 }) : undefined
		);
		await chooseMove();
		const sheet = within(await listsSheet());
		correct(notebook, 'inn', { list_id: 'quests' });
		isDown = true;
		await tapList(/Loot/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.move_met({ list: 'Quests' })}`);
		expect(sheet.getByRole('button', { name: /Quests/ }).getAttribute('aria-current')).toBe('true');
		expect(notebook.corrections).toHaveLength(1);

		await tapList(/Loot/);

		await noListsSheet();
		expect(sent).toHaveLength(2);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Loot' }));
	});

	it('says so without a name when it is in a list now that does not show', async () => {
		const notebook = withJournal();
		openInn(notebook);
		await chooseMove();
		correct(notebook, 'inn', { list_id: 'rumours' });

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.move_met_elsewhere()}`);
	});

	it.each([
		['no member', notAMember, () => m.not_saved_not_in_roster()],
		['an ended login', notLoggedIn, () => m.login_ended()],
		[
			'a server that cannot',
			() => new Response(null, { status: 503 }),
			() => m.server_error({ status: 503 })
		],
		['no answer', () => Promise.reject(new TypeError()), () => m.server_unreachable()]
	])('says why it is not moved for %s, and a tap tries again', async (_, refuse, why) => {
		const { sent } = openInn(withJournal(), moves(refuse));
		await chooseMove();

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${why()}`);
		expect(saidIn(await openPanel())).toBe('');
		if (login.ended) return;
		// Also on the list it seems to be in: the first try may have arrived.
		await tapList(/Places/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(2);
		});
		expect(sent[1]).toMatchObject({ list_id: 'places' });
	});

	it('offers no lists for an entity that is gone, and gives focus to what is left', async () => {
		const notebook = withJournal();
		openInn(notebook);
		await chooseMove();
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');

		await tapList(/Quests/);

		expect(await refusal()).toBe(`${m.sheet_not_saved()} ${m.not_saved_no_entity()}`);
		const sheet = await listsSheet();
		const left = within(sheet).getAllByRole('button');
		expect(left.map((each) => each.textContent.trim())).toEqual([m.sheet_cancel()]);
		expect(document.activeElement).toBe(left[0]);
		await screen.findByText(m.entity_not_there());

		await fireEvent.click(within(sheet).getByRole('button'));

		await noListsSheet();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('is held while it is under way, and a second tap does nothing', async () => {
		const answer = later();
		const { sent } = openInn(withJournal(), answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		const sheet = await listsSheet();
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		expect(within(sheet).getByRole('status').textContent.trim()).toBe(m.sheet_saving());

		const isStopped = !sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
		await tapList(/Places/);

		expect(isStopped).toBe(true);
		expect(within(sheet).getByRole('button', { name: m.sheet_cancel() })).toHaveProperty(
			'disabled',
			true
		);
		answer.arrive();
		await noListsSheet();
		expect(sent).toHaveLength(1);
	});

	it.each([
		['worked', () => undefined, () => m.move_done_title({ ...cup, list: 'Quests' })],
		[
			'failed',
			() => new Response(null, { status: 503 }),
			() => `${m.move_failed(cup)} ${m.server_error({ status: 503 })}`
		]
	])(
		'says on the main screen that it %s when Back closed the sheet meanwhile',
		async (_, end, said) => {
			const answer = later();
			const { rerender, sent } = openInn(withJournal(), async (request) => {
				await answer.hold(request);
				return request.method === 'PATCH' ? end() : undefined;
			});
			await chooseMove();
			await tapList(/Quests/);
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			leaveFor(undefined);
			await rerender({ params: {} });
			await noListsSheet();

			answer.arrive();

			const line = await screen.findByText(said());
			expect(line.closest('[aria-live]')).toBeTruthy();
		}
	);

	it('is read from the server as Back closes the sheet after a try without an answer, which may have arrived', async () => {
		const notebook = withJournal();
		const { rerender } = openInn(
			notebook,
			moves(() => {
				correct(notebook, 'inn', { list_id: 'quests' });
				return Promise.reject(new TypeError());
			})
		);
		await chooseMove();
		await tapList(/Quests/);
		expect(await refusal()).toContain(m.server_unreachable());

		leaveFor(undefined);
		await rerender({ params: {} });

		await noListsSheet();
		await within(screen.getByRole('list', { name: 'Quests' })).findByRole('link', { name: /Cup/ });
	});

	it('opens again on a move that is under way, and closes when that worked', async () => {
		const answer = later();
		const { sent } = openInn(withJournal(), answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		// As a phone's Back can, twice in a row.
		(await listsSheet()).close();
		await noListsSheet();

		await chooseMove();
		expect(
			within(await listsSheet())
				.getByRole('status')
				.textContent.trim()
		).toBe(m.sheet_saving());
		answer.arrive();

		await noListsSheet();
		expect(sent).toHaveLength(1);
		expect(saidIn(await openPanel())).toBe(m.move_done({ list: 'Quests' }));
	});

	it('neither shows nor says anything of it to another user', async () => {
		const notebook = withJournal();
		const answer = later();
		const { sent } = openInn(notebook, answer.hold);
		await chooseMove();
		await tapList(/Quests/);
		await vi.waitFor(() => {
			expect(sent).toHaveLength(1);
		});
		notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
		notebook.members = notebook.members.map((each) =>
			each.id === 'joost' ? { ...each, user_id: 'user-joost' } : each
		);

		returnToThePage();
		await noListsSheet();
		answer.arrive();
		await vi.waitFor(() => {
			expect(notebook.corrections).toHaveLength(1);
		});
		await tick();

		expect(saidIn(await openPanel())).toBe('');
	});
});

describe('correcting an entry on the page', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		setUp();
		takeAway = standInForDialogs();
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
		tearDown();
	});

	const cup = { title: 'The Bitter Cup' };
	const ofSecond = { name: m.entry_correct_session({ number: 2 }) };
	const named = { ...cup, number: 2 };
	const entrySheet = () => screen.findByRole<HTMLDialogElement>('dialog', ofSecond);
	const noEntrySheet = () =>
		vi.waitFor(() => {
			expect(screen.queryByRole('dialog', ofSecond)).toBeNull();
		});
	const chooseCorrect = async () => fireEvent.click(await screen.findByRole('button', ofSecond));
	const entryText = async () =>
		within(await entrySheet()).getByRole<HTMLTextAreaElement>('textbox', {
			name: m.correct_entry_text()
		});
	const typeEntry = async (text: string) =>
		fireEvent.input(await entryText(), { target: { value: text } });
	const pressThere = async (name: string) =>
		fireEvent.click(within(await entrySheet()).getByRole('button', { name }));
	const refused = async () =>
		(await within(await entrySheet()).findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
	const textOf = (notebook: Notebook, session = 2) =>
		notebook.journals['inn']?.find((each) => each.session_number === session)?.text;
	const showsText = async (text: string) =>
		within(await screen.findByRole('article', { name: cup.title })).findByText(text);
	const goOnButton = { name: m.entry_correction_go_on_session({ number: 2 }) };
	const losing = () => Promise.reject(new TypeError());
	const patches = (answer: () => Response | Promise<never>) => (request: Request) =>
		request.method === 'PATCH' ? answer() : undefined;

	/** The page at the inn's address, of a server that holds `notebook`, except where `answer` answers. Gives the body of each correction. */
	function openJournal(
		notebook: Notebook,
		answer: (request: Request) => Response | Promise<Response | undefined> | undefined = () =>
			undefined
	) {
		const sent: Record<string, unknown>[] = [];
		const server = serving(notebook);
		vi.stubGlobal('fetch', async (request: Request) => {
			if (request.method === 'PATCH')
				sent.push((await request.clone().json()) as Record<string, unknown>);
			return (await answer(request)) ?? server(request);
		});
		return { ...renderAt('inn'), sent };
	}
	/** The same with another text typed for the second session's entry. */
	async function typeDark(...[notebook, answer]: Parameters<typeof openJournal>) {
		const page = openJournal(notebook, answer);
		await chooseCorrect();
		await typeEntry('Dark by nine.');
		return page;
	}

	it('offers for an @ what the campaign has by then, and nothing once the login has ended', async () => {
		const offered = () =>
			screen.queryAllByRole('option').map((row) => row.firstElementChild?.textContent);
		const notebook = withJournal();
		openJournal(notebook);
		await chooseCorrect();
		await typeEntry('Ask @');
		expect(offered()).toEqual(['@The Bitter Cup', '@Find the ferryman']);

		// Another user's entity, which the field did not know of as it came in.
		notebook.entities.unshift({
			id: 'mill',
			list_id: 'places',
			title: 'Mill',
			summary: '',
			latest_session_number: null
		});
		returnToThePage();
		await screen.findByRole('link', { name: /^Mill/, hidden: true });
		await typeEntry('Ask ');
		await typeEntry('Ask @');
		expect(offered()).toEqual(['@Mill', '@The Bitter Cup', '@Find the ferryman']);

		login.ended = true;
		flushSync();
		expect(offered()).toEqual([]);
		await typeEntry('Ask @ and @');
		expect(offered()).toEqual([]);
	});

	it('opens on the whole text and who wrote it, and shows the entry as corrected, also when nothing can be read after it', async () => {
		let saved = false;
		const notebook = withJournal();
		notebook.journals['inn'] = [entry(2, 'Open again.\n\nBy the back door. ', ['Zoë', 'Joost'])];
		const { sent } = openJournal(notebook, ({ method, url }) => {
			if (method === 'PATCH') saved = true;
			else if (saved && !url.endsWith('/me')) return new Response(null, { status: 503 });
			return undefined;
		});
		await chooseCorrect();
		expect((await entryText()).value).toBe('Open again.\n\nBy the back door. ');
		const about = (await entrySheet()).textContent.replace(/\s+/g, ' ');
		expect(about).toContain(
			`${m.correct_entry_by({ names: 'Zoë and Joost' })} ${m.correct_entry_whole()}`
		);
		await typeEntry('Dark by nine.');

		await pressThere(m.correct_save());

		await noEntrySheet();
		expect(await showsText('Dark by nine.')).toBeTruthy();
		expect(screen.queryByText('Open again.')).toBeNull();
		expect(sent).toEqual([{ based_on: 'position-9', text: 'Dark by nine.' }]);
		expect(localStorage).toHaveLength(0);
		// A next one starts from the answer, and not from the read before it.
		await chooseCorrect();
		await typeEntry('Dark by eight.');
		await pressThere(m.correct_save());
		await showsText('Dark by eight.');
		expect(sent[1]).toMatchObject({ based_on: 'position-11-after-1' });
	});

	it('only closes when nothing is corrected', async () => {
		const { sent } = openJournal(withJournal());
		await chooseCorrect();

		await pressThere(m.correct_save());

		await noEntrySheet();
		expect(sent).toEqual([]);
	});

	it('shows a mention by its title, keeps nothing of an entry that was only looked at, and saves the mention as one', async () => {
		const notebook = withJournal();
		const ofInn = entry(2, 'Sold by @[e:ferryman].\r\nTo Joost.');
		notebook.journals['inn'] = [ofInn];
		const { sent } = openJournal(notebook);
		await chooseCorrect();
		expect((await entryText()).value).toBe('Sold by @Find the ferryman.\nTo Joost.');
		(await entrySheet()).close();
		await noEntrySheet();
		expect(localStorage).toHaveLength(0);

		await chooseCorrect();
		await typeEntry('Sold by @Find the ferryman.\nTo Zoë.');
		loadAt('inn');

		expect((await entryText()).value).toBe('Sold by @Find the ferryman.\nTo Zoë.');
		await pressThere(m.correct_save());
		await noEntrySheet();
		expect(sent).toEqual([{ based_on: 'position-9', text: 'Sold by @[e:ferryman].\nTo Zoë.' }]);
	});

	/** The sheet with both versions, over the one with the field, once it is there. */
	const entryVersions = (name: string = m.versions_entry_heading()) =>
		screen.findByRole<HTMLDialogElement>('dialog', { name });
	const noEntryVersions = () =>
		vi.waitFor(() => {
			expect(screen.queryByText(m.versions_now())).toBeNull();
		});
	const chooseText = async (button: string, name?: string) =>
		fireEvent.click(within(await entryVersions(name)).getByRole('button', { name: button }));
	/** The version the notebook has, and what is typed. */
	const bothOf = (versions: HTMLElement) => [
		within(versions).getByRole('group', { name: m.versions_now() }).querySelector('.words')
			?.textContent,
		within(versions).getByRole<HTMLTextAreaElement>('textbox', { name: m.both_yours() }).value
	];
	const notChosen = (said: string) => `${m.sheet_not_saved()} ${said} ${m.correct_choose()}`;

	describe('whose text is emptied', () => {
		const question = { name: m.remove_entry_question() };
		const asked = () => screen.findByRole<HTMLDialogElement>('dialog', question);
		const notAsked = () => screen.queryByRole('dialog', question);
		const answer = async (name: string) =>
			fireEvent.click(within(await asked()).getByRole('button', { name }));
		/** What the panel's bar says, politely. */
		const said = async () =>
			(await screen.findByRole('article', { name: cup.title }))
				.querySelector('header [aria-live]')
				?.textContent.trim();
		const gone = m.entry_removed({ number: 2 });

		/** The page with the second session's entry emptied, and Save chosen. */
		async function emptyIt(...[notebook, answers]: Parameters<typeof openJournal>) {
			const page = openJournal(notebook, answers);
			await chooseCorrect();
			await typeEntry('');
			await pressThere(m.correct_save());
			return page;
		}

		it.each(['', ' \n'])('is removed after one question, once it is %j', async (blank) => {
			const notebook = withJournal();
			const { sent } = openJournal(notebook);
			await chooseCorrect();
			await typeEntry(blank);
			await pressThere(m.correct_save());
			expect((await asked()).textContent).toContain(m.remove_entry_about({ number: 2 }));
			expect(document.activeElement?.textContent.trim()).toBe(m.sheet_cancel());
			expect(sent).toEqual([]);

			await answer(m.remove_entry());

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(sent).toEqual([{ based_on: 'position-9', text: '' }]);
			expect(textOf(notebook)).toBeUndefined();
			expect(screen.queryByText('Open again.')).toBeNull();
			expect(screen.queryByRole('button', ofSecond)).toBeNull();
			expect(await said()).toBe(gone);
			expect(document.activeElement).toBe(screen.getByRole('article'));
			expect(localStorage).toHaveLength(0);
			// Until the user goes on.
			await fireEvent.click(
				screen.getByRole('button', { name: m.entry_correct_session({ number: 1 }) })
			);
			expect(await said()).toBe('');
		});

		it('leaves an empty journal that says so when it was the last one, also when nothing can be read after it', async () => {
			const notebook = withJournal();
			notebook.journals['inn'] = [entry(2, 'Open again.', ['Zoë'])];
			let isRemoved = false;
			await emptyIt(notebook, ({ method, url }) => {
				if (method === 'PATCH') isRemoved = true;
				else if (isRemoved && !url.endsWith('/me')) return new Response(null, { status: 503 });
				return undefined;
			});

			await answer(m.remove_entry());

			expect(await screen.findByText(m.panel_no_entries())).toBeTruthy();
			expect(await said()).toBe(gone);
		});

		it('goes back to the empty field on Cancel, and asks again', async () => {
			const { sent } = await emptyIt(withJournal());

			await answer(m.sheet_cancel());

			expect((await entryText()).value).toBe('');
			await vi.waitFor(async () => {
				expect(document.activeElement).toBe(await entryText());
			});
			await pressThere(m.correct_save());
			expect(await asked()).toBeTruthy();
			expect(sent).toEqual([]);
		});

		it.each([
			['Back', true],
			['Esc', false]
		])('is not removed when %s closes the question, and waits', async (_, isBack) => {
			const notebook = withJournal();
			const page = await emptyIt(notebook);

			if (isBack) {
				leaveFor();
				await page.rerender({ params: {} });
			} else (await asked()).close();

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(page.sent).toEqual([]);
			expect(textOf(notebook)).toBe('Open again.');
			expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
			if (isBack) await page.rerender({ params: { entity: 'inn' } });
			await chooseCorrect();
			expect((await entryText()).value).toBe('');
			await pressThere(m.correct_save());
			expect(await asked()).toBeTruthy();
		});

		it('asks nothing more after a try whose answer was lost, and is removed by the next', async () => {
			const notebook = withJournal();
			let isFirst = true;
			const { sent } = await emptyIt(notebook, ({ method }) => {
				if (method !== 'PATCH' || !isFirst) return undefined;
				isFirst = false;
				correctText(notebook, 'entry-2', '');
				return losing();
			});
			await answer(m.remove_entry());
			// Nothing is said of a text that is kept: there is none.
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.server_unreachable()}`);
			expect(notAsked()).toBeNull();

			await pressThere(m.sheet_retry());

			expect(notAsked()).toBeNull();
			expect(within(await entrySheet()).getByText(m.sheet_saving())).toBeTruthy();
			await noEntrySheet();
			expect(notAsked()).toBeNull();
			expect(await said()).toBe(gone);
			expect(sent).toHaveLength(2);
		});

		it('asks again once there was text in between', async () => {
			await emptyIt(withJournal(), patches(losing));
			await answer(m.remove_entry());
			await refused();
			await typeEntry('Dark by nine.');
			await typeEntry('');

			await pressThere(m.sheet_retry());

			expect(await asked()).toBeTruthy();
		});

		it('asks again in a page loaded afresh after a try that failed', async () => {
			const { sent } = await emptyIt(withJournal(), patches(losing));
			await answer(m.remove_entry());
			await refused();
			loadAt();
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.correct_unconfirmed()}`);
			expect((await entryText()).value).toBe('');

			await pressThere(m.sheet_retry());

			expect(await asked()).toBeTruthy();
			expect(sent).toHaveLength(1);
		});

		describe('while someone else changed it', () => {
			/** The page with a removal that met their text, and both versions. */
			async function refuseRemoval(...[notebook, answers]: Parameters<typeof openJournal>) {
				const page = await emptyIt(notebook, answers);
				correctText(notebook, 'entry-2', 'Sold.');
				await answer(m.remove_entry());
				await entryVersions();
				return page;
			}

			it('is not removed, and is by the button that says so, which nothing asks after', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				const versions = await entryVersions();
				expect(bothOf(versions)).toEqual(['Sold.', '']);
				expect(within(versions).getByText(m.versions_entry_removing_about())).toBeTruthy();
				expect(within(versions).queryByRole('button', { name: m.versions_save() })).toBeNull();
				const remove = within(versions).getByRole('button', { name: m.versions_entry_remove() });
				expect(remove).toHaveProperty('disabled', false);
				expect(textOf(notebook)).toBe('Sold.');

				await chooseText(m.versions_entry_remove());

				expect(notAsked()).toBeNull();
				await noEntrySheet();
				await noEntryVersions();
				expect(notAsked()).toBeNull();
				expect(textOf(notebook)).toBeUndefined();
				expect(await said()).toBe(gone);
				expect(document.activeElement).toBe(screen.getByRole('article'));
				expect(localStorage).toHaveLength(0);
			});

			it('stays as they made it when the user chooses that', async () => {
				const notebook = withJournal();
				const { sent } = await refuseRemoval(notebook);

				await chooseText(m.versions_leave());

				await noEntrySheet();
				await showsText('Sold.');
				expect(sent).toHaveLength(1);
				expect(await said()).toBe('');
				expect(localStorage).toHaveLength(0);
			});

			it('can have a text after all, which is then saved', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				const versions = await entryVersions();
				const field = within(versions).getByRole('textbox', { name: m.both_yours() });

				await fireEvent.input(field, { target: { value: 'Sold to Joost.' } });

				expect(within(versions).getByText(m.versions_entry_about())).toBeTruthy();
				await chooseText(m.versions_save());
				await noEntrySheet();
				expect(textOf(notebook)).toBe('Sold to Joost.');
			});

			it('has the choice again on Save in a page loaded afresh, and no question before it', async () => {
				const notebook = withJournal();
				await refuseRemoval(notebook);
				loadAt();
				(await entryVersions()).close();
				await noEntryVersions();
				expect(await refused()).toBe(notChosen(m.correct_entry_changed()));
				// A removal based on what the user began from would go through again.
				correctText(notebook, 'entry-2', 'Open again.');

				await pressThere(m.correct_save());

				await entryVersions();
				expect(notAsked()).toBeNull();
				await tick();
				expect(textOf(notebook)).toBe('Open again.');
				await chooseText(m.versions_entry_remove());
				await vi.waitFor(async () => {
					expect(bothOf(await entryVersions())).toEqual(['Open again.', '']);
				});
				expect(textOf(notebook)).toBe('Open again.');
			});

			it('asks nothing more after a chosen removal whose answer was lost, in a page loaded afresh', async () => {
				const notebook = withJournal();
				let isLost = false;
				await refuseRemoval(notebook, ({ method }) =>
					isLost && method === 'PATCH' ? losing() : undefined
				);
				loadAt();
				await entryVersions();
				isLost = true;
				await chooseText(m.versions_entry_remove());
				expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.server_unreachable()}`);
				isLost = false;

				await pressThere(m.sheet_retry());

				expect(notAsked()).toBeNull();
				await noEntrySheet();
				expect(textOf(notebook)).toBeUndefined();
			});
		});

		it('is as removed when someone else did that already', async () => {
			const notebook = withJournal();
			await emptyIt(notebook);
			correctText(notebook, 'entry-2', '');

			await answer(m.remove_entry());

			await vi.waitFor(() => {
				expect(screen.queryByRole('dialog')).toBeNull();
			});
			expect(await said()).toBe(gone);
			expect(localStorage).toHaveLength(0);
		});

		it('is not removed when another tab typed on in it, whose text shows', async () => {
			const { sent } = await emptyIt(withJournal());
			await asked();
			const key = localStorage.key(0) ?? '';
			const kept = JSON.parse(localStorage.getItem(key) ?? '') as object;
			localStorage.setItem(key, JSON.stringify({ ...kept, words: { text: 'Dark by eight.' } }));

			await answer(m.remove_entry());

			expect((await entryText()).value).toBe('Dark by eight.');
			expect(notAsked()).toBeNull();
			expect(sent).toEqual([]);
		});

		it('says that it is being removed, once however often Remove is chosen', async () => {
			const removing = Promise.withResolvers<Response>();
			const { sent } = await emptyIt(
				withJournal(),
				patches(() => removing.promise as Promise<never>)
			);
			await answer(m.remove_entry());
			await answer(m.remove_entry());

			expect(
				within(await asked())
					.getByRole('status')
					.textContent.trim()
			).toBe(m.sheet_saving());
			await vi.waitFor(() => {
				expect(sent).toHaveLength(1);
			});
			removing.resolve(notAMember());
			expect(await refused()).toBe(`${m.sheet_not_saved()} ${m.not_saved_not_in_roster()}`);
			expect(sent).toHaveLength(1);
		});

		it("is not said to be removed in another entity's panel, opened while it was", async () => {
			const arriving = Promise.withResolvers<undefined>();
			const page = await emptyIt(withJournal(), ({ method }) =>
				method === 'PATCH' ? arriving.promise : undefined
			);
			await answer(m.remove_entry());
			leaveFor();
			await page.rerender({ params: {} });
			await page.rerender({ params: { entity: 'ferryman' } });
			const other = await screen.findByRole('article', { name: 'Find the ferryman' });

			arriving.resolve(undefined);

			await vi.waitFor(() => {
				expect(localStorage).toHaveLength(0);
			});
			await tick();
			expect(other.textContent).not.toContain(gone);
		});

		it('leaves a text in the bar for the same entry, which then makes it anew', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar, { target: { value: 'The beer is flat.' } });
			await chooseCorrect();
			await typeEntry('');
			await pressThere(m.correct_save());
			await answer(m.remove_entry());
			await vi.waitFor(() => {
				expect(textOf(notebook)).toBeUndefined();
			});
			expect(await said()).toBe(gone);
			expect(bar.value).toBe('The beer is flat.');

			await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('The beer is flat.');
			expect(await said()).toBe('');
		});
	});

	describe('beside a text in the bar for the same entry', () => {
		const typeInBar = (text: string) =>
			fireEvent.input(screen.getByRole('textbox', { name: m.bar_label() }), {
				target: { value: text }
			});
		const sendIt = () => fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

		it('leaves that text where it is, which is then added to the corrected entry', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await chooseCorrect();
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			expect(bar.value).toBe('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('Dark by nine.\n\nThe beer is flat.');
		});

		it('does not overwrite that text once it was added after the correction was begun', async () => {
			const notebook = withJournal();
			await typeDark(notebook);
			(await entrySheet()).close();
			await noEntrySheet();
			await typeInBar('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');

			await chooseCorrect();
			await pressThere(m.correct_save());

			expect(bothOf(await entryVersions())).toEqual([
				'Open again.\n\nThe beer is flat.',
				'Dark by nine.'
			]);
			expect(textOf(notebook)).toBe('Open again.\n\nThe beer is flat.');
			expect((await entryText()).value).toBe('Dark by nine.');
		});

		it('starts from that text as soon as it was added, also when nothing can be read after it', async () => {
			let added = false;
			const { sent } = openJournal(withJournal(), ({ method, url }) => {
				if (method === 'POST') added = true;
				else if (added && method === 'GET' && !url.endsWith('/me'))
					return new Response(null, { status: 503 });
				return undefined;
			});
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await sendIt();
			await showsText('The beer is flat.');
			await chooseCorrect();
			expect((await entryText()).value).toBe('Open again.\n\nThe beer is flat.');
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			await showsText('Dark by nine.');
			expect(sent).toHaveLength(1);
		});

		it('is saved at once after an earlier try of that text turned out to have arrived', async () => {
			const notebook = withJournal();
			const answers = losingFirstAnswer(notebook);
			let down = false;
			openJournal(notebook, (request) =>
				down && request.method === 'GET' && !request.url.endsWith('/me')
					? new Response(null, { status: 503 })
					: answers(request)
			);
			await screen.findByText('Open again.');
			await typeInBar('The beer is flat.');
			await sendIt();
			await screen.findByRole('button', { name: m.sheet_retry() });
			await typeInBar('The beer is warm.');
			// From here on only the refusal says what is in the journal.
			down = true;
			await sendIt();
			await closeChoice();
			await showsText('The beer is flat.');
			down = false;
			await chooseCorrect();
			await typeEntry('Dark by nine.');

			await pressThere(m.correct_save());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
		});

		it('has the sheet with both of its texts wait until this one is closed', async () => {
			const notebook = withJournal();
			const answer = Promise.withResolvers<Response>();
			openJournal(notebook, ({ method }) => (method === 'POST' ? answer.promise : undefined));
			await screen.findByText('Open again.');
			await typeInBar('Dark by nine.');
			await sendIt();
			await chooseCorrect();

			const inn = notebook.entities.find(({ id }) => id === 'inn');
			if (!inn) throw new Error('there is no inn');
			answer.resolve(savedBefore({ ...inn, journal: notebook.journals['inn'] ?? [] }));
			await vi.waitFor(() => {
				expect(screen.queryByText(m.sheet_saving())).toBeNull();
			});
			await tick();

			expect(noChoice()).toBeNull();
			(await entrySheet()).close();
			await bothTexts();
		});
	});

	describe('that someone else came before', () => {
		/** The page with a text typed for an entry that they gave another meanwhile, saved and refused. */
		async function refuseDark(...[notebook, answer]: Parameters<typeof openJournal>) {
			const page = await typeDark(notebook, answer);
			correctText(notebook, 'entry-2', 'Sold.\nTo Joost.');
			await pressThere(m.correct_save());
			await entryVersions();
			return page;
		}

		it('shows both versions, theirs in the panel too, and says so in the sheet once closed', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const versions = await entryVersions();
			expect(bothOf(versions)).toEqual(['Sold.\nTo Joost.', 'Dark by nine.']);
			expect(document.activeElement).toBe(within(versions).getByText(m.versions_entry_about()));
			expect(screen.queryByRole('alert')).toBeNull();
			await vi.waitFor(() => {
				expect(screen.getByRole('article').textContent).toContain('Sold.');
			});
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');

			versions.close();

			expect(await refused()).toBe(notSaved(`${m.correct_entry_changed()} ${m.correct_choose()}`));
			expect((await entryText()).value).toBe('Dark by nine.');
			await pressThere(m.correct_save());
			await entryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
		});

		it('shows a mention in theirs by its title and not as a link, also in a page loaded afresh', async () => {
			const notebook = withJournal();
			await typeDark(notebook);
			correctText(notebook, 'entry-2', 'Sold by @[e:ferryman]\nat <b>The well</b>, @[e:well].');
			await pressThere(m.correct_save());
			const check = async () => {
				const versions = await entryVersions();
				expect(bothOf(versions)[0]).toBe(
					'Sold by Find the ferryman\nat <b>The well</b>, The well sings.'
				);
				const mention = within(versions).getByText('Find the ferryman');
				expect(mention.classList.contains('mention')).toBe(true);
				expect(within(versions).queryByRole('link')).toBeNull();
			};
			await check();

			loadAt();

			await check();
		});

		it('names an entity in general words that they mention and the page has not read, until it has', async () => {
			const notebook = withJournal();
			let down = false;
			await typeDark(notebook, ({ method }) => {
				if (method === 'PATCH') down = true;
				return down && method === 'GET' ? new Response(null, { status: 503 }) : undefined;
			});
			const id = '019b2a00-0000-7000-8000-0000000000ef';
			notebook.entities.push({
				id,
				list_id: 'quests',
				title: 'The ferry',
				summary: '',
				latest_session_number: null
			});
			correctText(notebook, 'entry-2', `Sold at @[e:${id}].`);

			await pressThere(m.correct_save());

			await screen.findByText(`${m.campaign_behind()} ${m.server_error({ status: 503 })}`);
			const versions = await entryVersions();
			expect(bothOf(versions)[0]).toBe(`Sold at ${m.mention_not_read()}.`);
			down = false;
			returnToThePage();
			await vi.waitFor(() => {
				expect(bothOf(versions)[0]).toBe('Sold at The ferry.');
			});
		});

		it("saves the user's own over it when they choose that, as they changed it there, and closes both sheets", async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const yours = screen.getByRole('textbox', { name: m.both_yours() });
			await fireEvent.input(yours, { target: { value: 'Sold to Joost, dark by nine.' } });

			await chooseText(m.versions_save());

			await noEntrySheet();
			await noEntryVersions();
			await showsText('Sold to Joost, dark by nine.');
			expect(localStorage).toHaveLength(0);
		});

		it('leaves it as it is when they choose that, and sends nothing more', async () => {
			const notebook = withJournal();
			const { sent } = await refuseDark(notebook);

			await chooseText(m.versions_leave());

			await noEntrySheet();
			await noEntryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
			expect(sent).toHaveLength(1);
			expect(localStorage).toHaveLength(0);
		});

		it('shows the newer version when someone changed it once more before they chose, and overwrites nobody', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);
			correctText(notebook, 'entry-2', 'Sold again.');

			await chooseText(m.versions_save());

			await vi.waitFor(async () => {
				expect(bothOf(await entryVersions())).toEqual(['Sold again.', 'Dark by nine.']);
			});
			expect(textOf(notebook)).toBe('Sold again.');
			await chooseText(m.versions_save());
			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by nine.');
		});

		it('is saved by a retry after a chosen save whose answer was lost, whether that arrived or not', async () => {
			const notebook = withJournal();
			let isLosing = false;
			await refuseDark(notebook, ({ method }) => {
				if (method !== 'PATCH' || !isLosing) return undefined;
				isLosing = false;
				correctText(notebook, 'entry-2', 'Dark by nine.');
				return losing();
			});
			isLosing = true;
			await chooseText(m.versions_save());
			expect(await refused()).toBe(notSaved(m.server_unreachable()));
			await noEntryVersions();
			await typeEntry('Dark by eight.');

			await pressThere(m.sheet_retry());

			await noEntrySheet();
			expect(textOf(notebook)).toBe('Dark by eight.');
		});

		it('opens on both in a page loaded afresh, over the sheet with what is typed', async () => {
			const notebook = withJournal();
			await refuseDark(notebook);

			loadAt();

			expect(bothOf(await entryVersions())).toEqual(['Sold.\nTo Joost.', 'Dark by nine.']);
			expect((await entryText()).value).toBe('Dark by nine.');
			await chooseText(m.versions_leave());
			await noEntrySheet();
			// The sheets opened by themselves, so nothing takes the focus back.
			expect(document.activeElement).toBe(await screen.findByRole('article'));
		});

		it.each([
			['what the notebook has', 'Sold.\nTo Joost.'],
			['what the user began from', 'Open again.']
		])('goes by itself once %s is typed in it, and Save leaves theirs', async (_, text) => {
			const notebook = withJournal();
			await refuseDark(notebook);
			const yours = screen.getByRole('textbox', { name: m.both_yours() });

			await fireEvent.input(yours, { target: { value: text } });

			await noEntryVersions();
			const field = await entryText();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(field);
			});
			expect(field.value).toBe(text);
			await pressThere(m.correct_save());
			await noEntrySheet();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
			expect(localStorage).toHaveLength(0);
		});

		it('leaves the screen with Back, after which it waits for Correct and Save', async () => {
			const notebook = withJournal();
			const page = await refuseDark(notebook);
			leaveFor();
			await page.rerender({ params: {} });
			await noEntryVersions();
			expect(screen.getByText(m.entry_correction_not_saved(named))).toBeTruthy();
			leaveFor('inn');
			await page.rerender({ params: { entity: 'inn' } });
			await chooseCorrect();
			expect(await refused()).toContain(m.correct_choose());
			expect(screen.queryByText(m.versions_now())).toBeNull();

			await pressThere(m.correct_save());

			await entryVersions();
			expect(textOf(notebook)).toBe('Sold.\nTo Joost.');
		});

		it('takes the choice off the screen when another tab chose, with focus in the field', async () => {
			await refuseDark(withJournal());
			const key = localStorage.key(0) ?? '';
			const { changed, ...kept } = JSON.parse(localStorage.getItem(key) ?? '') as Record<
				string,
				unknown
			>;
			expect(changed).toBeDefined();
			const chosen = JSON.stringify(kept);
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			localStorage.setItem(key, chosen);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue: chosen }));

			await noEntryVersions();
			const field = await entryText();
			await vi.waitFor(() => {
				expect(document.activeElement).toBe(field);
			});
		});

		it('takes the choice off the screen when another tab saved it', async () => {
			await refuseDark(withJournal());
			const key = localStorage.key(0) ?? '';
			vi.spyOn(document, 'hasFocus').mockReturnValue(false);
			localStorage.removeItem(key);

			window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

			await noEntryVersions();
			expect(localStorage).toHaveLength(0);
		});

		it('leaves a text in the bar for the same entry where it is, whichever they choose', async () => {
			const notebook = withJournal();
			openJournal(notebook);
			await screen.findByText('Open again.');
			const bar = screen.getByRole<HTMLTextAreaElement>('textbox', { name: m.bar_label() });
			await fireEvent.input(bar, { target: { value: 'The beer is flat.' } });
			await chooseCorrect();
			await typeEntry('Dark by nine.');
			correctText(notebook, 'entry-2', 'Sold.');
			await pressThere(m.correct_save());

			await chooseText(m.versions_save());

			await noEntrySheet();
			expect(bar.value).toBe('The beer is flat.');
			await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));
			await showsText('The beer is flat.');
			expect(textOf(notebook)).toBe('Dark by nine.\n\nThe beer is flat.');
		});

		describe('by removing it', () => {
			const removedHeading = () => m.versions_entry_removed_heading();
			/** The same with an entry that they removed. */
			async function refuseRemoved(notebook: Notebook) {
				const page = await typeDark(notebook);
				correctText(notebook, 'entry-2', '');
				await pressThere(m.correct_save());
				await entryVersions(removedHeading());
				return page;
			}

			it("says so, and has the entry back with the user's text when they choose that", async () => {
				const notebook = withJournal();
				await refuseRemoved(notebook);
				const versions = await entryVersions(removedHeading());
				expect(bothOf(versions)).toEqual([m.versions_entry_removed(), 'Dark by nine.']);
				expect(within(versions).getByText(m.versions_entry_removed_about())).toBeTruthy();
				await vi.waitFor(() => {
					expect(screen.queryByText('Open again.')).toBeNull();
				});

				await chooseText(m.versions_save(), removedHeading());

				await noEntrySheet();
				await showsText('Dark by nine.');
				expect(textOf(notebook)).toBe('Dark by nine.');
			});

			it('leaves it removed when they choose that', async () => {
				const notebook = withJournal();
				const { sent } = await refuseRemoved(notebook);

				await chooseText(m.versions_leave(), removedHeading());

				await noEntrySheet();
				expect(textOf(notebook)).toBeUndefined();
				expect(sent).toHaveLength(1);
				expect(localStorage).toHaveLength(0);
				expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
			});

			it('is still there to go on with once both sheets are closed', async () => {
				await refuseRemoved(withJournal());
				(await entryVersions(removedHeading())).close();
				await noEntryVersions();
				expect(await refused()).toBe(
					notSaved(`${m.correct_entry_removed()} ${m.correct_choose()}`)
				);
				await vi.waitFor(() => {
					expect(screen.queryByRole('button', ofSecond)).toBeNull();
				});
				(await entrySheet()).close();
				await noEntrySheet();
				expect(screen.getByText(m.entry_correction_waits({ number: 2 }))).toBeTruthy();
				await fireEvent.click(screen.getByRole('button', goOnButton));
				expect((await entryText()).value).toBe('Dark by nine.');
				expect((await entrySheet()).textContent).not.toContain('Written by');

				await pressThere(m.sheet_cancel());

				await noEntrySheet();
				expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
				expect(localStorage).toHaveLength(0);
			});
		});
	});

	it.each([
		['the login has ended', notLoggedIn, () => m.login_ended()],
		['the user has no member', notAMember, () => m.not_saved_not_in_roster()],
		['there is no such entry', noSuchEntry, () => m.not_saved_no_entry()],
		['the text mentions what is not there', noSuchMention, () => m.not_saved_no_mention()],
		['a new entity is for a list that is gone', noSuchList, () => m.not_saved_no_mention_list()],
		[
			'the server has an error',
			() => new Response(null, { status: 503 }),
			() => m.server_error({ status: 503 })
		]
	])('says why it is not saved when %s', async (_, refusal, why) => {
		await typeDark(withJournal(), patches(refusal));

		await pressThere(m.correct_save());

		expect(await refused()).toBe(notSaved(why()));
		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it.each([
		['an entry', noSuchEntry],
		['what the text mentions', noSuchMention],
		['the list of a new entity', noSuchList]
	])('reads the campaign as soon as %s turns out not to be there', async (_, refusal) => {
		let reads = 0;
		await typeDark(withJournal(), ({ method, url }) => {
			if (url.endsWith('/campaigns')) reads += 1;
			return method === 'PATCH' ? refusal() : undefined;
		});
		const before = reads;

		await pressThere(m.correct_save());
		await refused();

		await vi.waitFor(() => {
			expect(reads).toBeGreaterThan(before);
		});
	});

	it("replaces the user's own words of a try whose answer was lost, once they typed on", async () => {
		const notebook = withJournal();
		let isFirst = true;
		await typeDark(notebook, ({ method }) => {
			if (method !== 'PATCH' || !isFirst) return undefined;
			isFirst = false;
			correctText(notebook, 'entry-2', 'Dark by nine.');
			return losing();
		});
		await pressThere(m.correct_save());
		expect(await refused()).toBe(notSaved(m.server_unreachable()));
		await typeEntry('Dark by eight.');

		await pressThere(m.sheet_retry());

		await noEntrySheet();
		expect(textOf(notebook)).toBe('Dark by eight.');
	});

	it('shows both when an earlier try that made an entity was removed since, and says which mention is plain letters', async () => {
		const answers = [losing, savedAndRemoved];
		openJournal(withJournal(), (request) => patches(() => (answers.shift() ?? losing)())(request));
		await chooseCorrect();
		await typeEntry(`At ${newMention('places', 'The Dam')}.`);
		await pressThere(m.correct_save());
		await refused();

		// The campaign has no such entity, as when it has another title by now.
		await pressThere(m.sheet_retry());

		const versions = await entryVersions(m.versions_entry_removed_heading());
		expect(bothOf(versions)).toEqual([m.versions_entry_removed(), 'At @The Dam.']);
		versions.close();
		const unlinked = m.mention_unlinked({ title: 'The Dam' });
		expect(await refused()).toBe(
			notSaved(`${m.correct_entry_removed()} ${m.correct_choose()} ${unlinked}`)
		);
		await typeEntry('At the dam.');
		await vi.waitFor(async () => {
			expect((await entrySheet()).textContent).not.toContain(unlinked);
		});
	});

	it('is open again in a page loaded afresh, before its journal is read, and can be tried again', async () => {
		const notebook = withJournal();
		const held = Promise.withResolvers<undefined>();
		let isNext = false;
		await typeDark(notebook, async ({ method, url }) => {
			if (!isNext) return method === 'PATCH' ? losing() : undefined;
			if (url.endsWith('/entities/inn')) await held.promise;
			return undefined;
		});
		await pressThere(m.correct_save());
		await refused();
		isNext = true;
		loadAt();

		expect(await refused()).toBe(notSaved(m.correct_unconfirmed()));
		expect((await entryText()).value).toBe('Dark by nine.');
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/inn');
		expect(screen.queryByText(m.entry_correction_waits({ number: 2 }))).toBeNull();
		held.resolve(undefined);
		await screen.findByText(/Written by Zoë and/);
		await pressThere(m.sheet_retry());

		await noEntrySheet();
		await showsText('Dark by nine.');
		// The sheet opened by itself, so nothing takes the focus back.
		expect(document.activeElement).toBe(screen.getByRole('article'));
	});

	it('is offered above a journal that cannot be read', async () => {
		let down = false;
		await typeDark(withJournal(), ({ url }) =>
			down && url.endsWith('/entities/inn') ? new Response(null, { status: 503 }) : undefined
		);
		cleanup();
		down = true;
		renderAt('inn');
		(await entrySheet()).close();
		await noEntrySheet();

		await fireEvent.click(await screen.findByRole('button', goOnButton));

		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it('keeps Go on under the sheet it opened, for focus to go back to, also during a save', async () => {
		const notebook = withJournal();
		const answer = Promise.withResolvers<Response>();
		await typeDark(notebook, ({ method }) => (method === 'PATCH' ? answer.promise : undefined));
		notebook.members = [];
		returnToThePage();
		await screen.findByText(m.not_in_roster());

		await pressThere(m.correct_save());

		await within(await entrySheet()).findByText(m.sheet_saving());
		expect(screen.getByRole('button', goOnButton)).toBeTruthy();
		answer.resolve(notAMember());
		expect(await refused()).toBe(notSaved(m.not_saved_not_in_roster()));
	});

	it('is named on the lists once the sheet closes without Cancel, and Correct goes on with it', async () => {
		await typeDark(withJournal());
		expect(screen.queryByText(m.entry_correction_not_saved(named))).toBeNull();

		(await entrySheet()).close();

		expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
		// It has its Correct, so nothing is said above the journal.
		expect(screen.queryByRole('button', goOnButton)).toBeNull();
		await chooseCorrect();
		expect((await entryText()).value).toBe('Dark by nine.');
	});

	it('keeps one for each entry', async () => {
		await typeDark(withJournal());
		(await entrySheet()).close();
		const first = { name: m.entry_correct_session({ number: 1 }) };

		await fireEvent.click(screen.getByRole('button', first));

		const other = within(await screen.findByRole('dialog', first)).getByRole<HTMLTextAreaElement>(
			'textbox'
		);
		expect(other.value).toBe('Closed for the flood.');
	});

	it.each([
		['Back', true],
		['Esc', false]
	])(
		'reads the campaign as %s closes it after a try without an answer, which may have arrived',
		async (_, isBack) => {
			const notebook = withJournal();
			let reads = 0;
			const page = await typeDark(notebook, ({ method, url }) => {
				if (url.endsWith('/campaigns')) reads += 1;
				return method === 'PATCH' ? losing() : undefined;
			});
			await pressThere(m.correct_save());
			await refused();
			const before = reads;

			if (isBack) {
				leaveFor();
				await page.rerender({ params: {} });
			} else (await entrySheet()).close();

			await noEntrySheet();
			await vi.waitFor(() => {
				expect(reads).toBeGreaterThan(before);
			});
			expect(await screen.findByText(m.entry_correction_not_saved(named))).toBeTruthy();
			expect(localStorage).toHaveLength(1);
		}
	);

	it('is thrown away on Cancel', async () => {
		const notebook = withJournal();
		await typeDark(notebook);

		await pressThere(m.sheet_cancel());

		await noEntrySheet();
		expect(localStorage).toHaveLength(0);
		await chooseCorrect();
		expect((await entryText()).value).toBe('Open again.');
	});

	it('has what another tab typed as the page is shown again', async () => {
		await typeDark(withJournal());
		const key = localStorage.key(0) ?? '';
		localStorage.setItem(key, (localStorage.getItem(key) ?? '').replace('nine', 'eight'));

		returnToThePage();
		flushSync();

		expect((await entryText()).value).toBe('Dark by eight.');
	});

	it('follows another tab that saves it', async () => {
		await typeDark(withJournal());
		(await entrySheet()).close();
		const said = await screen.findByText(m.entry_correction_not_saved(named));
		vi.spyOn(document, 'hasFocus').mockReturnValue(false);
		const key = localStorage.key(0) ?? '';
		localStorage.removeItem(key);

		window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));

		await vi.waitFor(() => {
			expect(said.isConnected).toBe(false);
		});
	});

	it('is hidden from another user who logs in, and is not sent as theirs', async () => {
		const notebook = withJournal();
		const { sent } = await typeDark(notebook);
		notebook.user = { id: 'user-joost', name: 'Joost', subject: 'subject-j' };
		await pressThere(m.correct_save());
		expect(await refused()).toBe(notSaved(m.not_saved_another_user()));
		expect(sent).toEqual([]);

		returnToThePage();

		await noEntrySheet();
		expect(screen.queryByText(m.entry_correction_not_saved(named))).toBeNull();
		expect(localStorage).toHaveLength(1);
	});

	it('leaves the screen when the user logs out, and stays in the browser', async () => {
		await typeDark(withJournal());

		login.ended = true;
		login.loggedOut = true;
		flushSync();

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(localStorage).toHaveLength(1);
	});

	it('stays in reach of a user who lost their member, without Correct or Edit', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		notebook.members = [];
		returnToThePage();
		await screen.findByText(m.not_in_roster());
		expect(screen.queryByRole('button', ofSecond)).toBeNull();
		expect(screen.queryByRole('button', { name: m.panel_edit() })).toBeNull();
		(await entrySheet()).close();
		await noEntrySheet();

		await fireEvent.click(await screen.findByRole('button', goOnButton));
		await pressThere(m.sheet_cancel());

		await noEntrySheet();
		expect(screen.queryByRole('button', goOnButton)).toBeNull();
		expect(document.activeElement).toBe(screen.getByRole('article'));
	});

	it('is shown over the lists once its entity is gone, until it is thrown away', async () => {
		const notebook = withJournal();
		await typeDark(notebook);
		await typeEntry('Ask @[e:ferryman].');
		notebook.entities = notebook.entities.filter(({ id }) => id !== 'inn');
		returnToThePage();
		await vi.waitFor(() => {
			expect(screen.queryByRole('article')).toBeNull();
		});
		expect((await entryText()).value).toBe('Ask @[e:ferryman].');
		(await entrySheet()).close();

		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.entry_correction_left_over(named)
		});

		expect(left.value).toBe('Ask @Find the ferryman.');
		await fireEvent.click(screen.getByRole('button', { name: m.text_throw_away() }));
		expect(screen.queryByText(m.entry_correction_left_over(named))).toBeNull();
		expect(localStorage).toHaveLength(0);
	});

	it('is said not to be kept in a browser that refuses, and is saved all the same', async () => {
		vi.stubGlobal('localStorage', undefined);
		await typeDark(withJournal());
		expect(within(await entrySheet()).getByText(m.text_not_kept())).toBeTruthy();
		await typeEntry('');
		expect(screen.queryByText(m.text_not_kept())).toBeNull();
		await typeEntry('Dark by nine.');

		await pressThere(m.correct_save());

		await noEntrySheet();
		await showsText('Dark by nine.');
	});
});

describe('making an entity from a mention on the page', { tags: ['medium'] }, () => {
	let takeAway: (() => void)[];
	beforeEach(() => {
		setUp();
		takeAway = [standInForDialogs(), standInForInsertText()];
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
		vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
	});
	afterEach(() => {
		cleanup();
		for (const undo of takeAway) undo();
		vi.useRealTimers();
		tearDown();
	});

	const press = async (name: string) =>
		fireEvent.click(await screen.findByRole('button', { name }));
	const textField = (name: string) => screen.findByRole<HTMLTextAreaElement>('textbox', { name });
	/** Types a text in a field that has the focus, with the caret behind it. */
	async function type(name: string, text: string): Promise<HTMLTextAreaElement> {
		const field = await textField(name);
		field.focus();
		field.value = text;
		field.setSelectionRange(text.length, text.length);
		await fireEvent.input(field);
		return field;
	}
	const makeIn = async (list: string, title = 'The Dam') =>
		fireEvent.click(
			await screen.findByRole('option', { name: m.mention_create_in({ title, list }) })
		);
	/** Opens the sheet that adds an entity, with a title. */
	async function openSheet(title: string): Promise<void> {
		renderWith(answered);
		await press(m.add_entity());
		const field = await screen.findByRole('textbox', { name: m.sheet_title() });
		await fireEvent.input(field, { target: { value: title } });
	}
	async function openCorrection(): Promise<void> {
		renderAt('inn');
		await press(m.entry_correct_session({ number: 2 }));
	}

	/**
	 * Each place with a field for an entry's text: how to come to it, its name, the button that saves
	 * it, and whose entry it is for. The sheet with both versions is there for a correction.
	 */
	const FIELDS = {
		'the bar': {
			open: () => renderAt('inn'),
			field: m.bar_label(),
			save: m.bar_send(),
			about: 'The Bitter Cup'
		},
		'a first entry': {
			open: () => openSheet('The Old Mill'),
			field: m.sheet_first_entry(),
			save: m.sheet_add(),
			about: 'The Old Mill'
		},
		'the text for an entity that matches': {
			open: async () => {
				await openSheet('cup');
				const sheet = within(screen.getByRole('dialog'));
				await fireEvent.click(await sheet.findByRole('button', { name: /Cup/ }));
			},
			field: m.bar_label(),
			save: m.sheet_add(),
			about: 'The Bitter Cup'
		},
		'a correction': {
			open: openCorrection,
			field: m.correct_entry_text(),
			save: m.correct_save(),
			about: 'The Bitter Cup'
		},
		'the sheet with both versions': {
			open: async (notebook: Notebook) => {
				await openCorrection();
				await type(m.correct_entry_text(), 'He left.');
				correctText(notebook, 'entry-2', 'Sold.');
				await press(m.correct_save());
			},
			field: m.both_yours(),
			save: m.versions_save(),
			about: 'The Bitter Cup'
		}
	};

	it.each(Object.entries(FIELDS))(
		'puts it in the list that was chosen by the save of %s, whose text links to it',
		async (_, { open, field, save, about }) => {
			const notebook = withJournal();
			vi.stubGlobal('fetch', serving(notebook));
			await open(notebook);
			const area = await type(field, 'At @The Dam');

			await makeIn('Places');
			expect(area.value).toBe('At @The Dam ');
			expect(notebook.entities.some(({ title }) => title === 'The Dam')).toBe(false);
			await press(save);

			// The page shows it once it has read the campaign again.
			const places = await screen.findByRole('list', { name: 'Places', hidden: true });
			await within(places).findByRole('link', { name: /^The Dam/, hidden: true });
			const made = notebook.entities.filter(({ title }) => title === 'The Dam');
			expect(made).toMatchObject([{ list_id: 'places', summary: '' }]);
			const written = notebook.entities.find(({ title }) => title === about);
			const entry = notebook.journals[String(written?.id)]?.at(-1);
			expect(entry?.text).toContain(`At @[e:${String(made[0]?.id)}]`);
			loadAt(written?.id);
			const panel = within(await screen.findByRole('article', { name: about }));
			const mention = await panel.findByRole('link', { name: 'The Dam' });
			expect(mention.getAttribute('href')).toContain(made[0]?.id);
		}
	);

	// journal.test.ts and kept-texts.test.ts check what is sent and kept; these, that it holds for a
	// mention put in by the popup.
	it('is there with its name and list in a page loaded again before it was saved, and is made then', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderAt('inn');
		await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');

		loadAt('inn');

		await vi.waitFor(async () => {
			expect((await textField(m.bar_label())).value).toBe('At @The Dam ');
		});
		await press(m.bar_send());
		await vi.waitFor(() => {
			expect(notebook.entities[0]).toMatchObject({ title: 'The Dam', list_id: 'places' });
		});
	});

	it('is made once when the answer was lost and the same text is sent again', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', losingFirstAnswer(notebook));
		renderAt('inn');
		const area = await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');
		await press(m.bar_send());
		await screen.findByRole('alert');

		await press(m.sheet_retry());

		await vi.waitFor(() => {
			expect(area.value).toBe('');
		});
		expect(notebook.entities.filter(({ title }) => title === 'The Dam')).toHaveLength(1);
	});

	it('is made once when the answer was lost and more was typed since', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', losingFirstAnswer(notebook));
		renderAt('inn');
		const area = await type(m.bar_label(), 'At @The Dam');
		await makeIn('Places');
		await press(m.bar_send());
		await screen.findByRole('alert');
		await type(m.bar_label(), 'At @The Dam and on.');
		await press(m.bar_send());

		await press(m.both_add_text());

		await vi.waitFor(() => {
			expect(area.value).toBe('');
		});
		const made = notebook.entities.filter(({ title }) => title === 'The Dam');
		expect(made).toHaveLength(1);
		const mention = `@[e:${String(made[0]?.id)}]`;
		expect(notebook.journals['inn']?.at(-1)?.text).toContain(
			`At ${mention} \n\nAt ${mention} and on.`
		);
	});
});
