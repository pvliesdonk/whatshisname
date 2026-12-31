// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Archiving the campaign on its setup, in the layout: the question, what the notebook shows after
// it, what waits for what, and what was typed. Which words each failure has, and when it reads:
// src/lib/archive-campaign.test.ts; what lies where, taps and focus in a browser:
// client/e2e/setup.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import {
	afterTwoSessions,
	logInAsJoost,
	losingFirstCorrection,
	saltRoad,
	serving,
	setArchived,
	withLowTide,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { inSaltRoad } from '../../../../tests/support/navigation.ts';
import { returnToThePage, settled, withJournal } from '../../../../tests/support/page.ts';
import { noSheet, openSetup, sheetNamed } from '../../../../tests/support/page-roster.ts';
import {
	field,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../../tests/support/page-writing.ts';
import { notLoggedIn } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const question = m.campaign_archive_question({ name: 'The Salt Road' });
const { button } = sheetNamed(question);
const nameSheet = sheetNamed(m.campaign_edit_heading(), m.campaign_name());
const main = () => within(screen.getByRole('main', { name: m.campaign_setup(), hidden: true }));
const onScreen = (name: string) =>
	main().queryByRole<HTMLButtonElement>('button', { name, hidden: true });
const first = () => screen.findByRole('button', { name: m.campaign_archive() });
const ask = async () => fireEvent.click(await first());
const confirm = () => fireEvent.click(button(m.campaign_archive_confirm()));
const cancel = () => fireEvent.click(button(m.sheet_cancel()));
const isArchived = ({ campaigns }: Notebook) => campaigns.some(({ archived }) => archived);
/** Waits until the screen has the archived line, and nothing more that changes the campaign. */
async function seeArchived(): Promise<void> {
	expect(await main().findByText(m.campaign_archived())).toBeTruthy();
	await vi.waitFor(noSheet);
	expect([m.campaign_edit(), m.campaign_archive()].map(onScreen)).toEqual([null, null]);
	expect(main().queryByText(m.campaign_archive_line())).toBeNull();
}
const hasFocus = async (element: () => HTMLElement) => {
	await vi.waitFor(() => {
		expect(document.activeElement).toBe(element());
	});
};
const screenItself = () => screen.getByRole('main', { name: m.campaign_setup() });
/** Closes the open sheet as a second Back in a row does on a phone, also while something is saved. */
const closeByBack = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};

/** The setup on a server that answers no change until `release`, with the fields that each change named. */
function openHeld(notebook = saltRoad()) {
	const held = Promise.withResolvers<undefined>();
	const server = serving(notebook);
	const sent: string[][] = [];
	const page = openSetup(notebook, async (request) => {
		if (request.method === 'PATCH') {
			sent.push(Object.keys((await request.clone().json()) as object).sort());
			await held.promise;
		}
		return server(request);
	});
	return {
		...page,
		sent,
		release: () => {
			held.resolve(undefined);
		}
	};
}

