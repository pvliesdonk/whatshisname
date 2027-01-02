// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The number in the sheet that corrects a campaign, and the sheet without it. Which line stands
// under it: ../campaign-numbers.test.ts; how high that is, in a browser: client/e2e/setup.spec.ts;
// the sheet on its screen: src/routes/[[campaign]]/setup/.

import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startOfCampaign, UnsavedCampaignCorrection } from '#lib/campaign-correction.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { POSITIONS } from '../../../tests/support/campaign.ts';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import { losingAnswers } from '../../../tests/support/losing-answers.ts';
import { TYPING_RESTS } from './after-typing.svelte.ts';
import CampaignSheet from './CampaignSheet.svelte';

let takeAway: () => void;

/** The sheet with this under the number, or without a number. */
function open(said: string | undefined, first: number | null = 1) {
	const unsaved = new UnsavedCampaignCorrection();
	const campaign = { name: 'The Salt Road', first_session_number: first };
	unsaved.begin(startOfCampaign(campaign, POSITIONS.campaigns));
	const [onsave, oncancel, onclose] = [vi.fn(), vi.fn(), vi.fn()];
	const withLine = (line: string | undefined) => ({
		numbers: line === undefined ? undefined : { said: line, room: ['as long as it gets'] }
	});
	const { rerender } = render(CampaignSheet, {
		props: { unsaved, ...withLine(said), notSaved: undefined, onsave, oncancel, onclose }
	});
	return { unsaved, onsave, say: (line: string) => rerender(withLine(line)) };
}

const numberField = () =>
	screen.queryByRole<HTMLInputElement>('textbox', { name: m.campaign_number() });
/** What a screen reader has of the line: what it announces when that changes, and says of the field. */
function toHear(): string {
	const id = numberField()?.getAttribute('aria-describedby') ?? '';
	const region = document.getElementById(id);
	expect(region?.getAttribute('aria-live')).toBe('polite');
	return region?.textContent ?? '';
}
const rests = (time: number) => {
	vi.advanceTimersByTime(time);
	flushSync();
};

describe("the number in a campaign's sheet", { tags: ['medium'] }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		cleanup();
		takeAway();
		vi.useRealTimers();
	});

	it('asks a phone for digits, in a field that takes any text', () => {
		open('one');

		expect([numberField()?.type, numberField()?.inputMode]).toEqual(['text', 'numeric']);
	});

	it('has what is typed for its caller, as it is typed', async () => {
		const { unsaved } = open('one');

		await fireEvent.input(screen.getByLabelText(m.campaign_number()), {
			target: { value: ' 05x' }
		});

		expect([unsaved.firstSessionNumber, numberField()?.value]).toEqual([' 05x', ' 05x']);
	});

	it('shows a line at once, and gives it to a screen reader once the typing rests', async () => {
		const { say } = open('one');
		expect(toHear()).toBe('one');
		await say('two');
		rests(TYPING_RESTS - 1);
		await say('three');

		expect(screen.getByText('three').getAttribute('aria-hidden')).toBe('true');
		rests(TYPING_RESTS - 1);
		expect(toHear()).toBe('one');
		rests(1);
		expect(toHear()).toBe('three');
	});

	it('cannot be typed in while it is being saved', async () => {
		const { unsaved } = open('one');
		await fireEvent.input(screen.getByLabelText(m.campaign_number()), { target: { value: '5' } });
		const { api } = losingAnswers(() => new Promise<Response>(() => undefined));

		void unsaved.save(api, 'salt-road');
		flushSync();

		expect(numberField()?.readOnly).toBe(true);
	});

	it('is left out without a line, and what a save then sends has the name alone', async () => {
		const { unsaved } = open(undefined, null);
		expect(screen.getByRole('dialog', { name: m.campaign_name() })).toBeTruthy();
		expect(numberField()).toBeNull();

		await fireEvent.input(screen.getByRole('textbox', { name: m.campaign_name() }), {
			target: { value: 'The Silk Road' }
		});

		expect([unsaved.correctsNumber, unsaved.isComplete]).toEqual([false, true]);
		expect(screen.getByRole<HTMLButtonElement>('button', { name: m.correct_save() }).disabled).toBe(
			false
		);
	});

	it('is not saved unseen: with another number typed elsewhere the sheet without it cannot be saved', () => {
		const { unsaved } = open(undefined);

		unsaved.name = 'The Silk Road';
		unsaved.firstSessionNumber = '5';
		flushSync();

		expect(unsaved.isComplete).toBe(true);
		expect(screen.getByRole<HTMLButtonElement>('button', { name: m.correct_save() }).disabled).toBe(
			true
		);
	});
});
