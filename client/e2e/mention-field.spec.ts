// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The tint of a mention in a field lies behind the letters it belongs to, which no other
// test can see: it is drawn in a layer under the field, that breaks its lines by itself
// (docs/design/reference/text-over-a-layer.md).

import { expect, test, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { entry } from '../tests/support/campaign.ts';
import { giveEntities, giveJournal, servedCampaign } from './campaign.ts';
import { settled } from './floor.ts';

const LONG = 'The ferryman nobody at Kraghenvorsteldunnemarkerwaldenstein has seen';

/** Opens the sheet that corrects an entry on this text, in which `@[e:mill]` and `@[e:long]` are mentions. */
async function openOn(page: Page, text: string): Promise<{ sheet: Locator; field: Locator }> {
	const [list] = (await servedCampaign(page.request)).lists;
	const entity = (id: string, title: string) => ({
		id,
		list_id: list.id,
		title,
		summary: '',
		latest_session_number: 3
	});
	const mill = entity('mill', 'The Old Mill');
	await giveEntities(page, [mill, entity('long', LONG)]);
	await giveJournal(page, mill, [entry(3, text)]);
	await page.goto('/#/mill');
	await page.getByRole('button', { name: m.entry_correct_session({ number: 3 }) }).click();
	const sheet = page.getByRole('dialog');
	const field = sheet.getByRole('textbox', { name: m.correct_entry_text() });
	await expect(field).toBeFocused();
	await settled(page);
	return { sheet, field };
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

/** Scrolls all that is around the field to its top or its end. */
async function scrollAround(field: Locator, to: 'top' | 'end'): Promise<void> {
	await field.evaluate((area, end) => {
		for (let box = area.parentElement; box; box = box.parentElement)
			box.scrollTop = end ? box.scrollHeight : 0;
	}, to === 'end');
}

/** The window with nothing drawn in it but the letters of the field, or those of its layer. */
async function lettersOf(page: Page, which: 'textarea' | '[inert]'): Promise<Buffer> {
	const style = `
		* { color: transparent !important; caret-color: transparent !important }
		dialog [inert] * { background: none !important }
		dialog ${which}, dialog ${which} * { color: black !important }`;
	return page.screenshot({ style, animations: 'disabled' });
}

/**
 * How many points of the window are letters of the field, and at how many the letters of the
 * layer differ clearly, with all around the field scrolled to its top or its end.
 */
async function lettersApart(
	page: Page,
	field: Locator,
	to: 'top' | 'end'
): Promise<{ letters: number; apart: number }> {
	const top = () => field.evaluate((area) => area.getBoundingClientRect().top);
	let pictures: [Buffer, Buffer] | undefined;
	// WebKit scrolls to the caret by itself some time after the window has changed, which would
	// move everything between the two.
	await expect(async () => {
		await scrollAround(field, to);
		const before = await top();
		pictures = [await lettersOf(page, 'textarea'), await lettersOf(page, '[inert]')];
		expect(await top()).toBe(before);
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
	'From @[e:mill]@[e:long], over the  bridge   to @[e:mill].\n\n' +
	`${'He paid in old coins, @[e:mill] saw it 😀. '.repeat(9)}\n` +
	`${'Ten\u00a0gold pieces\u00a0 for  the ferry  '.repeat(6)}\nBack at @[e:long]\n`;

for (const { how, css } of [
	{ how: 'in the font of the machine', css: '' },
	// As wide as text is in a font such as DejaVu Sans, which a machine need not have (#580).
	{ how: 'in a wide font', css: '* { letter-spacing: 0.09em !important }' },
	// Playwright's WebKit is not that of an iPhone, but it knows both properties. This says that
	// they do the same to a text area and to the layer, not that an iPhone gives the layer both.
	{
		how: 'with the lines broken as an iPhone breaks those of a text area',
		css: 'textarea, [inert] { line-break: after-white-space !important; -webkit-nbsp-mode: space !important }'
	}
])
	test(
		`the letters of a mention in a field lie over its tint, ${how}`,
		{ tag: '@large' },
		async ({ page }) => {
			const { field } = await openOn(page, TEXT);
			if (css) await page.addStyleTag({ content: css });
			// Typed, so that the field has grown with its text, and last on the empty last line.
			await field.press('ControlOrMeta+End');
			await field.pressSequentially('x\n');

			const sizes = [
				page.viewportSize() ?? { width: 412, height: 839 },
				{ width: 340, height: 400 },
				{ width: 800, height: 500 }
			];
			for (const size of sizes) {
				await page.setViewportSize(size);
				await settled(page);
				for (const to of ['top', 'end'] as const) {
					const { letters, apart } = await lettersApart(page, field, to);
					const where = `${String(size.width)} px wide, at the ${to}`;
					expect(letters, where).toBeGreaterThan(2_000);
					expect(apart, where).toBeLessThan(letters / 50);
				}
				// The field never scrolls by itself, which the layer would not follow.
				expect(await field.evaluate((area) => area.scrollHeight - area.clientHeight)).toBe(0);
			}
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

/**
 * Which part of what is seen of an element has this colour, or one next to it.
 *
 * @param style - Styles for the picture alone.
 */
async function shareOf(
	page: Page,
	element: Locator,
	colour: number[],
	style = ''
): Promise<number> {
	const clip = await element.boundingBox();
	if (!clip) throw new Error('not in sight');
	const points = await pointsOf(
		page,
		await page.screenshot({ clip, animations: 'disabled', style })
	);
	let same = 0;
	for (let at = 0; at < points.length; at += 4)
		if ([0, 1, 2].every((of) => Math.abs((points[at + of] ?? 0) - (colour[of] ?? 0)) <= 2)) same++;
	return same / (points.length / 4);
}

for (const scheme of ['light', 'dark'] as const)
	test(
		`a mention in a field is seen on its tint, in ${scheme}`,
		{ tag: '@large' },
		async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			const { field } = await openOn(page, 'He asked at @[e:mill] twice.');
			const mention = page.locator('[inert] .mention');
			const tint = await colourOf(mention, 'background-color');

			expect(await shareOf(page, mention, tint)).toBeGreaterThan(0.4);
			expect(contrast(await colourOf(field, 'color'), tint)).toBeGreaterThanOrEqual(4.5);
		}
	);

test(
	'a mention in a field is underlined in forced colours, and its letters are drawn once',
	{ tag: '@large' },
	async ({ page }) => {
		await page.emulateMedia({ forcedColors: 'active' });
		await openOn(page, 'He asked at @[e:mill] twice.');
		const mention = page.locator('[inert] .mention');

		await expect(mention).toHaveCSS('text-decoration-line', 'underline');
		await expect(mention).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
		await expect(mention).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		// Drawn, and not hidden behind the field's own ground. The field's letters have its colour too,
		// and forced colours let no style take that from them: they are moved out of sight.
		const line = await colourOf(mention, 'text-decoration-color');
		const withoutLetters = 'textarea { text-indent: -100vw !important; }';
		expect(await shareOf(page, mention, line, withoutLetters)).toBeGreaterThan(0.02);
	}
);

test(
	'a field with a mention is one field: read once, and typed in where it is tapped',
	{ tag: '@large' },
	async ({ page }) => {
		const { sheet, field } = await openOn(page, 'He asked at @[e:mill] twice.');

		expect((await sheet.ariaSnapshot()).split('@The Old Mill')).toHaveLength(2);
		await field.press('ControlOrMeta+Home');
		// Where the tint is, whatever takes the tap there.
		const tint = await page.locator('[inert] .mention').boundingBox();
		if (!tint) throw new Error('not in sight');
		await page.mouse.click(tint.x + tint.width / 2, tint.y + tint.height / 2);
		expect(
			await field.evaluate((area: HTMLTextAreaElement) => area.selectionStart)
		).toBeGreaterThan('He asked at '.length);
		await expect(field).toBeFocused();
	}
);
