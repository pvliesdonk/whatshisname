// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What a list's sheet has for a screen reader, and what its switch does. The sheet on its screen:
// src/routes/[[campaign]]/setup/; how large the switch is and what stays in sight, in a browser:
// client/e2e/setup-adding-list.spec.ts.

import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import ListSheet from './ListSheet.svelte';

let takeAway: () => void;

/** The sheet with a list as typed; `taken` says at its name that another list has it. */
function open(typed: { saving?: boolean } = {}) {
	const unsaved = $state({
		name: 'Ships',
		hasCheckbox: false,
		saving: false,
		kept: true,
		retries: false,
		...typed
	});
	const [onsave, oncancel, onclose] = [vi.fn(), vi.fn(), vi.fn()];
	const { rerender } = render(ListSheet, {
		props: {
			heading: 'A list',
			action: 'Keep it',
			ready: true,
			unsaved,
			nameTaken: undefined,
			notSaved: undefined,
			onsave,
			oncancel,
			onclose
		}
	});
	const taken = (nameTaken: string | undefined) => rerender({ nameTaken });
	return { taken, unsaved };
}

const name = () => screen.getByRole<HTMLInputElement>('textbox', { name: m.list_name() });
const checkbox = () => screen.getByRole('switch', { name: m.list_checkbox() });
/** What describes something, in words. */
const about = (element: HTMLElement) =>
	document
		.getElementById(element.getAttribute('aria-describedby') ?? '')
		?.textContent.replace(/\s+/g, ' ')
		.trim();

describe("a list's sheet", { tags: ['medium'] }, () => {
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
	});

	it('has the heading and the button that it is given', () => {
		open();

		expect(screen.getByRole('dialog', { name: 'A list' })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Keep it' })).toBeTruthy();
	});

	it('has a switch that says whether it is on, with what it is for, and turns with each tap', async () => {
		const { unsaved } = open();
		expect(about(checkbox())).toBe(m.list_checkbox_about());
		expect(checkbox().getAttribute('aria-checked')).toBe('false');

		await fireEvent.click(checkbox());
		expect(checkbox().getAttribute('aria-checked')).toBe('true');
		expect(unsaved.hasCheckbox).toBe(true);
		await fireEvent.click(checkbox());

		expect(unsaved.hasCheckbox).toBe(false);
	});

	it('holds the name and the switch while it is saved, and leaves the switch its focus', async () => {
		const { unsaved } = open();
		checkbox().focus();
		unsaved.saving = true;

		await fireEvent.click(checkbox());

		expect(unsaved.hasCheckbox).toBe(false);
		expect(checkbox().getAttribute('aria-disabled')).toBe('true');
		expect(document.activeElement).toBe(checkbox());
		expect(name().readOnly).toBe(true);
	});

	it('says at the name that it is taken, which takes the focus, for as long as that is so', async () => {
		const { taken } = open();
		expect([name().getAttribute('aria-invalid'), about(name())]).toEqual(['false', undefined]);
		screen.getByRole('button', { name: 'Keep it' }).focus();

		await taken('It is taken.');

		expect(name().getAttribute('aria-invalid')).toBe('true');
		expect(about(name())).toBe(`${m.sheet_not_saved()} It is taken.`);
		expect(screen.getByRole('alert').id).toBe(name().getAttribute('aria-describedby'));
		expect(document.activeElement).toBe(name());
		await taken(undefined);
		expect(name().getAttribute('aria-invalid')).toBe('false');
		expect(screen.queryByRole('alert')).toBeNull();
	});
});
