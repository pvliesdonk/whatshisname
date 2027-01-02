// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { randomUUID } from 'node:crypto';
import { newMention, withMade } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import type { components } from '#lib/api/generated/schema.ts';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { entry } from '../tests/support/campaign.ts';
import { NOT_LOGGED_IN } from '../tests/support/problems.ts';
import {
	addressOf,
	answerCampaignCorrection,
	answerCorrection,
	answerEntryCorrection,
	answerStart,
	answerText,
	bringBack,
	chooseToChange,
	giveArchived,
	giveCampaigns,
	giveEntities,
	giveJournal,
	giveLists,
	giveLowTide,
	giveMatches,
	giveNoCampaign,
	giveSessions,
	giveUser,
	haveSession,
	latestSession,
	loseFirstAnswer,
	putOut,
	refuseAsChanged,
	refuseToKeep,
	returnToPage,
	servedCampaign,
	TESTS_USER
} from './campaign.ts';
import { allowCopying } from './clipboard.ts';
import { settled } from './floor.ts';

type Schemas = components['schemas'];

/** Opens the top bar's menu. */
async function openMenu(page: Page): Promise<void> {
	await page.getByRole('button', { name: m.menu() }).click();
}

test(
	"the notebook opens on the campaign's first list, under the campaign's name",
	{ tag: '@large' },
	async ({ page, request }) => {
		const campaign = await servedCampaign(request);

		await page.goto('/');

		await expect(page.getByRole('heading', { level: 1 })).toHaveText(campaign.name);
		await expect(page.getByRole('radio')).toHaveCount(campaign.lists.length);
		await expect(page.getByRole('radio', { name: campaign.lists[0].name })).toBeChecked();
	}
);

test(
	'a list longer than the window scrolls inside it, under the bar and the tabs',
	{ tag: '@large' },
	async ({ page, request }) => {
		const [first] = (await servedCampaign(request)).lists;
		await giveEntities(
			page,
			Array.from({ length: 30 }, (_, index) => ({
				id: `entity-${String(index)}`,
				list_id: first.id,
				title: `Entity ${String(index)}`,
				summary: 'Somebody said so.',
				parent_id: null,
				latest_session_number: null
			}))
		);
		await page.goto('/');

		const last = page.getByText('Entity 29', { exact: true });
		await last.scrollIntoViewIfNeeded();

		await expect(last).toBeInViewport();
		await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
		expect(await page.evaluate(() => window.scrollY)).toBe(0);
	}
);

test(
	'the session sheet stays open over a read that brings a later session, and Esc leads back to its button',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSessions(page, [latestSession(99)]);
		await page.goto('/');
		await page.getByRole('button', { name: m.session_name({ number: 99 }) }).click();
		await expect(page.getByRole('dialog', { name: m.session_name({ number: 99 }) })).toBeVisible();

		await giveSessions(page, [latestSession(100)]);
		await returnToPage(page);

		const sheet = page.getByRole('dialog', { name: m.session_name({ number: 100 }) });
		await expect(sheet).toBeVisible();
		expect(await sheet.evaluate((element) => element.matches(':modal'))).toBe(true);
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
		await expect(page.getByRole('button', { name: m.session_name({ number: 100 }) })).toBeFocused();
		// The name, the session and the menu fit beside each other.
		await expect(page.getByRole('button', { name: m.menu() })).toBeInViewport({ ratio: 1 });
	}
);

test(
	'the first session is started from the bar, under a sheet Esc does not close meanwhile, and focus is back on the button',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSessions(page, []);
		const answer = Promise.withResolvers<undefined>();
		const data = latestSession(1);
		await answerStart(page, async (route) => {
			await answer.promise;
			await giveSessions(page, [data]);
			await route.fulfill({ status: 201, json: { position: 'a-position', data } });
		});
		await page.goto('/');
		await page.getByRole('button', { name: m.session_start({ number: 1 }) }).click();
		const sheet = page.getByRole('dialog', { name: m.session_start_question({ number: 1 }) });
		await expect(sheet.getByRole('button', { name: m.session_start_cancel() })).toBeFocused();
		await sheet.getByRole('button', { name: m.session_start({ number: 1 }) }).click();
		await expect(sheet.getByRole('status')).toHaveText(m.sheet_saving());

		for (let time = 0; time < 4; time += 1) await page.keyboard.press('Escape');
		await expect(sheet).toBeVisible();
		answer.resolve(undefined);

		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.session_name({ number: 1 }) })).toBeFocused();
	}
);

// The one test that starts a session on the real server, after the first (haveSession). Nothing
// removes a session, and every test shares the database, this one in the other engine too: what
// depends on a session gives the page its own (giveSessions). The other engine's start can come
// between this one's read and its start, which then finds that session (200). It is never
// refused: that takes two.
test.describe('on a phone where it is a day later than in UTC', () => {
	// The same date in both engines, whatever the hour and the zone of the machine each runs on: the
	// session can be the other engine's, and the server dates none before the latest. For the same
	// reason the test looks at the date that was sent, which the session need not show.
	const NOW = '2026-12-05T11:00:00Z';
	const TODAY = '2026-12-06';
	test.use({ timezoneId: 'Pacific/Kiritimati' });

	test(
		'a session started from the sheet is in the notebook, on the date of the phone',
		{ tag: '@large' },
		async ({ page }) => {
			await page.clock.setFixedTime(NOW);
			await haveSession(page.request, (await servedCampaign(page.request)).id);
			await page.goto('/');
			await page
				.getByRole('banner')
				.getByRole('button', { name: /^Session \d+$/ })
				.click();
			const question = page.getByRole('heading', { name: /^Start session \d+\?$/ });
			const start = page.getByRole('dialog').getByRole('button', { name: /^Start session \d+$/ });
			await expect(page.getByRole('dialog')).toBeVisible();
			await start.click();
			await expect(question).toBeVisible();
			const answered = page.waitForResponse('**/api/campaigns/*/sessions/start');

			await start.click();

			const response = await answered;
			const { data } = (await response.json()) as Schemas['Answer_Session_'];
			if (response.status() === 201) await expect(page.getByRole('dialog')).toHaveCount(0);
			else await expect(page.getByText(m.session_was_there({ number: data.number }))).toBeVisible();
			expect(response.request().postDataJSON()).toMatchObject({ date: TODAY });
			expect(data.date).toBe(TODAY);
			await page.reload();
			await page
				.getByRole('banner')
				.getByRole('button', { name: /^Session \d+$/ })
				.click();
			// The latest is this one, or the one the other engine started after it.
			const latest = await page.getByRole('dialog').getByRole('heading').textContent();
			expect(Number(latest?.replace(/\D/g, ''))).toBeGreaterThanOrEqual(data.number);
			await expect(page.getByText(m.session_takes_entries())).toBeVisible();
		}
	);
});

test(
	"the page shows the server's version and who is logged in, no wider than the phone",
	{ tag: '@large' },
	async ({ page, request }) => {
		// The server's answer, through the same proxy the page uses.
		const response = await request.get('/api/version');
		expect(response.ok()).toBe(true);
		const answer = (await response.json()) as { name: string; version: string };

		await page.goto('/');
		await openMenu(page);

		await expect(page.getByRole('status')).toHaveText(m.server_version(answer));
		// The developer's fixed name the server runs with (playwright.config.ts).
		await expect(page.getByText(m.me_logged_in({ name: TESTS_USER }))).toBeVisible();
		// Nothing is wider than the phone. Measured against the emulated
		// viewport, not window.innerWidth: a phone widens its layout to fit the
		// content, and innerWidth with it.
		const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
		expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
	}
);

// The prefix proxy started by playwright.config.ts: it answers under
// /tracker/ only, the way an operator's proxy mounts the notebook (#262).
const PREFIXED_PAGE = 'http://127.0.0.1:4791/tracker/';

test(
	"the tab icon is the notebook's own, also under a path prefix",
	{ tag: '@large' },
	async ({ page, request }) => {
		for (const base of ['/', PREFIXED_PAGE]) {
			await page.goto(base);
			// The link's address as the browser resolved it against the page.
			const href = await page
				.locator('link[rel="icon"]')
				.evaluate((link: HTMLLinkElement) => link.href);
			expect(href).toBe(new URL('favicon.svg', page.url()).href);
			const icon = await request.get(href);
			expect(icon.ok()).toBe(true);
			expect(icon.headers()['content-type']).toMatch(/^image\/svg\+xml/);
		}
	}
);

test(
	'the same build works under a path prefix and asks for nothing outside it',
	{ tag: '@large' },
	async ({ page, request }) => {
		const answer = (await (await request.get('/api/version')).json()) as {
			name: string;
			version: string;
		};
		const outside: string[] = [];
		page.on('request', (sent) => {
			if (!sent.url().startsWith(PREFIXED_PAGE)) outside.push(sent.url());
		});

		await page.goto(PREFIXED_PAGE.slice(0, -1));

		// The campaign's address is under the prefix too.
		await expect(page).toHaveURL(new RegExp(`^${PREFIXED_PAGE}#/[^/]+$`));
		await openMenu(page);
		await expect(page.getByRole('status')).toHaveText(m.server_version(answer));
		await expect(page.getByText(m.me_logged_in({ name: TESTS_USER }))).toBeVisible();
		expect(outside).toEqual([PREFIXED_PAGE.slice(0, -1)]);
	}
);

test(
	'a page whose login has ended says so and offers to log in again',
	{ tag: '@large' },
	async ({ page }) => {
		// The server's answer to a call without a live login, which the fixed
		// name of the browser tests cannot produce on its own.
		await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));

		await page.goto('/');

		const notice = page.getByRole('alert');
		await expect(notice).toContainText(m.login_ended());
		await expect(notice.getByRole('link', { name: m.login_again() })).toBeVisible();
		await expect(page.getByText(m.me_unknown())).toHaveCount(0);
	}
);

test(
	'a page that cannot reach the server says so, and not that the login ended',
	{ tag: '@large' },
	async ({ page }) => {
		await page.route('**/api/**', (route) => route.abort('connectionrefused'));

		await page.goto('/');
		await openMenu(page);

		await expect(page.getByRole('status')).toHaveText(m.server_unreachable());
		const alert = page.getByRole('alert');
		await expect(alert).toContainText(m.campaign_not_read());
		await expect(alert).not.toContainText(m.login_ended());
	}
);

/** Gives the campaign's first list one entity, with these entries in its journal, and answers with that list. */
async function giveOldMill(page: Page, journal: ReturnType<typeof entry>[] = []) {
	const [first] = (await servedCampaign(page.request)).lists;
	const mill = {
		id: 'old-mill',
		list_id: first.id,
		title: 'The Old Mill',
		summary: 'Empty since the flood.',
		parent_id: null,
		latest_session_number: null
	};
	await giveEntities(page, [mill]);
	await giveJournal(page, mill, journal);
	return first;
}

for (const width of [412, 1280])
	test(
		`an entry keeps its lines and paragraphs and widens nothing, also at 200 % text, at ${String(width)} px`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			await giveOldMill(page, [
				entry(1, 'One line.\nThe next.\n\nA paragraph of its own.', ['Zoë']),
				entry(2, 'x'.repeat(300), ['y'.repeat(200), null]),
				{
					...entry(3, 'Near @[e:long].'),
					mentioned_entities: [{ id: 'long', title: 'z'.repeat(300) }]
				}
			]);
			await page.goto('/#/old-mill');
			const panel = page.getByRole('article', { name: 'The Old Mill' });
			const lines = panel.getByText('One line.');
			await expect(lines).toBeVisible();
			await expect(panel.getByText('A paragraph of its own.')).toHaveCount(1);

			for (const size of ['100%', '200%']) {
				await page.evaluate((text) => {
					document.documentElement.style.fontSize = text;
				}, size);
				// Two lines of body large, 1.5rem each.
				const rem = size === '200%' ? 32 : 16;
				await expect.poll(async () => (await lines.boundingBox())?.height).toBe(2 * 1.5 * rem);
				expect(await panel.evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
				// Against the emulated viewport: a phone widens its layout to fit the content.
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					width
				);
			}
		}
	);

test(
	'an entry another user wrote shows when the user returns, with the journal scrolled where it was',
	{ tag: '@large' },
	async ({ page }) => {
		const journal = Array.from({ length: 20 }, (_, at) =>
			entry(at + 1, `The wheel turned ${String(at + 1)} times.`)
		);
		await giveOldMill(page, journal);
		await page.goto('/#/old-mill');
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel.getByText('The wheel turned 20 times.')).toBeVisible();
		await panel.evaluate((each) => {
			each.scrollTop = 300;
		});

		await giveOldMill(page, [...journal, entry(21, 'The wheel stopped.')]);
		await returnToPage(page);

		await expect(panel.getByText('The wheel stopped.')).toBeVisible();
		expect(await panel.evaluate((each) => each.scrollTop)).toBe(300);
	}
);

test(
	'beside the list a long journal scrolls by the keyboard, which reaches it before its bar',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await giveOldMill(
			page,
			Array.from({ length: 20 }, (_, at) => entry(at + 1, 'The wheel turned.'))
		);
		await page.goto('/#/old-mill');
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel.getByRole('heading', { level: 3 })).toHaveCount(20);
		// Given focus as it opened, it shows no ring; reached with Tab, it does.
		await expect(panel).toBeFocused();
		await expect(panel).toHaveCSS('outline-style', 'none');
		await page.getByRole('button', { name: m.add_entity() }).focus();

		await page.keyboard.press('Tab');
		await expect(panel).toBeFocused();
		await expect(panel).toHaveCSS('outline-style', 'solid');
		await page.keyboard.press('End');

		await expect.poll(() => panel.evaluate((each) => each.scrollTop)).toBeGreaterThan(0);
	}
);

/** A journal longer than any window here, of the Old Mill, whose last entry is in session 20. */
const LONG_JOURNAL = Array.from({ length: 20 }, (_, at) =>
	entry(at + 1, `The wheel turned ${String(at + 1)} times.`, ['Zoë'])
);

const mill = (page: Page) => page.getByRole('article', { name: 'The Old Mill' });
const barField = (page: Page) => mill(page).getByRole('textbox', { name: m.bar_label() });

test(
	'what is written in a panel is at once in sight at the end of its journal, above the bar, and the field keeps focus',
	{ tag: '@large' },
	async ({ page }) => {
		// What a keyboard left of the page on the owner's phone (#548).
		await page.setViewportSize({ width: 411, height: 334 });
		const list = await giveOldMill(page, LONG_JOURNAL);
		const session = latestSession(20);
		await giveSessions(page, [session]);
		await answerText(page, async (route) => {
			const { text } = route.request().postDataJSON() as Schemas['TextToAdd'];
			const journal = [
				...LONG_JOURNAL.slice(0, -1),
				entry(20, `The wheel turned 20 times.\n\n${text}`, ['Zoë', TESTS_USER])
			];
			await giveOldMill(page, journal);
			await route.fulfill({
				json: {
					position: 'a-position',
					data: {
						id: 'old-mill',
						list_id: list.id,
						title: 'The Old Mill',
						summary: '',
						parent_id: null,
						latest_session_number: 20,
						journal
					},
					session,
					session_started: false
				}
			});
		});
		await page.goto('/#/old-mill');
		await expect(mill(page).getByText('The wheel turned 20 times.')).toBeAttached();
		const field = barField(page);
		await field.click();
		// Enter breaks the line, as on a phone; the button sends.
		await page.keyboard.type('It stopped.');
		await page.keyboard.press('Enter');
		await page.keyboard.type('Nobody touched it.');

		await mill(page).getByRole('button', { name: m.bar_send() }).click();

		const written = mill(page).getByText(/It stopped\.\s+Nobody touched it\./);
		await expect(written).toBeInViewport({ ratio: 1 });
		await expect(field).toHaveValue('');
		await expect(field).toBeFocused();
		await expect(mill(page).getByRole('status')).toHaveText(m.bar_added({ number: 20 }));
		const [text, bar] = [
			await written.boundingBox(),
			await mill(page).locator('.bar').boundingBox()
		];
		if (!text || !bar) throw new Error('the text or the bar has no box');
		expect(text.y + text.height).toBeLessThanOrEqual(bar.y);
	}
);

/** The windows the bar has to do in: above a keyboard, the narrowest phone, a phone on its side, and beside the list. */
const WINDOWS = [
	{ width: 411, height: 334 },
	{ width: 320, height: 640 },
	{ width: 800, height: 360 },
	{ width: 1280, height: 800 }
];
/** Has the save of a text fail, in a browser that does not keep it either. */
async function giveNeitherSavedNorKept(page: Page): Promise<void> {
	await refuseToKeep(page);
	await giveSessions(page, [latestSession(20)]);
	await answerText(page, (route) => route.abort('connectionrefused'));
}

