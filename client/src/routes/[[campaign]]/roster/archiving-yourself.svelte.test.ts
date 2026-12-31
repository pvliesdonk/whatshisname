// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// A user who archives their own member on a campaign's roster, in the layout: the question before
// it, and where they are after it. What the reader does as they leave: src/lib/campaign.test.ts;
// the history, and where the buttons lie: client/e2e/roster.spec.ts.

import { fireEvent, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	leaveForLowTide,
	losingFirstCorrection,
	saltRoad,
	serving,
	servingBoth,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { leaveForAddress, navigation, type Place } from '../../../../tests/support/navigation.ts';
import { keptKeys, returnToThePage, settled } from '../../../../tests/support/page.ts';
import { openRoster, sheetNamed } from '../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const edit = sheetNamed(m.member_edit_heading());
const question = sheetNamed(m.member_archive_yourself());
const inNone = () => screen.findByRole('region', { name: m.in_no_campaign() });
const hasFocus = (element: () => HTMLElement) =>
	vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});

/** Low Tide, which has the user as a member too. */
function lowTide(): Notebook {
	const notebook = saltRoad();
	leaveForLowTide(notebook);
	return notebook;
}

/** Everything that the page says from now on, each time that anything on it changes. */
function hearing(): () => string {
	const heard = [document.body.textContent];
	new MutationObserver(() => heard.push(document.body.textContent)).observe(document.body, {
		childList: true,
		characterData: true,
		subtree: true
	});
	return () => heard.join('\n');
}

/** The roster on this server, whose navigations go where they lead. */
function open(notebook: Notebook, server = serving(notebook)) {
	const page = openRoster(notebook, server);
	const goTo = async (params: Place['params'], isOnRoster = false, type = 'popstate') => {
		leaveForAddress(params, type);
		await page.rerender({ params, isOnRoster });
	};
	navigation.goto.mockImplementation(async (...[to]: unknown[]) => {
		// SvelteKit's too changes the page only later.
		await Promise.resolve();
		const [, campaign] = String(to).split('/');
		await goTo(campaign ? { campaign } : {}, false, 'goto');
	});
	return { ...page, goTo };
}

/** Opens the user's own sheet, and has it ask. */
async function ask(): Promise<void> {
	await fireEvent.click(
		await screen.findByRole('button', { name: m.member_edit({ name: 'Zoë' }) })
	);
	await fireEvent.click(edit.button(m.member_archive()));
}
/** Waits until the sheet is back at the name, with why it was not done as far as is known. */
const saysWhy = async () => {
	await screen.findByRole('dialog', { name: m.member_edit_heading() });
	await edit.says(m.server_unreachable());
};
const confirm = () => fireEvent.click(question.button(m.member_archive()));

