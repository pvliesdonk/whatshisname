// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The correction of a campaign's name and of the number of its first session, as it is saved and
// as it is kept. What holds for every correction is in correction.test.ts and
// kept-corrections.test.ts, and for every kept text in kept-texts.test.ts; here is what the number
// adds to that, and that a campaign's goes the same way, once for each user and campaign.

import { afterEach, describe, expect, it } from 'vitest';
import {
	POSITIONS,
	logInAsJoost,
	nameCampaign,
	renumber,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { losingAnswers } from '../../tests/support/losing-answers.ts';
import { noSuchCampaign } from '../../tests/support/problems.ts';
import { FakeWindow } from '../../tests/support/storage.ts';
import type { CorrectedCampaign } from './api/client.ts';
import { startOfCampaign, type UnsavedCampaignCorrection } from './campaign-correction.svelte.ts';
import { KeptCampaigns } from './kept-campaigns.svelte.ts';
import { KeptTyped } from './kept-typed.ts';

const KEY = 'whatshisname.salt-road.setup.user-zoe';
const place = { user: 'user-zoe', title: 'The Salt Road' };
const start = { position: POSITIONS.campaigns, name: 'The Salt Road', first_session_number: '1' };

/** A page loaded now, on what the browser keeps: Node's own in-memory sessionStorage. */
const loaded = (campaign = 'salt-road') => new KeptTyped(() => sessionStorage, campaign);
/** What Zoë finds as she opens the campaign's name and first number in a page. */
function open(page = loaded()): UnsavedCampaignCorrection {
	const correction = page.setup.of(place);
	correction.begin(start);
	return correction;
}
/** Types a name, a number or both, and gives the correction. */
function typeIn({ name, number }: { name?: string; number?: string }): UnsavedCampaignCorrection {
	const correction = open();
	if (name !== undefined) correction.name = name;
	if (number !== undefined) correction.firstSessionNumber = number;
	return correction;
}

/** What saves a correction on a server, with each that was sent there; the answers to the first few are lost. */
function asking(server: (request: Request) => Promise<Response>, lost = 0) {
	const { api, sent } = losingAnswers(server, lost);
	const save = (correction: UnsavedCampaignCorrection) => correction.save(api, 'salt-road');
	return { sent, save };
}
const to = (notebook: Notebook, lost?: number) => asking(serving(notebook), lost);
/** The campaign's name and the number of its first session, as the server has them. */
const settingsOf = ({ campaigns: [campaign] }: Notebook) => [
	campaign?.name,
	campaign?.first_session_number
];

afterEach(() => {
	sessionStorage.clear();
});

describe("the correction of a campaign's name and first number", { tags: ['small'] }, () => {
	it.each([
		['the name', { name: 'The Salt Way ' }, { name: 'The Salt Way ' }],
		['the number, as a number', { number: ' 07' }, { first_session_number: 7 }],
		['both', { name: 'Salt', number: '0' }, { name: 'Salt', first_session_number: 0 }]
	])('sends only what was changed, and leaves nothing: %s', async (_, typed, fields) => {
		const notebook = saltRoad();
		const { sent, save } = to(notebook);
		const correction = typeIn(typed);

		const saved = await save(correction);

		expect(sent).toEqual([{ based_on: POSITIONS.campaigns, ...fields }]);
		expect(saved?.data).toMatchObject({ id: 'salt-road', ...fields });
		expect(notebook.campaigns[0]).toMatchObject(fields);
		expect(correction.isBlank).toBe(true);
		expect(correction.firstSessionNumber).toBe(String(settingsOf(notebook)[1]));
		expect(sessionStorage).toHaveLength(0);
	});

	it.each(['01', ' 1', '1 '])(
		'corrects nothing with the same number typed as “%s”',
		async (typed) => {
			const { sent, save } = to(saltRoad());
			const correction = typeIn({ number: typed });

			expect(await save(correction)).toBeUndefined();

			expect([sent, correction.isBlank]).toEqual([[], true]);
			expect(correction.firstSessionNumber).toBe(typed);
			expect(sessionStorage).toHaveLength(0);
		}
	);

	it.each(['', '1.5', '-1', '1e3', '+3', '1 2', '1000001', 'three'])(
		'never sends “%s” as a number, nor the name beside it, and keeps both as they were typed',
		async (typed) => {
			const { sent, save } = to(saltRoad());
			const correction = typeIn({ name: 'The Salt Way', number: typed });

			expect(await save(correction)).toBeUndefined();

			expect([sent, correction.isComplete]).toEqual([[], false]);
			const later = open();
			expect([later.name, later.firstSessionNumber]).toEqual(['The Salt Way', typed]);
		}
	);

	it('takes the highest number that the server takes', () => {
		expect(typeIn({ number: '1000000' }).isComplete).toBe(true);
	});

	it('sends no name of blanks, nor the number beside it', async () => {
		const { sent, save } = to(saltRoad());

		await save(typeIn({ name: ' ', number: '3' }));

		expect(sent).toEqual([]);
	});

	describe('when someone else changed something meanwhile', () => {
		it.each([
			[
				'the name',
				(notebook: Notebook) => {
					nameCampaign(notebook, 'Low Tide');
				},
				{
					theirs: { name: 'Low Tide' },
					mine: { name: 'Salt' },
					besides: { first_session_number: '3' }
				},
				['Low Tide', 1],
				['Low Tide', 3]
			],
			[
				'the number',
				(notebook: Notebook) => {
					renumber(notebook, 4);
				},
				{
					theirs: { first_session_number: '4' },
					mine: { first_session_number: '3' },
					besides: { name: 'Salt' }
				},
				['The Salt Road', 4],
				['Salt', 4]
			],
			[
				'both',
				(notebook: Notebook) => {
					nameCampaign(notebook, 'Low Tide');
					renumber(notebook, 4);
				},
				{
					theirs: { name: 'Low Tide', first_session_number: '4' },
					mine: { name: 'Salt', first_session_number: '3' },
					besides: {}
				},
				['Low Tide', 4],
				['Low Tide', 4]
			]
		])(
			'saves neither field before the user chose, also after a reload: %s',
			async (_, change, choice, untouched, withTheirs) => {
				const notebook = saltRoad();
				change(notebook);
				const { save } = to(notebook);

				await save(typeIn({ name: 'Salt', number: '03' }));

				expect(settingsOf(notebook)).toEqual(untouched);
				const kept = sessionStorage.getItem(KEY) ?? '';
				const keepsTheirs = open();
				expect(keepsTheirs.choice).toEqual(choice);
				keepsTheirs.choose('theirs');
				await save(keepsTheirs);
				expect(settingsOf(notebook)).toEqual(withTheirs);

				const again = saltRoad();
				change(again);
				sessionStorage.setItem(KEY, kept);
				const keepsMine = open();
				keepsMine.choose('mine');
				await to(again).save(keepsMine);
				expect(settingsOf(again)).toEqual(['Salt', 3]);
			}
		);

		it('has nothing to choose between two ways to type the number that is there now', async () => {
			const notebook = saltRoad();
			nameCampaign(notebook, 'Low Tide');
			renumber(notebook, 4);
			const { save } = to(notebook);
			const correction = typeIn({ name: 'Salt', number: '3' });
			await save(correction);

			correction.firstSessionNumber = '04';

			expect(correction.choice?.theirs).toEqual({ name: 'Low Tide' });
		});
	});

	describe('after an answer that was lost', () => {
		it('changes nothing twice, and tells nobody of it', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(typeIn({ name: 'Salt', number: '03' }));
			const changes = notebook.campaignCorrections.length;

			const later = open();
			expect([later.tried, later.retries, later.firstSessionNumber]).toEqual([true, true, '03']);
			expect(await save(later)).toBeDefined();

			expect(notebook.campaignCorrections).toHaveLength(changes);
			expect([later.changed, later.isBlank]).toEqual([undefined, true]);
		});

		it('knows its own number again when something else was typed since', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(typeIn({ number: '03' }));

			const later = open();
			later.firstSessionNumber = '8';
			await save(later);

			expect(later.changed).toBeUndefined();
			expect(settingsOf(notebook)).toEqual(['The Salt Road', 8]);
		});

		it('takes the number back that did arrive, however it is typed', async () => {
			const notebook = saltRoad();
			const { save } = to(notebook, 1);
			await save(typeIn({ number: '3' }));

			const later = open();
			later.firstSessionNumber = '01';
			expect(later.isBlank).toBe(false);
			await save(later);

			expect(settingsOf(notebook)).toEqual(['The Salt Road', 1]);
		});
	});

	it('never sends a number that the server did not give, as to an admin who is not part of the campaign', async () => {
		const notebook = saltRoad();
		const unseen = { first_session_number: null, next_session_number: null };
		const { sent, save } = asking(async (request) => {
			const response = await serving(notebook)(request);
			if (request.method === 'GET') return response;
			const { position, data } = (await response.json()) as {
				position: string;
				data: CorrectedCampaign;
			};
			return Response.json({ position, data: { ...data, ...unseen } });
		});
		const correction = loaded().setup.of(place);
		correction.begin(startOfCampaign({ ...start, ...unseen }, POSITIONS.campaigns));
		correction.name = 'Salt';
		expect(correction.isComplete).toBe(true);
		await save(correction);
		expect([correction.isBlank, correction.firstSessionNumber]).toEqual([true, '']);

		correction.name = 'The Salt Way';
		await save(correction);

		expect(sent).toEqual([
			{ based_on: POSITIONS.campaigns, name: 'Salt' },
			{ based_on: 'position-13-after-1', name: 'The Salt Way' }
		]);
	});

	it('sends nothing as someone else', async () => {
		const notebook = saltRoad();
		logInAsJoost(notebook);
		const { sent, save } = to(notebook);
		const correction = typeIn({ number: '3' });

		await save(correction);

		expect(sent).toEqual([]);
		expect(correction.problem?.reason).toBe('another-user');
	});

	it('stays when the campaign was archived meanwhile, which saved nothing', async () => {
		const notebook = saltRoad();
		setArchived(notebook, true);
		const { save } = to(notebook);
		const correction = typeIn({ number: '3' });

		await save(correction);

		expect(correction.problem?.reason).toBe('campaign-archived');
		expect(correction.mayHaveArrived).toBe(false);
		expect(open().firstSessionNumber).toBe('3');
	});

	it('stays when the campaign is not there', async () => {
		const { save } = asking((request) =>
			request.method === 'PATCH' ? Promise.resolve(noSuchCampaign()) : serving(saltRoad())(request)
		);
		const correction = typeIn({ name: 'Salt' });

		await save(correction);

		expect(correction.problem).toMatchObject({ reason: 'status', status: 404 });
		expect(open().name).toBe('Salt');
	});
});

