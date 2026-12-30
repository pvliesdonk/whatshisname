// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A correction of an entity, against a server that refuses as the real one does. What
// is kept of it in the browser, and two tabs: kept-corrections.test.ts.

import { describe, expect, it } from 'vitest';
import { correct, saltRoad, serving, type Notebook } from '../../tests/support/campaign.ts';
import { campaignArchived, noSuchEntity, notLoggedIn } from '../../tests/support/problems.ts';
import { createApi, type Read } from './api/client.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import {
	alsoCorrected,
	startOf,
	UnsavedCorrection,
	withCorrected,
	type CorrectionStart
} from './correction.svelte.ts';

/** The inn of `saltRoad` as it is read before anyone corrects it. */
const innAsRead: CorrectionStart = {
	position: 'position-3',
	title: 'The Bitter Cup',
	summary: 'The only inn.'
};

/** What becomes of a request: it is answered, it arrives and its answer is lost, or it never comes. */
type Way = 'answered' | 'answer lost' | 'never comes' | (() => Response);

/** A server with a notebook of its own, to which requests go in these ways in turn, and then answered. */
function serverWith(notebook: Notebook, ...ways: Way[]) {
	const server = serving(notebook);
	const sent: unknown[] = [];
	const api = createApi({
		baseUrl: 'http://api.test',
		fetch: async (request) => {
			const way = ways[sent.length] ?? 'answered';
			sent.push(await request.clone().json());
			if (typeof way === 'function') return way();
			const answer = way === 'never comes' ? undefined : await server(request);
			if (way !== 'answered' || !answer) throw new TypeError('connection lost');
			return answer;
		}
	});
	return {
		sent,
		save: (correction: UnsavedCorrection) => correction.save(api, 'salt-road', 'inn')
	};
}

function correcting(): UnsavedCorrection {
	const correction = new UnsavedCorrection();
	correction.begin(innAsRead);
	return correction;
}

const inn = ({ entities }: Notebook) => {
	const found = entities.find(({ id }) => id === 'inn');
	return [found?.title, found?.summary];
};

