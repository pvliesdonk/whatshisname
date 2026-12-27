// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Each check of e2e/floor.ts names what falls below the floor, on a page
// written to fall below it, so that its silence on the client means something.
// Plain markup without the theme: the browser's own styles are the offender.

import { expect, test } from '@playwright/test';
import {
	accessibilityProblems,
	focusWithoutRing,
	movingUnderReducedMotion,
	smallFields,
	smallTargets
} from './floor.ts';

// A ring on keyboard focus only, as a component draws it; the classes below take it away or move it.
// A shadow only on a button the page draws itself: WebKit draws none on a button the platform draws.
const FOCUS_STYLE =
	':focus-visible { outline: 3px solid; } ' +
	'.bare:focus-visible { outline: none; } ' +
	'.shadow { appearance: none; } ' +
	'.shadow:focus-visible { outline: none; box-shadow: 0 0 0 3px black; }';

const PAGE = (body: string) =>
	`<!doctype html><html lang="en"><head><title>Floor</title><style>${FOCUS_STYLE}</style></head><body><main>${body}</main></body></html>`;

test('the target check names a control smaller than 44 px', { tag: '@large' }, async ({ page }) => {
	await page.setContent(
		PAGE(
			'<button style="width: 120px; height: 44px">Big</button>' +
				'<button style="width: 120px; height: 43.5px">Short</button>' +
				'<button style="width: 120px; height: 30px">Small</button>'
		)
	);

	expect(await smallTargets(page)).toEqual(['button "Short" 120×43.5', 'button "Small" 120×30']);
});

test(
	'the target check measures a radio button drawn transparent by its label',
	{ tag: '@large' },
	async ({ page }) => {
		// As m3-svelte draws a tab: the radio button 13 px and invisible, its label the target.
		const tab = (id: string, height: number) =>
			`<input type="radio" name="tabs" id="${id}" style="opacity: 0; position: absolute">` +
			`<label for="${id}" style="display: inline-block; width: 120px; height: ${String(height)}px">${id}</label>`;
		await page.setContent(PAGE(tab('Tall', 48) + tab('Short', 30)));

		expect(await smallTargets(page)).toEqual(['label "Short" 120×30']);
	}
);

test(
	"the target check lets only a mention in an entry's text be smaller",
	{ tag: '@large' },
	async ({ page }) => {
		const small = (name: string, mention = '') =>
			`<a href="#x"${mention} style="display: inline-block; width: 60px; height: 20px">${name}</a>`;
		const mention = ' class="mention"';
		await page.setContent(
			PAGE(
				`<div class="entry"><p>At ${small('In its text', mention)}, ${small('No mention')}.</p>` +
					small('Beside its text', mention) +
					'<p><button class="mention" style="width: 60px; height: 20px">No link</button></p></div>' +
					`<p>${small('Elsewhere', mention)}</p>`
			)
		);

		expect(await smallTargets(page)).toEqual([
			'a "No mention" 60×20',
			'a "Beside its text" 60×20',
			'button "No link" 60×20',
			'a "Elsewhere" 60×20'
		]);
	}
);

test(
	'the field check names a field whose text is under 16 px',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(
			PAGE(
				'<label>Big <input style="font-size: 16px"></label><label>Small <input style="font-size: 14px"></label>'
			)
		);

		expect(await smallFields(page)).toEqual(['input 14px']);
	}
);

test(
	'the field check passes over a radio button and a checkbox, which take no typing',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(
			PAGE(
				'<label><input type="radio" style="font-size: 13px"> One</label>' +
					'<label><input type="checkbox" style="font-size: 13px"> Two</label>'
			)
		);

		expect(await smallFields(page)).toEqual([]);
	}
);

test('the focus check names a control that shows no ring', { tag: '@large' }, async ({ page }) => {
	await page.setContent(PAGE('<button>Ring</button><button class="bare">Bare</button>'));

	expect(await focusWithoutRing(page)).toEqual(['button "Bare" shows a ring of 0px']);
});