/** What can stand above the bar's field: nothing, the question, why a text is not saved, or also that it is not kept. */
const ABOVE_FIELD: Record<string, (page: Page) => Promise<void>> = {
	'with a long text': async (page) => {
		await giveSessions(page, [latestSession(20)]);
	},
	'that asks': async (page) => {
		await giveSessions(page, [{ ...latestSession(20), asks_from: '2026-12-06T00:00:00.000Z' }]);
	},
	'that says why a text is not saved': async (page) => {
		await giveSessions(page, [latestSession(20)]);
		await answerText(page, (route) => route.abort('connectionrefused'));
	},
	'that says why a text is not saved, nor kept': giveNeitherSavedNorKept,
	'that says why a text is not saved, nor kept, in a wide font': giveNeitherSavedNorKept
};

for (const [what, give] of Object.entries(ABOVE_FIELD))
	test(
		`the bar ${what} leaves some of a long journal in sight, and at 200 % text still shows all of itself`,
		{ tag: '@large' },
		async ({ page }) => {
			await giveOldMill(page, LONG_JOURNAL);
			await give(page);
			await page.goto('/#/old-mill');
			// Wider than in any font of reference/phone-typefaces.md, on average: room to spare (#580).
			if (what.includes('wide font'))
				await page.evaluate(() => {
					document.documentElement.style.wordSpacing = '0.4em';
				});
			const field = barField(page);
			await field.fill(Array.from({ length: 9 }, (_, at) => `Line ${String(at)}`).join('\n'));
			const send = mill(page).locator('.bar > button');
			if (what.includes('not saved')) {
				await send.click();
				await expect(mill(page).getByRole('alert')).toBeVisible();
			}
			/** The boxes of the panel, its bar and the bar's parts from top to bottom, but for the button beside the field. */
			const boxes = () =>
				field.evaluate((element) => {
					const bar = element.closest('.bar');
					const panel = bar?.closest('article');
					if (!bar || !panel) throw new Error('the field is in no bar in a panel');
					const box = (each: Element) => {
						const { top, bottom } = each.getBoundingClientRect();
						return { top: Math.round(top), bottom: Math.round(bottom) };
					};
					return {
						panel: box(panel),
						bar: box(bar),
						parts: [
							...bar.querySelectorAll('.question button, [role=alert], .not-kept p, textarea')
						].map(box),
						hidden: bar.scrollHeight - bar.clientHeight
					};
				});

			const at = ({ width, height }: { width: number; height: number }) =>
				`${String(width)} × ${String(height)}`;
			for (const size of WINDOWS) {
				await page.setViewportSize(size);
				await expect
					.poll(async () => {
						const { panel, bar, hidden } = await boxes();
						return { atFoot: bar.bottom === panel.bottom, hidden, left: bar.top - panel.top >= 64 };
					}, at(size))
					.toEqual({ atFoot: true, hidden: 0, left: true });
			}

			await page.evaluate(() => {
				document.documentElement.style.fontSize = '200%';
			});
			// It may have to scroll by itself now, inside the panel, and nothing in it lies over the next.
			for (const size of WINDOWS) {
				await page.setViewportSize(size);
				await expect
					.poll(
						async () => {
							const { panel, bar, parts } = await boxes();
							const text = parts.at(-1);
							return {
								inside: bar.top >= panel.top && bar.bottom <= panel.bottom,
								apart: parts.slice(0, -1).every(({ bottom }) => text && bottom <= text.top)
							};
						},
						`${at(size)} at 200 %`
					)
					.toEqual({ inside: true, apart: true });
				await send.scrollIntoViewIfNeeded();
				// But for the hair the pane's rounded corner takes.
				await expect(send, `${at(size)} at 200 %`).toBeInViewport({ ratio: 0.99 });
			}
		}
	);

// What a browser keeps over a real reload. When an answer holds: src/lib/session-choice.test.ts.
test(
	'a reload does not ask again which session a new entry is for',
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		await giveSessions(page, [{ ...latestSession(20), asks_from: '2026-12-06T00:00:00.000Z' }]);
		await page.goto('/#/old-mill');
		await mill(page)
			.getByRole('button', { name: m.session_add({ number: 20 }) })
			.click();

		await page.reload();

		await expect(barField(page)).toHaveAttribute('placeholder', m.bar_placeholder({ number: 20 }));
	}
);

/** Adds an entity to the campaign on the real server, with a title of its own, as it stays in the database every test shares. */
async function haveEntity(page: Page): Promise<{ id: string; title: string }> {
	const { id: campaign, lists } = await servedCampaign(page.request);
	const title = `The Old Mill ${randomUUID()}`;
	const added = await page.request.post(`/api/campaigns/${campaign}/entities`, {
		headers: { 'X-Requested-With': 'whatshisname' },
		data: { request_id: randomUUID(), list_id: lists[0].id, title, summary: '' }
	});
	return { id: ((await added.json()) as Schemas['Answer_EntityWithJournal_']).data.id, title };
}

/** Empties the one entry in an entity's journal on the real server, as any user can. */
async function removeOnlyEntry(page: Page, entity: string): Promise<void> {
	const campaign = `/api/campaigns/${(await servedCampaign(page.request)).id}`;
	const read = await page.request.get(`${campaign}/entities/${entity}`);
	const { position, data } = (await read.json()) as Schemas['Answer_EntityWithJournal_'];
	expect(data.journal).toHaveLength(1);
	const removed = await page.request.patch(`${campaign}/entries/${data.journal[0]?.id ?? ''}`, {
		headers: { 'X-Requested-With': 'whatshisname' },
		data: { based_on: position, text: '' }
	});
	expect(removed.status()).toBe(200);
}

// The two tests here that send a text, the one of an entity's first entry and the one of a
// text written on a match write in a journal on the real server, in an entity of their own and
// in the session there is: they start none, which could have another test's start refused.
test(
	"a text written in an entity's panel is in the notebook, in the session the bar names",
	{ tag: '@large' },
	async ({ page }) => {
		await haveSession(page.request, (await servedCampaign(page.request)).id);
		const { id, title } = await haveEntity(page);
		await page.goto(`/#/${id}`);
		const panel = page.getByRole('article', { name: title });

		await panel.getByRole('textbox', { name: m.bar_label() }).fill('Empty.\nSince the flood.');
		await panel.getByRole('button', { name: m.bar_send() }).click();

		// Which session is the other tests' and the other engine's to say too.
		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await expect(panel.getByRole('heading', { level: 3 })).toHaveText(
			new RegExp(`^Session \\d+ · ${TESTS_USER}$`, 'i')
		);
		await page.reload();
		await expect(panel.getByText(/Empty\.\s+Since the flood\./)).toBeVisible();
	}
);

// What a browser keeps over a real reload, and that the server knows the request again.
// What is kept, for whom, and what is made of it: src/lib/kept-texts.test.ts.
test(
	'a text whose answer was lost is still in its field after a reload, and sending it again adds it once',
	{ tag: '@large' },
	async ({ page }) => {
		await haveSession(page.request, (await servedCampaign(page.request)).id);
		const { id, title } = await haveEntity(page);
		// The text arrives, and the connection is gone before the answer.
		await answerText(page, async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
		});
		await page.goto(`/#/${id}`);
		const panel = page.getByRole('article', { name: title });
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		await field.fill('Empty.');
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('alert')).toContainText(m.text_kept());
		await page.unrouteAll();

		await page.reload();
		await expect(field).toHaveValue('Empty.');
		await expect(field).toBeFocused();
		await panel.getByRole('button', { name: m.sheet_retry() }).click();

		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await expect(field).toHaveValue('');
		await page.reload();
		await expect(panel.getByText('Empty.', { exact: true })).toHaveCount(1);
		await expect(field).toHaveValue('');
	}
);

// On the real server, in one go. src/routes/[[campaign]]/[[entity]]/page-new-mention.svelte.test.ts checks each step by itself.
test(
	'a name typed after an @ becomes an entity in the list tapped, once, though the page was loaded again and the first answer lost, and its mention opens it',
	{ tag: '@large' },
	async ({ page }) => {
		const { id: campaign, lists } = await servedCampaign(page.request);
		await haveSession(page.request, campaign);
		const { id, title } = await haveEntity(page);
		await page.goto(`/#/${id}`);
		const panel = page.getByRole('article', { name: title });
		const name = `Dam ${randomUUID()}`;
		const [, list] = lists;
		if (!list) throw new Error('the campaign has one list');
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		await field.pressSequentially(`At @${name}`);
		await page
			.getByRole('option', { name: m.mention_create_in({ title: name, list: list.name }) })
			.tap();
		await expect(field).toHaveValue(`At @${name} `);

		await page.reload();
		await expect(field).toHaveValue(`At @${name} `);
		let sent = 0;
		await answerText(page, async (route) => {
			sent += 1;
			if (sent > 1) return route.fallback();
			await route.fetch();
			return route.abort('connectionreset');
		});
		await panel.getByRole('button', { name: m.bar_send() }).tap();
		await panel.getByRole('button', { name: m.sheet_retry() }).tap();

		await panel.getByRole('link', { name }).tap();
		await expect(page.getByRole('article', { name })).toBeVisible();
		const read = await page.request.get(`/api/campaigns/${campaign}/entities`);
		const { data } = (await read.json()) as Schemas['Answer_list_Entity__'];
		const made = data.filter(({ title }) => title === name);
		expect(made).toMatchObject([{ list_id: list.id }]);
		expect(sent).toBe(2);
	}
);

// On the real server: its own refusal has to say that the entry was removed. What is made of
// it: src/lib/journal.test.ts and src/lib/kept-texts.test.ts.
test(
	'a text whose answer was lost and whose entry was removed since is said to be, and added again only when it is sent',
	{ tag: '@large' },
	async ({ page }) => {
		await haveSession(page.request, (await servedCampaign(page.request)).id);
		const { id, title } = await haveEntity(page);
		await answerText(page, async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
		});
		await page.goto(`/#/${id}`);
		const panel = page.getByRole('article', { name: title });
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		await field.fill('Empty.');
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('alert')).toContainText(m.text_kept());
		await page.unrouteAll();
		await removeOnlyEntry(page, id);
		await panel.getByRole('button', { name: m.sheet_retry() }).click();
		await expect(panel.getByRole('alert')).toContainText(m.not_saved_text_removed());

		await page.reload();

		await expect(field).toHaveValue('Empty.');
		await expect(panel.getByRole('alert')).toContainText(m.not_saved_text_removed());
		await expect(panel.getByText(m.panel_no_entries())).toBeVisible();
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await expect(panel.getByText('Empty.', { exact: true })).toHaveCount(1);
		await expect(field).toHaveValue('');
	}
);

// On the real server: its own refusal has to tell which words arrived. What is made of it:
// src/lib/journal.test.ts.
test(
	'a text changed after its answer was lost is shown beside the words that arrived, and added after them',
	{ tag: '@large' },
	async ({ page }) => {
		await haveSession(page.request, (await servedCampaign(page.request)).id);
		const { id, title } = await haveEntity(page);
		await answerText(page, async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
		});
		await page.goto(`/#/${id}`);
		const panel = page.getByRole('article', { name: title });
		const field = panel.getByRole('textbox', { name: m.bar_label() });
		await field.fill('Empty.\nNobody in sight. ');
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('alert')).toBeVisible();
		await page.unrouteAll();
		await field.fill('Since the flood.');

		await panel.getByRole('button', { name: m.bar_send() }).click();

		const choice = page.getByRole('dialog', { name: m.both_heading() });
		const saved = choice.getByRole('group', { name: m.both_in_journal() });
		await expect(saved).toContainText(/Empty\.\s+Nobody in sight\./);
		await choice.getByRole('button', { name: m.both_add_text() }).click();
		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await page.reload();
		await expect(panel.getByText('Since the flood.')).toHaveCount(1);
		await expect(panel.getByText('Nobody in sight.')).toHaveCount(1);
	}
);

test(
	'a text typed in a tab that was closed is in its field in the next one',
	{ tag: '@large' },
	async ({ page, context }) => {
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		await barField(page).fill('Empty.');
		await page.close();

		const next = await context.newPage();
		await giveOldMill(next);
		await next.goto('/#/old-mill');

		await expect(barField(next)).toHaveValue('Empty.');
	}
);

/** Has the page note, from its load on, whether a row of the lists was ever in sight, however briefly. */
async function watchForRows(page: Page): Promise<() => Promise<boolean>> {
	await page.addInitScript(() => {
		new MutationObserver(() => {
			const row = document.querySelector('main a[href^="#/"]');
			// An open panel covers them on a phone, and hides them.
			if (row && getComputedStyle(row).visibility === 'visible')
				document.documentElement.dataset['rowsSeen'] = '';
		}).observe(document, { childList: true, subtree: true });
	});
	return () => page.evaluate(() => 'rowsSeen' in document.documentElement.dataset);
}

// Where it opens in each case, and where not: src/routes/[[campaign]]/[[entity]]/page-opening.svelte.test.ts.
test(
	'the notebook opens on the text typed last, never on the lists first, and Back leads to them',
	{ tag: '@large' },
	async ({ page, context }) => {
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		const text = Array.from({ length: 12 }, (_, line) => `Line ${String(line)}`).join('\n');
		await barField(page).fill(text);
		await page.close();

		const next = await context.newPage();
		await giveOldMill(next);
		const rowsSeen = await watchForRows(next);
		await next.goto('/');

		const field = barField(next);
		await expect(field).toBeFocused();
		await expect(field).toHaveValue(text);
		expect(new URL(next.url()).hash).toBe(await addressOf(next, 'old-mill'));
		await expect(mill(next)).toBeInViewport();
		// The end of the text is in sight, where typing goes on.
		expect(
			await field.evaluate(
				(element: HTMLTextAreaElement) =>
					element.scrollHeight - element.clientHeight - element.scrollTop
			)
		).toBeLessThanOrEqual(1);
		await next.keyboard.type(' too');
		await expect(field).toHaveValue(`${text} too`);
		expect(await rowsSeen()).toBe(false);

		await next.goBack();

		await expect(mill(next)).toHaveCount(0);
		await expect(next.getByText(m.text_not_saved({ title: 'The Old Mill' }))).toBeVisible();
	}
);

test(
	'logging in again leads back to the panel it was on, and from the lists to the text typed last',
	{ tag: '@large' },
	async ({ page }) => {
		const list = await giveOldMill(page);
		const ferry = {
			id: 'ferry',
			list_id: list.id,
			title: 'The Ferry',
			summary: '',
			parent_id: null,
			latest_session_number: null
		};
		await giveEntities(page, [{ ...ferry, id: 'old-mill', title: 'The Old Mill' }, ferry]);
		await giveJournal(page, ferry, []);
		await page.goto('/#/old-mill');
		await barField(page).fill('Empty.');
		await mill(page)
			.getByRole('button', { name: m.panel_back({ list: list.name }) })
			.click();
		await page.getByRole('link', { name: 'The Ferry' }).click();
		const panel = page.getByRole('article', { name: 'The Ferry' });
		await expect(panel).toBeVisible();
		const again = page.getByRole('link', { name: m.login_again() });
		const logInAgain = async () => {
			await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));
			await returnToPage(page);
			await expect(again).toBeVisible();
			await page.unroute('**/api/me');
			await again.click();
			await expect(again).toHaveCount(0);
		};

		await logInAgain();

		await expect(panel).toBeFocused();
		expect(new URL(page.url()).hash).toBe(await addressOf(page, 'ferry'));

		await panel.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
		await expect(page.getByText(m.text_not_saved({ title: 'The Old Mill' }))).toBeVisible();
		await logInAgain();

		await expect(barField(page)).toBeFocused();
		await expect(barField(page)).toHaveValue('Empty.');
		// Its Back leads to the lists too, and leaves the notebook open.
		await mill(page)
			.getByRole('button', { name: m.panel_back({ list: list.name }) })
			.click();
		await expect(mill(page)).toHaveCount(0);
		await expect(page.getByRole('link', { name: /^The Old Mill/ })).toBeFocused();
	}
);

test(
	'a new tab opens the sheet over the panel it was opened beside, which has the focus once it closes, and Back leads to the lists',
	{ tag: '@large' },
	async ({ page, context }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		const sheet = (of: Page) => of.getByRole('dialog', { name: m.sheet_heading() });
		const title = (of: Page) => sheet(of).getByRole('textbox', { name: m.sheet_title() });
		await page.getByRole('button', { name: m.add_entity() }).click();
		await title(page).fill('The Ferry');
		await page.close();

		const next = await context.newPage();
		await next.setViewportSize({ width: 1280, height: 800 });
		await giveOldMill(next);
		await next.goto('/');

		await expect(title(next)).toHaveValue('The Ferry');
		await expect(title(next)).toBeFocused();
		await expect(mill(next)).toBeVisible();
		await next.keyboard.press('Escape');
		await expect(sheet(next)).toHaveCount(0);
		await expect(mill(next)).toBeFocused();

		await next.goBack();

		await expect(mill(next)).toHaveCount(0);
		await expect(next.getByText(m.entity_not_saved({ title: 'The Ferry' }))).toBeVisible();
	}
);

