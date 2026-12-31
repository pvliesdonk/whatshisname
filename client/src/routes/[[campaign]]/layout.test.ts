// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayoutLoad } from './$types';
import type { User } from '#lib/api/client.ts';
import { login } from '#lib/login.svelte.ts';
import { notLoggedIn } from '../../../tests/support/problems.ts';
import { load } from './+layout.ts';

type LoadEvent = Parameters<LayoutLoad>[0];

const zoe: User = {
	id: '0193e0a0-0000-7000-8000-000000000001',
	name: 'Zoë',
	subject: 'subject-z',
	preferred_username: 'zoe',
	is_admin: false,
	notebook_has_admin: false
};

describe('the load function above a campaign’s screens', { tags: ['small'] }, () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		login.ended = false;
	});

	it('asks the server for its version and who is logged in, at the configured address, through the fetch it is given', async () => {
		vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
		const urls: string[] = [];
		const fetch = (request: Request) => {
			urls.push(request.url);
			const body = request.url.endsWith('/api/me')
				? zoe
				: { name: 'Whatshisname', version: '1.2.3' };
			return Promise.resolve(Response.json(body));
		};

		// The load function reads nothing of its event but fetch.
		const data = load({ fetch } as unknown as LoadEvent);

		expect(await data.version).toEqual({
			ok: true,
			value: { name: 'Whatshisname', version: '1.2.3' }
		});
		expect(await data.me).toEqual({ ok: true, value: zoe });
		expect(urls.toSorted()).toEqual(['http://api.test/api/me', 'http://api.test/api/version']);
	});

	it('notes that the login has ended when the server says nobody is logged in', async () => {
		vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
		const fetch = () => Promise.resolve(notLoggedIn());

		const data = load({ fetch } as unknown as LoadEvent);
		await Promise.all([data.version, data.me]);

		expect(login.ended).toBe(true);
	});
});
