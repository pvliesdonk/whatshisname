// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A page around a component whose field offers entities for an @, for tests that draw that
// component by itself: the page is what says where the offers come from
// (docs/design/architecture.md, Client).

import type { Component, ComponentInternals } from 'svelte';
import { createApi } from '#lib/api/client.ts';
import { setMentionSource } from '#lib/view/mention-offer.svelte.ts';
import { saltRoad, serving } from './campaign.ts';

/** The entities a field on that page can offer: The Bitter Cup and Find the ferryman. */
export const { entities } = saltRoad();
const lists = saltRoad().lists.filter(({ archived }) => !archived);

/**
 * Draws a component as a page does that knows the campaign of saltRoad().
 *
 * @param drawn - The component.
 * @returns It, to give to render(), with a context of its own: `context: new Map()`.
 */
export function onPage<
	Props extends Record<string, unknown>,
	Exports extends Record<string, unknown>,
	Bindings extends keyof Props | ''
>(drawn: Component<Props, Exports, Bindings>): Component<Props, Exports, Bindings> {
	const api = createApi({ baseUrl: 'http://api.test', fetch: serving(saltRoad()) });
	const page = (internals: ComponentInternals, props: Props) => {
		setMentionSource({ api, known: () => ({ campaign: 'salt-road', lists, entities }) });
		return drawn(internals, props);
	};
	return page;
}