test(
	'the focus check reads the ring of a radio button drawn transparent on its label',
	{ tag: '@large' },
	async ({ page }) => {
		// The page's style rings the focused radio button itself, where it cannot be seen.
		const tab = (name: string, id: string) =>
			`<input type="radio" name="${name}" id="${id}" style="opacity: 0; position: absolute">` +
			`<label for="${id}">${id}</label>`;
		await page.setContent(
			PAGE(
				'<style>.ringed:focus-visible + label { outline: 3px solid; }</style>' +
					tab('one', 'Unringed') +
					tab('two', 'Ringed').replace('<input', '<input class="ringed"')
			)
		);

		expect(await focusWithoutRing(page)).toEqual(['label "Unringed" shows a ring of 0px']);
	}
);

test('the focus check takes a box shadow as a ring', { tag: '@large' }, async ({ page }) => {
	await page.setContent(PAGE('<button class="shadow">Ring</button>'));

	expect(await focusWithoutRing(page)).toEqual([]);
});

test('the focus check names a control Tab does not reach', { tag: '@large' }, async ({ page }) => {
	// A control that lets go of focus as soon as it gets it; a hidden link, which does not count.
	await page.setContent(
		PAGE(
			'<button>Ring</button>' +
				'<a href="#x" style="display: none">Hidden</a>' +
				'<button onfocus="this.blur()">Slips</button>'
		)
	);

	expect(await focusWithoutRing(page)).toEqual(['button "Slips" is not reached with Tab']);
});

test(
	'the focus check names a control whose ring is there unfocused too',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(
			PAGE(
				'<button style="appearance: none; outline: none; box-shadow: 0 0 0 3px black">Always</button>'
			)
		);

		expect(await focusWithoutRing(page)).toEqual([
			'button "Always" looks the same focused as unfocused'
		]);
	}
);

