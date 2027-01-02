// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The tint of a mention in a field lies behind the letters it belongs to, which no other
// test can see: it is drawn in a layer under the field, that breaks its lines by itself
// (docs/design/reference/text-over-a-layer.md). So is the line under a mention, for which
// the layer lies over the field in forced colours. The edges of the tint are looked at here
// in an entry too, where the same rule of the style sheet rounds them.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { newMention, withMade } from '#lib/new-mentions.ts';
import { m } from '#lib/paraglide/messages.js';
import { entry } from '../tests/support/campaign.ts';
import {
	answerEntryCorrection,
	chooseToChange,
	giveEntities,
	giveJournal,
	giveSessions,
	latestSession,
	refuseAsChanged,
	servedCampaign
} from './campaign.ts';
import { settled } from './floor.ts';

const LONG = 'The ferryman nobody at Kraghenvorsteldunnemarkerwaldenstein has seen';

const ENTITY = {
	id: 'mill',
	title: 'The Old Mill',
	summary: '',
	parent_id: null,
	latest_session_number: 3
};

/** The panel of the mill, whose journal has this text, in which `@[e:mill]` and `@[e:long]` are mentions. */
async function openMill(page: Page, text: string): Promise<void> {
	const [list] = (await servedCampaign(page.request)).lists;
	const mill = { ...ENTITY, list_id: list.id };
	const entities = [mill, { ...mill, id: 'long', title: LONG }];
	const mentioned_entities = entities.filter(({ id }) => text.includes(`@[e:${id}]`));
	await giveEntities(page, entities);
	await giveSessions(page, [latestSession(3)]);
	await giveJournal(page, mill, [{ ...entry(3, text), mentioned_entities }]);
	await page.goto('/#/mill');
}

/** Opens the sheet that corrects an entry on this text. */
async function openSheet(page: Page, text: string): Promise<Locator> {
	await openMill(page, text);
	await chooseToChange(page, m.entry_correct_session({ number: 3 }));
	return page.getByRole('dialog').getByRole('textbox', { name: m.correct_entry_text() });
}

/** Opens the panel with this text in its bar, as it was left there before the page was loaded. */
async function openBar(page: Page, text: string): Promise<Locator> {
	await openMill(page, 'The wheel turned.');
	const field = page.getByRole('textbox', { name: m.bar_label() });
	await field.fill(text);
	await page.reload();
	return field;
}

/** Opens the sheet with both versions of an entry that someone else changed, on this text of the user's. */
async function openVersions(page: Page, text: string): Promise<Locator> {
	await answerEntryCorrection(page, (route) =>
		refuseAsChanged(route, { text: 'It stopped.', mentioned_entities: [] })
	);
	const field = await openSheet(page, text);
	await field.press('ControlOrMeta+End');
	await field.press('.');
	await page.getByRole('dialog').getByRole('button', { name: m.correct_save() }).click();
	return page.getByRole('textbox', { name: m.both_yours() });
}

const FIELDS = {
	'a sheet': openSheet,
	"the panel's bar": openBar,
	'the sheet with both versions': openVersions
};

/** Opens a field on this text, and marks it as the one to measure. */
async function openOn(page: Page, where: keyof typeof FIELDS, text: string): Promise<Locator> {
	const field = await FIELDS[where](page, text);
	await field.focus();
	await field.evaluate((area) => area.closest('.mentions')?.setAttribute('data-measured', ''));
	await settled(page);
	return field;
}

/** Each point of a picture as red, green, blue and alpha, read in a page of its own. */
async function pointsOf(page: Page, picture: Buffer): Promise<Buffer> {
	const blank = await page.context().newPage();
	const data = await blank.evaluate(
		async (source) => {
			const image = new Image();
			image.src = source;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = image.width;
			canvas.height = image.height;
			const drawing = canvas.getContext('2d');
			if (!drawing) throw new Error('no canvas');
			drawing.drawImage(image, 0, 0);
			const points = drawing.getImageData(0, 0, image.width, image.height).data;
			return new Promise<string>((resolve) => {
				const reader = new FileReader();
				reader.onload = () => {
					resolve(reader.result as string);
				};
				reader.readAsDataURL(new Blob([points]));
			});
		},
		`data:image/png;base64,${picture.toString('base64')}`
	);
	await blank.close();
	return Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
}

