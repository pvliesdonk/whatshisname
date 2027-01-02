// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The page that comes back after another screen, or another campaign, took its place: what was
// typed is there, nothing opens by itself, and a save that was under way shows once it has ended.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	correct,
	leaveForLowTide,
	losingFirstAnswer,
	saltRoad,
	serving,
	servingBoth,
	setArchived
} from '../../../../tests/support/campaign.ts';
import {
	inSaltRoad,
	leaveForAddress,
	navigation,
	type Place
} from '../../../../tests/support/navigation.ts';
import {
	answered,
	bothTexts,
	chooseToChange,
	keptKeys,
	renderWith,
	returnToThePage,
	settled,
	withJournal
} from '../../../../tests/support/page.ts';
import { sheet, tapPlus, title } from '../../../../tests/support/page-adding.ts';
import {
	field,
	journal,
	press,
	setUpWriting,
	tearDownWriting,
	type,
	write
} from '../../../../tests/support/page-writing.ts';
import { refused } from '../../../../tests/support/storage.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const lists = () => screen.findByRole('link', { name: 'Find the ferryman' });
const panel = () => screen.findByRole('article', { name: 'The Bitter Cup' });

/**
 * The page of the Salt Road at an address in it, for a user who is part of Low Tide too, and what
 * is asked of the server; changes wait for `until`, or for what `hold` is given from then on.
 */
function openSaltRoad(entity?: string, until?: Promise<undefined>) {
	let held = until;
	const hold = (promise: Promise<undefined>) => {
		held = promise;
	};
	const [notebook, lowTide] = [withJournal(), saltRoad()];
	leaveForLowTide(lowTide);
	const asked: string[] = [];
	const server = servingBoth(notebook, lowTide, (path, { method }) => {
		asked.push(`${method} ${path}`);
		return undefined;
	});
	vi.stubGlobal('fetch', async (request: Request) => {
		if (request.method !== 'GET') await held;
		return server(request);
	});
	const { rerender } = renderWith(answered, undefined, inSaltRoad(entity));
	/** Follows a link to an address, or the browser's Back. */
	const stepTo = async (params: Place['params']) => {
		leaveForAddress(params);
		await rerender({ params, isAway: false });
	};
	/** Goes to another screen of the Salt Road. */
	const leave = async () => {
		leaveForAddress(inSaltRoad());
		await rerender({ params: inSaltRoad(), isAway: true });
		expect(screen.queryByRole('main')).toBeNull();
	};
	return { asked, hold, leave, lowTide, notebook, stepTo };
}

