// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the tests of a campaign that is being made ask of a server, and what it has then.

import type { CampaignToMake } from '#lib/api/client.ts';
import { askingToAdd } from './adding-members.ts';
import { saltRoad, type Notebook } from './campaign.ts';

/** The notebook with the Salt Road, whose user Zoë is an admin. */
export function adminsNotebook(): Notebook {
	const notebook = saltRoad();
	notebook.user = { ...notebook.user, is_admin: true, notebook_has_admin: true };
	return notebook;
}

/** An API client of a server, and each campaign that the server was asked to make. */
export function askingToMake(server: (request: Request) => Promise<Response>) {
	const sent: CampaignToMake[] = [];
	const { api } = askingToAdd(async (request) => {
		if (request.method === 'POST') sent.push((await request.clone().json()) as CampaignToMake);
		return server(request);
	});
	return { api, sent };
}

/** Each campaign that was made, by name, with its first member's name and the user or the username they have. */
export const madeIn = ({ madeCampaigns, othersMembers }: Notebook) =>
	Object.values(madeCampaigns).map(({ made }) => {
		const member = othersMembers[made.id]?.[0];
		return [made.name, member?.name, member?.user_id ?? member?.waits_for];
	});
