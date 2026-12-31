// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Correcting an entity's title and summary.

import { cleanup, fireEvent, screen, within } from '@testing-library/svelte';
import { flushSync, tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { correct, serving, type Notebook } from '../../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../../tests/support/dialog.ts';
import { inSaltRoad, leaveFor, navigation } from '../../../../tests/support/navigation.ts';
import {
	bothTexts,
	keptKeys,
	loadAt,
	noChoice,
	notSaved,
	renderAt,
	returnToThePage,
	setUp,
	tearDown,
	withJournal
} from '../../../../tests/support/page.ts';
import { noSuchEntity, notLoggedIn, savedBefore } from '../../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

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
		expect(keptKeys()).toHaveLength(0);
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
				shown: [`${better.title} Rebuilt.`, `${mug.title} Burned down.`],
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
					within(versions)
						.getByRole('group', { name })
						.textContent.replace(name, '')
						.replace(/\s+/g, ' ')
						.trim();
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
			expect(keptKeys()).toHaveLength(0);
		});

		it('leaves it as it is when they choose that, and sends nothing more', async () => {
			const notebook = withJournal();
			const { sent } = await refuseMug(notebook);

			await chooseVersion(m.versions_leave());

			await noSheet();
			await noVersions();
			await panel(better.title);
			expect(sent).toHaveLength(1);
			expect(keptKeys()).toHaveLength(0);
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

		it('does not open by itself on coming back to it while a text is being saved', async () => {
			const notebook = withJournal();
			await refuseMug(notebook, ({ method }) =>
				method === 'POST' ? new Promise<undefined>(() => undefined) : undefined
			);
			(await versionsOf()).close();
			await noVersions();
			(await sheet()).close();
			await noSheet();
			await typeInto(m.bar_label(), 'Dark by nine.');
			await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

			await edit();

			expect(await alert()).toBe(
				notSaved(`${m.correct_title_changed(better)} ${m.correct_choose()}`)
			);
			await noVersions();
		});

		it('takes the choice off the screen when another tab chose, with focus in the title', async () => {
			await refuseMug(withJournal());
			const key = keptKeys()[0] ?? '';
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
			await page.rerender({ params: inSaltRoad() });
			await noVersions();
			leaveFor('inn');
			await page.rerender({ params: inSaltRoad('inn') });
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

	it('says why it is not saved when the login has ended', async () => {
		await typeMug(withJournal(), corrections(notLoggedIn));

		await press(m.correct_save());

		expect(await alert()).toBe(notSaved(m.login_ended()));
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
		expect(keptKeys()).toHaveLength(0);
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
		expect(keptKeys()).toHaveLength(0);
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
		expect(navigation.goto).toHaveBeenCalledExactlyOnceWith('#/salt-road/inn');
		await press(m.sheet_retry());

		await noSheet();
		await panel(mug.title);
		// The sheet opened by itself, so nothing takes the focus back.
		expect(document.activeElement).toBe(await panel(mug.title));
	});

	it('does not open again by itself once Back closed it, and is then named on the lists', async () => {
		const page = await typeMug(withJournal());

		leaveFor();
		await page.rerender({ params: inSaltRoad() });

		await noSheet();
		expect(await screen.findByText(kept)).toBeTruthy();
		leaveFor('inn');
		await page.rerender({ params: inSaltRoad('inn') });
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
				await page.rerender({ params: inSaltRoad() });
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
		await page.rerender({ params: inSaltRoad() });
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
		await page.rerender({ params: inSaltRoad() });
		await noSheet();
		expect(screen.queryByText(kept)).toBeNull();

		answer.reject(new TypeError());

		expect(await screen.findByText(kept)).toBeTruthy();
	});

	it('is hidden from another user who logs in, and is there again for its own', async () => {
		const notebook = withJournal();
		const { user } = notebook;
		await typeMug(notebook);
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};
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
		notebook.user = {
			id: 'user-joost',
			name: 'Joost',
			subject: 'subject-j',
			preferred_username: 'joost',
			is_admin: false,
			notebook_has_admin: false
		};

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
		expect(keptKeys()).toHaveLength(1);
	});

	it('is left to read when the user is put out as they save it, without the sheet', async () => {
		const notebook = withJournal();
		await typeMug(notebook);
		notebook.campaigns = [];

		await press(m.correct_save());

		const left = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: m.correction_left_over({ title: cup.title })
		});
		expect(left.value).toContain(mug.title);
		await noSheet();
	});

	it('has what another tab typed as the page is shown again, before the campaign is read', async () => {
		let silent = false;
		await typeMug(withJournal(), () => (silent ? new Promise(() => undefined) : undefined));
		const key = keptKeys()[0] ?? '';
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

	it('names the entity as corrected in the sheet with both texts, also when nothing can be read after it', async () => {
		const notebook = withJournal();
		const [inn] = notebook.entities;
		if (!inn) throw new Error('there is no inn');
		let saved = false;
		open(notebook, ({ method, url }) => {
			if (method === 'POST') return savedBefore({ ...inn, journal: [] });
			if (method === 'PATCH') saved = true;
			else if (saved && url.endsWith('/campaigns')) return new Response(null, { status: 503 });
			return undefined;
		});
		await edit();
		await typeInto(m.correct_title(), mug.title);
		await press(m.correct_save());
		await noSheet();

		await typeInto(m.bar_label(), 'Dark by nine.');
		await fireEvent.click(screen.getByRole('button', { name: m.bar_send() }));

		expect((await bothTexts()).getByText(m.both_about_text(mug))).toBeTruthy();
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