type Place = 'top' | 'half' | 'end';

/** Scrolls the field and all that is around it to its top, half way or its end. */
async function scrollTo(field: Locator, to: Place): Promise<void> {
	await field.evaluate((area, part) => {
		for (let box: Element | null = area; box; box = box.parentElement)
			box.scrollTop = part * (box.scrollHeight - box.clientHeight);
		// What follows it does so in the next frame.
		return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
	}, { top: 0, half: 0.5, end: 1 }[to]);
}

/** The window with nothing drawn in it but the letters of the field, or those of its layer. */
async function lettersOf(page: Page, which: 'textarea' | '[inert]'): Promise<Buffer> {
	const style = `
		* { color: transparent !important; caret-color: transparent !important }
		[data-measured] [inert] * { background: none !important }
		[data-measured] ${which}, [data-measured] ${which} * { color: black !important }`;
	return page.screenshot({ style, animations: 'disabled' });
}

/** How far the field is scrolled by itself, and its layer. */
const scrolled = (field: Locator) =>
	field.evaluate((area) => {
		const layer = area.closest('.mentions')?.querySelector('[inert]');
		return { field: area.scrollTop, layer: layer?.scrollTop };
	});

/** Waits until the layer is where the field is, as it is some frames after the field has moved. */
async function together(field: Locator): Promise<void> {
	await expect(async () => {
		const at = await scrolled(field);
		expect(at.layer).toBe(at.field);
	}).toPass({ timeout: 5_000 });
}

/**
 * How many points of the window are letters of the field, and at how many the letters of the
 * layer differ clearly, with the field and all around it scrolled to one place.
 */
async function lettersApart(
	page: Page,
	field: Locator,
	to: Place
): Promise<{ letters: number; apart: number }> {
	const place = async () => ({
		top: await field.evaluate((area) => area.getBoundingClientRect().top),
		...(await scrolled(field))
	});
	let pictures: [Buffer, Buffer] | undefined;
	// WebKit scrolls to the caret by itself some time after the window has changed, which would
	// move everything between the two.
	await expect(async () => {
		await scrollTo(field, to);
		const before = await place();
		pictures = [await lettersOf(page, 'textarea'), await lettersOf(page, '[inert]')];
		expect(await place()).toEqual(before);
	}).toPass();

	if (!pictures) throw new Error('no pictures');
	const ofField = await pointsOf(page, pictures[0]);
	const ofLayer = await pointsOf(page, pictures[1]);
	expect(ofLayer).toHaveLength(ofField.length);
	let letters = 0;
	let apart = 0;
	for (let at = 0; at < ofField.length; at += 4) {
		const [one = 0, other = 0] = [ofField[at], ofLayer[at]];
		if (one < 90) letters++;
		if (Math.abs(one - other) > 60) apart++;
	}
	return { letters, apart };
}

const TEXT =
	`From @[e:mill]@[e:long], over the  bridge   to ${newMention('places', LONG)}.\n\n` +
	`${'He paid in old coins, @[e:mill] saw it 😀. '.repeat(9)}\n` +
	`${'Ten\u00a0gold pieces\u00a0 for  the ferry  '.repeat(6)}\nBack at @[e:long]\n`;

/** Text that is wider, or whose lines break in another way. */
const LETTERS = {
	'in the font of the tests': '',
	// About a fifth wider, more than in any font of reference/phone-typefaces.md: room to spare (#580).
	'in a wide font': '* { letter-spacing: 0.09em !important }',
	// Playwright's WebKit is not that of an iPhone, but it knows both properties. This says that
	// they do the same to a text area and to the layer, not that an iPhone gives the layer both.
	'with the lines broken as an iPhone breaks those of a text area':
		'textarea, [inert] { line-break: after-white-space !important; -webkit-nbsp-mode: space !important }'
};

/** The windows to measure in, besides the phone's own. */
const WINDOWS = [
	{ width: 340, height: 400 },
	{ width: 800, height: 500 }
];

/** How much more there is in the field than it shows. */
const hidden = (field: Locator) => field.evaluate((area) => area.scrollHeight - area.clientHeight);