// What each address opens: src/routes/[[campaign]]/[[entity]]/page-address.svelte.test.ts.
test(
	"the front page's address gives way to the campaign's without a step in the history, and Back and Forward follow the addresses",
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		await page.goto('/#/');
		const row = page.getByRole('link', { name: /^The Old Mill/ });
		await expect(row).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`${await addressOf(page)}$`));
		// A new tab's own entry, and the page's, which it still is.
		expect(await page.evaluate(() => history.length)).toBe(2);

		await row.click();
		await expect(mill(page)).toBeFocused();
		await page.goBack();
		await expect(mill(page)).toHaveCount(0);
		await expect(row).toBeFocused();
		expect(new URL(page.url()).hash).toBe(await addressOf(page));
		await page.goForward();
		await expect(mill(page)).toBeVisible();
		await page.goBack();
		await expect(mill(page)).toHaveCount(0);
		await page.goBack();

		await expect(page).toHaveURL('about:blank');
	}
);

test(
	'an address of the old form opens its entity and becomes the one that names the campaign, in its place in the history',
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		await page.goto('/#/old-mill');

		await expect(mill(page)).toBeFocused();

		expect(new URL(page.url()).hash).toBe(await addressOf(page, 'old-mill'));
		expect(await page.evaluate(() => history.length)).toBe(2);
	}
);

test(
	"another campaign's address opens it, on a reload too, and Back and Forward go between the two, each with its own text",
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		const { address, title } = await giveLowTide(page);
		await page.goto(`/${await addressOf(page, 'old-mill')}`);
		await barField(page).fill('Empty.');
		const lighthouse = page.getByRole('article', { name: title });

		// The choice in the top bar leads to a campaign's lists, and this link to an entity's panel.
		await page.evaluate((to) => {
			const link = Object.assign(document.createElement('a'), { href: to, textContent: 'There' });
			document.querySelector('.window')?.append(link);
		}, address);
		await page.getByRole('link', { name: 'There' }).click();

		await expect(lighthouse).toBeFocused();
		await expect(mill(page)).toHaveCount(0);
		await expect(lighthouse.getByRole('textbox')).toHaveValue('');
		await page.goBack();
		await expect(mill(page)).toBeVisible();
		await expect(barField(page)).toHaveValue('Empty.');
		await page.goForward();
		await expect(lighthouse).toBeVisible();
		await page.reload();
		await expect(lighthouse).toBeVisible();
		expect(new URL(page.url()).hash).toBe(address);
	}
);

test(
	"the campaign's name opens the choice, with focus on the open one, which gives way to the one that is chosen",
	{ tag: '@large' },
	async ({ page }) => {
		const { name } = await servedCampaign(page.request);
		await giveLowTide(page);
		await page.goto(`/${await addressOf(page)}`);
		const button = page.getByRole('button', { name: m.campaign_choose({ name }) });
		const sheet = page.getByRole('dialog', { name: m.campaigns_heading() });
		const open = sheet.getByRole('link', { name: m.campaigns_open_now() });

		await button.focus();
		await page.keyboard.press('Enter');
		await expect(open).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(sheet).toHaveCount(0);
		await expect(button).toBeFocused();
		await button.click();
		await sheet.getByRole('button', { name: m.campaigns_close() }).click();
		await expect(sheet).toHaveCount(0);
		await expect(button).toBeFocused();
		await button.click();
		await sheet.getByRole('link', { name: 'Low Tide' }).click();

		await expect(page.getByRole('heading', { level: 1, name: 'Low Tide' })).toBeVisible();
		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
		expect(new URL(page.url()).hash).toBe('#/low-tide');
	}
);

test(
	'the open choice keeps the focus when the campaign that had it leaves, and gives it to the page as it goes',
	{ tag: '@large' },
	async ({ page }) => {
		const { name } = await servedCampaign(page.request);
		const other = { archived: false, first_session_number: 1, next_session_number: 1 };
		const fog = { ...other, id: 'fog', name: 'Fog' };
		await giveCampaigns(page, [{ ...other, id: 'low-tide', name: 'Low Tide' }, fog]);
		await page.goto(`/${await addressOf(page)}`);
		await page.getByRole('button', { name: m.campaign_choose({ name }) }).click();
		const sheet = page.getByRole('dialog', { name: m.campaigns_heading() });
		await sheet.getByRole('link', { name: 'Low Tide' }).focus();
		await giveCampaigns(page, [fog]);

		await returnToPage(page);

		await expect(sheet.getByRole('link', { name: 'Low Tide' })).toHaveCount(0);
		await expect(sheet.getByRole('link', { name: m.campaigns_open_now() })).toBeFocused();
		await giveCampaigns(page, []);
		await returnToPage(page);
		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
	}
);

// How Back and the browser's history go together is screens.spec.ts's.
test(
	"a row opens its entity's panel at an address of its own, which a reload keeps, and Back leads to the lists",
	{ tag: '@large' },
	async ({ page }) => {
		const list = await giveOldMill(page);
		// Only the load of the layout above the page asks for the version. Who is logged in (/api/me) is asked with each
		// read of the campaign too, and opening an entity is one.
		let asked = 0;
		page.on('request', (request) => {
			if (request.url().endsWith('/api/version')) asked += 1;
		});
		await page.goto('/');

		await page.getByRole('link', { name: /^The Old Mill/ }).click();

		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel).toBeFocused();
		expect(new URL(page.url()).hash).toBe(await addressOf(page, 'old-mill'));
		await expect(page).toHaveTitle('The Old Mill · Whatshisname');
		// Nothing was loaded afresh: that load did not ask again. That the page itself stayed is
		// screens.spec.ts's, by its list and how far that was scrolled.
		expect(asked).toBe(1);

		await page.reload();
		await expect(panel).toBeVisible();
		await expect(page).toHaveTitle('The Old Mill · Whatshisname');

		await panel.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
		await expect(panel).toBeHidden();
		expect(new URL(page.url()).hash).toBe(await addressOf(page));
		await expect(page).toHaveTitle('Whatshisname');
		await expect(page.getByRole('link', { name: /^The Old Mill/ })).toBeFocused();
	}
);

test(
	'a login that ends while a panel is open is said above it, and logging in again leads back to the panel',
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel).toBeVisible();
		await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));
		await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
		const again = page.getByRole('link', { name: m.login_again() });
		await expect(again).toBeVisible();
		// The panel gives way to the notice, and still ends at the window's foot.
		const notice = await page.getByRole('alert').boundingBox();
		const below = await panel.boundingBox();
		if (!notice || !below) throw new Error('the notice or the panel has no box');
		expect(below.y).toBeCloseTo(notice.y + notice.height, 0);
		expect(below.y + below.height).toBeCloseTo(page.viewportSize()?.height ?? 0, 0);
		await page.unroute('**/api/me');

		// A click a panel over the link would catch; the page then loads afresh at the front page.
		await again.click();

		await expect(page).toHaveURL(new RegExp(`${await addressOf(page, 'old-mill')}$`));
		await expect(panel).toBeVisible();
		await expect(again).toHaveCount(0);
		// Forgotten once used; SvelteKit keeps entries of its own beside it.
		expect(
			await page.evaluate(() => sessionStorage.getItem('whatshisname.place-before-login'))
		).toBeNull();
	}
);

test(
	'an address of three parts says that it names nothing, asks the server nothing, and leads back to the campaign by keyboard',
	{ tag: '@large' },
	async ({ page }) => {
		const { id } = await servedCampaign(page.request);
		const asked: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (pathname.startsWith('/api/')) asked.push(pathname);
		});
		await page.goto(`/#/${id}/old-mill/more`);
		await expect(page.getByText(m.address_not_there())).toBeVisible();
		expect(asked).toEqual([]);

		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: m.open_notebook() })).toBeFocused();
		await page.keyboard.press('Enter');

		await expect(page).toHaveURL(new RegExp(`${await addressOf(page)}$`));
		await expect(page.getByRole('radio').first()).toBeVisible();
	}
);

test(
	'an address of three parts says when the login has ended, and logging in again leads to the campaign',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto('/#/a/b/c');
		await expect(page.getByText(m.address_not_there())).toBeVisible();
		await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));
		await returnToPage(page);
		const again = page.getByRole('link', { name: m.login_again() });
		await expect(again).toBeVisible();
		await page.unroute('**/api/me');
		const failed: string[] = [];
		page.on('pageerror', ({ message }) => failed.push(message));

		await again.click();

		await expect(page).toHaveURL(new RegExp(`${await addressOf(page)}$`));
		await expect(page.getByRole('radio').first()).toBeVisible();
		expect(failed).toEqual([]);
	}
);

test(
	'a page whose login ends while it is open says so when shown again, and names nobody',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto('/');
		await openMenu(page);
		const name = page.getByText(m.me_logged_in({ name: TESTS_USER }));
		await expect(name).toBeVisible();
		// The login ends: from now on the server says nobody is logged in.
		await page.route('**/api/me', (route) => route.fulfill(NOT_LOGGED_IN));

		// What the browser fires when the page is shown again; headless
		// Chromium keeps the page visible, so the event is sent by hand.
		await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

		await expect(page.getByRole('alert')).toContainText(m.login_ended());
		await expect(name).toHaveCount(0);
	}
);

test(
	'under the developer’s fixed name the server takes the page’s logout past the forged-request defence and says it has none',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto('/');
		await openMenu(page);

		await page.getByRole('button', { name: m.log_out() }).click();

		// A 404 from the logout route, not the defence's 403: the page's header came through.
		await expect(page.getByRole('alert')).toHaveText(m.log_out_not_possible());
		await openMenu(page);
		await expect(page.getByText(m.me_logged_in({ name: TESTS_USER }))).toBeVisible();
	}
);

test(
	'someone who logs out is told so, offered to log in again, and named nowhere',
	{ tag: '@large' },
	async ({ page }) => {
		// What the notebook's own login answers; the browser tests run the developer's fixed name.
		await page.route('**/api/logout', (route) => route.fulfill({ status: 204 }));
		await page.goto('/');
		await openMenu(page);

		await page.getByRole('button', { name: m.log_out() }).click();

		await expect(page.getByRole('alert')).toContainText(m.logged_out());
		await expect(page.getByRole('link', { name: m.login_again() })).toBeVisible();
		await expect(page.getByText(m.me_logged_in({ name: TESTS_USER }))).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.log_out() })).toHaveCount(0);
	}
);

test(
	'reading the campaign again leaves the user where they were: the list, its scroll and the focused row',
	{ tag: '@large' },
	async ({ page, request }) => {
		const [, second] = (await servedCampaign(request)).lists;
		if (!second) throw new Error('the campaign has one list');
		const entities = Array.from({ length: 30 }, (_, index) => ({
			id: `entity-${String(index)}`,
			list_id: second.id,
			title: `Entity ${String(index)}`,
			summary: '',
			parent_id: null,
			latest_session_number: null
		}));
		await giveEntities(page, entities);
		await page.goto('/');
		await page.locator('label').filter({ hasText: second.name }).click();
		// Once the list has arrived. Focused while the lists still moved, the row stayed out of view
		// in some of WebKit's runs.
		const list = page.locator('section:not([inert])');
		await expect(list).toContainText('Entity 20');
		await expect.poll(async () => (await list.boundingBox())?.x).toBe(0);
		const row = page.getByRole('link', { name: 'Entity 20', exact: true });
		await row.focus();
		await expect(row).toBeInViewport();
		const scrolled = await list.evaluate((element) => element.scrollTop);
		expect(scrolled).toBeGreaterThan(0);

		// Someone changed an entity further down, now first, and the focused one's neighbours moved.
		const [last, ...others] = entities.toReversed();
		if (!last) throw new Error('there is no last entity');
		await giveEntities(page, [{ ...last, title: 'The last, renamed' }, ...others]);
		await returnToPage(page);

		await expect(page.getByRole('link', { name: 'The last, renamed' })).toBeAttached();
		await expect(row).toBeFocused();
		await expect(page.getByRole('radio', { name: second.name })).toBeChecked();
		expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
	}
);

test(
	'when the list in view is gone after a read, the first list is in view under its tab',
	{ tag: '@large' },
	async ({ page, request }) => {
		const { lists } = await servedCampaign(request);
		const [first, second, third] = lists;
		if (!second || !third) throw new Error('the campaign has fewer than three lists');
		await giveEntities(page, []);
		await page.goto('/');
		const inView = page.locator('section:not([inert])');
		const place = async () => (await inView.boundingBox())?.x;
		await page.locator('label').filter({ hasText: third.name }).click();
		await expect(inView).toContainText(m.list_empty({ list: third.name }));
		await expect.poll(place).toBe(0);

		// One before it goes: the chosen list stays in view.
		await giveLists(
			page,
			lists.filter((list) => list !== second)
		);
		await returnToPage(page);
		await expect(page.getByRole('radio')).toHaveCount(lists.length - 1);
		await expect(page.getByRole('radio', { name: third.name })).toBeChecked();
		await expect(inView).toContainText(m.list_empty({ list: third.name }));
		await expect.poll(place).toBe(0);

		// It goes itself.
		await giveLists(
			page,
			lists.filter((list) => list !== second && list !== third)
		);
		await returnToPage(page);
		await expect(page.getByRole('radio')).toHaveCount(lists.length - 2);
		await expect(page.getByRole('radio', { name: first.name })).toBeChecked();
		await expect(inView).toContainText(m.list_empty({ list: first.name }));
		await expect.poll(place).toBe(0);
	}
);

test(
	'the campaign is read as the notebook opens and when an entity is opened, not on going back',
	{ tag: '@large' },
	async ({ page }) => {
		const list = await giveOldMill(page);
		let reads = 0;
		page.on('request', (request) => {
			if (new URL(request.url()).pathname.endsWith('/api/campaigns')) reads += 1;
		});
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await page.goto('/#/old-mill');
		await expect(panel).toBeVisible();
		expect(reads).toBe(1);

		await page.getByRole('button', { name: m.panel_back({ list: list.name }) }).click();
		await expect(panel).toHaveCount(0);
		expect(reads).toBe(1);

		await page.getByRole('link', { name: /The Old Mill/ }).click();
		await expect(panel).toBeVisible();
		await expect.poll(() => reads).toBe(2);

		await page.goBack();
		await expect(panel).toHaveCount(0);
		await page.waitForLoadState('networkidle');
		expect(reads).toBe(2);
	}
);

test(
	'what may be missing is said above an open panel, where Try again can be reached',
	{ tag: '@large' },
	async ({ page }) => {
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel).toBeVisible();
		await page.route('**/api/campaigns', (route) => route.abort('connectionrefused'));
		await returnToPage(page);
		await expect(page.getByText(m.campaign_behind())).toBeVisible();
		await page.unroute('**/api/campaigns');

		// A click a panel over the button would catch.
		await page.getByRole('button', { name: m.campaign_try_again() }).click();

		await expect(page.getByText(m.campaign_behind())).toHaveCount(0);
		await expect(panel).toBeFocused();
	}
);

/** Opens the front page's sheet and types a title in it. */
async function typeEntity(page: Page, title: string) {
	await page.goto('/');
	await page.getByRole('button', { name: m.add_entity() }).click();
	const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
	await sheet.getByRole('textbox', { name: m.sheet_title() }).fill(title);
	return sheet;
}

test(
	'an entity added from the sheet is in the notebook, and focus is back on ＋',
	{ tag: '@large' },
	async ({ page }) => {
		// A title of its own: the entity stays in the database every test shares.
		const title = `The Old Mill ${randomUUID()}`;
		const [first] = (await servedCampaign(page.request)).lists;
		const sheet = await typeEntity(page, title);

		await sheet.getByRole('button', { name: m.sheet_add() }).click();

		await expect(page.getByText(m.entity_added({ title, list: first.name }))).toBeVisible();
		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
		await expect(page.getByRole('link', { name: title })).toBeAttached();
		await page.reload();
		await expect(page.getByRole('link', { name: title })).toBeAttached();
	}
);

