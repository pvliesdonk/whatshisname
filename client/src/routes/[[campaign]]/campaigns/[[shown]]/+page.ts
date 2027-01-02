// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// #/campaigns and #/campaigns/<a campaign's id> are this route's. It takes an address of three parts
// too, #/<a campaign's id>/campaigns/<anything>, which shows what any other of three parts does
// (docs/design/reference/sveltekit-hash-navigation.md, An address that no route has).
export const load: PageLoad = ({ params }) => {
	if (params.campaign !== undefined && params.shown !== undefined) error(404);
};
