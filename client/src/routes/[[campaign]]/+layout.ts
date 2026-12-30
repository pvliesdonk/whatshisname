// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { createApi, readCurrentUser, readVersion } from '#lib/api/client.ts';
import { apiBaseUrl } from '#lib/config.ts';
import { endLogin } from '#lib/login.svelte.ts';
import type { LayoutLoad } from './$types';

// The answers are passed on as promises, not awaited, so that the page shows
// at once and fills each in when the server answers. `satisfies` keeps the
// shape of the data, which the page's props are typed from: SvelteKit gives a
// page the data of the layouts above it too.
export const load = (({ fetch }) => {
	const api = createApi({ baseUrl: apiBaseUrl(), fetch, onLoginEnded: endLogin });
	return { version: readVersion(api), me: readCurrentUser(api) };
}) satisfies LayoutLoad;
