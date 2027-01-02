// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import type { Entity, List } from '#lib/api/client.ts';
import { m } from '#lib/paraglide/messages.js';
import EntityList from './EntityList.svelte';

const places: List = {
	id: 'places',
	name: 'Places',
	place: 2,
	has_checkbox: false,
	has_nesting: false,
	archived: false
};

const entities: Entity[] = [
	{
		id: 'inn',
		list_id: 'places',
		title: 'The Bitter Cup',
		summary: 'The only inn.',
		parent_id: null,
		latest_session_number: 3
	},
	{
		id: 'jetty',
		list_id: 'places',
		title: 'The ferry landing',
		summary: '',
		parent_id: null,
		latest_session_number: null
	},
	{
		id: 'village',
		list_id: 'places',
		title: 'Brackwater',
		summary: 'A salt-mining village.',
		parent_id: null,
		latest_session_number: 1
	}
];

/** An entity's address, as the page would give it. */
const href = (entity: string): string => `#/${entity}`;

function rows() {
	return within(screen.getByRole('list', { name: 'Places' })).getAllByRole('listitem');
}

describe("a list's rows", { tags: ['medium'] }, () => {
	it('shows each entity in the order given, named by the list', () => {
		render(EntityList, { list: places, entities, href, current: undefined });

		expect(rows().map((row) => row.querySelector('.title')?.textContent)).toEqual([
			'The Bitter Cup',
			'The ferry landing',
			'Brackwater'
		]);
	});

	it('shows the title, the latest session and the summary of a row', () => {
		render(EntityList, { list: places, entities, href, current: undefined });

		const [inn] = rows();
		expect(inn?.textContent.replace(/\s+/g, ' ').trim()).toBe(
			`The Bitter Cup ${m.row_latest_session({ number: 3 })} The only inn.`
		);
	});

	it('shows no session and no summary for an entity that has neither', () => {
		render(EntityList, { list: places, entities, href, current: undefined });

		const jetty = rows()[1];
		expect(jetty?.textContent.trim()).toBe('The ferry landing');
	});

	it("links each row, the whole of it, to its entity's address", () => {
		render(EntityList, { list: places, entities, href, current: undefined });

		const links = screen.getAllByRole('link');
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'#/inn',
			'#/jetty',
			'#/village'
		]);
		expect(rows()[0]?.firstElementChild).toBe(links[0]);
		expect(links[0]?.textContent).toBe(rows()[0]?.textContent);
	});

	it('says that a list with no entities is empty', () => {
		render(EntityList, { list: places, entities: [], href, current: undefined });

		expect(screen.queryByRole('list')).toBeNull();
		expect(screen.getByText(m.list_empty({ list: 'Places' }))).toBeTruthy();
	});

	it('marks the row of the entity in view, and no other', () => {
		render(EntityList, { list: places, entities, href, current: entities[1]?.id });

		const marked = screen.getAllByRole('link').map((link) => link.getAttribute('aria-current'));
		expect(marked).toEqual(entities.map((_, at) => (at === 1 ? 'page' : null)));
	});

	it('highlights the row of the entity just added, and no other', () => {
		render(EntityList, {
			list: places,
			entities,
			href,
			current: undefined,
			added: 'jetty'
		});

		const marked = screen.getAllByRole('link').map((link) => 'added' in link.dataset);
		expect(marked).toEqual([false, true, false]);
	});

	it('shows a row as text, with no link, while there is no panel to open', () => {
		render(EntityList, { list: places, entities, current: undefined });

		expect(screen.queryAllByRole('link')).toEqual([]);
		expect(rows()[0]?.textContent).toContain('The Bitter Cup');
		expect(rows()[0]?.textContent).toContain('The only inn.');
	});

	it('shows markup in a title or a summary as the text it is', () => {
		const written = { title: '<b>Bold</b> plans', summary: '<img src=x onerror=alert(1)>' };
		const plans: Entity = {
			id: 'plans',
			list_id: 'places',
			parent_id: null,
			latest_session_number: null,
			...written
		};
		render(EntityList, { list: places, entities: [plans], current: undefined });

		expect(screen.getByText(written.title)).toBeTruthy();
		expect(screen.getByText(written.summary)).toBeTruthy();
	});
});
