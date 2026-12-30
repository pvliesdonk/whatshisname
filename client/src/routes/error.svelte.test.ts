// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import ErrorPage from './+error.svelte';

// That SvelteKit shows it for an address of three parts: client/e2e/page.spec.ts.
describe('the error page', { tags: ['medium'] }, () => {
	it('says of an address that no route has what the notebook says of one that names nothing', () => {
		render(ErrorPage, { error: { status: 404, message: 'Not Found' } });

		expect(screen.getByRole('main').textContent).toContain(m.address_not_there());
		expect(screen.queryByText(/Not Found|404/)).toBeNull();
	});

	it('says of a page that failed that it could not be shown, and not that there is nothing', () => {
		render(ErrorPage, { error: { status: 500, message: 'Internal Error' } });

		expect(screen.getByRole('main').textContent).toContain(m.page_not_shown());
		expect(screen.queryByText(m.address_not_there())).toBeNull();
		expect(screen.queryByText(/Internal Error|500/)).toBeNull();
	});

	it('leads to the front page by a full page load', () => {
		render(ErrorPage, { error: { status: 404, message: 'Not Found' } });

		const link = screen.getByRole('link', { name: m.open_notebook() });
		expect(link.getAttribute('href')).toBe('./');
		expect(link.hasAttribute('data-sveltekit-reload')).toBe(true);
	});
});
