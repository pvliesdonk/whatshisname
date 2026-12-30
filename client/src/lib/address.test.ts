// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { withLowTide } from '../../tests/support/campaign.ts';
import { placeAt } from './address.ts';

const { campaigns } = withLowTide();

describe('placeAt', { tags: ['small'] }, () => {
	const at = (id: string) => campaigns.find((each) => each.id === id);

	it.each([
		['the front page', {}, { campaign: at('salt-road'), isNamed: false, isElsewhere: false }],
		[
			'a campaign',
			{ campaign: 'low-tide' },
			{ campaign: at('low-tide'), isNamed: true, isElsewhere: false }
		],
		[
			'an entity in a campaign',
			{ campaign: 'low-tide', entity: 'inn' },
			{ campaign: at('low-tide'), entity: 'inn', isNamed: true, isElsewhere: false }
		],
		[
			'no campaign of the user, by one part',
			{ campaign: 'inn' },
			{ campaign: at('salt-road'), entity: 'inn', isNamed: false, isElsewhere: false }
		],
		[
			'an entity in no campaign of the user',
			{ campaign: 'gone', entity: 'inn' },
			{ campaign: at('salt-road'), isNamed: false, isElsewhere: true }
		]
	])('leads from the address of %s', (_, address, place) => {
		expect(placeAt(address, campaigns)).toEqual(place);
	});

	it('leads a user who is part of none to no campaign', () => {
		expect(placeAt({ campaign: 'salt-road' }, []).campaign).toBeUndefined();
	});
});