/** Measures the letters at each of these places of the field, in each window, and whether it scrolls there by itself. */
async function expectTogether(
	page: Page,
	field: Locator,
	{ places, least, scrolls }: { places: readonly Place[]; least: number; scrolls: boolean }
): Promise<void> {
	for (const size of [page.viewportSize() ?? { width: 412, height: 839 }, ...WINDOWS]) {
		await page.setViewportSize(size);
		await settled(page);
		// A window of another size has the field scroll to its caret.
		await together(field);
		expect((await hidden(field)) > 0, `${String(size.width)} px wide`).toBe(scrolls);
		for (const to of places) {
			const { letters, apart } = await lettersApart(page, field, to);
			const where = `${String(size.width)} px wide, ${to}`;
			expect(letters, where).toBeGreaterThan(least);
			expect(apart, where).toBeLessThan(letters / 50);
		}
	}
}

for (const [how, css] of Object.entries(LETTERS)) {
	for (const where of ['a sheet', 'the sheet with both versions'] as const)
		test(
			`the letters of a mention in the field of ${where} lie over its tint, ${how}`,
			{ tag: '@large' },
			async ({ page }) => {
				const field = await openOn(page, where, TEXT);
				if (css) await page.addStyleTag({ content: css });
				// Typed, so that the field has grown with its text, and last on the empty last line.
				await field.press('ControlOrMeta+End');
				await field.pressSequentially('x\n');

				await expectTogether(page, field, { places: ['top', 'end'], least: 2_000, scrolls: false });
			}
		);

	test(
		`the letters of a mention in the panel's bar lie over its tint, also scrolled, ${how}`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await openOn(page, "the panel's bar", TEXT);
			if (css) await page.addStyleTag({ content: css });
			// The caret scrolls it to the end, and the layer goes along.
			await field.press('ControlOrMeta+Home');
			await expect.poll(() => field.evaluate((area) => area.scrollTop)).toBeLessThan(24);
			await field.press('ControlOrMeta+End');
			await field.pressSequentially('x\n');
			await together(field);
			expect((await scrolled(field)).field).toBeGreaterThan(100);

			await expectTogether(page, field, {
				places: ['top', 'half', 'end'],
				least: 500,
				scrolls: true
			});
		}
	);
}

test(
	'the field of a sheet is as high as its text again once a long one makes way for a short one',
	{ tag: '@large' },
	async ({ page }) => {
		const field = await openOn(page, 'a sheet', '@[e:mill]');
		const height = () => field.evaluate((area) => area.getBoundingClientRect().height);
		const short = await height();
		await field.fill(TEXT);
		await expect.poll(height).toBeGreaterThan(2 * short);

		await field.fill('So they say.');

		await expect.poll(height).toBe(short);
	}
);

/** The red, green and blue of an element's colour, as the browser gives it. */
async function colourOf(element: Locator, name: string): Promise<number[]> {
	const colour = await element.evaluate(
		(node, property) => getComputedStyle(node).getPropertyValue(property),
		name
	);
	return (colour.match(/[\d.]+/g) ?? []).map(Number);
}

