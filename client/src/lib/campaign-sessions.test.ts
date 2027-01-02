// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session, SessionOfText } from './api/client.ts';
import type { CampaignContent } from './campaign.svelte.ts';
import { CampaignSessions, type PageNow } from './campaign-sessions.svelte.ts';

/** From this moment on a new entry asks whether it is still session 2. */
const ASKS_FROM = new Date(2026, 11, 24, 16, 0);
const before = (moment: Date) => new Date(moment.getTime() - 1);

const session = (number: number, asks_from: string | null): Session => ({
	id: `session-${String(number)}`,
	number,
	date: '2026-12-23',
	title: null,
	asks_from
});
const second = session(2, ASKS_FROM.toISOString());
/** One that another user started a moment ago. */
const third = session(3, new Date(2026, 11, 31, 16, 0).toISOString());

/** The campaign as Zoë reads it, of which only its sessions count here. */
function read(
	latest: Session | undefined,
	{ next = (latest?.number ?? 0) + 1, before = [] as readonly Session[] } = {}
): CampaignContent {
	const campaign = {
		id: 'salt-road',
		name: 'The Salt Road',
		archived: false,
		first_session_number: 1,
		next_session_number: next
	};
	return {
		campaign,
		campaigns: [campaign],
		campaignsPosition: 'p',
		lists: { position: 'p', data: [] },
		archivedLists: [],
		entities: { position: 'p', data: [] },
		members: { position: 'p', data: [] },
		sessions: latest ? [...before, latest] : before,
		user: {
			id: 'user-zoe',
			name: 'Zoë',
			subject: 'z',
			preferred_username: 'zoe',
			is_admin: false,
			notebook_has_admin: false
		}
	};
}

/** The sessions of a campaign that was read as `content`, and which each next read gives as `later`. */
function sessionsOf(content: CampaignContent | undefined, later = content) {
	const reader = {
		content,
		read: vi.fn(() => {
			reader.content = later;
			return Promise.resolve();
		})
	};
	const page: { -readonly [Known in keyof PageNow]: PageNow[Known] } = {
		shows: true,
		isGone: false,
		loginEnded: false
	};
	// Node's own in-memory sessionStorage, the browser's interface; the page gives localStorage.
	const sessions = new CampaignSessions(
		reader,
		() => page,
		() => sessionStorage
	);
	return { sessions, reader, page };
}

/** What a user sees of them: the latest, the next one's number, and the one a new entry goes into. */
const seen = ({ latest, next, forEntry }: CampaignSessions) => [latest?.number, next, forEntry];