describe('the page that comes back', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	it('has a text that was typed in it, in a browser that keeps nothing', async () => {
		vi.stubGlobal('localStorage', { getItem: refused, setItem: refused, removeItem: refused });
		const { leave, stepTo } = openSaltRoad('inn');
		await type('Dark by nine.');

		await leave();
		await stepTo(inSaltRoad('inn'));

		expect((await field()).value).toBe('Dark by nine.');
	});

	it.each([
		['a text in a panel', async () => type('Dark by nine.'), 'The Bitter Cup'],
		[
			'the sheet of ＋',
			async () => {
				await tapPlus();
				await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
			},
			'The Old Mill'
		]
	])('names %s on its lists and does not open on it', async (_, typeThere, name) => {
		const { leave, stepTo } = openSaltRoad('inn');
		await panel();
		await typeThere();

		await leave();
		await stepTo(inSaltRoad());

		await screen.findByText(new RegExp(`“${name}” is not saved`));
		await settled();
		expect(navigation.goto).not.toHaveBeenCalled();
		expect(screen.queryByRole('article')).toBeNull();
		expect(sheet()).toBeNull();
	});

	it('does not open on a text once a user who was put out is back in the campaign', async () => {
		const { leave, lowTide, notebook, stepTo } = openSaltRoad('inn');
		await type('Dark by nine.');
		const { campaigns } = notebook;
		notebook.campaigns = [];
		lowTide.campaigns = [];
		returnToThePage();
		await screen.findByText(m.in_no_campaign());
		await leave();
		await stepTo(inSaltRoad());
		await screen.findByText(m.in_no_campaign());

		notebook.campaigns = campaigns;
		returnToThePage();

		await screen.findByText(m.text_not_saved({ title: 'The Bitter Cup' }));
		await settled();
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it.each([
		['main, with its lists', undefined, () => screen.getByRole('main')],
		['the panel at its address', 'inn', () => screen.getByRole('article')]
	])('gives focus to %s', async (_, entity, focused) => {
		const { leave, stepTo } = openSaltRoad();
		await lists();

		await leave();
		await stepTo(inSaltRoad(entity));

		await lists();
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(focused());
		});
	});

	it('gives focus to main, with the list of archived campaigns', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		vi.stubGlobal('fetch', serving(notebook));
		const { rerender } = renderWith(answered, undefined, {});
		await screen.findByRole('region', { name: m.none_in_use() });

		await rerender({ isAway: true });
		await rerender({ isAway: false });

		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('main'));
		});
	});

	it('shows an entity whose save ended while another screen was there', async () => {
		const held = Promise.withResolvers<undefined>();
		const { leave, stepTo } = openSaltRoad(undefined, held.promise);
		await tapPlus();
		await fireEvent.input(title(), { target: { value: 'The Old Mill' } });
		await press(m.sheet_add());
		await leave();

		held.resolve(undefined);
		await vi.waitFor(() => {
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		await stepTo(inSaltRoad());

		expect(await screen.findByRole('radio', { name: /Quests/ })).toBeTruthy();
		expect(screen.getByRole('link', { name: 'The Old Mill', hidden: true })).toBeTruthy();
		expect(screen.queryByText(m.entity_not_saved({ title: 'The Old Mill' }))).toBeNull();
	});

	it.each([
		['another screen', async ({ leave }: ReturnType<typeof openSaltRoad>) => leave()],
		[
			'another campaign',
			async ({ stepTo }: ReturnType<typeof openSaltRoad>) => {
				await stepTo({ campaign: 'low-tide' });
				await screen.findByRole('link', { name: 'The dark lighthouse' });
			}
		]
	])('shows a text whose save ends after it is back from %s', async (_, goThere) => {
		const held = Promise.withResolvers<undefined>();
		const page = openSaltRoad('inn', held.promise);
		await field();
		await write('Dark by nine.');
		await goThere(page);
		await page.stepTo(inSaltRoad('inn'));
		expect((await field()).value).toBe('Dark by nine.');
		await vi.waitFor(() => {
			expect(journal().getByText('Closed for the flood.')).toBeTruthy();
		});
		expect(journal().queryByText(/Dark by nine/)).toBeNull();

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(journal().getByText(/Dark by nine/)).toBeTruthy();
		});
		expect((await field()).value).toBe('');
	});

	type Page = ReturnType<typeof openSaltRoad>;
	/** A change up to the tap that sends it, that tap, and what then shows on the page. */
	type Change = [
		what: string,
		prepare: (page: Page) => Promise<unknown>,
		send: () => Promise<unknown>,
		shown: () => Promise<unknown>
	];
	/** Corrects the inn's title and summary after someone else gave it another title, up to the choice between both. */
	async function correctToo({ notebook }: Page): Promise<void> {
		await chooseToChange();
		await fireEvent.input(title(), { target: { value: 'The Sweet Cup' } });
		await fireEvent.input(screen.getByLabelText(m.correct_summary()), {
			target: { value: 'Burned down.' }
		});
		correct(notebook, 'inn', { title: 'The Sour Cup' });
		await press(m.correct_save());
		await screen.findByRole('button', { name: m.versions_save() });
	}
	const headed = (name: string) => () => screen.findByRole('heading', { level: 1, name });

	it.each<Change>([
		[
			'a correction of a title',
			async () => {
				await chooseToChange();
				await fireEvent.input(title(), { target: { value: 'The Sweet Cup' } });
			},
			() => press(m.correct_save()),
			headed('The Sweet Cup')
		],
		[
			'their own version, chosen over that of someone else,',
			correctToo,
			() => press(m.versions_save()),
			headed('The Sweet Cup')
		],
		[
			'the summary they corrected too, with the title of someone else,',
			correctToo,
			() => press(m.versions_leave()),
			async () => within(await screen.findByRole('article')).findByText('Burned down.')
		],
		[
			'a move',
			async () =>
				// The menu, a popover, which jsdom does not show.
				fireEvent.click(screen.getByRole('button', { name: m.move_heading(), hidden: true })),
			async () => fireEvent.click(await screen.findByRole('button', { name: 'Quests' })),
			async () => within(await panel()).findByText('Quests')
		],
		[
			'a start of a session',
			async () => {
				await press(m.session_name({ number: 2 }));
				await press(m.session_start({ number: 3 }));
			},
			() => press(m.session_start({ number: 3 })),
			() => screen.findByRole('button', { name: m.session_name({ number: 3 }), hidden: true })
		],
		[
			'the campaign brought back',
			async ({ notebook }) => {
				setArchived(notebook, true);
				returnToThePage();
				await within(await panel()).findByRole('button', { name: m.campaign_bring_back() });
			},
			async () =>
				fireEvent.click(
					within(await panel()).getByRole('button', { name: m.campaign_bring_back() })
				),
			field
		]
	])('shows %s that ends after it is back', async (_, prepare, send, shown) => {
		const held = Promise.withResolvers<undefined>();
		const page = openSaltRoad('inn');
		await field();
		await prepare(page);
		page.hold(held.promise);
		await send();
		await page.leave();
		await page.stepTo(inSaltRoad('inn'));
		await screen.findByRole('article');
		await settled();
		page.asked.length = 0;

		held.resolve(undefined);

		expect(await shown()).toBeTruthy();
		await settled();
		expect(page.asked.filter((each) => each === 'GET /api/campaigns')).toHaveLength(1);
	});

	/** Taps ＋ if its sheet is not open, and saves an entity with this title from it. */
	async function saveNamed(name: string): Promise<void> {
		const isAgain = sheet() !== null;
		if (!isAgain) await tapPlus();
		await fireEvent.input(title(), { target: { value: name } });
		await press(isAgain ? m.sheet_retry() : m.sheet_add());
	}

	it.each([
		{
			what: 'a text',
			entity: 'inn',
			save: write,
			first: 'Dark by nine.',
			changed: 'Dark by ten.',
			addMine: m.both_add_text,
			shown: () => within(screen.getByRole('article')).findByText('Dark by ten.')
		},
		{
			what: 'an entity',
			entity: undefined,
			save: saveNamed,
			first: 'The Old Mill',
			changed: 'The Older Mill',
			addMine: m.both_add_entity,
			shown: () => screen.findByRole('link', { name: 'The Older Mill', hidden: true })
		}
	])(
		'shows $what added beside what an earlier try saved, which ends after it is back',
		async ({ entity, save, first, changed, addMine, shown }) => {
			const server = losingFirstAnswer(withJournal());
			let waitsFor = Promise.resolve<undefined>(undefined);
			vi.stubGlobal('fetch', async (request: Request) => {
				if (request.method !== 'GET') await waitsFor;
				return server(request);
			});
			const { rerender } = renderWith(answered, undefined, inSaltRoad(entity));
			await lists();
			if (entity !== undefined) await field();
			await save(first);
			await screen.findByRole('alert');
			await save(changed);
			await bothTexts();
			const held = Promise.withResolvers<undefined>();
			waitsFor = held.promise;
			await press(addMine());
			await rerender({ isAway: true });
			await rerender({ isAway: false });
			await lists();
			await settled();

			held.resolve(undefined);

			expect(await shown()).toBeTruthy();
		}
	);

	it('has nothing read for a save that ends after the login has', async () => {
		const held = Promise.withResolvers<undefined>();
		const { asked, leave } = openSaltRoad('inn', held.promise);
		await field();
		await write('Dark by nine.');
		await leave();
		login.ended = true;
		asked.length = 0;

		held.resolve(undefined);

		await vi.waitFor(() => {
			expect(keptKeys()).toEqual([]);
		});
		await settled();
		expect(asked.filter((each) => each.startsWith('GET'))).toEqual([]);
	});
});
