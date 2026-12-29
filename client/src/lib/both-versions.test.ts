// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { saltRoad, serving } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { versionsOfCorrection, versionsOfEntity, versionsOfText } from './both-versions.ts';
import { m } from './paraglide/messages.js';

describe('what the sheet with both versions says', { tags: ['small'] }, () => {
	describe('of a text of which an earlier try did arrive', () => {
		it('is in whose journal it is, with the words that arrived', () => {
			const said = versionsOfText({ saved: 'Dark by nine.', isSame: false }, 'The Bitter Cup');

			expect(said).toMatchObject({
				heading: m.both_heading(),
				about: m.both_about_text({ title: 'The Bitter Cup' }),
				savedLabel: m.both_in_journal(),
				saved: { text: 'Dark by nine.' },
				isSame: false,
				add: m.both_add_text()
			});
		});

		it('is that the words are not known any more when this browser did not keep them', () => {
			const said = versionsOfText({ saved: undefined, isSame: false }, 'The Bitter Cup');

			expect(said.saved).toBeUndefined();
			expect(said.notKnown).toBe(m.both_text_not_known());
		});

		it('is that nothing is left to choose when just that is typed', () => {
			const said = versionsOfText({ saved: 'Dark by nine.', isSame: true }, 'The Bitter Cup');

			expect(said.isSame).toBe(true);
		});
	});

	describe('of an entity of which an earlier try did arrive', () => {
		/** The campaign as the page shows it, which has no list that is archived. */
		const campaign = async () => (await readCampaign(serving(saltRoad()))).shown.content;
		const mill = { title: 'The Old Mill', list: 'places', entry: 'Empty.' };
		const older = { title: 'The Older Mill', list: 'quests', entry: 'Empty again.' };

		it('names it by the title it was added with, and shows each version with its list and first entry', async () => {
			const said = versionsOfEntity(
				{ title: 'The Old Mill', saved: mill, isSame: false },
				older,
				await campaign()
			);

			expect(said).toMatchObject({
				heading: m.both_heading(),
				about: m.both_about_entity({ title: 'The Old Mill' }),
				savedLabel: m.both_in_notebook(),
				saved: { title: 'The Old Mill', list: 'Places', text: 'Empty.' },
				typed: { title: 'The Older Mill', list: 'Quests', text: 'Empty again.' },
				isSame: false,
				add: m.both_add_entity()
			});
		});

		it('leaves out a list that the page does not show, and keeps the rest', async () => {
			const said = versionsOfEntity(
				{ title: 'The Old Mill', saved: { ...mill, list: 'rumours' }, isSame: false },
				older,
				await campaign()
			);

			expect(said.saved).toEqual({ title: 'The Old Mill', list: undefined, text: 'Empty.' });
			expect(said.typed?.list).toBe('Quests');
		});

		it('is its title alone when this browser did not keep what else was added', async () => {
			const said = versionsOfEntity(
				{ title: 'The Old Mill', saved: undefined, isSame: false },
				older,
				await campaign()
			);

			expect(said.about).toBe(m.both_about_entity({ title: 'The Old Mill' }));
			expect(said.saved).toBeUndefined();
			expect(said.notKnown).toBe(m.both_entity_not_known());
		});

		it('is that nothing is left to choose when just that is typed', async () => {
			const said = versionsOfEntity(
				{ title: 'The Old Mill', saved: mill, isSame: true },
				mill,
				await campaign()
			);

			expect(said.isSame).toBe(true);
		});
	});

	describe('of a correction that met another', () => {
		it.each([
			[
				'title',
				{ title: 'The Better Cup' },
				{ title: 'The Bitter Mug' },
				m.versions_title_heading()
			],
			[
				'summary',
				{ summary: 'Rebuilt.' },
				{ summary: 'Burned down.' },
				m.versions_summary_heading()
			],
			[
				'title and summary',
				{ title: 'The Better Cup', summary: 'Rebuilt.' },
				{ title: 'The Bitter Mug', summary: 'Burned down.' },
				m.versions_both_heading()
			]
		])(
			'is that the %s changed, with what is there now and what is typed',
			(_, theirs, mine, heading) => {
				const said = versionsOfCorrection({ theirs, mine, besides: {} });

				expect(said).toMatchObject({
					heading,
					about: m.versions_about(),
					savedLabel: m.versions_now(),
					add: m.versions_save(),
					leave: m.versions_leave()
				});
				expect([said.saved, said.typed]).toEqual([theirs, mine]);
			}
		);

		it.each([
			['what is there now', { theirs: '', mine: 'Burned down.' }, 'saved'],
			['what is typed', { theirs: 'Rebuilt.', mine: '' }, 'typed']
		] as const)(
			'says of a summary without words that there is none, in %s',
			(_, summary, version) => {
				const said = versionsOfCorrection({
					theirs: { title: 'The Better Cup', summary: summary.theirs },
					mine: { title: 'The Bitter Mug', summary: summary.mine },
					besides: {}
				});

				expect(said.heading).toBe(m.versions_both_heading());
				expect(said[version].summary).toBe(m.versions_no_summary());
			}
		);

		it.each([
			[
				'title',
				{
					theirs: { summary: 'Rebuilt.' },
					mine: { summary: 'Sold.' },
					besides: { title: 'The Mug' }
				},
				() => m.versions_title_besides()
			],
			[
				'summary, also one they removed,',
				{ theirs: { title: 'The Cup' }, mine: { title: 'The Mug' }, besides: { summary: '' } },
				() => m.versions_summary_besides()
			]
		])('names the %s they corrected too, which either choice saves', (_, choice, besides) => {
			expect(versionsOfCorrection(choice).about).toBe(`${m.versions_about()} ${besides()}`);
		});
	});
});