test(
	'the focus check expects no stop Tab passes over: a disabled control, an inert one, a second radio button',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(
			PAGE(
				'<button>Ring</button>' +
					'<button disabled>Off</button>' +
					'<div inert><button>Inert</button></div>' +
					'<label>One <input type="radio" name="pick"></label>' +
					'<label>Two <input type="radio" name="pick"></label>'
			)
		);

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test(
	'the focus check expects no stop outside an open modal dialog',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE('<button>Behind</button><dialog><button>Inside</button></dialog>'));
		await page.evaluate(() => {
			document.querySelector('dialog')?.showModal();
		});

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test(
	'the focus check expects no stop in a modal dialog that lies under another',
	{ tag: '@large' },
	async ({ page }) => {
		const dialog = (name: string) => `<dialog><button>${name}</button></dialog>`;
		await page.setContent(PAGE(dialog('Covered') + dialog('On top')));
		await page.evaluate(() => {
			for (const each of document.querySelectorAll('dialog')) each.showModal();
		});

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test(
	'the focus check does not wait for an animation that never ends',
	{ tag: '@large' },
	async ({ page }) => {
		// Well inside the test's own bound, so a check that waits fails here rather than hangs.
		test.setTimeout(20_000);
		await page.setContent(PAGE('<button>Ring</button><p id="spins">Spins</p>'));
		await page.evaluate(() => {
			document.querySelector('#spins')?.animate([{ rotate: '0turn' }, { rotate: '1turn' }], {
				duration: 1000,
				iterations: Infinity
			});
		});

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test(
	'the focus check does not wait for a paused animation',
	{ tag: '@large' },
	async ({ page }) => {
		// Well inside the test's own bound, so a check that waits fails here rather than hangs.
		test.setTimeout(20_000);
		await page.setContent(PAGE('<button>Ring</button><p id="still">Still</p>'));
		await page.evaluate(() => {
			document
				.querySelector('#still')
				?.animate([{ rotate: '0turn' }, { rotate: '1turn' }], { duration: 1000 })
				.pause();
		});

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

// A ring that grows as m3-svelte's does, for longer than a test may take: read before it has grown
// it is 0 px, and waited for it fails the test.
const GROWING =
	'<style>@keyframes grow { from { box-shadow: 0 0 0 0 black } to { box-shadow: 0 0 0 3px black } } ' +
	'.grows { appearance: none } .grows:focus-visible { outline: none; animation: grow 600s forwards }</style>';

test(
	'the focus check reads a ring that grows at its full width, without waiting for it',
	{ tag: '@large' },
	async ({ page }) => {
		test.setTimeout(20_000);
		await page.setContent(PAGE(GROWING + '<button class="grows">Grows</button>'));

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test(
	'the focus check names a control whose ring is gone once it has been shown',
	{ tag: '@large' },
	async ({ page }) => {
		// Nothing keeps the first ring after its animation. The page itself takes the second away, by
		// a transition that it starts when the ring has grown. Both last longer than a test may, so
		// what the check reads does not depend on how fast the machine is.
		test.setTimeout(20_000);
		await page.setContent(
			PAGE(
				GROWING +
					'<style>.flashes:focus-visible { animation-fill-mode: none } ' +
					'.leaves:focus-visible { animation: none; box-shadow: 0 0 0 3px black; transition: box-shadow 600s } ' +
					'.leaves.left:focus-visible { box-shadow: 0 0 0 0 black }</style>' +
					'<button class="grows flashes">Flashes</button>' +
					'<button class="grows leaves" ontransitionend="this.classList.add(\'left\')">Leaves</button>'
			)
		);

		expect(await focusWithoutRing(page)).toEqual([
			'button "Flashes" shows a ring of 0px',
			'button "Leaves" shows a ring of 0px'
		]);
	}
);

test(
	'the focus check gives up on an animation that starts again at every end',
	{ tag: '@large' },
	async ({ page }) => {
		// Well inside the test's own bound, so a check that keeps ending it fails here rather than hangs.
		test.setTimeout(20_000);
		await page.setContent(PAGE('<button>Ring</button><p id="again">Again</p>'));
		await page.evaluate(() => {
			const pulse = document
				.querySelector('#again')
				?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1000 });
			pulse?.addEventListener('finish', () => {
				pulse.play();
			});
		});

		expect(await focusWithoutRing(page)).toEqual([]);
	}
);

test('the motion check names smooth scrolling', { tag: '@large' }, async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setContent(PAGE('<div class="glides" style="scroll-behavior: smooth">Glides</div>'));

	expect(await movingUnderReducedMotion(page)).toEqual(['div.glides']);
});

test(
	'the motion check names a transition and an animation started by script',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setContent(
			PAGE('<p class="fades" style="transition: opacity 1s">Fades</p><p id="spins">Spins</p>')
		);
		await page.evaluate(() => {
			document
				.querySelector('#spins')
				?.animate([{ rotate: '0turn' }, { rotate: '1turn' }], { duration: 60_000 });
		});

		expect(await movingUnderReducedMotion(page)).toEqual(['p.fades', 'a running Animation']);
	}
);

test(
	'the motion check names a ring that grows, after the focus check has ended its animation',
	{ tag: '@large' },
	async ({ page }) => {
		// In the order of the quality floor's tests under reduced motion.
		test.setTimeout(20_000);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setContent(PAGE(GROWING + '<button class="grows">Grows</button>'));
		expect(await focusWithoutRing(page)).toEqual([]);

		expect(await movingUnderReducedMotion(page)).toEqual(['button.grows']);
	}
);

// A text field as m3-svelte draws a filled one: its label, and a transparent layer for its
// states, lie over the field, so axe reads the field's background as covered.
const FIELD = (value: string, labelColour: string) =>
	'<div style="position: relative; width: 240px; height: 56px">' +
	`<input id="field" value="${value}" style="position: absolute; inset: 0; border: none; padding: 24px 16px 8px; font-size: 16px; color: #000; background: #fff">` +
	`<label for="field" style="position: absolute; left: 16px; top: 8px; font-size: 12px; color: ${labelColour}">Title</label>` +
	'<div style="position: absolute; inset: 0; pointer-events: none"></div>' +
	'</div>';

test(
	"the accessibility check measures a field's text and its label against the field",
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE(FIELD('The hooded stranger', '#555')));

		expect(await accessibilityProblems(page)).toEqual([]);
	}
);

test(
	'the accessibility check names a label over a field below AA contrast',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE(FIELD('The hooded stranger', '#aaa')));

		expect(await accessibilityProblems(page)).toEqual([
			'color-contrast measured here: label 2.32:1'
		]);
	}
);

test(
	'the accessibility check passes an empty field, which has no text to measure',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE(FIELD('', '#555')));

		expect(await accessibilityProblems(page)).toEqual([]);
	}
);

