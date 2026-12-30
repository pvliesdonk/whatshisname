// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Where the page opens, and in which order it goes there. That the page does so, and that the
// focus comes there, is in page-opening.svelte.test.ts and in the tests of each sheet.

import { afterEach, describe, expect, it } from 'vitest';
import { saltRoad, serving, setArchived } from '../../tests/support/campaign.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { KeptTyped } from './kept-typed.ts';
import { Opening, type OpeningPage } from './opening.svelte.ts';

const user = 'user-zoe';
const position = 'position-1';
const inn = { user, entity: 'inn', title: 'The Bitter Cup' };
/** Is there, in a list that is not shown. */
const well = { user, entity: 'well', title: 'The well sings' };

/** A page at an address, and what it did as it opened, one after the other. */
async function pageAt(entity?: string, instead: Partial<OpeningPage> = {}, notebook = saltRoad()) {
	const { reader } = await readCampaign(serving(notebook));
	const { content } = reader.open;
	if (!content) throw new Error('the campaign was not read');
	const kept = new KeptTyped(() => sessionStorage);
	const at = { entity, user: user as string | undefined, loggedOut: false, isFirst: true };
	const did: string[] = [];
	const opening = new Opening(kept, at, {
		goTo: (to) => {
			did.push(`goes to ${to}, ${opening.hasOpened ? 'open' : 'not open yet'}`);
			at.entity = to;
			return Promise.resolve();
		},
		shown: () => {
			did.push(`waits, ${opening.hasOpened ? 'open' : 'not open yet'}`);
			return Promise.resolve();
		},
		openSheet: (list) => did.push(`opens the sheet for ${list}`),
		correctEntry: ({ entry }) => did.push(`corrects ${entry}`),
		correctEntity: () => did.push('corrects the entity'),
		focusField: () => did.push('focuses the field'),
		choose: () => did.push('chooses'),
		...instead
	});
	return { kept, at, did, opening, goOn: () => opening.goOn(content) };
}

function correctEntry(kept: KeptTyped, place = inn): void {
	const correction = kept.entries.of({ ...place, entry: 'entry-2', session: 2 });
	correction.begin({ position, text: 'Open.' });
	correction.text = 'Burned down.';
}

afterEach(() => {
	sessionStorage.clear();
});

describe('where the page opens', { tags: ['small'] }, () => {
	it('is the panel of the entity written about last, in this order, and once', async () => {
		const { kept, did, goOn } = await pageAt();
		kept.texts.of(inn).text = 'Dark by nine.';

		await Promise.all([goOn(), goOn()]);

		const there = ['goes to inn, not open yet', 'waits, open', 'focuses the field', 'chooses'];
		expect(did).toEqual(there);
		await goOn();
		expect(did).toEqual(there);
	});

	it('is known before the panel shows, in which it goes on only then', async () => {
		const screen = Promise.withResolvers<undefined>();
		const { kept, did, opening, goOn } = await pageAt('inn', { shown: () => screen.promise });
		kept.texts.of(inn).text = 'Dark by nine.';

		const going = goOn();

		expect(opening.hasOpened).toBe(true);
		expect(did).toEqual([]);
		screen.resolve(undefined);
		await going;
		expect(did).toEqual(['focuses the field', 'chooses']);
	});

	it('is the sheet of ＋, for its list, before there is something to choose about it', async () => {
		const { kept, did, goOn } = await pageAt();
		const sheet = kept.sheets.ofUser(user);
		sheet.title = 'The Old Mill';
		sheet.list = 'places';

		await goOn();

		expect(did).toEqual(['opens the sheet for places', 'waits, open', 'chooses']);
	});

	it('is the sheet that corrects an entry', async () => {
		const { kept, did, goOn } = await pageAt('inn');
		correctEntry(kept);

		await goOn();

		expect(did).toEqual(['waits, open', 'corrects entry-2', 'chooses']);
	});

	it('is the sheet that corrects the entity', async () => {
		const { kept, did, goOn } = await pageAt('inn');
		const correction = kept.entities.of(inn);
		correction.begin({ position, title: inn.title, summary: '' });
		correction.summary = 'The only inn.';

		await goOn();

		expect(did).toEqual(['waits, open', 'corrects the entity', 'chooses']);
	});

	it.each([
		['a sheet', (kept: KeptTyped) => (kept.sheets.ofUser(user).title = 'The Old Mill')],
		['a panel', (kept: KeptTyped) => (kept.texts.of(inn).text = 'Dark by nine.')]
	])(
		'is its address in the place of another campaign, with something typed in %s',
		async (_, typeIn) => {
			const { kept, at, did, opening, goOn } = await pageAt();
			at.isFirst = false;
			typeIn(kept);

			await goOn();

			expect(did).toEqual([]);
			expect(opening.hasOpened).toBe(true);
		}
	);

	it('is its address in an archived campaign, whatever is typed there', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		const { kept, did, opening, goOn } = await pageAt(undefined, {}, notebook);
		kept.texts.of(inn).text = 'Dark by nine.';
		kept.sheets.ofUser(user).title = 'The Old Mill';

		await goOn();

		expect(did).toEqual([]);
		expect(opening.hasOpened).toBe(true);
	});

	it('is its address when the user went elsewhere on the way', async () => {
		const { kept, at, did, opening, goOn } = await pageAt(undefined, {
			goTo: () => {
				at.entity = 'ferryman';
				return Promise.resolve();
			}
		});
		kept.texts.of(inn).text = 'Dark by nine.';

		await goOn();

		expect(did).toEqual([]);
		expect(opening.hasOpened).toBe(true);
	});

	it('is the lists when it cannot go to the panel, with no sheet for what waits there', async () => {
		const { kept, did, opening, goOn } = await pageAt(undefined, {
			goTo: () => Promise.reject(new Error('no such page'))
		});
		correctEntry(kept);

		await goOn();

		expect(did).toEqual(['waits, open', 'chooses']);
		expect(opening.hasOpened).toBe(true);
	});

	it('is its address, with no sheet for what is typed about an entity there without a panel', async () => {
		const { kept, did, opening, goOn } = await pageAt('well');
		correctEntry(kept, well);

		await goOn();

		expect(did).toEqual([]);
		expect(opening.hasOpened).toBe(true);
	});

	it('has no sheet for what a user typed who logs out before it shows', async () => {
		const { kept, at, did, goOn } = await pageAt('inn', {
			shown: () => {
				at.user = undefined;
				return Promise.resolve();
			}
		});
		correctEntry(kept);

		await goOn();

		expect(did).not.toContain('corrects entry-2');
	});
});
