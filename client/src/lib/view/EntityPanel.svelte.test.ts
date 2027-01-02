// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet, type ComponentProps } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import type { Entity } from '#lib/api/client.ts';
import { UnsavedText } from '#lib/journal.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import EntityPanel from './EntityPanel.svelte';
import type { EntryView } from './types.ts';

const stranger: Entity = {
	id: 'hooded-stranger',
	list_id: 'people',
	title: 'The hooded stranger',
	summary: 'Tall, grey cloak, pays in old coins.',
	parent_id: null,
	latest_session_number: null
};

const journal: EntryView[] = [
	{
		session: 2,
		writtenBy: ['Mira'],
		parts: [
			{ text: 'Met him at ' },
			{ mention: { id: 'bitter-cup', title: 'The Bitter Cup' } },
			{ text: '.\n\nHe paid in old coins.' }
		]
	},
	{ session: 3, writtenBy: ['Joost', 'Sanne'], parts: [{ text: 'Gone by morning.' }] }
];

/** What every panel gets, with nothing to say of the journal. */
const given = {
	entity: stranger,
	aboutJournal: createRawSnippet(() => ({ render: () => '<p></p>' })),
	href: (entity: string) => `#/${entity}`,
	listName: 'People & things',
	entities: [],
	beside: false,
	onback: () => undefined
};

/** What a panel with a bar gets too, for a new entry in session 13. */
function forBar() {
	const text = new UnsavedText();
	return { text, session: 13, asks: undefined, onanswer: vi.fn(), onsave: vi.fn() };
}

function panel({
	entity = stranger,
	entries = journal,
	onback = vi.fn()
}: { entity?: Entity; entries?: EntryView[]; onback?: () => void } = {}): HTMLElement {
	render(EntityPanel, {
		...given,
		...forBar(),
		entity,
		entries,
		oncorrect: vi.fn(),
		onback
	});
	return screen.getByRole('article', { name: entity.title });
}

