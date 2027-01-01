// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Archiving the open campaign and bringing it back, against a server that refuses as the real one does.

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
import { ArchiveCampaign } from './archive-campaign.svelte.ts';
import { LastDone } from './last-done.svelte.ts';
import { m } from './paraglide/messages.js';

/** Answers a request in the server's place, or does something before the server does. */
type Instead = (request: Request) => Response | Promise<Response | undefined> | undefined;

/** The Salt Road as the page read it, archived or in use; from then on `instead` comes before the server. */
async function openAs(archived: boolean) {
	const notebook = saltRoad();
	if (archived) setArchived(notebook, true);
	const server = serving(notebook);
	const net: { instead: Instead } = { instead: () => undefined };
	const sent: unknown[] = [];
	const { api, reader } = await readCampaign(async (request) => {
		if (request.method === 'PATCH') sent.push(await request.clone().json());
		return (await net.instead(request)) ?? server(request);
	});
	const lastDone = new LastDone(() => reader.open.content);
	const archiving = new ArchiveCampaign(api, lastDone, {
		get content() {
			return reader.open.content;
		},
		show: (campaign, said) => {
			reader.showArchived(campaign, said);
		},
		read: () => reader.read()
	});
	const now = () => ({
		isArchived: reader.open.content?.campaign.archived,
		saving: archiving.saving,
		whyNot: archived ? archiving.whyNotBroughtBack : archiving.whyNotArchived,
		says: lastDone.broughtBack
	});
	return { notebook, net, sent, reader, archiving, now };
}
const openArchived = () => openAs(true);
const openInUse = () => openAs(false);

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
/** What shows once the campaign is archived: the page itself says so. */
const archived = { isArchived: true, saving: false, whyNot: undefined, says: undefined };
/** What shows after a try to archive that failed, for this reason. */
const notArchived = (whyNot: string) => ({ ...failed(whyNot), isArchived: false });
const lost = () => Promise.reject(new TypeError('connection lost'));
const down = () => new Response(null, { status: 503 });
/** Archives or brings back as asked, and fails every read of the campaign. Who is logged in is still told. */
const readsFail: Instead = ({ method, url }) =>
	method === 'GET' && !url.endsWith('/api/me') ? down() : undefined;
/** Says that someone else is logged in, as when another tab did so. */
const asJoost: Instead = ({ url }) =>
	url.endsWith('/api/me') ? Response.json({ ...saltRoad().user, id: 'user-joost' }) : undefined;
const onPatch =
	(answer: Instead): Instead =>
	(request) =>
		request.method === 'PATCH' ? answer(request) : undefined;

