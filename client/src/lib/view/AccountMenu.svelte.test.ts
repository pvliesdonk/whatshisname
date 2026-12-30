// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { Answer, User, VersionInfo } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import AccountMenu from './AccountMenu.svelte';

const zoe: Answer<User> = {
	ok: true,
	value: {
		id: '0193e0a0-0000-7000-8000-000000000001',
		name: 'Zoë',
		subject: 'subject-z',
		preferred_username: 'zoe',
		is_admin: false,
		notebook_has_admin: false
	}
};
const version: Answer<VersionInfo> = {
	ok: true,
	value: { name: 'Whatshisname', version: '1.2.3' }
};
const unreachable: Answer<never> = { ok: false, reason: 'unreachable' };
const ended: Answer<never> = { ok: false, reason: 'login-ended' };
const status = (code: number): Answer<never> => ({ ok: false, reason: 'status', status: code });

/** The menu's content; by default the server says it is Zoë, and logs her out when asked. */
function renderMenu(
	props: {
		me?: Promise<Answer<User>>;
		version?: Promise<Answer<VersionInfo>>;
		logOut?: () => Promise<Answer<null>>;
	} = {}
) {
	const onloggedout = vi.fn();
	const onproblem = vi.fn();
	const { rerender } = render(AccountMenu, {
		me: Promise.resolve(zoe),
		version: Promise.resolve(version),
		loginEnded: false,
		menuId: 'the-menu',
		logOut: () => Promise.resolve({ ok: true, value: null }),
		onloggedout,
		onproblem,
		...props
	});
	return { rerender, onloggedout, onproblem };
}

const logOutButton = () => screen.findByRole('button', { name: m.log_out() });
const noLogOutButton = () => screen.queryByRole('button', { name: m.log_out() });

describe("the account in the top bar's menu", { tags: ['medium'] }, () => {
	it('says it is asking the server for its version until it answers', async () => {
		renderMenu({ version: new Promise(() => undefined) });
		await logOutButton();

		expect(screen.getByRole('status').textContent.trim()).toBe(m.server_asking());
	});

	it("shows the server's name and version once it answers", async () => {
		renderMenu();

		expect((await screen.findByText('Server: Whatshisname 1.2.3')).getAttribute('role')).toBe(
			'status'
		);
	});

	it('names the error status the server answered with instead of its version', async () => {
		renderMenu({ version: Promise.resolve(status(503)) });

		expect(
			(await screen.findByText('The server answered with error 503.')).getAttribute('role')
		).toBe('status');
	});

	it('names who is logged in, in a polite live region', async () => {
		renderMenu();

		expect((await screen.findByText('Logged in as Zoë')).getAttribute('aria-live')).toBe('polite');
	});

	it('neither names anyone nor offers to log out once the login has ended', async () => {
		const { rerender } = renderMenu();
		await logOutButton();

		await rerender({ loginEnded: true });

		expect(screen.queryByText('Logged in as Zoë')).toBeNull();
		expect(screen.queryByText(m.me_unknown())).toBeNull();
		expect(noLogOutButton()).toBeNull();
	});

	it('says it could not learn who is logged in, and offers no logout', async () => {
		renderMenu({ me: Promise.resolve(unreachable) });

		expect(await screen.findByText(m.me_unknown())).toBeTruthy();
		expect(noLogOutButton()).toBeNull();
	});

	it('says nothing of an ended login that the server answered with', async () => {
		renderMenu({ me: Promise.resolve(ended), version: Promise.resolve(ended) });

		await vi.waitFor(() => {
			expect(screen.getByRole('status').textContent.trim()).toBe('');
		});
		expect(screen.queryByText(m.me_unknown())).toBeNull();
		expect(noLogOutButton()).toBeNull();
	});

	it('closes the menu that it is in as it logs out', async () => {
		renderMenu();

		const button = await logOutButton();

		expect(button.getAttribute('popovertarget')).toBe('the-menu');
		expect(button.getAttribute('popovertargetaction')).toBe('hide');
	});

	it('tells its caller that the user is logged out, once the server says so', async () => {
		let answer: (answer: Answer<null>) => void = () => undefined;
		const logOut = vi.fn(() => new Promise<Answer<null>>((resolve) => (answer = resolve)));
		const { onloggedout, onproblem } = renderMenu({ logOut });

		await fireEvent.click(await logOutButton());
		expect(logOut).toHaveBeenCalledOnce();
		expect(onloggedout).not.toHaveBeenCalled();
		answer({ ok: true, value: null });

		await vi.waitFor(() => {
			expect(onloggedout).toHaveBeenCalledOnce();
		});
		expect(onproblem.mock.calls).toEqual([[undefined]]);
	});

	it.each([
		['this login has no logout', status(404), 'Logging out is not possible with this login.'],
		[
			'the server could not end the login session',
			status(503),
			'Logging out failed. You are still logged in.'
		],
		['the server has another error', status(500), 'Logging out failed.'],
		['the server does not answer', unreachable, 'Logging out failed.']
	])('takes back the last problem and gives the new one when %s', async (_, answer, problem) => {
		const { onloggedout, onproblem } = renderMenu({ logOut: () => Promise.resolve(answer) });

		await fireEvent.click(await logOutButton());

		await vi.waitFor(() => {
			expect(onproblem.mock.calls).toEqual([[undefined], [problem]]);
		});
		expect(onloggedout).not.toHaveBeenCalled();
	});

	it('leaves it to the layout when logging out finds the login ended', async () => {
		const answer = Promise.resolve(ended);
		const { onloggedout, onproblem } = renderMenu({ logOut: () => answer });

		await fireEvent.click(await logOutButton());
		await answer;
		await Promise.resolve();

		expect(onproblem.mock.calls).toEqual([[undefined]]);
		expect(onloggedout).not.toHaveBeenCalled();
	});
});
