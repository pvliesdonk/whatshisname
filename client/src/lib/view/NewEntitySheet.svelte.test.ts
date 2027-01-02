// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entity, List } from '#lib/api/client.ts';
import type { UnsavedText } from '#lib/journal.svelte.ts';
import { UnsavedEntity } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Renumbered } from '#lib/session-choice.svelte.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import NewEntitySheet from './NewEntitySheet.svelte';
import type { SessionView } from './types.ts';

const lists: List[] = [
	{
		id: 'quests',
		name: 'Quests',
		place: 1,
		has_checkbox: true,
		has_nesting: false,
		archived: false
	},
	{
		id: 'places',
		name: 'Places',
		place: 2,
		has_checkbox: false,
		has_nesting: false,
		archived: false
	}
];

describe('the sheet that adds an entity', { tags: ['medium'] }, () => {
	let takeAway: () => void;
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		vi.useRealTimers();
		takeAway();
	});

	/** What every sheet gets: nothing typed, on the list Places, with no entity that matches. */
	function given() {
		const callbacks = { onsave: vi.fn(), oncancel: vi.fn(), onclose: vi.fn() };
		return { lists, unsaved: new UnsavedEntity('places'), entities: [], matches: [], ...callbacks };
	}

	function sheet(
		props: {
			session?: number;
			renumbered?: Renumbered;
			asks?: { latest: SessionView; next: number };
			onanswer?: (session: number) => void;
			onclose?: () => void;
		} = {}
	): HTMLElement {
		render(NewEntitySheet, {
			...given(),
			session: props.session,
			renumbered: props.renumbered,
			asks: props.asks,
			onanswer: props.onanswer ?? vi.fn(),
			onclose: props.onclose ?? vi.fn()
		});
		return screen.getByRole('dialog', { name: m.sheet_heading() });
	}

	it('opens as a dialog named by its heading, on the list it starts on', () => {
		sheet();

		const list = screen.getByRole('combobox', { name: m.sheet_list() });
		expect(list).toHaveProperty('value', 'places');
		expect([...(list as HTMLSelectElement).options].map((option) => option.text)).toEqual([
			'Quests',
			'Places'
		]);
		expect(screen.getByRole('textbox', { name: m.sheet_title() })).toBeTruthy();
		expect(screen.getByRole('textbox', { name: m.sheet_first_entry() })).toBeTruthy();
	});

	it('takes another list when one is chosen', async () => {
		sheet();
		const list = screen.getByRole('combobox', { name: m.sheet_list() });

		await fireEvent.change(list, { target: { value: 'quests' } });

		expect(list).toHaveProperty('value', 'quests');
	});

	it('says which session a first entry goes into', () => {
		sheet({ session: 13 });
		expect(screen.getByText(m.sheet_session({ number: 13 }))).toBeTruthy();
	});

	it('names no session for a campaign that has none', () => {
		sheet();
		const [sessionWords = ''] = m.sheet_session({ number: 0 }).split('0');
		expect(screen.queryByText(new RegExp(sessionWords.trim()))).toBeNull();
	});

	it('adds only once there is a title', async () => {
		sheet();
		const add = screen.getByRole('button', { name: m.sheet_add() });
		const title = screen.getByRole('textbox', { name: m.sheet_title() });
		expect(add).toHaveProperty('disabled', true);

		await fireEvent.input(title, { target: { value: '   ' } });
		expect(add).toHaveProperty('disabled', true);

		await fireEvent.input(title, { target: { value: 'The hooded stranger' } });
		expect(add).toHaveProperty('disabled', false);
	});

	it('closes on Cancel, and says so', async () => {
		const onclose = vi.fn();
		const dialog = sheet({ onclose });
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_title() }), {
			target: { value: 'The hooded stranger' }
		});

		await fireEvent.click(screen.getByRole('button', { name: m.sheet_cancel() }));

		expect(dialog.hasAttribute('open')).toBe(false);
		expect(onclose).toHaveBeenCalledOnce();
	});

	/** The sheet as the front page opens it, whose caller keeps what is typed; without `onanswer` there is no first entry. */
	function savingSheet(
		change: (unsaved: UnsavedEntity) => void = () => undefined,
		notSaved?: string,
		onanswer?: (session: number) => void
	) {
		const unsaved = new UnsavedEntity('places');
		unsaved.title = 'The hooded stranger';
		change(unsaved);
		const props = { onsave: vi.fn(), oncancel: vi.fn(), onclose: vi.fn() };
		render(NewEntitySheet, { ...given(), unsaved, notSaved, onanswer, ...props });
		return { unsaved, ...props };
	}

	it('goes on with what its caller kept, and has no first entry when its caller takes none', () => {
		savingSheet();

		expect(screen.getByRole('textbox')).toHaveProperty('value', 'The hooded stranger');
		expect(screen.getByRole('combobox')).toHaveProperty('value', 'places');
	});

	it('asks to be saved, and stays open until its caller closes it', async () => {
		const { onsave, onclose } = savingSheet();

		await fireEvent.click(screen.getByRole('button', { name: m.sheet_add() }));

		expect(onsave).toHaveBeenCalledOnce();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('says that it is saving, and lets nothing be changed or thrown away meanwhile', async () => {
		const { oncancel, onclose } = savingSheet((unsaved) => {
			unsaved.saving = true;
		});

		expect(screen.getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(screen.getByRole('textbox')).toHaveProperty('readOnly', true);
		expect(screen.getByRole('combobox')).toHaveProperty('disabled', true);
		const cancel = screen.getByRole('button', { name: m.sheet_cancel() });
		expect(cancel).toHaveProperty('disabled', true);
		await fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(oncancel).not.toHaveBeenCalled();
		expect(onclose).not.toHaveBeenCalled();
		// Add keeps its focus, which a disabled button would lose.
		expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', false);
	});

	it('goes on with the first entry its caller kept, which cannot be changed while it is saved', () => {
		savingSheet(
			(unsaved) => {
				unsaved.entry = 'Waiting at the ferry.';
				unsaved.saving = true;
			},
			undefined,
			vi.fn()
		);

		const entry = screen.getByRole('textbox', { name: m.sheet_first_entry() });
		expect(entry).toHaveProperty('value', 'Waiting at the ferry.');
		expect(entry).toHaveProperty('readOnly', true);
	});

	it.each(['session-moved-on', 'no-such-session', 'which-session'] as const)(
		'offers to add, and not to retry, after %s, when another request is sent next',
		(reason) => {
			savingSheet((unsaved) => {
				unsaved.problem = reason === 'session-moved-on' ? { reason, latest: null } : { reason };
			});

			expect(screen.getByRole('button', { name: m.sheet_add() })).toBeTruthy();
		}
	);

	it('says why it was not saved, and offers to retry', async () => {
		const { onsave } = savingSheet((unsaved) => {
			unsaved.problem = { reason: 'unreachable' };
		}, m.server_unreachable());

		expect(screen.getByRole('alert').textContent.trim()).toBe(
			`${m.sheet_not_saved()} ${m.server_unreachable()}`
		);
		await fireEvent.click(screen.getByRole('button', { name: m.sheet_retry() }));
		expect(onsave).toHaveBeenCalledOnce();
	});

	it('says that what is typed is thrown away on Cancel only', async () => {
		const { oncancel, onclose } = savingSheet();

		await fireEvent.click(screen.getByRole('button', { name: m.sheet_cancel() }));

		expect(oncancel).toHaveBeenCalledOnce();
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('says that what is typed is not kept once the browser refuses, and stops when it does keep it', () => {
		let took = true;
		const keeper = {
			user: 'user-zoe',
			keep: () => took,
			news: () => undefined,
			peek: () => undefined,
			remove: () => undefined
		};
		const unsaved = new UnsavedEntity('places', keeper);
		render(NewEntitySheet, { ...given(), unsaved });
		const warning = () => screen.queryByText(m.text_not_kept());
		expect(warning()).toBeNull();

		took = false;
		unsaved.title = 'The hooded';
		flushSync();
		expect(warning()?.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');

		took = true;
		unsaved.title = 'The hooded stranger';
		flushSync();
		expect(warning()).toBeNull();
	});

	it('waits for another list when the one chosen is gone', async () => {
		const { unsaved } = savingSheet((entity) => {
			entity.list = 'rumours';
		});
		const add = screen.getByRole('button', { name: m.sheet_add() });
		expect(screen.getByRole('combobox')).toHaveProperty('value', '');
		expect(add).toHaveProperty('disabled', true);

		await fireEvent.change(screen.getByRole('combobox'), { target: { value: 'quests' } });

		expect(unsaved.list).toBe('quests');
		expect(add).toHaveProperty('disabled', false);
	});

	/** The sheet with what matches the title, which `show` changes as a new answer does. */
	async function matchingSheet(entities: Entity[]) {
		const props = { ...given(), matches: entities, session: 13, onanswer: vi.fn() };
		const { rerender } = render(NewEntitySheet, props);
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_title() }), {
			target: { value: 'The hooded str' }
		});
		return { show: (next: Entity[]) => rerender({ matches: next }) };
	}

	const stranger = {
		id: 'stranger',
		list_id: 'quests',
		title: 'The hooded stranger',
		summary: '',
		parent_id: null,
		latest_session_number: null
	};
	const inn = {
		id: 'inn',
		list_id: 'places',
		title: 'The hooded stranger',
		summary: '',
		parent_id: null,
		latest_session_number: 12
	};
	/** The buttons of the entities that match. */
	const matches = () =>
		screen.queryAllByRole('listitem').map((row) => within(row).getByRole('button'));
	const words = () => matches().map((match) => match.textContent.replace(/\s+/g, ' ').trim());

	it('offers to write on the entities that match in the order given, each with its list and its latest session if it has one, and still adds', async () => {
		await matchingSheet([stranger, inn]);

		expect(screen.getByRole('list', { name: m.sheet_matches() })).toBeTruthy();
		expect(words()).toEqual([
			`The hooded stranger Quests ${m.sheet_write_on()}`,
			`The hooded stranger Places · ${m.row_latest_session({ number: 12 })} ${m.sheet_write_on()}`
		]);
		expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', false);
	});

	it('leaves out a match in a list it is not given, which no screen shows', async () => {
		await matchingSheet([{ ...stranger, list_id: 'rumours' }, inn]);

		expect(words()).toEqual([expect.stringContaining('Places')]);
	});

	it('offers no match to write on without a field for a text', () => {
		render(NewEntitySheet, { ...given(), matches: [inn] });

		expect(matches()).toEqual([]);
		expect(screen.queryByText(m.sheet_matches())).toBeNull();
	});

	it('announces that there are matches as the first come, and nothing as they change', async () => {
		const { show } = await matchingSheet([]);
		const region = document.querySelector('dialog p[aria-live="polite"]');
		expect(region?.textContent.trim()).toBe('');
		expect(screen.queryByRole('list')).toBeNull();

		await show([stranger]);
		const [said] = region?.childNodes ?? [];
		expect(region?.textContent.trim()).toBe(m.sheet_matches());
		await show([inn, stranger]);

		// The very same text, in the same region, which no screen reader reads again.
		expect(region?.childNodes[0]).toBe(said);
		expect(region?.textContent.trim()).toBe(m.sheet_matches());
	});

	it('keeps the focus of a match that moves, and gives that of one that goes to the title', async () => {
		const { show } = await matchingSheet([stranger, inn]);
		const [first] = matches();
		first?.focus();

		await show([inn, stranger]);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(first);
		});

		await show([inn]);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(screen.getByRole('textbox', { name: m.sheet_title() }));
		});
	});

	const titleField = () => screen.getByRole('textbox', { name: m.sheet_title() });
	const textField = () => screen.getByRole('textbox', { name: m.bar_label() });
	const turned = (title: string) =>
		screen.queryByRole('dialog', { name: m.sheet_heading_write_on({ title }) });

	it('turns into writing on the match that is tapped, with the first entry as its text, and says so where focus goes', async () => {
		await matchingSheet([inn]);
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_first_entry() }), {
			target: { value: 'Waiting at the ferry.' }
		});
		const match = screen.getByRole('button', { name: /The hooded stranger/ });
		match.focus();

		await fireEvent.click(match);

		expect(turned('The hooded stranger')).toBeTruthy();
		expect(screen.queryByRole('textbox', { name: m.sheet_title() })).toBeNull();
		expect(textField()).toHaveProperty('value', 'Waiting at the ferry.');
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(textField());
		});
		const described = textField().getAttribute('aria-describedby') ?? '';
		expect(document.getElementById(described)?.textContent).toBe(
			m.sheet_heading_write_on({ title: 'The hooded stranger' })
		);
		expect(screen.getByText(m.sheet_session({ number: 13 }))).toBeTruthy();
	});

	it('turns back into adding an entity, with the title, the list and the text typed since, and focus on the title', async () => {
		await matchingSheet([stranger]);
		await fireEvent.click(screen.getByRole('button', { name: /The hooded stranger/ }));
		await fireEvent.input(textField(), { target: { value: 'Someone else.' } });
		const back = screen.getByRole('button', { name: m.sheet_add_instead() });
		back.focus();

		await fireEvent.click(back);

		expect(screen.getByRole('dialog', { name: m.sheet_heading() })).toBeTruthy();
		expect(titleField()).toHaveProperty('value', 'The hooded str');
		expect(screen.getByRole('combobox')).toHaveProperty('value', 'places');
		expect(screen.getByRole('textbox', { name: m.sheet_first_entry() })).toHaveProperty(
			'value',
			'Someone else.'
		);
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(titleField());
		});
	});

	/** The sheet turned into writing on the stranger, whose caller keeps the text. */
	function writingSheet(
		change: (text: UnsavedText) => void = () => undefined,
		more: { session?: number; asks?: { latest: SessionView; next: number }; notSaved?: string } = {}
	) {
		const unsaved = new UnsavedEntity('places');
		unsaved.title = 'The hooded str';
		unsaved.writeOn(stranger);
		const text = unsaved.writingOn?.text;
		if (!text) throw new Error('the sheet did not turn');
		change(text);
		const props = { onanswer: vi.fn(), onsave: vi.fn(), oncancel: vi.fn(), onclose: vi.fn() };
		render(NewEntitySheet, { ...given(), unsaved, ...more, ...props });
		return { text, ...props };
	}

	it('adds to an entity only once there is a text, and asks its caller to save it', async () => {
		const { onsave, onclose } = writingSheet(undefined, { session: 13 });
		const add = screen.getByRole('button', { name: m.sheet_add() });
		expect(add).toHaveProperty('disabled', true);
		await fireEvent.input(textField(), { target: { value: '  ' } });
		expect(add).toHaveProperty('disabled', true);

		await fireEvent.input(textField(), { target: { value: 'At the ferry.' } });
		await fireEvent.click(add);

		expect(onsave).toHaveBeenCalledOnce();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('holds what is being added to an entity: no change, no Cancel, no way back', async () => {
		const { oncancel, onclose } = writingSheet(
			(text) => {
				text.text = 'At the ferry.';
				text.saving = true;
			},
			{ session: 13 }
		);

		expect(screen.getByRole('status').textContent.trim()).toBe(m.sheet_saving());
		expect(textField()).toHaveProperty('readOnly', true);
		for (const name of [m.sheet_cancel(), m.sheet_add_instead()])
			expect(screen.getByRole('button', { name })).toHaveProperty('disabled', true);
		await fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(oncancel).not.toHaveBeenCalled();
		expect(onclose).not.toHaveBeenCalled();
	});

	// A while after session 3 started: a first entry asks whether it is still session 3.
	const asks = { latest: { number: 3, date: '2026-12-05' }, next: 4 };

	it('asks on its session line, in place of naming a session', () => {
		sheet({ asks });

		expect(screen.getByRole('button', { name: m.session_add({ number: 3 }) })).toBeTruthy();
		expect(screen.getByRole('button', { name: m.session_start({ number: 4 }) })).toBeTruthy();
		const [sessionWords = ''] = m.sheet_session({ number: 0 }).split('0');
		expect(screen.queryByText(new RegExp(sessionWords.trim()))).toBeNull();
	});

	it.each([
		['this', m.sheet_session_was({ number: 13, before: 14 })],
		['next', m.sheet_session_next({ number: 13 })]
	] as const)(
		'says politely in the session line that the session chosen as “%s” has another number',
		(choice, words) => {
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
			sheet({ session: 13, renumbered: { choice, before: 14, number: 13 } });
			const line = screen.getByText(m.sheet_session({ number: 13 }));

			vi.runAllTimers();
			flushSync();

			expect(screen.getByText(words)).toBe(line);
			expect(line.getAttribute('aria-live')).toBe('polite');
		}
	);

	it('says nothing of that for a text which goes into another session', () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		sheet({ session: 12, renumbered: { choice: 'this', before: 14, number: 13 } });
		const line = screen.getByText(m.sheet_session({ number: 12 }));

		vi.runAllTimers();
		flushSync();

		expect(line.textContent).toBe(m.sheet_session({ number: 12 }));
	});

	it('adds without an answer while there is no first entry, and waits for one while there is', async () => {
		sheet({ asks });
		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_title() }), {
			target: { value: 'The hooded stranger' }
		});
		const add = screen.getByRole('button', { name: m.sheet_add() });
		expect(add).toHaveProperty('disabled', false);

		await fireEvent.input(screen.getByRole('textbox', { name: m.sheet_first_entry() }), {
			target: { value: 'Waiting at the ferry.' }
		});

		expect(add).toHaveProperty('disabled', true);
	});

	it('waits for the answer with a text for an entity too, and gives that focus', async () => {
		const { onanswer } = writingSheet(
			(text) => {
				text.text = 'At the ferry.';
			},
			{ asks }
		);
		expect(screen.getByRole('button', { name: m.sheet_add() })).toHaveProperty('disabled', true);

		await fireEvent.click(screen.getByRole('button', { name: m.session_add({ number: 3 }) }));

		expect(onanswer).toHaveBeenCalledExactlyOnceWith(3);
		expect(document.activeElement).toBe(textField());
	});

	it('says the answer, and gives the first entry focus in place of the button that went', async () => {
		const onanswer = vi.fn();
		sheet({ asks, onanswer });

		await fireEvent.click(screen.getByRole('button', { name: m.session_start({ number: 4 }) }));

		expect(onanswer).toHaveBeenCalledExactlyOnceWith(4);
		expect(document.activeElement).toBe(
			screen.getByRole('textbox', { name: m.sheet_first_entry() })
		);
	});
});
