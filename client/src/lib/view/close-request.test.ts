// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { onCloseRequest } from './close-request.ts';

/** A browser's CloseWatcher, as far as it is used, which jsdom lacks. */
class FakeCloseWatcher extends EventTarget {
	static active: FakeCloseWatcher[] = [];
	constructor() {
		super();
		FakeCloseWatcher.active.push(this);
	}
	destroy(): void {
		FakeCloseWatcher.active = FakeCloseWatcher.active.filter((each) => each !== this);
	}
	/** What Esc and Android's Back come down to. */
	request(): void {
		this.destroy();
		this.dispatchEvent(new Event('close'));
	}
}

const press = (on: Element, key: string) =>
	on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

describe('leaving what is open as the device has it', { tags: ['medium'] }, () => {
	afterEach(() => {
		FakeCloseWatcher.active = [];
		vi.unstubAllGlobals();
		document.body.replaceChildren();
	});

	/** An element with a button in it and one beside it. */
	function elements() {
		const [open, inside, beside] = ['div', 'button', 'button'].map((tag) =>
			document.createElement(tag)
		) as [HTMLElement, HTMLElement, HTMLElement];
		open.append(inside);
		document.body.append(open, beside);
		return { open, inside, beside };
	}

	it('leaves it when the browser asks, and hears a key no second time', () => {
		vi.stubGlobal('CloseWatcher', FakeCloseWatcher);
		const leave = vi.fn();
		const { open, inside } = elements();
		onCloseRequest(leave)(open);

		press(inside, 'Escape');
		expect(leave).not.toHaveBeenCalled();
		FakeCloseWatcher.active[0]?.request();

		expect(leave).toHaveBeenCalledOnce();
	});

	it('gives Back to the browser again once it is left in another way', () => {
		vi.stubGlobal('CloseWatcher', FakeCloseWatcher);
		const { open } = elements();

		onCloseRequest(vi.fn())(open)();

		expect(FakeCloseWatcher.active).toEqual([]);
	});

	it('leaves it by Esc in it where the browser has nothing for that, until it is left', () => {
		const leave = vi.fn();
		const { open, inside, beside } = elements();
		const stop = onCloseRequest(leave)(open);

		press(beside, 'Escape');
		press(inside, 'Enter');
		expect(leave).not.toHaveBeenCalled();
		press(inside, 'Escape');
		expect(leave).toHaveBeenCalledOnce();

		stop();
		press(inside, 'Escape');
		expect(leave).toHaveBeenCalledOnce();
	});
});
