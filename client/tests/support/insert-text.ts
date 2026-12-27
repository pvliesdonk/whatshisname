// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// jsdom has no document.execCommand(). This gives the document one, as far as a test reads
// it: 'insertText' puts letters in the text area that has focus, in place of what is selected
// there, and fires input, as a browser does. It keeps nothing to undo; a browser test checks
// that.

/**
 * Gives the document an execCommand() that inserts text, for the test.
 *
 * Args:
 *     lettersLeft: How many letters it puts in, for a browser that does not do it all; none
 *         for one that refuses.
 *
 * Returns:
 *     A function that takes it away again, for the test's teardown.
 */
export function standInForInsertText(lettersLeft = Infinity): () => void {
	Object.defineProperty(document, 'execCommand', {
		configurable: true,
		value: (_command: string, _showUi: boolean, text: string): boolean => {
			const area = document.activeElement;
			if (!(area instanceof HTMLTextAreaElement) || area.readOnly || lettersLeft === 0)
				return false;
			area.setRangeText(text.slice(0, lettersLeft), area.selectionStart, area.selectionEnd, 'end');
			area.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
			return true;
		}
	});
	return () => {
		Reflect.deleteProperty(document, 'execCommand');
	};
}