test(
	'the accessibility check names text below AA contrast',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE('<p style="color: #999; background: #fff">Faint</p>'));

		expect(await accessibilityProblems(page)).toEqual([
			'color-contrast (Elements must meet minimum color contrast ratio thresholds): p'
		]);
	}
);

// A button as m3-svelte draws one with keyboard focus: its state layer, a pseudo-element in the
// text's colour at 12%, lies over it, so axe cannot tell its background.
const LAYERED = (colour: string) =>
	'<style>.layered { position: relative; appearance: none; border: none; padding: 12px 16px; ' +
	`background: #fff; color: ${colour}; font-size: 14px } ` +
	'.layered::after { content: ""; position: absolute; inset: 0; background: currentColor; opacity: 0.12 }</style>' +
	'<button class="layered">Close</button>';

test(
	'the accessibility check measures text a state layer lies over, the layer at its opacity',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE(LAYERED('#8e4d2f')));

		expect(await accessibilityProblems(page)).toEqual([]);
	}
);

test(
	'the accessibility check names text a state layer lies over below AA contrast',
	{ tag: '@large' },
	async ({ page }) => {
		await page.setContent(PAGE(LAYERED('#b88a70')));

		expect(await accessibilityProblems(page)).toEqual([
			'color-contrast measured here: button 2.71:1'
		]);
	}
);

test(
	'the accessibility check measures past a pseudo-element that is not drawn',
	{ tag: '@large' },
	async ({ page }) => {
		// A gradient it could not measure, on a pseudo-element hidden with display: none.
		const hidden =
			'<style>.layered::before { content: ""; display: none; background-image: linear-gradient(red, blue) }</style>';
		await page.setContent(PAGE(LAYERED('#8e4d2f') + hidden));

		expect(await accessibilityProblems(page)).toEqual([]);
	}
);

test(
	'the accessibility check leaves text undecided under a layer over half of it, or faded',
	{ tag: '@large' },
	async ({ page }) => {
		const corner = '<style>.layered::after { inset: 0 50% 0 0 }</style>';
		for (const html of [
			LAYERED('#8e4d2f') + corner,
			`<div style="opacity: 0.5">${LAYERED('#8e4d2f')}</div>`
		]) {
			await page.setContent(PAGE(html));

			// axe names the button by whichever selector is shortest in each page.
			expect(await accessibilityProblems(page)).toEqual([
				expect.stringMatching(/^color-contrast undecided: (button|\.layered)$/)
			]);
		}
	}
);

test(
	'the accessibility check measures text a bar lies over against its own background',
	{ tag: '@large' },
	async ({ page }) => {
		// As the panel's bar lies over the end of its journal, scrolled under it.
		await page.setContent(
			PAGE(
				'<div style="height: 200px; overflow: auto; background: #fff">' +
					'<div style="height: 150px"></div>' +
					'<button style="appearance: none; border: none; background: none; color: #8e4d2f; height: 44px">Correct</button>' +
					'<div style="height: 150px"></div>' +
					'<div style="position: sticky; bottom: 0; height: 60px; background: #eee"></div>' +
					'</div>'
			)
		);

		expect(await accessibilityProblems(page)).toEqual([]);
	}
);

// As the sheet's heading, once the sheet is scrolled to the first entry above a phone's keyboard.
for (const [colour, found] of [
	['#8e4d2f', []],
	['#b88a70', ['color-contrast measured here: h1 3.04:1']]
] as const)
	test(
		`the accessibility check measures text in ${colour} that is scrolled out of its box`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.setContent(
				PAGE(
					'<div id="box" tabindex="0" style="position: fixed; inset: 0 0 auto; height: 200px; overflow: auto; background: #fff">' +
						`<h1 style="margin: 0; font-size: 16px; font-weight: normal; color: ${colour}">New entity</h1>` +
						'<div style="height: 400px"></div>' +
						'</div>'
				)
			);
			await page.locator('#box').evaluate((box) => {
				box.scrollTop = 100;
			});

			expect(await accessibilityProblems(page)).toEqual(found);
		}
	);
