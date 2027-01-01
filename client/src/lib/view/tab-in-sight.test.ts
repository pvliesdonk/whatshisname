// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { scrollToTab } from './tab-in-sight.ts';

// What moves the tabs, and that a browser then has the tab in sight, is in MainScreen.svelte.test.ts
// and e2e/tabs.spec.ts.
describe('scrollToTab', { tags: ['small'] }, () => {
	const row = { left: 10, right: 310 };

	it.each([
		['a tab in the middle', { left: 100, right: 200 }, 0],
		['a tab that fills the row', { left: 10, right: 310 }, 0],
		['a tab before the start, to its start', { left: -40, right: 60 }, -50],
		['a tab after the end, to its end', { left: 280, right: 380 }, 70],
		['a part of a pixel before the start, a whole one', { left: 9.6, right: 60 }, -1],
		['a part of a pixel after the end, a whole one', { left: 250, right: 310.2 }, 1],
		['a wider tab after the end, to its start', { left: 200, right: 600 }, 190],
		['a wider tab before the start, to its start', { left: -90, right: 400 }, -100],
		['a wider tab that shows its start', { left: 10, right: 400 }, 0]
	])('scrolls for %s', (_, tab, by) => {
		expect(scrollToTab(tab, row)).toBe(by);
	});
});
