// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The quality floor of A look of its own, as checks a browser test runs on
// whatever the page shows at the time (docs/design/look.md, The quality
// floor). Each returns what falls below the floor, named so a failure reads on
// its own, and an empty list when nothing does. Only what is visible counts: a
// closed menu has no box and takes no focus. The checks reach the browser's
// own behaviour as recorded in docs/design/reference/quality-floor-checks.md.

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** What axe holds the page to: WCAG 2.2 at levels A and AA, and the earlier versions' rules it still counts. */
export const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The smallest a touch target may measure, either way, in CSS pixels (the milestone's acceptance). */
export const TOUCH_TARGET = 44;

/** The smallest font size a field may have, in CSS pixels (the milestone's acceptance). */
export const FIELD_FONT = 16;

/** The thinnest ring that counts as visible keyboard focus, in CSS pixels. */
export const FOCUS_RING = 2;

// What a finger or a keyboard can act on.
const CONTROLS =
	'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), ' +
	'[role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"], [role="option"]';

// The one control that may be smaller: a mention in the text of an entry, a link in a line of
// running text (docs/design/look.md, The quality floor).
const IN_TEXT = '.entry p > a.mention';

// What someone types into: not an input that is a button, a box to tick, a slider or a picker.
const FIELDS =
	'input:not([type="hidden"], [type="radio"], [type="checkbox"], [type="range"], [type="color"], [type="file"], ' +
	'[type="button"], [type="submit"], [type="reset"], [type="image"]), ' +
	'select, textarea, [contenteditable=""], [contenteditable="true"]';

/**
 * Every visible control smaller than a touch target, with its size. A control drawn transparent
 * behind its label is measured by its label, which is what a finger taps. A mention in the text
 * of an entry may be smaller.
 */
export async function smallTargets(page: Page): Promise<string[]> {
	return page.evaluate(
		([selector, inText, least]) => {
			// A radio button or checkbox drawn transparent behind its label, as m3-svelte's tabs
			// draw theirs, is seen and tapped as its label. Written out in each check that needs it:
			// Playwright sends each function given to page.evaluate to the page on its own.
			const standsFor = (element: Element): Element =>
				element instanceof HTMLInputElement &&
				!element.checkVisibility({ opacityProperty: true }) &&
				element.labels?.[0]
					? element.labels[0]
					: element;
			const name = (element: Element) =>
				element.tagName.toLowerCase() +
				' "' +
				(element.getAttribute('aria-label') ?? element.textContent).trim() +
				'"';
			// To the hundredth of a pixel: WebKit lays out in 64ths of a pixel, and a 44 px
			// control can measure 43.999996 there.
			const hundredths = (size: number) => Math.round(size * 100) / 100;
			return [...document.querySelectorAll(selector)]
				.filter((element) => element.checkVisibility() && !element.matches(inText))
				.map((control) => standsFor(control))
				.map((element) => {
					const box = element.getBoundingClientRect();
					return { element, width: hundredths(box.width), height: hundredths(box.height) };
				})
				.filter(({ width, height }) => Math.min(width, height) < least)
				.map(({ element, width, height }) => `${name(element)} ${String(width)}×${String(height)}`);
		},
		[CONTROLS, IN_TEXT, TOUCH_TARGET] as const
	);
}

/** Every visible field whose text is smaller than the floor, with its size. */
export async function smallFields(page: Page): Promise<string[]> {
	return page.evaluate(
		([selector, least]) =>
			[...document.querySelectorAll(selector)]
				.filter((element) => element.checkVisibility())
				.map((element) => ({ element, size: parseFloat(getComputedStyle(element).fontSize) }))
				.filter(({ size }) => size < least)
				.map(({ element, size }) => `${element.tagName.toLowerCase()} ${String(size)}px`),
		[FIELDS, FIELD_FONT] as const
	);
}

/**
 * Keeps a timer of a second or more from ever ending, from the page's next load, so that what the
 * page shows for a time stays for the checks, which could outlast it. That holds every such
 * setTimeout, of which the client has two, the highlight of an entity just added and how long a
 * text or a first entry waits for a read before it starts a session, which ends with the read too;
 * m3-svelte's ripple ends in less, and giving up a save is no setTimeout but AbortSignal.timeout.
 * Not Playwright's clock: axe never ends while that is paused
 * (docs/design/reference/quality-floor-checks.md, Where this project departs from the subject).
 */
export async function holdLongTimers(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const start = window.setTimeout.bind(window);
		window.setTimeout = ((run: () => void, delay = 0, ...given: unknown[]) =>
			delay < 1000 ? start(run, delay, ...given) : 0) as typeof window.setTimeout;
	});
}

