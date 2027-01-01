// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a campaign's name and of the number of its first session that a user
// types and that is not saved yet. It is kept in the browser until the server has it
// (`kept-texts.svelte.ts`). What it has in common with every correction is in
// `unsaved-fields.svelte.ts`. The number is a text while it is typed, and a number only in
// what is sent and in what the server answers.

import {
	correctCampaign,
	type Api,
	type CampaignFields,
	type CorrectedCampaign,
	type Read
} from '#lib/api/client.ts';
import {
	UnsavedFields,
	type FieldsAsTyped,
	type FieldsKeeper,
	type Start
} from '#lib/unsaved-fields.svelte.ts';

/** What can be typed to correct a campaign. */
export const CAMPAIGN_FIELDS = ['name', 'first_session_number'] as const;

type CampaignField = (typeof CAMPAIGN_FIELDS)[number];

/** Some of what is typed to correct a campaign, the number as a text too. */
type CampaignWords = Partial<Readonly<Record<CampaignField, string>>>;

/** What the correction of a campaign needs to go on after the page is gone. */
export type CampaignCorrectionAsTyped = FieldsAsTyped<CampaignField>;

/** The highest number that the server takes for a first session (docs/design/api.md, Correcting a campaign). */
const HIGHEST_NUMBER = 1_000_000;

/** The number of a first session that a text says, by its digits alone and the spaces around them; `undefined` for a text that says none the server takes. */
export function firstNumberIn(typed: string): number | undefined {
	const digits = typed.trim();
	if (!/^\d+$/.test(digits)) return undefined;
	const number = Number(digits);
	return number <= HIGHEST_NUMBER ? number : undefined;
}

/** A text for a number as the server's own number reads, so that "05" is the same as "5"; one that says no such number as it is. */
export function numberAsSent(typed: string): string {
	return String(firstNumberIn(typed) ?? typed);
}

/** Both fields as the server gives them: the number is empty when it gives none, as to an admin who is not part of the campaign. */
function wordsIn({
	name,
	first_session_number: number
}: Pick<CorrectedCampaign, CampaignField>): Required<CampaignWords> {
	return { name, first_session_number: number === null ? '' : String(number) };
}

/**
 * What a user starts from who corrects a campaign as they read it.
 *
 * @param campaign - The campaign, whose number is null when the server does not give it.
 * @param position - The position of that read, which is the one of the list of campaigns.
 */
export function startOfCampaign(
	campaign: Pick<CorrectedCampaign, CampaignField>,
	position: string
): Start<CampaignField> {
	return { position, ...wordsIn(campaign) };
}

/** The fields to send, with the number as one: `isComplete` holds, so its text says one. */
function toSend({ name, first_session_number: typed }: CampaignWords): CampaignFields {
	const number = typed === undefined ? undefined : firstNumberIn(typed);
	return {
		...(name === undefined ? {} : { name }),
		...(number === undefined ? {} : { first_session_number: number })
	};
}

/** The fields that someone else changed, with the number as a text. */
function changedWords({ name, first_session_number: number }: CampaignFields): CampaignWords {
	return {
		...(name === undefined ? {} : { name }),
		...(number === undefined ? {} : { first_session_number: String(number) })
	};
}

/** What a user types to correct a campaign's name and the number of its first session, and what became of saving it. */
export class UnsavedCampaignCorrection extends UnsavedFields<
	CampaignField,
	never,
	CorrectedCampaign
> {
	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: FieldsKeeper<CampaignField>, typed?: CampaignCorrectionAsTyped) {
		super(CAMPAIGN_FIELDS, keeper, typed);
	}

	/** The name, as it is typed. */
	get name(): string {
		return this.words.name;
	}

	set name(name: string) {
		this.type('name', name);
	}

	/** The number of the first session, as it is typed; empty as well when the server did not give it. */
	get firstSessionNumber(): string {
		return this.words.first_session_number;
	}

	set firstSessionNumber(typed: string) {
		this.type('first_session_number', typed);
	}

	/** Whether a save sends the number: not when it is typed another way, as "05" for 5. */
	get correctsNumber(): boolean {
		return this.corrects('first_session_number');
	}

	/**
	 * Whether it can be saved: blanks are no name, and a number that is corrected has to be one
	 * that the server takes. One that it did not give does not hold up a name.
	 */
	get isComplete(): boolean {
		const isNumberRight =
			!this.correctsNumber || firstNumberIn(this.firstSessionNumber) !== undefined;
		return this.name.trim() !== '' && isNumberRight;
	}

	/**
	 * Save it (`saveAs`).
	 *
	 * @returns The campaign as the server has it now, with null for its numbers when the user is
	 *     an admin who is not part of it, so never to be put in the place of one that was read; or
	 *     `undefined` when nothing was saved.
	 */
	save(api: Api, campaign: string): Promise<Read<CorrectedCampaign> | undefined> {
		return this.saveAs(api, {
			correct: async (position, fields) => {
				const answer = await correctCampaign(api, campaign, {
					based_on: position,
					...toSend(fields)
				});
				return 'now' in answer ? { ...answer, now: changedWords(answer.now) } : answer;
			},
			wordsIn
		});
	}

	protected override asSent(name: CampaignField, text: string): string {
		return name === 'first_session_number' ? numberAsSent(text) : text;
	}
}
