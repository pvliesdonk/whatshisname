// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { startOfCampaign, UnsavedCampaignCorrection } from './campaign-correction.svelte.ts';
import { firstSessionOf, lineUnderNumber } from './campaign-numbers.ts';
import { m } from './paraglide/messages.js';

const NEEDED = 'Type a whole number, such as 0 or 1.';
const TOO_HIGH = 'This number is too high for a session.';

/** A campaign whose first session has this number, with as many sessions as told. */
const campaignOf = (first: number, count: number) => ({
	first_session_number: first,
	next_session_number: first + count
});

/** What a user has typed who began while the first number was `began`. */
function typing(typed: string, began = 1): UnsavedCampaignCorrection {
	const correction = new UnsavedCampaignCorrection();
	const campaign = { name: 'The Salt Road', first_session_number: began };
	correction.begin(startOfCampaign(campaign, 'position-1'));
	correction.firstSessionNumber = typed;
	return correction;
}

describe("the line under the number of a campaign's first session", { tags: ['small'] }, () => {
	it.each([
		['no session', 0, '1', 'The first session will be Session 1.'],
		['no session', 0, '0', 'The first session will be Session 0.'],
		['one session', 1, '1', 'The campaign has one session, Session 1.'],
		['one session', 1, '0', 'The one session’s number moves with it: Session 1 becomes Session 0.'],
		['several', 13, '1', 'The campaign has Sessions 1 to 13.'],
		[
			'several',
			13,
			'0',
			'Every session’s number moves with it: Sessions 1 to 13 become Sessions 0 to 12.'
		],
		[
			'several',
			2,
			'1000000',
			'Every session’s number moves with it: Sessions 1 to 2 become Sessions 1000000 to 1000001.'
		]
	])('with %s (%i) and “%s” typed says: %s', (_, count, typed, said) => {
		expect(lineUnderNumber(campaignOf(1, count), typing(typed)).said).toBe(said);
	});

	it.each(['01', ' 1', '1 '])('takes “%s” for the number it has', (typed) => {
		expect(lineUnderNumber(campaignOf(1, 13), typing(typed)).said).toBe(
			'The campaign has Sessions 1 to 13.'
		);
	});

	it.each(['05', ' 5'])('takes “%s” for 5', (typed) => {
		const { said } = lineUnderNumber(campaignOf(1, 13), typing(typed));
		expect(said).toContain('Sessions 1 to 13 become Sessions 5 to 17.');
	});

	it.each([
		['', NEEDED],
		[' ', NEEDED],
		['٣', NEEDED],
		['1000001', TOO_HIGH],
		[' 1000001', TOO_HIGH]
	])('says what is needed of “%s”, whatever sessions there are: %s', (typed, said) => {
		for (const count of [0, 1, 13])
			expect(lineUnderNumber(campaignOf(1, count), typing(typed)).said).toBe(said);
	});

	describe('once someone else made it 4', () => {
		it.each([
			[0, 'The number was changed meanwhile. The first session will be Session 4.'],
			[1, 'The number was changed meanwhile. The campaign has one session, Session 4.'],
			[13, 'The number was changed meanwhile. The campaign has Sessions 4 to 16.']
		])('has the number that stays, for a user who typed none, with %i sessions', (count, said) => {
			expect(lineUnderNumber(campaignOf(4, count), typing('1')).said).toBe(said);
		});

		it('begins at that number for a user who typed another', () => {
			expect(lineUnderNumber(campaignOf(4, 13), typing('0')).said).toBe(
				'Every session’s number moves with it: Sessions 4 to 16 become Sessions 0 to 12.'
			);
		});

		it('moves nothing for a user who typed the same', () => {
			expect(lineUnderNumber(campaignOf(4, 13), typing('4')).said).toBe(
				'The campaign has Sessions 4 to 16.'
			);
		});
	});

	it('keeps room for every line that typing, a session more and someone else can bring', () => {
		const { room } = lineUnderNumber(campaignOf(1, 0), typing('1'));
		const longest = Math.max(...room.map(({ length }) => length));
		for (const [count, typed, now] of [
			[0, '0', 1],
			[1, '888888', 1],
			[2, '1000000', 1],
			[1, '1', 4],
			[2, '1', 4],
			[0, '', 1],
			[0, '1000001', 1]
		] as const)
			expect(
				lineUnderNumber(campaignOf(now, count), typing(typed)).said.length
			).toBeLessThanOrEqual(longest);
		expect(new Set(room).size).toBe(room.length);
	});

	it('has the same room whatever is typed, so that nothing moves', () => {
		const campaign = campaignOf(1, 13);
		const { room } = lineUnderNumber(campaign, typing('1'));
		for (const typed of ['0', '', '1000001', '777'])
			expect(lineUnderNumber(campaign, typing(typed)).room).toEqual(room);
	});
});

describe('the first session on the first row', { tags: ['small'] }, () => {
	it.each([
		[0, m.campaign_first_session_to_come({ number: 3 })],
		[1, m.campaign_first_session({ number: 3 })]
	])('with %i sessions says: %s', (count, said) => {
		expect(firstSessionOf(campaignOf(3, count))).toBe(said);
	});
});
