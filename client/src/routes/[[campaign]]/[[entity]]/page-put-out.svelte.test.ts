// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page of a user who is put out of the campaign while it is open: what goes, and what they
// typed stays.

import { fireEvent, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { serving, type Notebook } from '../../../../tests/support/campaign.ts';
import { inSaltRoad } from '../../../../tests/support/navigation.ts';
import {
	answered,
	loadAt,
	renderWith,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import { tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	field,
	open,
	press,
	setUpWriting,
	tearDownWriting,
	type,
	write
} from '../../../../tests/support/page-writing.ts';
import { noSuchCampaign } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

/** What the page says once the campaign has gone. */
const told = () => screen.findByRole('region', { name: m.in_no_campaign() });
const campaignName = () => screen.queryByRole('heading', { name: 'The Salt Road' });
/** What was typed and is left over, by what the page says of it. */
const leftOver = (name: string) => screen.findByRole<HTMLTextAreaElement>('textbox', { name });

/** Serves a notebook, and gives the addresses that are read, in order. */
function watching(notebook: Notebook, instead?: (path: string) => Response | undefined) {
	const paths: string[] = [];
	const fetch = serving(notebook, (path) => {
		paths.push(path);
		return instead?.(path);
	});
	return { paths, fetch };
}

describe('a user who is put out while the page is open', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('sees the campaign go when a text is refused, and keeps the text to read', async () => {
		const notebook = withJournal();
		open(notebook);
		await type('Dark by nine.');
		notebook.campaigns = [];

		await press(m.bar_send());

		expect((await told()).textContent).toContain(notebook.user.subject);
		expect(campaignName()).toBeNull();
		expect(screen.queryByRole('article')).toBeNull();
		expect(screen.queryByRole('button', { name: m.add_entity() })).toBeNull();
		const text = await leftOver(m.text_left_over({ title: 'The Bitter Cup' }));
		expect([text.value, text.readOnly]).toEqual(['Dark by nine.', true]);
	});

	it('sees it go when a journal cannot be read any more, and focus goes to what shows', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		const { rerender } = renderWith(answered);
		const row = await screen.findByRole('link', { name: /The Bitter Cup/ });
		row.focus();
		notebook.campaigns = [];

		await rerender({ params: inSaltRoad('inn') });

		await told();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('has the text still after a reload, until they throw it away', async () => {
		const notebook = withJournal();
		open(notebook);
		await type('Ask about the flood.');
		notebook.campaigns = [];
		loadAt('inn');
		await leftOver(m.text_left_over({ title: 'The Bitter Cup' }));

		await press(m.text_throw_away());

		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
		expect(screen.queryByRole('textbox')).toBeNull();
		expect(await told()).toBeTruthy();
		loadAt('inn');
		await told();
		expect(screen.queryByRole('textbox')).toBeNull();
	});

	it('sees the open sheet go too, with what was typed in it left to read', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		const { campaigns } = notebook;
		notebook.campaigns = [];

		await press(m.sheet_add());

		await told();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect((await leftOver(m.sheet_left_over())).value).toBe('The Old Mill');

		// Nor does it open by itself once they are in the campaign again.
		notebook.campaigns = campaigns;
		returnToThePage();
		await screen.findByText(m.entity_not_saved({ title: 'The Old Mill' }));
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByRole('region', { name: m.in_no_campaign() })).toBeNull();
	});

	it('is not told again what they added before, once they are in the campaign again', async () => {
		const notebook = withJournal();
		vi.stubGlobal('fetch', serving(notebook));
		renderWith(answered);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		await press(m.sheet_add());
		const line = m.entity_added({ title: 'The Old Mill', list: 'Quests' });
		await screen.findByText(line, { exact: false });
		const { campaigns } = notebook;
		notebook.campaigns = [];
		returnToThePage();
		await told();
		notebook.campaigns = campaigns;

		returnToThePage();

		await screen.findByRole('heading', { name: 'The Salt Road' });
		expect(screen.queryByText(line, { exact: false })).toBeNull();
	});

	it('goes on seeing the campaign while the list of campaigns cannot be read, and is told so', async () => {
		const notebook = withJournal();
		let down = false;
		const { fetch } = watching(notebook, (path) =>
			down && path === '/api/campaigns' ? new Response(null, { status: 503 }) : undefined
		);
		open(notebook, undefined, fetch);
		await type('Dark by nine.');
		notebook.campaigns = [];
		down = true;

		await press(m.bar_send());

		await screen.findByText(m.campaign_behind(), { exact: false });
		expect(campaignName()).toBeTruthy();
		expect((await field()).value).toBe('Dark by nine.');
		down = false;
		await press(m.campaign_try_again());
		await told();
	});

	it('reads the campaign once more for a refusal, and then no more, when the list still names it', async () => {
		const notebook = withJournal();
		let gone = false;
		const { paths, fetch } = watching(notebook, (path) =>
			gone && path !== '/api/campaigns' && path.startsWith('/api/campaigns/')
				? noSuchCampaign()
				: undefined
		);
		open(notebook, undefined, fetch);
		await field();
		gone = true;
		paths.length = 0;

		await write('Dark by nine.');

		await screen.findByText(m.campaign_behind(), { exact: false });
		// The read that the refusal starts, and that one again as it is refused too.
		expect(paths.filter((path) => path === '/api/campaigns')).toHaveLength(2);
		expect((await field()).value).toBe('Dark by nine.');
	});
});
