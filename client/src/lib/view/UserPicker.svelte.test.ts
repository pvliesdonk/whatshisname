// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The sheet in which a user is chosen, for the first member of a campaign that is still to be made.
// For a member of a campaign it is checked on the roster, in src/routes/[[campaign]]/roster/, and whom
// it finds in users-to-link.test.ts.

import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApi, type UserToLink } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import { UsersToLink } from '#lib/users-to-link.svelte.ts';
import { serving } from '../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { adminsNotebook } from '../../../tests/support/making-campaigns.ts';
import UserPicker from './UserPicker.svelte';

let takeAway: () => void;

beforeEach(() => {
	takeAway = standInForDialogs();
});
afterEach(() => {
	cleanup();
	takeAway();
});

it(
	'says that only an admin may see every user, and by Try again offers each of them',
	{ tags: ['medium'] },
	async () => {
		const notebook = adminsNotebook();
		notebook.user = { ...notebook.user, is_admin: false };
		const api = createApi({ baseUrl: 'http://api.test', fetch: serving(notebook) });
		const users = new UsersToLink(api, undefined);
		const onchoose = vi.fn<(user: UserToLink) => void>();
		const nothing = () => undefined;
		const asked = { name: 'Noor', users, saving: false, whyNot: undefined };
		render(UserPicker, { props: { ...asked, onchoose, onwait: nothing, onclose: nothing } });
		await users.read();
		const why = await screen.findByRole('alert');
		expect(why.textContent).toBe(m.only_an_admin());

		notebook.user = { ...notebook.user, is_admin: true };
		await fireEvent.click(screen.getByRole('button', { name: m.campaign_try_again() }));

		await fireEvent.click(await screen.findByRole('button', { name: /^Zoë/ }));
		expect(onchoose.mock.lastCall?.[0]).toMatchObject({ id: 'user-zoe', member: null });
		expect(screen.queryByRole('alert')).toBeNull();
		expect(screen.getAllByRole('listitem')).toHaveLength(3);
	}
);
