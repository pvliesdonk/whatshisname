// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Elements that get another size when a test says so, for window.ResizeObserver, which jsdom lacks:
// it lays nothing out. A test puts it in place and vi.unstubAllGlobals() takes it away:
//
//     vi.stubGlobal('ResizeObserver', FakeResizeObserver);

/** A stand-in for window.ResizeObserver that tells what a test has it tell. */
export class FakeResizeObserver implements ResizeObserver {
	static readonly #watching = new Map<FakeResizeObserver, Set<Element>>();
	readonly #tell: ResizeObserverCallback;

	/**
	 * Makes one that watches nothing yet. Unlike a browser's, it tells nothing as it starts on an element.
	 *
	 * Args:
	 *     tell: Called when an element it watches gets another size, without the sizes.
	 */
	constructor(tell: ResizeObserverCallback) {
		this.#tell = tell;
	}

	/** Gives an element another size, as far as those that watch it can tell. */
	static resize(element: Element): void {
		for (const [observer, watched] of FakeResizeObserver.#watching)
			if (watched.has(element)) observer.#tell([], observer);
	}

	/** Starts to watch an element. */
	observe(element: Element): void {
		const watched = FakeResizeObserver.#watching.get(this) ?? new Set();
		FakeResizeObserver.#watching.set(this, watched.add(element));
	}

	/** Watches an element no longer. */
	unobserve(element: Element): void {
		FakeResizeObserver.#watching.get(this)?.delete(element);
	}

	/** Watches nothing any more. */
	disconnect(): void {
		FakeResizeObserver.#watching.delete(this);
	}
}