describe('a correction that is not saved yet', { tags: ['small'] }, () => {
	it('sends the field that is corrected alone, and then has nothing left to save', async () => {
		const notebook = saltRoad();
		const { sent, save } = serverWith(notebook);
		const correction = correcting();
		correction.title = 'The Bitter Mug';

		const saved = await save(correction);

		expect(sent).toEqual([{ based_on: 'position-3', title: 'The Bitter Mug' }]);
		expect(saved?.data).toMatchObject({ title: 'The Bitter Mug', summary: 'The only inn.' });
		expect([correction.isBlank, correction.saving, correction.tried]).toEqual([true, false, false]);
	});

	it('goes on from what was saved, so that a next correction is not refused for it', async () => {
		const notebook = saltRoad();
		const { sent, save } = serverWith(notebook);
		const correction = correcting();
		correction.title = 'The Bitter Mug';
		await save(correction);

		correction.title = 'The Bitter Jug';

		expect(await save(correction)).toBeDefined();
		expect(sent).toHaveLength(2);
	});

	it('empties a summary, and makes one line of what is pasted', async () => {
		const { sent, save } = serverWith(saltRoad());
		const correction = correcting();

		correction.summary = 'The only inn.\r\nIt burned\ndown.';
		expect(correction.summary).toBe('The only inn. It burned down.');
		correction.summary = '';
		await save(correction);

		expect(sent).toMatchObject([{ summary: '' }]);
	});

	it.each([
		['with nothing corrected', () => undefined],
		[
			'with what is typed taken back',
			(correction: UnsavedCorrection) => {
				correction.summary = 'Burned down.';
				correction.summary = innAsRead.summary;
			}
		],
		[
			'without a title',
			(correction: UnsavedCorrection) => {
				correction.title = ' ';
			}
		]
	])('sends nothing %s', async (_, type) => {
		const { sent, save } = serverWith(saltRoad());
		const correction = correcting();
		type(correction);

		expect(await save(correction)).toBeUndefined();

		expect(sent).toEqual([]);
	});

	it('is saved once when it is asked twice at a time', async () => {
		const { sent, save } = serverWith(saltRoad());
		const correction = correcting();
		correction.title = 'The Bitter Mug';

		await Promise.all([save(correction), save(correction)]);

		expect(sent).toHaveLength(1);
	});

	it('begins at what is read now only while nothing is typed', () => {
		const correction = correcting();
		correction.begin({ ...innAsRead, position: 'q', title: 'The Better Cup' });
		expect(correction.title).toBe('The Better Cup');

		correction.summary = 'Burned down.';
		correction.begin(innAsRead);

		expect(correction.title).toBe('The Better Cup');
	});

	describe('that someone else came before', () => {
		/** The user corrects the title and the summary, and Joost has corrected the title since they read it. */
		async function refused() {
			const notebook = saltRoad();
			correct(notebook, 'inn', { title: 'The Better Cup' });
			const { sent, save } = serverWith(notebook);
			const correction = correcting();
			correction.title = 'The Bitter Mug';
			correction.summary = 'Burned down.';
			await save(correction);
			return { notebook, sent, save, correction };
		}

		it('overwrites nothing, keeps what is typed and tells what is there now', async () => {
			const { notebook, sent, correction } = await refused();

			expect(sent).toHaveLength(1);
			expect(inn(notebook)).toEqual(['The Better Cup', 'The only inn.']);
			expect([correction.title, correction.summary]).toEqual(['The Bitter Mug', 'Burned down.']);
			expect(correction.changed).toEqual({
				position: 'position-12-after-1',
				now: { title: 'The Better Cup' }
			});
			expect([correction.retries, correction.mayHaveArrived]).toEqual([false, false]);
		});

		it('gives both versions of what was refused, and what else is to be saved', async () => {
			const { correction } = await refused();

			expect(correction.choice).toEqual({
				theirs: { title: 'The Better Cup' },
				mine: { title: 'The Bitter Mug' },
				besides: { summary: 'Burned down.' }
			});
		});

		it.each([
			['is typed as it is there', 'The Better Cup'],
			['is taken back', innAsRead.title],
			['is emptied', '']
		])('has nothing to choose once the title %s', async (_, title) => {
			const { correction } = await refused();

			correction.title = title;

			expect(correction.choice).toBeUndefined();
			expect(correction.choose('mine')).toBe(false);
		});

		it("replaces what the user saw with their own, in the next save, based on that one's refusal", async () => {
			const { notebook, sent, save, correction } = await refused();

			expect(correction.choose('mine')).toBe(true);
			expect([correction.choice, correction.changed]).toEqual([undefined, undefined]);
			expect(await save(correction)).toBeDefined();

			expect(inn(notebook)).toEqual(['The Bitter Mug', 'Burned down.']);
			expect(sent.at(-1)).toMatchObject({ based_on: 'position-12-after-1' });
			expect(correction.isBlank).toBe(true);
		});

		it("saves the rest alone with the other's version", async () => {
			const { notebook, sent, save, correction } = await refused();

			expect(correction.choose('theirs')).toBe(true);
			expect(correction.title).toBe('The Better Cup');
			await save(correction);

			expect(inn(notebook)).toEqual(['The Better Cup', 'Burned down.']);
			expect(sent.at(-1)).toEqual({ based_on: 'position-3', summary: 'Burned down.' });
		});

		it("has nothing left to save with the other's version when nothing else was corrected", async () => {
			const { correction } = await refused();
			correction.summary = innAsRead.summary;

			correction.choose('theirs');

			expect(correction.isBlank).toBe(true);
		});

		it('is refused again, with the newer version, when someone changed it once more', async () => {
			const { notebook, save, correction } = await refused();
			correct(notebook, 'inn', { title: 'The Best Cup' });

			correction.choose('mine');
			expect(await save(correction)).toBeUndefined();

			expect(inn(notebook)).toEqual(['The Best Cup', 'The only inn.']);
			expect(correction.choice?.theirs).toEqual({ title: 'The Best Cup' });
		});

		it('puts back what the user began from, when that is their own version by then', async () => {
			const { notebook, save, correction } = await refused();
			correction.choose('mine');

			correction.title = innAsRead.title;
			await save(correction);

			expect(inn(notebook)[0]).toBe(innAsRead.title);
		});

		it('does not overwrite a field that was changed as well and that the user corrects only after the choice', async () => {
			const notebook = saltRoad();
			correct(notebook, 'inn', { title: 'The Better Cup', summary: 'Rebuilt.' });
			const { save } = serverWith(notebook);
			const correction = correcting();
			correction.title = 'The Bitter Mug';
			await save(correction);
			expect(correction.choice?.theirs).toEqual({ title: 'The Better Cup' });
			correction.choose('mine');

			correction.summary = 'Burned down.';
			await save(correction);

			expect(inn(notebook)).toEqual(['The Better Cup', 'Rebuilt.']);
			expect(correction.choice?.theirs).toEqual({ summary: 'Rebuilt.' });
			correction.choose('mine');
			await save(correction);
			expect(inn(notebook)).toEqual(['The Bitter Mug', 'Burned down.']);
		});

		it('is refused each time it is saved again', async () => {
			const { notebook, save, correction } = await refused();

			expect(await save(correction)).toBeUndefined();

			expect(correction.changed).toBeDefined();
			expect(inn(notebook)).toEqual(['The Better Cup', 'The only inn.']);
		});

		it('saves the other field once the title is taken back, and shows the title there is', async () => {
			const { notebook, save, correction } = await refused();
			correction.title = innAsRead.title;

			await save(correction);

			expect(inn(notebook)).toEqual(['The Better Cup', 'Burned down.']);
			expect([correction.title, correction.isBlank]).toEqual(['The Better Cup', true]);
		});

		it('has nothing left to save or to tell once all is taken back', async () => {
			const { correction } = await refused();

			correction.title = innAsRead.title;
			correction.summary = innAsRead.summary;

			expect(correction.isBlank).toBe(true);
			expect(correction.changed).toBeUndefined();
		});
	});

	it('is saved over a field that was changed and changed back, since the user has seen what it is', async () => {
		const notebook = saltRoad();
		correct(notebook, 'inn', { title: 'The Better Cup' });
		correct(notebook, 'inn', { title: innAsRead.title });
		const { save } = serverWith(notebook);
		const correction = correcting();
		correction.title = 'The Bitter Mug';

		expect(await save(correction)).toBeDefined();

		expect(inn(notebook)[0]).toBe('The Bitter Mug');
	});

	it('is saved beside what someone else corrected in the other field', async () => {
		const notebook = saltRoad();
		correct(notebook, 'inn', { title: 'The Better Cup' });
		const { save } = serverWith(notebook);
		const correction = correcting();
		correction.summary = 'Burned down.';

		await save(correction);

		expect(inn(notebook)).toEqual(['The Better Cup', 'Burned down.']);
		expect(correction.title).toBe('The Better Cup');
	});

	describe('whose answer was lost', () => {
		it('can be sent again as it is, and is then saved', async () => {
			const { sent, save } = serverWith(saltRoad(), 'answer lost');
			const correction = correcting();
			correction.title = 'The Bitter Mug';

			expect(await save(correction)).toBeUndefined();
			expect(correction.problem).toMatchObject({ reason: 'unreachable' });
			expect(correction.retries).toBe(true);
			expect(await save(correction)).toBeDefined();

			expect(sent[1]).toEqual(sent[0]);
			expect(correction.changed).toBeUndefined();
		});

		it("replaces the user's own words when they typed on, as nobody else's", async () => {
			const notebook = saltRoad();
			const { sent, save } = serverWith(notebook, 'answer lost');
			const correction = correcting();
			correction.title = 'The Bitter Mug';
			await save(correction);
			correction.title = 'The Bitter Jug';

			expect(await save(correction)).toBeDefined();

			expect(inn(notebook)[0]).toBe('The Bitter Jug');
			expect(sent).toHaveLength(3);
		});

		it('puts back what the user takes back after it, where it did arrive', async () => {
			const notebook = saltRoad();
			const { save } = serverWith(notebook, 'answer lost');
			const correction = correcting();
			correction.title = 'The Bitter Mug';
			await save(correction);
			correction.title = innAsRead.title;
			expect([correction.isBlank, correction.mayHaveArrived]).toEqual([false, true]);

			await save(correction);

			expect(inn(notebook)[0]).toBe('The Bitter Cup');
			expect(correction.isBlank).toBe(true);
		});

		it('is refused for what someone else made of it after that, and names only their field', async () => {
			const notebook = saltRoad();
			const { save } = serverWith(notebook, 'answer lost');
			const correction = correcting();
			correction.title = 'The Bitter Mug';
			correction.summary = 'Burned down.';
			await save(correction);
			correct(notebook, 'inn', { summary: 'Rebuilt.' });
			correction.title = 'The Bitter Jug';
			correction.summary = 'Burnt down.';

			await save(correction);

			expect(correction.changed?.now).toEqual({ summary: 'Rebuilt.' });
			expect(inn(notebook)).toEqual(['The Bitter Mug', 'Rebuilt.']);
		});

		it('is not sent over someone who comes between the two tries', async () => {
			const notebook = saltRoad();
			const server = serving(notebook);
			const correction = correcting();
			let tries = 0;
			const api = createApi({
				baseUrl: 'http://api.test',
				fetch: async (request) => {
					tries += 1;
					if (tries === 3) correct(notebook, 'inn', { title: 'The Better Cup' });
					const answer = await server(request);
					if (tries === 1) throw new TypeError('connection lost');
					return answer;
				}
			});
			correction.title = 'The Bitter Mug';
			await correction.save(api, 'salt-road', 'inn');
			correction.title = 'The Bitter Jug';

			await correction.save(api, 'salt-road', 'inn');

			expect(inn(notebook)[0]).toBe('The Better Cup');
			expect(correction.changed?.now).toEqual({ title: 'The Better Cup' });
		});
	});

	it.each([
		['the entity is gone', noSuchEntity, { reason: 'no-such-entity' }, false],
		['the login has ended', notLoggedIn, { reason: 'login-ended' }, false],
		['the campaign is archived', campaignArchived, { reason: 'campaign-archived' }, false],
		[
			'the server has an error',
			() => new Response(null, { status: 503 }),
			{ reason: 'status', status: 503 },
			true
		]
	])('keeps what is typed when %s', async (_, refusal, problem, mayHaveArrived) => {
		const { save } = serverWith(saltRoad(), refusal);
		const correction = correcting();
		correction.title = 'The Bitter Mug';

		await save(correction);

		expect(correction.problem).toMatchObject(problem);
		expect(correction.title).toBe('The Bitter Mug');
		expect([correction.retries, correction.mayHaveArrived]).toEqual([true, mayHaveArrived]);
	});

	it('still knows of an earlier try that may have arrived after one that saved nothing', async () => {
		const { save } = serverWith(saltRoad(), 'never comes', noSuchEntity);
		const correction = correcting();
		correction.title = 'The Bitter Mug';
		await save(correction);

		await save(correction);

		expect(correction.mayHaveArrived).toBe(true);
	});
});

