// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// One campaign of the notebook beside the list of them all, from 840 px, for an admin: what each of
// the two says, which row is open, what it asks the server, what is said of a read that failed, and
// where Back leads. In the list's place, on a phone: one-campaign.svelte.test.ts. The focus by the
// browser's Back, where all of it stands, and a window that gets wider or narrower:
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
import { mediaQueries } from '../../../../../tests/support/media.ts';
import { inSaltRoad, navigation } from '../../../../../tests/support/navigation.ts';
import { returnToThePage, setUp, settled, tearDown } from '../../../../../tests/support/page.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const EMBER = 'GET /api/campaigns/ember-coast/members';
const member = (name: string, archived = false): Member => ({
	...{ id: name, name, user_id: null, waits_for: null, archived }
});
/** The Salt Road, which the admin is part of, and two others. */
function withOthers() {
	const notebook = forAdmin(
		other('ember-coast', { name: 'Ember Coast' }),
		other('karst', { name: 'Winter at Karst', archived: true })
	);
	notebook.othersMembers = {
		'ember-coast': [member('Bram'), member('Koen', true)],
		karst: [member('Farah')]
	};
	return notebook;
}
const openOne = (shown: string | undefined, instead?: Parameters<typeof openAt>[3]) =>
	openAt(withOthers(), shown === undefined ? {} : { shown }, CAMPAIGNS, instead);
const at = (shown?: string) => ({ params: shown === undefined ? {} : { shown }, route: CAMPAIGNS });
const pane = (name: string) => screen.findByRole('region', { name });
const row = (name: RegExp) => screen.getByRole('link', { name });
const down = () => new Response(null, { status: 503 });
const whyDown = m.server_error({ status: 503 });

