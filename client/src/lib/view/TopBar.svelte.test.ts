// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import TopBar from './TopBar.svelte';

// The menu's content, naming the id it was given.
const menu = createRawSnippet((menuId: () => string) => ({
	render: () => `<p data-menu-id="${menuId()}">in the menu</p>`
}));

function renderBar(session?: { number: number; toStart?: boolean; onopen: () => void }) {
	return render(TopBar, { title: 'Whatshisname', session, menuLabel: 'Menu', menu });
}

describe('the top bar', { tags: ['medium'] }, () => {
	it("is headed by its title, as the page's one heading", () => {
		renderBar();

		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Whatshisname');
	});

	it('opens its menu, a popover that closes on Escape and a tap outside, from a named button', () => {
		renderBar();

		const button = screen.getByRole('button', { name: 'Menu' });
		const popover = document.getElementById(button.getAttribute('popovertarget') ?? '');
		expect(popover?.getAttribute('popover')).toBe('auto');
		expect(popover?.textContent).toBe('in the menu');
	});

	it('names the session it is given on a button that opens a dialog', async () => {
		const onopen = vi.fn();
		renderBar({ number: 3, onopen });

		const button = screen.getByRole('button', { name: m.session_name({ number: 3 }) });
		expect(button.getAttribute('aria-haspopup')).toBe('dialog');
		await fireEvent.click(button);
		expect(onopen).toHaveBeenCalledOnce();
	});

	it('keeps its button when the session it offers to start is started', async () => {
		const onopen = vi.fn();
		const { rerender } = renderBar({ number: 1, toStart: true, onopen });
		const button = screen.getByRole('button', { name: m.session_start({ number: 1 }) });
		expect(button.getAttribute('aria-haspopup')).toBe('dialog');

		await rerender({ session: { number: 1, onopen } });

		expect(screen.getByRole('button', { name: m.session_name({ number: 1 }) })).toBe(button);
	});

	it("gives the menu's content the menu's id, so a control in it can close it", () => {
		renderBar();

		const button = screen.getByRole('button', { name: 'Menu' });
		const content = screen.getByText('in the menu');
		expect(content.dataset['menuId']).toBe(button.getAttribute('popovertarget'));
	});
});
