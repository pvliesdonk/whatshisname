// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// An admin who archives a campaign that they opened from the list of every one, in the layout: what the
// notebook shows after it, in the list and among the admin's own campaigns too, what it starts from, what
// waits for what, and what was typed. The question and the button are those of the campaign's own setup:
// src/routes/[[campaign]]/setup/archiving-campaign.svelte.test.ts. Which words each failure has, and when
// it reads: src/lib/archive-campaign.test.ts; each thing in a roster that waits:
// src/lib/RosterMembers.svelte.test.ts. Where all stands, the focus, and the question while the window
// gets wider or narrower: client/e2e/any-campaign-archived.spec.ts.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { losingFirstCorrection, setArchived } from '../../../../../tests/support/campaign.ts';
import {
	ALL,
	CAMPAIGNS,
	forAdmin,
	openAt,
	other,
	PAGE,
	SETUP
} from '../../../../../tests/support/every-campaign.ts';
import { mediaQueries } from '../../../../../tests/support/media.ts';
import { returnToThePage, settled } from '../../../../../tests/support/page.ts';
import { noSheet, sheetNamed } from '../../../../../tests/support/page-roster.ts';
import { setUpWriting, tearDownWriting } from '../../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../../tests/support/navigation.ts')).navigation
);
vi.mock(
	'$app/state',
	async () => (await import('../../../../../tests/support/navigation.ts')).state
);

const bram: Member = {
	...{ id: 'bram', name: 'Bram', user_id: 'user-bram' },
	...{ waits_for: null, archived: false }
};
const ember = (archived: boolean) => other('ember-coast', { name: 'Ember Coast', archived });
/** The Salt Road for an admin who is part of it, and Ember Coast, which they are not part of. */
function withEmber() {
	const notebook = forAdmin(ember(false));
	notebook.othersMembers = { 'ember-coast': [bram] };
	return notebook;
}
type Notebook = ReturnType<typeof withEmber>;
type Instead = Parameters<typeof openAt>[3];
const openOne = (shown: string, notebook = withEmber(), instead?: Instead) =>
	openAt(notebook, { shown }, CAMPAIGNS, instead);

const questionOf = (name: string) => sheetNamed(m.campaign_archive_question({ name }));
const inEmbers = questionOf('Ember Coast');
const nameSheet = sheetNamed(m.campaign_name(), m.campaign_name());
const addition = sheetNamed(m.member_add());
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const ask = () => press(m.campaign_archive());
const confirm = (question = inEmbers) =>
	fireEvent.click(question.button(m.campaign_archive_confirm()));
const bringBack = () => press(m.campaign_bring_back());
/** What changes the campaign, each of them while the screen has it. */
const CHANGES = [m.one_campaign_edit_name(), m.member_add(), m.campaign_archive()];
const changesShown = () =>
	CHANGES.filter((name) => screen.queryByRole('button', { name, hidden: true }) !== null);
/** Waits until the screen says that the campaign is archived, with nothing left that changes it. */
async function seeArchived(): Promise<void> {
	expect(await screen.findByText(m.campaign_archived())).toBeTruthy();
	await vi.waitFor(noSheet);
	expect(changesShown()).toEqual([]);
	expect(screen.queryByText(m.campaign_archive_line())).toBeNull();
}
/** What is said under the button, which is announced. */
const saidThere = () =>
	screen
		.getByText(m.campaign_archive_line())
		.parentElement?.querySelector('[aria-live="polite"]')
		?.textContent.trim();
/** Closes the open sheet as a second Back in a row does on a phone, also while something is saved. */
const closeByBack = async () => {
	screen.getByRole<HTMLDialogElement>('dialog').close();
	await vi.waitFor(noSheet);
};
const down = () => new Response(null, { status: 503 });
const sentIn = ({ campaignCorrections }: Notebook) =>
	campaignCorrections.map(({ campaign, of }) => [campaign, of]);
/** Has each change wait for `release`, before the server gets it. */
function holding() {
	const held = Promise.withResolvers<undefined>();
	const instead = async (name: string): Promise<undefined> => {
		if (!name.startsWith('GET')) await held.promise;
	};
	const release = () => {
		held.resolve(undefined);
	};
	return { instead, release };
}