// On the real server, in the session there is (see the text written in a panel).
test(
	'a first entry written in the sheet is in the journal of the entity added with it, in the session the page names',
	{ tag: '@large' },
	async ({ page }) => {
		await haveSession(page.request, (await servedCampaign(page.request)).id);
		// A title of its own: the entity stays in the database every test shares.
		const title = `The Old Mill ${randomUUID()}`;
		const sheet = await typeEntity(page, title);
		await sheet
			.getByRole('textbox', { name: m.sheet_first_entry() })
			.fill('Empty.\nSince the flood.');

		await sheet.getByRole('button', { name: m.sheet_add() }).click();

		const said = page.getByText(/Its first entry is in Session \d+/);
		await expect(said).toContainText(title);
		const session = /in Session (\d+)/.exec((await said.textContent()) ?? '')?.[1] ?? 'none';
		await page.getByRole('link', { name: title }).click();
		const panel = page.getByRole('article', { name: title });
		await expect(panel.getByRole('heading', { level: 3 })).toHaveText(
			new RegExp(`^Session ${session} · ${TESTS_USER}$`, 'i')
		);
		await page.reload();
		await expect(panel.getByText(/Empty\.\s+Since the flood\./)).toBeVisible();
	}
);

// As for a text in a panel's field, above. On the real server, in the session there is (see the
// text written in a panel). What is kept, for whom, and what is made of it:
// src/lib/kept-sheets.test.ts.
test(
	'an entity whose answer was lost is in the sheet that a reload opens, and saving it again adds it once',
	{ tag: '@large' },
	async ({ page }) => {
		const { id, lists } = await servedCampaign(page.request);
		await haveSession(page.request, id);
		// It arrives, and the connection is gone before the answer.
		await page.route('**/api/campaigns/*/entities', async (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			await route.fetch();
			return route.abort('connectionreset');
		});
		// A title of its own: the entity stays in the database every test shares.
		const title = `The Old Mill ${randomUUID()}`;
		const sheet = await typeEntity(page, title);
		const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
		await field.fill('Empty.');
		await sheet.getByRole('button', { name: m.sheet_add(), exact: true }).click();
		await expect(sheet.getByRole('alert')).toContainText(m.text_kept());
		await page.unrouteAll();

		await page.reload();
		await expect(sheet.getByRole('textbox', { name: m.sheet_title() })).toHaveValue(title);
		await expect(field).toHaveValue('Empty.');
		await sheet.getByRole('button', { name: m.sheet_retry() }).click();

		await expect(page.getByText(m.entity_added({ title, list: lists[0].name }))).toBeVisible();
		await page.reload();
		await expect(page.getByRole('link', { name: title })).toHaveCount(1);
		await expect(page.getByText(m.entity_not_saved({ title }))).toHaveCount(0);
	}
);

// As for a changed text, above, on the real server.
test(
	'an entity changed after its answer was lost is shown beside what was added, and thrown away on request',
	{ tag: '@large' },
	async ({ page }) => {
		const { id, lists } = await servedCampaign(page.request);
		await haveSession(page.request, id);
		await page.route('**/api/campaigns/*/entities', async (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			await route.fetch();
			return route.abort('connectionreset');
		});
		const title = `The Old Mill ${randomUUID()}`;
		const sheet = await typeEntity(page, title);
		await sheet.getByRole('textbox', { name: m.sheet_first_entry() }).fill('Empty.');
		await sheet.getByRole('button', { name: m.sheet_add(), exact: true }).click();
		await expect(sheet.getByRole('alert')).toBeVisible();
		await page.unrouteAll();
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill(`${title}, burnt`);

		await sheet.getByRole('button', { name: m.sheet_retry() }).click();

		const choice = page.getByRole('dialog', { name: m.both_heading() });
		const saved = choice.getByRole('group', { name: m.both_in_notebook() });
		for (const part of [title, lists[0].name, 'Empty.']) await expect(saved).toContainText(part);
		await choice.getByRole('button', { name: m.both_leave() }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('link', { name: title })).toHaveCount(1);
	}
);

// On the real server, in the session there is (see the text written in a panel): its own
// matching, of an entity added after the page read the campaign.
test(
	'a text written on a match in the sheet is in the journal of that entity, and adds no entity',
	{ tag: '@large' },
	async ({ page }) => {
		const { id, lists } = await servedCampaign(page.request);
		await haveSession(page.request, id);
		await page.goto('/');
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeVisible();
		// A title of its own: the entity stays in the database every test shares.
		const code = randomUUID();
		const title = `The Hooded Stranger ${code}`;
		const added = await page.request.post(`/api/campaigns/${id}/entities`, {
			headers: { 'X-Requested-With': 'whatshisname' },
			data: { request_id: randomUUID(), list_id: lists[0].id, title, summary: '' }
		});
		expect(added.status()).toBe(201);
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill(`stranger ${code}`);
		await sheet.getByRole('button', { name: title }).click();
		const writing = page.getByRole('dialog', { name: m.sheet_heading_write_on({ title }) });
		const field = writing.getByRole('textbox', { name: m.bar_label() });
		await expect(field).toBeFocused();
		await expect(field).toHaveAccessibleDescription(m.sheet_heading_write_on({ title }));
		await page.keyboard.type('Empty.');
		const still = writing.getByRole('button', { name: /^Add to session \d+$/ });
		const add = writing.getByRole('button', { name: m.sheet_add(), exact: true });
		await expect(still.or(page.getByText(/^Goes into/))).toBeVisible();
		if (await still.isVisible()) await still.click();

		await add.click();

		// Whichever session it is in; the title has digits too.
		const said = m.text_added({ title, number: 0 }).replace(/0\.$/, '');
		await expect(page.getByText(said)).toBeVisible();
		await expect(writing).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
		const row = page.getByRole('link', { name: title });
		await expect(row).toHaveCount(1);
		await row.click();
		await expect(page.getByRole('article', { name: title }).getByText('Empty.')).toBeVisible();
		const matching = (await (
			await page.request.get(`/api/campaigns/${id}/title_matches?typed=${code}`)
		).json()) as { data: unknown[] };
		expect(matching.data).toHaveLength(1);
	}
);

/** Gives the Old Mill, which mentions itself and the ferry, and the ferry, in the second list, which mentions the mill. */
async function giveMentions(page: Page) {
	const [first, second] = (await servedCampaign(page.request)).lists;
	if (!second) throw new Error('the campaign has one list');
	const about = { summary: '', parent_id: null, latest_session_number: 1 };
	const mill = { ...about, id: 'old-mill', list_id: first.id, title: 'The Old Mill' };
	const ferry = { ...about, id: 'ferry', list_id: second.id, title: 'The ferry' };
	await giveEntities(page, [mill, ferry]);
	const mentioned_entities = [mill, ferry];
	await giveJournal(page, mill, [
		{
			...entry(1, 'From @[e:old-mill] to @[e:ferry].\nBack from @[e:ferry]  at *noon*.'),
			mentioned_entities
		}
	]);
	await giveJournal(page, ferry, [
		{ ...entry(1, 'It leaves from @[e:old-mill].'), mentioned_entities }
	]);
	return { mill, ferry, first, second };
}

const ferryPanel = (page: Page) => page.getByRole('article', { name: 'The ferry' });

for (const width of [412, 1280])
	test(
		`a mention opens the panel of its entity, in another list, and the browser's Back the one before, at ${String(width)} px`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			const { second } = await giveMentions(page);
			await page.goto('/');
			await page.getByRole('link', { name: /^The Old Mill/ }).click();
			await expect(mill(page).locator('.entry p')).toHaveText(
				'From The Old Mill to The ferry.\nBack from The ferry  at *noon*.',
				{ useInnerText: false }
			);

			await mill(page).getByRole('link', { name: 'The ferry' }).last().click();

			await expect(ferryPanel(page)).toBeFocused();
			expect(new URL(page.url()).hash).toBe(await addressOf(page, 'ferry'));
			await expect(page).toHaveTitle('The ferry · Whatshisname');
			await expect(ferryPanel(page).getByText(second.name, { exact: true })).toBeVisible();
			// Each list slides into view under the panel, or beside it. The next step waits
			// until it stands still, as someone does who looks at the panel.
			const row = page.locator('a[data-entity="ferry"]');
			await expect(row).toBeInViewport({ ratio: 1 });
			await page.goBack();
			await expect(mill(page)).toBeFocused();
			await expect(page.locator('a[data-entity="old-mill"]')).toBeInViewport({ ratio: 1 });
			await page.goForward();
			await expect(ferryPanel(page)).toBeFocused();
			await expect(row).toBeInViewport({ ratio: 1 });

			if (width < 840)
				await ferryPanel(page)
					.getByRole('button', { name: m.panel_back({ list: second.name }) })
					.click();
			else await expect(row).toHaveAttribute('aria-current', 'page');
			await expect(page.getByRole('radio', { name: second.name })).toBeChecked();
			await expect(row).toBeInViewport({ ratio: 1 });
			if (width < 840) await expect(row).toBeFocused();
		}
	);

test(
	'a mention of the entity whose panel is open gives the panel focus, and Back still leads to the lists as they were',
	{ tag: '@large' },
	async ({ page }) => {
		const { first } = await giveMentions(page);
		await page.goto('/');
		await page.getByRole('link', { name: /^The Old Mill/ }).click();
		const mention = mill(page).getByRole('link', { name: 'The Old Mill' });
		await expect(mill(page)).toBeFocused();
		const entries = await page.evaluate(() => history.length);

		await mention.focus();
		await page.keyboard.press('Enter');

		await expect(mill(page)).toBeFocused();
		await expect(mention).toBeVisible();
		await mill(page)
			.getByRole('button', { name: m.panel_back({ list: first.name }) })
			.click();
		await expect(page.getByRole('link', { name: /^The Old Mill/ })).toBeFocused();
		// The history has the lists once, with the panel after them.
		expect(await page.evaluate(() => history.length)).toBe(entries);
		await page.goForward();
		await expect(mill(page)).toBeVisible();
	}
);

test(
	'a mention of an entity added since the notebook was read opens its panel',
	{ tag: '@large' },
	async ({ page }) => {
		const { mill: old } = await giveMentions(page);
		// The list of the entities as it was, in front of the one given.
		await page.route(
			'**/api/campaigns/*/entities',
			(route) => route.fulfill({ json: { position: 'an-earlier-position', data: [old] } }),
			{ times: 2 }
		);
		await page.goto('/');
		await page.getByRole('link', { name: /^The Old Mill/ }).click();
		await expect(page.locator('a[data-entity="ferry"]')).toHaveCount(0);

		await mill(page).getByRole('link', { name: 'The ferry' }).first().click();

		await expect(ferryPanel(page)).toBeFocused();
	}
);

test(
	'a mention shows as a link, and its focus, also in forced colours',
	{ tag: '@large' },
	async ({ page }) => {
		await giveMentions(page);
		await page.emulateMedia({ forcedColors: 'active' });
		await page.goto('/#/old-mill');
		const mention = mill(page).getByRole('link', { name: 'The ferry' }).first();

		await expect(mention).toHaveCSS('text-decoration-line', 'underline');
		await mill(page).getByRole('link', { name: 'The Old Mill' }).focus();
		await page.keyboard.press('Tab');
		await expect(mention).toBeFocused();
		await expect(mention).toHaveCSS('outline-style', 'solid');
	}
);

test(
	'the row of the entity whose panel is open beside the list gives the panel focus',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await giveOldMill(page);
		await page.goto('/#/old-mill');
		const panel = page.getByRole('article', { name: 'The Old Mill' });
		await expect(panel).toBeVisible();

		await page.getByRole('link', { name: /The Old Mill/ }).click();

		await expect(panel).toBeFocused();
	}
);

for (const { width, height } of WINDOWS)
	test(
		`the sheet turned into writing on an entity keeps the text in sight above Add, asking and not saved too, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			await giveSessions(page, [latestSession(20)]);
			const [list] = (await servedCampaign(page.request)).lists;
			const title = 'Kraghenvorsteldunnemarkerwaldenstein, the ferryman nobody has seen';
			await giveMatches(page, [
				{
					id: 'ferryman',
					list_id: list.id,
					title,
					summary: '',
					parent_id: null,
					latest_session_number: 12
				}
			]);
			await answerText(page, (route) => route.abort('connectionrefused'));
			await typeEntity(page, 'the ferryman');
			await page.getByRole('dialog').getByRole('button', { name: title }).click();
			const sheet = page.getByRole('dialog', { name: m.sheet_heading_write_on({ title }) });
			const field = sheet.getByRole('textbox', { name: m.bar_label() });
			const add = sheet.getByRole('button', { name: m.sheet_add(), exact: true });
			const allClear = async (...controls: Locator[]) =>
				(await Promise.all(controls.map((each) => isClear(each, height)))).every(Boolean);
			const tooWide = () => sheet.evaluate((each) => each.scrollWidth - each.clientWidth);
			await expect.poll(() => allClear(field, add)).toBe(true);
			expect(await tooWide()).toBe(0);
			await page.keyboard.type('Seen at the Old Mill again.');

			await giveSessions(page, [{ ...latestSession(20), asks_from: '2026-12-06T00:00:00.000Z' }]);
			await returnToPage(page);
			const still = sheet.getByRole('button', { name: m.session_add({ number: 20 }) });
			await expect.poll(() => allClear(field, still, add)).toBe(true);
			await still.click();
			await expect(field).toBeFocused();

			await add.click();
			const alert = sheet.getByRole('alert');
			await expect
				.poll(() => allClear(alert, sheet.getByRole('button', { name: m.sheet_retry() })))
				.toBe(true);
			expect(await tooWide()).toBe(0);
		}
	);

/** As many as the server gives at most. */
const TWENTY = Array.from({ length: 20 }, (_, at) => `The hooded stranger ${String(at)}`);

test(
	'with twenty matches, the title and Add are on screen above an on-screen keyboard, and each match can be reached',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright, and nothing
		// else there makes the visual viewport smaller than the window.
		test.skip(browserName !== 'chromium', "asks Chromium's DevTools protocol");
		await giveTwentyMatches(page);
		const sheet = await typeEntity(page, 'The hooded str');
		await expect(sheet.getByRole('listitem')).toHaveCount(TWENTY.length);

		// Page scale 2 halves the visual viewport, as a phone's keyboard does
		// (docs/design/reference/on-screen-keyboard.md).
		const devtools = await page.context().newCDPSession(page);
		await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
		await page.waitForFunction(() => window.visualViewport?.scale === 2);

		const onScreen = (locator: Locator) =>
			locator.evaluate((element) => {
				const seen = window.visualViewport;
				if (!seen) throw new Error('no visual viewport');
				const { top, bottom } = element.getBoundingClientRect();
				return top >= seen.offsetTop && bottom <= seen.offsetTop + seen.height + 0.5;
			});
		const title = sheet.getByRole('textbox', { name: m.sheet_title() });
		const add = sheet.getByRole('button', { name: m.sheet_add() });
		await expect.poll(() => onScreen(title)).toBe(true);
		await expect.poll(() => onScreen(add)).toBe(true);

		const last = sheet.getByRole('button', { name: 'The hooded stranger 19' });
		await last.focus();
		await expect.poll(() => onScreen(last)).toBe(true);
		// Not under Add, which stays where it is.
		const [row, button] = [await last.boundingBox(), await add.boundingBox()];
		if (!row || !button) throw new Error('the last match or Add has no box');
		expect(row.y + row.height).toBeLessThanOrEqual(button.y);
		expect(await onScreen(add)).toBe(true);
	}
);

/** Answers which titles match with twenty entities in the campaign's first list. */
async function giveTwentyMatches(page: Page): Promise<void> {
	const [list] = (await servedCampaign(page.request)).lists;
	await giveMatches(
		page,
		TWENTY.map((title) => ({
			id: title,
			list_id: list.id,
			title,
			summary: '',
			parent_id: null,
			latest_session_number: 123
		}))
	);
}

/**
 * How an on-screen keyboard leaves a height of the page on screen: it shrinks the
 * page itself, as Chrome for Android is asked to, or only the visual viewport, which
 * a stand-in has to say, since no browser here has such a keyboard
 * (docs/design/reference/on-screen-keyboard.md).
 */
const KEYBOARD_SHRINKS = {
	'the page': (page: Page, height: number) => page.setViewportSize({ width: 411, height }),
	'only the visual viewport': (page: Page, height: number) =>
		page.evaluate((left) => {
			const seen = window.visualViewport;
			if (!seen) throw new Error('no visual viewport');
			Object.defineProperty(seen, 'height', { configurable: true, value: left });
			seen.dispatchEvent(new Event('resize'));
		}, height)
};

/** Where a control stands on the screen. */
async function boxOf(control: Locator) {
	const box = await control.boundingBox();
	if (!box) throw new Error('the control has no box');
	return box;
}

/** Whether a control is whole on screen, `height` high, with nothing over its edges, as the buttons' ground could be. */
function isClear(control: Locator, height: number): Promise<boolean> {
	return control.evaluate((element, below) => {
		const { top, bottom, left, right } = element.getBoundingClientRect();
		const drawn = element.matches('input, textarea, select') ? element.parentElement : element;
		return (
			top >= 0 &&
			bottom <= below &&
			[top + 1, bottom - 1].every((y) =>
				drawn?.contains(document.elementFromPoint((left + right) / 2, y))
			)
		);
	}, height);
}

for (const [what, leaveOnScreen] of Object.entries(KEYBOARD_SHRINKS)) {
	test(
		`above a keyboard that shrinks ${what} the sheet fills what is left, with its fields and buttons in sight, also with matches`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width: 411, height: 800 });
			await giveTwentyMatches(page);
			const sheet = await typeEntity(page, '');
			const title = sheet.getByRole('textbox', { name: m.sheet_title() });
			const inSight = [
				title,
				sheet.getByRole('combobox', { name: m.sheet_list() }),
				sheet.getByRole('button', { name: m.sheet_cancel() }),
				sheet.getByRole('button', { name: m.sheet_add() })
			];
			const allInSight = async (height: number) =>
				(await Promise.all(inSight.map((control) => isClear(control, height)))).every(Boolean);

			// 334 is what the owner's phone has left (#548), and 272 what its browser said it had.
			for (const height of [272, 334]) {
				await leaveOnScreen(page, height);
				await expect.poll(() => sheet.boundingBox()).toMatchObject({ y: 0, height });
				await expect.poll(() => allInSight(height)).toBe(true);
			}

			await title.fill('The hooded str');
			await expect(sheet.getByRole('listitem')).toHaveCount(TWENTY.length);
			await expect.poll(() => allInSight(334)).toBe(true);
			// Of the matches one whole row at least.
			const matches = await sheet.getByRole('list').boundingBox();
			const first = await sheet.getByRole('listitem').first().boundingBox();
			expect(matches?.height).toBeGreaterThanOrEqual(first?.height ?? Infinity);
		}
	);
}

for (const { width, height } of WINDOWS)
	test(
		`the first entry being written stays in sight above Add as matches, the question and a failure come in, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			await giveSessions(page, [latestSession(20)]);
			await giveTwentyMatches(page);
			const typed = Promise.withResolvers<undefined>();
			await page.route('**/api/campaigns/*/title_matches?*', async (route) => {
				await typed.promise;
				await route.fallback();
			});
			await page.route('**/api/campaigns/*/entities', (route) =>
				route.request().method() === 'POST' ? route.abort('connectionrefused') : route.fallback()
			);
			const sheet = await typeEntity(page, 'The hooded str');
			const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
			const add = sheet.getByRole('button', { name: m.sheet_add(), exact: true });
			const allClear = async (...controls: Locator[]) =>
				(await Promise.all(controls.map((each) => isClear(each, height)))).every(Boolean);
			await field.click();
			await page.keyboard.type('Waiting at the Old Mill again.');

			typed.resolve(undefined);
			await expect(sheet.getByRole('listitem')).toHaveCount(TWENTY.length);
			await expect.poll(() => allClear(field, add)).toBe(true);

			await giveSessions(page, [{ ...latestSession(20), asks_from: '2026-12-06T00:00:00.000Z' }]);
			await returnToPage(page);
			const still = sheet.getByRole('button', { name: m.session_add({ number: 20 }) });
			const next = sheet.getByRole('button', { name: m.session_start({ number: 21 }) });
			await expect(still).toBeVisible();
			await expect.poll(() => allClear(field, still, next, add)).toBe(true);
			await expect(field).toBeFocused();

			await still.click();
			await expect(field).toBeFocused();
			await expect.poll(() => allClear(field, add)).toBe(true);

			await add.click();
			const alert = sheet.getByRole('alert');
			await expect(alert).toBeVisible();
			await expect
				.poll(() => allClear(alert, sheet.getByRole('button', { name: m.sheet_retry() })))
				.toBe(true);
		}
	);

