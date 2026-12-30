// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What an address means to a user: #/, #/<a campaign's id>, #/<a campaign's id>/<an entity's id>,
// and #/<an entity's id>, the form of before 30 December 2026. The router cannot tell the second
// from the last (docs/design/reference/sveltekit-hash-navigation.md, Two optional parameters in a
// row); the campaigns the user is part of can. Of any other campaign nothing is asked, so that
// nothing says whether it exists.

import type { Campaign } from '#lib/api/client.ts';

/** The parts of an address as the router gives them, each missing where the address has none. */
export interface Address {
	/** The first part: a campaign, or an entity in the form of before. */
	readonly campaign?: string | undefined;
	readonly entity?: string | undefined;
}

/** Where an address leads a user. */
export interface Place {
	/** The campaign to open: the one the address names or else the user's first; none for a user who is part of none. */
	readonly campaign: Campaign | undefined;
	/** The id that the address gives for an entity, which that campaign may not have. */
	readonly entity: string | undefined;
	/** Whether the address names the campaign to open. */
	readonly isNamed: boolean;
	/** Whether the address names an entity in a campaign that the user is not part of, so that it leads nowhere. */
	readonly isElsewhere: boolean;
}

/**
 * Where an address leads.
 *
 * @param address - What the address names.
 * @param campaigns - Every campaign that the user is part of, in the server's order.
 */
export function placeAt(
	{ campaign: first, entity }: Address,
	campaigns: readonly Campaign[]
): Place {
	const named = campaigns.find(({ id }) => id === first);
	if (named) return { campaign: named, entity, isNamed: true, isElsewhere: false };
	const isElsewhere = entity !== undefined;
	return {
		campaign: campaigns[0],
		entity: isElsewhere ? undefined : first,
		isNamed: false,
		isElsewhere
	};
}
