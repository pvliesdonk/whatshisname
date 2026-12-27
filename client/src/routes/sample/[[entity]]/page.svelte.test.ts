// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { standInForDialogs } from '../../../../tests/support/dialog.ts';
import { mediaQueries } from '../../../../tests/support/media.ts';
import {
	arrive,
	navigation,
	resetNavigation,
	state
} from '../../../../tests/support/navigation.ts';
import { m } from '#lib/paraglide/messages.js';
import { sampleCampaign } from '#lib/sample/campaign.ts';
import Page from './+page.svelte';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);
// What a test changes in the sample's campaign, as the server would give another state.
const sample = vi.hoisted(() => ({ changes: {} }));
vi.mock('#lib/sample/campaign.ts', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/sample/campaign.ts')>();
	return {
		get sampleCampaign() {
			return { ...real.sampleCampaign, ...sample.changes };
		}
	};
});

describe("the sample's page", { tags: ['medium'] }, () => {
	// Less than 20 hours after session 3 started: a new entry goes into it, and nothing asks.
	function inSession(): void {
		sample.changes = { entrySession: 3, askSession: undefined };
	}

	// jsdom has no Web Animations, does not scroll and has no media queries: the
	// main screen's tabs animate, ask for reduced motion, and scroll to the list
	// of the entity in view; the page asks whether the window is 840 px wide, and a phone's is not.
	beforeEach(() => {
		resetNavigation('/sample/[[entity]]');
		Element.prototype.animate = vi.fn();
		Element.prototype.scrollTo = vi.fn();
		vi.stubGlobal('matchMedia', mediaQueries());
	});

	afterEach(() => {
		// @ts-expect-error -- jsdom's Element has no animate of its own; the stub goes with the test.
		delete Element.prototype.animate;
		// @ts-expect-error -- nor a scrollTo that scrolls; the stub goes with the test.
		delete Element.prototype.scrollTo;
		vi.unstubAllGlobals();
		sample.changes = {};
	});

	it('shows the panel of the entity its address names, over the main screen it keeps', () => {
		state.page.params = { entity: 'brackwater' };
		const { container } = render(Page);

		expect(screen.getByRole('article', { name: 'Brackwater' })).toBeTruthy();
		expect(screen.getByRole('button', { name: m.panel_back({ list: 'Places' }) })).toBeTruthy();
		const covered = container.querySelector<HTMLElement>('.screen');
		expect(covered?.inert).toBe(true);
		expect(covered?.classList.contains('covered')).toBe(true);
	});

	it("adds to the entry of the campaign's session from the panel's bar", () => {
		inSession();
		state.page.params = { entity: 'brackwater' };
		render(Page);

		expect(screen.getByRole('textbox', { name: m.bar_label() }).getAttribute('placeholder')).toBe(
			m.bar_placeholder({ number: sampleCampaign.entrySession ?? 0 })
		);
	});

	it('marks the row of the entity whose panel is in view, in its list', () => {
		state.page.params = { entity: 'brackwater' };
		const { container } = render(Page);

		const marked = container.querySelectorAll('a[aria-current="page"]');
		expect([...marked].map((link) => link.getAttribute('data-entity'))).toEqual(['brackwater']);
		expect(screen.getByRole('radio', { name: 'Places' })).toHaveProperty('checked', true);
	});

	it('shows the main screen alone for an address that names no entity of the sample', () => {
		state.page.params = { entity: 'nobody' };
		const { container } = render(Page);

		expect(screen.queryByRole('article')).toBeNull();
		expect(container.querySelector<HTMLElement>('.screen')?.inert).toBe(false);
	});

	it('gives focus back to the row of the panel it leaves', () => {
		render(Page);

		arrive({
			from: { ...state.page, params: { entity: 'find-the-ferryman' } },
			type: 'popstate'
		});

		expect(document.activeElement).toBe(
			screen.getByRole('link', { name: /^Find the missing ferryman/ })
		);
	});

	it("goes back to the sample's own main screen", async () => {
		state.page.params = { entity: 'brackwater' };
		render(Page);

		await fireEvent.click(screen.getByRole('button', { name: m.panel_back({ list: 'Places' }) }));

		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/sample$/), {
			replace: true
		});
	});

	it("is headed by the sample campaign's name and says it is a sample", () => {
		render(Page);

		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(sampleCampaign.name);
		expect(screen.getByText(m.sample_notice())).toBeTruthy();
	});

	it("shows the campaign's first list", () => {
		render(Page);

		const [first] = sampleCampaign.lists;
		if (!first) throw new Error('the sample has no list');
		expect(screen.getByRole('list', { name: first.name }).children).toHaveLength(
			sampleCampaign.entities.filter((entity) => entity.list_id === first.id).length
		);
	});

	it('opens the sheet from ＋ on the first list, and takes it away once closed', async () => {
		inSession();
		const takeAway = standInForDialogs();
		try {
			render(Page);
			const [first] = sampleCampaign.lists;
			if (!first) throw new Error('the sample has no list');

			await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
			expect(screen.getByRole('combobox', { name: m.sheet_list() })).toHaveProperty(
				'value',
				first.id
			);
			// The session the campaign gives for a new entry, not one the page works out.
			expect(
				screen.getByText(m.sheet_session({ number: sampleCampaign.entrySession ?? NaN }))
			).toBeTruthy();

			await fireEvent.click(screen.getByRole('button', { name: m.sheet_cancel() }));
			expect(screen.queryByRole('dialog')).toBeNull();
		} finally {
			takeAway();
		}
	});

	it("opens the session sheet on the campaign's latest session from the top bar", async () => {
		inSession();
		const takeAway = standInForDialogs();
		try {
			render(Page);
			const latest = sampleCampaign.sessions.at(-1);
			if (!latest) throw new Error('the sample has no session');

			await fireEvent.click(
				screen.getByRole('button', { name: m.session_name({ number: latest.number }) })
			);
			expect(
				screen.getByRole('dialog', { name: m.session_name({ number: latest.number }) })
			).toBeTruthy();
			// The campaign gives a session for a new entry, so the sheet says entries go into it.
			expect(screen.getByText(m.session_takes_entries())).toBeTruthy();
			// The number the campaign gives a session started now, not one the page works out.
			expect(
				screen.getByRole('button', {
					name: m.session_start({ number: sampleCampaign.nextSession })
				})
			).toBeTruthy();

			await fireEvent.click(screen.getByRole('button', { name: m.session_close() }));
			expect(screen.queryByRole('dialog')).toBeNull();
		} finally {
			takeAway();
		}
	});

	it('a start from the session sheet settles where this phone adds, as the question does', async () => {
		state.page.params = { entity: 'brackwater' };
		const takeAway = standInForDialogs();
		onTestFinished(takeAway);
		render(Page);
		const next = sampleCampaign.nextSession;

		await fireEvent.click(screen.getByRole('button', { name: m.session_name({ number: 3 }) }));
		const sheet = within(screen.getByRole('dialog'));
		await fireEvent.click(sheet.getByRole('button', { name: m.session_start({ number: next }) }));
		await fireEvent.click(sheet.getByRole('button', { name: m.session_start({ number: next }) }));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.getByRole('textbox', { name: m.bar_label() }).getAttribute('placeholder')).toBe(
			m.bar_placeholder({ number: next })
		);
		await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
		expect(screen.getByText(m.sheet_session({ number: next }))).toBeTruthy();
		await fireEvent.click(screen.getByRole('button', { name: m.sheet_cancel() }));
		await fireEvent.click(screen.getByRole('button', { name: m.session_name({ number: 3 }) }));
		expect(screen.queryByText(m.session_takes_entries())).toBeNull();
	});

	describe('a while after the latest session started', () => {
		// The server asks about session 3, and gives no session for a new entry.
		function asking(): void {
			sample.changes = { entrySession: undefined, askSession: 3 };
		}

		it.each([
			[m.session_add({ number: 3 }), 3, true],
			[m.session_start({ number: 4 }), 4, false]
		])(
			'asks on the sheet, and the answer %s settles where this phone adds',
			async (answer, session, intoLatest) => {
				asking();
				state.page.params = { entity: 'brackwater' };
				const takeAway = standInForDialogs();
				onTestFinished(takeAway);
				render(Page);

				await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
				await fireEvent.click(
					within(screen.getByRole('dialog')).getByRole('button', { name: answer })
				);

				// The question is answered for every place this phone adds from.
				expect(screen.queryByRole('button', { name: answer })).toBeNull();
				expect(screen.getByText(m.sheet_session({ number: session }))).toBeTruthy();
				expect(
					screen.getByRole('textbox', { name: m.bar_label() }).getAttribute('placeholder')
				).toBe(m.bar_placeholder({ number: session }));
				await fireEvent.click(screen.getByRole('button', { name: m.sheet_cancel() }));
				await fireEvent.click(screen.getByRole('button', { name: m.session_name({ number: 3 }) }));
				expect(screen.queryByText(m.session_takes_entries()) !== null).toBe(intoLatest);
			}
		);

		it("asks in the panel's bar, and the answer there settles the sheet too", async () => {
			asking();
			state.page.params = { entity: 'brackwater' };
			const takeAway = standInForDialogs();
			onTestFinished(takeAway);
			render(Page);
			const field = screen.getByRole('textbox', { name: m.bar_label() });
			expect(field.getAttribute('placeholder')).toBe(m.bar_placeholder_asking());

			await fireEvent.click(screen.getByRole('button', { name: m.session_add({ number: 3 }) }));

			expect(field.getAttribute('placeholder')).toBe(m.bar_placeholder({ number: 3 }));
			await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
			expect(screen.queryByRole('button', { name: m.session_add({ number: 3 }) })).toBeNull();
			expect(screen.getByText(m.sheet_session({ number: 3 }))).toBeTruthy();
		});
	});

	it('offers nothing for an @, since it has no server to ask', async () => {
		onTestFinished(standInForDialogs());
		inSession();
		render(Page);
		await fireEvent.click(screen.getByRole('button', { name: m.add_entity() }));
		const field = screen.getByRole('textbox', { name: m.sheet_first_entry() });

		await fireEvent.input(field, { target: { value: 'Ask @' } });

		expect(screen.queryByRole('listbox')).toBeNull();
		expect(field.hasAttribute('aria-haspopup')).toBe(false);
	});
});
