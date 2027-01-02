// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The words for what someone else changed of a campaign while the user corrected it. When there is
// something to choose, and what a choice saves, is in kept-campaign-corrections.test.ts.

import { describe, expect, it } from 'vitest';
import { versionsOfCampaign, whatChangedOfCampaign } from './campaign-versions.ts';
import { m } from './paraglide/messages.js';

const number = (first: string) => m.campaign_first_number({ number: first });

describe('what is said of a campaign that someone else corrected too', { tags: ['small'] }, () => {
	it.each([
		{
			what: 'the name, with a new number beside it',
			theirs: { name: 'The Old Road' },
			mine: { name: 'The Silk Road' },
			besides: { first_session_number: '0' },
			heading: m.versions_name_heading(),
			about: `${m.versions_about()} ${m.versions_number_besides()}`,
			saved: { title: 'The Old Road' },
			typed: { title: 'The Silk Road' }
		},
		{
			what: 'the number, with a new name beside it',
			theirs: { first_session_number: '4' },
			mine: { first_session_number: '0' },
			besides: { name: 'The Silk Road' },
			heading: m.versions_number_heading(),
			about: `${m.versions_about()} ${m.versions_name_besides()}`,
			saved: { number: number('4') },
			typed: { number: number('0') }
		},
		{
			what: 'both',
			theirs: { name: 'The Old Road', first_session_number: '4' },
			mine: { name: 'The Silk Road', first_session_number: '0' },
			besides: {},
			heading: m.versions_name_number_heading(),
			about: m.versions_about(),
			saved: { title: 'The Old Road', number: number('4') },
			typed: { title: 'The Silk Road', number: number('0') }
		}
	])('shows both versions of $what', ({ theirs, mine, besides, heading, about, saved, typed }) => {
		const versions = versionsOfCampaign({ theirs, mine, besides });

		expect(versions).toMatchObject({ heading, about, saved, typed });
	});

	it.each([
		['the name', { name: 'Low Tide' }, m.member_name_changed({ name: 'Low Tide' })],
		['the number', { first_session_number: '0' }, m.campaign_number_changed({ number: '0' })],
		[
			'both',
			{ name: 'Low Tide', first_session_number: '0' },
			`${m.member_name_changed({ name: 'Low Tide' })} ${m.campaign_number_changed({ number: '0' })}`
		]
	])('says what %s is now', (_, changed, says) => {
		expect(whatChangedOfCampaign(changed)).toBe(says);
	});
});
