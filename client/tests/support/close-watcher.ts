// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// A close request that a test makes, for window.CloseWatcher, which jsdom lacks. A test puts it in
// place and vi.unstubAllGlobals() takes it away:
//
//     vi.stubGlobal('CloseWatcher', FakeCloseWatcher);

/**
 * A stand-in for window.CloseWatcher that hears what a test has the user ask. Unlike a browser's it has
 * no `cancel`, and each has a close request of its own.
 */
export class FakeCloseWatcher extends EventTarget {
	static #active: FakeCloseWatcher[] = [];

	constructor() {
		super();
		FakeCloseWatcher.#active.push(this);
	}

	/**
	 * Asks to close what was opened last, as Esc and Android's Back do.
	 *
	 * @returns Whether there was anything to close; if not, a browser takes Back for a step in the history.
	 */
	static request(): boolean {
		const last = FakeCloseWatcher.#active.at(-1);
		last?.destroy();
		last?.dispatchEvent(new Event('close'));
		return last !== undefined;
	}

	/** Hears nothing any more. */
	destroy(): void {
		FakeCloseWatcher.#active = FakeCloseWatcher.#active.filter((each) => each !== this);
	}
}