describe('bringing the open campaign back', { tags: ['small'] }, () => {
	it('sends what the user saw, and says that the campaign is in use again', async () => {
		const { notebook, sent, archiving, now } = await openArchived();

		await archiving.bringBack();

		expect(sent).toEqual([{ based_on: 'position-1-after-1', archived: false }]);
		expect(isArchived(notebook)).toBe(false);
		expect(now()).toEqual(inUse);
	});

	it('is the same when someone else brought it back already', async () => {
		const { notebook, sent, archiving, now } = await openArchived();
		setArchived(notebook, false);

		await archiving.bringBack();

		expect(sent).toHaveLength(1);
		expect(now()).toEqual(inUse);
	});

	it('sends one request at a time', async () => {
		const { net, sent, archiving, now } = await openArchived();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);

		const tries = [archiving.bringBack(), archiving.bringBack()];

		expect(now().saving).toBe(true);
		resolve(undefined);
		await Promise.all(tries);
		expect(sent).toHaveLength(1);
		expect(now()).toEqual(inUse);
	});

	it('shows the campaign in use also when it cannot be read after that', async () => {
		const { net, reader, archiving, now } = await openArchived();
		let isDone = false;
		net.instead = ({ method }) => {
			if (method === 'PATCH') isDone = true;
			return isDone && method === 'GET' ? down() : undefined;
		};

		await archiving.bringBack();

		expect(reader.failed).toBe(true);
		expect(now()).toEqual(inUse);
	});

	it('says that it was archived again meanwhile, and brings it back when the user chooses to again', async () => {
		const { notebook, sent, archiving, now } = await openArchived();
		setArchived(notebook, false);
		setArchived(notebook, true);

		await archiving.bringBack();

		expect(isArchived(notebook)).toBe(true);
		expect(now()).toEqual(failed(m.campaign_archived_again()));

		await archiving.bringBack();

		expect(sent).toHaveLength(2);
		expect(now()).toEqual(inUse);
	});

	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(down), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended]
	])('says why after %s, and can be tried again', async (_, instead, why) => {
		const { net, archiving, now } = await openArchived();
		net.instead = instead;

		await archiving.bringBack();

		expect(now()).toEqual(failed(why()));
		net.instead = () => undefined;
		await archiving.bringBack();
		expect(now()).toEqual(inUse);
	});

	it('says no more why it failed once a read finds that it did arrive', async () => {
		const { notebook, net, archiving, now } = await openArchived();
		net.instead = onPatch(() => {
			setArchived(notebook, false);
			return lost();
		});

		await archiving.bringBack();

		expect(now()).toEqual(inUse);
	});

	it('is not sent for someone else who is logged in by then', async () => {
		const { notebook, sent, archiving, now } = await openArchived();
		logInAsJoost(notebook);

		await archiving.bringBack();

		expect(sent).toEqual([]);
		expect(now()).toEqual(failed(m.not_saved_another_user()));
	});

	it('says nothing to another user whose page it is by the time it ends', async () => {
		const { notebook, net, reader, archiving, now } = await openArchived();
		net.instead = onPatch(async () => {
			logInAsJoost(notebook);
			await reader.read();
			return undefined;
		});

		await archiving.bringBack();

		expect(now()).toEqual({ ...inUse, says: undefined });
	});

	it('says nothing to another user whom the read after a lost answer finds', async () => {
		const { notebook, net, archiving, now } = await openArchived();
		net.instead = onPatch(() => {
			setArchived(notebook, false);
			logInAsJoost(notebook);
			return lost();
		});

		await archiving.bringBack();

		expect(now()).toEqual({ ...inUse, says: undefined });
	});

	it('stops saying why it failed as the user goes on', async () => {
		const { net, archiving } = await openArchived();
		net.instead = onPatch(down);
		await archiving.bringBack();
		expect(archiving.whyNotBroughtBack).toBeTruthy();

		archiving.forget();

		expect(archiving.whyNotBroughtBack).toBeUndefined();
	});

	it('goes by what the refusal said when nothing can be read after it', async () => {
		const { notebook, net, sent, archiving, now } = await openArchived();
		setArchived(notebook, false);
		setArchived(notebook, true);
		net.instead = readsFail;

		await archiving.bringBack();
		expect(now()).toEqual(failed(m.campaign_archived_again()));
		await archiving.bringBack();

		expect(sent).toHaveLength(2);
		expect(now()).toEqual(inUse);
	});
});

