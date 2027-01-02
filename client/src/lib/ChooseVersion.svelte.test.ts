// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// What happens as the choice between both versions goes. The choice itself, on each screen that has
// one: src/routes/[[campaign]]/roster/correcting-member.svelte.test.ts, and
// correcting-campaign.svelte.test.ts and correcting-first-session.svelte.test.ts in setup/ beside it.

import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standInForDialogs } from '../../tests/support/dialog.ts';
import ChooseVersion from './ChooseVersion.svelte';
import type { Versions } from './screen-correction.svelte.ts';

const BOTH: Versions = {
	heading: 'This name has changed',
	about: 'Someone changed it.',
	savedLabel: 'Now',
	saved: { title: 'The Old Road' },
	typed: { title: 'The Silk Road' },
	add: 'Mine',
	leave: 'Theirs'
};
let takeAway: () => void;

/** The sheet with both versions of a name, and what it asks of the sheet beneath. */
function open() {
	let versions: Versions | undefined = $state.raw(BOTH);
	const stopChoosing = vi.fn();
	const takeFocus = vi.fn();
	const correcting = {
		get versions() {
			return versions;
		},
		goOnWith: () => Promise.resolve(),
		stopChoosing
	};
	render(ChooseVersion, {
		props: { correcting, seeThrough: (change: Promise<void>) => change, takeFocus }
	});
	/** Has nothing to choose any more, as when another tab chose. */
	const settle = () => {
		versions = undefined;
	};
	return { settle, stopChoosing, takeFocus };
}

describe('the choice between both versions', { tags: ['medium'] }, () => {
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		document.body.replaceChildren();
		takeAway();
	});

	it('is over once it goes by itself, so that it does not open again unasked, and the name gets the focus', async () => {
		const { settle, stopChoosing, takeFocus } = open();
		expect(screen.getByRole('dialog', { name: BOTH.heading })).toBeTruthy();
		expect(stopChoosing).not.toHaveBeenCalled();

		settle();

		await vi.waitFor(() => {
			expect(screen.queryByRole('dialog')).toBeNull();
			expect(stopChoosing).toHaveBeenCalledOnce();
			expect(takeFocus).toHaveBeenCalledOnce();
		});
	});

	it('leaves the focus with what has it by then', async () => {
		const { settle, stopChoosing, takeFocus } = open();
		const other = document.body.appendChild(document.createElement('button'));
		other.focus();

		settle();

		await vi.waitFor(() => {
			expect(stopChoosing).toHaveBeenCalledOnce();
		});
		expect(takeFocus).not.toHaveBeenCalled();
	});
});