for (const { width, height } of WINDOWS)
	test(
		`the field being written stays in sight above Add as the sheet says that the browser keeps nothing, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			await refuseToKeep(page);
			await giveSessions(page, [latestSession(20)]);
			await giveMatches(page, []);
			const sheet = await typeEntity(page, '');
			const title = sheet.getByRole('textbox', { name: m.sheet_title() });
			const add = sheet.getByRole('button', { name: m.sheet_add(), exact: true });
			const clear = async (...controls: Locator[]) =>
				(await Promise.all(controls.map((each) => isClear(each, height)))).every(Boolean);

			await title.click();
			await page.keyboard.type('The Ferry');
			const warning = sheet.getByText(m.text_not_kept());
			await expect.poll(() => clear(warning, title, add)).toBe(true);

			await sheet.getByRole('textbox', { name: m.sheet_first_entry() }).click();
			await page.keyboard.type('Moored at the far bank.');
			await expect
				.poll(() => clear(sheet.getByRole('textbox', { name: m.sheet_first_entry() }), add))
				.toBe(true);
		}
	);

test(
	'at 200 % text the sheet with a first entry is no wider than the phone, with Add on screen, also above a keyboard',
	{ tag: '@large' },
	async ({ page }) => {
		await giveSessions(page, [latestSession(20)]);
		await giveTwentyMatches(page);
		// On a narrower one the top bar behind the sheet widens the page at this text size.
		await page.setViewportSize({ width: 360, height: 640 });
		const sheet = await typeEntity(page, 'The hooded str');
		await page.evaluate(() => {
			document.documentElement.style.fontSize = '200%';
		});
		const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
		await field.click();
		await page.keyboard.type('Waiting at the Old Mill again.');

		for (const size of [
			{ width: 360, height: 640 },
			{ width: 411, height: 334 }
		]) {
			await page.setViewportSize(size);
			await expect
				.poll(() => sheet.evaluate((each) => each.scrollWidth - each.clientWidth))
				.toBe(0);
			await expect
				.poll(() =>
					isClear(sheet.getByRole('button', { name: m.sheet_add(), exact: true }), size.height)
				)
				.toBe(true);
			await expect(field).toBeInViewport();
		}
	}
);

test(
	'a long first entry above a keyboard keeps the line being written in sight, at its end and in its middle',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 334 });
		await giveSessions(page, [latestSession(20)]);
		await giveMatches(page, []);
		const sheet = await typeEntity(page, 'The Ferry');
		const field = sheet.getByRole('textbox', { name: m.sheet_first_entry() });
		await field.click();
		for (let line = 0; line < 20; line += 1) {
			await page.keyboard.type(`Line ${String(line)}`);
			await page.keyboard.press('Enter');
		}
		await page.keyboard.type('The end');

		const foot = async () => {
			const [box, add] = [
				await field.boundingBox(),
				await sheet.getByRole('button', { name: m.sheet_add(), exact: true }).boundingBox()
			];
			if (!box || !add) throw new Error('the field or Add has no box');
			return box.y + box.height <= add.y;
		};
		await expect.poll(foot).toBe(true);

		// Ten lines up, where the caret stays as the field grows by a line.
		for (let line = 0; line < 10; line += 1) await page.keyboard.press('ArrowUp');
		const scrolled = () => sheet.evaluate((each) => each.scrollTop);
		await page.keyboard.type('x');
		const before = await scrolled();
		await page.keyboard.type('yz');
		expect(Math.abs((await scrolled()) - before)).toBeLessThanOrEqual(24);
	}
);

test(
	'without a keyboard the sheet leaves the page behind it in sight, and shows three matches and a half',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 800 });
		await giveTwentyMatches(page);
		const sheet = await typeEntity(page, 'The hooded str');
		await expect(sheet.getByRole('listitem')).toHaveCount(TWENTY.length);

		await expect.poll(async () => (await sheet.getByRole('list').boundingBox())?.height).toBe(208);
		// At the window's bottom once it has risen, below at least the margin of 4.5rem.
		const edges = async () => {
			const { y, height } = (await sheet.boundingBox()) ?? { y: 0, height: 0 };
			return { bottom: y + height, belowMargin: y >= 72 };
		};
		await expect.poll(edges).toEqual({ bottom: 800, belowMargin: true });
	}
);

test(
	'on the narrowest phone the latest session stays whole beside a long title and a long list name, also with text twice as large',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		const [list] = (await servedCampaign(page.request)).lists;
		const long = {
			id: 'long',
			list_id: list.id,
			title: 'Kraghenvorsteldunnemarkerwaldenstein, the ferryman nobody has seen since the storm',
			summary: 'Somebody said so.',
			parent_id: null,
			latest_session_number: 123
		};
		const short = { ...long, id: 'short', title: 'Ann' };
		await giveLists(page, [{ ...list, name: 'Everyone and everything we met on the Salt Road' }]);
		await giveEntities(page, [long, short]);
		await giveMatches(page, [long, short]);
		const words = m.row_latest_session({ number: 123 });
		/** The rows whose session is cut, broken over two lines, or beyond the row's or the window's edge. */
		const broken = (rows: Locator) =>
			rows.evaluateAll(
				(elements, { session, screen }) =>
					elements.flatMap((row) => {
						const range = document.createRange();
						const text = [...row.querySelectorAll('span')]
							.flatMap((part) => [...part.childNodes])
							.find((node) => node instanceof Text && node.data.includes(session));
						if (!text) return [`${row.textContent}: no session`];
						range.selectNodeContents(text);
						const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
						const { left, right } = range.getBoundingClientRect();
						const inside =
							left >= 0 && right <= Math.min(row.getBoundingClientRect().right, screen);
						return lines.size === 1 && inside && row.scrollWidth <= row.clientWidth
							? []
							: [`${row.textContent}: ${String(lines.size)} lines, inside ${String(inside)}`];
					}),
				{ session: words, screen: 320 }
			);

		const sheet = await typeEntity(page, 'a');
		const rows = page.locator('section ul').locator('a');
		const matches = sheet.getByRole('list').getByRole('button');
		await expect(matches).toHaveCount(2);
		await expect(rows).toHaveCount(2);
		for (const size of ['100%', '200%']) {
			await page.evaluate((to) => {
				document.documentElement.style.fontSize = to;
			}, size);
			expect(await broken(rows), `the list at ${size}`).toEqual([]);
			expect(await broken(matches), `the sheet at ${size}`).toEqual([]);
		}
	}
);

/** A row's ground, and whether it has the bar of one just added beside an open panel. */
async function drawn(row: Locator): Promise<{ ground: string; bar: boolean }> {
	return row.evaluate((element) => {
		const { backgroundColor, boxShadow } = getComputedStyle(element);
		return { ground: backgroundColor, bar: boxShadow !== 'none' };
	});
}

test(
	'an entity added to a list out of view is seen at the top of it, highlighted, beside an open panel too',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 500 });
		const [first, second] = (await servedCampaign(page.request)).lists;
		if (!second) throw new Error('the campaign has one list');
		const entity = (id: string, list_id: string) => ({
			id,
			list_id,
			title: id,
			summary: '',
			parent_id: null,
			latest_session_number: null
		});
		const before = [
			entity('Opened', second.id),
			...Array.from({ length: 30 }, (_, at) => entity(`Place ${String(at)}`, second.id))
		];
		await giveEntities(page, before);
		await page.goto('/#/Opened');
		await expect(page.getByRole('article', { name: 'Opened' })).toBeVisible();
		const opened = await drawn(page.getByRole('link', { name: 'Opened' }));
		const plain = await drawn(page.getByRole('link', { name: 'Place 0' }));
		expect(opened).not.toEqual(plain);
		// Far down in the second list, with the first one in view.
		await page.getByRole('link', { name: 'Place 29' }).scrollIntoViewIfNeeded();
		await page.locator('label').filter({ hasText: first.name }).click();
		await expect(page.getByText(m.list_empty({ list: first.name }))).toBeInViewport();
		await page.getByRole('button', { name: m.add_entity() }).click();
		const sheet = page.getByRole('dialog', { name: m.sheet_heading() });
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('Added');
		await sheet.getByRole('combobox', { name: m.sheet_list() }).selectOption(second.id);
		const added = entity('Added', second.id);
		await giveEntities(page, [added, ...before]);
		await page.route('**/api/campaigns/*/entities', (route) =>
			route.request().method() === 'POST'
				? route.fulfill({
						status: 201,
						json: {
							position: 'a-position',
							data: { ...added, journal: [] },
							session: null,
							session_started: false
						}
					})
				: route.fallback()
		);

		await sheet.getByRole('button', { name: m.sheet_add() }).click();

		// First, since it is highlighted for a time only.
		const row = page.getByRole('link', { name: 'Added' });
		expect(await drawn(row)).toEqual({ ground: opened.ground, bar: true });
		await expect(page.getByRole('radio', { name: second.name })).toBeChecked();
		await expect(row).toBeInViewport();
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
		await expect.poll(() => drawn(row)).toEqual(plain);
	}
);

// Whether both fit, and where a browser puts focus as one dialog closes over what is behind it.
for (const [width, height] of [
	[360, 640],
	[411, 334]
] as const)
	test(
		`both texts and the choice stand in a window of ${String(width)} by ${String(height)}, and focus goes back to the field`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			const list = await giveOldMill(page);
			await giveSessions(page, [latestSession(3)]);
			await answerText(page, loseFirstAnswer({ id: 'old-mill', list_id: list.id }));
			const long = 'Nobody has ground anything here since the flood. '.repeat(12);
			await page.goto('/#/old-mill');
			const field = page.getByRole('textbox', { name: m.bar_label() });
			await field.fill(long);
			await page.getByRole('button', { name: m.bar_send() }).click();
			await expect(page.getByRole('article').getByRole('alert')).toBeVisible();
			await field.fill(`${long}So they say.`);
			await page.getByRole('button', { name: m.bar_send() }).click();

			const sheet = page.getByRole('dialog', { name: m.both_heading() });
			await expect(sheet.getByText(m.both_about_text({ title: 'The Old Mill' }))).toBeFocused();
			// Neither choice is out of sight, whatever scrolls above them.
			const [add, leave] = [m.both_add_text(), m.both_leave()].map((name) =>
				sheet.getByRole('button', { name })
			);
			if (!add || !leave) throw new Error('there are two choices');
			await expect(add).toBeInViewport({ ratio: 1 });
			await expect(leave).toBeInViewport({ ratio: 1 });
			expect(await sheet.evaluate((each) => each.scrollWidth <= each.clientWidth)).toBe(true);
			const saved = sheet.getByRole('group', { name: m.both_in_journal() });
			await saved.scrollIntoViewIfNeeded();
			await expect(saved).toBeInViewport({ ratio: 0.9 });
			const yours = sheet.getByRole('textbox', { name: m.both_yours() });
			await yours.fill('So they say.');
			await expect(yours).toBeInViewport({ ratio: 0.9 });

			await page.keyboard.press('Escape');
			await expect(sheet).toHaveCount(0);
			await expect(field).toBeFocused();
			await expect(field).toHaveValue('So they say.');

			await page.getByRole('button', { name: m.bar_send() }).click();
			await leave.click();
			await expect(sheet).toHaveCount(0);
			await expect(field).toBeFocused();
			await expect(field).toHaveValue('');
		}
	);

test(
	'the choice about an entity lies over its sheet, which Esc goes back to and a choice closes',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 411, height: 334 });
		const list = await giveOldMill(page);
		const answer = loseFirstAnswer({ id: 'ferry', list_id: list.id });
		await page.route('**/api/campaigns/*/entities', (route) =>
			route.request().method() === 'POST' ? answer(route) : route.fallback()
		);
		const sheet = await typeEntity(page, 'The Ferry');
		await sheet.getByRole('button', { name: m.sheet_add() }).click();
		await sheet.getByRole('textbox', { name: m.sheet_title() }).fill('The Old Ferry');
		await sheet.getByRole('button', { name: m.sheet_retry() }).click();
		const choice = page.getByRole('dialog', { name: m.both_heading() });
		await expect(choice.getByRole('button', { name: m.both_add_entity() })).toBeInViewport();
		// In a window this low, both versions are in sight without scrolling.
		for (const name of [m.both_in_notebook(), m.both_yours()])
			await expect(choice.getByRole('group', { name })).toBeInViewport({ ratio: 0.9 });

		await page.keyboard.press('Escape');

		await expect(choice).toHaveCount(0);
		await expect(sheet.getByRole('textbox', { name: m.sheet_title() })).toHaveValue(
			'The Old Ferry'
		);
		await sheet.getByRole('button', { name: m.sheet_add() }).click();
		await choice.getByRole('button', { name: m.both_leave() }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
	}
);

/** Shows a first entry that was not saved as only read, beside the entity that an earlier try made. */
async function readTyped(page: Page, textIn: (list: string) => string): Promise<Locator> {
	const list = await giveOldMill(page);
	const answer = loseFirstAnswer({ id: 'ferry', list_id: list.id });
	await page.route('**/api/campaigns/*/entities', (route) =>
		route.request().method() === 'POST' ? answer(route) : route.fallback()
	);
	await giveSessions(page, [latestSession(3)]);
	const sheet = await typeEntity(page, 'The Ferry');
	await sheet.getByRole('button', { name: m.sheet_add() }).click();
	await sheet.getByRole('textbox', { name: m.sheet_first_entry() }).fill(textIn(list.id));
	await sheet.getByRole('button', { name: m.sheet_retry() }).click();
	return page
		.getByRole('dialog', { name: m.both_heading() })
		.getByRole('group', { name: m.both_yours() });
}

test(
	'a mention of an entity that is still to be made has a dashed line under it, also in forced colours',
	{ tag: '@large' },
	async ({ page }) => {
		const yours = await readTyped(page, (list) => {
			const weir = newMention(list, 'The Weir');
			const made = withMade(weir, new Map([[weir, 'weir']]));
			return `Near ${newMention(list, 'The Dam')}, ${made} and @[e:old-mill].`;
		});

		for (const forcedColors of ['none', 'active'] as const) {
			await page.emulateMedia({ forcedColors });
			const dam = yours.getByText(`The Dam${m.mention_not_made()}`, { exact: true });
			await expect(dam).toHaveCSS('text-decoration-line', 'underline');
			await expect(dam).toHaveCSS('text-decoration-style', 'dashed');
			for (const there of ['The Weir', 'The Old Mill'])
				await expect(yours.getByText(there, { exact: true })).toHaveCSS(
					'text-decoration-line',
					'none'
				);
		}
	}
);

/** More lines than a version shows at once, with a mention of an entity to make in the last. */
const LINES = 'He left.\n'.repeat(12);
const endWithDam = (list: string) => `${LINES}Near ${newMention(list, 'The Dam')}, he said.`;

test(
	'words that nobody sees say of a mention that its entity is still to be made',
	{ tag: '@large' },
	async ({ page }) => {
		const yours = await readTyped(page, endWithDam);
		const unseen = yours.getByText(m.mention_not_made(), { exact: true });
		// Playwright puts a space on either side of words in a box of their own.
		expect((await yours.ariaSnapshot()).replaceAll(' ,', ',')).toContain(
			`Near The Dam${m.mention_not_made()}, he said.`
		);

		await settled(page);
		const sheet = page.getByRole('dialog', { name: m.both_heading() });
		const sizes = () =>
			sheet.evaluate((dialog) =>
				[dialog, ...dialog.querySelectorAll('*:not(.unseen)')].map((element) => {
					const { x, y, width, height } = element.getBoundingClientRect();
					return [x, y, width, height, element.scrollWidth, element.scrollHeight];
				})
			);
		await yours.evaluate((element) => {
			element.scrollTop = element.scrollHeight;
		});
		const withWords = { sizes: await sizes(), seen: await yours.screenshot() };
		await unseen.evaluate((element) => {
			element.remove();
		});

		expect(await sizes()).toEqual(withWords.sizes);
		expect((await yours.screenshot()).equals(withWords.seen)).toBe(true);
	}
);

test(
	'a copy of a text has nothing of the words that say that an entity is still to be made',
	{ tag: '@large' },
	async ({ page }) => {
		const yours = await readTyped(page, endWithDam);
		const field = await yours.locator('.words').evaluateHandle((element) => {
			const pasted = document.createElement('textarea');
			element.after(pasted);
			getSelection()?.selectAllChildren(element);
			return pasted;
		});

		await page.keyboard.press('ControlOrMeta+C');
		await field.focus();
		await page.keyboard.press('ControlOrMeta+V');

		await expect.poll(() => field.inputValue()).toBe(`${LINES}Near The Dam, he said.`);
	}
);

// What a real dialog does with Esc: a browser lets a page stop its closing by `cancel` once or twice in a row
// (docs/design/reference/closing-a-dialog.md).
test(
	'the sheet stays open against Esc and a tap beside it while it saves, and closes once saved',
	{ tag: '@large' },
	async ({ page }) => {
		const list = await giveOldMill(page);
		const answer = Promise.withResolvers<undefined>();
		await page.route('**/api/campaigns/*/entities', async (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			await answer.promise;
			const data = {
				id: 'ferry',
				list_id: list.id,
				title: 'The Ferry',
				summary: '',
				parent_id: null,
				latest_session_number: null,
				journal: []
			};
			return route.fulfill({
				status: 201,
				json: { position: 'a-position', data, session: null, session_started: false }
			});
		});
		const sheet = await typeEntity(page, 'The Ferry');
		await sheet.getByRole('button', { name: m.sheet_add() }).click();
		await expect(sheet.getByRole('status')).toHaveText(m.sheet_saving());

		for (let time = 0; time < 4; time += 1) await page.keyboard.press('Escape');
		await expect(sheet).toBeVisible();
		await expect(sheet.getByRole('button', { name: m.sheet_add() })).toBeFocused();
		await page.mouse.click(20, 20);

		await expect(sheet).toBeVisible();
		answer.resolve(undefined);
		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.add_entity() })).toBeFocused();
	}
);

/** Adds an entity to the real server's campaign, in its first list, and opens its panel. */
async function addAndOpen(page: Page, summary: string) {
	const { id, lists } = await servedCampaign(page.request);
	// A title of its own: the entity stays in the database every test shares.
	const title = `The Old Mill ${randomUUID()}`;
	const headers = { 'X-Requested-With': 'whatshisname' };
	const added = await page.request.post(`/api/campaigns/${id}/entities`, {
		headers,
		data: { request_id: randomUUID(), list_id: lists[0].id, title, summary }
	});
	const { data } = (await added.json()) as Schemas['AnswerToNewEntity'];
	await page.goto(`/#/${data.id}`);
	await expect(page.getByRole('article', { name: title })).toBeVisible();
	/** Corrects it as another device does that has read it as it is now. */
	const correctElsewhere = async (fields: Schemas['RefusedEntityFields']) => {
		const read = (await (
			await page.request.get(`/api/campaigns/${id}/entities/${data.id}`)
		).json()) as Schemas['Answer_EntityWithJournal_'];
		const corrected = await page.request.patch(`/api/campaigns/${id}/entities/${data.id}`, {
			headers,
			data: { based_on: read.position, ...fields }
		});
		expect(corrected.status()).toBe(200);
	};
	return { title, correctElsewhere };
}

