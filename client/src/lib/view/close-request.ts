// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// How a user asks their device to leave what they opened, for something on the page that is no
// dialog and no popover, which a browser closes by itself (docs/design/reference/closing-a-dialog.md).

/** What the browser has of `CloseWatcher`, which TypeScript's DOM library does not know. */
interface CloseWatcher extends EventTarget {
	destroy: () => void;
}
type WithCloseWatcher = typeof globalThis & { CloseWatcher?: new () => CloseWatcher };

/**
 * Has Esc and Android's Back leave something that is open. To be attached to the element it is in,
 * while it is open, from what the user does to open it: that is what lets the browser give it a Back
 * of its own.
 *
 * A browser without `CloseWatcher` (Safari before 27.3) gives it Esc alone, and only while focus is in the
 * element, so that a dialog over it keeps its own.
 *
 * @param leave - Called once, when the user asks for it.
 * @returns The attachment.
 */
export function onCloseRequest(leave: () => void): (element: HTMLElement) => () => void {
	return (element) => {
		const { CloseWatcher } = globalThis as WithCloseWatcher;
		if (CloseWatcher) {
			const watcher = new CloseWatcher();
			watcher.addEventListener('close', leave);
			return () => {
				watcher.removeEventListener('close', leave);
				watcher.destroy();
			};
		}
		const onkeydown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') leave();
		};
		element.addEventListener('keydown', onkeydown);
		return () => {
			element.removeEventListener('keydown', onkeydown);
		};
	};
}
