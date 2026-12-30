// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Where the page opens when a text in the bar was not saved.

import { fireEvent, screen } from '@testing-library/svelte';
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { logInAsJoost, serving, type Notebook } from '../../../../tests/support/campaign.ts';
import { inSaltRoad, leaveFor, navigation } from '../../../../tests/support/navigation.ts';
import {
	countingReads,
	failingAtWill,
	loadAt,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import {
	field,
	open,
	setUpWriting,
	tearDownWriting,
	type
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

describe("adding to an entity's journal on the page", { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	describe('a text that is not saved', () => {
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
				expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/inn');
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
				const notebook = withJournal();
				logInAsJoost(notebook);
				vi.stubGlobal('fetch', serving(notebook));

				loadAt();

				await screen.findByRole('link', { name: 'Find the ferryman' });
				expect(navigation.goto).not.toHaveBeenCalled();
			});

			it('nowhere for a user who was put out, who reads the text where they are', async () => {
				await typeAgain();
				vi.stubGlobal('fetch', serving({ ...withJournal(), campaigns: [] }));

				loadAt();

				await screen.findByText(m.text_left_over({ title: 'The Bitter Cup' }));
				expect(navigation.goto).not.toHaveBeenCalled();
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

			it('there also when the login ended by itself while the campaign was read', async () => {
				await typeAgain();
				const held = Promise.withResolvers<undefined>();
				answeringMembers(withJournal(), held.promise);
				loadAt();
				login.ended = true;

				held.resolve(undefined);

				expect(await screen.findByRole('article', { name: 'The Bitter Cup' })).toBeTruthy();
				expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/inn');
			});

			it('on the entity that the user goes to when the campaign could not be read at first', async () => {
				const server = failingAtWill(withJournal());
				server.down = true;
				const page = loadAt();
				await screen.findByRole('button', { name: m.campaign_try_again() });
				server.down = false;

				leaveFor('ferryman');
				await page.rerender({ params: inSaltRoad('ferryman') });

				expect(await screen.findByRole('article', { name: 'Find the ferryman' })).toBeTruthy();
			});

			it('there only as it opens, and not when the user is on the lists and returns to the page', async () => {
				await typeAgain();
				const reads = countingReads(withJournal());
				const page = loadAt();
				await field();
				navigation.goto.mockClear();
				leaveFor();
				await page.rerender({ params: inSaltRoad() });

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
	});
});
