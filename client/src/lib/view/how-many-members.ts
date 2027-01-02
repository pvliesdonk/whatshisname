// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What an admin reads under a campaign's name of who is in it.

import type { CampaignForAdmin } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';

/** How many members in use a campaign has, and that nobody can open it while none of them has a user. */
export function howManyMembers({
	members: count,
	linked_members
}: Pick<CampaignForAdmin, 'members' | 'linked_members'>): string {
	if (count === 0) return m.all_campaigns_no_members();
	if (linked_members === 0)
		return count === 1 ? m.all_campaigns_one_not_linked() : m.all_campaigns_none_linked({ count });
	return count === 1 ? m.all_campaigns_one_member() : m.all_campaigns_members({ count });
}
