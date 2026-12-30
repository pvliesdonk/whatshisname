// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { full, refused } from '../../tests/support/storage.ts';
import { LastCampaign } from './last-campaign.ts';

/** What a page remembers that has this storage, or Node's own. */
const inPage = (storage: () => Storage = () => sessionStorage) => new LastCampaign(storage);

describe('LastCampaign', { tags: ['small'] }, () => {
	afterEach(() => {
		sessionStorage.clear();
	});

	it('gives the campaign that was open last, also in a later page', () => {
		const page = inPage();
		page.opened('zoe', 'salt-road');
		page.opened('zoe', 'low-tide');

		expect(page.of('zoe')).toBe('low-tide');
		expect(inPage().of('zoe')).toBe('low-tide');
	});

	it('gives each user their own, and nothing to one who had none open', () => {
		const page = inPage();
		page.opened('zoe', 'salt-road');
		page.opened('joost', 'low-tide');

		expect(page.of('zoe')).toBe('salt-road');
		expect(page.of('joost')).toBe('low-tide');
		expect(page.of('sanne')).toBeUndefined();
	});

	it('goes by what the page itself opened, also once another tab opened another', () => {
		const page = inPage();
		page.opened('zoe', 'salt-road');

		inPage().opened('zoe', 'low-tide');

		expect(page.of('zoe')).toBe('salt-road');
	});

	it.each([
		['refuses', refused],
		['is full', () => full(sessionStorage)]
	])('lasts as long as the page in a browser that %s', (_, storage) => {
		const page = inPage(storage);
		expect(page.of('zoe')).toBeUndefined();

		page.opened('zoe', 'salt-road');

		expect(page.of('zoe')).toBe('salt-road');
		expect(inPage(storage).of('zoe')).toBeUndefined();
	});
});
