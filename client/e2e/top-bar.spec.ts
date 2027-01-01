// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The top bar's menu, a popover, as Chromium runs it
// (docs/design/reference/popover-menu.md).

import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { servedCampaign, TESTS_USER } from './campaign.ts';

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
				await expect(each).toBeInViewport({ ratio: 1 });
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