describe('archiving yourself on the roster', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('is asked once more, with the focus on Cancel, which leads back to the name and what is typed', async () => {
		const notebook = saltRoad();
		open(notebook);
		await fireEvent.click(
			await screen.findByRole('button', { name: m.member_edit({ name: 'Zoë' }) })
		);
		await fireEvent.input(edit.nameField(), { target: { value: 'Zoë V.' } });

		await fireEvent.click(edit.button(m.member_archive()));

		const about = m.member_archive_yourself_about({ campaign: 'The Salt Road' });
		expect(question.sheet().getByText(about)).toBeTruthy();
		await hasFocus(() => question.button(m.sheet_cancel()));
		await fireEvent.click(question.button(m.sheet_cancel()));
		expect(edit.nameField().value).toBe('Zoë V.');
		await hasFocus(edit.nameField);
		expect(notebook.corrections).toEqual([]);
	});

	it('is not asked of anyone else', async () => {
		const notebook = saltRoad();
		open(notebook);
		await fireEvent.click(
			await screen.findByRole('button', { name: m.member_edit({ name: 'Joost' }) })
		);

		await fireEvent.click(edit.button(m.member_archive()));

		const said = await screen.findByText(m.member_archived({ name: 'Joost' }));
		expect(said).toBeTruthy();
	});

	it('takes the question away once a read finds the campaign archived, and does not ask by itself after that', async () => {
		const notebook = saltRoad();
		open(notebook);
		await fireEvent.click(
			await screen.findByRole('button', { name: m.member_edit({ name: 'Zoë' }) })
		);
		await fireEvent.input(edit.nameField(), { target: { value: 'Zoë V.' } });
		await fireEvent.click(edit.button(m.member_archive()));
		setArchived(notebook, true);

		returnToThePage();

		await vi.waitFor(() => {
			expect(edit.nameField().value).toBe('Zoë V.');
		});
		await hasFocus(edit.nameField);
		setArchived(notebook, false);
		returnToThePage();
		await vi.waitFor(() => {
			expect(edit.button(m.member_archive())).toBeTruthy();
		});
	});

	it('leads to the page of a user who is part of none, with nothing of the campaign from the answer on', async () => {
		const notebook = saltRoad();
		const read = Promise.withResolvers<undefined>();
		const server = serving(notebook);
		let isArchived = false;
		open(notebook, async (request) => {
			if (isArchived && request.url.endsWith('/campaigns')) await read.promise;
			if (request.method === 'PATCH') isArchived = true;
			return server(request);
		});
		await ask();
		const heard = hearing();

		await confirm();

		await screen.findByText(m.campaign_reading());
		expect(document.body.textContent).not.toContain('Salt Road');
		expect(screen.queryByRole('dialog')).toBeNull();
		await hasFocus(() => screen.getByRole('main'));
		read.resolve(undefined);
		await inNone();
		expect(heard()).not.toContain(m.address_not_there());
		expect(navigation.goto.mock.calls[0]).toEqual(['#/', { replace: true, reset: false }]);
	});

	it('leads to another campaign of theirs, and so does Back to an address of the one they left', async () => {
		const first = saltRoad();
		const { goTo } = open(first, servingBoth(first, lowTide()));
		await ask();
		const heard = hearing();
		await confirm();
		await screen.findByRole('heading', { level: 1, name: 'Low Tide' });

		for (const isOnRoster of [false, true]) {
			await goTo({ campaign: 'salt-road' }, isOnRoster);
			await screen.findByRole('heading', { level: 1, name: 'Low Tide' });
			await settled();
		}
		await goTo({ campaign: 'salt-road', entity: 'inn' });

		await vi.waitFor(() => {
			expect(navigation.goto).toHaveBeenLastCalledWith('#/low-tide', expect.anything());
		});
		expect(heard()).not.toContain(m.address_not_there());
		expect(screen.queryByText('The Bitter Cup')).toBeNull();
	});

	it('leads to the list of the archived ones when only those are left', async () => {
		const [first, second] = [saltRoad(), lowTide()];
		setArchived(second, true);
		open(first, servingBoth(first, second));
		await ask();
		const heard = hearing();

		await confirm();

		await screen.findByRole('region', { name: m.none_in_use() });
		expect(heard()).not.toContain(m.address_not_there());
	});

	it.each([
		['another campaign', false, () => screen.findByRole('heading', { level: 1, name: 'Low Tide' })],
		['the archived ones', true, () => screen.findByRole('region', { name: m.none_in_use() })]
	])(
		'says of no address of the campaign that nothing is there, also while none can take its place: %s',
		async (_, isArchived, shows) => {
			const [first, second] = [saltRoad(), lowTide()];
			if (isArchived) setArchived(second, true);
			const { goTo } = open(first, servingBoth(first, second));
			await ask();
			navigation.goto.mockImplementation(() => Promise.reject(new Error('it goes nowhere')));

			await confirm();

			await shows();
			await settled();
			expect(screen.queryByText(m.address_not_there())).toBeNull();
			await goTo({ campaign: 'salt-road', entity: 'inn' });
			await settled();
			await settled();
			expect(screen.queryByText(m.address_not_there())).toBeNull();
			expect(screen.queryByText(m.campaign_reading())).toBeNull();
		}
	);

	it('says that nothing could be read, without the campaign, until a try finds where they are', async () => {
		const notebook = saltRoad();
		const server = serving(notebook);
		let isDown = false;
		open(notebook, async (request) => {
			if (isDown) return new Response(null, { status: 503 });
			const answer = await server(request);
			isDown = request.method === 'PATCH';
			return answer;
		});
		await ask();

		await confirm();

		await screen.findByText(m.campaign_not_read(), { exact: false });
		expect(document.body.textContent).not.toContain('Salt Road');
		isDown = false;
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_try_again() }));
		await inNone();
	});

	it('leads there too when the answer is lost, once a read finds that they left', async () => {
		const notebook = saltRoad();
		const server = losingFirstCorrection(notebook);
		const net = { isDown: false };
		open(notebook, async (request) => {
			if (net.isDown) return new Response(null, { status: 503 });
			try {
				return await server(request);
			} catch (error) {
				net.isDown = true;
				throw error;
			}
		});
		await ask();
		const heard = hearing();
		await confirm();
		// Nobody knows yet, so the sheet says what it does of any try.
		await saysWhy();
		net.isDown = false;

		returnToThePage();

		await inNone();
		expect(heard()).not.toContain(m.address_not_there());
		expect(navigation.goto).toHaveBeenCalledWith('#/', { replace: true, reset: false });
	});

	it('says why in the sheet when it did not arrive, and asks again for the next try', async () => {
		const notebook = saltRoad();
		const server = serving(notebook);
		let tries = 0;
		open(notebook, (request) =>
			request.method === 'PATCH' && ++tries === 1
				? Promise.reject(new TypeError('connection lost'))
				: server(request)
		);
		await ask();
		await confirm();
		await saysWhy();
		await settled();
		await saysWhy();
		await hasFocus(edit.nameField);

		await fireEvent.click(edit.button(m.member_archive()));
		expect(tries).toBe(1);
		await confirm();

		await inNone();
	});

	it('sends one request, and holds the question meanwhile', async () => {
		const notebook = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const { wait } = open(notebook);
		wait.held = held.promise;
		await ask();

		await confirm();
		await confirm();

		expect(question.sheet().getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(question.button(m.sheet_cancel()).disabled).toBe(true);
		held.resolve(undefined);
		await inNone();
		expect(notebook.corrections).toHaveLength(1);
	});

	it('leaves what was typed in the campaign in the browser', async () => {
		const notebook = saltRoad();
		open(notebook);
		await fireEvent.click(
			await screen.findByRole('button', { name: m.member_edit({ name: 'Zoë' }) })
		);
		await fireEvent.input(edit.nameField(), { target: { value: 'Zoë V.' } });
		const before = keptKeys();
		await fireEvent.click(edit.button(m.member_archive()));

		await confirm();

		await inNone();
		expect(before).toHaveLength(1);
		expect(keptKeys()).toEqual(before);
	});

	it('leaves the page of another campaign, where the user went meanwhile, as it is', async () => {
		const first = saltRoad();
		const held = Promise.withResolvers<undefined>();
		const { goTo, wait } = open(first, servingBoth(first, lowTide()));
		wait.held = held.promise;
		await ask();
		await confirm();
		await goTo({ campaign: 'low-tide' });
		await screen.findByRole('heading', { level: 1, name: 'Low Tide' });
		navigation.goto.mockClear();

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(first.campaigns).toEqual([]);
		});
		await settled();
		await settled();
		expect(screen.getByRole('heading', { level: 1, name: 'Low Tide' })).toBeTruthy();
		expect(navigation.goto).not.toHaveBeenCalled();
	});
});
