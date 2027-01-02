// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a list's name, and of whether it has a checkbox, that a user makes and that is
// not saved yet. It is kept in the browser until the server has it (`kept-texts.svelte.ts`). What
// it has in common with every correction is in `unsaved-fields.svelte.ts`, where each field is a
// text: the checkbox is one of two words there, and true or false everywhere else.

import {
	correctList,
	type Api,
	type CorrectListFailure,
	type List,
	type ListFields,
	type Read
} from '#lib/api/client.ts';
import { isSameName } from '#lib/new-list.svelte.ts';
import {
	UnsavedFields,
	type FieldsAsTyped,
	type FieldsKeeper,
	type Start
} from '#lib/unsaved-fields.svelte.ts';

/** What can be corrected of a list in its sheet. */
export const LIST_FIELDS = ['name', 'has_checkbox'] as const;

type ListField = (typeof LIST_FIELDS)[number];

/** Some of what is corrected of a list, the checkbox as a word too. */
type ListWords = Partial<Readonly<Record<ListField, string>>>;

/** What the correction of a list needs to go on after the page is gone. */
export type ListCorrectionAsTyped = FieldsAsTyped<ListField>;

/** The words for whether a list has a checkbox. */
const [WITH_CHECKBOX, WITHOUT_CHECKBOX] = ['true', 'false'];

const checkboxWord = (hasCheckbox: boolean) => (hasCheckbox ? WITH_CHECKBOX : WITHOUT_CHECKBOX);

/** Whether a value is one of the two words for a checkbox. */
export const isCheckboxWord = (value: unknown): boolean =>
	value === WITH_CHECKBOX || value === WITHOUT_CHECKBOX;

/** Both fields as words. */
function wordsIn({ name, has_checkbox }: Pick<List, ListField>): Required<ListWords> {
	return { name, has_checkbox: checkboxWord(has_checkbox) };
}

/**
 * What a user starts from who corrects a list as they read it.
 *
 * @param list - The list.
 * @param position - The position of the read of the lists that it is from.
 */
export function startOfList(list: Pick<List, ListField>, position: string): Start<ListField> {
	return { position, ...wordsIn(list) };
}

/** The fields to send, with the checkbox as true or false. */
function toSend({ name, has_checkbox: word }: ListWords): ListFields {
	return {
		...(name === undefined ? {} : { name }),
		...(word === undefined ? {} : { has_checkbox: word === WITH_CHECKBOX })
	};
}

/** The fields that someone else changed, with the checkbox as a word. */
function changedWords({ name, has_checkbox: hasCheckbox }: ListFields): ListWords {
	return {
		...(name === undefined ? {} : { name }),
		...(hasCheckbox === undefined ? {} : { has_checkbox: checkboxWord(hasCheckbox) })
	};
}

/** What a user corrects of a list, its name and whether it has a checkbox, and what became of saving it. */
export class UnsavedListCorrection extends UnsavedFields<
	ListField,
	'no-such-list',
	List,
	Extract<CorrectListFailure, { reason: 'list-name-taken' }>
> {
	/**
	 * @param keeper - Keeps what is typed, at each input; without one it goes with the page.
	 * @param typed - What was kept, to go on from.
	 */
	constructor(keeper?: FieldsKeeper<ListField>, typed?: ListCorrectionAsTyped) {
		super(LIST_FIELDS, keeper, typed);
	}

	/** The name, as it is typed. */
	get name(): string {
		return this.words.name;
	}

	set name(name: string) {
		this.type('name', name);
	}

	/** Whether the entities of the list have a checkbox. */
	get hasCheckbox(): boolean {
		return this.words.has_checkbox === WITH_CHECKBOX;
	}

	set hasCheckbox(hasCheckbox: boolean) {
		this.type('has_checkbox', checkboxWord(hasCheckbox));
	}

	/** Whether it can be saved: blanks are no name. */
	get isComplete(): boolean {
		return this.name.trim() !== '';
	}

	/** Whether a next save tries the same again: also for a list that is not there, which here is the one to correct and not one to choose anew. */
	override get retries(): boolean {
		return super.retries || (this.tried && this.problem?.reason === 'no-such-list');
	}

	/** That another list has the name is over once another name is typed. */
	protected override isProblemOver(): boolean {
		const { problem } = this;
		return problem?.reason === 'list-name-taken' && !isSameName(problem.list.name, this.name);
	}

	/**
	 * Save it (`saveAs`).
	 *
	 * @returns The list as the server has it now, or `undefined` when nothing was saved.
	 */
	save(api: Api, campaign: string, list: string): Promise<Read<List> | undefined> {
		return this.saveAs(api, {
			correct: async (position, fields) => {
				const answer = await correctList(api, campaign, list, {
					based_on: position,
					...toSend(fields)
				});
				return 'now' in answer ? { ...answer, now: changedWords(answer.now) } : answer;
			},
			wordsIn
		});
	}
}