describe('archiving the campaign on its setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('asks once more, and then shows the campaign to read, with Bring back and the focus on the screen', async () => {
		const notebook = afterTwoSessions();
		openSetup(notebook);
		await ask();
		expect(screen.getByRole('dialog').textContent).toContain(m.campaign_archive_about());
		expect(isArchived(notebook)).toBe(false);

		await confirm();

		await seeArchived();
		expect(isArchived(notebook)).toBe(true);
		expect(onScreen(m.campaign_bring_back())).toBeTruthy();
		expect(main().getByText(m.campaign_first_session({ number: 1 }))).toBeTruthy();
		await hasFocus(screenItself);
	});

	it('has the pencil and the button again once it is brought back, without the question', async () => {
		openSetup(saltRoad());
		await ask();
		await confirm();
		await seeArchived();

		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));

		expect(await main().findByText(m.campaign_brought_back())).toBeTruthy();
		noSheet();
		expect(onScreen(m.campaign_edit())).toBeTruthy();
		await ask();
		expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
	});

	it('archives nothing by Cancel, which gives the focus back to the button', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await ask();

		await cancel();

		await vi.waitFor(noSheet);
		await hasFocus(() => screen.getByRole('button', { name: m.campaign_archive() }));
		expect(isArchived(notebook)).toBe(false);
	});

	it("has the campaign's page open it to read, and the choice list it as archived, after Back", async () => {
		const { rerender } = openSetup(withLowTide());
		await ask();
		await confirm();
		await seeArchived();

		await rerender({ isOnSetup: false });

		await fireEvent.click(
			await screen.findByRole('button', { name: m.campaign_choose({ name: 'The Salt Road' }) })
		);
		expect(screen.getByText(m.campaign_archived())).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.add_entity(), hidden: true })).toBeNull();
		const choice = within(screen.getByRole('dialog', { name: m.campaigns_heading() }));
		const archived = choice.getByRole('heading', { name: m.campaigns_archived() });
		const road = choice.getByRole('link', { name: /^The Salt Road/ });
		expect(archived.compareDocumentPosition(road)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});

	it('leaves the last campaign in use open at its address, also once it is read again', async () => {
		const { rerender } = openSetup(saltRoad());
		await ask();
		await confirm();
		await seeArchived();
		returnToThePage();
		await settled();
		await seeArchived();

		await rerender({ isOnSetup: false });

		expect(await screen.findByRole('heading', { level: 1, name: 'The Salt Road' })).toBeTruthy();
		expect(screen.getByText(m.campaign_archived())).toBeTruthy();
		expect(screen.queryByText(m.none_in_use())).toBeNull();
	});

	it('keeps a typed name, and a text typed in a panel, until the campaign is back', async () => {
		const notebook = withJournal();
		const { rerender } = openSetup(notebook);
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_edit() }));
		await fireEvent.input(nameSheet.nameField(), { target: { value: 'The Silk Road' } });
		await closeByBack();
		await rerender({ isOnSetup: false, params: inSaltRoad('inn') });
		await type('Dark by nine.');
		await rerender({ isOnSetup: true, params: inSaltRoad() });
		await ask();
		await confirm();
		await seeArchived();

		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));

		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_edit() }));
		expect(nameSheet.nameField().value).toBe('The Silk Road');
		await closeByBack();
		await rerender({ isOnSetup: false, params: inSaltRoad('inn') });
		expect((await field()).value).toBe('Dark by nine.');
	});
});

describe('while something of the campaign is saved on its setup', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('says so in the question, which sends one request and cannot be left', async () => {
		const { sent, release } = openHeld();
		await ask();
		await confirm();
		await confirm();

		await cancel();

		expect(within(screen.getByRole('status')).getByText(m.sheet_saving())).toBeTruthy();
		await settled();
		expect(sent).toEqual([['archived', 'based_on']]);
		release();
		await seeArchived();
		expect(sent).toHaveLength(1);
	});

	it('has the pencil and the button wait for the archiving when Back closed the question', async () => {
		const { sent, release } = openHeld();
		await ask();
		await confirm();
		await closeByBack();
		expect(main().getByText(m.sheet_saving())).toBeTruthy();

		for (const name of [m.campaign_edit(), m.campaign_archive()]) {
			const waiting = await screen.findByRole('button', { name });
			expect(waiting.getAttribute('aria-disabled')).toBe('true');
			await fireEvent.click(waiting);
			noSheet();
		}

		release();
		await seeArchived();
		expect(sent).toHaveLength(1);
	});

	it.each([
		['its sheet', false],
		['the screen', true]
	])('has the archiving wait for a name whose save outlasts %s', async (_, leaves) => {
		const { rerender, sent, release } = openHeld();
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_edit() }));
		await fireEvent.input(nameSheet.nameField(), { target: { value: 'The Silk Road' } });
		await fireEvent.click(nameSheet.button(m.correct_save()));
		await closeByBack();
		if (leaves) {
			await rerender({ isOnSetup: false });
			await rerender({ isOnSetup: true });
		}
		expect(await main().findByText(m.sheet_saving())).toBeTruthy();

		await ask();

		noSheet();
		release();
		expect(await main().findByText('The Silk Road')).toBeTruthy();
		await vi.waitFor(() => {
			expect(main().queryByText(m.sheet_saving())).toBeNull();
		});
		expect(sent).toEqual([['based_on', 'name']]);
		await ask();
		expect(
			screen.getByRole('dialog', { name: m.campaign_archive_question({ name: 'The Silk Road' }) })
		).toBeTruthy();
	});
});