/**
 * Waits until every animation on the page that is playing towards an end has reached it, so what
 * is drawn is its end state. One that repeats for ever, as a spinner does, and one that is paused
 * would never end, and are not waited for.
 */
export async function settled(page: Page): Promise<void> {
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter(
					// A pending play reads as running too; a pending pause would wait for ever.
					(animation) =>
						animation.playState === 'running' &&
						animation.effect?.getComputedTiming().endTime !== Infinity
				)
				.map((animation) => animation.finished.catch(() => undefined))
		)
	);
}

/** How many times endAnimations ends what the page started when the animations before it ended. */
const FOLLOW_UPS = 10;

/**
 * Brings the page to its end state without waiting for it, by ending every animation that is
 * playing towards an end. The page then gets a frame, in which it hears that they ended, and what it
 * started on that is ended too, as far as FOLLOW_UPS go: an animation that starts itself again at
 * every end has no end state. As in `settled`, one that repeats for ever and one that is paused are
 * left alone (docs/design/reference/quality-floor-checks.md, Animations).
 */
async function endAnimations(page: Page): Promise<void> {
	await page.evaluate(async (followUps) => {
		const playing = () =>
			document
				.getAnimations()
				.filter(
					(animation) =>
						animation.playState === 'running' &&
						animation.effect?.getComputedTiming().endTime !== Infinity
				);
		let left = playing();
		for (let round = 0; round <= followUps && left.length > 0; round++) {
			for (const animation of left) animation.finish();
			await new Promise((resolve) => requestAnimationFrame(resolve));
			left = playing();
		}
	}, FOLLOW_UPS);
}

/**
 * Every visible control that keyboard Tab should reach and does not, or that, once reached, does
 * not match :focus-visible or draws no ring of its own: an outline, or a box shadow's spread, of
 * at least FOCUS_RING that the control does not show while unfocused. A control drawn transparent
 * behind its label shows its ring on the label, so the label's ring is the one read. Tab passes
 * over a disabled control, one inside an inert subtree, one outside the modal dialog on top while
 * one is open (showModal() makes the rest of the page inert without an inert attribute, a dialog
 * beneath too), and every radio button of a group but one (the checked one, or the first), so
 * those are not expected.
 */
