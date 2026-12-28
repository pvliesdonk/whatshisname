// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// Who is logged in, the server's version and logging out, in the bar's menu.

import { fireEvent, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Answer } from '#lib/api/client.ts';
import { login } from '#lib/login.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { saltRoad, serving } from '../../../tests/support/campaign.ts';
import { answered, renderWith, setUp, tearDown } from '../../../tests/support/page.ts';
import { notLoggedIn } from '../../../tests/support/problems.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../tests/support/navigation.ts')).state);

// The name, the version and Log out are in the top bar's menu, which is
// closed: jsdom implements no popover, so it cannot open it, and a role query
// has to include what is hidden.
const inMenu = { hidden: true };

describe('the page', { tags: ['medium'] }, () => {
	beforeEach(() => {
		setUp();
		vi.stubGlobal('fetch', serving(saltRoad()));
	});
	afterEach(tearDown);

	it('says it is asking the server until the server answers', () => {
		renderWith(new Promise(() => undefined));

		expect(screen.getByRole('status', inMenu).textContent.trim()).toBe(m.server_asking());
	});

	it("shows the server's name and version once it answers", async () => {
		renderWith(answered);

		expect((await screen.findByText('Server: Whatshisname 1.2.3')).getAttribute('role')).toBe(
			'status'
		);
	});

	it('says so when the server could not be reached', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'unreachable' }));

		expect(await screen.findByText('The server did not answer.')).toBeTruthy();
	});

	it('names the error status the server answered with', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'status', status: 503 }));

		expect(await screen.findByText('The server answered with error 503.')).toBeTruthy();
	});

	it('says so when the answer could not be read', async () => {
		renderWith(Promise.resolve({ ok: false, reason: 'unreadable' }));

		expect(await screen.findByText(m.server_unreadable())).toBeTruthy();
	});

	it('shows the name the user is logged in as', async () => {
		renderWith(answered);

		expect(await screen.findByText('Logged in as Zoë')).toBeTruthy();
	});

	it('leaves an ended login to the layout, naming no error and no name', async () => {
		vi.stubGlobal('fetch', () => Promise.resolve(notLoggedIn()));
		const ended = Promise.resolve<Answer<never>>({ ok: false, reason: 'login-ended' });
		renderWith(ended, ended);
		await vi.waitFor(() => {
			expect(login.ended).toBe(true);
		});
		flushSync();

		const texts = [
			screen.getByRole('status', inMenu),
			...screen.getAllByRole('paragraph', inMenu)
		].map((p) => p.textContent.trim());
		expect(texts.filter((text) => text !== '')).toEqual([]);
		expect(screen.queryByRole('alert')).toBeNull();
		expect(screen.queryByRole('button', { name: m.campaign_try_again() })).toBeNull();
	});

	it('stops naming who is logged in once a later call finds the login ended', async () => {
		renderWith(answered);
		await screen.findByText('Logged in as Zoë');

		login.ended = true;
		flushSync();

		expect(screen.queryByText('Logged in as Zoë')).toBeNull();
	});

	it('says it could not learn who is logged in on any other failure', async () => {
		renderWith(answered, Promise.resolve({ ok: false, reason: 'unreachable' }));

		expect(await screen.findByText(m.me_unknown())).toBeTruthy();
	});

	it('offers to log out while someone is logged in', async () => {
		renderWith(answered);

		expect(await screen.findByRole('button', { name: m.log_out(), ...inMenu })).toBeTruthy();
	});

	it('offers no logout once the login has ended', async () => {
		renderWith(answered);
		await screen.findByRole('button', { name: m.log_out(), ...inMenu });

		login.ended = true;
		flushSync();

		expect(screen.queryByRole('button', { name: m.log_out(), ...inMenu })).toBeNull();
	});

	it('offers no logout when it does not know who is logged in', async () => {
		renderWith(answered, Promise.resolve({ ok: false, reason: 'unreachable' }));
		await screen.findByText(m.me_unknown());

		expect(screen.queryByRole('button', { name: m.log_out(), ...inMenu })).toBeNull();
	});

	it('logs out when asked, and then names nobody', async () => {
		const asked = answerLogOut(() => new Response(null, { status: 204 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		await vi.waitFor(() => {
			expect(login.loggedOut).toBe(true);
		});
		expect(asked).toEqual([['POST', '/api/logout']]);
		expect(screen.queryByText('Logged in as Zoë')).toBeNull();
	});

	it('says logging out is not possible when this login has no logout', async () => {
		answerLogOut(() => new Response(null, { status: 404 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(m.log_out_not_possible());
		expect(login.ended).toBe(false);
	});

	it('says the user is still logged in when the server could not end the login session', async () => {
		answerLogOut(() => new Response(null, { status: 503 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(
			'Logging out failed. You are still logged in.'
		);
		expect(login.ended).toBe(false);
	});

	it('says logging out failed on any other failure', async () => {
		answerLogOut(() => new Response(null, { status: 500 }));
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		expect((await screen.findByRole('alert')).textContent).toBe(m.log_out_failed());
	});

	it('clears what a failed logout said when someone tries again', async () => {
		answerLogOut(() => new Response(null, { status: 500 }));
		renderWith(answered);
		const logOutButton = await screen.findByRole('button', { name: m.log_out(), ...inMenu });
		await fireEvent.click(logOutButton);
		await screen.findByRole('alert');
		vi.stubGlobal('fetch', () => new Promise(() => undefined));

		await fireEvent.click(logOutButton);

		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('leaves an ended login to the layout when logging out finds it ended', async () => {
		answerLogOut(notLoggedIn);
		renderWith(answered);

		await fireEvent.click(await screen.findByRole('button', { name: m.log_out(), ...inMenu }));

		await vi.waitFor(() => {
			expect(login.ended).toBe(true);
		});
		expect(login.loggedOut).toBe(false);
		expect(screen.queryByRole('alert')).toBeNull();
	});
});

/** Answer the logout with what `answer` makes, keeping each call's method and path. */
function answerLogOut(answer: () => Response): string[][] {
	const asked: string[][] = [];
	const campaign = serving(saltRoad());
	vi.stubGlobal('fetch', (request: Request) => {
		const { pathname } = new URL(request.url);
		if (pathname !== '/api/logout') return campaign(request);
		asked.push([request.method, pathname]);
		return Promise.resolve(answer());
	});
	return asked;
}
