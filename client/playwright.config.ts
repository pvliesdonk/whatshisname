// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// Browser tests in Chromium on an Android phone and in WebKit on an iPhone:
// the built client served by Vite's preview in front of the real server, and
// the build served by the server itself under a path prefix.
// `make test-browser` runs them.

import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { TESTS_USER } from './e2e/campaign.ts';
import { webkitContainer } from './e2e/webkit-teardown.ts';

// Not the usual 8000 and 4173, so a run never talks to a server left running there.
const API_URL = 'http://127.0.0.1:8790';
const PAGE_URL = 'http://127.0.0.1:4790';
// The build served by the server, as in the image, and mounted under /tracker
// by e2e/prefix-proxy.ts (#262).
const IMAGE_LIKE_URL = 'http://127.0.0.1:8791';
const PREFIX_PROXY_URL = 'http://127.0.0.1:4791';

// WebKit in Playwright's own image, in CI and on a machine whose system Playwright's
// WebKit does not run on (any Linux but Debian and Ubuntu): WEBKIT_IN_DOCKER=1. Its server
// takes the client's own locked Playwright, mounted read-only, at an address only
// this machine reaches, under a path made for the run: it has no login
// (docs/design/reference/quality-floor-checks.md, Running WebKit).
const WEBKIT_IN_DOCKER = process.env['WEBKIT_IN_DOCKER'] === '1';
const PLAYWRIGHT_VERSION = (
	createRequire(import.meta.url)('@playwright/test/package.json') as { version: string }
).version;
const WEBKIT_SERVER_PORT = 8792;
// Absolute: Podman and some Docker clients read a relative source as a volume's name.
const NODE_MODULES = fileURLToPath(new URL('node_modules', import.meta.url));
// One typeface in both browsers and on every machine, a little wider than a phone's
// (docs/design/reference/phone-typefaces.md). fontconfig, which reads this, is how
// browsers on Linux find their fonts.
const FONTS = fileURLToPath(new URL('e2e/fonts.conf', import.meta.url));
process.env['FONTCONFIG_FILE'] = FONTS;
// Made once, in the run's first process, so every worker it starts reads the same.
process.env['WEBKIT_SERVER_PATH'] ??= randomUUID();
const WEBKIT_SERVER_PATH = process.env['WEBKIT_SERVER_PATH'];

// A new folder for each run, once as above; each server keeps its own database in
// it. It stays afterwards, as pytest's do: the system clears its temporary files.
process.env['BROWSER_TEST_DATA'] ??= mkdtempSync(path.join(tmpdir(), 'whatshisname-browser-'));
const DATA = process.env['BROWSER_TEST_DATA'];

/**
 * The command that starts the server for a developer, with a database of its own.
 *
 * @param port - The port it listens on, which also names its folder.
 * @returns A command to run in the repository's root.
 */
function developerServer(port: number): string {
	const folder = JSON.stringify(path.join(DATA, String(port)));
	return `uv run python -m scripts.developer_server --port ${String(port)} --name ${TESTS_USER} --data-folder ${folder}`;
}

export default defineConfig({
	testDir: './e2e',
	// Tests of one file run side by side too. Without it CI could only divide
	// whole files over its runners, and one file has most of the tests (#565;
	// docs/design/reference/playwright-browser-tests.md, Sharding).
	fullyParallel: true,
	// The same bound as every other test, and no retry, which would hide a
	// flaky test (the writing-tests skill, Isolation).
	timeout: 300_000,
	retries: 0,
	forbidOnly: !!process.env['CI'],
	// Removes WebKit's container, by its name, before the web servers stop.
	...(WEBKIT_IN_DOCKER && { globalTeardown: './e2e/webkit-teardown.ts' }),
	reporter: process.env['CI'] ? [['list'], ['github']] : 'list',
	use: {
		baseURL: PAGE_URL,
		trace: 'retain-on-failure'
	},
	projects: [
		{ name: 'phone', use: { ...devices['Pixel 7'] } },
		{
			// Safari's engine, which every browser on an iPhone uses (#336).
			name: 'iphone',
			use: {
				...devices['iPhone 17'],
				...(WEBKIT_IN_DOCKER && {
					connectOptions: {
						wsEndpoint: `ws://127.0.0.1:${String(WEBKIT_SERVER_PORT)}/${WEBKIT_SERVER_PATH}`
					}
				})
			}
		}
	],
	webServer: [
		{
			// The real server behind a login that checks nothing: every request is from TESTS_USER.
			command: developerServer(8790),
			cwd: '..',
			// A path that answers without a login.
			url: `${API_URL}/api/health`,
			reuseExistingServer: false,
			timeout: 60_000
		},
		{
			command:
				'npm run build && npx --no-install vite preview --host 127.0.0.1 --port 4790 --strictPort',
			env: { API_PROXY_TARGET: API_URL },
			url: `${PAGE_URL}/`,
			reuseExistingServer: false,
			timeout: 180_000
		},
		{
			// The server serving the build itself, as the image does: Vite's
			// preview serves SvelteKit's own output, not the adapter's build/,
			// so it would not show the files the image ships (#262).
			command: developerServer(8791),
			cwd: '..',
			env: { WHATSHISNAME_CLIENT_DIR: 'client/build' },
			url: `${IMAGE_LIKE_URL}/api/health`,
			reuseExistingServer: false,
			timeout: 60_000
		},
		{
			command: 'node e2e/prefix-proxy.ts 4791 8791',
			url: `${PREFIX_PROXY_URL}/tracker/`,
			reuseExistingServer: false,
			timeout: 180_000
		},
		...(WEBKIT_IN_DOCKER
			? [
					{
						command:
							`docker run --rm --init --name ${webkitContainer(WEBKIT_SERVER_PATH)} ` +
							'--network host --user pwuser ' +
							`--volume ${JSON.stringify(NODE_MODULES)}:/client/node_modules:ro ` +
							`--volume ${JSON.stringify(FONTS)}:/client/e2e/fonts.conf:ro ` +
							'--env FONTCONFIG_FILE=/client/e2e/fonts.conf ' +
							`mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble ` +
							'node /client/node_modules/playwright/cli.js run-server ' +
							`--host 127.0.0.1 --port ${String(WEBKIT_SERVER_PORT)} --path /${WEBKIT_SERVER_PATH}`,
						port: WEBKIT_SERVER_PORT,
						reuseExistingServer: false,
						// Ends `docker run` once the teardown has removed its container;
						// the default SIGKILL would leave a container it still runs.
						gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 10_000 },
						// The first run pulls the image.
						timeout: 600_000
					}
				]
			: [])
	]
});