export async function focusWithoutRing(page: Page): Promise<string[]> {
	await page.evaluate(() => {
		(document.activeElement as HTMLElement | null)?.blur();
	});
	await settled(page);
	const controls = await page.evaluate((selector) => {
		// A radio button or checkbox drawn transparent behind its label, as m3-svelte's tabs
		// draw theirs, is seen and tapped as its label.
		const standsFor = (element: Element): Element =>
			element instanceof HTMLInputElement &&
			!element.checkVisibility({ opacityProperty: true }) &&
			element.labels?.[0]
				? element.labels[0]
				: element;
		// Marks from an earlier call, on what may since have been hidden.
		for (const marked of document.querySelectorAll<HTMLElement>('[data-floor-index]')) {
			delete marked.dataset['floorIndex'];
			delete marked.dataset['floorUnfocused'];
		}
		const ring = (element: Element) => {
			const style = getComputedStyle(element);
			return `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor} | ${style.boxShadow}`;
		};
		// The one radio button of a group Tab stops at: the checked one, or else the first.
		const radioStop = (radio: HTMLInputElement) => {
			if (!radio.name) return true;
			const group = [
				...(radio.form ?? document).querySelectorAll<HTMLInputElement>(
					`input[type="radio"][name="${CSS.escape(radio.name)}"]`
				)
			];
			return radio === (group.find((other) => other.checked) ?? group[0]);
		};
		// A sheet that opens over another stands after it in the page. Were it before it, the
		// controls expected here would be the covered ones, which Tab does not reach.
		const onTop = [...document.querySelectorAll(':modal')].at(-1);
		return [...document.querySelectorAll<HTMLElement>(selector)]
			.filter(
				(element) =>
					element.checkVisibility() &&
					element.tabIndex >= 0 &&
					!element.matches(':disabled') &&
					!element.closest('[inert]') &&
					(onTop === undefined || onTop.contains(element)) &&
					!(element instanceof HTMLInputElement && element.type === 'radio' && !radioStop(element))
			)
			.map((element, index) => {
				const shown = standsFor(element);
				element.dataset['floorIndex'] = String(index);
				element.dataset['floorUnfocused'] = ring(shown);
				return (
					shown.tagName.toLowerCase() +
					' "' +
					(shown.getAttribute('aria-label') ?? shown.textContent).trim() +
					'"'
				);
			});
	}, CONTROLS);
	const shown = new Map<number, string | null>();
	// Twice round, and two more: past the end, focus leaves the page before it comes back.
	for (let press = 0; press < 2 * controls.length + 2 && shown.size < controls.length; press++) {
		await page.keyboard.press('Tab');
		// Not waited for: m3-svelte's ring takes 0.6 s to grow, at each of a page's controls.
		await endAnimations(page);
		const reached = await page.evaluate((thinnest) => {
			// A radio button or checkbox drawn transparent behind its label, as m3-svelte's tabs
			// draw theirs, is seen and tapped as its label.
			const standsFor = (element: Element): Element =>
				element instanceof HTMLInputElement &&
				!element.checkVisibility({ opacityProperty: true }) &&
				element.labels?.[0]
					? element.labels[0]
					: element;
			const element = document.activeElement as HTMLElement | null;
			const index = element?.dataset['floorIndex'];
			if (index === undefined || !element) return null;
			const style = getComputedStyle(standsFor(element));
			const outline = style.outlineStyle !== 'none' ? parseFloat(style.outlineWidth) : 0;
			// The widest spread among the element's shadows: m3-svelte draws its ring as one.
			const spreads = [
				...style.boxShadow.matchAll(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g)
			].map((shadow) => parseFloat(shadow[4] ?? '0'));
			const ring = Math.max(outline, ...spreads, 0);
			const drawn = `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor} | ${style.boxShadow}`;
			const problem = !element.matches(':focus-visible')
				? 'does not match :focus-visible'
				: ring < thinnest
					? `shows a ring of ${String(ring)}px`
					: drawn === element.dataset['floorUnfocused']
						? 'looks the same focused as unfocused'
						: null;
			return { index: Number(index), problem };
		}, FOCUS_RING);
		if (reached) shown.set(reached.index, reached.problem);
	}
	return controls.flatMap((control, index) => {
		if (!shown.has(index)) return [`${control} is not reached with Tab`];
		const problem = shown.get(index);
		return problem ? [`${control} ${problem}`] : [];
	});
}

/**
 * Every element that would still move under reduced motion: a CSS transition or animation that
 * takes time, on the element or the boxes CSS draws before and after it, smooth scrolling, and any
 * animation running, a Web Animation started by script included (one about to play reads as
 * running already). Call it with reduced motion emulated.
 */