describe('withCorrected', { tags: ['small'] }, () => {
	const [inn, well, ferryman] = saltRoad().entities;
	if (!inn || !well || !ferryman) throw new Error('the campaign has no such entities');
	const content = {
		entities: { position: 'p', data: [ferryman, well, inn] }
	} as unknown as CampaignContent;
	const answer = (title: string, position: string): Read<typeof inn & { journal: [] }> => ({
		position,
		data: { ...inn, title, journal: [] }
	});

	it('shows the corrected entities first, the last one on top, and has the next correction start from the answer', () => {
		const first = alsoCorrected(content, undefined, answer('The Bitter Mug', 'q'));
		const since = alsoCorrected(content, first, {
			position: 'r',
			data: { ...well, title: 'The well hums', journal: [] }
		});

		const { data } = withCorrected(content, since).entities;

		expect(data.map(({ title }) => title)).toEqual([
			'The well hums',
			'The Bitter Mug',
			'Find the ferryman'
		]);
		expect(startOf(inn, content, since).position).toBe('q');
	});

	it('shows one that is corrected again on top again, once and as the last answer has it', () => {
		const well2 = { position: 'r', data: { ...well, title: 'The well hums', journal: [] } };
		const twice = [well2, answer('The Bitter Jug', 's')].reduce(
			(since, saved) => alsoCorrected(content, since, saved),
			alsoCorrected(content, undefined, answer('The Bitter Mug', 'q'))
		);

		const { data } = withCorrected(content, twice).entities;

		expect(data.map(({ title }) => title)).toEqual([
			'The Bitter Jug',
			'The well hums',
			'Find the ferryman'
		]);
		expect(startOf(inn, content, twice).position).toBe('s');
	});

	it('says nothing of a campaign that was read since', () => {
		const since = alsoCorrected(content, undefined, answer('The Bitter Mug', 'q'));
		const readSince = { ...content };

		expect(withCorrected(readSince, since)).toBe(readSince);
		expect(startOf(inn, readSince, since).position).toBe('p');
		const next = alsoCorrected(readSince, since, {
			...answer('', 's'),
			data: { ...well, journal: [] }
		});
		expect(withCorrected(readSince, next).entities.data).toEqual([
			{ ...well, journal: [] },
			ferryman,
			inn
		]);
	});

	it('does not bring back an entity that a read found gone before its answer came', () => {
		const without = { ...content, entities: { position: 'p', data: [ferryman] } };
		const since = alsoCorrected(without, undefined, answer('The Bitter Mug', 'q'));

		expect(withCorrected(without, since).entities.data).toEqual([ferryman]);
	});
});