describe('archiving any campaign', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('asks once more, and then shows one that the admin is not part of to read, here and in the list', async () => {
		const { asked, notebook, stepTo } = openOne('ember-coast');
		await ask();
		expect(screen.getByRole('dialog').textContent).toContain(m.campaign_archive_about());
		expect(sentIn(notebook)).toEqual([]);
		asked.length = 0;

		await confirm();

		await seeArchived();
		expect(sentIn(notebook)).toEqual([['ember-coast', { archived: true }]]);
		expect(screen.getByText('Bram')).toBeTruthy();
		await settled();
		expect(asked.filter((name) => name.includes('/ember-coast'))).toEqual([
			'PATCH /api/campaigns/ember-coast',
			'GET /api/campaigns/ember-coast/members'
		]);
		expect(asked).toContain(ALL);
		expect(asked).toContain('GET /api/campaigns');
		await stepTo({ params: {}, route: CAMPAIGNS });
		const heading = await screen.findByText(m.campaigns_archived());
		const row = screen.getByRole('link', { name: /Ember Coast/ });
		expect(heading.compareDocumentPosition(row)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
	});

	it("leaves none in use behind the screen once it was the admin's last one, and the screen stays", async () => {
		vi.stubGlobal('matchMedia', mediaQueries({ width: 840 }));
		const { stepTo } = openOne('salt-road');
		await ask();

		await confirm(questionOf('The Salt Road'));

		await seeArchived();
		await settled();
		expect(screen.getByRole('region', { name: 'The Salt Road' })).toBeTruthy();
		expect(screen.getByText(m.campaigns_archived())).toBeTruthy();
		await stepTo({ params: {}, route: PAGE });
		const none = within(await screen.findByRole('region', { name: m.none_in_use() }));
		expect(none.getByRole('link', { name: /The Salt Road/ })).toBeTruthy();
	});

	it("starts from the list, and not from a later read of the admin's own campaigns", async () => {
		const notebook = withEmber();
		let isDown = false;
		const { asked } = openOne('salt-road', notebook, (name) =>
			name === ALL && isDown ? down() : undefined
		);
		await screen.findByRole('button', { name: m.campaign_archive() });
		setArchived(notebook, true);
		setArchived(notebook, false);
		isDown = true;
		asked.length = 0;
		returnToThePage();
		await settled();
		expect(asked).toContain('GET /api/campaigns');
		await ask();
		const question = questionOf('The Salt Road');

		await confirm(question);

		await question.says(m.campaign_brought_back_again());
		await confirm(question);
		await seeArchived();
	});

	it('shows it archived also when nothing can be read after it, and it can be brought back then', async () => {
		const notebook = withEmber();
		let isDown = false;
		openOne('ember-coast', notebook, (name) => {
			if (name.startsWith('PATCH')) isDown = true;
			return isDown && name.startsWith('GET') && !name.endsWith('/me') ? down() : undefined;
		});
		await ask();

		await confirm();

		await seeArchived();
		expect(await screen.findByRole('button', { name: m.campaign_try_again() })).toBeTruthy();
		await bringBack();
		expect(await screen.findByText(m.campaign_brought_back())).toBeTruthy();
		expect(changesShown()).toEqual(CHANGES);
	});

	it('has the question go once someone else archived it, and not come back by itself', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await ask();
		notebook.othersCampaigns = [ember(true)];

		returnToThePage();

		await seeArchived();
		notebook.othersCampaigns = [ember(false)];
		returnToThePage();
		expect(await screen.findByRole('button', { name: m.campaign_archive() })).toBeTruthy();
		noSheet();
	});

	it('shows it archived when someone else did that before Archive was chosen', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await ask();
		notebook.othersCampaigns = [ember(true)];

		await confirm();

		await seeArchived();
		expect(screen.queryByText(m.campaign_brought_back())).toBeNull();
	});

	it('finds by itself that it was done when the answer was lost', async () => {
		const notebook = withEmber();
		const losing = losingFirstCorrection(notebook);
		openOne('ember-coast', notebook, (name, request) =>
			name.startsWith('PATCH') ? losing(request) : undefined
		);
		await ask();

		await confirm();

		await seeArchived();
		expect(sentIn(notebook)).toEqual([['ember-coast', { archived: true }]]);
	});

	it('says why it failed in the question, or under the button once Back closed that, until the admin goes on', async () => {
		const notebook = withEmber();
		let isDown = true;
		openOne('ember-coast', notebook, (name) =>
			name.startsWith('PATCH') && isDown ? down() : undefined
		);
		const why = m.server_error({ status: 503 });
		await ask();
		await confirm();
		await inEmbers.says(why);
		await confirm();
		await closeByBack();
		await vi.waitFor(() => {
			expect(saidThere()).toBe(why);
		});

		await press(m.member_edit({ name: 'Bram' }));
		await closeByBack();

		expect(saidThere()).toBe('');
		isDown = false;
		await ask();
		expect(screen.queryByRole('alert')).toBeNull();
		await confirm();
		await seeArchived();
		expect(sentIn(notebook)).toHaveLength(1);
	});

	it('has the list read again when the admin went to it before the answer came', async () => {
		const { instead, release } = holding();
		const { stepTo } = openOne('ember-coast', withEmber(), instead);
		await ask();
		await confirm();
		await stepTo({ params: {}, route: CAMPAIGNS });
		expect(await screen.findByRole('link', { name: /Ember Coast/ })).toBeTruthy();
		expect(screen.queryByText(m.campaigns_archived())).toBeNull();

		release();

		expect(await screen.findByText(m.campaigns_archived())).toBeTruthy();
	});

	it('keeps a name and a member that were typed, sends neither, and has them again once it is back', async () => {
		const notebook = withEmber();
		openOne('ember-coast', notebook);
		await press(m.one_campaign_edit_name());
		await fireEvent.input(nameSheet.nameField(), { target: { value: 'Ember Shore' } });
		await closeByBack();
		await press(m.member_add());
		await fireEvent.input(addition.nameField(), { target: { value: 'Noor' } });
		await closeByBack();
		await ask();
		await confirm();
		await seeArchived();

		await bringBack();

		await press(m.one_campaign_edit_name());
		expect(nameSheet.nameField().value).toBe('Ember Shore');
		await closeByBack();
		await press(m.member_add());
		expect(addition.nameField().value).toBe('Noor');
		expect(sentIn(notebook)).toEqual([
			['ember-coast', { archived: true }],
			['ember-coast', { archived: false }]
		]);
		expect(notebook.othersMembers['ember-coast']).toEqual([bram]);
	});
});

