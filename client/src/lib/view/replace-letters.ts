// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Puts letters in a field as if the user had typed them
// (docs/design/reference/text-input-events.md, Letters put in by a script).

/** Which letters of a field to replace, as the field counts them, and by what. */
export interface Replacement {
	readonly start: number;
	readonly end: number;
	readonly text: string;
}

/**
 * Replaces letters of a text area, and leaves the caret behind the new ones. The field fires
 * `input` for it, and the user can undo it in one step of its own.
 *
 * It uses nothing outside itself, so that a browser test can run it in a page.
 *
 * Args:
 *     area: The text area. It gets focus.
 *     replacement: The letters to replace, and the new ones, without a line break.
 */
export function replaceLetters(area: HTMLTextAreaElement, { start, end, text }: Replacement): void {
	const wanted = area.value.slice(0, start) + text + area.value.slice(end);
	area.focus();
	area.setSelectionRange(start, end);
	// Deprecated, but nothing else keeps the user's undo; so silenced for SonarQube (S1874) too.
	// eslint-disable-next-line @typescript-eslint/no-deprecated -- as said above
	document.execCommand('insertText', false, text); // NOSONAR
	const caret = start + text.length;
	if (area.value === wanted) {
		// Elsewhere and back: what the user types next would otherwise be undone with it.
		area.setSelectionRange(start, start);
		area.setSelectionRange(caret, caret);
		return;
	}
	// Where the browser did not do it: the right text counts for more than the undo.
	area.value = wanted;
	area.setSelectionRange(caret, caret);
	area.dispatchEvent(new InputEvent('input', { bubbles: true }));
}