export async function movingUnderReducedMotion(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const takesTime = (times: string) => times.split(',').some((time) => parseFloat(time) > 0);
		const styled = [...document.querySelectorAll('*')].flatMap((element) =>
			[undefined, '::before', '::after'].flatMap((pseudo) => {
				const style = getComputedStyle(element, pseudo);
				const moves =
					takesTime(style.transitionDuration) ||
					(style.animationName !== 'none' && takesTime(style.animationDuration)) ||
					style.scrollBehavior === 'smooth';
				return moves
					? [
							element.tagName.toLowerCase() +
								(pseudo ?? '') +
								'.' +
								[...element.classList].join('.')
						]
					: [];
			})
		);
		const running = document
			.getAnimations()
			.filter((animation) => animation.playState === 'running')
			.map((animation) => `a running ${animation.constructor.name}`);
		return [...styled, ...running];
	});
}

/** The contrast WCAG AA asks of text that is not large (1.4.3). */
export const TEXT_CONTRAST = 4.5;

/**
 * The contrast of a text field's own text, or of its label, against the field's background, or
 * null where that is not what lies under it: no field, or a colour that is not opaque.
 * m3-svelte draws a filled text field's label, and a layer for its states, over the field, so axe
 * reads the background as covered (bgOverlap); the label and the layer are transparent there.
 */