/** Chooses Edit in the open panel of an entity without entries, and gives the sheet that opens, with its two fields. */
async function chooseEdit(page: Page) {
	// Until its journal is there, Edit asks what to change.
	await expect(page.getByText(m.panel_no_entries())).toBeVisible();
	await page.getByRole('button', { name: m.panel_edit() }).click();
	const sheet = page.getByRole('dialog', { name: m.correct_heading() });
	return {
		sheet,
		title: sheet.getByRole('textbox', { name: m.correct_title() }),
		summary: sheet.getByRole('textbox', { name: m.correct_summary() }),
		save: sheet.getByRole('button', { name: m.correct_save() })
	};
}

// On the real server. What each refusal says: src/lib/not-saved.test.ts; that the page says it:
// src/routes/[[campaign]]/[[entity]]/page-correcting-entity.svelte.test.ts.
test(
	'a corrected title and summary show in the panel, its row and the window title at once, with focus back on Edit',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		const { title: before } = await addAndOpen(page, 'Empty since the flood.');
		const after = `${before}, rebuilt`;
		const { sheet, title, summary, save } = await chooseEdit(page);
		await expect(title).toBeFocused();
		await expect(title).toHaveValue(before);
		await title.fill(after);
		await summary.fill('It grinds');
		// A summary is one line.
		await summary.press('Enter');
		await page.keyboard.type('again.');

		await save.click();

		await expect(sheet).toHaveCount(0);
		const panel = page.getByRole('article', { name: after });
		await expect(panel.getByText('It grinds again.')).toBeVisible();
		await expect(page.getByRole('link', { name: after })).toBeVisible();
		await expect(page).toHaveTitle(new RegExp(after));
		await expect(page.getByRole('button', { name: m.panel_edit() })).toBeFocused();
		await page.reload();
		await expect(panel.getByText('It grinds again.')).toBeVisible();
	}
);

// On the real server, whose own rule it is what counts as changed since. What is kept, for
// whom, and what is made of it: src/lib/kept-corrections.test.ts.
test(
	"a correction whose answer was lost goes on after a reload over the user's own words, and not over someone else's",
	{ tag: '@large' },
	async ({ page }) => {
		const { title: before, correctElsewhere } = await addAndOpen(page, '');
		// It arrives, and the connection is gone before the answer.
		await page.route('**/api/campaigns/*/entities/*', async (route) => {
			if (route.request().method() !== 'PATCH') return route.fallback();
			await route.fetch();
			return route.abort('connectionreset');
		});
		const { sheet, title, summary, save } = await chooseEdit(page);
		await title.fill(`${before}, burnt`);
		await save.click();
		await expect(sheet.getByRole('alert')).toContainText(m.text_kept());
		await page.unrouteAll();

		await page.goto('/');
		await page.reload();
		await expect(title).toHaveValue(`${before}, burnt`);
		await title.fill(`${before}, rebuilt`);
		await sheet.getByRole('button', { name: m.sheet_retry() }).click();
		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('article', { name: `${before}, rebuilt` })).toBeFocused();

		await chooseEdit(page);
		await summary.fill('It grinds again.');
		await correctElsewhere({ summary: 'It burns.' });
		await save.click();
		await expect(page.getByRole('group', { name: m.versions_now() })).toContainText('It burns.');
		await expect(summary).toHaveValue('It grinds again.');
		// Behind the sheets, the panel has what the notebook has.
		await expect(page.locator('article').getByText('It burns.')).toBeVisible();
	}
);

// On the real server, whose own rule it is what a choice may overwrite, and in real dialogs, for where focus goes.
test(
	"the user's own version takes the place of what they saw, and not of what came after that",
	{ tag: '@large' },
	async ({ page }) => {
		const { title: before, correctElsewhere } = await addAndOpen(page, '');
		const { sheet, title, summary, save } = await chooseEdit(page);
		await title.fill(`${before}, burnt`);
		await summary.fill('It grinds again.');
		await correctElsewhere({ title: `${before}, sold` });
		await save.click();
		const choice = page.getByRole('dialog', { name: m.versions_title_heading() });
		await expect(choice.getByText(m.versions_about())).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(choice).toHaveCount(0);
		await expect(save).toBeFocused();
		await save.click();
		await expect(choice).toBeVisible();
		await correctElsewhere({ title: `${before}, sunk` });

		await choice.getByRole('button', { name: m.versions_save() }).click();

		const now = choice.getByRole('group', { name: m.versions_now() });
		await expect(now).toContainText(`${before}, sunk`);
		await choice.getByRole('button', { name: m.versions_save() }).click();
		await expect(sheet).toHaveCount(0);
		await expect(choice).toHaveCount(0);
		await expect(page.getByRole('button', { name: m.panel_edit() })).toBeFocused();
		const panel = page.getByRole('article', { name: `${before}, burnt` });
		await expect(panel.getByText('It grinds again.')).toBeVisible();
	}
);

for (const { width, height } of WINDOWS)
	test(
		`the sheet that corrects an entity keeps the field someone types in and Save in sight, with long texts and both choices once refused, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			const [list] = (await servedCampaign(page.request)).lists;
			const long = 'Kraghenvorsteldunnemarkerwaldenstein, the ferryman nobody has seen since. ';
			const entity = {
				id: 'ferryman',
				list_id: list.id,
				title: long.repeat(2).trim(),
				summary: long.repeat(6).trim(),
				parent_id: null,
				latest_session_number: null
			};
			await giveEntities(page, [entity]);
			await answerCorrection(page, (route) =>
				refuseAsChanged(route, { title: `Old ${entity.title}`, summary: `Old. ${entity.summary}` })
			);
			await page.goto('/#/ferryman');
			const { sheet, title, summary, save } = await chooseEdit(page);
			/** Whether the last line of a field is on screen, above Save. */
			const inSight = async (field: Locator) => {
				const [box, foot] = [await field.boundingBox(), await save.boundingBox()];
				if (!box || !foot) throw new Error('the field or Save has no box');
				const end = box.y + box.height;
				return (await isClear(save, height)) && end > 24 && end <= foot.y;
			};
			const tooWide = () => sheet.evaluate((each) => each.scrollWidth - each.clientWidth);
			await expect(title).toBeFocused();
			await expect.poll(() => inSight(title)).toBe(true);
			expect(await tooWide()).toBe(0);
			await summary.focus();
			await page.keyboard.press('ControlOrMeta+End');
			await page.keyboard.type(' So they say.');
			await expect.poll(() => inSight(summary)).toBe(true);
			await title.fill(`${entity.title} So they say.`);

			await save.click();

			const choice = page.getByRole('dialog', { name: m.versions_both_heading() });
			for (const name of [m.versions_leave(), m.versions_save()])
				await expect(choice.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
			expect(await choice.evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
			for (const name of [m.versions_now(), m.both_yours()]) {
				const version = choice.getByRole('group', { name });
				await version.scrollIntoViewIfNeeded();
				await expect(version).toBeInViewport({ ratio: 0.9 });
			}
			await page.keyboard.press('Escape');

			const alert = sheet.getByRole('alert');
			await expect(alert).toBeVisible();
			await expect.poll(() => isClear(save, height)).toBe(true);
			await alert.scrollIntoViewIfNeeded();
			await expect(alert).toBeInViewport();
			expect(await tooWide()).toBe(0);
		}
	);

/** An open panel of an entity, and what corrects its entry of a session there. */
function correctingOn(page: Page, { title, session }: { title: string; session: number }) {
	const panel = page.getByRole('article', { name: title });
	const name = m.entry_correct_session({ number: session });
	const sheet = page.getByRole('dialog', { name });
	return {
		panel,
		sheet,
		edit: panel.getByRole('button', { name: m.panel_edit() }),
		correct: () => chooseToChange(page, name),
		field: sheet.getByRole('textbox', { name: m.correct_entry_text() }),
		save: sheet.getByRole('button', { name: m.correct_save() })
	};
}

/** Opens an entity with one entry, in the session the real server is in, and gives what a test does with that entry. */
async function openWithEntry(page: Page, text: string) {
	const { id: campaign } = await servedCampaign(page.request);
	await haveSession(page.request, campaign);
	const { id, title } = await haveEntity(page);
	const sessions = (await (
		await page.request.get(`/api/campaigns/${campaign}/sessions`)
	).json()) as Schemas['Answer_list_Session__'];
	const headers = { 'X-Requested-With': 'whatshisname' };
	const read = async () =>
		(await (
			await page.request.get(`/api/campaigns/${campaign}/entities/${id}`)
		).json()) as Schemas['Answer_EntityWithJournal_'];
	const added = await page.request.post(
		`/api/campaigns/${campaign}/entities/${id}/journal/append`,
		{
			headers,
			data: { request_id: randomUUID(), session_id: sessions.data.at(-1)?.id, text }
		}
	);
	expect(added.status()).toBe(201);
	const [written] = (await read()).data.journal;
	if (!written) throw new Error('the text is in no entry');
	await page.goto(`/#/${id}`);
	const place = { title, session: written.session_number };
	return {
		...place,
		...correctingOn(page, place),
		/** Corrects it as another device does that has read it as it is now. */
		correctElsewhere: async (now: string) => {
			const corrected = await page.request.patch(
				`/api/campaigns/${campaign}/entries/${written.id}`,
				{ headers, data: { based_on: (await read()).position, text: now } }
			);
			expect(corrected.status()).toBe(200);
		}
	};
}

// On the real server. What each refusal says: src/lib/not-saved.test.ts; that the page says it:
// src/routes/[[campaign]]/[[entity]]/page-correcting-entry.svelte.test.ts.
test(
	'a corrected entry shows in the journal at once, beside a text in the bar for the same entry, with focus back on Edit',
	{ tag: '@large' },
	async ({ page }) => {
		const { panel, sheet, edit, correct, field, save } = await openWithEntry(page, 'Empty.');
		const bar = panel.getByRole('textbox', { name: m.bar_label() });
		await bar.fill('Nobody dares to go in.');
		await correct();
		await expect(field).toBeFocused();
		await expect(field).toHaveValue('Empty.');
		await field.fill('Empty since the flood.');
		// An entry has lines, unlike a summary.
		await field.press('Enter');
		await page.keyboard.type('So they say.');

		await save.click();

		await expect(sheet).toHaveCount(0);
		await expect(panel.getByText(/Empty since the flood\.\s+So they say\./)).toBeVisible();
		await expect(edit).toBeFocused();
		await expect(bar).toHaveValue('Nobody dares to go in.');
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await page.reload();
		await expect(panel.getByText(/Empty since the flood\.\s+So they say\./)).toBeVisible();
		await expect(panel.getByText('Nobody dares to go in.')).toBeVisible();
	}
);