describe('the correction of a campaign in the browser', { tags: ['small'] }, () => {
	it('is there in a page loaded later, for that user and that campaign alone', () => {
		typeIn({ number: 'three' });

		const later = loaded();
		later.refresh('user-zoe');

		expect(later.setup.waitingOf('user-zoe')).toMatchObject([place]);
		expect(open(later).firstSessionNumber).toBe('three');
		expect(later.setup.of({ ...place, user: 'user-joost' }).isBlank).toBe(true);
		expect(loaded('low-tide').setup.of(place).isBlank).toBe(true);
		expect(Object.keys(sessionStorage)).toEqual([KEY]);
	});

	it('leaves alone what a user has whose id begins as this one does', () => {
		sessionStorage.setItem(`${KEY}-too`, 'theirs');

		loaded().refresh('user-zoe');

		expect(sessionStorage.getItem(`${KEY}-too`)).toBe('theirs');
	});

	it('is one of a kind: neither it nor another kind removes the other', () => {
		const page = loaded();
		typeIn({ number: '3' });
		const renaming = page.memberNames.of({ user: 'user-zoe', member: 'joost', title: 'Joost' });
		renaming.begin({ position: 'p', name: 'Joost' });
		renaming.name = 'Joost H.';
		page.members.ofUser('user-zoe').name = 'Noor';
		const before = Object.fromEntries(Object.entries(sessionStorage));

		loaded().refresh('user-zoe');

		expect(Object.keys(before)).toHaveLength(3);
		expect(Object.fromEntries(Object.entries(sessionStorage))).toEqual(before);
	});

	it('follows what another tab types and throws away', () => {
		const window = new FakeWindow();
		const page = loaded();
		page.followTabs(window as unknown as Window);
		const here = open(page);
		here.firstSessionNumber = '3';
		const there = open();
		there.firstSessionNumber = '4';
		window.tell(KEY, sessionStorage.getItem(KEY));
		expect(here.firstSessionNumber).toBe('4');

		there.discard();
		window.tell(KEY, null);

		expect([here.isBlank, here.firstSessionNumber]).toEqual([true, '1']);
		expect(sessionStorage).toHaveLength(0);
	});

	it('takes up what another tab typed as the page is shown again', () => {
		const page = loaded();
		const here = open(page);
		here.name = 'Salt';
		typeIn({ name: 'The Salt Way' });

		page.showAgain('user-zoe');

		expect(here.name).toBe('The Salt Way');
	});

	it('is taken up once its user is part of no campaign', () => {
		typeIn({ name: 'Salt' });
		const all = new KeptCampaigns(
			() => sessionStorage,
			() => Promise.resolve(undefined)
		);

		all.refreshAll('user-zoe');

		expect(all.in('salt-road').setup.waitingOf('user-zoe')).toHaveLength(1);
	});

	it('is no place where the campaign opens by itself', () => {
		typeIn({ name: 'Salt' });
		const page = loaded();

		page.refresh('user-zoe');

		expect(page.lastOf('user-zoe')).toBeUndefined();
		expect(page.hasAnyOf('user-zoe')).toBe(true);
	});

	const words = { name: 'The Salt Road', first_session_number: '3' };
	it.each([
		['one of its own shape', {}, 1],
		['one from an admin who saw no number', { start: { ...start, first_session_number: '' } }, 1],
		['a number that is not a text', { words: { ...words, first_session_number: 3 } }, 0],
		['no name', { words: { first_session_number: '3' } }, 0],
		["another kind's fields", { words: { title: 'Salt' } }, 0],
		['no number to begin from', { start: { ...start, first_session_number: 'one' } }, 0],
		['a try with something that was never sent', { sent: [{ first_session_number: '1e3' }] }, 0],
		[
			'a number of someone else that cannot be',
			{ changed: { position: 'q', now: { first_session_number: '05' } } },
			0
		],
		['the number it began from', { words: { ...words, first_session_number: '01' } }, 0],
		[
			'the same, after a try',
			{ words: { ...words, first_session_number: '01' }, sent: [{ first_session_number: '3' }] },
			1
		]
	])('takes back only what has its own shape: %s', (_, part, count) => {
		const good = { title: 'The Salt Road', words, start, typedAt: 1 };
		sessionStorage.setItem(KEY, JSON.stringify({ ...good, ...part }));
		const page = loaded();

		page.refresh('user-zoe');

		expect(page.setup.waitingOf('user-zoe')).toHaveLength(count);
		expect(sessionStorage).toHaveLength(count);
	});
});
