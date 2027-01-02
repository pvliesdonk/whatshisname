// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Reading the open entity's journal, and what the panel says meanwhile.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry, saltRoad, serving, type Notebook } from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor } from '../../../../tests/support/navigation.ts';
import {
	answered,
	failingAtWill,
	renderAt,
	renderWith,
	returnToThePage,
	setUp,
	tearDown,
	withJournal
} from '../../../../tests/support/page.ts';
import { notLoggedIn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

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
			parent_id: null,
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
				await rerender({ params: inSaltRoad('ferry') });
			}
		};
	}

	it('links a mention to the panel of its entity, one that the page has not read yet too', async () => {
		const { mention, follow } = await mentioningTheFerry();
		expect(mention.getAttribute('href')).toBe('#/salt-road/ferry');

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
		await rerender({ params: inSaltRoad('ferryman') });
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

		await rerender({ params: inSaltRoad('inn') });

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

/** Serves the campaign, with `answer` for each read of one entity with its journal. */
function journalsFrom(
	notebook: Notebook,
	answer: (request: Request) => Promise<Response>
): (request: Request) => Promise<Response> {
	const campaign = serving(notebook);
	return (request) =>
		/\/entities\/[^/]+$/.test(request.url) ? answer(request) : campaign(request);
}
