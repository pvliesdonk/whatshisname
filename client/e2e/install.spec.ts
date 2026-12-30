// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Installing the notebook on a phone (#296): the manifest Chrome reads and the
// icons it names (docs/design/reference/web-app-install.md).

import { expect, test, type APIRequestContext } from '@playwright/test';

// The prefix proxy started by playwright.config.ts: it answers under
// /tracker/ only, the way an operator's proxy mounts the notebook (#262).
const PREFIXED_PAGE = 'http://127.0.0.1:4791/tracker/';

interface Manifest {
	name: string;
	short_name: string;
	start_url: string;
	scope: string;
	display: string;
	icons: { src: string; sizes: string; type: string; purpose: string }[];
}

/** A PNG's width and height, read from its header (the IHDR chunk follows the signature). */
async function pngSize(request: APIRequestContext, href: string): Promise<string> {
	const icon = await request.get(href);
	expect(icon.ok(), href).toBe(true);
	expect(icon.headers()['content-type']).toBe('image/png');
	const bytes = await icon.body();
	return `${String(bytes.readUInt32BE(16))}x${String(bytes.readUInt32BE(20))}`;
}

test(
	'the page links a manifest, with the login cookie, that Chrome can install from, also under a path prefix',
	{ tag: '@large' },
	async ({ page, request }) => {
		for (const base of ['/', PREFIXED_PAGE]) {
			await page.goto(base);
			const link = page.locator('link[rel="manifest"]');
			await expect(link).toHaveAttribute('crossorigin', 'use-credentials');
			const href = await link.evaluate((element: HTMLLinkElement) => element.href);
			expect(href).toBe(new URL('manifest.webmanifest', page.url()).href);

			const response = await request.get(href);
			expect(response.ok()).toBe(true);
			// A manifest answered as anything but JSON is not read.
			expect(response.headers()['content-type']).toMatch(/^application\/manifest\+json/);
			const manifest = (await response.json()) as Manifest;
			expect(manifest).toMatchObject({
				name: 'Whatshisname',
				short_name: 'Whatshisname',
				display: 'standalone'
			});
			// Both resolve against the manifest's address: the app opens on, and
			// keeps to, the front page. The address in the bar gets the campaign's behind it.
			const front = new URL(base, page.url()).href;
			expect(new URL(manifest.start_url, href).href).toBe(front);
			expect(new URL(manifest.scope, href).href).toBe(front);
			const sizes = await Promise.all(
				manifest.icons.map(async (icon) => {
					expect(icon.purpose.split(' ')).toEqual(['any', 'maskable']);
					expect(await pngSize(request, new URL(icon.src, href).href)).toBe(icon.sizes);
					return icon.sizes;
				})
			);
			// Chrome installs from its menu with a 192 px and a 512 px icon.
			expect(sizes).toEqual(['192x192', '512x512']);
		}
	}
);

test(
	"the page links an iPhone's home-screen icon at Apple's size, also under a path prefix",
	{ tag: '@large' },
	async ({ page, request }) => {
		for (const base of ['/', PREFIXED_PAGE]) {
			await page.goto(base);
			const href = await page
				.locator('link[rel="apple-touch-icon"]')
				.evaluate((link: HTMLLinkElement) => link.href);

			expect(href).toBe(new URL('apple-touch-icon.png', page.url()).href);
			expect(await pngSize(request, href)).toBe('180x180');
		}
	}
);

test(
	'Chrome reads the manifest without an error, standalone and starting at the page, also under a path prefix',
	{ tag: '@large' },
	async ({ page, browserName }) => {
		// Skipped in WebKit, which has no DevTools protocol in Playwright.
		test.skip(browserName !== 'chromium', "asks Chromium's DevTools protocol");
		for (const base of ['/', PREFIXED_PAGE]) {
			await page.goto(base);
			const devtools = await page.context().newCDPSession(page);

			const front = new URL(base, page.url()).href;
			// The manifest as Chrome itself fetched and processed it.
			const read = await devtools.send('Page.getAppManifest', {});

			expect(read.url).toBe(new URL('manifest.webmanifest', page.url()).href);
			expect(read.errors).toEqual([]);
			expect(read.manifest).toMatchObject({
				display: 'kStandalone',
				startUrl: front,
				scope: front
			});
			await devtools.detach();
		}
	}
);
