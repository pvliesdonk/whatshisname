// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The top bar: its menu, a popover (docs/design/reference/popover-menu.md), and where all of it
// stands while the campaign's name arrives and changes (docs/design/look.md, Top bar).

import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addressOf, giveSetup, returnToPage, servedCampaign, TESTS_USER } from './campaign.ts';

/** A name of 140 letters without a place to break: no phone has room for it beside the bar's buttons. */
const LONG_NAME = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(4);

/** As narrow as the client is made for. */
const NARROW = { width: 320, height: 640 };

test(
	'the menu opens from the top bar and holds the links to the roster, to Campaign setup and, for an admin, to All campaigns above who is logged in, the version and Log out',
	{ tag: '@large' },
	async ({ page, request }) => {
		const campaign = await servedCampaign(request);
		await page.goto('/');
		const name = page.getByText(m.me_logged_in({ name: TESTS_USER }));
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(campaign.name);
		await expect(name).toBeHidden();

		await page.getByRole('button', { name: m.menu() }).click();

		await expect(name).toBeVisible();
		await expect(page.getByRole('status')).toHaveText(/^Server: Whatshisname /);
		const logOut = page.getByRole('button', { name: m.log_out() });
		await expect(logOut).toBeVisible();
		const roster = page.getByRole('link', { name: m.roster() });
		await expect(roster).toHaveAttribute('href', new RegExp(`#/${campaign.id}/roster$`));
		const setup = page.getByRole('link', { name: m.campaign_setup() });
		await expect(setup).toHaveAttribute('href', new RegExp(`#/${campaign.id}/setup$`));
		const all = page.getByRole('link', { name: m.all_campaigns() });
		await expect(all).toHaveAttribute('href', /#\/campaigns$/);
		const tops = await Promise.all(
			[roster, setup, all, name, page.getByRole('status'), logOut].map(
				async (each) => (await each.boundingBox())?.y ?? 0
			)
		);
		expect(tops).toEqual(tops.toSorted((one, other) => one - other));
	}
);

test(
	'Escape closes the menu and gives focus back to its button',
	{ tag: '@large' },
	async ({ page }) => {
		const { name } = await servedCampaign(page.request);
		await page.goto('/');
		// The menu has the links once the campaign was read.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
		const menuButton = page.getByRole('button', { name: m.menu() });
		await menuButton.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('button', { name: m.log_out() })).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: m.roster() })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: m.campaign_setup() })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('link', { name: m.all_campaigns() })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: m.log_out() })).toBeFocused();

		await page.keyboard.press('Escape');

		await expect(page.getByRole('button', { name: m.log_out() })).toBeHidden();
		await expect(menuButton).toBeFocused();
	}
);

for (const { where, size, text } of [
	{ where: 'in a low window', size: { width: 640, height: 200 }, text: '100%' },
	{ where: 'on a narrow phone with large text', size: { width: 320, height: 640 }, text: '200%' }
])
	test(
		`the menu stays inside the window ${where}, and all of it can be reached`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(size);
			const { name } = await servedCampaign(page.request);
			await page.goto('/');
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
			await page.addStyleTag({ content: `:root { font-size: ${text}; }` });

			await page.getByRole('button', { name: m.menu() }).click();

			await expect(page.locator('[popover]:popover-open')).toBeInViewport({ ratio: 1 });
			for (const each of [
				page.getByRole('button', { name: m.log_out() }),
				page.getByRole('link', { name: m.roster() })
			]) {
				await each.scrollIntoViewIfNeeded();
				// Not 1: a browser scrolls to a whole pixel, and a row need not end on one.
				await expect(each).toBeInViewport({ ratio: 0.99 });
			}
		}
	);

test('a tap outside the menu closes it', { tag: '@large' }, async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: m.menu() }).click();
	await expect(page.getByRole('button', { name: m.log_out() })).toBeVisible();

	await page.mouse.click(10, 400);

	await expect(page.getByRole('button', { name: m.log_out() })).toBeHidden();
});

test(
	'choosing Log out closes the menu, so what it says shows on the page',
	{ tag: '@large' },
	async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: m.menu() }).click();

		await page.getByRole('button', { name: m.log_out() }).click();

		// The developer's fixed name has no logout (playwright.config.ts).
		await expect(page.getByRole('alert')).toHaveText(m.log_out_not_possible());
		await expect(page.getByRole('alert')).toBeVisible();
		await expect(page.getByRole('button', { name: m.log_out() })).toBeHidden();
	}
);

test(
	'Menu opens where it was pressed, though a long name of the campaign arrives before the release',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setViewportSize(NARROW);
		const { position, data } = await giveSetup(page, { name: LONG_NAME });
		const answered = Promise.withResolvers<undefined>();
		await page.route('**/api/campaigns', async (route) => {
			await answered.promise;
			await route.fulfill({ json: { position, data: [data] } });
		});
		await page.goto(`/${await addressOf(page)}`);
		await page.getByRole('button', { name: m.menu() }).hover();

		await page.mouse.down();
		answered.resolve(undefined);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(LONG_NAME);
		await page.mouse.up();

		await expect(page.getByRole('button', { name: m.log_out() })).toBeVisible();
	}
);

/** Where these stand, each in the window's own pixels. */
async function placesOf(
	...each: Locator[]
): Promise<Awaited<ReturnType<Locator['boundingBox']>>[]> {
	return Promise.all(each.map((one) => one.boundingBox()));
}

/** The campaign's name in the bar as a user of two campaigns has it: a button with a chevron. */
const choiceIn = (page: Page): Locator =>
	page.getByRole('heading', { level: 1 }).getByRole('button');

for (const { as, isOneOfTwo, sessions, label } of [
	{ as: 'text', isOneOfTwo: false, sessions: 1, label: m.session_name({ number: 12 }) },
	{ as: 'a button', isOneOfTwo: true, sessions: 0, label: m.session_start({ number: 12 }) }
])
	test(
		`the bar, Menu and “${label}” stay where they are when the campaign’s name, as ${as}, becomes a long one`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setViewportSize(NARROW);
			const given = await giveSetup(page, { first_session_number: 12, sessions });
			const other = { ...given.data, id: 'low-tide', name: 'Low Tide' };
			let name = 'Ember';
			await page.route('**/api/campaigns', (route) =>
				route.fulfill({
					json: { ...given, data: [{ ...given.data, name }, ...(isOneOfTwo ? [other] : [])] }
				})
			);
			await page.goto(`/${await addressOf(page)}`);
			const heading = page.getByRole('heading', { level: 1 });
			await expect(heading).toHaveText(name);
			await expect(choiceIn(page)).toHaveCount(isOneOfTwo ? 1 : 0);
			const session = page.getByRole('button', { name: label });
			await expect(session).toBeVisible();
			const around = [
				page.getByRole('banner'),
				session,
				page.getByRole('button', { name: m.menu() })
			];
			const before = await placesOf(...around);

			name = LONG_NAME;
			await returnToPage(page);

			await expect(heading).toHaveText(LONG_NAME);
			expect(await placesOf(...around)).toEqual(before);
			expect(
				await page.evaluate(() => {
					const { scrollWidth, clientWidth } = document.documentElement;
					return scrollWidth - clientWidth;
				})
			).toBe(0);
			if (isOneOfTwo) {
				const chevron = choiceIn(page).locator('svg');
				const [drawn, beside] = await placesOf(chevron, session);
				if (!drawn || !beside) throw new Error('the chevron or the session button has no box');
				expect(drawn.width).toBeGreaterThan(0);
				expect(drawn.x + drawn.width).toBeLessThanOrEqual(beside.x);
			}
		}
	);