describe('archiving the open campaign', { tags: ['small'] }, () => {
	it('sends what the user saw, and says no more than that it is archived', async () => {
		const { notebook, sent, archiving, now } = await openInUse();

		await archiving.archive();

		expect(sent).toEqual([{ based_on: 'position-1', archived: true }]);
		expect(isArchived(notebook)).toBe(true);
		expect(now()).toEqual(archived);
	});

	it('sends one request at a time', async () => {
		const { net, sent, archiving, now } = await openInUse();
		const { promise, resolve } = Promise.withResolvers<undefined>();
		net.instead = onPatch(() => promise);

		const tries = [archiving.archive(), archiving.archive()];

		expect(now().saving).toBe(true);
		resolve(undefined);
		await Promise.all(tries);
		expect(sent).toHaveLength(1);
		expect(now()).toEqual(archived);
	});

	it('has bringing back wait, also once a read finds it archived before the answer comes', async () => {
		const { notebook, net, sent, reader, archiving, now } = await openInUse();
		const [arrived, answered] = [
			Promise.withResolvers<undefined>(),
			Promise.withResolvers<undefined>()
		];
		net.instead = onPatch(async (request) => {
			const answer = await serving(notebook)(request);
			arrived.resolve(undefined);
			await answered.promise;
			return answer;
		});
		const archive = archiving.archive();
		await arrived.promise;
		await reader.read();
		expect(now()).toEqual({ ...archived, saving: true });

		const bringingBack = archiving.bringBack();
		answered.resolve(undefined);
		await Promise.all([archive, bringingBack]);

		expect(sent).toHaveLength(1);
		expect(now()).toEqual(archived);
	});

	it('sends nothing for a campaign that was read as archived by then', async () => {
		const { notebook, sent, reader, archiving, now } = await openInUse();
		setArchived(notebook, true);
		await reader.read();

		await archiving.archive();

		expect(sent).toEqual([]);
		expect(now()).toEqual(archived);
	});

	it('is the same when someone else archived it already', async () => {
		const { notebook, sent, archiving, now } = await openInUse();
		setArchived(notebook, true);

		await archiving.archive();

		expect(sent).toHaveLength(1);
		expect(now()).toEqual(archived);
	});

	it('shows it archived when nothing can be read after that, and can bring it back', async () => {
		const { notebook, net, reader, archiving, now } = await openInUse();
		net.instead = readsFail;

		await archiving.archive();
		expect(reader.failed).toBe(true);
		expect(now()).toEqual(archived);
		await archiving.bringBack();

		expect(isArchived(notebook)).toBe(false);
		expect(archiving.whyNotBroughtBack).toBeUndefined();
		expect(now()).toEqual(inUse);
	});

	it('says that it was brought back meanwhile, and archives it when the user chooses to again', async () => {
		const { notebook, sent, archiving, now } = await openInUse();
		setArchived(notebook, true);
		setArchived(notebook, false);

		await archiving.archive();

		expect(isArchived(notebook)).toBe(false);
		expect(now()).toEqual(notArchived(m.campaign_brought_back_again()));
		expect(archiving.whyNotBroughtBack).toBeUndefined();

		await archiving.archive();

		expect(sent).toHaveLength(2);
		expect(now()).toEqual(archived);
	});

	it.each<[string, Instead, () => string]>([
		['no answer', onPatch(lost), m.server_unreachable],
		['a server that cannot save', onPatch(down), () => m.server_error({ status: 503 })],
		['a login that ended', () => notLoggedIn(), m.login_ended]
	])('says why after %s, and can be tried again', async (_, instead, why) => {
		const { net, archiving, now } = await openInUse();
		net.instead = instead;

		await archiving.archive();

		expect(now()).toEqual(notArchived(why()));
		net.instead = () => undefined;
		await archiving.archive();
		expect(now()).toEqual(archived);
	});

	it('says no more why it failed once a read finds that it did arrive', async () => {
		const { notebook, net, archiving, now } = await openInUse();
		net.instead = onPatch(() => {
			setArchived(notebook, true);
			return lost();
		});

		await archiving.archive();

		expect(now()).toEqual(archived);
	});

	it('can be tried again when neither the answer nor a read arrived', async () => {
		const { notebook, net, archiving, now } = await openInUse();
		net.instead = (request) => {
			if (request.method !== 'PATCH') return readsFail(request);
			setArchived(notebook, true);
			return lost();
		};
		await archiving.archive();
		expect(now()).toEqual(notArchived(m.server_unreachable()));
		net.instead = readsFail;

		await archiving.archive();

		expect(now()).toEqual(archived);
	});

	it('is not sent for someone else who is logged in by then', async () => {
		const { notebook, sent, archiving, now } = await openInUse();
		logInAsJoost(notebook);

		await archiving.archive();

		expect(sent).toEqual([]);
		expect(now()).toEqual(notArchived(m.not_saved_another_user()));
	});
});

describe('what a later read makes of a try that failed', { tags: ['small'] }, () => {
	/** A try to archive that got this answer, with the campaign in use still. */
	async function afterFailed(instead: Instead) {
		const page = await openInUse();
		page.net.instead = instead;
		await page.archiving.archive();
		page.net.instead = () => undefined;
		return page;
	}

	it('is that the reason stays while the campaign is in use still', async () => {
		const { reader, archiving, now } = await afterFailed(onPatch(down));

		await reader.read();
		archiving.look();

		expect(now()).toEqual(notArchived(m.server_error({ status: 503 })));
	});

	it('is that the reason goes once the campaign is archived', async () => {
		const { notebook, reader, archiving, now } = await afterFailed(onPatch(down));
		setArchived(notebook, true);

		await reader.read();
		archiving.look();

		expect(now()).toEqual(archived);
	});

	it.each<[string, Instead, () => string]>([
		[
			'an ended login is said until the user is logged in again',
			() => notLoggedIn(),
			m.login_ended
		],
		['another user is said until a read succeeds', asJoost, m.not_saved_another_user]
	])('is that %s', async (_, instead, why) => {
		const { reader, archiving, now } = await afterFailed(instead);
		archiving.look();
		expect(now()).toEqual(notArchived(why()));

		await reader.read();
		archiving.look();

		expect(now().whyNot).toBeUndefined();
	});
});
