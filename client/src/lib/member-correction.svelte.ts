// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a member's name that a user types and that is not saved yet. It is
// kept in the browser until the server has it (`kept-texts.svelte.ts`). What it has in
// common with every correction is in `unsaved-fields.svelte.ts`.

import { correctMember, type Api, type Member, type Read } from '#lib/api/client.ts';
import {
	UnsavedFields,
	type FieldsAsTyped,
	type FieldsKeeper
} from '#lib/unsaved-fields.svelte.ts';

/** What can be typed to correct a member. */
export const MEMBER_FIELDS = ['name'] as const;

type MemberField = (typeof MEMBER_FIELDS)[number];

/** What the correction of a member needs to go on after the page is gone. */
export type MemberCorrectionAsTyped = FieldsAsTyped<MemberField>;

/** What a user types to correct a member's name, and what became of saving it. */
export class UnsavedMemberCorrection extends UnsavedFields<MemberField, 'no-such-member', Member> {
	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: FieldsKeeper<MemberField>, typed?: MemberCorrectionAsTyped) {
		super(MEMBER_FIELDS, keeper, typed);
	}

	/** The name, as it is typed. */
	get name(): string {
		return this.words.name;
	}

	set name(name: string) {
		this.type('name', name);
	}

	/** Whether it can be saved: blanks are no name. */
	get isComplete(): boolean {
		return this.name.trim() !== '';
	}

	/**
	 * Save it (`saveAs`).
	 *
	 * @returns The member as the server has them now, or `undefined` when nothing was saved.
	 */
	save(api: Api, campaign: string, member: string): Promise<Read<Member> | undefined> {
		return this.saveAs(api, {
			correct: (position, fields) =>
				correctMember(api, campaign, member, { based_on: position, ...fields }),
			wordsIn: ({ name }) => ({ name })
		});
	}
}
