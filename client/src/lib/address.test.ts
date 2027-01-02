// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { withLowTide } from '../../tests/support/campaign.ts';
import { placeAt } from './address.ts';

const { campaigns } = withLowTide();

describe('placeAt', { tags: ['small'] }, () => {
	const at = (id: string) => campaigns.find((each) => each.id === id);

	it.each([
		['the front page', {}, { campaign: at('low-tide'), isNamed: false, isElsewhere: false }],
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
			{ campaign: at('low-tide'), entity: 'inn', isNamed: false, isElsewhere: false }
		],
		[
			'an entity in no campaign of the user',
			{ campaign: 'gone', entity: 'inn' },
			{ campaign: at('low-tide'), isNamed: false, isElsewhere: true }
		]
	])('leads from the address of %s', (_, address, place) => {
		expect(placeAt(address, campaigns)).toEqual(place);
	});

	describe('where it names no campaign', () => {
		const [saltRoad, lowTide] = campaigns;
		if (!saltRoad || !lowTide) throw new Error('there are no two campaigns');
		const archived = { ...lowTide, id: 'karst', archived: true };
		const all = [saltRoad, lowTide, archived];

		it.each([
			['the one that was open last', 'salt-road', 'salt-road'],
			['the newest in use, when none is known to have been open', undefined, 'low-tide'],
			['the newest in use, when the one that was open last is archived', 'karst', 'low-tide'],
			['the newest in use, when the one that was open last is gone', 'gone', 'low-tide']
		])('leads to %s', (_, last, id) => {
			expect(placeAt({}, all, last).campaign?.id).toBe(id);
			expect(placeAt({ campaign: 'gone', entity: 'inn' }, all, last).campaign?.id).toBe(id);
		});

		it('leads to none while none is in use, also when one of them was open last', () => {
			const none = [{ ...saltRoad, archived: true }, archived];

			expect(placeAt({}, none, 'karst').campaign).toBeUndefined();
		});
	});

	it('leads to the campaign it names, also an archived one while another was open last', () => {
		const [archived, inUse] = campaigns.map((each, at) => ({ ...each, archived: at === 0 }));
		if (!archived || !inUse) throw new Error('there are no two campaigns');

		expect(placeAt({ campaign: archived.id }, [archived, inUse], inUse.id).campaign).toBe(archived);
	});

	it('leads a user who is part of none to no campaign', () => {
		expect(placeAt({ campaign: 'salt-road' }, []).campaign).toBeUndefined();
	});
});