// On the real server, as above.
test(
	'an entry whose text is emptied is removed after a question, with focus back on Edit, and a text in the bar makes it anew',
	{ tag: '@large' },
	async ({ page }) => {
		const { panel, sheet, edit, correct, field, save } = await openWithEntry(page, 'Empty.');
		const bar = panel.getByRole('textbox', { name: m.bar_label() });
		await bar.fill('Nobody dares to go in.');
		await correct();
		await field.fill('');
		await save.click();
		const question = page.getByRole('dialog', { name: m.remove_entry_question() });
		await expect(question.getByRole('button', { name: m.sheet_cancel() })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(field).toBeFocused();
		await save.click();
		await expect(question).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(question).toHaveCount(0);
		await expect(panel.getByText('Empty.')).toBeVisible();
		await correct();
		await expect(field).toHaveValue('');
		await save.click();

		await question.getByRole('button', { name: m.remove_entry() }).click();

		await expect(question).toHaveCount(0);
		await expect(sheet).toHaveCount(0);
		await expect(panel.getByText(/^The entry of Session \d+ was removed\.$/)).toBeVisible();
		await expect(panel.getByText(m.panel_no_entries())).toBeVisible();
		await expect(edit).toBeFocused();
		await expect(bar).toHaveValue('Nobody dares to go in.');
		await panel.getByRole('button', { name: m.bar_send() }).click();
		await expect(panel.getByRole('status')).toHaveText(/^Added to Session \d+/);
		await page.reload();
		await expect(panel.getByText('Nobody dares to go in.')).toBeVisible();
		await expect(panel.getByText('Empty.')).toHaveCount(0);
	}
);

// On the real server. The second tap is at the same point, whatever stands there by then.
test(
	'a second tap on the place of Save removes no entry, and leaves the question to be read',
	{ tag: '@large' },
	async ({ page }) => {
		const { panel, correct, field, save } = await openWithEntry(page, 'Empty.');
		await correct();
		await field.fill('');
		// Waits until the sheet has risen.
		await save.click({ trial: true });
		const { x, y, width, height } = await boxOf(save);
		const tap = () => page.mouse.click(x + width / 2, y + height / 2);
		await tap();
		const question = page.getByRole('dialog', { name: m.remove_entry_question() });
		await expect(question).toBeVisible();

		await tap();

		await expect(question).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await page.reload();
		await expect(panel.getByText('Empty.')).toBeVisible();
	}
);

for (const size of ['100%', '200%'])
	test(
		`Remove stands clear of where Save or Retry stood, with text at ${size}`,
		{ tag: '@large' },
		async ({ page }) => {
			await giveOldMill(page, [entry(3, 'Empty.', ['Joost'])]);
			await answerEntryCorrection(page, (route) => route.abort('connectionrefused'));
			await page.goto('/#/old-mill');
			await page.evaluate((text) => {
				document.documentElement.style.fontSize = text;
			}, size);
			const { sheet, correct, field, save } = correctingOn(page, {
				title: 'The Old Mill',
				session: 3
			});
			/** Has the sheet ask by the button of this name, and gives how far Remove is beside and above its place. */
			const askBy = async (action: string) => {
				const button = sheet.getByRole('button', { name: action });
				// Waits until the sheet has risen.
				await button.click({ trial: true });
				const before = await boxOf(button);
				await button.click();
				const after = await boxOf(
					page.getByRole('button', { name: m.remove_entry(), exact: true })
				);
				await page.getByRole('button', { name: m.sheet_cancel() }).click();
				return {
					beside: before.x - (after.x + after.width),
					above: before.y - (after.y + after.height)
				};
			};
			for (const window of WINDOWS) {
				await page.setViewportSize(window);
				await correct();
				await field.fill('');
				const fromSave = await askBy(m.correct_save());
				await field.fill('Burnt.');
				await save.click();
				await expect(sheet.getByRole('alert')).toBeVisible();
				await field.fill('');
				const fromRetry = await askBy(m.sheet_retry());
				await sheet.getByRole('button', { name: m.sheet_cancel() }).click();
				await expect(sheet).toHaveCount(0);
				// Large text can put it on the line above.
				for (const { beside, above } of [fromSave, fromRetry])
					expect(
						size === '100%' ? beside : Math.max(beside, above),
						`${String(window.width)} × ${String(window.height)}`
					).toBeGreaterThanOrEqual(8);
			}
		}
	);

// On the real server, whose own rule it is what counts as changed since. What is kept, for
// whom, and what is made of it: src/lib/kept-entry-corrections.test.ts.
test(
	"a corrected entry whose answer was lost goes on after a reload over the user's own words, and not over someone else's",
	{ tag: '@large' },
	async ({ page }) => {
		const { panel, sheet, correct, field, save, correctElsewhere } = await openWithEntry(
			page,
			'Empty.'
		);
		// It arrives, and the connection is gone before the answer.
		await answerEntryCorrection(page, async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
		});
		await correct();
		await field.fill('Burnt.');
		await save.click();
		await expect(sheet.getByRole('alert')).toContainText(m.text_kept());
		await page.unrouteAll();

		await page.goto('/');
		await page.reload();
		await expect(field).toHaveValue('Burnt.');
		await field.fill('Burnt down.');
		await sheet.getByRole('button', { name: m.sheet_retry() }).click();
		await expect(sheet).toHaveCount(0);
		await expect(panel.getByText('Burnt down.')).toBeVisible();

		await correct();
		await field.fill('Rebuilt.');
		await correctElsewhere('Sold.');
		await save.click();
		await expect(page.getByRole('group', { name: m.versions_now() })).toContainText('Sold.');
		await expect(field).toHaveValue('Rebuilt.');
		// Behind the sheets, the panel has what the notebook has.
		await expect(page.locator('article').getByText('Sold.')).toBeVisible();
	}
);

/** Empties the field, checks that Remove is in sight where Save then asks, and types the text again. */
async function askToRemove(
	page: Page,
	{ field, save, height }: { field: Locator; save: Locator; height: number }
): Promise<void> {
	const typed = await field.inputValue();
	await field.fill('');
	await save.click();
	const remove = page.getByRole('button', { name: m.remove_entry(), exact: true });
	await expect.poll(() => isClear(remove, height)).toBe(true);
	await page.getByRole('button', { name: m.sheet_cancel() }).click();
	await field.fill(typed);
}

// On the real server, which takes both phones for the same user: what it refuses goes by what
// a phone had read. Two users: tests/api/test_correcting_an_entry.py.
test(
	'of two phones that correct the same entry each shows what the other made of it, and overwrites or removes nothing unseen',
	{ tag: '@large' },
	async ({ page, browser }) => {
		const mine = await openWithEntry(page, 'Empty.');
		const context = await browser.newContext();
		const other = await context.newPage();
		await other.goto(page.url());
		const theirs = correctingOn(other, mine);
		await mine.correct();
		await mine.field.fill('Burnt.');
		await theirs.correct();
		await theirs.field.fill('Sold.');
		await theirs.save.click();
		await expect(theirs.sheet).toHaveCount(0);

		await mine.save.click();

		const choice = page.getByRole('dialog', { name: m.versions_entry_heading() });
		await expect(choice.getByText(m.versions_entry_about())).toBeFocused();
		await expect(choice.getByRole('group', { name: m.versions_now() })).toContainText('Sold.');
		await page.keyboard.press('Escape');
		await expect(choice).toHaveCount(0);
		await expect(mine.save).toBeFocused();
		await mine.save.click();
		// Changed once more while this user chooses.
		await theirs.correct();
		await theirs.field.fill('Sold to Joost.');
		await theirs.save.click();
		await expect(theirs.sheet).toHaveCount(0);
		await choice.getByRole('button', { name: m.versions_save() }).click();
		await expect(choice.getByRole('group', { name: m.versions_now() })).toContainText('to Joost.');
		await choice.getByRole('textbox', { name: m.both_yours() }).fill('Sold to Joost, and burnt.');
		await choice.getByRole('button', { name: m.versions_save() }).click();
		await expect(choice).toHaveCount(0);
		await expect(mine.sheet).toHaveCount(0);
		await expect(mine.edit).toBeFocused();
		await expect(mine.panel.getByText('Sold to Joost, and burnt.')).toBeVisible();

		// The other phone, which has not read that yet, removes it.
		await theirs.correct();
		await theirs.field.fill('');
		await theirs.save.click();
		await other.getByRole('button', { name: m.remove_entry(), exact: true }).click();
		const removing = other.getByRole('dialog', { name: m.versions_entry_heading() });
		await expect(removing.getByText(m.versions_entry_removing_about())).toBeFocused();
		await removing.getByRole('button', { name: m.versions_entry_remove() }).click();
		await expect(theirs.panel.getByText(m.panel_no_entries())).toBeVisible();
		await expect(theirs.edit).toBeFocused();
		await expect(other.getByRole('dialog')).toHaveCount(0);

		// This one, which has not read that either, has it back.
		await mine.correct();
		await mine.field.fill('Rebuilt.');
		await mine.save.click();
		const removed = page.getByRole('dialog', { name: m.versions_entry_removed_heading() });
		await expect(removed.getByText(m.versions_entry_removed())).toBeVisible();
		await removed.getByRole('button', { name: m.versions_save() }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(mine.panel.getByText('Rebuilt.')).toBeVisible();
		await context.close();
	}
);

for (const { width, height } of WINDOWS)
	test(
		`the sheet that corrects an entry keeps the field someone types in and Save in sight, with a long text and both choices once refused, at ${String(width)} × ${String(height)}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			const long = 'Kraghenvorsteldunnemarkerwaldenstein, whom nobody has seen since.\n\n';
			await giveOldMill(page, [entry(3, long.repeat(20).trim(), ['Joost', 'Zoë'])]);
			await answerEntryCorrection(page, (route) =>
				refuseAsChanged(route, { text: `Old. ${long.repeat(20).trim()}`, mentioned_entities: [] })
			);
			await page.goto('/#/old-mill');
			const name = m.entry_correct_session({ number: 3 });
			await chooseToChange(page, name);
			const sheet = page.getByRole('dialog', { name });
			const field = sheet.getByRole('textbox', { name: m.correct_entry_text() });
			const save = sheet.getByRole('button', { name: m.correct_save() });
			/** Whether the last line of the field is on screen, above Save. */
			const inSight = async () => {
				const [box, foot] = [await field.boundingBox(), await save.boundingBox()];
				if (!box || !foot) throw new Error('the field or Save has no box');
				const end = box.y + box.height;
				return (await isClear(save, height)) && end > 24 && end <= foot.y;
			};
			const tooWide = () => sheet.evaluate((each) => each.scrollWidth - each.clientWidth);
			await expect(field).toBeFocused();
			await page.keyboard.press('ControlOrMeta+End');
			await page.keyboard.type(' So they say.');
			await expect.poll(inSight).toBe(true);
			expect(await tooWide()).toBe(0);

			// Without text it asks first.
			await askToRemove(page, { field, save, height });
			await save.click();

			const choice = page.getByRole('dialog', { name: m.versions_entry_heading() });
			for (const name of [m.versions_leave(), m.versions_save()])
				await expect(choice.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
			expect(await choice.evaluate((each) => each.scrollWidth - each.clientWidth)).toBe(0);
			const now = choice.getByRole('group', { name: m.versions_now() });
			await now.scrollIntoViewIfNeeded();
			await expect(now).toBeInViewport({ ratio: 0.9 });
			const yours = choice.getByRole('textbox', { name: m.both_yours() });
			await yours.focus();
			await page.keyboard.press('ControlOrMeta+End');
			await page.keyboard.type(' Still.');
			const choose = choice.getByRole('button', { name: m.versions_save() });
			await expect
				.poll(async () => {
					const [box, foot] = [await yours.boundingBox(), await choose.boundingBox()];
					return !!box && !!foot && box.y + box.height > 24 && box.y + box.height <= foot.y;
				})
				.toBe(true);
			await page.keyboard.press('Escape');

			const alert = sheet.getByRole('alert');
			await expect(alert).toBeVisible();
			await expect.poll(() => isClear(save, height)).toBe(true);
			await alert.scrollIntoViewIfNeeded();
			await expect(alert).toBeInViewport();
			expect(await tooWide()).toBe(0);
			await field.focus();
			await page.keyboard.press('ControlOrMeta+End');
			await page.keyboard.type(' Or not.');
			await expect.poll(inSight).toBe(true);
			await field.fill('');
			await save.click();
			const chosen = choice.getByRole('button', { name: m.versions_entry_remove() });
			await expect(chosen).toBeInViewport({ ratio: 1 });
		}
	);

/** Chooses "Move to another list" under More in the open panel, and gives the sheet and its lists. */
async function chooseMove(page: Page) {
	await page.getByRole('button', { name: m.panel_more() }).click();
	await page.getByRole('button', { name: m.move_heading() }).click();
	const sheet = page.getByRole('dialog', { name: m.move_heading() });
	return { sheet, list: (name: string) => sheet.getByRole('button', { name }) };
}

/** Two lists of the real server's campaign: the one `addAndOpen` adds in, and the last. */
async function twoLists(page: Page) {
	const { lists } = await servedCampaign(page.request);
	const last = lists.at(-1);
	if (!last || last === lists[0]) throw new Error('the campaign has one list');
	return { from: lists[0], to: last };
}

// On the real server. What each refusal says: src/lib/not-saved.test.ts; that the page says it:
// src/routes/[[campaign]]/[[entity]]/page-moving.svelte.test.ts.
test(
	'an entity moves to another list from the keyboard, and Back leads to its row in that list',
	{ tag: '@large' },
	async ({ page }) => {
		const { from, to } = await twoLists(page);
		const { title } = await addAndOpen(page, '');
		const more = page.getByRole('button', { name: m.panel_more() });
		await more.focus();
		await page.keyboard.press('Enter');
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: m.move_heading() })).toBeFocused();
		await page.keyboard.press('Enter');
		const sheet = page.getByRole('dialog', { name: m.move_heading() });
		// Where a key held down moves nothing.
		const current = sheet.getByRole('button', { name: m.move_in_now() });
		await expect(current).toBeFocused();
		await expect(current).toContainText(from.name);
		await sheet.getByRole('button', { name: to.name }).focus();

		await page.keyboard.press('Enter');

		await expect(sheet).toHaveCount(0);
		await expect(more).toBeFocused();
		const panel = page.getByRole('article', { name: title });
		await expect(panel.getByText(m.move_done({ list: to.name }))).toBeInViewport();
		await page.reload();
		await page.getByRole('button', { name: m.panel_back({ list: to.name }) }).click();
		await expect(page.getByRole('radio', { name: to.name })).toBeChecked();
		const row = page.getByRole('list', { name: to.name }).getByRole('link', { name: title });
		await expect(row).toBeInViewport();
		await expect(row).toBeFocused();
	}
);

// On the real server, whose own rule it is what a move may replace.
test(
	'a move that meets one of another device says where the entity is now, and the next tap moves it from there',
	{ tag: '@large' },
	async ({ page }) => {
		const { lists } = await servedCampaign(page.request);
		const [, theirs, mine] = lists;
		if (!theirs || !mine) throw new Error('the campaign has fewer than three lists');
		const { title, correctElsewhere } = await addAndOpen(page, '');
		const { sheet, list } = await chooseMove(page);
		await correctElsewhere({ list_id: theirs.id });

		await list(mine.name).click();

		await expect(sheet.getByRole('alert')).toContainText(m.move_met({ list: theirs.name }));
		await expect(list(theirs.name)).toHaveAttribute('aria-current', 'true');
		await list(mine.name).click();
		await expect(sheet).toHaveCount(0);
		const panel = page.getByRole('article', { name: title });
		await expect(panel.getByText(m.move_done({ list: mine.name }))).toBeVisible();
	}
);

test(
	"the browser's Back during a move closes the sheet and the panel, and the main screen says where the entity went",
	{ tag: '@large' },
	async ({ page }) => {
		const { to } = await twoLists(page);
		const { title } = await addAndOpen(page, '');
		await page.goto('/#/');
		await page.getByRole('link', { name: title }).click();
		const answer = Promise.withResolvers();
		await answerCorrection(page, async (route) => {
			await answer.promise;
			await route.continue();
		});
		const { sheet, list } = await chooseMove(page);
		await list(to.name).click();
		await expect(sheet.getByRole('status')).toHaveText(m.sheet_saving());

		await page.goBack();

		await expect(sheet).toHaveCount(0);
		await expect(page.getByRole('article')).toHaveCount(0);
		answer.resolve(undefined);
		await expect(page.getByText(m.move_done_title({ title, list: to.name }))).toBeVisible();
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: { width: 412, height: 500 } },
	{ where: 'beside the list', size: { width: 1280, height: 400 } }
])
	test(
		`the menu opens under More ${where}, also when a line stands above the panel and its header is scrolled`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const [list] = (await servedCampaign(page.request)).lists;
			const entity = {
				id: 'ferryman',
				list_id: list.id,
				title: 'The Ferryman',
				summary: 'He waits. '.repeat(200).trim(),
				parent_id: null,
				latest_session_number: null
			};
			await giveEntities(page, [entity]);
			await page.goto('/#/ferryman');
			const panel = page.getByRole('article');
			await expect(panel).toBeVisible();
			await page.route('**/api/campaigns', (route) => route.abort('connectionrefused'));
			await returnToPage(page);
			await expect(page.getByText(m.campaign_behind())).toBeVisible();
			const more = page.getByRole('button', { name: m.panel_more() });
			const before = await more.boundingBox();
			await panel.evaluate((element) => {
				element.scrollTop = 12;
			});
			await expect.poll(async () => (await more.boundingBox())?.y).not.toBe(before?.y);

			await more.click();

			const menu = page.locator('article [popover]');
			await expect(menu).toBeVisible();
			const [button, opened] = [await more.boundingBox(), await menu.boundingBox()];
			if (!button || !opened) throw new Error('More or its menu has no box');
			expect(opened.y).toBeCloseTo(button.y + button.height, 0);
			expect(opened.x + opened.width).toBeCloseTo(button.x + button.width, 0);
			await expect(menu).toBeInViewport({ ratio: 1 });
			await page.keyboard.press('Escape');
			await expect(menu).toBeHidden();
			await expect(more).toBeFocused();
		}
	);

/** As long as a login service may make a subject: 255 characters (OpenID Connect Core, section 2). */
const LONG_SUBJECT = 'Zq7-'.repeat(64).slice(0, 255);

/** A long username without a place to break; nothing says how long one may be. */
const LONG_USERNAME = 'anna'.repeat(64);

/**
 * Has the login service know the page's user by `LONG_SUBJECT` and call them `LONG_USERNAME`, in a
 * notebook without an admin, which shows them both.
 */
async function withLongNames(page: Page): Promise<void> {
	await giveUser(page, {
		subject: LONG_SUBJECT,
		preferred_username: LONG_USERNAME,
		is_admin: false,
		notebook_has_admin: false
	});
}

test(
	'one tap selects the whole identifier, and Copy copies it',
	{ tag: '@large' },
	async ({ page }) => {
		await allowCopying(page);
		await giveNoCampaign(page);
		await withLongNames(page);
		await page.goto('/');

		await page.getByText(LONG_SUBJECT).click();
		expect(await page.evaluate(() => getSelection()?.toString())).toBe(LONG_SUBJECT);

		await page.getByRole('button', { name: m.not_in_roster_copy_label() }).click();
		await expect(page.getByText(m.not_in_roster_copied())).toBeVisible();
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: undefined },
	{ where: 'in a low window', size: { width: 640, height: 200 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`what a user who is part of no campaign reads stands under the top bar ${where}, and all of it can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			if (size) await page.setViewportSize(size);
			await giveNoCampaign(page);
			await withLongNames(page);
			await page.goto('/');
			const told = page.getByRole('region', { name: m.in_no_campaign() });
			await expect(told).toBeVisible();

			const [bar, block] = [await page.getByRole('banner').boundingBox(), await told.boundingBox()];
			if (!bar || !block) throw new Error('the top bar or what it tells has no box');
			expect(block.y).toBeCloseTo(bar.y + bar.height, 0);
			// Both wrap, so that nothing has to be scrolled sideways for them.
			for (const long of [LONG_USERNAME, LONG_SUBJECT])
				expect(
					await told.getByText(long).evaluate((wraps) => wraps.scrollWidth <= wraps.clientWidth)
				).toBe(true);
			const copy = told.getByRole('button', { name: m.not_in_roster_copy_label() });
			await copy.scrollIntoViewIfNeeded();
			await expect(copy).toBeInViewport({ ratio: 1 });
			expect(
				await page.evaluate(() => {
					const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
					return scrollWidth <= clientWidth && scrollHeight <= clientHeight;
				})
			).toBe(true);
		}
	);

