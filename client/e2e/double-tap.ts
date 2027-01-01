// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Two taps in a row on one place, for the browser tests of what the second one may not do.

import { expect, type Locator, type Page } from '@playwright/test';

/** What lies at a place on the screen: the words of a button, or else the kind of element, which is a dialog for its scrim. */
const at = (page: Page, x: number, y: number) =>
	page.evaluate(
		([across, down]) => {
			const element = document.elementFromPoint(across, down);
			return (element?.closest('button')?.textContent ?? element?.tagName ?? '').trim();
		},
		[x, y] as const
	);

/** Taps this twice, in a page whose clock is installed, the second time once `under` lies there instead. */
export async function doubleTap(page: Page, target: Locator, under: RegExp): Promise<void> {
	await target.tap({ trial: true });
	const box = await target.boundingBox();
	if (!box) throw new Error('there is nothing to tap');
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	// However slow the machine is, no time passes for the page between the two.
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	await page.touchscreen.tap(x, y);
	await expect.poll(() => at(page, x, y)).toMatch(under);
	await page.touchscreen.tap(x, y);
	await page.clock.resume();
}