/** WCAG's contrast between two colours. */
function contrast(one: number[], other: number[]): number {
	const [light = 0, dark = 0] = [one, other]
		.map((colour) => {
			const [r = 0, g = 0, b = 0] = colour.map((value) =>
				value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4
			);
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		})
		.sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

type Box = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

/** Where each line of an element's text is in the window. */
const linesOf = (element: Locator): Promise<Box[]> =>
	element.evaluate((node) =>
		[...node.getClientRects()].map(({ x, y, width, height }) => ({ x, y, width, height }))
	);

/** The part of a line of text above the feet of its letters. */
const upperPart = (box: Box): Box => ({ ...box, height: box.height * 0.6 });

/** The page without the lines under the mentions, and without anything that the layer draws. */
const WITHOUT_LINES = '[inert] .mention { text-decoration: none !important }';
const WITHOUT_LAYER = '[data-measured] [inert] { visibility: hidden !important }';

/** Which part of a piece of the window looks otherwise with this style, with all else as it is. */
async function changedBy(page: Page, clip: Box, style: string): Promise<number> {
	const picture = (more = '') => page.screenshot({ clip, animations: 'disabled', style: more });
	const as = await pointsOf(page, await picture());
	const without = await pointsOf(page, await picture(style));
	expect(without).toHaveLength(as.length);
	let other = 0;
	for (let at = 0; at < as.length; at += 4)
		if ([0, 1, 2].some((of) => Math.abs((as[at + of] ?? 0) - (without[at + of] ?? 0)) > 60))
			other++;
	return other / (as.length / 4);
}

/** Opens the panel on an entry with a mention that wraps, and gives that mention. */
async function mentionInEntry(page: Page, text: string): Promise<Locator> {
	await openMill(page, text);
	const mention = page.getByRole('link', { name: LONG });
	await expect(mention).toBeVisible();
	await settled(page);
	return mention;
}

/** Opens a sheet's field with a mention that wraps, and gives that mention in the layer. */
async function mentionInField(page: Page, text: string): Promise<Locator> {
	await openOn(page, 'a sheet', text);
	return page.locator('[data-measured] .mention');
}

/** The points of a line's tint that say how its edges are: its corners, and half way down each side. */
function edgesOf({ x, y, width, height }: Box): Record<'corners' | 'sides', [number, number][]> {
	// A corner of 4 px is round where this is, and a side is not.
	const inside = 0.75;
	const [left, right] = [x + inside, x + width - inside];
	const [top, bottom] = [y + inside, y + height - inside];
	return {
		corners: [
			[left, top],
			[right, top],
			[left, bottom],
			[right, bottom]
		],
		sides: [
			[left, y + height / 2],
			[right, y + height / 2]
		]
	};
}

/** What tells whether a point of the window has this colour, with no letter drawn in it. */
async function colourAt(page: Page, colour: number[]): Promise<(at: [number, number]) => boolean> {
	const style = '* { color: transparent !important; caret-color: transparent !important }';
	const picture = await page.screenshot({ style, animations: 'disabled' });
	const points = await pointsOf(page, picture);
	// A PNG has its width at its 16th byte.
	const across = picture.readUInt32BE(16);
	const scale = across / (page.viewportSize()?.width ?? across);
	return ([x, y]) => {
		const from = 4 * (Math.floor(y * scale) * across + Math.floor(x * scale));
		return [0, 1, 2].every((of) => Math.abs((points[from + of] ?? 0) - (colour[of] ?? 0)) <= 2);
	};
}

for (const [where, open] of Object.entries({
	'an entry': mentionInEntry,
	"a sheet's field": mentionInField
}))
	test(
		`the tint of a mention in ${where} has round corners on each of its lines`,
		{ tag: '@large' },
		async ({ page }) => {
			const mention = await open(page, 'He asked at @[e:long] twice.');
			const isTint = await colourAt(page, await colourOf(mention, 'background-color'));

			const lines = await linesOf(mention);
			expect(lines.length).toBeGreaterThan(1);
			for (const [at, line] of lines.entries()) {
				const { corners, sides } = edgesOf(line);
				expect(sides.map(isTint), `sides of line ${String(at + 1)}`).toEqual([true, true]);
				expect(corners.map(isTint), `corners of line ${String(at + 1)}`).toEqual(
					corners.map(() => false)
				);
			}
		}
	);

/** What the page is asked to look like. */
const LOOKS = {
	light: { colorScheme: 'light' },
	dark: { colorScheme: 'dark' },
	'forced colours': { forcedColors: 'active' }
} as const;

/** Which part of what is seen of an element has this colour, or one next to it. */
async function shareOf(page: Page, element: Locator, colour: number[]): Promise<number> {
	const clip = await element.boundingBox();
	if (!clip) throw new Error('not in sight');
	const points = await pointsOf(page, await page.screenshot({ clip, animations: 'disabled' }));
	let same = 0;
	for (let at = 0; at < points.length; at += 4)
		if ([0, 1, 2].every((of) => Math.abs((points[at + of] ?? 0) - (colour[of] ?? 0)) <= 2)) same++;
	return same / (points.length / 4);
}

for (const where of ['a sheet', "the panel's bar"] as const) {
	for (const scheme of ['light', 'dark'] as const)
		test(
			`a mention in the field of ${where} is seen on its tint, in ${scheme}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.emulateMedia({ colorScheme: scheme });
				const field = await openOn(page, where, 'He asked at @[e:mill] twice.');
				const mention = page.locator('[data-measured] .mention');
				const tint = await colourOf(mention, 'background-color');

				expect(await shareOf(page, mention, tint)).toBeGreaterThan(0.4);
				expect(contrast(await colourOf(field, 'color'), tint)).toBeGreaterThanOrEqual(4.5);
			}
		);

	test(
		`a mention in the field of ${where} is underlined in forced colours, and its letters are drawn once`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.emulateMedia({ forcedColors: 'active' });
			await openOn(page, where, 'He asked at @[e:mill] twice.');
			const mention = page.locator('[data-measured] .mention');

			await expect(mention).toHaveCSS('text-decoration-line', 'underline');
			await expect(mention).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
			await expect(mention).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			// Seen, and not hidden behind the field's own ground or what the browser draws behind its letters.
			const [line] = await linesOf(mention);
			if (!line) throw new Error('not in sight');
			expect(await changedBy(page, line, WITHOUT_LINES)).toBeGreaterThan(0.02);
			// The layer lies over the letters there, and hides none.
			expect(await changedBy(page, upperPart(line), WITHOUT_LAYER)).toBe(0);
		}
	);

	for (const [how, media] of Object.entries(LOOKS))
		test(
			`an entity still to be made has a dashed line under each line of its name in the field of ${where}, in ${how}`,
			{ tag: '@large' },
			async ({ page }) => {
				await page.emulateMedia(media);
				const weir = newMention('places', 'The Weir');
				const made = withMade(weir, new Map([[weir, 'weir']]));
				const text = `${'He left.\n'.repeat(12)}At @[e:mill] and ${made} by ${newMention('places', LONG)}.`;
				const field = await openOn(page, where, text);
				await scrollTo(field, 'end');
				await together(field);
				const mentions = page.locator('[data-measured] .mention');
				const last = mentions.last();

				for (const there of [mentions.nth(0), mentions.nth(1)])
					await expect(there).not.toHaveCSS('text-decoration-style', 'dashed');
				await expect(last).toHaveCSS('text-decoration-line', 'underline');
				await expect(last).toHaveCSS('text-decoration-style', 'dashed');
				const lines = await linesOf(last);
				expect(lines.length).toBeGreaterThan(1);
				for (const box of lines) {
					expect(await changedBy(page, upperPart(box), WITHOUT_LINES)).toBe(0);
					expect(await changedBy(page, box, WITHOUT_LINES)).toBeGreaterThan(0.01);
				}
			}
		);

	test(
		`an entity still to be made in the field of ${where} is plain letters once they change, also after undo`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await openOn(page, where, `At ${newMention('places', 'The Dam')}`);
			const mention = page.locator('[data-measured] .mention');
			await field.press('ControlOrMeta+End');
			await field.press('!');
			await expect(mention).toHaveAttribute('data-text', '@The Dam');
			await field.press('Backspace');
			await expect(mention).toHaveAttribute('data-text', '@The Dam');

			await field.press('Backspace');
			await expect(field).toHaveValue('At @The Da');
			await expect(mention).toHaveCount(0);
			await field.press('ControlOrMeta+z');

			await expect(field).toHaveValue(/^At @The Dam!?$/);
			await expect(mention).toHaveCount(0);
		}
	);

	test(
		`the field of ${where} with a mention is one field: read once, and typed in where it is tapped`,
		{ tag: '@large' },
		async ({ page }) => {
			const field = await openOn(page, where, 'He asked at @[e:long] twice.');

			expect((await page.locator('body').ariaSnapshot()).split(`@${LONG}`)).toHaveLength(2);
			for (const forcedColors of ['none', 'active'] as const) {
				await page.emulateMedia({ forcedColors });
				await field.press('ControlOrMeta+Home');
				// Where the mention is drawn, whatever takes the tap there.
				const drawn = await page.locator('[data-measured] .mention').boundingBox();
				if (!drawn) throw new Error('not in sight');
				await page.mouse.click(drawn.x + drawn.width / 2, drawn.y + drawn.height / 2);
				expect(
					await field.evaluate((area: HTMLTextAreaElement) => area.selectionStart)
				).toBeGreaterThan('He asked at '.length);
				await expect(field).toBeFocused();
			}
		}
	);
}