describe("an entity's panel", { tags: ['medium'] }, () => {
	it('names the list, then the title as its heading, then the summary', () => {
		const article = panel();

		expect(within(article).getByText('People & things')).toBeTruthy();
		expect(within(article).getByRole('heading', { level: 1 }).textContent).toBe(stranger.title);
		expect(within(article).getByText(stranger.summary)).toBeTruthy();
	});

	it('shows markup in a title or a summary as text', () => {
		const markup = '<img src="x" onerror="alert(1)">';
		const article = panel({ entity: { ...stranger, title: markup, summary: markup } });

		expect(within(article).getAllByText(markup)).toHaveLength(2);
		expect(article.querySelector('img')).toBeNull();
	});

	it("shows markup in an entry's text and in a writer's name as text", () => {
		const markup = '<img src="x" onerror="alert(1)">';
		const article = panel({
			entries: [{ session: 2, writtenBy: [markup], parts: [{ text: markup }] }]
		});

		expect(within(article).getByText(markup, { selector: 'p' })).toBeTruthy();
		expect(within(article).getByText(`· ${markup}`)).toBeTruthy();
		expect(article.querySelector('img')).toBeNull();
	});

	it('names the session alone when the server names no writer', () => {
		panel({ entries: [{ session: 2, writtenBy: [], parts: [{ text: 'Closed.' }] }] });

		expect(screen.getByRole('heading', { level: 3 }).textContent.trim()).toBe(
			m.entry_session({ number: 2 })
		);
	});

	it.each([
		['at its foot, politely, where it has no bar', {}, 'polite'],
		['nowhere where it has one', forBar(), undefined],
		['nowhere beside the list', { beside: true }, undefined]
	])('says what its caller has for the place of the bar %s', (_, props, live) => {
		const foot = createRawSnippet(() => ({ render: () => '<p>Only to read</p>' }));
		render(EntityPanel, { ...given, ...props, foot });

		const region = screen.queryByText('Only to read')?.closest('[aria-live]');

		expect(region?.getAttribute('aria-live')).toBe(live);
	});

	it('says what its caller has to say of the journal, politely, and not that there are no entries', () => {
		render(EntityPanel, {
			...given,
			aboutJournal: createRawSnippet(() => ({ render: () => '<p>On its way</p>' }))
		});

		const journal = within(screen.getByRole('region', { name: m.panel_journal() }));
		const said = journal.getByText('On its way');
		expect(said.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(journal.queryByText(m.panel_no_entries())).toBeNull();
	});

	it('shows no summary when the group wrote none', () => {
		panel({ entity: { ...stranger, summary: '' } });

		expect(document.querySelector('.summary')).toBeNull();
	});

	it('shows each entry under its session and who wrote it, in the order given', () => {
		panel();

		const sessions = screen
			.getAllByRole('heading', { level: 3 })
			.map((heading) => heading.textContent);
		expect(sessions.map((text) => text.replace(/\s+/g, ' ').trim())).toEqual([
			`${m.entry_session({ number: 2 })} · Mira`,
			`${m.entry_session({ number: 3 })} · Joost, Sanne`
		]);
	});

	it('shows a mention by its title in the accent, in the paragraph it was written in', () => {
		panel();

		const mention = screen.getByText('The Bitter Cup');
		expect(mention.classList.contains('mention')).toBe(true);
		expect(mention.closest('p')?.textContent).toBe('Met him at The Bitter Cup.');
		expect(screen.getByText('He paid in old coins.').tagName).toBe('P');
	});

	it('links a mention to the panel of its entity, as often as it is mentioned, under its title as text', () => {
		const title = '<b>The Bitter Cup</b>';
		const inn = { mention: { id: 'bitter-cup', title } };
		render(EntityPanel, {
			...given,
			entries: [{ session: 2, writtenBy: [], parts: [inn, { text: ' or ' }, inn] }]
		});

		const links = screen.getAllByRole('link', { name: title });
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'#/bitter-cup',
			'#/bitter-cup'
		]);
	});

	describe('with what can be changed', () => {
		const inn = m.entry_correct_session({ number: 2 });
		const morning = m.entry_correct_session({ number: 3 });
		const edit = () => screen.getByRole('button', { name: m.panel_edit() });
		const isReading = () => screen.queryByText(m.panel_edit_what()) === null;
		/** What can be chosen: every button but the one that stops, by its name. */
		const choices = () =>
			screen
				.getAllByRole('button')
				.map((button) => button.getAttribute('aria-label'))
				.filter((name) => name !== m.panel_edit_stop());

		/** The panel with what it says was chosen, and what it is given besides. */
		function open(props: Partial<ComponentProps<typeof EntityPanel>> = {}) {
			const chosen: string[] = [];
			const page = render(EntityPanel, {
				...given,
				entries: journal,
				onedit: () => chosen.push('title'),
				oncorrect: (session: number) => chosen.push(`entry ${String(session)}`),
				...props
			});
			return { ...page, chosen };
		}

		it('has one button for all of it while it is read', () => {
			open();

			expect(screen.queryAllByRole('button', { name: /^Correct|^Edit/ })).toEqual([edit()]);
			expect(isReading()).toBe(true);
		});

		it('asks what to change once Edit is chosen, and offers the title with the summary and each entry, and nothing else', async () => {
			const { chosen } = open({ ...forBar(), onmove: vi.fn() });

			await fireEvent.click(edit());

			expect(document.activeElement).toBe(screen.getByText(m.panel_edit_what()));
			expect(choices()).toEqual([m.correct_heading(), inn, morning]);
			expect(screen.queryByRole('textbox')).toBeNull();
			expect(screen.queryByRole('link')).toBeNull();
			expect(screen.getByRole('heading', { level: 1 }).textContent.trim()).toBe(stranger.title);
			expect(screen.getByText('The Bitter Cup')).toBeTruthy();
			expect(chosen).toEqual([]);
		});

		it.each([
			['the title', m.correct_heading(), 'title'],
			['an entry', morning, 'entry 3']
		])('goes on to %s and back to reading, with focus on Edit', async (_, name, what) => {
			const { chosen } = open();
			await fireEvent.click(edit());

			await fireEvent.click(screen.getByRole('button', { name }));

			expect(chosen).toEqual([what]);
			expect(isReading()).toBe(true);
			expect(document.activeElement).toBe(edit());
			expect(screen.getByRole('link', { name: 'The Bitter Cup' })).toBeTruthy();
		});

		it.each([
			[
				'its button',
				() => fireEvent.click(screen.getByRole('button', { name: m.panel_edit_stop() }))
			],
			['Esc', () => fireEvent.keyDown(screen.getByText(m.panel_edit_what()), { key: 'Escape' })]
		])('goes back to reading by %s, with nothing chosen and focus on Edit', async (_, stop) => {
			const { chosen } = open();
			await fireEvent.click(edit());

			await stop();

			await vi.waitFor(() => {
				expect(document.activeElement).toBe(edit());
			});
			expect(isReading()).toBe(true);
			expect(chosen).toEqual([]);
		});

		it('goes straight to the title and the summary when the journal has no entry', async () => {
			const { chosen } = open({ entries: [] });

			await fireEvent.click(edit());

			expect(chosen).toEqual(['title']);
			expect(isReading()).toBe(true);
		});

		it('offers the entries as soon as they can be corrected, and until then the title alone', async () => {
			const { rerender } = open({ entries: undefined, oncorrect: undefined });
			await fireEvent.click(edit());
			expect(choices()).toEqual([m.correct_heading()]);

			await rerender({ entries: journal });
			expect(choices()).toEqual([m.correct_heading()]);
			expect(screen.getByRole('link', { name: 'The Bitter Cup' })).toBeTruthy();

			await rerender({ oncorrect: vi.fn() });
			expect(choices()).toEqual([m.correct_heading(), inn, morning]);
		});

		it('leaves out what else changes something, and tells what it is given to say that the user is choosing', async () => {
			const onchoosing = vi.fn();
			const aboutJournal = createRawSnippet<[boolean]>((isChoosing) => ({
				render: () => '<p></p>',
				setup: (element) => {
					$effect.root(() => {
						$effect(() => {
							element.textContent = isChoosing() ? 'choosing' : 'reading';
						});
					});
				}
			}));
			open({ aboutJournal, onchoosing, onmove: vi.fn(), isListArchived: true });
			expect(screen.getByText('reading')).toBeTruthy();
			expect(onchoosing).not.toHaveBeenCalled();

			await fireEvent.click(edit());

			expect(onchoosing).toHaveBeenCalledOnce();
			expect(choices()).toEqual([m.correct_heading(), inn, morning]);
			expect(screen.getByText(m.panel_list_archived({ list: given.listName }))).toBeTruthy();
			expect(screen.getByText('choosing')).toBeTruthy();
		});

		it('goes back to reading when there is no Edit any more, also once it is there again', async () => {
			const { rerender } = open();
			await fireEvent.click(edit());

			await rerender({ onedit: undefined, oncorrect: undefined });
			expect(isReading()).toBe(true);
			expect(screen.queryByRole('button', { name: m.panel_edit() })).toBeNull();

			await rerender({ onedit: vi.fn(), oncorrect: vi.fn() });
			expect(isReading()).toBe(true);
		});
	});

	it('says so when the journal has no entry', () => {
		panel({ entries: [] });

		expect(screen.getByText(m.panel_no_entries())).toBeTruthy();
		expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
	});

	it("ends with the bar that adds to tonight's entry, naming its session", () => {
		const shown = panel();

		expect(
			within(shown).getByRole('textbox', { name: m.bar_label() }).getAttribute('placeholder')
		).toBe(m.bar_placeholder({ number: 13 }));
	});

	it('has no bar for a caller that adds nothing', () => {
		render(EntityPanel, { ...given, entries: journal });

		expect(screen.queryByRole('textbox')).toBeNull();
	});

	it('has the bar, asking, when a new entry asks which session it goes into', () => {
		render(EntityPanel, {
			...given,
			...forBar(),
			entries: journal,
			session: undefined,
			asks: { latest: { number: 3, date: '2026-12-05' }, next: 4 }
		});

		expect(screen.getByRole('textbox', { name: m.bar_label() })).toBeTruthy();
		expect(screen.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeTruthy();
	});

	it('takes focus as it opens, so a screen reader starts at its title', () => {
		const shown = panel();

		expect(document.activeElement).toBe(shown);
	});

	it('has no Back beside the list, which is in view, and keeps Edit and More', () => {
		render(EntityPanel, {
			...given,
			...forBar(),
			entries: journal,
			onedit: vi.fn(),
			onmove: vi.fn(),
			beside: true
		});

		expect(
			screen.queryByRole('button', { name: m.panel_back({ list: 'People & things' }) })
		).toBeNull();
		expect(screen.getByRole('button', { name: m.panel_edit() })).toBeTruthy();
		expect(screen.getByRole('button', { name: m.panel_more() })).toBeTruthy();
	});

	it('says that its list is archived, with Move and a Back that names no list, also once it is archived while it shows', async () => {
		const onmove = vi.fn();
		const { rerender } = render(EntityPanel, { ...given, onmove });
		const says = m.panel_list_archived({ list: 'People & things' });
		expect(screen.queryByText(says)).toBeNull();
		expect(screen.queryByRole('button', { name: m.panel_move() })).toBeNull();

		await rerender({ isListArchived: true });

		expect(screen.getByText(says).closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
		expect(screen.getByRole('button', { name: m.screen_back() })).toBeTruthy();
		await fireEvent.click(screen.getByRole('button', { name: m.panel_move() }));
		expect(onmove).toHaveBeenCalledOnce();

		await rerender({ onmove: undefined });
		expect(screen.getByText(says)).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.panel_move() })).toBeNull();
	});

	it('goes back to its list when Back is chosen', async () => {
		const onback = vi.fn();
		panel({ onback });

		await fireEvent.click(
			screen.getByRole('button', { name: m.panel_back({ list: 'People & things' }) })
		);

		expect(onback).toHaveBeenCalledOnce();
	});

	it('says so when the choice under More is chosen', async () => {
		const onmove = vi.fn();
		render(EntityPanel, { ...given, onmove });

		// The menu under More is closed: jsdom cannot open a popover.
		await fireEvent.click(screen.getByRole('button', { name: m.move_heading(), hidden: true }));

		expect(onmove).toHaveBeenCalledOnce();
	});

	it('says what became of a move where More is, politely, and beside the list also without a control', async () => {
		const shown = render(EntityPanel, {
			...given,
			beside: true,
			onmove: vi.fn()
		});
		const more = screen.getByRole('button', { name: m.panel_more() });

		await shown.rerender({ done: 'Moved to Places.' });

		const said = screen.getByText('Moved to Places.');
		expect(said.closest('header')?.contains(more)).toBe(true);
		expect(said.getAttribute('aria-live')).toBe('polite');
		await shown.rerender({ onmove: undefined });
		expect(screen.queryByRole('button', { name: m.panel_more() })).toBeNull();
		expect(screen.getByText('Moved to Places.')).toBeTruthy();
	});

	it.each([
		['on a phone', false, [m.panel_back({ list: 'People & things' })]],
		['beside the list', true, []]
	])(
		'offers nothing that its caller does not give, and says nothing of entries not known yet, %s',
		(_, beside, buttons) => {
			render(EntityPanel, { ...given, beside });

			const offered = screen.queryAllByRole('button');
			expect(offered.map((button) => button.getAttribute('aria-label'))).toEqual(buttons);
			expect(screen.queryByRole('textbox')).toBeNull();
			expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
			expect(screen.queryByText(m.panel_no_entries())).toBeNull();
		}
	);
});
