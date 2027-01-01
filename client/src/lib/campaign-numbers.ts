// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What Campaign setup says of the sessions' numbers: on its first row, and under the field for the
// number of the first session (view/CampaignSheet.svelte), where it says what becomes of them. A
// campaign's sessions are numbered from its first number to the one below its next, without a gap
// (docs/design/api.md, Resources), so no list of them is needed.

import type { Campaign } from '#lib/api/client.ts';
import { firstNumberIn, type UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

/** The numbers of a campaign as it was last read. */
type Numbers = Pick<Campaign, 'first_session_number' | 'next_session_number'>;

/** What is typed for the number of the first session, and whether a save sends it. */
type TypedNumber = Pick<UnsavedCampaignCorrection, 'firstSessionNumber' | 'correctsNumber'>;

/** The line under the field, and every line that could take its place, for which the sheet keeps room. */
export interface NumbersLine {
	readonly said: string;
	readonly room: readonly string[];
}

/** Numbers to type that make the lines as long as they get: the one with the most digits, and one of wide digits. */
const LONG_NUMBERS = ['1000000', '888888'];

/** Texts that are no number a first session can have: none, and one that is too high. */
const NO_NUMBERS = ['', '1000001'];

/** The words for the first session on the first row: which number it has, or will have while there is none. */
export function firstSessionOf(campaign: Numbers): string {
	const number = campaign.first_session_number;
	return howMany(campaign) > 0
		? m.campaign_first_session({ number })
		: m.campaign_first_session_to_come({ number });
}

/** The line for what is typed now, by the campaign as it was last read. */
export function lineUnderNumber(campaign: Numbers, typed: TypedNumber): NumbersLine {
	return { said: lineFor(campaign, typed), room: everyLine(campaign) };
}

function howMany({ first_session_number: first, next_session_number: next }: Numbers): number {
	return next - first;
}

/**
 * What the sessions' numbers are or become. They stay when the number is as it was read last, and
 * also when only someone else changed it since the user began: a save then sends none.
 */
function lineFor(campaign: Numbers, { firstSessionNumber: typed, correctsNumber }: TypedNumber) {
	const count = howMany(campaign);
	const now = campaign.first_session_number;
	const number = firstNumberIn(typed);
	if (number === undefined) return whatIsNeeded(typed);
	if (number === now) return numbersNow(now, count);
	return correctsNumber ? numbersMove(now, number, count) : numbersMoved(now, count);
}

function whatIsNeeded(typed: string): string {
	return /^\s*\d+\s*$/.test(typed) ? m.campaign_number_too_high() : m.campaign_number_needed();
}

function numbersNow(first: number, count: number): string {
	if (count === 0) return m.campaign_first_session_to_come({ number: first });
	if (count === 1) return m.campaign_number_one({ number: first });
	return m.campaign_number_all({ first, last: first + count - 1 });
}

function numbersMove(before: number, first: number, count: number): string {
	if (count === 0) return m.campaign_first_session_to_come({ number: first });
	if (count === 1) return m.campaign_number_moves_one({ before, number: first });
	const last = first + count - 1;
	return m.campaign_number_moves({ before, beforeLast: before + count - 1, first, last });
}

function numbersMoved(first: number, count: number): string {
	return `${m.campaign_number_meanwhile()} ${numbersNow(first, count)}`;
}

/** Every line there can be, the longest of each kind: also with a session more, which someone else can start meanwhile. */
function everyLine(campaign: Numbers): readonly string[] {
	const now = campaign.first_session_number;
	const texts = [String(now), ...LONG_NUMBERS, ...NO_NUMBERS];
	const lines = [0, 1, Math.max(2, howMany(campaign) + 1)].flatMap((count) =>
		[true, false].flatMap((correctsNumber) =>
			texts.map((firstSessionNumber) =>
				lineFor(
					{ first_session_number: now, next_session_number: now + count },
					{ firstSessionNumber, correctsNumber }
				)
			)
		)
	);
	return [...new Set(lines)];
}
