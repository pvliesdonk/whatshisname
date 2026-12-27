// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sample's page, at #/sample. The screens it shares with the notebook's own page are tested
// there, in screens.spec.ts.

import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';

// What the page shows is src/routes/sample/[[entity]]/page.svelte.test.ts's; this checks
// that the address reaches it in the built client.
test("the sample's address shows the sample's page", { tag: '@large' }, async ({ page }) => {
	await page.goto('/#/sample');

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Salt Road');
	await expect(page.getByText(m.sample_notice())).toBeVisible();
});
