// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the sheet with both versions (view/BothTexts.svelte) says and shows once an earlier try
// did arrive, of a text or of an entity, and once a correction of an entity met someone else's.
// What it says of a correction of an entry is entry-versions.ts's.

import type { EntityFields } from '#lib/api/client.ts';
import type { CorrectionChoice } from '#lib/correction.svelte.ts';
import type { TextChoice } from '#lib/journal.svelte.ts';
import type { EntityChoice, EntityContent } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { nameOfList, type ListsAndEntities } from '#lib/shown-campaign.svelte.ts';

/**
 * The words for a text of which an earlier try is in a journal, with what that has. The text that
 * is typed is not here: the sheet has it in a field.
 *
 * @param title - The title of the entity whose journal it is.
 */
export function versionsOfText({ saved, isSame }: TextChoice, title: string) {
	return {
		heading: m.both_heading(),
		about: m.both_about_text({ title }),
		savedLabel: m.both_in_journal(),
		saved: saved === undefined ? undefined : { text: saved },
		notKnown: m.both_text_not_known(),
		isSame,
		add: m.both_add_text()
	};
}

/**
 * The words for an entity of which an earlier try is in the notebook, with what that added and
 * what is typed now.
 *
 * @param typed - What is typed in the sheet of ＋, while it is open.
 * @param campaign - The campaign as the page shows it, for the names of the lists.
 */
export function versionsOfEntity(
	{ title, saved, isSame }: EntityChoice,
	typed: EntityContent | undefined,
	campaign: ListsAndEntities | undefined
) {
	return {
		heading: m.both_heading(),
		about: m.both_about_entity({ title }),
		savedLabel: m.both_in_notebook(),
		saved: saved && versionOf(saved, campaign),
		notKnown: m.both_entity_not_known(),
		typed: typed && versionOf(typed, campaign),
		isSame,
		add: m.both_add_entity()
	};
}

/** The words for what someone else changed meanwhile and what the user typed there, and what else they corrected, which either choice saves. */
export function versionsOfCorrection({ theirs, mine, besides }: CorrectionChoice) {
	const about = [
		m.versions_about(),
		besides.title !== undefined && m.versions_title_besides(),
		besides.summary !== undefined && m.versions_summary_besides()
	];
	return {
		heading: headingOfChanged(theirs),
		about: about.filter(Boolean).join(' '),
		savedLabel: m.versions_now(),
		saved: versionOfFields(theirs),
		typed: versionOfFields(mine),
		add: m.versions_save(),
		leave: m.versions_leave()
	};
}

/** An entity's content as the user reads it, without a list that the page does not show. */
function versionOf({ title, list, entry }: EntityContent, campaign: ListsAndEntities | undefined) {
	return { title, list: nameOfList(campaign, list), text: entry };
}

function headingOfChanged({ title, summary }: EntityFields): string {
	if (title === undefined) return m.versions_summary_heading();
	return summary === undefined ? m.versions_title_heading() : m.versions_both_heading();
}

/** An entity's title, its summary or both as the user reads them, one without a summary too. */
function versionOfFields({ title, summary }: EntityFields) {
	return { title, summary: summary === '' ? m.versions_no_summary() : summary };
}
