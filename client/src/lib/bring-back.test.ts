// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Bringing the open campaign back, against a server that refuses as the real one does.

import { describe, expect, it } from 'vitest';
import {
	logInAsJoost,
	saltRoad,
	serving,
	setArchived,
	type Notebook
} from '../../tests/support/campaign.ts';
import { notLoggedIn } from '../../tests/support/problems.ts';
import { readCampaign } from '../../tests/support/read-campaign.ts';
import { BringBack } from './bring-back.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

/** The Salt Road as the page read it while it was archived; from then on `instead` comes before the server. */
async function openArchived() {
	const notebook = saltRoad();
	setArchived(notebook, true);
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: unknown[] = [];
	const { api, reader } = await readCampaign(async (request) => {
		if (request.method === 'PATCH') sent.push(await request.clone().json());
		return (await net.instead(request)) ?? server(request);
	});
	const lastDone = new LastDone(() => reader.open.content);
	const bringBack = new BringBack(api, lastDone, {
		get content() {
			return reader.open.content;
		},
		showInUse: (campaign) => {
			reader.broughtBack(campaign);
		},
		read: () => reader.read()
	});
	const now = () => ({
		isArchived: reader.open.content?.campaign.archived,
		saving: bringBack.saving,
		whyNot: bringBack.whyNot,
		says: lastDone.broughtBack
	});
	return { notebook, net, sent, reader, bringBack, now };
}

const inUse = {
	isArchived: false,
	saving: false,
	whyNot: undefined,
	says: m.campaign_brought_back()
};
/** What shows after a try that failed, for this reason, in a campaign that is archived still. */
const failed = (whyNot: string) => ({
	isArchived: true,
	saving: false,
	whyNot,
	says: undefined
});
const isArchived = ({ campaigns }: Notebook) => campaigns.some(({ archived }) => archived);
const lost = () => Promise.reject(new TypeError('connection lost'));
const down = () => new Response(null, { status: 503 });
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;

describe('bringing the open campaign back', { tags: ['small'] }, () => {
	it('sends what the user saw, and says that the campaign is in use again', async () => {
		const { notebook, sent, bringBack, now } = await openArchived();

		await bringBack.send();

		expect(sent).toEqual([{ based_on: 'position-1-after-1', archived: false }]);
		expect(isArchived(notebook)).toBe(false);
		expect(now()).toEqual(inUse);
	});

	it('is the same when someone else brought it back already', async () => {
		const { notebook, sent, bringBack, now } = await openArchived();
		setArchived(notebook, false);

		await bringBack.send();

		expect(sent).toHaveLength(1);
		expect(now()).toEqual(inUse);
	});

	it('sends one request at a time', async () => {
		const { net, sent, bringBack, now } = await openArchived();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);

		const tries = [bringBack.send(), bringBack.send()];

		expect(now().saving).toBe(true);
		resolve(undefined);
		await Promise.all(tries);
		expect(sent).toHaveLength(1);
		expect(now()).toEqual(inUse);
	});

	it('shows the campaign in use also when it cannot be read after that', async () => {
		const { net, reader, bringBack, now } = await openArchived();
		let isDone = false;
		net.instead = ({ method }) => {
			if (method === 'PATCH') isDone = true;
			return isDone && method === 'GET' ? down() : undefined;
		};

		await bringBack.send();

		expect(reader.failed).toBe(true);
		expect(now()).toEqual(inUse);
	});

	it('says that it was archived again meanwhile, and brings it back when the user chooses to again', async () => {
		const { notebook, sent, bringBack, now } = await openArchived();
		setArchived(notebook, false);
		setArchived(notebook, true);

		await bringBack.send();

		expect(isArchived(notebook)).toBe(true);
		expect(now()).toEqual(failed(m.campaign_archived_again()));

		await bringBack.send();

		expect(sent).toHaveLength(2);
		expect(now()).toEqual(inUse);
	});

	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(down), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended]
	])('says why after %s, and can be tried again', async (_, instead, why) => {
		const { net, bringBack, now } = await openArchived();
		net.instead = instead;

		await bringBack.send();

		expect(now()).toEqual(failed(why()));
		net.instead = () => undefined;
		await bringBack.send();
		expect(now()).toEqual(inUse);
	});

	it('says no more why it failed once a read finds that it did arrive', async () => {
		const { notebook, net, bringBack, now } = await openArchived();
		net.instead = onPatch(() => {
			setArchived(notebook, false);
			return lost();
		});

		await bringBack.send();

		expect(now()).toEqual(inUse);
	});

	it('is not sent for someone else who is logged in by then', async () => {
		const { notebook, sent, bringBack, now } = await openArchived();
		logInAsJoost(notebook);

		await bringBack.send();

		expect(sent).toEqual([]);
		expect(now()).toEqual(failed(m.not_saved_another_user()));
	});

	it('says nothing to another user whose page it is by the time it ends', async () => {
		const { notebook, net, reader, bringBack, now } = await openArchived();
		net.instead = onPatch(async () => {
			logInAsJoost(notebook);
			await reader.read();
			return undefined;
		});

		await bringBack.send();

		expect(now()).toEqual({ ...inUse, says: undefined });
	});

	it('says nothing to another user whom the read after a lost answer finds', async () => {
		const { notebook, net, bringBack, now } = await openArchived();
		net.instead = onPatch(() => {
			setArchived(notebook, false);
			logInAsJoost(notebook);
			return lost();
		});

		await bringBack.send();

		expect(now()).toEqual({ ...inUse, says: undefined });
	});

	it('stops saying why it failed as the user goes on', async () => {
		const { net, bringBack } = await openArchived();
		net.instead = onPatch(down);
		await bringBack.send();
		expect(bringBack.whyNot).toBeTruthy();

		bringBack.forget();

		expect(bringBack.whyNot).toBeUndefined();
	});
});
