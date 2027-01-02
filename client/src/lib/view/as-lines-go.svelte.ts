// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The focus of a screen whose lines come and go, each with a control in it, as Try again.

import { tick } from 'svelte';

/**
 * Gives the focus to the screen once a line went and took the control that had it along. To be
 * called in the script of the component that shows the lines, since it looks at what has the focus
 * before they go.
 *
 * @param shown - Whether each of the lines is there.
 * @param takeFocus - Gives the focus to the screen, unless something has it.
 */
export function takeFocusAsLinesGo(shown: () => readonly boolean[], takeFocus: () => void): void {
	$effect.pre(() => {
		const lines = shown();
		if (lines.every(Boolean) || document.activeElement === document.body) return;
		void tick().then(takeFocus);
	});
}