describe('one campaign of the notebook beside the list', { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUp();
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
	});
	afterEach(tearDown);

	it('shows both under one bar, and marks the row of the one that is open', async () => {
		openOne('ember-coast');

		const shown = within(await pane('Ember Coast'));
		await shown.findByText(/Bram/);

		expect(screen.getAllByRole('main')).toEqual([
			screen.getByRole('main', { name: m.all_campaigns() })
		]);
		expect(
			screen
				.getAllByRole('heading')
				.map((each) => `${each.tagName.toLowerCase()} ${each.textContent.trim()}`)
		).toEqual([
			`h1 ${m.all_campaigns()}`,
			`h2 ${m.campaigns_archived()}`,
			'h2 Ember Coast',
			`h3 ${m.roster()}`,
			`h3 ${m.one_campaign_archived_members()}`
		]);
		expect(screen.getAllByRole('link').map((each) => each.getAttribute('aria-current'))).toEqual([
			null,
			'page',
			null
		]);
		expect(row(/Ember Coast/).getAttribute('aria-current')).toBe('page');
		expect(screen.getAllByRole('button').map((each) => each.ariaLabel)).toEqual([m.screen_back()]);
		expect(document.title).toBe('Ember Coast · Whatshisname');
	});

	it('says in the pane what to do before one is chosen, and nothing where there is none to choose', async () => {
		openOne(undefined);

		expect(await screen.findByText(m.all_campaigns_choose())).toBeTruthy();
		expect(document.title).toBe('All campaigns · Whatshisname');
		expect(document.querySelector('[aria-current]')).toBeNull();

		const empty = forAdmin();
		empty.campaigns = [];
		openAt(empty);

		expect(await screen.findByText(m.all_campaigns_none())).toBeTruthy();
		expect(screen.queryByText(m.all_campaigns_choose())).toBeNull();
	});

	it('reads the list once, and each campaign as it is opened', async () => {
		const { stepTo, timesAsked } = openOne(undefined);
		await screen.findByText('Ember Coast');

		await stepTo(at('ember-coast'));
		await screen.findByText(/Bram/);
		await stepTo(at('karst'));
		await screen.findByText(/Farah/);

		expect(screen.queryByText(/Bram/)).toBeNull();
		expect([ALL, EMBER, EMBER.replace('ember-coast', 'karst')].map(timesAsked)).toEqual([1, 1, 1]);
	});

	it('says in the pane why the roster was not read, and gives the pane the focus once Try again did', async () => {
		let isDown = true;
		openOne('ember-coast', (name) => (name === EMBER && isDown ? down() : undefined));
		const shown = within(await pane('Ember Coast'));
		const again = await shown.findByRole('button', { name: m.campaign_try_again() });
		expect(shown.getByText(`${m.one_campaign_not_read()} ${whyDown}`)).toBeTruthy();
		expect(screen.queryByText(new RegExp(m.all_campaigns_behind()))).toBeNull();
		again.focus();
		isDown = false;

		await fireEvent.click(again);

		await shown.findByText(/Bram/);
		await settled();
		expect(document.activeElement).toBe(await pane('Ember Coast'));
	});

	it('says at the foot that the list was not read again, also beside a roster that was not', async () => {
		let isDown = false;
		const { stepTo } = openOne(undefined, () => (isDown ? down() : undefined));
		await screen.findByText('Ember Coast');
		isDown = true;
		returnToThePage();
		const behind = `${m.all_campaigns_behind()} ${whyDown}`;
		await screen.findByText(behind);

		await stepTo(at('ember-coast'));

		const shown = within(await pane('Ember Coast'));
		expect(await shown.findByText(`${m.one_campaign_not_read()} ${whyDown}`)).toBeTruthy();
		expect(screen.getByRole('main').contains(screen.getByText(behind))).toBe(false);
		isDown = false;
		await fireEvent.click(shown.getByRole('button', { name: m.campaign_try_again() }));
		await shown.findByText(/Bram/);
		await vi.waitFor(() => {
			expect(screen.queryByText(behind)).toBeNull();
		});
	});

	describe('Back', () => {
		const back = () => fireEvent.click(screen.getByRole('button', { name: m.screen_back() }));
		/** The notebook at a campaign's lists, from where the user went to the list and opened one. */
		async function openedFromNotebook() {
			const ways = {
				back: vi.spyOn(history, 'back').mockReturnValue(undefined),
				go: vi.spyOn(history, 'go').mockReturnValue(undefined)
			};
			const { stepTo } = openAt(withOthers(), inSaltRoad(), PAGE);
			await screen.findByRole('heading', { name: 'The Salt Road' });
			await stepTo(at());
			await screen.findByText('Ember Coast');
			await stepTo(at('ember-coast'));
			await pane('Ember Coast');
			return { stepTo, ways };
		}

		it('leads out of the list, past each campaign that was opened beside it', async () => {
			const { stepTo, ways } = await openedFromNotebook();
			await stepTo(at('karst'));

			await back();

			expect(ways.go).toHaveBeenCalledExactlyOnceWith(-3);
			await stepTo(at('ember-coast'), { type: 'popstate', delta: -1 });
			await back();
			expect(ways.go).toHaveBeenLastCalledWith(-2);
			await stepTo(at(), { type: 'popstate', delta: -1 });
			await back();
			expect(ways.back).toHaveBeenCalledOnce();
			expect(navigation.goto).not.toHaveBeenCalled();
		});

		it('leads out of the list too once that took the place of a campaign after another', async () => {
			const { stepTo, ways } = await openedFromNotebook();
			await stepTo(at('karst'));
			// As Back on one campaign does in a window that is narrow by then.
			await stepTo(at(), { type: 'goto' });
			await stepTo(at('ember-coast'), { type: 'popstate', delta: -1 });
			await stepTo(at(), { type: 'popstate', delta: 1 });

			await back();

			expect(ways.go).toHaveBeenCalledExactlyOnceWith(-3);
		});

		it('takes the row of the open one for no step, and gives that campaign the focus', async () => {
			const { stepTo, ways } = await openedFromNotebook();
			// As SvelteKit leaves it after a link.
			(document.activeElement as HTMLElement).blur();

			await stepTo(at('ember-coast'));

			expect(document.activeElement).toBe(await pane('Ember Coast'));
			await back();
			expect(ways.go).toHaveBeenCalledExactlyOnceWith(-2);
		});

		it('puts the front page in the place of a campaign when the notebook opened at one', async () => {
			const { stepTo } = openOne('ember-coast');
			await pane('Ember Coast');
			await stepTo(at('karst'));
			await pane('Winter at Karst');

			await back();

			expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/$/), {
				replace: true
			});
		});
	});
});
