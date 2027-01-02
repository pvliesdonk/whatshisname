// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The panel of an entity whose list is archived, which no tab of the main screen shows.

import { fireEvent, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeptTexts } from '#lib/kept-texts.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	bringListBack,
	entry,
	putListAway,
	serving,
	setArchived,
	type Notebook
} from '../../../../tests/support/campaign.ts';
import { arrive, inSaltRoad, state } from '../../../../tests/support/navigation.ts';
import {
	answered,
	chooseToChange,
	renderAt,
	renderWith,
	returnToThePage,
	withJournal
} from '../../../../tests/support/page.ts';
import { list, tapPlus } from '../../../../tests/support/page-adding.ts';
import {
	field,
	journal,
	press,
	setUpWriting,
	tearDownWriting,
	write
} from '../../../../tests/support/page-writing.ts';

vi.mock(
	'$app/navigation',
	async () => (await import('../../../../tests/support/navigation.ts')).navigation
);
vi.mock('$app/state', async () => (await import('../../../../tests/support/navigation.ts')).state);

const WELL = 'The well sings';
/** What the panel says of an entity in this archived list. */
const says = (list: string) => m.panel_list_archived({ list });
const moveSheet = async () => within(await screen.findByRole('dialog', { name: m.move_heading() }));
/** The names of the lists that have a tab. */
const tabs = () =>
	screen.getAllByRole('radio', { hidden: true }).map((tab) => tab.getAttribute('value'));

describe('the panel of an entity whose list is archived', { tags: ['medium'] }, () => {
	beforeEach(setUpWriting);
	afterEach(tearDownWriting);

	/** The campaign, where the well has an entry and the inn's journal mentions it. */
	function withWell(): Notebook {
		const notebook = withJournal();
		notebook.journals = {
			...notebook.journals,
			inn: [
				{
					...entry(2, 'They say @[e:well].'),
					mentioned_entities: [{ id: 'well', title: WELL }]
				}
			],
			well: [entry(1, 'Only at night.')]
		};
		vi.stubGlobal('fetch', serving(notebook));
		return notebook;
	}
	const wellPanel = () => screen.findByRole('article', { name: WELL });

	it('opens at its address, which a mention leads to, and says that the list is archived', async () => {
		withWell();
		const page = renderAt('inn');
		const mention = await screen.findByRole('link', { name: WELL });
		expect(mention.getAttribute('href')).toBe('#/salt-road/well');

		await page.rerender({ params: inSaltRoad('well') });

		const panel = within(await wellPanel());
		expect(panel.getByText(says('Rumours'))).toBeTruthy();
		expect(await panel.findByText('Only at night.')).toBeTruthy();
		expect(screen.queryByText(m.entity_not_there())).toBeNull();
		expect(tabs()).toEqual(['quests', 'places']);
	});

	it('is where the entity is corrected and written about', async () => {
		withWell();
		renderAt('well');
		await field();

		await write('It hummed.');
		expect(await journal().findByText('It hummed.')).toBeTruthy();

		await chooseToChange();
		const title = screen.getByRole('textbox', { name: m.correct_title() });
		await fireEvent.input(title, { target: { value: 'The well hums' } });
		await press(m.correct_save());

		expect(await screen.findByRole('article', { name: 'The well hums' })).toBeTruthy();
		expect(screen.getByText(says('Rumours'))).toBeTruthy();
	});

	it('has Move, which offers the lists in use, and says nothing of the list once the entity is in one', async () => {
		withWell();
		renderAt('well');
		await wellPanel();

		await press(m.panel_move());
		const sheet = await moveSheet();
		const offered = within(sheet.getByRole('list')).getAllByRole('button');
		expect(offered.map((each) => each.textContent.trim())).toEqual(['Quests', 'Places']);
		await fireEvent.click(sheet.getByRole('button', { name: 'Places' }));

		await vi.waitFor(() => {
			expect(screen.queryByText(says('Rumours'))).toBeNull();
		});
		const panel = within(await wellPanel());
		expect(panel.getByText(m.move_done({ list: 'Places' }))).toBeTruthy();
		expect(panel.getByRole('button', { name: m.panel_back({ list: 'Places' }) })).toBeTruthy();
		expect(screen.getByRole('radio', { name: 'Places', hidden: true })).toHaveProperty(
			'checked',
			true
		);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(panel.getByRole('button', { name: m.panel_more() }));
		});
	});

	it('opens the lists with the focus on Cancel, which moves nothing, as none of them is its own', async () => {
		withWell();
		renderAt('well');
		await wellPanel();

		await press(m.panel_move());

		const sheet = await moveSheet();
		expect(sheet.getByRole('button', { name: m.sheet_cancel() })).toHaveProperty('autofocus', true);
		for (const each of within(sheet.getByRole('list')).getAllByRole('button'))
			expect(each).not.toHaveProperty('autofocus', true);
	});

	it('stays open, with what was typed, when its list is archived and when it is in use again', async () => {
		const notebook = withWell();
		renderAt('inn');
		const typed = await field();
		await fireEvent.input(typed, { target: { value: 'Dark by nine.' } });

		putListAway(notebook, 'places');
		returnToThePage();

		expect(await screen.findByText(says('Places'))).toBeTruthy();
		expect(await field()).toBe(typed);
		expect(typed.value).toBe('Dark by nine.');
		expect(tabs()).toEqual(['quests']);

		bringListBack(notebook, 'places');
		returnToThePage();

		await vi.waitFor(() => {
			expect(screen.queryByText(says('Places'))).toBeNull();
		});
		expect(await field()).toBe(typed);
		expect(tabs()).toEqual(['quests', 'places']);
	});

	it('has the text that was kept for it, which the main screen names as not saved and not as left over', async () => {
		const notebook = withWell();
		const place = { user: notebook.user.id, entity: 'well', title: WELL };
		new KeptTexts(() => localStorage, 'salt-road').of(place).text = 'It hummed.';
		const page = renderWith(answered);
		expect(await screen.findByText(m.text_not_saved({ title: WELL }))).toBeTruthy();
		expect(screen.queryByText(m.text_left_over({ title: WELL }))).toBeNull();

		await page.rerender({ params: inSaltRoad('well') });

		expect((await field()).value).toBe('It hummed.');
	});

	it('is only to be read in an archived campaign', async () => {
		const notebook = withWell();
		setArchived(notebook, true);
		renderAt('well');

		const panel = within(await wellPanel());
		expect(panel.getByText(says('Rumours'))).toBeTruthy();
		expect(panel.getByRole('button', { name: m.screen_back() })).toBeTruthy();
		for (const name of [m.panel_move(), m.panel_edit(), m.panel_more()])
			expect(panel.queryByRole('button', { name })).toBeNull();
		expect(panel.queryByRole('textbox')).toBeNull();
	});

	it('leaves the list out of those that ＋ adds to', async () => {
		withWell();
		renderAt('well');
		await wellPanel();

		await tapPlus();

		const offered = within(list()).getAllByRole('option', { hidden: true });
		expect(offered.map((each) => each.textContent.trim())).not.toContain('Rumours');
	});

	it('gives the focus to the lists when it is left, as none has a row for it', async () => {
		withWell();
		renderWith(answered);
		await screen.findByRole('link', { name: 'Find the ferryman' });
		state.page.params = inSaltRoad();

		arrive({ from: { ...state.page, params: inSaltRoad('well') }, type: 'popstate' });

		expect(document.activeElement).toBe(screen.getByRole('main'));
	});
});
