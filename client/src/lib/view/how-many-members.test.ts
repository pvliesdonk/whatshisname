// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { howManyMembers } from './how-many-members.ts';

describe('what an admin reads of the members of a campaign', { tags: ['small'] }, () => {
	it.each([
		[5, 3, '5 members'],
		[1, 1, '1 member'],
		[4, 0, '4 members, no user linked: nobody can open it'],
		[1, 0, '1 member, no user linked: nobody can open it'],
		[0, 0, 'No members: nobody can open it']
	])('with %i members, %i of them linked, is "%s"', (members, linked_members, said) => {
		expect(howManyMembers({ members, linked_members })).toBe(said);
	});
});