describe("the campaign's sessions", { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: before(ASKS_FROM), toFake: ['Date', 'setTimeout'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('are as the campaign was read last, and not known while the page does not show it', () => {
		const { sessions, reader, page } = sessionsOf(undefined);
		expect(seen(sessions)).toEqual([undefined, undefined, undefined]);

		reader.content = read(second);
		expect(seen(sessions)).toEqual([2, 3, 2]);

		page.shows = false;
		expect(seen(sessions)).toEqual([undefined, undefined, undefined]);
	});

	it('have a first one to start while there is none', () => {
		expect(seen(sessionsOf(read(undefined)).sessions)).toEqual([undefined, 1, 1]);
	});

	// Started between the read of the campaign and that of its sessions.
	it('have no next one while the number read is that of the latest itself', () => {
		expect(seen(sessionsOf(read(third, { next: 3 })).sessions)).toEqual([3, undefined, 3]);
	});

	it('have the user asked by the clock as it was looked at last, and follow the answer', () => {
		const { sessions } = sessionsOf(read(second));
		vi.setSystemTime(ASKS_FROM);
		expect([sessions.now, sessions.forEntry]).toEqual([before(ASKS_FROM), 2]);

		sessions.lookAtClock();
		expect([sessions.now, sessions.forEntry]).toEqual([ASKS_FROM, undefined]);
		expect(sessions.asks).toEqual({ latest: second, next: 3 });

		sessions.answer(3);
		expect([sessions.forEntry, sessions.asks]).toEqual([3, undefined]);
	});

	it('take over the answer that another tab kept', () => {
		vi.setSystemTime(ASKS_FROM);
		const { sessions } = sessionsOf(read(second));
		expect(sessions.forEntry).toBeUndefined();
		sessionsOf(read(second)).sessions.answer(3);
		expect(sessions.forEntry).toBeUndefined();

		sessions.refresh();

		expect(sessions.forEntry).toBe(3);
	});

	it.each([
		['the latest one', third, [3, undefined, 3]],
		['that there is none', undefined, [undefined, 1, 1]]
	])('are as an answer has them until the campaign is read again: %s', (_, latest, shown) => {
		const { sessions, reader } = sessionsOf(read(second));

		sessions.showLatest(latest);
		expect(seen(sessions)).toEqual(shown);

		reader.content = read(second);
		expect(seen(sessions)).toEqual([2, 3, 2]);
	});

	it.each([
		['takes a later one as the latest', third, [3, undefined, 3]],
		['goes on knowing the next one after the latest itself', second, [2, 3, 2]],
		['does not take one that is over', session(1, null), [2, 3, 2]]
	])('%s from what was written', (_, written, shown) => {
		const { sessions } = sessionsOf(read(second));

		sessions.showWritten(written);

		expect(seen(sessions)).toEqual(shown);
	});

	describe('once they have other numbers than the user was told', () => {
		const renumbered = (number: number) => read({ ...second, number });

		it.each([
			[2, { session_id: 'session-2' }, 1],
			[3, { start: { follows: 'session-2', date: '2026-12-24' } }, 2]
		])('have a text go into session %i as it was chosen', async (chosen, goesInto, number) => {
			vi.setSystemTime(ASKS_FROM);
			const { sessions, reader } = sessionsOf(read(second), renumbered(1));
			sessions.lookAtClock();
			sessions.answer(chosen);
			await reader.read();

			expect(await sessions.ofText()).toEqual(goesInto);
			expect([sessions.forEntry, sessions.asks]).toEqual([number, undefined]);
			expect(sessions.renumbered).toMatchObject({ before: chosen, number });
		});

		it('name each session by the number it has now, by what an answer said before the next read', () => {
			const first = session(1, null);
			const [firstNow, secondNow] = [
				{ ...first, number: 4 },
				{ ...second, number: 5 }
			];
			const { sessions, reader, page } = sessionsOf(read(second, { before: [first] }));
			const numbers = () => [first, second, third].map((each) => sessions.numberNow(each));
			expect(numbers()).toEqual([1, 2, 3]);
			// A browser can have kept a number alone.
			expect(sessions.numberNow({ number: 2 })).toBe(2);

			// What the read had of the other one is older, and nothing says so yet.
			sessions.showWritten(secondNow);
			expect(numbers()).toEqual([1, 5, 3]);

			reader.content = read(secondNow, { before: [firstNow] });
			expect(numbers()).toEqual([4, 5, 3]);

			page.shows = false;
			expect(numbers()).toEqual([1, 2, 3]);
		});

		it('have the read before a start tell it, and the start go where the user chose', async () => {
			vi.setSystemTime(ASKS_FROM);
			const { sessions } = sessionsOf(read(second), renumbered(3));
			sessions.lookAtClock();
			sessions.answer(3);
			expect(sessions.renumbered).toBeUndefined();

			expect(await sessions.ofText()).toEqual({
				start: { follows: 'session-2', date: '2026-12-24' }
			});

			expect(sessions.renumbered).toEqual({ choice: 'next', before: 3, number: 4 });
		});

		it('say so until a text is saved', () => {
			vi.setSystemTime(ASKS_FROM);
			const { sessions, reader } = sessionsOf(read(second));
			sessions.lookAtClock();
			sessions.answer(2);
			reader.content = renumbered(3);
			expect(sessions.renumbered).toEqual({ choice: 'this', before: 2, number: 3 });

			sessions.showWritten({ ...second, number: 3 });

			expect([sessions.forEntry, sessions.renumbered]).toEqual([3, undefined]);
		});

		it('take the number that a saved text tells, and say it then', () => {
			vi.setSystemTime(ASKS_FROM);
			const { sessions } = sessionsOf(read(second));
			sessions.lookAtClock();
			sessions.answer(2);

			sessions.showWritten({ ...second, number: 5 });

			expect([sessions.latest?.number, sessions.forEntry]).toEqual([5, 5]);
			expect(sessions.renumbered).toEqual({ choice: 'this', before: 2, number: 5 });
		});
	});

	describe('for a text that is saved now', () => {
		it('is the latest one while it need not be asked, without another read', async () => {
			const { sessions, reader } = sessionsOf(read(second));

			expect(await sessions.ofText()).toEqual({ session_id: 'session-2' });
			expect(reader.read).not.toHaveBeenCalled();
		});

		it('is none from the moment the user has to say, whenever the clock was looked at', async () => {
			const { sessions, reader } = sessionsOf(read(second));
			vi.setSystemTime(ASKS_FROM);

			expect(await sessions.ofText()).toBeUndefined();
			expect(sessions.asks).toEqual({ latest: second, next: 3 });
			expect(reader.read).not.toHaveBeenCalled();
		});

		it("is started when there is none, on the phone's date", async () => {
			const { sessions, reader } = sessionsOf(read(undefined));

			expect(await sessions.ofText()).toEqual({ start: { follows: null, date: '2026-12-24' } });
			expect(reader.read).toHaveBeenCalledOnce();
		});

		it.each<[string, Session, SessionOfText | undefined]>([
			['started meanwhile', third, { session_id: 'session-3' }],
			['started meanwhile that is over', session(3, null), undefined]
		])('goes by a read before it starts one, which finds one %s', async (_, found, goesInto) => {
			vi.setSystemTime(ASKS_FROM);
			const { sessions } = sessionsOf(read(second), read(found));
			sessions.answer(3);

			expect(await sessions.ofText()).toEqual(goesInto);
		});

		it('is started after 5 seconds without an answer to that read, on the date it is then', async () => {
			vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 55));
			const { sessions, reader } = sessionsOf(read(second));
			reader.read.mockReturnValue(new Promise(() => undefined));
			sessions.lookAtClock();
			sessions.answer(3);
			let sent: SessionOfText | undefined;
			void sessions.ofText().then((goesInto) => (sent = goesInto));

			await vi.advanceTimersByTimeAsync(4999);
			expect(sent).toBeUndefined();
			await vi.advanceTimersByTimeAsync(1);

			expect(sent).toEqual({ start: { follows: 'session-2', date: '2026-12-31' } });
		});

		it('is started without a read once the login has ended', async () => {
			const { sessions, reader, page } = sessionsOf(read(undefined));
			page.loginEnded = true;

			expect(await sessions.ofText()).toEqual({ start: { follows: null, date: '2026-12-24' } });
			expect(reader.read).not.toHaveBeenCalled();
		});
	});

	it.each<[string, SessionOfText, Session | undefined, number | undefined]>([
		['the latest one', { session_id: 'session-2' }, second, 2],
		['one that is not the latest any more', { session_id: 'session-2' }, third, undefined],
		['a start after the latest one', { start: { follows: 'session-2', date: 'd' } }, second, 3],
		['a start of the first one', { start: { follows: null, date: 'd' } }, undefined, 1],
		[
			'a start after an earlier one',
			{ start: { follows: 'session-2', date: 'd' } },
			third,
			undefined
		]
	])('give the number for a text that was sent for %s', (_, sent, latest, number) => {
		expect(sessionsOf(read(latest)).sessions.numberOf(sent)).toBe(number);
	});
});
