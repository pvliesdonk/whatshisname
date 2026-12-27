// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { PanelScroll, nearestPanel } from './swipe.ts';

describe('nearestPanel', { tags: ['small'] }, () => {
	it('is the panel whose middle the row has not yet passed', () => {
		expect(nearestPanel(0, 400, 5)).toBe(0);
		expect(nearestPanel(199, 400, 5)).toBe(0);
		expect(nearestPanel(200, 400, 5)).toBe(1);
		expect(nearestPanel(1600, 400, 5)).toBe(4);
	});

	it('stays within the panels the row holds', () => {
		expect(nearestPanel(-50, 400, 5)).toBe(0);
		expect(nearestPanel(2400, 400, 5)).toBe(4);
	});

	it('is the first for a row with no width or no panels', () => {
		expect(nearestPanel(300, 0, 5)).toBe(0);
		expect(nearestPanel(300, 400, 0)).toBe(0);
	});
});

describe('PanelScroll', { tags: ['small'] }, () => {
	it('chooses the panel a swipe brings', () => {
		const scroll = new PanelScroll();

		expect(scroll.scrolled(1)).toBe(1);
	});

	it("chooses nothing on a tab's way to its panel, and that panel once there", () => {
		const scroll = new PanelScroll();

		scroll.request(3, 0);
		expect(scroll.scrolled(1)).toBeUndefined();
		expect(scroll.scrolled(2)).toBeUndefined();
		expect(scroll.scrolled(3)).toBe(3);
		// Arrived: the next swipe chooses again.
		expect(scroll.scrolled(2)).toBe(2);
	});

	it('has the next swipe choose after a tab asked for the panel the row shows', () => {
		const scroll = new PanelScroll();
		scroll.request(3, 2);

		scroll.request(2, 2);

		expect(scroll.scrolled(1)).toBe(1);
	});

	it("lets a finger take over from a tab's scroll", () => {
		const scroll = new PanelScroll();
		scroll.request(4, 0);

		scroll.release();

		expect(scroll.scrolled(1)).toBe(1);
	});
});