function fieldContrast(element: Element): number | null {
	const field = element instanceof HTMLLabelElement ? element.control : element;
	if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return null;
	const channels = (colour: string): number[] | null => {
		const match = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(colour);
		if (!match || (match[4] !== undefined && Number(match[4]) < 1)) return null;
		return [match[1], match[2], match[3]].map((value) => Number(value) / 255);
	};
	// Relative luminance and contrast ratio as WCAG 2.2 defines them.
	const luminance = (rgb: number[]): number => {
		const [r = 0, g = 0, b = 0] = rgb.map((value) =>
			value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
		);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const text = channels(getComputedStyle(element).color);
	const ground = channels(getComputedStyle(field).backgroundColor);
	if (!text || !ground) return null;
	const [light, dark] = [luminance(text), luminance(ground)].sort((a, b) => b - a);
	return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

// What axe leaves undecided that the check measures itself.
const MEASURED = new Set([
	'bgOverlap',
	'elmPartiallyObscured',
	'elmPartiallyObscuring',
	'pseudoContent'
]);

/**
 * The contrast of an element's text against what it and its ancestors paint behind it, or null
 * where that is not plain colour: a background image, a colour written other than rgb(), text
 * that is not opaque, the element or an ancestor faded by opacity, or no opaque background up to
 * the root. A pseudo-element of the element that is drawn over all of it, such as m3-svelte's
 * state layer, counts as one more layer at its opacity; one drawn over only part of it gives null.
 * Another element drawn over the text is not counted: axe leaves such text undecided when a
 * sticky bar lies over a list scrolled under it (bgOverlap, elmPartiallyObscuring), and that bar
 * scrolls away from it. So it does when the text itself is scrolled out of its box's sight
 * (elmPartiallyObscured), and that scrolls back.
 */
function ownContrast(element: Element): number | null {
	const channels = (colour: string): number[] | null => {
		const match = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(colour);
		if (!match) return null;
		return [match[1], match[2], match[3], match[4] ?? '1'].map(
			(value, index) => Number(value) / (index < 3 ? 255 : 1)
		);
	};
	// Relative luminance and contrast ratio as WCAG 2.2 defines them.
	const luminance = (rgb: number[]): number => {
		const [r = 0, g = 0, b = 0] = rgb.map((value) =>
			value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
		);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	// Whether a pseudo-element is laid over the whole element, as a state layer is.
	const coversElement = (style: CSSStyleDeclaration): boolean =>
		style.position === 'absolute' &&
		[style.top, style.right, style.bottom, style.left].every((side) => side === '0px');
	// The element's drawn pseudo-elements, the top one first, each at its opacity; null for one
	// that is not plain colour or does not cover the element.
	const pseudoLayers = (): number[][] | null => {
		const layers: number[][] = [];
		for (const pseudo of ['::after', '::before']) {
			const style = getComputedStyle(element, pseudo);
			if (style.content === 'none' || style.display === 'none') continue;
			const colour = style.backgroundImage === 'none' ? channels(style.backgroundColor) : null;
			if (!colour || !coversElement(style)) return null;
			layers.push([...colour.slice(0, 3), (colour[3] ?? 0) * Number(style.opacity)]);
		}
		return layers;
	};
	// The backgrounds from the element up to the first opaque one; null where one is not plain
	// colour or none is opaque.
	const backgrounds = (): number[][] | null => {
		const layers: number[][] = [];
		for (let at: Element | null = element; at; at = at.parentElement) {
			const style = getComputedStyle(at);
			const colour = style.backgroundImage === 'none' ? channels(style.backgroundColor) : null;
			if (!colour) return null;
			layers.push(colour);
			if (colour[3] === 1) return layers;
		}
		return null;
	};
	// Whether the element or an ancestor is faded, which fades its text and backgrounds together
	// over whatever lies under them.
	const faded = (): boolean => {
		for (let at: Element | null = element; at; at = at.parentElement) {
			if (Number(getComputedStyle(at).opacity) < 1) return true;
		}
		return false;
	};
	const over = pseudoLayers();
	const under = backgrounds();
	const text = channels(getComputedStyle(element).color);
	if (!over || !under || text?.[3] !== 1 || faded()) return null;
	const ground = [...over, ...under].reduceRight<number[]>(
		(beneath, [r = 0, g = 0, b = 0, alpha = 0]) =>
			[r, g, b].map((value, index) => value * alpha + (beneath[index] ?? 0) * (1 - alpha)),
		[0, 0, 0]
	);
	const [light, dark] = [luminance(text), luminance(ground)].sort((a, b) => b - a);
	return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** The contrast the check measures itself for an undecided node, or null where it does not. */
async function measured(
	page: Page,
	target: string,
	reason: string | undefined
): Promise<number | null> {
	if (!MEASURED.has(reason ?? '')) return null;
	const node = page.locator(target);
	return (await node.evaluate(fieldContrast)) ?? (await node.evaluate(ownContrast));
}

/**
 * What axe finds against WCAG AA, and every contrast it could not decide: a colour pair axe
 * cannot read, as in a scheme it does not resolve, would otherwise pass unchecked. Some undecided
 * reasons are settled here instead: an empty field has no text to measure (emptyValue); the text
 * of a field, or of its label, over that field is measured against the field (fieldContrast); and
 * text with another element over it or a pseudo-element drawn on it (bgOverlap,
 * elmPartiallyObscuring, pseudoContent), or scrolled out of sight (elmPartiallyObscured), is
 * measured against its own backgrounds (ownContrast).
 * What neither can measure stays undecided.
 */
export async function accessibilityProblems(page: Page): Promise<string[]> {
	const { violations, incomplete } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
	const undecided: string[] = [];
	const faint: string[] = [];
	for (const node of incomplete
		.filter(({ id }) => id === 'color-contrast')
		.flatMap(({ nodes }) => nodes)) {
		const target = node.target.join(' ');
		const reason = (node.any[0]?.data as { messageKey?: string } | undefined)?.messageKey;
		if (reason === 'emptyValue') continue;
		const ratio = await measured(page, target, reason);
		if (ratio === null) undecided.push(target);
		else if (ratio < TEXT_CONTRAST) faint.push(`${target} ${ratio.toFixed(2)}:1`);
	}
	return [
		...violations.map(
			({ id, help, nodes }) =>
				`${id} (${help}): ${nodes.map((node) => node.target.join(' ')).join(', ')}`
		),
		...(faint.length > 0 ? [`color-contrast measured here: ${faint.join(', ')}`] : []),
		...(undecided.length > 0 ? [`color-contrast undecided: ${undecided.join(', ')}`] : [])
	];
}