describe('the question whether to archive the campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('goes once someone else archived it, and does not come back by itself', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await ask();
		setArchived(notebook, true);

		returnToThePage();

		await seeArchived();
		await hasFocus(screenItself);
		setArchived(notebook, false);
		returnToThePage();
		expect(await first()).toBeTruthy();
		noSheet();
	});

	it('goes once another user is logged in, to whom it was not put', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await ask();
		logInAsJoost(notebook);

		returnToThePage();

		await vi.waitFor(noSheet);
		expect(onScreen(m.campaign_archive())).toBeTruthy();
		expect(isArchived(notebook)).toBe(false);
	});

	it('says that it was archived and brought back meanwhile, and archives it when the user chooses to again', async () => {
		const notebook = saltRoad();
		openSetup(notebook);
		await ask();
		setArchived(notebook, true);
		setArchived(notebook, false);

		await confirm();

		const alert = await screen.findByRole('alert');
		expect(alert.textContent).toBe(m.campaign_brought_back_again());
		await confirm();
		await seeArchived();
	});

	it('says why it failed until it is left', async () => {
		const notebook = saltRoad();
		let isDown = true;
		const server = serving(notebook);
		openSetup(notebook, (request) =>
			isDown && request.method === 'PATCH'
				? Promise.resolve(new Response(null, { status: 503 }))
				: server(request)
		);
		await ask();
		await confirm();
		const why = m.server_error({ status: 503 });
		expect((await screen.findByRole('alert')).textContent).toBe(why);

		await cancel();

		await vi.waitFor(noSheet);
		expect(screen.queryByText(why)).toBeNull();
		await ask();
		expect(screen.queryByRole('alert')).toBeNull();
		isDown = false;
		await confirm();
		await seeArchived();
	});

	it('has the screen say why it failed when Back closed it meanwhile, until the user goes on', async () => {
		const held = Promise.withResolvers<Response>();
		const server = serving(saltRoad());
		openSetup(saltRoad(), (request) =>
			request.method === 'PATCH' ? held.promise : server(request)
		);
		await ask();
		await confirm();
		await closeByBack();

		held.resolve(new Response(null, { status: 503 }));

		const why = await main().findByText(m.server_error({ status: 503 }));
		expect(why.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_edit() }));
		expect(why.isConnected).toBe(false);
		await closeByBack();
		expect(screen.queryByText(m.server_error({ status: 503 }))).toBeNull();
	});

	it('goes when the answer was lost and a read then finds the campaign archived', async () => {
		const notebook = saltRoad();
		openSetup(notebook, losingFirstCorrection(notebook));
		await ask();

		await confirm();

		await seeArchived();
		expect(isArchived(notebook)).toBe(true);
	});

	it('says that the login has ended', async () => {
		const notebook = saltRoad();
		let hasEnded = false;
		const server = serving(notebook);
		openSetup(notebook, (request) => (hasEnded ? Promise.resolve(notLoggedIn()) : server(request)));
		await ask();
		hasEnded = true;

		await confirm();

		const alerts = within(screen.getByRole('dialog'));
		expect((await alerts.findByRole('alert')).textContent).toBe(m.login_ended());
		expect(isArchived(notebook)).toBe(false);
	});

	it('leaves the campaign archived also when nothing can be read after it', async () => {
		const notebook = saltRoad();
		let isDown = false;
		const server = serving(notebook);
		openSetup(notebook, (request) => {
			if (request.method === 'PATCH') isDown = true;
			else if (isDown && !request.url.endsWith('/me'))
				return Promise.resolve(new Response(null, { status: 503 }));
			return server(request);
		});
		await ask();

		await confirm();

		await seeArchived();
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();
		isDown = false;
		await fireEvent.click(await screen.findByRole('button', { name: m.campaign_bring_back() }));
		expect(await main().findByText(m.campaign_brought_back())).toBeTruthy();
	});
});
