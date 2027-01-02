// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What an address means to a user: #/, #/<a campaign's id>, #/<a campaign's id>/<an entity's id>,
// and #/<an entity's id>, the form of before 30 December 2026. The router cannot tell the second
// from the last (docs/design/reference/sveltekit-hash-navigation.md, Two optional parameters in a
// row); the campaigns the user is part of can. Of any other campaign nothing is asked, so that
// nothing says whether it exists. The roster and Campaign setup, #/<a campaign's id>/roster and
// #/<a campaign's id>/setup, are routes of their own, which have `roster` or `setup` looked up here
// as the last part while there is no such screen to show. No campaign and no entity is ever taken
// for one of those words, since the server gives each a UUID for its id. That holds too of
// `campaigns`, the route at #/campaigns with every campaign of the notebook for an admin, and at
// #/campaigns/<a campaign's id> with one of them: for anyone else, and for an id that no campaign has,
// it is looked up here as the first part, and after a campaign as the last, and names nothing.

import type { Campaign } from '#lib/api/client.ts';

/** The parts of an address as the router gives them, each missing where the address has none. */
export interface Address {
	/** The first part: a campaign, or an entity in the form of before. */
	readonly campaign?: string | undefined;
	readonly entity?: string | undefined;
}

/** Where an address leads a user. */
export interface Place {
	/** The campaign to open: the one the address names, or else the one that opens by itself; none for a user who is part of none, or of archived ones only. */
	readonly campaign: Campaign | undefined;
	/** The id that the address gives for an entity, which that campaign may not have. */
	readonly entity: string | undefined;
	/** Whether the address names the campaign to open. */
	readonly isNamed: boolean;
	/** Whether the address names an entity in a campaign that the user is not part of, so that it leads nowhere. */
	readonly isElsewhere: boolean;
}

/**
 * The campaign that opens where an address names none: the one that was open last if it is in use,
 * or else the newest in use. The newest is the last of the list, since the API promises the order in
 * which they were made (docs/design/api.md, Resources, `/api/campaigns`). When none is in use none opens,
 * also not the one that was open last.
 */
function toOpen(campaigns: readonly Campaign[], last: string | undefined): Campaign | undefined {
	const inUse = campaigns.filter(({ archived }) => !archived);
	return inUse.find(({ id }) => id === last) ?? inUse.at(-1);
}

/**
 * Where an address leads.
 *
 * @param address - What the address names.
 * @param campaigns - Every campaign that the user is part of, in the server's order.
 * @param last - The id of the campaign that the user had open last, if it is known. Only `campaign`
 *     goes by it.
 */
export function placeAt(
	{ campaign: first, entity }: Address,
	campaigns: readonly Campaign[],
	last?: string
): Place {
	const named = campaigns.find(({ id }) => id === first);
	if (named) return { campaign: named, entity, isNamed: true, isElsewhere: false };
	const isElsewhere = entity !== undefined;
	return {
		campaign: toOpen(campaigns, last),
		entity: isElsewhere ? undefined : first,
		isNamed: false,
		isElsewhere
	};
}
