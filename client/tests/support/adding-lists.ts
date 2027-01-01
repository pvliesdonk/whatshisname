// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the tests of a list that is being added ask of a server, and what it has then.

import type { ListToAdd } from '#lib/api/client.ts';
import { askingToAdd } from './adding-members.ts';
import type { Notebook } from './campaign.ts';

/** An API client of a server, and each list that the server was asked to add. */
export function askingToAddList(server: (request: Request) => Promise<Response>) {
	const sent: ListToAdd[] = [];
	const { api } = askingToAdd(async (request) => {
		if (request.method === 'POST') sent.push((await request.clone().json()) as ListToAdd);
		return server(request);
	});
	return { api, sent };
}

/** The names of a campaign's lists, in their order: those in use, and after an addition the archived ones. */
export const listNamesIn = ({ lists }: Notebook) => lists.map(({ name }) => name);
