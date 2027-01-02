// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that corrects the second session's entry in the inn's panel, for the main page's tests of
// it (page.ts has the rest).

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { expect, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { serving, type Notebook } from './campaign.ts';
import { standInForDialogs } from './dialog.ts';
import { chooseToChange, renderAt, setUp, tearDown } from './page.ts';

let takeAway: () => void;

/** A page with dialogs, during session 2. */
export function setUpCorrectingEntry(): void {
	setUp();
	takeAway = standInForDialogs();
	vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
	vi.setSystemTime(new Date('2026-12-23T20:00:00Z'));
}

/** Takes away the page and what `setUpCorrectingEntry` put in place. */
export function tearDownCorrectingEntry(): void {
	cleanup();
	takeAway();
	vi.useRealTimers();
	tearDown();
}

/** The inn, by the name of its panel. */
export const cup = { title: 'The Bitter Cup' };
/** What the second session's entry is called among what can be changed, and the sheet it opens. */
export const ofSecond = { name: m.entry_correct_session({ number: 2 }) };
/** The inn's title and the number of the second session, for the messages that name both. */
export const named = { ...cup, number: 2 };
/** The sheet, once it is there. */
export const entrySheet = () => screen.findByRole<HTMLDialogElement>('dialog', ofSecond);
/** Waits until the sheet is gone. */
export const noEntrySheet = () =>
	vi.waitFor(() => {
		expect(screen.queryByRole('dialog', ofSecond)).toBeNull();
	});
/** Opens the sheet. */
export const chooseCorrect = () => chooseToChange(ofSecond.name);
/** The heading of the second session's entry in the journal, or null while it has none. */
export const secondEntry = () =>
	within(screen.getByRole('region', { name: m.panel_journal() })).queryByRole('heading', {
		name: new RegExp(`^${m.entry_session({ number: 2 })}`)
	});
/** The field in the sheet. */
export const entryText = async () =>
	within(await entrySheet()).getByRole<HTMLTextAreaElement>('textbox', {
		name: m.correct_entry_text()
	});
/** Has the field hold this text. */
export const typeEntry = async (text: string) =>
	fireEvent.input(await entryText(), { target: { value: text } });
/** Chooses a button of the sheet. */
export const pressThere = async (name: string) =>
	fireEvent.click(within(await entrySheet()).getByRole('button', { name }));
/** What the alert in the sheet says, once it does. */
export const refused = async () =>
	(await within(await entrySheet()).findByRole('alert')).textContent.replace(/\s+/g, ' ').trim();
/** The text the server has of the inn's entry for a session. */
export const textOf = (notebook: Notebook, session = 2) =>
	notebook.journals['inn']?.find((each) => each.session_number === session)?.text;
/** Waits until the inn's panel shows a text. */
export const showsText = async (text: string) =>
	within(await screen.findByRole('article', { name: cup.title })).findByText(text);
/** The button above the journal that goes on with a correction whose entry cannot be chosen. */
export const goOnButton = { name: m.entry_correction_go_on_session({ number: 2 }) };
/** An answer that never comes. */
export const losing = () => Promise.reject(new TypeError());
/** Answers each correction with `answer`, and leaves the rest to the server. */
export const patches = (answer: () => Response | Promise<never>) => (request: Request) =>
	request.method === 'PATCH' ? answer() : undefined;

/** The page at the inn's address, of a server that holds `notebook`, except where `answer` answers. Gives the body of each correction. */
export function openJournal(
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
export async function typeDark(...[notebook, answer]: Parameters<typeof openJournal>) {
	const page = openJournal(notebook, answer);
	await chooseCorrect();
	await typeEntry('Dark by nine.');
	return page;
}

/** The sheet with both versions, over the one with the field, once it is there. */
export const entryVersions = (name: string = m.versions_entry_heading()) =>
	screen.findByRole<HTMLDialogElement>('dialog', { name });
/** Waits until the sheet with both versions is gone. */
export const noEntryVersions = () =>
	vi.waitFor(() => {
		expect(screen.queryByText(m.versions_now())).toBeNull();
	});
/** Chooses a button of the sheet with both versions. */
export const chooseText = async (button: string, name?: string) =>
	fireEvent.click(within(await entryVersions(name)).getByRole('button', { name: button }));
/** The version the notebook has, and what is typed. */
export const bothOf = (versions: HTMLElement) => [
	within(versions).getByRole('group', { name: m.versions_now() }).querySelector('.words')
		?.textContent,
	within(versions).getByRole<HTMLTextAreaElement>('textbox', { name: m.both_yours() }).value
];
