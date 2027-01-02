// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the notebook says once a correction of a campaign met someone else's, of its name, of the
// number of its first session or of both: in the sheet with both versions (view/BothTexts.svelte),
// and in the sheet that corrects them. What it says of an entity is in both-versions.ts.

import type { UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Versions } from '#lib/screen-correction.svelte.ts';

/** Both versions of what the user has to choose about, and what else they corrected. */
type CampaignChoice = NonNullable<UnsavedCampaignCorrection['choice']>;

/** The name, the number of the first session or both, the number as a text. */
type CampaignWords = CampaignChoice['theirs'];

/** The words for what someone else changed meanwhile and what the user typed there, and what else they corrected, which either choice saves. */
export function versionsOfCampaign({ theirs, mine, besides }: CampaignChoice): Versions {
	const about = [
		m.versions_about(),
		besides.name !== undefined && m.versions_name_besides(),
		besides.first_session_number !== undefined && m.versions_number_besides()
	];
	return {
		heading: headingOfChanged(theirs),
		about: about.filter(Boolean).join(' '),
		savedLabel: m.versions_now(),
		saved: versionOf(theirs),
		typed: versionOf(mine),
		add: m.versions_save(),
		leave: m.versions_leave()
	};
}

/** What to say of what someone else changed, each as it is now. */
export function whatChangedOfCampaign({
	name,
	first_session_number: number
}: CampaignWords): string {
	const said = [
		name !== undefined && m.member_name_changed({ name }),
		number !== undefined && m.campaign_number_changed({ number })
	];
	return said.filter(Boolean).join(' ');
}

function headingOfChanged({ name, first_session_number: number }: CampaignWords): string {
	if (number === undefined) return m.versions_name_heading();
	return name === undefined ? m.versions_number_heading() : m.versions_name_number_heading();
}

function versionOf({ name, first_session_number: number }: CampaignWords) {
	return {
		title: name,
		number: number === undefined ? undefined : m.campaign_first_number({ number })
	};
}