describe('while something of any campaign is saved', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has the name, the members and the button wait for the archiving when Back closed the question', async () => {
		const { instead, release } = holding();
		const { notebook } = openOne('ember-coast', withEmber(), instead);
		await ask();
		await confirm();
		expect(within(screen.getByRole('dialog')).getByText(m.sheet_saving())).toBeTruthy();
		await closeByBack();
		expect(saidThere()).toBe(m.sheet_saving());

		for (const name of [...CHANGES, m.member_edit({ name: 'Bram' })]) {
			const waiting = screen.getByRole('button', { name });
			expect(waiting.getAttribute('aria-disabled')).toBe('true');
			await fireEvent.click(waiting);
			noSheet();
		}

		release();
		await seeArchived();
		expect(sentIn(notebook)).toHaveLength(1);
	});

	/** Types another name for the Salt Road on its own setup, and has it saved there. */
	async function saveNameOnSetup({
		stepTo
	}: Pick<ReturnType<typeof openAt>, 'stepTo'>): Promise<void> {
		const onSetup = sheetNamed(m.campaign_edit_heading(), m.campaign_name());
		await stepTo({ params: { campaign: 'salt-road' }, route: SETUP });
		await press(m.campaign_edit());
		await fireEvent.input(onSetup.nameField(), { target: { value: 'The Silk Road' } });
		await fireEvent.click(onSetup.button(m.correct_save()));
		await stepTo({ params: { shown: 'salt-road' }, route: CAMPAIGNS });
	}
	async function saveNameHere(): Promise<void> {
		await press(m.one_campaign_edit_name());
		await fireEvent.input(nameSheet.nameField(), { target: { value: 'The Silk Road' } });
		await fireEvent.click(nameSheet.button(m.correct_save()));
		await closeByBack();
	}
	async function addMemberHere(): Promise<void> {
		await press(m.member_add());
		await fireEvent.input(addition.nameField(), { target: { value: 'Noor' } });
		await fireEvent.click(addition.button(m.sheet_add()));
		await closeByBack();
	}

	it.each([
		{ what: 'a name', save: saveNameHere, then: 'The Silk Road' },
		{ what: 'a name that Campaign setup saves', save: saveNameOnSetup, then: 'The Silk Road' },
		{ what: 'a member', save: addMemberHere, then: 'The Salt Road' }
	])('has the archiving wait for $what', async ({ save, then }) => {
		const { instead, release } = holding();
		const page = openOne('salt-road', withEmber(), instead);
		await save(page);
		await vi.waitFor(() => {
			expect(saidThere()).toBe(m.sheet_saving());
		});

		await ask();

		noSheet();
		release();
		await vi.waitFor(() => {
			expect(saidThere()).toBe('');
		});
		await ask();
		expect(questionOf(then).button(m.campaign_archive_confirm())).toBeTruthy();
		expect(page.notebook.campaignCorrections.some(({ of }) => 'archived' in of)).toBe(false);
	});
});
