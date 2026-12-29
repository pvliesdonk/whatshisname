// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterTwoSessions, entry, saltRoad, serving } from '../../tests/support/campaign.ts';
import { noSuchMention, savedBefore } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { AfterAdding, type AnsweredPage } from './after-adding.ts';
import { ChoiceState } from './choice.svelte.ts';
import { UnsavedText, type TextAsTyped } from './journal.svelte.ts';
import { m } from './paraglide/messages.js';
import { hasBar, whyNotSent, Writing, type WritingPage } from './writing.ts';

const words = 'Dark by nine.';

/** A text as an earlier page left it, which this browser does not keep. */
const left = (text: string, typed: Partial<TextAsTyped> = {}) =>
	new UnsavedText(undefined, {
		text,
		requestId: 'request-1',
		arrived: false,
		typedAt: 0,
		...typed
	});

describe('whether the panel has a bar', { tags: ['small'] }, () => {
	it('has it for a member, also with nothing typed', () => {
		expect(hasBar(left(''), true)).toBe(true);
	});

	it('has it without a member only while something is typed or on its way', () => {
		const emptied = left(' \n');
		expect(hasBar(left(words), false)).toBe(true);
		expect(hasBar(emptied, false)).toBe(false);

		emptied.saving = true;

		expect(hasBar(emptied, false)).toBe(true);
	});
});

describe('what the bar says of a text that is not saved', { tags: ['small'] }, () => {
	it.each([
		['nothing of one that was never sent', {}, undefined],
		['that a try was not confirmed', { tried: words }, m.not_saved_unconfirmed()],
		['that an earlier try did arrive', { arrived: true }, m.not_saved_text_before()],
		['that the entry it went into was removed', { removed: true }, m.not_saved_text_removed()]
	])('is, in a page loaded afresh, %s', (_, typed, said) => {
		expect(whyNotSent(left(words, typed), 2)).toBe(said);
	});

	it('is why the last try failed, with the session it goes into now', () => {
		const text = left(words, { tried: words });

		text.problem = { reason: 'no-such-session' };

		expect(whyNotSent(text, 3)).toBe(m.not_saved_moved_on({ number: 3 }));
	});

	it('is that the user has to say which session, also of a text that was removed before', () => {
		const text = left(words, { removed: true });

		text.problem = { reason: 'which-session' };

		expect(whyNotSent(text, undefined)).toBe(m.not_saved_which_session());
	});

	it('names what is plain letters since', () => {
		const text = left('At @The Dam.', { removed: true });

		text.unlinked = ['The Dam'];

		expect(whyNotSent(text, 2)).toBe(
			`${m.not_saved_text_removed()} ${m.mention_unlinked({ title: 'The Dam' })}`
		);
	});

	it('is nothing once the field is emptied, though what was sent may have arrived', () => {
		const sent = { request_id: 'request-1', text: words, session_id: 'second' };
		const text = left(' ', { sent });

		expect(text.tried).toBe(true);
		expect(whyNotSent(text, 2)).toBeUndefined();
	});

	it('is nothing while it is saved', () => {
		const text = left(words, { tried: words });

		text.saving = true;

		expect(whyNotSent(text, 2)).toBeUndefined();
	});
});

/**
 * Writing in a campaign that was read with two sessions, and what it asked of its page.
 * `refuse` answers a text instead of the server, or has it wait.
 */
async function writingIn(
	refuse: () => Response | Promise<undefined> | undefined = () => undefined
) {
	const server = serving(afterTwoSessions());
	const sent: unknown[] = [];
	const { api, sessions } = await readCampaign(async (request) => {
		if (request.method !== 'POST') return server(request);
		sent.push(await request.clone().json());
		return (await refuse()) ?? server(request);
	});
	const read = vi.fn<WritingPage['read']>();
	const showJournal = vi.fn<AnsweredPage['showJournal']>().mockResolvedValue();
	const choice = new ChoiceState();
	const lastDone = { forgetInPanel: vi.fn<() => void>() };
	const writing = new Writing(
		sessions,
		new AfterAdding(sessions, { showJournal, read }),
		lastDone,
		api,
		{ read, choice }
	);
	const send = (text: UnsavedText) => writing.send(text, 'inn', 'salt-road');
	return { send, sent, read, showJournal, choice, lastDone };
}

describe('saving what is typed in the bar', { tags: ['small'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: new Date('2026-12-23T20:00:00Z'), toFake: ['Date'] });
		sessionStorage.clear();
	});
	afterEach(() => {
		vi.useRealTimers();
		sessionStorage.clear();
	});

	it('sends it for the session it goes into, and shows the journal it is in then', async () => {
		const { send, sent, showJournal, read, choice, lastDone } = await writingIn();

		await send(left(words));

		expect(sent).toMatchObject([{ text: words, session_id: 'second' }]);
		expect(showJournal.mock.calls[0]?.[0]).toMatchObject({ id: 'inn', journal: [{ text: words }] });
		expect(read).toHaveBeenCalledOnce();
		expect(lastDone.forgetInPanel).toHaveBeenCalledOnce();
		expect(choice.about).toBeUndefined();
	});

	it('has the user choose first once an earlier try did arrive, and sends nothing', async () => {
		const { send, sent, choice, read, lastDone } = await writingIn();
		const text = left(words, { arrived: true });

		await send(text);

		expect(choice.about).toBe(text);
		expect(lastDone.forgetInPanel).toHaveBeenCalledOnce();
		expect(sent).toEqual([]);
		expect(read).not.toHaveBeenCalled();
	});

	it('has the user choose as a save finds that an earlier try did arrive', async () => {
		const [inn] = saltRoad().entities;
		if (!inn) throw new Error('there is no inn');
		const arrived = savedBefore({ ...inn, journal: [entry(2, 'Dark.')] });
		const { send, choice } = await writingIn(() => arrived);
		const text = left(words);

		await send(text);

		expect(text.choice).toBeDefined();
		expect(choice.about).toBe(text);
	});

	it('has the campaign read after a refusal that says the page is out of date', async () => {
		const { send, read, showJournal } = await writingIn(noSuchMention);

		await send(left(words));

		expect(read).toHaveBeenCalledOnce();
		expect(showJournal).not.toHaveBeenCalled();
	});

	it('leaves the page as it is when the server cannot be reached', async () => {
		const { send, read } = await writingIn(() => Promise.reject(new TypeError('connection lost')));
		const text = left(words);

		await send(text);

		expect(text.problem?.reason).toBe('unreachable');
		expect(read).not.toHaveBeenCalled();
	});

	it('has the campaign read when nothing was saved and nothing went wrong, as by a second tap', async () => {
		const answer = Promise.withResolvers<undefined>();
		const { send, sent, read, showJournal } = await writingIn(() => answer.promise);
		const text = left(words);
		const first = send(text);

		await send(text);

		expect(read).toHaveBeenCalledOnce();
		expect(showJournal).not.toHaveBeenCalled();
		answer.resolve(undefined);
		await first;
		expect(showJournal).toHaveBeenCalledOnce();
		expect(sent).toHaveLength(1);
	});
});