for (const { where, size } of [
	{ where: 'on a phone', size: undefined },
	{ where: 'in a low window', size: { width: 640, height: 200 } }
])
	test(
		`a text stays above what a user reads who is put out as they send it ${where}, and all of it can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			const { id, title } = await haveEntity(page);
			await giveSessions(page, [latestSession(3)]);
			await withLongNames(page);
			await page.goto(`/#/${id}`);
			await page.getByRole('textbox', { name: m.bar_label() }).fill('He left his cloak.');
			if (size) await page.setViewportSize(size);
			await putOut(page);

			await page.getByRole('button', { name: m.bar_send() }).click();

			const told = page.getByRole('region', { name: m.in_no_campaign() });
			await expect(told).toBeVisible();
			const text = page.getByRole('textbox', { name: m.text_left_over({ title }) });
			await expect(text).toHaveValue('He left his cloak.');
			const [above, below] = [await text.boundingBox(), await told.boundingBox()];
			if (!above || !below) throw new Error('the text or what is told has no box');
			expect(above.y + above.height).toBeLessThanOrEqual(below.y);
			for (const reached of [
				told.getByRole('button', { name: m.not_in_roster_copy_label() }),
				page.getByRole('button', { name: m.text_throw_away() })
			]) {
				await reached.scrollIntoViewIfNeeded();
				await expect(reached).toBeInViewport({ ratio: 1 });
			}
			expect(
				await page.evaluate(() => {
					const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
					return scrollWidth <= clientWidth && scrollHeight <= clientHeight;
				})
			).toBe(true);
		}
	);

test(
	'the list of a user whose campaigns are all archived leads to one, and Back leads to the list, also after a reload',
	{ tag: '@large' },
	async ({ page }) => {
		const { name } = await servedCampaign(page.request);
		await giveArchived(page, [{ id: 'winter', name: 'Winter at Karst' }]);
		await page.goto('/');
		const told = page.getByRole('region', { name: m.none_in_use() });
		await told.getByRole('link', { name }).focus();

		await page.keyboard.press('Enter');

		await expect(archivedLine(page)).toBeVisible();
		expect(new URL(page.url()).hash).toBe(await addressOf(page));
		await expect(page.getByRole('main')).toBeFocused();
		await page.goBack();
		await expect(told).toBeVisible();
		await expect(archivedLine(page)).toHaveCount(0);
		await expect(page.getByRole('main')).toBeFocused();
		// Though that one was open last.
		await page.reload();
		await expect(told.getByRole('link')).toHaveCount(2);
		expect(new URL(page.url()).hash).toBe('');
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: undefined },
	{ where: 'in a low window', size: { width: 640, height: 200 } },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`what a user reads whose campaigns are all archived stands under the top bar ${where}, and each can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			if (size) await page.setViewportSize(size);
			const others = Array.from({ length: 20 }, (_, at) => ({
				id: `winter-${String(at)}`,
				name: `Winter${'winter'.repeat(at)}`
			}));
			await giveArchived(page, others);
			await page.goto('/');
			const told = page.getByRole('region', { name: m.none_in_use() });
			await expect(told).toBeVisible();

			const [bar, block] = [await page.getByRole('banner').boundingBox(), await told.boundingBox()];
			if (!bar || !block) throw new Error('the top bar or what it tells has no box');
			expect(block.y).toBeCloseTo(bar.y + bar.height, 0);
			// The server's own is the oldest, and so the last.
			const last = told.getByRole('link').last();
			await last.scrollIntoViewIfNeeded();
			await expect(last).toBeInViewport({ ratio: 1 });
			expect(
				await page.evaluate(() => {
					const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
					const main = document.querySelector('main');
					const fits = main !== null && main.scrollWidth <= main.clientWidth;
					return fits && scrollWidth <= clientWidth && scrollHeight <= clientHeight;
				})
			).toBe(true);
		}
	);

/** The line that says that the campaign is archived, with its button, where `within` has it. */
const archivedLine = (within: Page | Locator) =>
	within.getByText(m.campaign_archived()).locator('../..');

/** Opens the panel of an entity with a journal too long for the window, during session 40. */
async function openLongJournal(page: Page): Promise<Locator> {
	const [list] = (await servedCampaign(page.request)).lists;
	const [id, title] = ['ferryman', 'The Ferryman'];
	const entity = {
		id,
		list_id: list.id,
		title,
		summary: '',
		parent_id: null,
		latest_session_number: 40
	};
	const journal = Array.from({ length: 40 }, (_, at) => entry(at + 1, 'He waited at the ford.'));
	await giveEntities(page, [entity]);
	await giveJournal(page, entity, journal);
	await giveSessions(page, [latestSession(40)]);
	await page.goto(`/#/${id}`);
	await expect(page.getByRole('textbox', { name: m.bar_label() })).toBeVisible();
	return page.getByRole('article', { name: title });
}

test(
	'the line of an archived campaign stands where the entry bar was, however far the journal is scrolled',
	{ tag: '@large' },
	async ({ page }) => {
		const panel = await openLongJournal(page);
		await giveArchived(page);
		await returnToPage(page);
		const line = archivedLine(panel);
		const height = page.viewportSize()?.height ?? 0;
		const foot = async () => {
			const box = await line.boundingBox();
			return (box?.y ?? 0) + (box?.height ?? 0);
		};

		for (const to of [0, 1_000_000]) {
			await panel.evaluate((element, top) => {
				element.scrollTop = top;
			}, to);
			await expect(line).toBeInViewport({ ratio: 1 });
			await expect.poll(foot).toBeCloseTo(height, 0);
		}
		const last = await panel.getByText('He waited at the ford.').last().boundingBox();
		if (!last) throw new Error('the last entry has no box');
		expect(last.y + last.height).toBeLessThanOrEqual((await line.boundingBox())?.y ?? 0);
	}
);

for (const { where, size } of [
	{ where: 'on a phone', size: undefined },
	{ where: 'on a tablet', size: { width: 1280, height: 800 } }
])
	test(
		`the line of an archived campaign stands under the top bar, across the window, ${where}`,
		{ tag: '@large' },
		async ({ page }) => {
			if (size) await page.setViewportSize(size);
			await giveSessions(page, [latestSession(3)]);
			await giveArchived(page);
			await page.goto(`/${await addressOf(page)}`);
			const line = archivedLine(page);
			await expect(line).toBeVisible();

			const [bar, box] = [await page.getByRole('banner').boundingBox(), await line.boundingBox()];
			if (!bar || !box) throw new Error('the top bar or the line has no box');
			expect(box.y).toBeCloseTo(bar.y + bar.height, 0);
			expect([box.x, box.width]).toEqual([bar.x, bar.width]);
		}
	);

test(
	'Escape and the cross go back from choosing what to change to reading, with focus on Edit',
	{ tag: '@large' },
	async ({ page }) => {
		const panel = await openLongJournal(page);
		const edit = panel.getByRole('button', { name: m.panel_edit() });
		const question = panel.getByText(m.panel_edit_what());
		const name = m.entry_correct_session({ number: 1 });
		const first = panel.getByRole('button', { name, exact: true });
		for (const leave of [
			() => page.keyboard.press('Escape'),
			() => panel.getByRole('button', { name: m.panel_edit_stop() }).click()
		]) {
			await edit.click();
			await expect(question).toBeFocused();
			await expect(first).toBeVisible();

			await leave();

			await expect(question).toHaveCount(0);
			await expect(first).toHaveCount(0);
			await expect(edit).toBeFocused();
			await expect(panel).toBeVisible();
		}
	}
);

test(
	"the title chosen at the panel's top leaves it there, with the whole of its bar in sight",
	{ tag: '@large' },
	async ({ page }) => {
		const panel = await openLongJournal(page);

		await chooseToChange(page);

		await expect(page.getByRole('dialog', { name: m.correct_heading() })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(panel.getByRole('button', { name: m.panel_edit() })).toBeFocused();
		expect(await panel.evaluate((element) => element.scrollTop)).toBe(0);
	}
);

for (const { layout, width, height } of [
	{ layout: 'on a phone', width: 412, height: 780 },
	{ layout: 'beside the list', width: 1280, height: 800 }
])
	test(
		`an entry chosen far down the journal stays where it was behind its sheet, ${layout}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize({ width, height });
			const panel = await openLongJournal(page);
			const heading = panel.getByRole('heading', { name: m.entry_session({ number: 20 }) });
			const top = async () => (await boxOf(heading)).y;
			await panel.getByRole('button', { name: m.panel_edit() }).click();
			const name = m.entry_correct_session({ number: 20 });
			const entry = panel.getByRole('button', { name });
			await entry.scrollIntoViewIfNeeded();
			const before = await top();

			await entry.click();

			const sheet = page.getByRole('dialog', { name });
			await expect(sheet).toBeVisible();
			// Its card has a padding that it does not have to read.
			expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(12);
			await page.keyboard.press('Escape');
			await expect(sheet).toHaveCount(0);
			await expect(panel.getByText(m.panel_edit_what())).toHaveCount(0);
			await expect(panel.getByRole('button', { name: m.panel_edit() })).toBeFocused();
			expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(12);
		}
	);

test(
	'the sheet that corrects an entity goes as a read finds the campaign archived, and gives its focus to the panel',
	{ tag: '@large' },
	async ({ page }) => {
		const panel = await openLongJournal(page);
		await chooseToChange(page);
		const sheet = page.getByRole('dialog', { name: m.correct_heading() });
		await expect(sheet).toBeVisible();
		await giveArchived(page);

		await returnToPage(page);

		await expect(sheet).toBeHidden();
		await expect(panel).toBeFocused();
	}
);

test(
	'the entry bar goes as a read finds the campaign archived, and gives its focus to the panel',
	{ tag: '@large' },
	async ({ page }) => {
		const panel = await openLongJournal(page);
		const field = page.getByRole('textbox', { name: m.bar_label() });
		await field.focus();
		await giveArchived(page);

		await returnToPage(page);

		await expect(field).toHaveCount(0);
		await expect(panel).toBeFocused();
	}
);

for (const { where, entity, shows } of [
	{ where: 'on the lists', entity: undefined, shows: (page: Page) => page.getByRole('main') },
	{
		where: 'in the panel over them',
		entity: 'ferryman',
		shows: (page: Page) => page.getByRole('article')
	}
])
	test(
		`Bring back ${where} gives its focus to what the page shows`,
		{ tag: '@large' },
		async ({ page }) => {
			await openLongJournal(page);
			await giveArchived(page);
			await answerCampaignCorrection(page, (route) => bringBack(page, route));
			await page.goto('about:blank');
			await page.goto(`/${await addressOf(page, entity)}`);
			// The panel has the line of the lists behind it, out of reach.
			const button = page.getByRole('button', { name: m.campaign_bring_back() });
			await button.focus();

			await page.keyboard.press('Enter');

			await expect(page.getByText(m.campaign_archived())).toHaveCount(0);
			await expect(shows(page)).toBeFocused();
			await expect(
				page.getByText(m.campaign_brought_back()).filter({ visible: true })
			).toBeVisible();
		}
	);

test(
	'what is typed in the entry bar keeps its focus and its caret as the campaign is brought back',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openLongJournal(page);
		const field = page.getByRole('textbox', { name: m.bar_label() });
		await field.fill('He asked for silver.');
		await giveArchived(page);
		await returnToPage(page);
		const asked = Promise.withResolvers<Route>();
		await answerCampaignCorrection(page, (route) => {
			asked.resolve(route);
		});
		await page.getByRole('button', { name: m.campaign_bring_back() }).click();
		const route = await asked.promise;
		// While it is under way the user goes on in the text.
		await field.focus();
		await field.press('Home');
		for (let at = 0; at < 3; at += 1) await field.press('ArrowRight');

		await bringBack(page, route);

		await expect(page.getByText(m.campaign_archived())).toHaveCount(0);
		await expect(field).toBeFocused();
		await expect(field).toHaveValue('He asked for silver.');
		expect(await field.evaluate((element) => (element as HTMLTextAreaElement).selectionStart)).toBe(
			3
		);
	}
);
